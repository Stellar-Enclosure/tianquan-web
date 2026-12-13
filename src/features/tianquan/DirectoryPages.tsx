import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  BankOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  EnvironmentOutlined,
  PlusOutlined,
  SettingOutlined,
  ThunderboltOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons'
import {
  Alert,
  Button,
  Card,
  Cascader,
  Checkbox,
  Collapse,
  DatePicker,
  Descriptions,
  Divider,
  Drawer,
  Flex,
  Form,
  Input,
  Menu,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Space,
  Splitter,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import {
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceOverflowTags,
  WorkspaceTable,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useFeatureApi } from '../../api/tianquanClient'
import { formatLocalDateTime, getBrowserTimeZone, parseToDate } from '../../utils/dateTime'
import { buildPageState, buildTablePagination, usePageState, type PageData } from './usePageQuery'
import type {
  AppValidityStatus,
  CatalogApp,
  DeptItem,
  ModelingAdminRegionRef,
  ModelingCurrencyRef,
  ModelingFunctionTypeRef,
  ModelingIndustryRef,
  ModelingTaxIdTypeRef,
  OrgItem,
  PositionItem,
  RegionItem,
  RegionLevelItem,
  TenantAdminUserItem,
  TenantAppSubscriptionItem,
  TenantBootstrapEventItem,
  TenantGatewayMeta,
  TenantItem,
  UserItem,
} from './types'

const STATUS_FILTER_OPTIONS = [
  { label: '已启用', value: 'ACTIVE' },
  { label: '已停用', value: 'DISABLED' },
] as const

const ROUTE_SYNC_FILTER_OPTIONS = [
  { label: '已下发 Cilium', value: 'SYNCED' },
  { label: '待下发', value: 'PENDING' },
  { label: '已下线', value: 'DISABLED' },
  { label: '下发失败', value: 'FAILED' },
  { label: '本地跳过', value: 'SKIPPED' },
] as const

const statusTag = (s: string) =>
  s === 'ACTIVE' ? (
    <Tag color="success" style={{ margin: 0 }}>
      已启用
    </Tag>
  ) : (
    <Tag color="error" style={{ margin: 0 }}>
      已停用
    </Tag>
  )

const BOOTSTRAP_STATUS_OPTIONS = [
  { label: '已广播 MQ', value: 'PUBLISHED' },
  { label: '待初始化', value: 'NOT_TRIGGERED' },
  { label: '本地落库', value: 'SKIPPED' },
  { label: '广播失败', value: 'FAILED' },
] as const

const bootstrapStatusTag = (tenant: TenantItem, onClick: () => void) => {
  const map: Record<string, { color: string; label: string }> = {
    PUBLISHED: { color: 'success', label: '已广播 MQ' },
    NOT_TRIGGERED: { color: 'default', label: '待初始化' },
    SKIPPED: { color: 'processing', label: '本地已记录' },
    FAILED: { color: 'error', label: '广播失败' },
    PENDING: { color: 'warning', label: '投递中' },
  }
  const st = tenant.bootstrapStatus || 'NOT_TRIGGERED'
  const info = map[st] ?? { color: 'default', label: st }
  const srcLabel =
    tenant.bootstrapTriggerSource === 'BIND_ADMIN'
      ? '绑定管理员自动触发'
      : tenant.bootstrapTriggerSource === 'MANUAL_RETRY'
        ? '手动重发'
        : ''
  const tip = [
    tenant.bootstrapMessage,
    srcLabel ? `来源: ${srcLabel}` : '',
    tenant.bootstrapAt ? `最近广播: ${formatLocalDateTime(tenant.bootstrapAt)}` : '',
    '点击查看广播记录',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Tooltip title={tip}>
      <Tag color={info.color} style={{ cursor: 'pointer', margin: 0 }} onClick={onClick}>
        {info.label}
      </Tag>
    </Tooltip>
  )
}

const routeSyncTag = (status?: string, msg?: string, syncedAt?: string | null) => {
  const map: Record<string, { color: string; label: string }> = {
    SYNCED: { color: 'success', label: '已下发 Cilium' },
    PENDING: { color: 'warning', label: '待下发' },
    DISABLED: { color: 'default', label: '已下线' },
    FAILED: { color: 'error', label: '下发失败' },
    SKIPPED: { color: 'processing', label: '本地跳过' },
  }
  const info = map[status || 'PENDING'] ?? { color: 'default', label: status || '待下发' }
  const tip = [msg, syncedAt ? `最近同步: ${formatLocalDateTime(syncedAt)}` : ''].filter(Boolean).join(' · ')
  return (
    <Tooltip title={tip || '点击“下发路由”同步至 Cilium Gateway API'}>
      <Tag color={info.color} style={{ cursor: 'help', margin: 0 }}>
        {info.label}
      </Tag>
    </Tooltip>
  )
}

const APP_VALIDITY_META: Record<AppValidityStatus, { color: string; tagColor: string; label: string }> = {
  ACTIVE: { color: 'success', tagColor: 'blue', label: '生效中' },
  PENDING: { color: 'warning', tagColor: 'orange', label: '待生效' },
  EXPIRED: { color: 'error', tagColor: 'red', label: '已过期' },
}

interface DraftAppSubscription {
  appCode: string
  appName: string
  enabled: boolean
  effectiveFrom: Dayjs | null
  effectiveTo: Dayjs | null
  originalFromIso: string | null
  originalToIso: string | null
  updatedAt?: string
}

function toDayjsOrNull(raw?: string | null): Dayjs | null {
  const parsed = parseToDate(raw)
  return parsed ? dayjs(parsed) : null
}

function sameSecondDayjs(a: Dayjs | null, iso: string | null): boolean {
  const b = toDayjsOrNull(iso)
  if (!a && !b) return true
  if (!a || !b) return false
  return Math.floor(a.valueOf() / 1000) === Math.floor(b.valueOf() / 1000)
}

function computeDraftValidityStatus(draft: DraftAppSubscription, nowMs: number): AppValidityStatus | 'INVALID' | 'DISABLED' {
  if (!draft.enabled) return 'DISABLED'
  if (!draft.effectiveFrom) return 'INVALID'
  const fromMs = draft.effectiveFrom.valueOf()
  if (draft.effectiveTo) {
    const toMs = draft.effectiveTo.valueOf()
    if (toMs <= fromMs) return 'INVALID'
    if (nowMs > toMs) return 'EXPIRED'
  }
  if (nowMs < fromMs) return 'PENDING'
  return 'ACTIVE'
}

// ============================================================================
// 1. 租户管理 (/iam/tenants)
// ============================================================================
export function TenantsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState({ name: '', code: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<TenantItem | null>(null)
  const [appsTarget, setAppsTarget] = useState<TenantItem | null>(null)
  const [appDrafts, setAppDrafts] = useState<DraftAppSubscription[]>([])
  const [adminTarget, setAdminTarget] = useState<TenantItem | null>(null)
  const [createNewAdmin, setCreateNewAdmin] = useState(false)
  const [bootstrapLogTarget, setBootstrapLogTarget] = useState<TenantItem | null>(null)
  const [form] = Form.useForm()
  const [adminForm] = Form.useForm()

  const tenantsQ = useQuery({
    queryKey: ['tq', 'tenants-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<TenantItem>>('/api/v1/tianquan/tenants/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })
  const gatewayMetaQ = useQuery({
    queryKey: ['tq', 'tenant-gateway-meta'],
    queryFn: () => api.request<TenantGatewayMeta>('/api/v1/tianquan/tenants/gateway-meta'),
  })
  const appsQ = useQuery({
    queryKey: ['tq', 'catalog-apps-all'],
    queryFn: () => api.request<CatalogApp[]>('/api/v1/tianquan/catalog/apps'),
  })
  const usersQ = useQuery({
    queryKey: ['tq', 'users-all'],
    enabled: Boolean(adminTarget) || modalOpen,
    queryFn: () => api.request<UserItem[]>('/api/v1/tianquan/users'),
  })

  const bootstrapEventsQ = useQuery({
    queryKey: ['tq', 'tenant-bootstrap-events', bootstrapLogTarget?.id],
    enabled: Boolean(bootstrapLogTarget),
    queryFn: () =>
      api.request<TenantBootstrapEventItem[]>(
        `/api/v1/tianquan/tenants/${bootstrapLogTarget!.id}/bootstrap-events`,
      ),
  })

  const baseDomain = gatewayMetaQ.data?.baseDomain || 'stellar.k8s.internal.egon.top'

  const saveMut = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      editing
        ? api.request<TenantItem>(`/api/v1/tianquan/tenants/${editing.id}`, { method: 'PUT', body: values })
        : api.request<TenantItem>('/api/v1/tianquan/tenants', { method: 'POST', body: values }),
    onSuccess: (res) => {
      const routeHint = res?.routeSyncMessage ? `（${res.routeSyncMessage}）` : ''
      msg.success((editing ? '租户已更新' : '租户已创建') + routeHint)
      setModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'tenants-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const appsMut = useMutation({
    mutationFn: ({
      id,
      appSubscriptions,
    }: {
      id: number
      appSubscriptions: Array<{ appCode: string; effectiveFrom: string; effectiveTo: string | null }>
    }) =>
      api.request<{ cascadedRoles: string[]; routeSyncMessage?: string }>(`/api/v1/tianquan/tenants/${id}/apps`, {
        method: 'PUT',
        body: { appSubscriptions },
      }),
    onSuccess: (res) => {
      const cascaded = res?.cascadedRoles ?? []
      const parts = [
        cascaded.length ? `已更新开通应用及有效期，并裁剪取消开通应用的角色权限：${cascaded.join('、')}` : '开通应用及有效期配置已保存',
        res?.routeSyncMessage || '',
      ].filter(Boolean)
      msg.success(parts.join(' · '))
      setAppsTarget(null)
      setAppDrafts([])
      void qc.invalidateQueries({ queryKey: ['tq', 'tenants-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const syncRouteMut = useMutation({
    mutationFn: (id: number) =>
      api.request<TenantItem & { routes?: string[] }>(`/api/v1/tianquan/tenants/${id}/sync-routes`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      if (res?.routeSyncStatus === 'FAILED') {
        msg.error(res.routeSyncMessage || 'Cilium 路由下发失败')
      } else {
        msg.success(res?.routeSyncMessage || '已下发至 Cilium Gateway')
      }
      void qc.invalidateQueries({ queryKey: ['tq', 'tenants-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const bindAdminsMut = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Record<string, unknown> }) =>
      api.request<TenantItem>(`/api/v1/tianquan/tenants/${id}/admins`, {
        method: 'PUT',
        body: payload,
      }),
    onSuccess: (res) => {
      const count = res?.adminUsers?.length ?? 0
      const bootHint =
        count > 0 && res?.bootstrapMessage ? ` · 数据初始化：${res.bootstrapMessage}` : ''
      msg.success(`已保存租户管理员账号（当前共 ${count} 名管理员）${bootHint}`)
      setAdminTarget(null)
      setCreateNewAdmin(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'tenants-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'users-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const bootstrapMut = useMutation({
    mutationFn: (id: number) =>
      api.request<TenantItem>(`/api/v1/tianquan/tenants/${id}/bootstrap`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      if (res?.bootstrapStatus === 'FAILED') {
        msg.error(res.bootstrapMessage || '租户数据初始化消息广播失败')
      } else {
        msg.success(res?.bootstrapMessage || '已广播租户数据初始化消息')
      }
      void qc.invalidateQueries({ queryKey: ['tq', 'tenants-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'tenant-bootstrap-events'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/tenants/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('租户已删除并清理对应 Cilium 路由')
      void qc.invalidateQueries({ queryKey: ['tq', 'tenants-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const allApps = useMemo(() => appsQ.data ?? [], [appsQ.data])
  const appNameMap = useMemo(() => new Map(allApps.map((a) => [a.appCode, a.appName])), [allApps])
  const browserTz = useMemo(() => getBrowserTimeZone(), [])

  const openAppsModal = (tenant: TenantItem) => {
    const existingByCode = new Map<string, TenantAppSubscriptionItem>()
    for (const sub of tenant.appSubscriptions ?? []) {
      existingByCode.set(sub.appCode, sub)
    }
    const fallbackEnabled = new Set(tenant.configuredApps ?? tenant.subscribedApps ?? ['tianquan'])
    fallbackEnabled.add('tianquan')
    const now = dayjs().startOf('second')

    const catalogList: Array<{ appCode: string; appName: string }> =
      allApps.length > 0
        ? allApps.map((a) => ({ appCode: a.appCode, appName: a.appName }))
        : Array.from(new Set(['tianquan', ...existingByCode.keys(), ...fallbackEnabled])).map((code) => ({
            appCode: code,
            appName: existingByCode.get(code)?.appName || code,
          }))

    const drafts: DraftAppSubscription[] = catalogList.map((app) => {
      const sub = existingByCode.get(app.appCode)
      const isEnabled = app.appCode === 'tianquan' || Boolean(sub) || (existingByCode.size === 0 && fallbackEnabled.has(app.appCode))
      const fromDayjs = sub ? toDayjsOrNull(sub.effectiveFrom) ?? now : isEnabled ? now : null
      const toDayjs = sub ? toDayjsOrNull(sub.effectiveTo) : null
      return {
        appCode: app.appCode,
        appName: app.appName,
        enabled: isEnabled,
        effectiveFrom: fromDayjs,
        effectiveTo: toDayjs,
        originalFromIso: sub?.effectiveFrom ?? null,
        originalToIso: sub?.effectiveTo ?? null,
        updatedAt: sub?.updatedAt,
      }
    })
    setAppsTarget(tenant)
    setAppDrafts(drafts)
  }

  const updateAppDraft = (appCode: string, updater: (prev: DraftAppSubscription) => DraftAppSubscription) => {
    setAppDrafts((prev) => prev.map((d) => (d.appCode === appCode ? updater(d) : d)))
  }

  const applyBatchValidity = (years: number | null) => {
    const now = dayjs().startOf('second')
    setAppDrafts((prev) =>
      prev.map((d) => {
        if (!d.enabled) return d
        const from = d.effectiveFrom ?? now
        const base = from.isAfter(now) ? from : now
        return {
          ...d,
          effectiveFrom: from,
          effectiveTo: years === null ? null : base.add(years, 'year'),
        }
      }),
    )
  }

  const handleSaveAppsModal = () => {
    if (!appsTarget) return
    const enabledList = appDrafts.filter((d) => d.enabled)
    for (const d of enabledList) {
      if (!d.effectiveFrom) {
        msg.error(`请设置应用「${d.appName}」的生效时间`)
        return
      }
      if (d.effectiveTo && !d.effectiveTo.isAfter(d.effectiveFrom)) {
        msg.error(`应用「${d.appName}」的失效时间必须晚于生效时间`)
        return
      }
    }
    appsMut.mutate({
      id: appsTarget.id,
      appSubscriptions: enabledList.map((d) => ({
        appCode: d.appCode,
        effectiveFrom: d.effectiveFrom!.toDate().toISOString(),
        effectiveTo: d.effectiveTo ? d.effectiveTo.toDate().toISOString() : null,
      })),
    })
  }

  return (
    <div className="tq-page">
      {ctxHolder}
      <WorkspaceList
        preserveTableOnEmpty
        search={{
          defaultVisibleCount: 4,
          loading: tenantsQ.isFetching,
          onSearch: () => {
            resetPage()
            void tenantsQ.refetch()
          },
          onReset: () => {
            setFilters({ name: '', code: '', status: '' })
            resetPage()
          },
          items: [
            <Input
              key="name"
              placeholder="租户名称"
              style={{ width: '100%' }}
              value={filters.name}
              onChange={(e) => {
                setFilters((f) => ({ ...f, name: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="code"
              placeholder="租户编码"
              style={{ width: '100%' }}
              value={filters.code}
              onChange={(e) => {
                setFilters((f) => ({ ...f, code: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="status"
              placeholder="全部状态"
              style={{ width: '100%' }}
              value={filters.status || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, status: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[...STATUS_FILTER_OPTIONS]}
            />,
          ],
        }}
        actions={
          <Space size={8}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null)
                form.resetFields()
                form.setFieldsValue({
                  status: 'ACTIVE',
                  subscribedApps: ['tianquan'],
                  initialValidityPreset: 'FOREVER',
                })
                setModalOpen(true)
              }}
            >
              新增租户
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<TenantItem>
            rowKey="id"
            loading={tenantsQ.isPending}
            dataSource={tenantsQ.data?.records ?? []}
            locale={{ emptyText: '暂无租户数据' }}
            columns={[
              { title: '租户名称', dataIndex: 'name', width: 170, fieldType: 'text', strong: true },
              { title: '租户编码', dataIndex: 'code', width: 120, fieldType: 'text', code: true },
              {
                title: '子域名',
                dataIndex: 'subdomain',
                width: 120,
                fieldType: 'text',
                mono: true,
                sortValue: (r) =>
                  r.subdomain ||
                  (r.domain?.endsWith(`.${baseDomain}`) ? r.domain.slice(0, -(baseDomain.length + 1)) : ''),
                filterValue: (r) =>
                  r.subdomain ||
                  (r.domain?.endsWith(`.${baseDomain}`) ? r.domain.slice(0, -(baseDomain.length + 1)) : ''),
                render: (_: unknown, r: TenantItem) => {
                  const sub =
                    r.subdomain ||
                    (r.domain?.endsWith(`.${baseDomain}`) ? r.domain.slice(0, -(baseDomain.length + 1)) : '')
                  return <WorkspaceEllipsisText value={sub} mono />
                },
              },
              {
                title: '访问域名',
                dataIndex: 'domain',
                width: 250,
                fieldType: 'text',
                render: (v: string) =>
                  v ? (
                    <Tooltip title={`https://${v}/portal/`}>
                      <a
                        href={`https://${v}/portal/`}
                        target="_blank"
                        rel="noreferrer"
                        className="tq-mono"
                        style={{
                          display: 'inline-block',
                          maxWidth: 230,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          verticalAlign: 'middle',
                        }}
                      >
                        {v}
                      </a>
                    </Tooltip>
                  ) : (
                    '—'
                  ),
              },
              {
                title: 'Cilium 路由',
                dataIndex: 'routeSyncStatus',
                width: 135,
                fieldType: 'enum',
                filterOptions: ROUTE_SYNC_FILTER_OPTIONS,
                filterValue: (r) => r.routeSyncStatus || 'PENDING',
                render: (v: string, r: TenantItem) => routeSyncTag(v, r.routeSyncMessage, r.routeSyncedAt),
              },
              {
                title: '数据初始化',
                dataIndex: 'bootstrapStatus',
                width: 125,
                fieldType: 'enum',
                filterOptions: BOOTSTRAP_STATUS_OPTIONS,
                filterValue: (r) => r.bootstrapStatus || 'NOT_TRIGGERED',
                render: (_: string, r: TenantItem) =>
                  bootstrapStatusTag(r, () => setBootstrapLogTarget(r)),
              },
              {
                title: '已开通应用',
                dataIndex: 'subscribedApps',
                width: 240,
                fieldType: 'text',
                sortValue: (r) => r.appSubscriptions?.length ?? r.subscribedApps?.length ?? 0,
                filterValue: (r) =>
                  (r.appSubscriptions?.length ?? 0) > 0
                    ? (r.appSubscriptions ?? []).map(
                        (s) => `${s.appCode} ${s.appName || appNameMap.get(s.appCode) || ''} ${APP_VALIDITY_META[s.validityStatus]?.label ?? ''}`,
                      )
                    : (r.subscribedApps ?? []),
                render: (_apps: string[], r: TenantItem) => {
                  const subs: TenantAppSubscriptionItem[] =
                    r.appSubscriptions && r.appSubscriptions.length > 0
                      ? r.appSubscriptions
                      : (r.subscribedApps ?? []).map((code) => ({
                          appCode: code,
                          appName: appNameMap.get(code) ?? code,
                          effectiveFrom: '',
                          effectiveTo: null,
                          validityStatus: 'ACTIVE',
                        }))
                  const activeCount = subs.filter((s) => s.validityStatus === 'ACTIVE').length
                  return (
                    <WorkspaceOverflowTags
                      maxVisible={2}
                      alwaysShowPopover={subs.length > 0}
                      popoverTitle={`开通应用及有效期（生效 ${activeCount} / 共 ${subs.length} · ${browserTz}）`}
                      items={subs.map((s) => {
                        const meta = APP_VALIDITY_META[s.validityStatus] ?? APP_VALIDITY_META.ACTIVE
                        const displayName = s.appName || appNameMap.get(s.appCode) || s.appCode
                        return {
                          key: s.appCode,
                          label: s.validityStatus === 'ACTIVE' ? displayName : `${displayName} (${meta.label})`,
                          detail: `(${s.appCode})`,
                          color: meta.tagColor,
                        }
                      })}
                      renderPopoverContent={() => (
                        <div className="tq-popover-list" style={{ minWidth: 380 }}>
                          {subs.map((s) => {
                            const meta = APP_VALIDITY_META[s.validityStatus] ?? APP_VALIDITY_META.ACTIVE
                            const displayName = s.appName || appNameMap.get(s.appCode) || s.appCode
                            return (
                              <div
                                key={s.appCode}
                                className="tq-popover-row"
                                style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}
                              >
                                <Flex justify="space-between" align="center" gap={8}>
                                  <Space size={6}>
                                    <strong>{displayName}</strong>
                                    <span className="tq-mono" style={{ color: '#64748B' }}>
                                      {s.appCode}
                                    </span>
                                  </Space>
                                  <Tag color={meta.color} style={{ margin: 0 }}>
                                    {meta.label}
                                  </Tag>
                                </Flex>
                                <div className="tq-mono" style={{ fontSize: 12, color: '#475569', lineHeight: 1.6 }}>
                                  <div>生效时间：{s.effectiveFrom ? formatLocalDateTime(s.effectiveFrom) : '已生效'}</div>
                                  <div>失效时间：{s.effectiveTo ? formatLocalDateTime(s.effectiveTo) : '长期有效'}</div>
                                  {s.updatedAt && <div>编辑时间：{formatLocalDateTime(s.updatedAt)}</div>}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    />
                  )
                },
              },
              {
                title: '租户管理员',
                dataIndex: 'adminUsers',
                width: 210,
                fieldType: 'text',
                sortValue: (r) => r.adminUsers?.length ?? 0,
                filterValue: (r) =>
                  (r.adminUsers ?? []).map((a) => `${a.realName} ${a.username}`),
                render: (admins: TenantAdminUserItem[] | undefined) => {
                  const list = admins ?? []
                  return list.length > 0 ? (
                    <WorkspaceOverflowTags
                      maxVisible={2}
                      alwaysShowPopover
                      popoverTitle={`租户管理员 (${list.length})`}
                      items={list.map((a) => ({
                        key: a.userId,
                        label: `${a.realName || a.username} (${a.username})`,
                        color: a.superAdmin ? 'gold' : 'purple',
                      }))}
                      renderPopoverContent={() => (
                        <div className="tq-popover-list">
                          {list.map((a) => (
                            <div key={a.userId} className="tq-popover-row">
                              <Space size={6}>
                                <strong>{a.realName || a.username}</strong>
                                <span className="tq-mono" style={{ color: '#64748B' }}>
                                  {a.username}
                                </span>
                                <Tag color={a.superAdmin ? 'gold' : 'purple'} style={{ margin: 0 }}>
                                  {a.roleName}
                                </Tag>
                              </Space>
                              <span className="tq-mono" style={{ color: '#64748B' }}>
                                {[a.mobile, a.email].filter(Boolean).join(' · ') || '已启用'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    />
                  ) : (
                    <Typography.Text type="secondary">未绑定</Typography.Text>
                  )
                },
              },
              { title: '联系人', dataIndex: 'contactName', width: 110, fieldType: 'text' },
              { title: '联系电话', dataIndex: 'contactPhone', width: 140, fieldType: 'text', mono: true },
              { title: '备注', dataIndex: 'note', width: 180, fieldType: 'text' },
              {
                title: '状态',
                dataIndex: 'status',
                width: 100,
                fieldType: 'enum',
                filterOptions: STATUS_FILTER_OPTIONS,
                render: statusTag,
              },
              {
                title: '操作',
                key: 'actions',
                isAction: true,
                render: (_, r) => (
                  <>
                    <Button
                      type="link"
                      size="small"
                      icon={<UserSwitchOutlined />}
                      onClick={() => {
                        setAdminTarget(r)
                        setCreateNewAdmin(false)
                        const boundTenantAdminIds = (r.adminUsers ?? [])
                          .filter((a) => !a.superAdmin)
                          .map((a) => a.userId)
                        adminForm.resetFields()
                        adminForm.setFieldsValue({ userIds: boundTenantAdminIds })
                      }}
                    >
                      绑定管理员
                    </Button>
                    <Popconfirm
                      title={`确认向全局广播交换机 (${gatewayMetaQ.data?.bootstrapExchange || 'stellar.tenant.bootstrap.fanout'}) 发送租户「${r.name}」的数据初始化消息？下游业务系统订阅后将执行幂等基础配置初始化。`}
                      onConfirm={() => bootstrapMut.mutate(r.id)}
                    >
                      <Button
                        type="link"
                        size="small"
                        icon={<ThunderboltOutlined />}
                        loading={bootstrapMut.isPending && bootstrapMut.variables === r.id}
                      >
                        数据初始化
                      </Button>
                    </Popconfirm>
                    <Button
                      type="link"
                      size="small"
                      icon={<CloudUploadOutlined />}
                      loading={syncRouteMut.isPending && syncRouteMut.variables === r.id}
                      onClick={() => syncRouteMut.mutate(r.id)}
                    >
                      下发路由
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      icon={<AppstoreOutlined />}
                      onClick={() => openAppsModal(r)}
                    >
                      开通应用
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => {
                        setEditing(r)
                        form.setFieldsValue({
                          ...r,
                          subdomain:
                            r.subdomain ||
                            (r.domain?.endsWith(`.${baseDomain}`) ? r.domain.slice(0, -(baseDomain.length + 1)) : ''),
                        })
                        setModalOpen(true)
                      }}
                    >
                      编辑
                    </Button>
                    {r.code !== 'control' && (
                      <Popconfirm
                        title={`确认删除租户「${r.name}」并回收其 Cilium 路由？`}
                        onConfirm={() => deleteMut.mutate(r.id)}
                      >
                        <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                          删除
                        </Button>
                      </Popconfirm>
                    )}
                  </>
                ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(tenantsQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(tenantsQ)}
      />

      <Modal
        title={editing ? `编辑租户 · ${editing.name}` : '新增租户'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(v: Record<string, unknown>) => {
            if (editing) {
              saveMut.mutate(v)
              return
            }
            const rawCodes = Array.isArray(v.subscribedApps) ? (v.subscribedApps as string[]) : ['tianquan']
            const codes = Array.from(new Set(['tianquan', ...rawCodes]))
            const preset = String(v.initialValidityPreset || 'FOREVER')
            const now = dayjs().startOf('second')
            const toIso =
              preset === '1Y'
                ? now.add(1, 'year').toDate().toISOString()
                : preset === '3Y'
                  ? now.add(3, 'year').toDate().toISOString()
                  : null
            const payload: Record<string, unknown> = { ...v }
            delete payload.initialValidityPreset
            payload.appSubscriptions = codes.map((appCode) => ({
              appCode,
              effectiveFrom: now.toDate().toISOString(),
              effectiveTo: toIso,
            }))
            saveMut.mutate(payload)
          }}
        >
          <Form.Item name="name" label="租户名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="code"
            label="租户编码"
            rules={[
              { required: true, message: '请输入租户编码' },
              { pattern: /^[a-z0-9](?:[a-z0-9-]{0,31}[a-z0-9])?$/, message: '仅支持小写字母、数字和中划线' },
            ]}
          >
            <Input
              disabled={Boolean(editing)}
              placeholder="如 acme / east-corp"
              onChange={(e) => {
                if (!editing && !form.isFieldTouched('subdomain')) {
                  form.setFieldValue('subdomain', e.target.value.toLowerCase())
                }
              }}
            />
          </Form.Item>
          <Form.Item
            name="subdomain"
            label="租户子域名"
            rules={[
              { required: true, message: '请输入租户子域名' },
              {
                pattern: /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
                message: '仅支持小写字母、数字和中划线，且不能以中划线开头或结尾',
              },
            ]}
          >
            <Input addonAfter={`.${baseDomain}`} placeholder="如 acme" />
          </Form.Item>
          <Space style={{ width: '100%' }} size={12}>
            <Form.Item name="contactName" label="联系人" style={{ flex: 1 }}>
              <Input />
            </Form.Item>
            <Form.Item name="contactPhone" label="联系电话" style={{ flex: 1 }}>
              <Input />
            </Form.Item>
          </Space>
          {!editing && (
            <>
              <Space style={{ width: '100%' }} size={12} align="start">
                <Form.Item name="subscribedApps" label="初始开通应用（天权默认必选）" style={{ flex: 2 }}>
                  <Select
                    mode="multiple"
                    placeholder="选择需要开通的应用"
                    onChange={(vals: string[]) => {
                      if (!vals.includes('tianquan')) {
                        form.setFieldValue('subscribedApps', ['tianquan', ...vals])
                      }
                    }}
                    options={(allApps.length > 0
                      ? allApps
                      : [{ appCode: 'tianquan', appName: '天权 · 身份与权限治理', domain: 'ziwei', defaultPath: '/iam/staffs', status: 'ACTIVE', menus: [] }]
                    ).map((a) => ({
                      value: a.appCode,
                      label: `${a.appName} (${a.appCode})`,
                      disabled: a.appCode === 'tianquan',
                    }))}
                  />
                </Form.Item>
                <Form.Item name="initialValidityPreset" label="初始有效期（创建后可逐应用调整）" style={{ flex: 1 }}>
                  <Select
                    options={[
                      { value: 'FOREVER', label: '长期有效' },
                      { value: '1Y', label: '自当前起 1 年' },
                      { value: '3Y', label: '自当前起 3 年' },
                    ]}
                  />
                </Form.Item>
              </Space>
              <Form.Item name="adminUserIds" label="绑定初始租户管理员账号（可选，创建后也可随时绑定或新建）">
                <Select
                  mode="multiple"
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="选择已有全局用户作为租户管理员"
                  options={(usersQ.data ?? [])
                    .filter((u) => u.status === 'ACTIVE')
                    .map((u) => ({
                      value: u.id,
                      label: `${u.realName} (${u.username})`,
                    }))}
                />
              </Form.Item>
            </>
          )}
          <Form.Item name="status" label="状态">
            <Select options={[...STATUS_FILTER_OPTIONS]} />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`绑定租户管理员账号 · ${adminTarget?.name ?? ''}`}
        open={Boolean(adminTarget)}
        width={580}
        onCancel={() => {
          setAdminTarget(null)
          setCreateNewAdmin(false)
        }}
        onOk={() => void adminForm.submit()}
        okText="保存绑定"
        confirmLoading={bindAdminsMut.isPending}
      >
        <Form
          form={adminForm}
          layout="vertical"
          onFinish={(values: {
            userIds?: number[]
            newUsername?: string
            newRealName?: string
            newPassword?: string
            newMobile?: string
            newEmail?: string
          }) => {
            if (!adminTarget) return
            const payload: Record<string, unknown> = {
              userIds: values.userIds ?? [],
            }
            if (createNewAdmin && values.newUsername?.trim()) {
              payload.newAdmin = {
                username: values.newUsername.trim(),
                realName: values.newRealName?.trim() || values.newUsername.trim(),
                password: values.newPassword,
                mobile: values.newMobile?.trim() || '',
                email: values.newEmail?.trim() || '',
              }
            }
            bindAdminsMut.mutate({ id: adminTarget.id, payload })
          }}
        >
          {(adminTarget?.adminUsers ?? []).some((a) => a.superAdmin) && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              message={`平台系统超级管理员（${(adminTarget?.adminUsers ?? [])
                .filter((a) => a.superAdmin)
                .map((a) => `${a.realName} / ${a.username}`)
                .join('、')}）已默认拥有总控权限，下方可额外绑定或调整租户管理员。`}
            />
          )}
          <Form.Item
            name="userIds"
            label="已绑定的租户管理员账号（可多选已有全局用户，取消勾选即解除该租户的租户管理员绑定）"
          >
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="搜索登录账号或姓名选择全局用户"
              options={(usersQ.data ?? [])
                .filter((u) => u.status === 'ACTIVE')
                .map((u) => ({
                  value: u.id,
                  label: `${u.realName} (${u.username})${u.mobile ? ` · ${u.mobile}` : ''}`,
                }))}
            />
          </Form.Item>

          <Divider plain style={{ margin: '12px 0' }}>
            <Space size={8}>
              <span>同时新建管理员账号并绑定</span>
              <Switch size="small" checked={createNewAdmin} onChange={setCreateNewAdmin} />
            </Space>
          </Divider>

          {createNewAdmin && (
            <div className="tq-subcard" style={{ marginBottom: 0 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
                <Form.Item
                  name="newUsername"
                  label="登录账号"
                  rules={[{ required: true, message: '请输入新管理员登录账号' }]}
                >
                  <Input placeholder={`如 ${adminTarget?.code || 'tenant'}-admin`} />
                </Form.Item>
                <Form.Item
                  name="newRealName"
                  label="真实姓名"
                  rules={[{ required: true, message: '请输入管理员姓名' }]}
                >
                  <Input placeholder="如 企业管理员" />
                </Form.Item>
                <Form.Item
                  name="newPassword"
                  label="初始登录密码"
                  rules={[{ required: true, message: '请输入初始登录密码' }]}
                >
                  <Input.Password placeholder="设置登录密码" />
                </Form.Item>
                <Form.Item name="newMobile" label="手机号">
                  <Input placeholder="选填" />
                </Form.Item>
              </div>
              <Form.Item name="newEmail" label="邮箱" style={{ marginBottom: 0 }}>
                <Input placeholder="选填" />
              </Form.Item>
            </div>
          )}
        </Form>
      </Modal>

      <Modal
        title={`开通应用及有效期配置 · ${appsTarget?.name ?? ''}`}
        open={Boolean(appsTarget)}
        width={960}
        onCancel={() => {
          setAppsTarget(null)
          setAppDrafts([])
        }}
        onOk={handleSaveAppsModal}
        okText="保存配置"
        confirmLoading={appsMut.isPending}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title="未到生效时间或已过失效时间的应用将自动暂停工作台入口与运行时权限（保留该租户已配置的角色权限，续期后自动恢复）；仅取消勾选“开通”时才会级联裁剪关联角色权限。"
        />
        <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 12 }}>
          <Space wrap size={8}>
            <Button
              size="small"
              onClick={() => {
                const now = dayjs().startOf('second')
                setAppDrafts((prev) =>
                  prev.map((d) => ({
                    ...d,
                    enabled: true,
                    effectiveFrom: d.effectiveFrom ?? now,
                  })),
                )
              }}
            >
              全选全部应用 ({appDrafts.length})
            </Button>
            <Divider type="vertical" />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              已勾选应用批量填充有效期：
            </Typography.Text>
            <Button size="small" onClick={() => applyBatchValidity(1)}>
              批量设为 1 年
            </Button>
            <Button size="small" onClick={() => applyBatchValidity(3)}>
              批量设为 3 年
            </Button>
            <Button size="small" onClick={() => applyBatchValidity(null)}>
              批量设为长期有效
            </Button>
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            当前时区：{browserTz}
          </Typography.Text>
        </Flex>

        <Table<DraftAppSubscription>
          rowKey="appCode"
          size="small"
          pagination={false}
          dataSource={appDrafts}
          columns={[
            {
              title: '开通',
              dataIndex: 'enabled',
              width: 62,
              align: 'center',
              render: (_: boolean, d: DraftAppSubscription) => (
                <Checkbox
                  checked={d.enabled}
                  disabled={d.appCode === 'tianquan'}
                  aria-label={`开通 ${d.appName}`}
                  onChange={(e) => {
                    const checked = e.target.checked
                    const now = dayjs().startOf('second')
                    updateAppDraft(d.appCode, (prev) => ({
                      ...prev,
                      enabled: d.appCode === 'tianquan' ? true : checked,
                      effectiveFrom: checked ? prev.effectiveFrom ?? now : prev.effectiveFrom,
                    }))
                  }}
                />
              ),
            },
            {
              title: '应用名称 / 编码',
              dataIndex: 'appName',
              width: 210,
              render: (_: string, d: DraftAppSubscription) => (
                <Space size={6} wrap={false}>
                  <span style={{ fontWeight: d.enabled ? 600 : 400, color: d.enabled ? undefined : '#94A3B8' }}>
                    {d.appName}
                  </span>
                  <Tag style={{ margin: 0 }} className="tq-mono">
                    {d.appCode}
                  </Tag>
                </Space>
              ),
            },
            {
              title: '效期状态',
              key: 'validityStatus',
              width: 92,
              render: (_: unknown, d: DraftAppSubscription) => {
                const st = computeDraftValidityStatus(d, Date.now())
                if (st === 'DISABLED') {
                  return <Tag style={{ margin: 0 }}>未开通</Tag>
                }
                if (st === 'INVALID') {
                  return (
                    <Tag color="error" style={{ margin: 0 }}>
                      时间无效
                    </Tag>
                  )
                }
                const meta = APP_VALIDITY_META[st]
                return (
                  <Tag color={meta.color} style={{ margin: 0 }}>
                    {meta.label}
                  </Tag>
                )
              },
            },
            {
              title: '生效时间',
              key: 'effectiveFrom',
              width: 205,
              render: (_: unknown, d: DraftAppSubscription) =>
                d.enabled ? (
                  <DatePicker
                    size="small"
                    showTime
                    allowClear={false}
                    format="YYYY-MM-DD HH:mm:ss"
                    style={{ width: '100%' }}
                    value={d.effectiveFrom}
                    placeholder="选择生效时间"
                    onChange={(val) =>
                      updateAppDraft(d.appCode, (prev) => ({
                        ...prev,
                        effectiveFrom: val,
                      }))
                    }
                  />
                ) : (
                  <Typography.Text type="secondary">—</Typography.Text>
                ),
            },
            {
              title: '失效时间（留空为长期有效）',
              key: 'effectiveTo',
              width: 225,
              render: (_: unknown, d: DraftAppSubscription) =>
                d.enabled ? (
                  <DatePicker
                    size="small"
                    showTime
                    allowClear
                    format="YYYY-MM-DD HH:mm:ss"
                    style={{ width: '100%' }}
                    value={d.effectiveTo}
                    placeholder="长期有效（留空永不过期）"
                    presets={[
                      { label: '自当前起 30 天', value: () => dayjs().startOf('second').add(30, 'day') },
                      { label: '自当前起半年', value: () => dayjs().startOf('second').add(6, 'month') },
                      { label: '自当前起 1 年', value: () => dayjs().startOf('second').add(1, 'year') },
                      { label: '自当前起 3 年', value: () => dayjs().startOf('second').add(3, 'year') },
                    ]}
                    onChange={(val) =>
                      updateAppDraft(d.appCode, (prev) => ({
                        ...prev,
                        effectiveTo: val ?? null,
                      }))
                    }
                  />
                ) : (
                  <Typography.Text type="secondary">—</Typography.Text>
                ),
            },
            {
              title: '编辑时间',
              key: 'updatedAt',
              width: 165,
              render: (_: unknown, d: DraftAppSubscription) => {
                if (!d.enabled) {
                  return <Typography.Text type="secondary">—</Typography.Text>
                }
                const modified =
                  !d.originalFromIso ||
                  !sameSecondDayjs(d.effectiveFrom, d.originalFromIso) ||
                  !sameSecondDayjs(d.effectiveTo, d.originalToIso)
                if (!d.updatedAt) {
                  return <Tag color="processing" style={{ margin: 0 }}>新增待保存</Tag>
                }
                return (
                  <Tooltip
                    title={
                      modified
                        ? `上次编辑：${formatLocalDateTime(d.updatedAt)}（本次已修改，保存后自动更新编辑时间）`
                        : `最近编辑时间：${formatLocalDateTime(d.updatedAt)}`
                    }
                  >
                    <span className="tq-mono" style={{ fontSize: 12, color: modified ? '#D97706' : '#475569' }}>
                      {formatLocalDateTime(d.updatedAt)}
                    </span>
                  </Tooltip>
                )
              },
            },
          ]}
        />
      </Modal>

      <Modal
        title={`租户数据初始化广播记录 · ${bootstrapLogTarget?.name ?? ''}`}
        open={Boolean(bootstrapLogTarget)}
        width={840}
        onCancel={() => setBootstrapLogTarget(null)}
        footer={
          <Space>
            {bootstrapLogTarget && (
              <Button
                type="primary"
                icon={<ThunderboltOutlined />}
                loading={bootstrapMut.isPending && bootstrapMut.variables === bootstrapLogTarget.id}
                onClick={() => bootstrapMut.mutate(bootstrapLogTarget.id)}
              >
                立即重发初始化消息
              </Button>
            )}
            <Button onClick={() => setBootstrapLogTarget(null)}>关闭</Button>
          </Space>
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title={`绑定租户管理员或点击“数据初始化”时，天权向 RabbitMQ Fanout 广播交换机 (${gatewayMetaQ.data?.bootstrapExchange || 'stellar.tenant.bootstrap.fanout'}) 投递初始化事件；下游全局业务服务各自绑定队列订阅并执行幂等初始化。`}
        />
        <Table<TenantBootstrapEventItem>
          rowKey="id"
          size="small"
          loading={bootstrapEventsQ.isPending}
          pagination={false}
          dataSource={bootstrapEventsQ.data ?? []}
          expandable={{
            expandedRowRender: (evt) => (
              <pre
                className="tq-mono"
                style={{
                  margin: 0,
                  padding: '8px 12px',
                  fontSize: 12,
                  background: '#F8FAFC',
                  borderRadius: 6,
                  maxHeight: 220,
                  overflow: 'auto',
                }}
              >
                {JSON.stringify(evt.payload, null, 2)}
              </pre>
            ),
          }}
          columns={[
            { title: '事件 ID', dataIndex: 'eventId', width: 220, className: 'tq-mono' },
            {
              title: '触发方式',
              dataIndex: 'triggerSource',
              width: 130,
              render: (v: string) =>
                v === 'BIND_ADMIN' ? (
                  <Tag color="blue" style={{ margin: 0 }}>
                    绑定管理员触发
                  </Tag>
                ) : (
                  <Tag color="purple" style={{ margin: 0 }}>
                    手动触发/重发
                  </Tag>
                ),
            },
            {
              title: '投递状态',
              dataIndex: 'publishStatus',
              width: 110,
              render: (v: string) => {
                const color = v === 'PUBLISHED' ? 'success' : v === 'FAILED' ? 'error' : 'processing'
                const label = v === 'PUBLISHED' ? '已广播 MQ' : v === 'FAILED' ? '投递失败' : '本地已落库'
                return (
                  <Tag color={color} style={{ margin: 0 }}>
                    {label}
                  </Tag>
                )
              },
            },
            { title: '广播回执', dataIndex: 'publishMessage' },
            {
              title: '广播时间',
              dataIndex: 'createdAt',
              width: 165,
              className: 'tq-mono',
              render: (v?: string) => (v ? formatLocalDateTime(v) : '—'),
            },
          ]}
        />
      </Modal>
    </div>
  )
}

// ============================================================================
// 2. 监管区划 (/iam/regions)
// ============================================================================
export function RegionsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState<{ name: string; code: string; levelNo?: number; status: string }>({
    name: '',
    code: '',
    status: '',
  })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [levelOpen, setLevelOpen] = useState(false)
  const [editing, setEditing] = useState<RegionItem | null>(null)
  const [form] = Form.useForm()
  const [levelForm] = Form.useForm()

  const levelsQ = useQuery({
    queryKey: ['tq', 'region-levels'],
    queryFn: () => api.request<RegionLevelItem[]>('/api/v1/tianquan/region-levels'),
  })
  const allRegionsQ = useQuery({
    queryKey: ['tq', 'regions-all'],
    queryFn: () => api.request<RegionItem[]>('/api/v1/tianquan/regions'),
  })
  const regionsQ = useQuery({
    queryKey: ['tq', 'regions-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<RegionItem>>('/api/v1/tianquan/regions/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })

  const saveMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editing
        ? api.request(`/api/v1/tianquan/regions/${editing.id}`, { method: 'PUT', body: v })
        : api.request('/api/v1/tianquan/regions', { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success(editing ? '区划已更新' : '区划已新增')
      setModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'regions-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'regions-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const delMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/regions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('区划已删除')
      void qc.invalidateQueries({ queryKey: ['tq', 'regions-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'regions-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const saveLevelsMut = useMutation({
    mutationFn: (levels: RegionLevelItem[]) =>
      api.request('/api/v1/tianquan/region-levels', { method: 'PUT', body: levels }),
    onSuccess: () => {
      msg.success('监管区划层级设置已保存')
      setLevelOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'region-levels'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const levels = useMemo(() => levelsQ.data ?? [], [levelsQ.data])
  const allRegions = useMemo(() => allRegionsQ.data ?? [], [allRegionsQ.data])
  const levelName = (no: number) => levels.find((l) => l.levelNo === no)?.levelName ?? `第 ${no} 级`

  return (
    <div className="tq-page">
      {ctxHolder}
      <WorkspaceList
        preserveTableOnEmpty
        search={{
          defaultVisibleCount: 4,
          loading: regionsQ.isFetching,
          onSearch: () => {
            resetPage()
            void regionsQ.refetch()
          },
          onReset: () => {
            setFilters({ name: '', code: '', status: '' })
            resetPage()
          },
          items: [
            <Input
              key="name"
              placeholder="区划名称"
              style={{ width: '100%' }}
              value={filters.name}
              onChange={(e) => {
                setFilters((f) => ({ ...f, name: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="code"
              placeholder="区划编码"
              style={{ width: '100%' }}
              value={filters.code}
              onChange={(e) => {
                setFilters((f) => ({ ...f, code: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="levelNo"
              placeholder="全部层级"
              style={{ width: '100%' }}
              value={filters.levelNo}
              onChange={(v) => {
                setFilters((f) => ({ ...f, levelNo: v }))
                resetPage()
              }}
              allowClear
              options={levels.map((l) => ({ value: l.levelNo, label: `${l.levelNo}级 · ${l.levelName}` }))}
            />,
            <Select
              key="status"
              placeholder="全部状态"
              style={{ width: '100%' }}
              value={filters.status || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, status: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[...STATUS_FILTER_OPTIONS]}
            />,
          ],
        }}
        actions={
          <Space size={8}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null)
                form.resetFields()
                form.setFieldsValue({ status: 'ACTIVE' })
                setModalOpen(true)
              }}
            >
              新增区划
            </Button>
            <Button
              icon={<SettingOutlined />}
              onClick={() => {
                levelForm.setFieldsValue({
                  levels: levels.length ? levels : [{ levelNo: 1, levelName: '省 / 直辖市' }],
                })
                setLevelOpen(true)
              }}
            >
              监管区划层级设置
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<RegionItem>
            rowKey="id"
            loading={regionsQ.isPending}
            dataSource={regionsQ.data?.records ?? []}
            locale={{ emptyText: '暂无监管区划数据' }}
            columns={[
              {
                title: '区划名称',
                dataIndex: 'name',
                width: 190,
                fieldType: 'text',
                render: (v: string) => (
                  <Space size={6}>
                    <EnvironmentOutlined style={{ color: '#315ACB' }} />
                    <WorkspaceEllipsisText value={v} strong maxWidth={150} />
                  </Space>
                ),
              },
              { title: '区划编码', dataIndex: 'code', width: 150, fieldType: 'text', code: true },
              {
                title: '监管层级',
                dataIndex: 'levelNo',
                width: 150,
                fieldType: 'enum',
                filterOptions: levels.map((l) => ({ label: `${l.levelNo}级 · ${l.levelName}`, value: l.levelNo })),
                render: (v: number) => (
                  <Tag color="processing" style={{ margin: 0 }}>
                    {v}级 · {levelName(v)}
                  </Tag>
                ),
              },
              {
                title: '上级区划',
                dataIndex: 'parentId',
                width: 170,
                fieldType: 'text',
                sortValue: (r) => allRegions.find((x) => x.id === r.parentId)?.name ?? '',
                filterValue: (r) => allRegions.find((x) => x.id === r.parentId)?.name ?? '顶级区划',
                render: (pid: number | null) => (
                  <WorkspaceEllipsisText
                    value={allRegions.find((x) => x.id === pid)?.name ?? '顶级区划'}
                    maxWidth={150}
                  />
                ),
              },
              { title: '排序号', dataIndex: 'sortOrder', width: 100, fieldType: 'number', mono: true },
              {
                title: '状态',
                dataIndex: 'status',
                width: 100,
                fieldType: 'enum',
                filterOptions: STATUS_FILTER_OPTIONS,
                render: statusTag,
              },
              {
                title: '操作',
                key: 'actions',
                isAction: true,
                render: (_, r) => (
                  <>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => {
                        setEditing(r)
                        form.setFieldsValue(r)
                        setModalOpen(true)
                      }}
                    >
                      编辑
                    </Button>
                    <Popconfirm title={`确认删除区划「${r.name}」？`} onConfirm={() => delMut.mutate(r.id)}>
                      <Button type="link" danger size="small">
                        删除
                      </Button>
                    </Popconfirm>
                  </>
                ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(regionsQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(regionsQ)}
      />

      <Modal
        title={editing ? `编辑区划 · ${editing.name}` : '新增区划'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <Form.Item name="parentId" label="上级区划（留空则为顶级区划）">
            <Select
              allowClear
              placeholder="顶级区划"
              options={allRegions
                .filter((x) => x.id !== editing?.id)
                .map((x) => ({ value: x.id, label: `${x.name} (${x.code})` }))}
            />
          </Form.Item>
          <Form.Item name="name" label="区划名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="code" label="区划编码" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select options={[...STATUS_FILTER_OPTIONS]} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="监管区划层级设置"
        open={levelOpen}
        onCancel={() => setLevelOpen(false)}
        onOk={() => void levelForm.submit()}
        confirmLoading={saveLevelsMut.isPending}
      >
        <Form
          form={levelForm}
          layout="vertical"
          onFinish={(v: { levels: RegionLevelItem[] }) =>
            saveLevelsMut.mutate(v.levels.map((x, i) => ({ levelNo: i + 1, levelName: x.levelName })))
          }
        >
          <Form.List name="levels">
            {(fields, { add, remove }) => (
              <>
                {fields.map((f, idx) => (
                  <Space key={f.key} align="baseline" style={{ display: 'flex', marginBottom: 8 }}>
                    <Tag color="blue">第 {idx + 1} 级</Tag>
                    <Form.Item
                      {...f}
                      name={[f.name, 'levelName']}
                      rules={[{ required: true, message: '请输入层级名称' }]}
                      style={{ marginBottom: 0, width: 280 }}
                    >
                      <Input placeholder="例如：省 / 直辖市" />
                    </Form.Item>
                    {fields.length > 1 && (
                      <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(f.name)} />
                    )}
                  </Space>
                ))}
                <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add({ levelName: '' })}>
                  添加下级层级
                </Button>
              </>
            )}
          </Form.List>
        </Form>
      </Modal>
    </div>
  )
}

// ============================================================================
// 3. 组织管理 (/iam/organizations) — 6 大企业建模分组 + 对接天枢企业建模基础资料
// ============================================================================
const ORG_FORM_OPTIONS = [
  { value: 'COMPANY', label: '公司' },
  { value: 'BRANCH', label: '分公司' },
  { value: 'DIVISION', label: '事业部' },
  { value: 'FACTORY', label: '工厂' },
  { value: 'STORE', label: '门店' },
  { value: 'OFFICE', label: '办事处' },
  { value: 'DEPT', label: '部门' },
  { value: 'TEAM', label: '团队' },
] as const

const TAXPAYER_TYPE_OPTIONS = [
  { value: 'GENERAL', label: '一般纳税人' },
  { value: 'SMALL_SCALE', label: '小规模纳税人' },
  { value: 'OVERSEAS', label: '境外纳税主体' },
  { value: 'TAX_EXEMPT', label: '免税 / 非盈利主体' },
] as const

interface AdminRegionCascaderNode {
  value: number
  label: string
  children?: AdminRegionCascaderNode[]
}

async function fetchTianshuModeling<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): Promise<T[]> {
  try {
    const params = new URLSearchParams()
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== '') params.set(k, String(v))
      }
    }
    const qs = params.toString()
    const url = `/tianshu/api/v1/tianshu/modeling${path}${qs ? `?${qs}` : ''}`
    const token = localStorage.getItem('stellar.tianquan.access_token')
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`
    const resp = await fetch(url, { headers })
    if (!resp.ok) return []
    const env = (await resp.json()) as { success?: boolean; data?: T[] }
    return env.success && Array.isArray(env.data) ? env.data : []
  } catch {
    return []
  }
}

function buildAdminRegionCascader(
  regions: readonly ModelingAdminRegionRef[],
  countryCode?: string,
): AdminRegionCascaderNode[] {
  const filtered = countryCode
    ? regions.filter((r) => r.countryCode.toUpperCase() === countryCode.toUpperCase())
    : regions
  const byParent = new Map<number | null, ModelingAdminRegionRef[]>()
  for (const r of filtered) {
    const key = r.parentId ?? null
    const list = byParent.get(key) ?? []
    list.push(r)
    byParent.set(key, list)
  }
  const toNodes = (parentId: number | null): AdminRegionCascaderNode[] =>
    (byParent.get(parentId) ?? []).map((item) => {
      const children = toNodes(item.id)
      return {
        value: item.id,
        label: item.name,
        ...(children.length > 0 ? { children } : {}),
      }
    })
  return toNodes(null)
}

export function OrganizationsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState<{ name: string; code: string; regionId?: number; status: string }>({
    name: '',
    code: '',
    status: '',
  })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<OrgItem | null>(null)
  const [detailOrg, setDetailOrg] = useState<OrgItem | null>(null)
  const [form] = Form.useForm()

  const watchedAccounting = Form.useWatch('isAccountingOrg', form) as boolean | undefined
  const watchedCountry = (Form.useWatch('countryCode', form) as string | undefined) || 'CN'

  const orgsQ = useQuery({
    queryKey: ['tq', 'orgs-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<OrgItem>>('/api/v1/tianquan/organizations/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })
  const allOrgsQ = useQuery({
    queryKey: ['tq', 'orgs-all'],
    enabled: drawerOpen,
    queryFn: () => api.request<OrgItem[]>('/api/v1/tianquan/organizations'),
  })
  const regionsQ = useQuery({
    queryKey: ['tq', 'regions-all'],
    queryFn: () => api.request<RegionItem[]>('/api/v1/tianquan/regions'),
  })

  // Master data owned by Tianshu (企业建模基础资料)
  const currenciesQ = useQuery({
    queryKey: ['ts-ref', 'currencies'],
    staleTime: 60_000,
    queryFn: () => fetchTianshuModeling<ModelingCurrencyRef>('/currencies', { status: 'ACTIVE' }),
  })
  const functionTypesQ = useQuery({
    queryKey: ['ts-ref', 'function-types'],
    staleTime: 60_000,
    queryFn: () => fetchTianshuModeling<ModelingFunctionTypeRef>('/function-types', { status: 'ACTIVE' }),
  })
  const adminRegionsQ = useQuery({
    queryKey: ['ts-ref', 'admin-regions'],
    staleTime: 60_000,
    queryFn: () => fetchTianshuModeling<ModelingAdminRegionRef>('/admin-regions', { status: 'ACTIVE' }),
  })
  const taxIdTypesQ = useQuery({
    queryKey: ['ts-ref', 'tax-id-types'],
    staleTime: 60_000,
    queryFn: () => fetchTianshuModeling<ModelingTaxIdTypeRef>('/tax-id-types', { status: 'ACTIVE' }),
  })
  const industriesQ = useQuery({
    queryKey: ['ts-ref', 'industries'],
    staleTime: 60_000,
    queryFn: () => fetchTianshuModeling<ModelingIndustryRef>('/industries', { status: 'ACTIVE' }),
  })

  const saveMut = useMutation({
    mutationFn: (raw: Record<string, unknown>) => {
      const payload: Record<string, unknown> = {
        ...raw,
        establishedDate: raw.establishedDate && dayjs.isDayjs(raw.establishedDate)
          ? (raw.establishedDate as Dayjs).format('YYYY-MM-DD')
          : (raw.establishedDate ?? ''),
        businessTermEnd: raw.businessTermEnd && dayjs.isDayjs(raw.businessTermEnd)
          ? (raw.businessTermEnd as Dayjs).format('YYYY-MM-DD')
          : (raw.businessTermEnd ?? ''),
        adminRegionId: Array.isArray(raw.adminRegionPath) && raw.adminRegionPath.length > 0
          ? raw.adminRegionPath[raw.adminRegionPath.length - 1]
          : null,
      }
      return editing
        ? api.request(`/api/v1/tianquan/organizations/${editing.id}`, { method: 'PUT', body: payload })
        : api.request('/api/v1/tianquan/organizations', { method: 'POST', body: payload })
    },
    onSuccess: () => {
      msg.success(editing ? '组织已更新' : '组织已创建')
      setDrawerOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'orgs-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'orgs-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const delMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/organizations/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('组织已删除')
      void qc.invalidateQueries({ queryKey: ['tq', 'orgs-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'orgs-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const allOrgs = allOrgsQ.data ?? []
  const regions = useMemo(() => regionsQ.data ?? [], [regionsQ.data])
  const currencies = useMemo(() => currenciesQ.data ?? [], [currenciesQ.data])
  const functionTypes = useMemo(() => functionTypesQ.data ?? [], [functionTypesQ.data])
  const adminRegions = useMemo(() => adminRegionsQ.data ?? [], [adminRegionsQ.data])
  const taxIdTypes = useMemo(() => taxIdTypesQ.data ?? [], [taxIdTypesQ.data])
  const industries = useMemo(() => industriesQ.data ?? [], [industriesQ.data])

  const countries = useMemo(() => adminRegions.filter((r) => r.levelNo === 0), [adminRegions])
  const countryNameMap = useMemo(() => new Map(countries.map((c) => [c.code.toUpperCase(), c.name])), [countries])
  const currencyNameMap = useMemo(() => new Map(currencies.map((c) => [c.code.toUpperCase(), c.name])), [currencies])
  const funcNameMap = useMemo(() => new Map(functionTypes.map((f) => [f.code.toUpperCase(), f.name])), [functionTypes])
  const taxIdNameMap = useMemo(() => new Map(taxIdTypes.map((x) => [x.code.toUpperCase(), x.name])), [taxIdTypes])
  const industryNameMap = useMemo(() => new Map(industries.map((i) => [i.code.toUpperCase(), i.name])), [industries])
  const adminRegionNameMap = useMemo(() => new Map(adminRegions.map((a) => [a.id, a.name])), [adminRegions])

  const filteredFunctionTypes = useMemo(
    () =>
      functionTypes.filter(
        (f) => f.countryCode.toUpperCase() === watchedCountry.toUpperCase() || f.countryCode.toUpperCase() === 'GLOBAL',
      ),
    [functionTypes, watchedCountry],
  )
  const filteredTaxIdTypes = useMemo(
    () =>
      taxIdTypes.filter(
        (x) => x.countryCode.toUpperCase() === watchedCountry.toUpperCase() || x.countryCode.toUpperCase() === 'GLOBAL',
      ),
    [taxIdTypes, watchedCountry],
  )
  const filteredIndustries = useMemo(
    () =>
      industries.filter(
        (i) => i.countryCode.toUpperCase() === watchedCountry.toUpperCase() || i.countryCode.toUpperCase() === 'GLOBAL',
      ),
    [industries, watchedCountry],
  )
  const cascaderOptions = useMemo(
    () => buildAdminRegionCascader(adminRegions, watchedCountry),
    [adminRegions, watchedCountry],
  )

  const openCreateDrawer = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({
      orgForm: 'COMPANY',
      isAccountingOrg: false,
      accountingOrgType: 'LEGAL_ENTITY',
      countryCode: 'CN',
      currencyCode: 'CNY',
      functionTypeCodes: [],
      status: 'ACTIVE',
    })
    setDrawerOpen(true)
  }

  const openEditDrawer = (r: OrgItem) => {
    setEditing(r)
    form.resetFields()
    form.setFieldsValue({
      ...r,
      orgForm: r.orgForm || 'COMPANY',
      isAccountingOrg: Boolean(r.isAccountingOrg),
      accountingOrgType: r.accountingOrgType || 'LEGAL_ENTITY',
      countryCode: r.countryCode || 'CN',
      currencyCode: r.currencyCode || 'CNY',
      functionTypeCodes: r.functionTypeCodes ?? [],
      adminRegionPath: r.adminRegionPath ?? [],
      registrationNo: r.registrationNo || r.creditCode || '',
      establishedDate: r.establishedDate ? dayjs(r.establishedDate) : undefined,
      businessTermEnd: r.businessTermEnd ? dayjs(r.businessTermEnd) : undefined,
    })
    setDrawerOpen(true)
  }

  const orgFormLabel = (v?: string) => ORG_FORM_OPTIONS.find((x) => x.value === v)?.label ?? v ?? '公司'
  const taxpayerLabel = (v?: string) => TAXPAYER_TYPE_OPTIONS.find((x) => x.value === v)?.label ?? v ?? '—'

  return (
    <div className="tq-page">
      {ctxHolder}
      <WorkspaceList
        preserveTableOnEmpty
        search={{
          defaultVisibleCount: 4,
          loading: orgsQ.isFetching,
          onSearch: () => {
            resetPage()
            void orgsQ.refetch()
          },
          onReset: () => {
            setFilters({ name: '', code: '', status: '' })
            resetPage()
          },
          items: [
            <Input
              key="name"
              placeholder="组织名称"
              style={{ width: '100%' }}
              value={filters.name}
              onChange={(e) => {
                setFilters((f) => ({ ...f, name: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="code"
              placeholder="组织编码"
              style={{ width: '100%' }}
              value={filters.code}
              onChange={(e) => {
                setFilters((f) => ({ ...f, code: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="regionId"
              placeholder="所属监管区划"
              style={{ width: '100%' }}
              value={filters.regionId}
              onChange={(v) => {
                setFilters((f) => ({ ...f, regionId: v }))
                resetPage()
              }}
              allowClear
              options={regions.map((r) => ({ value: r.id, label: r.name }))}
            />,
            <Select
              key="status"
              placeholder="全部状态"
              style={{ width: '100%' }}
              value={filters.status || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, status: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[...STATUS_FILTER_OPTIONS]}
            />,
          ],
        }}
        actions={
          <Space size={8}>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateDrawer}>
              新增组织
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<OrgItem>
            rowKey="id"
            loading={orgsQ.isPending}
            dataSource={orgsQ.data?.records ?? []}
            locale={{ emptyText: '暂无组织数据' }}
            columns={[
              {
                title: '组织名称',
                dataIndex: 'name',
                width: 190,
                fieldType: 'text',
                render: (v: string) => (
                  <Space size={6}>
                    <BankOutlined style={{ color: '#315ACB' }} />
                    <WorkspaceEllipsisText value={v} strong maxWidth={150} />
                  </Space>
                ),
              },
              { title: '组织编码', dataIndex: 'code', width: 125, fieldType: 'text', code: true },
              {
                title: '简称',
                dataIndex: 'shortName',
                width: 110,
                fieldType: 'text',
                render: (v?: string) => <WorkspaceEllipsisText value={v || '—'} maxWidth={96} />,
              },
              {
                title: '形态',
                dataIndex: 'orgForm',
                width: 90,
                fieldType: 'enum',
                filterOptions: ORG_FORM_OPTIONS.map((o) => ({ label: o.label, value: o.value })),
                render: (v?: string) => <Tag color="geekblue" style={{ margin: 0 }}>{orgFormLabel(v)}</Tag>,
              },
              {
                title: '核算组织',
                dataIndex: 'isAccountingOrg',
                width: 110,
                fieldType: 'enum',
                filterOptions: [
                  { label: '核算组织', value: true },
                  { label: '非核算', value: false },
                ],
                filterValue: (r) => Boolean(r.isAccountingOrg),
                render: (v: boolean | undefined, r: OrgItem) =>
                  v ? (
                    <Tag color="purple" style={{ margin: 0 }}>
                      {r.accountingOrgType === 'PROFIT_CENTER' ? '利润中心' : '法人'}
                    </Tag>
                  ) : (
                    <Tag style={{ margin: 0 }}>非核算</Tag>
                  ),
              },
              {
                title: '国家/地区',
                dataIndex: 'countryCode',
                width: 110,
                fieldType: 'enum',
                filterOptions: countries.map((c) => ({ label: c.name, value: c.code })),
                render: (v?: string) => (v ? countryNameMap.get(v.toUpperCase()) ?? v : '—'),
              },
              {
                title: '本位币种',
                dataIndex: 'currencyCode',
                width: 110,
                fieldType: 'enum',
                filterOptions: currencies.map((c) => ({ label: `${c.code} · ${c.name}`, value: c.code })),
                render: (v?: string) =>
                  v ? `${v}${currencyNameMap.get(v.toUpperCase()) ? ` · ${currencyNameMap.get(v.toUpperCase())}` : ''}` : '—',
              },
              {
                title: '职能类型',
                dataIndex: 'functionTypeCodes',
                width: 170,
                fieldType: 'enum',
                filterOptions: functionTypes.map((f) => ({ label: f.name, value: f.code })),
                render: (codes?: string[]) => (
                  <WorkspaceOverflowTags
                    items={(codes ?? []).map((c) => ({
                      key: c,
                      label: funcNameMap.get(c.toUpperCase()) ?? c,
                      color: 'cyan',
                    }))}
                    maxVisible={2}
                  />
                ),
              },
              {
                title: '所属监管区划',
                dataIndex: 'regionName',
                width: 125,
                fieldType: 'enum',
                filterOptions: regions.map((r) => ({ label: r.name, value: r.name })),
                render: (v: string | undefined) => (v ? <Tag color="blue" style={{ margin: 0 }}>{v}</Tag> : '—'),
              },
              { title: '法定代表人', dataIndex: 'legalRep', width: 110, fieldType: 'text' },
              {
                title: '注册标识号',
                dataIndex: 'registrationNo',
                width: 185,
                fieldType: 'text',
                mono: true,
                render: (v: string | undefined, r: OrgItem) => <WorkspaceEllipsisText value={v || r.creditCode || '—'} maxWidth={165} />,
              },
              {
                title: '纳税识别号',
                dataIndex: 'taxpayerId',
                width: 180,
                fieldType: 'text',
                mono: true,
                render: (v?: string) => <WorkspaceEllipsisText value={v || '—'} maxWidth={160} />,
              },
              {
                title: '状态',
                dataIndex: 'status',
                width: 95,
                fieldType: 'enum',
                filterOptions: STATUS_FILTER_OPTIONS,
                render: statusTag,
              },
              {
                title: '操作',
                key: 'actions',
                isAction: true,
                render: (_, r) => (
                  <>
                    <Button type="link" size="small" onClick={() => setDetailOrg(r)}>
                      详情
                    </Button>
                    <Button type="link" size="small" onClick={() => openEditDrawer(r)}>
                      编辑
                    </Button>
                    <Popconfirm title={`确认删除组织「${r.name}」？`} onConfirm={() => delMut.mutate(r.id)}>
                      <Button type="link" danger size="small">
                        删除
                      </Button>
                    </Popconfirm>
                  </>
                ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(orgsQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(orgsQ)}
      />

      {/* 6 大企业建模分组表单抽屉 */}
      <Drawer
        title={editing ? `编辑组织 · ${editing.name}` : '新增组织'}
        open={drawerOpen}
        width={980}
        onClose={() => setDrawerOpen(false)}
        extra={
          <Space>
            <Button onClick={() => setDrawerOpen(false)}>取消</Button>
            <Button type="primary" loading={saveMut.isPending} onClick={() => void form.submit()}>
              保存组织
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <Collapse
            defaultActiveKey={['basic', 'accounting', 'locale', 'functions', 'geo', 'tax']}
            items={[
              {
                key: 'basic',
                label: <Typography.Text strong>基本信息</Typography.Text>,
                children: (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0 14px' }}>
                      <Form.Item name="code" label="编码" rules={[{ required: true, message: '请输入组织编码' }]}>
                        <Input placeholder="例如 BU-00001" />
                      </Form.Item>
                      <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入组织名称' }]}>
                        <Input placeholder="组织全称" />
                      </Form.Item>
                      <Form.Item name="shortName" label="简称">
                        <Input placeholder="组织简称" />
                      </Form.Item>
                      <Form.Item name="orgForm" label="形态" rules={[{ required: true }]}>
                        <Select options={[...ORG_FORM_OPTIONS]} />
                      </Form.Item>
                      <Form.Item name="parentId" label="上级组织">
                        <Select
                          allowClear
                          showSearch
                          optionFilterProp="label"
                          options={allOrgs.filter((x) => x.id !== editing?.id).map((x) => ({ value: x.id, label: `${x.name} (${x.code})` }))}
                        />
                      </Form.Item>
                      <Form.Item name="regionId" label="所属监管区划">
                        <Select allowClear options={regions.map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }))} />
                      </Form.Item>
                      <Form.Item name="status" label="状态">
                        <Select options={[...STATUS_FILTER_OPTIONS]} />
                      </Form.Item>
                      <Form.Item name="description" label="描述">
                        <Input placeholder="组织业务定位说明" />
                      </Form.Item>
                    </div>
                  </>
                ),
              },
              {
                key: 'accounting',
                label: <Typography.Text strong>核算组织信息</Typography.Text>,
                children: (
                  <Space direction="vertical" style={{ width: '100%' }} size={12}>
                    <Alert
                      type="info"
                      showIcon
                      title="业务单元为核算组织，则国家/地区和币种为必录且受许可控制，一旦被核算体系引用则不允许修改，如需修改请先从核算体系移除该业务单元。"
                    />
                    <Flex align="center" gap={32} wrap>
                      <Form.Item name="isAccountingOrg" valuePropName="checked" style={{ marginBottom: 0 }}>
                        <Checkbox>核算组织</Checkbox>
                      </Form.Item>
                      <Form.Item name="accountingOrgType" style={{ marginBottom: 0 }}>
                        <Radio.Group disabled={!watchedAccounting}>
                          <Radio value="LEGAL_ENTITY">法人</Radio>
                          <Radio value="PROFIT_CENTER">利润中心</Radio>
                        </Radio.Group>
                      </Form.Item>
                    </Flex>
                  </Space>
                ),
              },
              {
                key: 'locale',
                label: <Typography.Text strong>国家/地区和币别信息</Typography.Text>,
                children: (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
                    <Form.Item
                      name="countryCode"
                      label="国家/地区"
                      rules={watchedAccounting ? [{ required: true, message: '核算组织必选国家/地区' }] : []}
                    >
                      <Select
                        showSearch
                        optionFilterProp="label"
                        placeholder="从天枢行政区划选择国家/地区"
                        options={countries.map((c) => ({ value: c.code, label: `${c.name} (${c.code})` }))}
                        onChange={() => {
                          form.setFieldValue('adminRegionPath', [])
                        }}
                      />
                    </Form.Item>
                    <Form.Item
                      name="currencyCode"
                      label="币种"
                      rules={watchedAccounting ? [{ required: true, message: '核算组织必选币种' }] : []}
                    >
                      <Select
                        showSearch
                        optionFilterProp="label"
                        placeholder="从天枢币种主数据选择本位币"
                        options={currencies.map((c) => ({
                          value: c.code,
                          label: `${c.code} · ${c.name}${c.symbol ? ` (${c.symbol})` : ''}`,
                        }))}
                      />
                    </Form.Item>
                  </div>
                ),
              },
              {
                key: 'functions',
                label: <Typography.Text strong>职能类型</Typography.Text>,
                children: (
                  <Form.Item name="functionTypeCodes" style={{ marginBottom: 0 }}>
                    <Checkbox.Group style={{ width: '100%' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(110px, 1fr))', gap: '10px 12px' }}>
                        {filteredFunctionTypes.map((fn) => (
                          <Tooltip key={fn.code} title={fn.description || fn.code}>
                            <Checkbox value={fn.code}>{fn.name}</Checkbox>
                          </Tooltip>
                        ))}
                      </div>
                    </Checkbox.Group>
                  </Form.Item>
                ),
              },
              {
                key: 'geo',
                label: <Typography.Text strong>区域地理基本信息</Typography.Text>,
                children: (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0 14px' }}>
                    <Form.Item name="adminRegionPath" label="行政区划" style={{ gridColumn: 'span 2' }}>
                      <Cascader
                        options={cascaderOptions}
                        changeOnSelect
                        showSearch
                        placeholder="请选择国家 / 省 / 市 / 区"
                      />
                    </Form.Item>
                    <Form.Item name="contactName" label="联系人">
                      <Input />
                    </Form.Item>
                    <Form.Item name="contactPhone" label="联系电话">
                      <Input />
                    </Form.Item>
                    <Form.Item name="address" label="联系地址" style={{ gridColumn: 'span 2' }}>
                      <Input />
                    </Form.Item>
                    <Form.Item name="postalCode" label="邮编">
                      <Input />
                    </Form.Item>
                    <Form.Item name="fax" label="传真">
                      <Input />
                    </Form.Item>
                    <Form.Item name="email" label="邮箱" style={{ gridColumn: 'span 2' }}>
                      <Input />
                    </Form.Item>
                  </div>
                ),
              },
              {
                key: 'tax',
                label: <Typography.Text strong>企业工商税务详情</Typography.Text>,
                children: (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0 14px' }}>
                    <Form.Item name="idTypeCode" label="标识类型">
                      <Select
                        allowClear
                        showSearch
                        optionFilterProp="label"
                        placeholder="按国家自动筛选"
                        options={filteredTaxIdTypes.map((x) => ({ value: x.code, label: `${x.name} (${x.countryCode})` }))}
                      />
                    </Form.Item>
                    <Form.Item name="registrationNo" label="注册标识号">
                      <Input placeholder="统一社会信用代码 / EIN / CRN" />
                    </Form.Item>
                    <Form.Item name="branchCode" label="分支机构编码">
                      <Input />
                    </Form.Item>
                    <Form.Item name="dunsCode" label="邓白氏编码">
                      <Input placeholder="9 位 D-U-N-S" />
                    </Form.Item>
                    <Form.Item name="companyName" label="公司名称">
                      <Input />
                    </Form.Item>
                    <Form.Item name="companyType" label="公司类型">
                      <Input placeholder="例如 有限责任公司" />
                    </Form.Item>
                    <Form.Item name="legalRep" label="法定代表人">
                      <Input />
                    </Form.Item>
                    <Form.Item name="registeredAddress" label="住所">
                      <Input />
                    </Form.Item>
                    <Form.Item name="establishedDate" label="成立日期">
                      <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
                    </Form.Item>
                    <Form.Item name="businessTermEnd" label="营业期限">
                      <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
                    </Form.Item>
                    <Form.Item name="industryCode" label="行业" style={{ gridColumn: 'span 2' }}>
                      <Select
                        allowClear
                        showSearch
                        optionFilterProp="label"
                        placeholder="按国家行业标准自动筛选"
                        options={filteredIndustries.map((i) => ({
                          value: i.code,
                          label: `[${i.standardName || i.countryCode}] ${i.code} ${i.name}`,
                        }))}
                      />
                    </Form.Item>
                    <Form.Item name="businessScope" label="经营范围" style={{ gridColumn: 'span 2' }}>
                      <Input />
                    </Form.Item>
                    <Form.Item name="taxpayerId" label="纳税识别号">
                      <Input />
                    </Form.Item>
                    <Form.Item name="companyPhone" label="电话">
                      <Input />
                    </Form.Item>
                    <Form.Item name="bankName" label="开户行">
                      <Input />
                    </Form.Item>
                    <Form.Item name="bankAccount" label="银行账户">
                      <Input />
                    </Form.Item>
                    <Form.Item name="taxpayerType" label="纳税人类型" style={{ gridColumn: 'span 2' }}>
                      <Select allowClear options={[...TAXPAYER_TYPE_OPTIONS]} />
                    </Form.Item>
                  </div>
                ),
              },
            ]}
          />
        </Form>
      </Drawer>

      {/* 只读组织全量详情抽屉 */}
      <Drawer
        title={detailOrg ? `组织档案 · ${detailOrg.name}` : '组织档案'}
        open={Boolean(detailOrg)}
        width={860}
        onClose={() => setDetailOrg(null)}
        extra={
          detailOrg && (
            <Button
              type="primary"
              onClick={() => {
                const target = detailOrg
                setDetailOrg(null)
                openEditDrawer(target)
              }}
            >
              编辑组织
            </Button>
          )
        }
      >
        {detailOrg && (
          <Space direction="vertical" style={{ width: '100%' }} size={16}>
            <Descriptions title="基本信息" bordered size="small" column={2}>
              <Descriptions.Item label="编码">{detailOrg.code}</Descriptions.Item>
              <Descriptions.Item label="名称">{detailOrg.name}</Descriptions.Item>
              <Descriptions.Item label="简称">{detailOrg.shortName || '—'}</Descriptions.Item>
              <Descriptions.Item label="形态">{orgFormLabel(detailOrg.orgForm)}</Descriptions.Item>
              <Descriptions.Item label="所属监管区划">{detailOrg.regionName || '—'}</Descriptions.Item>
              <Descriptions.Item label="状态">{statusTag(detailOrg.status)}</Descriptions.Item>
              <Descriptions.Item label="描述" span={2}>{detailOrg.description || '—'}</Descriptions.Item>
            </Descriptions>

            <Descriptions title="核算与国家币别 / 职能类型" bordered size="small" column={2}>
              <Descriptions.Item label="核算组织">
                {detailOrg.isAccountingOrg
                  ? detailOrg.accountingOrgType === 'PROFIT_CENTER'
                    ? '是（利润中心）'
                    : '是（法人）'
                  : '否'}
              </Descriptions.Item>
              <Descriptions.Item label="国家/地区">
                {detailOrg.countryCode
                  ? `${countryNameMap.get(detailOrg.countryCode.toUpperCase()) ?? detailOrg.countryCode} (${detailOrg.countryCode})`
                  : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="币种">
                {detailOrg.currencyCode
                  ? `${detailOrg.currencyCode} · ${currencyNameMap.get(detailOrg.currencyCode.toUpperCase()) ?? ''}`
                  : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="行政区划">
                {(detailOrg.adminRegionPath ?? []).length > 0
                  ? (detailOrg.adminRegionPath ?? []).map((id) => adminRegionNameMap.get(id) ?? String(id)).join(' / ')
                  : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="职能类型" span={2}>
                {(detailOrg.functionTypeCodes ?? []).length > 0
                  ? (detailOrg.functionTypeCodes ?? []).map((code) => (
                      <Tag key={code} color="cyan">{funcNameMap.get(code.toUpperCase()) ?? code}</Tag>
                    ))
                  : '—'}
              </Descriptions.Item>
            </Descriptions>

            <Descriptions title="区域地理联系信息" bordered size="small" column={2}>
              <Descriptions.Item label="联系人">{detailOrg.contactName || '—'}</Descriptions.Item>
              <Descriptions.Item label="联系电话">{detailOrg.contactPhone || '—'}</Descriptions.Item>
              <Descriptions.Item label="联系地址" span={2}>{detailOrg.address || '—'}</Descriptions.Item>
              <Descriptions.Item label="邮编">{detailOrg.postalCode || '—'}</Descriptions.Item>
              <Descriptions.Item label="传真">{detailOrg.fax || '—'}</Descriptions.Item>
              <Descriptions.Item label="邮箱" span={2}>{detailOrg.email || '—'}</Descriptions.Item>
            </Descriptions>

            <Descriptions title="企业工商税务详情" bordered size="small" column={2}>
              <Descriptions.Item label="标识类型">
                {detailOrg.idTypeCode ? taxIdNameMap.get(detailOrg.idTypeCode.toUpperCase()) ?? detailOrg.idTypeCode : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="注册标识号">{detailOrg.registrationNo || detailOrg.creditCode || '—'}</Descriptions.Item>
              <Descriptions.Item label="分支机构编码">{detailOrg.branchCode || '—'}</Descriptions.Item>
              <Descriptions.Item label="邓白氏编码">{detailOrg.dunsCode || '—'}</Descriptions.Item>
              <Descriptions.Item label="公司名称">{detailOrg.companyName || '—'}</Descriptions.Item>
              <Descriptions.Item label="公司类型">{detailOrg.companyType || '—'}</Descriptions.Item>
              <Descriptions.Item label="法定代表人">{detailOrg.legalRep || '—'}</Descriptions.Item>
              <Descriptions.Item label="住所">{detailOrg.registeredAddress || '—'}</Descriptions.Item>
              <Descriptions.Item label="成立日期">{detailOrg.establishedDate || '—'}</Descriptions.Item>
              <Descriptions.Item label="营业期限">{detailOrg.businessTermEnd || '—'}</Descriptions.Item>
              <Descriptions.Item label="行业">
                {detailOrg.industryCode ? industryNameMap.get(detailOrg.industryCode.toUpperCase()) ?? detailOrg.industryCode : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="纳税人类型">{taxpayerLabel(detailOrg.taxpayerType)}</Descriptions.Item>
              <Descriptions.Item label="纳税识别号">{detailOrg.taxpayerId || '—'}</Descriptions.Item>
              <Descriptions.Item label="电话">{detailOrg.companyPhone || '—'}</Descriptions.Item>
              <Descriptions.Item label="开户行">{detailOrg.bankName || '—'}</Descriptions.Item>
              <Descriptions.Item label="银行账户">{detailOrg.bankAccount || '—'}</Descriptions.Item>
              <Descriptions.Item label="经营范围" span={2}>{detailOrg.businessScope || '—'}</Descriptions.Item>
            </Descriptions>
          </Space>
        )}
      </Drawer>
    </div>
  )
}

// ============================================================================
// 4. 部门管理 (/iam/departments) — Ant Design Splitter + Menu + WorkspaceList
// ============================================================================
export function DepartmentsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [selectedOrgId, setSelectedOrgId] = useState<number | undefined>()
  const [filters, setFilters] = useState({ name: '', code: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<DeptItem | null>(null)
  const [form] = Form.useForm()

  const orgsQ = useQuery({
    queryKey: ['tq', 'orgs-all'],
    queryFn: () => api.request<OrgItem[]>('/api/v1/tianquan/organizations'),
  })
  const allDeptsQ = useQuery({
    queryKey: ['tq', 'depts-all'],
    queryFn: () => api.request<DeptItem[]>('/api/v1/tianquan/departments'),
  })
  const deptsQ = useQuery({
    queryKey: ['tq', 'depts-page', selectedOrgId, filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<DeptItem>>('/api/v1/tianquan/departments/page', {
        query: { ...filters, orgId: selectedOrgId, pageNo, pageSize },
      }),
  })
  const saveMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editing
        ? api.request(`/api/v1/tianquan/departments/${editing.id}`, { method: 'PUT', body: v })
        : api.request('/api/v1/tianquan/departments', { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success(editing ? '部门已更新' : '部门已新增')
      setModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'depts-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'depts-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const delMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/departments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('部门已删除')
      void qc.invalidateQueries({ queryKey: ['tq', 'depts-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'depts-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const orgs = useMemo(() => orgsQ.data ?? [], [orgsQ.data])
  const allDepts = useMemo(() => allDeptsQ.data ?? [], [allDeptsQ.data])

  return (
    <div className="tq-page">
      {ctxHolder}
      <Splitter className="tq-splitter">
        <Splitter.Panel defaultSize={248} min={200} max={360} className="tq-splitter-left">
          <Card size="small" title="归属组织" className="tq-side-card" styles={{ body: { padding: 6 } }}>
            <Menu
              mode="inline"
              className="tq-side-menu"
              selectedKeys={[selectedOrgId === undefined ? 'all' : String(selectedOrgId)]}
              onClick={({ key }) => {
                setSelectedOrgId(key === 'all' ? undefined : Number(key))
                resetPage()
              }}
              items={[
                {
                  key: 'all',
                  icon: <ApartmentOutlined />,
                  label: (
                    <Flex justify="space-between" align="center">
                      <span>全部组织</span>
                      <Tag style={{ marginInlineEnd: 0 }}>{orgs.length}</Tag>
                    </Flex>
                  ),
                },
                ...orgs.map((o) => ({
                  key: String(o.id),
                  icon: <BankOutlined />,
                  label: o.name,
                })),
              ]}
            />
          </Card>
        </Splitter.Panel>
        <Splitter.Panel className="tq-splitter-right">
          <WorkspaceList
            preserveTableOnEmpty
            search={{
              defaultVisibleCount: 4,
              loading: deptsQ.isFetching,
              onSearch: () => {
                resetPage()
                void deptsQ.refetch()
              },
              onReset: () => {
                setFilters({ name: '', code: '', status: '' })
                resetPage()
              },
              items: [
                <Input
                  key="name"
                  placeholder="部门名称"
                  style={{ width: '100%' }}
                  value={filters.name}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, name: e.target.value }))
                    resetPage()
                  }}
                  allowClear
                />,
                <Input
                  key="code"
                  placeholder="部门编码"
                  style={{ width: '100%' }}
                  value={filters.code}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, code: e.target.value }))
                    resetPage()
                  }}
                  allowClear
                />,
                <Select
                  key="status"
                  placeholder="全部状态"
                  style={{ width: '100%' }}
                  value={filters.status || undefined}
                  onChange={(v) => {
                    setFilters((f) => ({ ...f, status: v ?? '' }))
                    resetPage()
                  }}
                  allowClear
                  options={[...STATUS_FILTER_OPTIONS]}
                />,
              ],
            }}
            actions={
              <Space size={8}>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    setEditing(null)
                    form.resetFields()
                    form.setFieldsValue({ orgId: selectedOrgId ?? orgs[0]?.id, status: 'ACTIVE' })
                    setModalOpen(true)
                  }}
                >
                  新增部门
                </Button>
              </Space>
            }
            table={
              <WorkspaceTable<DeptItem>
                rowKey="id"
                loading={deptsQ.isPending}
                dataSource={deptsQ.data?.records ?? []}
                locale={{ emptyText: '暂无部门数据' }}
                columns={[
                  { title: '部门名称', dataIndex: 'name', width: 170, fieldType: 'text', strong: true },
                  { title: '部门编码', dataIndex: 'code', width: 140, fieldType: 'text', code: true },
                  {
                    title: '归属组织',
                    dataIndex: 'orgName',
                    width: 170,
                    fieldType: 'enum',
                    filterOptions: orgs.map((o) => ({ label: o.name, value: o.name })),
                  },
                  {
                    title: '上级部门',
                    dataIndex: 'parentId',
                    width: 160,
                    fieldType: 'text',
                    sortValue: (r) => allDepts.find((x) => x.id === r.parentId)?.name ?? '',
                    filterValue: (r) => allDepts.find((x) => x.id === r.parentId)?.name ?? '顶级部门',
                    render: (pid: number | null) => (
                      <WorkspaceEllipsisText
                        value={allDepts.find((x) => x.id === pid)?.name ?? '顶级部门'}
                        maxWidth={140}
                      />
                    ),
                  },
                  { title: '负责人', dataIndex: 'managerName', width: 120, fieldType: 'text' },
                  {
                    title: '状态',
                    dataIndex: 'status',
                    width: 100,
                    fieldType: 'enum',
                    filterOptions: STATUS_FILTER_OPTIONS,
                    render: statusTag,
                  },
                  {
                    title: '操作',
                    key: 'actions',
                    isAction: true,
                    render: (_, r) => (
                      <>
                        <Button
                          type="link"
                          size="small"
                          onClick={() => {
                            setEditing(r)
                            form.setFieldsValue(r)
                            setModalOpen(true)
                          }}
                        >
                          编辑
                        </Button>
                        <Popconfirm title={`确认删除部门「${r.name}」？`} onConfirm={() => delMut.mutate(r.id)}>
                          <Button type="link" danger size="small">
                            删除
                          </Button>
                        </Popconfirm>
                      </>
                    ),
                  },
                ]}
              />
            }
            pagination={buildTablePagination(deptsQ.data?.page, pageNo, pageSize, onPageChange)}
            pageState={buildPageState(deptsQ)}
          />
        </Splitter.Panel>
      </Splitter>

      <Modal
        title={editing ? `编辑部门 · ${editing.name}` : '新增部门'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <Form.Item name="orgId" label="归属组织" rules={[{ required: true }]}>
            <Select options={orgs.map((o) => ({ value: o.id, label: o.name }))} />
          </Form.Item>
          <Form.Item name="parentId" label="上级部门">
            <Select
              allowClear
              placeholder="顶级部门"
              options={allDepts.filter((x) => x.id !== editing?.id).map((d) => ({ value: d.id, label: d.name }))}
            />
          </Form.Item>
          <Form.Item name="name" label="部门名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="code" label="部门编码" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select options={[...STATUS_FILTER_OPTIONS]} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

// ============================================================================
// 5. 岗位管理 (/iam/positions)
// ============================================================================
export function PositionsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState({ name: '', code: '', sequence: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<PositionItem | null>(null)
  const [form] = Form.useForm()
  const seqWatch = Form.useWatch('sequence', form) as 'BASIC' | 'MANAGEMENT' | undefined

  const deptsQ = useQuery({
    queryKey: ['tq', 'depts-all'],
    enabled: modalOpen,
    queryFn: () => api.request<DeptItem[]>('/api/v1/tianquan/departments'),
  })
  const posQ = useQuery({
    queryKey: ['tq', 'positions-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<PositionItem>>('/api/v1/tianquan/positions/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })

  const gradeOptions = useMemo(() => {
    const prefix = seqWatch === 'MANAGEMENT' ? 'M' : 'P'
    return Array.from({ length: 9 }, (_, i) => ({ value: `${prefix}${i + 1}`, label: `${prefix}${i + 1}` }))
  }, [seqWatch])

  const saveMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editing
        ? api.request(`/api/v1/tianquan/positions/${editing.id}`, { method: 'PUT', body: v })
        : api.request('/api/v1/tianquan/positions', { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success(editing ? '岗位已更新' : '岗位已新增')
      setModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'positions-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const delMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/positions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('岗位已删除')
      void qc.invalidateQueries({ queryKey: ['tq', 'positions-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  return (
    <div className="tq-page">
      {ctxHolder}
      <WorkspaceList
        preserveTableOnEmpty
        search={{
          defaultVisibleCount: 4,
          loading: posQ.isFetching,
          onSearch: () => {
            resetPage()
            void posQ.refetch()
          },
          onReset: () => {
            setFilters({ name: '', code: '', sequence: '', status: '' })
            resetPage()
          },
          items: [
            <Input
              key="name"
              placeholder="岗位名称"
              style={{ width: '100%' }}
              value={filters.name}
              onChange={(e) => {
                setFilters((f) => ({ ...f, name: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="code"
              placeholder="岗位编码"
              style={{ width: '100%' }}
              value={filters.code}
              onChange={(e) => {
                setFilters((f) => ({ ...f, code: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="sequence"
              placeholder="岗位序列"
              style={{ width: '100%' }}
              value={filters.sequence || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, sequence: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[
                { value: 'BASIC', label: '基本序列 (P1-P9)' },
                { value: 'MANAGEMENT', label: '管理序列 (M1-M9)' },
              ]}
            />,
            <Select
              key="status"
              placeholder="全部状态"
              style={{ width: '100%' }}
              value={filters.status || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, status: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[...STATUS_FILTER_OPTIONS]}
            />,
          ],
        }}
        actions={
          <Space size={8}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null)
                form.resetFields()
                form.setFieldsValue({ sequence: 'BASIC', grade: 'P5', status: 'ACTIVE' })
                setModalOpen(true)
              }}
            >
              新增岗位
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<PositionItem>
            rowKey="id"
            loading={posQ.isPending}
            dataSource={posQ.data?.records ?? []}
            locale={{ emptyText: '暂无岗位数据' }}
            columns={[
              { title: '岗位名称', dataIndex: 'name', width: 180, fieldType: 'text', strong: true },
              { title: '岗位编码', dataIndex: 'code', width: 150, fieldType: 'text', code: true },
              {
                title: '岗位序列',
                dataIndex: 'sequence',
                width: 160,
                fieldType: 'enum',
                filterOptions: [
                  { label: '基本序列', value: 'BASIC' },
                  { label: '管理序列 (P6起)', value: 'MANAGEMENT' },
                ],
                render: (v: string) => (
                  <Tag color={v === 'MANAGEMENT' ? 'purple' : 'blue'} style={{ margin: 0 }}>
                    {v === 'MANAGEMENT' ? '管理序列 (P6起)' : '基本序列'}
                  </Tag>
                ),
              },
              {
                title: '标准职级',
                dataIndex: 'grade',
                width: 110,
                fieldType: 'enum',
                render: (v: string) => <Tag style={{ margin: 0 }}>{v}</Tag>,
              },
              { title: '所属部门', dataIndex: 'deptName', width: 160, fieldType: 'text' },
              {
                title: '在职人数',
                dataIndex: 'activeStaffCount',
                width: 115,
                fieldType: 'number',
                render: (n: number) => `${n} 人`,
              },
              {
                title: '状态',
                dataIndex: 'status',
                width: 100,
                fieldType: 'enum',
                filterOptions: STATUS_FILTER_OPTIONS,
                render: statusTag,
              },
              {
                title: '操作',
                key: 'actions',
                isAction: true,
                render: (_, r) => (
                  <>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => {
                        setEditing(r)
                        form.setFieldsValue(r)
                        setModalOpen(true)
                      }}
                    >
                      编辑
                    </Button>
                    <Popconfirm title={`确认删除岗位「${r.name}」？`} onConfirm={() => delMut.mutate(r.id)}>
                      <Button type="link" danger size="small">
                        删除
                      </Button>
                    </Popconfirm>
                  </>
                ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(posQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(posQ)}
      />

      <Modal
        title={editing ? `编辑岗位 · ${editing.name}` : '新增岗位'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <Form.Item name="name" label="岗位名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="code" label="岗位编码" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="deptId" label="所属部门">
            <Select allowClear options={(deptsQ.data ?? []).map((d) => ({ value: d.id, label: d.name }))} />
          </Form.Item>
          <Space style={{ width: '100%' }} size={12}>
            <Form.Item name="sequence" label="岗位序列" style={{ flex: 1 }} rules={[{ required: true }]}>
              <Select
                onChange={(v) => form.setFieldValue('grade', v === 'MANAGEMENT' ? 'M1' : 'P5')}
                options={[
                  { value: 'BASIC', label: '基本序列 (P1-P9)' },
                  { value: 'MANAGEMENT', label: '管理序列 (M1-M9, P6起)' },
                ]}
              />
            </Form.Item>
            <Form.Item name="grade" label="标准职级" style={{ flex: 1 }} rules={[{ required: true }]}>
              <Select options={gradeOptions} />
            </Form.Item>
          </Space>
          <Form.Item name="status" label="状态">
            <Select options={[...STATUS_FILTER_OPTIONS]} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
