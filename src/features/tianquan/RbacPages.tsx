import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  BankOutlined,
  DeleteOutlined,
  EditOutlined,
  EnvironmentOutlined,
  FolderOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  SyncOutlined,
} from '@ant-design/icons'
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Flex,
  Form,
  Input,
  Menu,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Splitter,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd'
import {
  WorkspaceList,
  WorkspaceOverflowTags,
  WorkspaceTable,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useFeatureApi } from '../../api/tianquanClient'
import { buildPageState, buildTablePagination, usePageState, type PageData } from './usePageQuery'
import {
  BUTTON_SCOPE_OPTIONS,
  FIELD_ACCESS_OPTIONS,
  FIELD_ACCESS_RANK,
  PAGE_SCOPE_OPTIONS,
  accessLevelLabel,
  isScopeWithin,
  type ButtonDataScopeType,
  type CatalogAction,
  type CatalogApp,
  type CatalogField,
  type CatalogMenu,
  type DataScopeType,
  type DeptItem,
  type FieldAccessLevel,
  type OrgItem,
  type RegionItem,
  type RoleGrantResponse,
  type RoleGroupItem,
  type RoleItem,
  type ScopeTarget,
} from './types'

const originTag = (origin: RoleItem['originType']) => {
  if (origin === 'PLATFORM') return <Tag color="error">平台系统</Tag>
  if (origin === 'PRESET') return <Tag color="processing">系统预置</Tag>
  return <Tag color="success">企业自定义</Tag>
}

// ============================================================================
// Stacked Scope Picker Modal (部门树 + 监管区划树，实时解析区划→关联组织)
// ============================================================================
function ScopePickerModal({
  open,
  title,
  scope,
  initialTargets,
  parentTargets,
  depts,
  orgs,
  regions,
  onCancel,
  onConfirm,
}: {
  open: boolean
  title: string
  scope: 'REGION' | 'CUSTOM'
  initialTargets: ScopeTarget[]
  parentTargets?: ScopeTarget[]
  depts: DeptItem[]
  orgs: OrgItem[]
  regions: RegionItem[]
  onCancel: () => void
  onConfirm: (targets: ScopeTarget[]) => void
}) {
  const api = useFeatureApi()
  const [selected, setSelected] = useState<ScopeTarget[]>(initialTargets)

  const regTargets = useMemo(() => selected.filter((t) => t.type === 'REGION'), [selected])
  const resolvedOrgsQ = useQuery({
    queryKey: ['tq', 'resolve-regions', regTargets],
    enabled: open && regTargets.length > 0,
    queryFn: () =>
      api.request<{ id: number; code: string; name: string }[]>('/api/v1/tianquan/datascope/resolve-regions', {
        method: 'POST',
        body: { targets: regTargets },
      }),
  })

  const allowedKeys = useMemo(() => {
    if (!parentTargets || parentTargets.length === 0) return null
    return new Set(parentTargets.map((t) => `${t.type}:${t.id}`))
  }, [parentTargets])

  const hasTarget = (type: 'DEPT' | 'REGION', id: number) =>
    selected.some((t) => t.type === type && t.id === id)

  const toggleTarget = (type: 'DEPT' | 'REGION', id: number, checked: boolean) => {
    if (checked) {
      setSelected((prev) => [...prev, { type, id, includeSub: true }])
    } else {
      setSelected((prev) => prev.filter((t) => !(t.type === type && t.id === id)))
    }
  }

  return (
    <Modal
      title={title}
      open={open}
      width={780}
      zIndex={1100}
      onCancel={onCancel}
      onOk={() => {
        if (selected.length === 0) return
        onConfirm(selected)
      }}
      okButtonProps={{ disabled: selected.length === 0 }}
    >
      {allowedKeys && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="操作按钮范围受限于页面查询范围，仅可在页面已选目标的子集内勾选。"
        />
      )}
      <div style={{ display: 'grid', gridTemplateColumns: scope === 'CUSTOM' ? '1fr 1fr' : '1fr', gap: 12 }}>
        {scope === 'CUSTOM' && (
          <Card size="small" title="组织 / 部门树" styles={{ body: { maxHeight: 240, overflowY: 'auto' } }}>
            {orgs.map((o) => (
              <div key={o.id} style={{ marginBottom: 8 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>
                  <Space size={6}>
                    <BankOutlined style={{ color: '#315ACB' }} />
                    <span>{o.name}</span>
                  </Space>
                </div>
                {depts
                  .filter((d) => d.orgId === o.id)
                  .map((d) => {
                    const blocked = Boolean(allowedKeys && !allowedKeys.has(`DEPT:${d.id}`))
                    return (
                      <div key={d.id} style={{ paddingLeft: 18, marginBottom: 4 }}>
                        <Checkbox
                          disabled={blocked}
                          checked={hasTarget('DEPT', d.id)}
                          onChange={(e) => toggleTarget('DEPT', d.id, e.target.checked)}
                        >
                          <Space size={4}>
                            <ApartmentOutlined style={{ color: '#64748B' }} />
                            <span>{d.name}</span>
                            <span className="tq-mono" style={{ color: '#64748B' }}>
                              {d.code}
                            </span>
                          </Space>
                        </Checkbox>
                      </div>
                    )
                  })}
              </div>
            ))}
          </Card>
        )}
        <Card size="small" title="监管区划树" styles={{ body: { maxHeight: 240, overflowY: 'auto' } }}>
          {regions.map((r) => {
            const blocked = Boolean(allowedKeys && !allowedKeys.has(`REGION:${r.id}`))
            return (
              <div key={r.id} style={{ paddingLeft: (r.levelNo - 1) * 16, marginBottom: 4 }}>
                <Checkbox
                  disabled={blocked}
                  checked={hasTarget('REGION', r.id)}
                  onChange={(e) => toggleTarget('REGION', r.id, e.target.checked)}
                >
                  <Space size={4}>
                    <EnvironmentOutlined style={{ color: '#315ACB' }} />
                    <span>{r.name}</span>
                    <span className="tq-mono" style={{ color: '#64748B' }}>
                      {r.code}
                    </span>
                  </Space>
                </Checkbox>
              </div>
            )
          })}
        </Card>
      </div>

      <Card size="small" title="已选目标（点击切换「含下级 / 仅本级」）" style={{ marginTop: 12 }}>
        <div className="tq-chip-wrap">
          {selected.length === 0 ? (
            <Typography.Text type="secondary">请勾选至少一个目标</Typography.Text>
          ) : (
            selected.map((t, idx) => {
              const label =
                t.type === 'DEPT'
                  ? `部门:${depts.find((d) => d.id === t.id)?.name ?? t.id}`
                  : `区划:${regions.find((r) => r.id === t.id)?.name ?? t.id}`
              return (
                <Tag
                  key={`${t.type}-${t.id}`}
                  closable
                  color="blue"
                  onClose={() => setSelected((prev) => prev.filter((_, i) => i !== idx))}
                  style={{ cursor: 'pointer' }}
                  onClick={() =>
                    setSelected((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, includeSub: !item.includeSub } : item)),
                    )
                  }
                >
                  {label} {t.includeSub ? '[含下级✓]' : '[仅本级]'}
                </Tag>
              )
            })
          )}
        </div>
        {regTargets.length > 0 && (
          <Alert
            type="info"
            style={{ marginTop: 10 }}
            message={`区划关联组织：${
              resolvedOrgsQ.data?.length
                ? resolvedOrgsQ.data.map((o) => `${o.name} (${o.code})`).join('、')
                : '所选区划暂无绑定组织'
            }`}
          />
        )}
      </Card>
    </Modal>
  )
}

// ============================================================================
// Role Grant Modal (1040px · 页面=查询 · 按钮范围 <= 页面范围 + 自动缩容 · 全字段配置)
// ============================================================================
function RoleGrantModal({
  role,
  onClose,
}: {
  role: RoleItem | null
  onClose: () => void
}) {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [appCode, setAppCode] = useState<string>('tianquan')
  const [activeMenuId, setActiveMenuId] = useState<number | null>(null)
  const [draftPages, setDraftPages] = useState<Record<string, { scope: DataScopeType; targets: ScopeTarget[] }>>({})
  const [draftActions, setDraftActions] = useState<
    Record<string, { scope: ButtonDataScopeType; targets: ScopeTarget[] }>
  >({})
  const [draftFields, setDraftFields] = useState<Record<string, FieldAccessLevel>>({})
  const [initializedFor, setInitializedFor] = useState<number | null>(null)
  const [pickerState, setPickerState] = useState<{
    open: boolean
    title: string
    scope: 'REGION' | 'CUSTOM'
    targets: ScopeTarget[]
    parentTargets?: ScopeTarget[]
    onConfirm: (targets: ScopeTarget[]) => void
  } | null>(null)

  const appsQ = useQuery({
    queryKey: ['tq', 'catalog-apps-sub'],
    enabled: Boolean(role),
    queryFn: () => api.request<CatalogApp[]>('/api/v1/tianquan/catalog/apps', { query: { onlySubscribed: true } }),
  })
  const grantsQ = useQuery({
    queryKey: ['tq', 'role-grants', role?.id],
    enabled: Boolean(role),
    queryFn: () => api.request<RoleGrantResponse>(`/api/v1/tianquan/roles/${role!.id}/grants`),
  })
  const orgsQ = useQuery({
    queryKey: ['tq', 'orgs-all'],
    enabled: Boolean(role),
    queryFn: () => api.request<OrgItem[]>('/api/v1/tianquan/organizations'),
  })
  const deptsQ = useQuery({
    queryKey: ['tq', 'depts-all'],
    enabled: Boolean(role),
    queryFn: () => api.request<DeptItem[]>('/api/v1/tianquan/departments'),
  })
  const regionsQ = useQuery({
    queryKey: ['tq', 'regions-all'],
    enabled: Boolean(role),
    queryFn: () => api.request<RegionItem[]>('/api/v1/tianquan/regions'),
  })

  if (role && grantsQ.data && initializedFor !== role.id) {
    setInitializedFor(role.id)
    setDraftPages({ ...(grantsQ.data.pages ?? {}) })
    setDraftActions({ ...(grantsQ.data.actions ?? {}) })
    setDraftFields({ ...(grantsQ.data.fields ?? {}) })
    setAppCode(role.appCode || 'tianquan')
    setActiveMenuId(null)
  }

  const saveMut = useMutation({
    mutationFn: () =>
      api.request<{ shrunkActions: string[]; cascadedRoles: string[] }>(`/api/v1/tianquan/roles/${role!.id}/grants`, {
        method: 'PUT',
        body: { pages: draftPages, actions: draftActions, fields: draftFields },
      }),
    onSuccess: (res) => {
      const notes: string[] = []
      if (res?.shrunkActions?.length) notes.push(`自动缩容按钮：${res.shrunkActions.join('、')}`)
      if (res?.cascadedRoles?.length) notes.push(`级联裁剪下级角色：${res.cascadedRoles.join('、')}`)
      msg.success(notes.length ? `权限已保存（${notes.join('；')}）` : '角色权限已保存')
      void qc.invalidateQueries({ queryKey: ['tq', 'roles-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'roles-all'] })
      setInitializedFor(null)
      onClose()
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const apps = appsQ.data ?? []
  const curApp = apps.find((a) => a.appCode === appCode) ?? apps[0]
  const grants = grantsQ.data
  const readonly = Boolean(role && !role.editable)
  const ceiling = grants?.ceiling
  const ceilingMenuSet = useMemo(() => (ceiling ? new Set(ceiling.menuIds) : null), [ceiling])
  const ceilingActSet = useMemo(() => (ceiling ? new Set(ceiling.actionIds) : null), [ceiling])

  const visibleMenus = useMemo(
    () => (curApp?.menus ?? []).filter((m) => !ceilingMenuSet || ceilingMenuSet.has(m.id)),
    [curApp, ceilingMenuSet],
  )
  const activeMenu = visibleMenus.find((m) => m.id === activeMenuId) ?? visibleMenus[0]

  const groupedMenus = useMemo(() => {
    const map = new Map<string, CatalogMenu[]>()
    visibleMenus.forEach((m) => {
      const arr = map.get(m.group) ?? []
      arr.push(m)
      map.set(m.group, arr)
    })
    return Array.from(map.entries())
  }, [visibleMenus])

  const activeKey = activeMenu ? String(activeMenu.id) : ''
  const pageDirect = activeKey ? draftPages[activeKey] : undefined
  const pageInh = activeKey ? (grants?.inheritedPages?.[activeKey] ?? []) : []
  const pageOn = Boolean(pageDirect) || pageInh.length > 0
  const pageScope: DataScopeType = pageDirect?.scope ?? pageInh[0]?.scope ?? 'ALL'
  const pageTargets: ScopeTarget[] = pageDirect?.targets ?? pageInh[0]?.targets ?? []

  const shrinkButtonsForMenu = (menu: CatalogMenu, nextScope: DataScopeType, nextTargets: ScopeTarget[]) => {
    const shrunk: string[] = []
    setDraftActions((prev) => {
      const next = { ...prev }
      for (const act of menu.actions) {
        const k = String(act.id)
        const cfg = next[k]
        if (!cfg || cfg.scope === 'FOLLOW_PAGE') continue
        if (!isScopeWithin(cfg.scope, nextScope)) {
          next[k] = { scope: 'FOLLOW_PAGE', targets: [] }
          shrunk.push(act.name)
        } else if (
          (nextScope === 'REGION' || nextScope === 'CUSTOM') &&
          cfg.scope === nextScope &&
          nextTargets.length > 0 &&
          cfg.targets.length > 0
        ) {
          const allowed = new Set(nextTargets.map((t) => `${t.type}:${t.id}`))
          const kept = cfg.targets.filter((t) => allowed.has(`${t.type}:${t.id}`))
          if (kept.length !== cfg.targets.length) {
            next[k] = kept.length ? { scope: cfg.scope, targets: kept } : { scope: 'FOLLOW_PAGE', targets: [] }
            shrunk.push(act.name)
          }
        }
      }
      return next
    })
    if (shrunk.length > 0) {
      msg.info(`页面查询范围已收窄，以下操作按钮已自动缩小：${shrunk.join('、')}`)
    }
  }

  const toggleMenu = (m: CatalogMenu, checked: boolean) => {
    const k = String(m.id)
    if (checked) {
      setDraftPages((p) => (p[k] ? p : { ...p, [k]: { scope: 'ALL', targets: [] } }))
    } else {
      if ((grants?.inheritedPages?.[k]?.length ?? 0) > 0 && !draftPages[k]) {
        msg.warning('该页面来自继承角色，如需回收请调整角色继承关系')
        return
      }
      setDraftPages((p) => {
        const n = { ...p }
        delete n[k]
        return n
      })
      setDraftActions((a) => {
        const n = { ...a }
        m.actions.forEach((act) => delete n[String(act.id)])
        return n
      })
    }
  }

  const formatTargets = (ts: ScopeTarget[]) =>
    ts.length === 0
      ? '待选择目标'
      : ts
          .map((t) =>
            t.type === 'DEPT'
              ? `部门:${(deptsQ.data ?? []).find((d) => d.id === t.id)?.name ?? t.id}`
              : `区划:${(regionsQ.data ?? []).find((r) => r.id === t.id)?.name ?? t.id}`,
          )
          .join('；')

  return (
    <>
      {ctxHolder}
      <Modal
        title={
          <Space>
            <span>
              {readonly ? '查看权限' : '配置权限'} · {role?.name}
            </span>
            {role && originTag(role.originType)}
          </Space>
        }
        open={Boolean(role)}
        width={1040}
        onCancel={() => {
          setInitializedFor(null)
          onClose()
        }}
        onOk={() => saveMut.mutate()}
        okText="保存权限配置"
        okButtonProps={{ style: readonly ? { display: 'none' } : undefined, loading: saveMut.isPending }}
      >
        <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 12 }}>
          {apps.length > 0 && (
            <Segmented
              value={curApp?.appCode}
              options={apps.map((a) => ({ label: a.appName, value: a.appCode }))}
              onChange={(val) => {
                setAppCode(String(val))
                setActiveMenuId(null)
              }}
            />
          )}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            已授权页面 {Object.keys(draftPages).length} · 操作按钮 {Object.keys(draftActions).length}
          </Typography.Text>
        </Flex>

        <div className="tq-grant-split">
          <div className="tq-grant-pane">
            {groupedMenus.map(([gName, mList]) => (
              <div key={gName} style={{ marginBottom: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 12, color: '#64748B', padding: '4px 8px' }}>{gName}</div>
                {mList.map((m) => {
                  const mk = String(m.id)
                  const on = Boolean(draftPages[mk])
                  const inh = (grants?.inheritedPages?.[mk]?.length ?? 0) > 0
                  return (
                    <div
                      key={m.id}
                      className={`tq-grant-node ${activeMenu?.id === m.id ? 'active' : ''}`}
                      onClick={() => setActiveMenuId(m.id)}
                    >
                      <Space size={6}>
                        <Checkbox
                          disabled={readonly}
                          checked={on || inh}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            toggleMenu(m, e.target.checked)
                            if (e.target.checked) setActiveMenuId(m.id)
                          }}
                        />
                        <span>{m.name}</span>
                      </Space>
                      {inh && (
                        <Tag color="processing" style={{ margin: 0, fontSize: 11 }}>
                          继承
                        </Tag>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>

          <div className="tq-grant-right">
            {!activeMenu ? (
              <Card>
                <Typography.Text type="secondary">该应用下暂无可配置页面</Typography.Text>
              </Card>
            ) : (
              <>
                <Card
                  size="small"
                  title={
                    <Space size={8}>
                      <span>① 页面与查询权限 · {activeMenu.name}</span>
                      <Typography.Text code>{activeMenu.route}</Typography.Text>
                    </Space>
                  }
                  extra={
                    <Checkbox
                      disabled={readonly}
                      checked={pageOn}
                      onChange={(e) => toggleMenu(activeMenu, e.target.checked)}
                    >
                      允许访问并查询
                    </Checkbox>
                  }
                >
                  <Space wrap align="center">
                    <Typography.Text type="secondary">页面查询范围：</Typography.Text>
                    <Select
                      size="small"
                      style={{ width: 220 }}
                      disabled={readonly}
                      value={pageScope}
                      options={[...PAGE_SCOPE_OPTIONS]}
                      onChange={(val: DataScopeType) => {
                        const prevTargets = draftPages[activeKey]?.targets ?? []
                        const nextTargets = val === 'REGION' || val === 'CUSTOM' ? prevTargets : []
                        setDraftPages((p) => ({ ...p, [activeKey]: { scope: val, targets: nextTargets } }))
                        shrinkButtonsForMenu(activeMenu, val, nextTargets)
                        if ((val === 'REGION' || val === 'CUSTOM') && nextTargets.length === 0) {
                          setPickerState({
                            open: true,
                            title: `配置页面查询范围 · ${activeMenu.name}`,
                            scope: val,
                            targets: [],
                            onConfirm: (targets) => {
                              setDraftPages((p) => ({ ...p, [activeKey]: { scope: val, targets } }))
                              shrinkButtonsForMenu(activeMenu, val, targets)
                              setPickerState(null)
                            },
                          })
                        }
                      }}
                    />
                    {pageOn && (pageScope === 'REGION' || pageScope === 'CUSTOM') && (
                      <>
                        <Typography.Text style={{ fontSize: 12 }}>{formatTargets(pageTargets)}</Typography.Text>
                        {!readonly && (
                          <Button
                            size="small"
                            type="primary"
                            onClick={() =>
                              setPickerState({
                                open: true,
                                title: `配置页面查询范围 · ${activeMenu.name}`,
                                scope: pageScope,
                                targets: pageTargets,
                                onConfirm: (targets) => {
                                  setDraftPages((p) => ({ ...p, [activeKey]: { scope: pageScope, targets } }))
                                  shrinkButtonsForMenu(activeMenu, pageScope, targets)
                                  setPickerState(null)
                                },
                              })
                            }
                          >
                            配置范围
                          </Button>
                        )}
                      </>
                    )}
                  </Space>
                </Card>

                <Card
                  size="small"
                  title={`② 操作 / 编辑按钮权限 (${activeMenu.actions.length})`}
                  styles={{ body: { padding: 0 } }}
                >
                  <Table<CatalogAction>
                    rowKey="id"
                    size="small"
                    pagination={false}
                    dataSource={activeMenu.actions.filter((a) => !ceilingActSet || ceilingActSet.has(a.id))}
                    columns={[
                      {
                        title: '授权',
                        width: 56,
                        render: (_, act) => {
                          const ak = String(act.id)
                          const checked =
                            Boolean(draftActions[ak]) || (grants?.inheritedActions?.[ak]?.length ?? 0) > 0
                          return (
                            <Checkbox
                              disabled={readonly}
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  if (!draftPages[activeKey] && pageInh.length === 0) {
                                    setDraftPages((p) => ({ ...p, [activeKey]: { scope: 'ALL', targets: [] } }))
                                  }
                                  setDraftActions((a) => ({ ...a, [ak]: { scope: 'FOLLOW_PAGE', targets: [] } }))
                                } else {
                                  setDraftActions((a) => {
                                    const n = { ...a }
                                    delete n[ak]
                                    return n
                                  })
                                }
                              }}
                            />
                          )
                        },
                      },
                      { title: '按钮名称', dataIndex: 'name', render: (v) => <strong>{v}</strong> },
                      { title: '权限编码', dataIndex: 'code', render: (v) => <Typography.Text code>{v}</Typography.Text> },
                      {
                        title: '操作数据范围（≤ 页面范围）',
                        render: (_, act) => {
                          const ak = String(act.id)
                          const cfg = draftActions[ak]
                          if (!cfg) {
                            return (
                              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                未勾选
                              </Typography.Text>
                            )
                          }
                          return (
                            <Select
                              size="small"
                              style={{ width: 210 }}
                              disabled={readonly}
                              value={cfg.scope}
                              options={BUTTON_SCOPE_OPTIONS.map((o) => {
                                const allowed = isScopeWithin(o.value, pageScope)
                                return {
                                  value: o.value,
                                  disabled: !allowed,
                                  label: allowed ? o.label : `${o.label}（超出页面范围）`,
                                }
                              })}
                              onChange={(val: ButtonDataScopeType) => {
                                const nextTargets = val === 'REGION' || val === 'CUSTOM' ? cfg.targets : []
                                setDraftActions((a) => ({ ...a, [ak]: { scope: val, targets: nextTargets } }))
                                if ((val === 'REGION' || val === 'CUSTOM') && nextTargets.length === 0) {
                                  setPickerState({
                                    open: true,
                                    title: `配置按钮范围 · ${activeMenu.name} / ${act.name}`,
                                    scope: val,
                                    targets: [],
                                    parentTargets: pageScope === val ? pageTargets : undefined,
                                    onConfirm: (targets) => {
                                      setDraftActions((a) => ({ ...a, [ak]: { scope: val, targets } }))
                                      setPickerState(null)
                                    },
                                  })
                                }
                              }}
                            />
                          )
                        },
                      },
                      {
                        title: '自定义 / 区划目标',
                        render: (_, act) => {
                          const ak = String(act.id)
                          const cfg = draftActions[ak]
                          if (!cfg || (cfg.scope !== 'REGION' && cfg.scope !== 'CUSTOM')) return '—'
                          return (
                            <Space size={6}>
                              <span style={{ fontSize: 12 }}>{formatTargets(cfg.targets)}</span>
                              {!readonly && (
                                <Button
                                  size="small"
                                  type="primary"
                                  onClick={() =>
                                    setPickerState({
                                      open: true,
                                      title: `配置按钮范围 · ${activeMenu.name} / ${act.name}`,
                                      scope: cfg.scope as 'REGION' | 'CUSTOM',
                                      targets: cfg.targets,
                                      parentTargets: pageScope === cfg.scope ? pageTargets : undefined,
                                      onConfirm: (targets) => {
                                        setDraftActions((a) => ({ ...a, [ak]: { scope: cfg.scope, targets } }))
                                        setPickerState(null)
                                      },
                                    })
                                  }
                                >
                                  配置范围
                                </Button>
                              )}
                            </Space>
                          )
                        },
                      },
                    ]}
                  />
                </Card>

                <Card
                  size="small"
                  title={`③ 列表 / 详情字段权限 (${activeMenu.fields.length})`}
                  styles={{ body: { padding: 0 } }}
                >
                  <Table<CatalogField>
                    rowKey="id"
                    size="small"
                    pagination={false}
                    dataSource={activeMenu.fields}
                    columns={[
                      {
                        title: '字段名称',
                        dataIndex: 'name',
                        render: (v: string) => <strong>{v}</strong>,
                      },
                      {
                        title: '敏感标记',
                        dataIndex: 'sensitive',
                        width: 90,
                        render: (s: boolean) =>
                          s ? (
                            <Tag color="warning" style={{ margin: 0 }}>
                              敏感
                            </Tag>
                          ) : (
                            <Typography.Text type="secondary">普通</Typography.Text>
                          ),
                      },
                      { title: '字段 Key', dataIndex: 'key', render: (v) => <Typography.Text code>{v}</Typography.Text> },
                      { title: '默认策略', dataIndex: 'defaultAccess', render: accessLevelLabel },
                      {
                        title: '当前角色字段权限',
                        render: (_, fld) => {
                          const fk = String(fld.id)
                          const maxAcc: FieldAccessLevel = ceiling?.fields?.[fk] ?? 'WRITABLE'
                          const cur: FieldAccessLevel = draftFields[fk] ?? fld.defaultAccess
                          return (
                            <Select
                              size="small"
                              style={{ width: 130 }}
                              disabled={readonly}
                              value={cur}
                              options={FIELD_ACCESS_OPTIONS.map((o) => ({
                                ...o,
                                disabled: FIELD_ACCESS_RANK[o.value] > FIELD_ACCESS_RANK[maxAcc],
                              }))}
                              onChange={(val: FieldAccessLevel) => {
                                if (!draftPages[activeKey] && pageInh.length === 0) {
                                  setDraftPages((p) => ({ ...p, [activeKey]: { scope: 'ALL', targets: [] } }))
                                }
                                setDraftFields((f) => ({ ...f, [fk]: val }))
                              }}
                            />
                          )
                        },
                      },
                    ]}
                  />
                </Card>
              </>
            )}
          </div>
        </div>
      </Modal>

      {pickerState && (
        <ScopePickerModal
          open={pickerState.open}
          title={pickerState.title}
          scope={pickerState.scope}
          initialTargets={pickerState.targets}
          parentTargets={pickerState.parentTargets}
          orgs={orgsQ.data ?? []}
          depts={deptsQ.data ?? []}
          regions={regionsQ.data ?? []}
          onCancel={() => setPickerState(null)}
          onConfirm={pickerState.onConfirm}
        />
      )}
    </>
  )
}

// ============================================================================
// 8. 角色与权限 (/iam/roles) — Ant Design Splitter + Menu + WorkspaceList
// ============================================================================
export function RolesAndGrantsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [selectedGroupId, setSelectedGroupId] = useState<number | undefined>()
  const [filters, setFilters] = useState({ name: '', code: '', originType: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [roleModalOpen, setRoleModalOpen] = useState(false)
  const [groupModalOpen, setGroupModalOpen] = useState(false)
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null)
  const [grantRole, setGrantRole] = useState<RoleItem | null>(null)
  const [roleForm] = Form.useForm()
  const [groupForm] = Form.useForm()

  const groupsQ = useQuery({
    queryKey: ['tq', 'role-groups'],
    queryFn: () => api.request<RoleGroupItem[]>('/api/v1/tianquan/role-groups'),
  })
  const appsQ = useQuery({
    queryKey: ['tq', 'catalog-apps-sub'],
    queryFn: () => api.request<CatalogApp[]>('/api/v1/tianquan/catalog/apps', { query: { onlySubscribed: true } }),
  })
  const allRolesQ = useQuery({
    queryKey: ['tq', 'roles-all'],
    enabled: roleModalOpen,
    queryFn: () => api.request<RoleItem[]>('/api/v1/tianquan/roles'),
  })
  const rolesQ = useQuery({
    queryKey: ['tq', 'roles-page', selectedGroupId, filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<RoleItem>>('/api/v1/tianquan/roles/page', {
        query: { ...filters, groupId: selectedGroupId, pageNo, pageSize },
      }),
  })

  const saveGroupMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      api.request('/api/v1/tianquan/role-groups', { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success('角色组已创建')
      setGroupModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'role-groups'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const saveRoleMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editingRole
        ? api.request(`/api/v1/tianquan/roles/${editingRole.id}`, { method: 'PUT', body: v })
        : api.request('/api/v1/tianquan/roles', { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success(editingRole ? '角色已更新' : '角色已创建')
      setRoleModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'roles-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'roles-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const delRoleMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/roles/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('角色已删除')
      void qc.invalidateQueries({ queryKey: ['tq', 'roles-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'roles-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const groups = groupsQ.data ?? []
  const allRoles = allRolesQ.data ?? []

  return (
    <div className="tq-page">
      {ctxHolder}
      <Splitter className="tq-splitter">
        <Splitter.Panel defaultSize={248} min={200} max={360} className="tq-splitter-left">
          <Card
            size="small"
            title="角色分组"
            extra={
              <Button
                type="link"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => {
                  groupForm.resetFields()
                  setGroupModalOpen(true)
                }}
              >
                新增组
              </Button>
            }
            className="tq-side-card"
            styles={{ body: { padding: 6 } }}
          >
            <Menu
              mode="inline"
              className="tq-side-menu"
              selectedKeys={[selectedGroupId === undefined ? 'all' : String(selectedGroupId)]}
              onClick={({ key }) => {
                setSelectedGroupId(key === 'all' ? undefined : Number(key))
                resetPage()
              }}
              items={[
                {
                  key: 'all',
                  icon: <SafetyCertificateOutlined />,
                  label: '全部角色',
                },
                ...groups.map((g) => ({
                  key: String(g.id),
                  icon: <FolderOutlined />,
                  label: g.name,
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
              loading: rolesQ.isFetching,
              onSearch: () => {
                resetPage()
                void rolesQ.refetch()
              },
              onReset: () => {
                setFilters({ name: '', code: '', originType: '', status: '' })
                resetPage()
              },
              items: [
                <Input
                  key="name"
                  placeholder="角色名称"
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
                  placeholder="角色编码"
                  style={{ width: '100%' }}
                  value={filters.code}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, code: e.target.value }))
                    resetPage()
                  }}
                  allowClear
                />,
                <Select
                  key="originType"
                  placeholder="全部来源"
                  style={{ width: '100%' }}
                  value={filters.originType || undefined}
                  onChange={(v) => {
                    setFilters((f) => ({ ...f, originType: v ?? '' }))
                    resetPage()
                  }}
                  allowClear
                  options={[
                    { value: 'PLATFORM', label: '平台系统' },
                    { value: 'PRESET', label: '系统预置' },
                    { value: 'CUSTOM', label: '企业自定义' },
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
                  options={[
                    { value: 'ACTIVE', label: '已启用' },
                    { value: 'DISABLED', label: '已停用' },
                  ]}
                />,
              ],
            }}
            actions={
              <Space size={8}>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    setEditingRole(null)
                    roleForm.resetFields()
                    roleForm.setFieldsValue({
                      status: 'ACTIVE',
                      appCode: 'tianquan',
                      groupId: selectedGroupId ?? groups[0]?.id,
                    })
                    setRoleModalOpen(true)
                  }}
                >
                  新增角色
                </Button>
              </Space>
            }
            table={
              <WorkspaceTable<RoleItem>
                rowKey="id"
                loading={rolesQ.isPending}
                dataSource={rolesQ.data?.records ?? []}
                locale={{ emptyText: '暂无角色数据' }}
                columns={[
                  { title: '角色名称', dataIndex: 'name', width: 160, fieldType: 'text', strong: true },
                  { title: '角色编码', dataIndex: 'code', width: 160, fieldType: 'text', code: true },
                  {
                    title: '角色来源',
                    dataIndex: 'originType',
                    width: 115,
                    fieldType: 'enum',
                    filterOptions: [
                      { label: '平台系统', value: 'PLATFORM' },
                      { label: '系统预置', value: 'PRESET' },
                      { label: '企业自定义', value: 'CUSTOM' },
                    ],
                    render: originTag,
                  },
                  {
                    title: '所属应用',
                    dataIndex: 'appCode',
                    width: 120,
                    fieldType: 'enum',
                    filterOptions: (appsQ.data ?? []).map((a) => ({ label: a.appCode, value: a.appCode })),
                    render: (v: string) => <Tag style={{ margin: 0 }}>{v}</Tag>,
                  },
                  {
                    title: '继承角色数',
                    key: 'parentCount',
                    width: 115,
                    fieldType: 'number',
                    sortValue: (r) => r.parentRoleIds?.length ?? 0,
                    filterValue: (r) => r.parentRoleIds?.length ?? 0,
                    render: (_, r) =>
                      r.parentRoleIds?.length ? (
                        <Tag color="blue" style={{ margin: 0 }}>
                          {r.parentRoleIds.length} 个
                        </Tag>
                      ) : (
                        <Typography.Text type="secondary">0</Typography.Text>
                      ),
                  },
                  {
                    title: '授权页面数',
                    dataIndex: 'pageCount',
                    width: 115,
                    fieldType: 'number',
                    render: (n: number) => `${n} 页`,
                  },
                  {
                    title: '授权按钮数',
                    dataIndex: 'actionCount',
                    width: 115,
                    fieldType: 'number',
                    render: (n: number) => `${n} 项`,
                  },
                  {
                    title: '已绑职员数',
                    dataIndex: 'staffCount',
                    width: 115,
                    fieldType: 'number',
                    render: (n: number) => `${n} 人`,
                  },
                  { title: '职责说明', dataIndex: 'note', width: 200, fieldType: 'text' },
                  {
                    title: '状态',
                    dataIndex: 'status',
                    width: 100,
                    fieldType: 'enum',
                    filterOptions: [
                      { label: '已启用', value: 'ACTIVE' },
                      { label: '已停用', value: 'DISABLED' },
                    ],
                    render: (s: string) =>
                      s === 'ACTIVE' ? (
                        <Tag color="success" style={{ margin: 0 }}>
                          已启用
                        </Tag>
                      ) : (
                        <Tag color="error" style={{ margin: 0 }}>
                          已停用
                        </Tag>
                      ),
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
                          icon={<SafetyCertificateOutlined />}
                          onClick={() => setGrantRole(r)}
                        >
                          {r.editable ? '配置权限' : '查看权限'}
                        </Button>
                        {r.editable && (
                          <Button
                            type="link"
                            size="small"
                            onClick={() => {
                              setEditingRole(r)
                              roleForm.setFieldsValue(r)
                              setRoleModalOpen(true)
                            }}
                          >
                            编辑
                          </Button>
                        )}
                        {r.editable && r.originType === 'CUSTOM' && (
                          <Popconfirm title={`确认删除角色「${r.name}」？`} onConfirm={() => delRoleMut.mutate(r.id)}>
                            <Button type="link" danger size="small">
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
            pagination={buildTablePagination(rolesQ.data?.page, pageNo, pageSize, onPageChange)}
            pageState={buildPageState(rolesQ)}
          />
        </Splitter.Panel>
      </Splitter>

      <RoleGrantModal role={grantRole} onClose={() => setGrantRole(null)} />

      <Modal
        title={editingRole ? `编辑角色 · ${editingRole.name}` : '新增角色'}
        open={roleModalOpen}
        width={640}
        onCancel={() => setRoleModalOpen(false)}
        onOk={() => void roleForm.submit()}
        confirmLoading={saveRoleMut.isPending}
      >
        <Form form={roleForm} layout="vertical" onFinish={(v) => saveRoleMut.mutate(v)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
            <Form.Item name="name" label="角色名称" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="code" label="角色编码" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="groupId" label="所属角色组" rules={[{ required: true }]}>
              <Select options={groups.map((g) => ({ value: g.id, label: g.name }))} />
            </Form.Item>
            <Form.Item name="appCode" label="主归属应用">
              <Select options={(appsQ.data ?? []).map((a) => ({ value: a.appCode, label: a.appName }))} />
            </Form.Item>
          </div>
          <Form.Item name="parentRoleIds" label="继承已有角色（RBAC3，自动检测循环继承）">
            <Select
              mode="multiple"
              options={allRoles.filter((r) => r.id !== editingRole?.id).map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }))}
            />
          </Form.Item>
          <Form.Item name="mutexRoleIds" label="互斥角色（禁止同一职员同时兼任）">
            <Select
              mode="multiple"
              options={allRoles.filter((r) => r.id !== editingRole?.id).map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }))}
            />
          </Form.Item>
          <Form.Item name="note" label="职责说明">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="新增角色组"
        open={groupModalOpen}
        onCancel={() => setGroupModalOpen(false)}
        onOk={() => void groupForm.submit()}
        confirmLoading={saveGroupMut.isPending}
      >
        <Form form={groupForm} layout="vertical" onFinish={(v) => saveGroupMut.mutate(v)}>
          <Form.Item name="name" label="角色组名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="code" label="角色组编码" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="note" label="说明">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

// ============================================================================
// 9. 资源目录 (/iam/catalog/apps) — Ant Design Splitter + Menu + WorkspaceList
// ============================================================================
export function UnifiedResourceCatalogPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [selectedApp, setSelectedApp] = useState<string>('tianquan')
  const [filters, setFilters] = useState({ name: '', group: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [menuModal, setMenuModal] = useState<{ open: boolean; editing: CatalogMenu | null }>({
    open: false,
    editing: null,
  })
  const [actionModal, setActionModal] = useState<{ open: boolean; menuId: number; editing: CatalogAction | null }>({
    open: false,
    menuId: 0,
    editing: null,
  })
  const [fieldModal, setFieldModal] = useState<{ open: boolean; menuId: number; editing: CatalogField | null }>({
    open: false,
    menuId: 0,
    editing: null,
  })
  const [menuForm] = Form.useForm()
  const [actionForm] = Form.useForm()
  const [fieldForm] = Form.useForm()

  const appsQ = useQuery({
    queryKey: ['tq', 'catalog-apps-all'],
    queryFn: () => api.request<CatalogApp[]>('/api/v1/tianquan/catalog/apps'),
  })
  const refresh = () => void qc.invalidateQueries({ queryKey: ['tq', 'catalog-apps-all'] })

  const saveMenuMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      menuModal.editing
        ? api.request(`/api/v1/tianquan/catalog/menus/${menuModal.editing.id}`, { method: 'PUT', body: v })
        : api.request('/api/v1/tianquan/catalog/menus', { method: 'POST', body: { ...v, appCode: selectedApp } }),
    onSuccess: () => {
      msg.success(menuModal.editing ? '页面已更新' : '页面已新增')
      setMenuModal({ open: false, editing: null })
      refresh()
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const delMenuMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/catalog/menus/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('页面已删除')
      refresh()
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const saveActionMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      actionModal.editing
        ? api.request(`/api/v1/tianquan/catalog/actions/${actionModal.editing.id}`, { method: 'PUT', body: v })
        : api.request(`/api/v1/tianquan/catalog/menus/${actionModal.menuId}/actions`, { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success('按钮已保存')
      setActionModal({ open: false, menuId: 0, editing: null })
      refresh()
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const delActionMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/catalog/actions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('按钮已删除')
      refresh()
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const saveFieldMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      fieldModal.editing
        ? api.request(`/api/v1/tianquan/catalog/fields/${fieldModal.editing.id}`, { method: 'PUT', body: v })
        : api.request(`/api/v1/tianquan/catalog/menus/${fieldModal.menuId}/fields`, { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success('字段已保存')
      setFieldModal({ open: false, menuId: 0, editing: null })
      refresh()
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const delFieldMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/catalog/fields/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('字段已删除')
      refresh()
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const syncTianshuMut = useMutation({
    mutationFn: () =>
      api.request<{ syncedCount: number; source: string }>('/api/v1/tianquan/catalog/sync-tianshu', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      msg.success(`已从天枢同步 ${res.syncedCount} 个应用（来源：${res.source}）`)
      refresh()
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const apps = appsQ.data ?? []
  const curApp = apps.find((a) => a.appCode === selectedApp) ?? apps[0]
  const allAppMenus = useMemo(() => curApp?.menus ?? [], [curApp])

  const groupOptions = useMemo(() => {
    const uniq = Array.from(new Set(allAppMenus.map((m) => m.group).filter(Boolean)))
    return uniq.map((g) => ({ value: g, label: g }))
  }, [allAppMenus])

  const filteredMenus = useMemo(() => {
    return allAppMenus.filter((m) => {
      if (filters.group && m.group !== filters.group) return false
      if (filters.name) {
        const q = filters.name.toLowerCase()
        if (
          !m.name.toLowerCase().includes(q) &&
          !m.code.toLowerCase().includes(q) &&
          !m.route.toLowerCase().includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [allAppMenus, filters])

  const pagedMenus = useMemo(() => {
    const start = (pageNo - 1) * pageSize
    return filteredMenus.slice(start, start + pageSize)
  }, [filteredMenus, pageNo, pageSize])

  const pageMeta = useMemo(
    () => ({
      total: filteredMenus.length,
      pageNo,
      pageSize,
      pages: Math.ceil(filteredMenus.length / pageSize),
      hasNext: pageNo * pageSize < filteredMenus.length,
      hasPrevious: pageNo > 1,
    }),
    [filteredMenus.length, pageNo, pageSize],
  )

  return (
    <div className="tq-page">
      {ctxHolder}
      <Splitter className="tq-splitter">
        <Splitter.Panel defaultSize={256} min={200} max={360} className="tq-splitter-left">
          <Card
            size="small"
            title={`已注册应用 (${apps.length})`}
            className="tq-side-card"
            styles={{ body: { padding: 6 } }}
          >
            <Menu
              mode="inline"
              className="tq-side-menu"
              selectedKeys={curApp ? [curApp.appCode] : []}
              onClick={({ key }) => {
                setSelectedApp(key)
                setFilters({ name: '', group: '' })
                resetPage()
              }}
              items={apps.map((a) => ({
                key: a.appCode,
                icon: <AppstoreOutlined />,
                label: (
                  <Flex justify="space-between" align="center" gap={6}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.appName}</span>
                    <Tag style={{ marginInlineEnd: 0 }}>{a.menus.length}</Tag>
                  </Flex>
                ),
              }))}
            />
          </Card>
        </Splitter.Panel>

        <Splitter.Panel className="tq-splitter-right">
          <WorkspaceList
            preserveTableOnEmpty
            search={{
              defaultVisibleCount: 4,
              loading: appsQ.isFetching,
              onSearch: () => {
                resetPage()
                void appsQ.refetch()
              },
              onReset: () => {
                setFilters({ name: '', group: '' })
                resetPage()
              },
              items: [
                <Input
                  key="name"
                  placeholder="页面名称 / 编码 / 路由"
                  style={{ width: '100%' }}
                  value={filters.name}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, name: e.target.value }))
                    resetPage()
                  }}
                  allowClear
                />,
                <Select
                  key="group"
                  placeholder="全部分组"
                  style={{ width: '100%' }}
                  value={filters.group || undefined}
                  onChange={(v) => {
                    setFilters((f) => ({ ...f, group: v ?? '' }))
                    resetPage()
                  }}
                  allowClear
                  options={groupOptions}
                />,
              ],
            }}
            actions={
              <Space size={8}>
                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    menuForm.resetFields()
                    menuForm.setFieldsValue({ group: '业务模块', superOnly: false })
                    setMenuModal({ open: true, editing: null })
                  }}
                >
                  新增页面菜单
                </Button>
                <Button
                  icon={<SyncOutlined />}
                  loading={syncTianshuMut.isPending}
                  onClick={() => syncTianshuMut.mutate()}
                >
                  从天枢同步应用
                </Button>
              </Space>
            }
            table={
              <WorkspaceTable<CatalogMenu>
                rowKey="id"
                loading={appsQ.isPending}
                dataSource={pagedMenus}
                locale={{ emptyText: '暂无页面菜单数据' }}
                columns={[
                  { title: '页面名称', dataIndex: 'name', width: 150, fieldType: 'text', strong: true },
                  {
                    title: '所属分组',
                    dataIndex: 'group',
                    width: 120,
                    fieldType: 'enum',
                    filterOptions: groupOptions.map((g) => ({ label: g.label, value: g.value })),
                    render: (v: string) => <Tag style={{ margin: 0 }}>{v}</Tag>,
                  },
                  { title: '页面编码', dataIndex: 'code', width: 195, fieldType: 'text', code: true },
                  { title: '路由路径', dataIndex: 'route', width: 175, fieldType: 'text', mono: true },
                  {
                    title: '可见范围',
                    dataIndex: 'superOnly',
                    width: 115,
                    fieldType: 'enum',
                    filterOptions: [
                      { label: '平台专属', value: true },
                      { label: '租户可用', value: false },
                    ],
                    render: (superOnly: boolean) =>
                      superOnly ? (
                        <Tag color="error" style={{ margin: 0 }}>
                          平台专属
                        </Tag>
                      ) : (
                        <Tag color="success" style={{ margin: 0 }}>
                          租户可用
                        </Tag>
                      ),
                  },
                  {
                    title: '操作按钮',
                    key: 'catalogActions',
                    fieldType: 'text',
                    sortValue: (m) => m.actions.length,
                    filterValue: (m) => m.actions.map((a) => `${a.name} ${a.code}`),
                    render: (_, m) => (
                      <div className="tq-inline-btn-row">
                        {m.actions.map((a) => (
                          <Tooltip key={a.id} title={`权限编码: ${a.code}`}>
                            <span className="tq-btn-pill">
                              <strong>{a.name}</strong>
                              <Button
                                type="text"
                                size="small"
                                icon={<EditOutlined />}
                                onClick={() => {
                                  actionForm.setFieldsValue(a)
                                  setActionModal({ open: true, menuId: m.id, editing: a })
                                }}
                              />
                              <Popconfirm title={`删除按钮「${a.name}」？`} onConfirm={() => delActionMut.mutate(a.id)}>
                                <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                              </Popconfirm>
                            </span>
                          </Tooltip>
                        ))}
                        <Button
                          size="small"
                          type="dashed"
                          icon={<PlusOutlined />}
                          onClick={() => {
                            actionForm.resetFields()
                            setActionModal({ open: true, menuId: m.id, editing: null })
                          }}
                        >
                          按钮
                        </Button>
                      </div>
                    ),
                  },
                  {
                    title: '业务字段',
                    key: 'catalogFields',
                    width: 280,
                    fieldType: 'text',
                    sortValue: (m) => m.fields.length,
                    filterValue: (m) => m.fields.map((f) => `${f.name} ${f.key}`),
                    render: (_, m) => (
                      <WorkspaceOverflowTags
                        maxVisible={2}
                        alwaysShowPopover={m.fields.length > 0}
                        emptyText="暂无字段"
                        popoverTitle={`业务字段 (${m.fields.length})`}
                        items={m.fields.map((f) => ({
                          key: f.id,
                          label: f.name,
                          color: f.sensitive ? 'warning' : undefined,
                        }))}
                        renderPopoverContent={() => (
                          <div className="tq-popover-list">
                            {m.fields.map((f) => (
                              <div key={f.id} className="tq-popover-row">
                                <Space size={6}>
                                  <strong>{f.name}</strong>
                                  {f.sensitive && (
                                    <Tag color="warning" style={{ margin: 0 }}>
                                      敏感
                                    </Tag>
                                  )}
                                  <span className="tq-mono" style={{ color: '#64748B' }}>
                                    {f.key}
                                  </span>
                                  <Tag style={{ margin: 0 }}>{accessLevelLabel(f.defaultAccess)}</Tag>
                                </Space>
                                <Space size={2}>
                                  <Button
                                    type="text"
                                    size="small"
                                    icon={<EditOutlined />}
                                    onClick={() => {
                                      fieldForm.setFieldsValue(f)
                                      setFieldModal({ open: true, menuId: m.id, editing: f })
                                    }}
                                  />
                                  <Popconfirm
                                    title={`删除字段「${f.name}」？`}
                                    onConfirm={() => delFieldMut.mutate(f.id)}
                                  >
                                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                                  </Popconfirm>
                                </Space>
                              </div>
                            ))}
                          </div>
                        )}
                        extraInline={
                          <Button
                            size="small"
                            type="dashed"
                            icon={<PlusOutlined />}
                            onClick={() => {
                              fieldForm.resetFields()
                              fieldForm.setFieldsValue({ sensitive: false, defaultAccess: 'WRITABLE' })
                              setFieldModal({ open: true, menuId: m.id, editing: null })
                            }}
                          >
                            字段
                          </Button>
                        }
                      />
                    ),
                  },
                  {
                    title: '操作',
                    key: 'actions',
                    isAction: true,
                    render: (_, m) => (
                      <>
                        <Button
                          type="link"
                          size="small"
                          onClick={() => {
                            menuForm.setFieldsValue(m)
                            setMenuModal({ open: true, editing: m })
                          }}
                        >
                          编辑
                        </Button>
                        <Popconfirm
                          title={`确认删除页面「${m.name}」及其所有按钮与字段？`}
                          onConfirm={() => delMenuMut.mutate(m.id)}
                        >
                          <Button type="link" size="small" danger>
                            删除
                          </Button>
                        </Popconfirm>
                      </>
                    ),
                  },
                ]}
              />
            }
            pagination={buildTablePagination(pageMeta, pageNo, pageSize, onPageChange)}
            pageState={buildPageState(appsQ)}
          />
        </Splitter.Panel>
      </Splitter>

      <Modal
        title={menuModal.editing ? `编辑页面 · ${menuModal.editing.name}` : '新增页面'}
        open={menuModal.open}
        onCancel={() => setMenuModal({ open: false, editing: null })}
        onOk={() => void menuForm.submit()}
        confirmLoading={saveMenuMut.isPending}
      >
        <Form form={menuForm} layout="vertical" onFinish={(v) => saveMenuMut.mutate(v)}>
          <Form.Item name="group" label="所属分组" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="name" label="页面名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="code" label="页面编码" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="route" label="页面路由" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="superOnly" valuePropName="checked">
            <Checkbox>仅平台系统管理员可见</Checkbox>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={actionModal.editing ? '编辑按钮' : '新增操作按钮'}
        open={actionModal.open}
        onCancel={() => setActionModal({ open: false, menuId: 0, editing: null })}
        onOk={() => void actionForm.submit()}
        confirmLoading={saveActionMut.isPending}
      >
        <Form form={actionForm} layout="vertical" onFinish={(v) => saveActionMut.mutate(v)}>
          <Form.Item name="name" label="按钮名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="code" label="权限编码" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={fieldModal.editing ? '编辑字段' : '新增业务字段'}
        open={fieldModal.open}
        onCancel={() => setFieldModal({ open: false, menuId: 0, editing: null })}
        onOk={() => void fieldForm.submit()}
        confirmLoading={saveFieldMut.isPending}
      >
        <Form form={fieldForm} layout="vertical" onFinish={(v) => saveFieldMut.mutate(v)}>
          <Form.Item name="name" label="字段名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="key" label="字段 Key" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="sensitive" valuePropName="checked">
            <Checkbox>标记为敏感字段</Checkbox>
          </Form.Item>
          <Form.Item name="defaultAccess" label="默认权限策略" rules={[{ required: true }]}>
            <Select options={[...FIELD_ACCESS_OPTIONS]} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
