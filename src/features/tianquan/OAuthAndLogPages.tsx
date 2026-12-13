import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  KeyOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyOutlined,
} from '@ant-design/icons'
import {
  Button,
  Checkbox,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd'
import {
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceOverflowTags,
  WorkspaceTable,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useFeatureApi } from '../../api/tianquanClient'
import { formatLocalDateTime, getBrowserTimeZone } from '../../utils/dateTime'
import { buildPageState, buildTablePagination, usePageState, type PageData } from './usePageQuery'
import type {
  DeviceSessionItem,
  LoginLogItem,
  OAuthClientItem,
  OperationLogItem,
  ResourceServerItem,
  SigningKeyItem,
} from './types'

const COMMON_STATUS_OPTIONS = [
  { label: '已启用', value: 'ACTIVE' },
  { label: '已停用', value: 'DISABLED' },
] as const

const BIZ_OPTIONS = [
  { value: 'AUTH_LOGIN', label: '身份登录' },
  { value: 'IAM_TENANT', label: '租户管理' },
  { value: 'IAM_REGION', label: '监管区划' },
  { value: 'IAM_ORG', label: '组织管理' },
  { value: 'IAM_DEPT', label: '部门管理' },
  { value: 'IAM_POSITION', label: '岗位管理' },
  { value: 'IAM_STAFF', label: '职员管理' },
  { value: 'IAM_USER', label: '用户管理' },
  { value: 'IAM_RBAC', label: '角色与权限' },
  { value: 'IAM_CATALOG', label: '资源目录' },
  { value: 'OAUTH2', label: 'OAuth2 客户端' },
  { value: 'SECURITY_SESSION', label: '设备会话' },
  { value: 'SECURITY_JWKS', label: '签名密钥' },
] as const

function splitScopeTokens(raw?: string): string[] {
  if (!raw) return []
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

// ============================================================================
// 10. OAuth 客户端 (/iam/oauth/clients)
// ============================================================================
export function OAuthClientsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState({ clientId: '', name: '', clientType: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<OAuthClientItem | null>(null)
  const [grantClient, setGrantClient] = useState<OAuthClientItem | null>(null)
  const [selectedServers, setSelectedServers] = useState<string[]>([])
  const [form] = Form.useForm()

  const clientsQ = useQuery({
    queryKey: ['tq', 'oauth-clients-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<OAuthClientItem>>('/api/v1/tianquan/oauth/clients/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })
  const serversQ = useQuery({
    queryKey: ['tq', 'oauth-rs-all'],
    enabled: Boolean(grantClient),
    queryFn: () => api.request<ResourceServerItem[]>('/api/v1/tianquan/oauth/resource-servers'),
  })

  const saveMut = useMutation({
    mutationFn: (v: Record<string, unknown>) => {
      const grantTypes = String(v.grantTypesText ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const payload = { ...v, grantTypes }
      return editing
        ? api.request(`/api/v1/tianquan/oauth/clients/${editing.id}`, { method: 'PUT', body: payload })
        : api.request('/api/v1/tianquan/oauth/clients', { method: 'POST', body: payload })
    },
    onSuccess: () => {
      msg.success('客户端已保存')
      setModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'oauth-clients-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const grantMut = useMutation({
    mutationFn: ({ id, servers }: { id: number; servers: string[] }) =>
      api.request(`/api/v1/tianquan/oauth/clients/${id}/grants`, {
        method: 'PUT',
        body: { servers, reason: '更新客户端资源授权' },
      }),
    onSuccess: () => {
      msg.success('资源服务器授权已更新')
      setGrantClient(null)
      void qc.invalidateQueries({ queryKey: ['tq', 'oauth-clients-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const rotateMut = useMutation({
    mutationFn: (id: number) =>
      api.request<{ secretVersion: number; newSecretOnce: string }>(`/api/v1/tianquan/oauth/clients/${id}/rotate-secret`, {
        method: 'POST',
        body: { reason: '定期密钥轮转' },
      }),
    onSuccess: (res) => {
      Modal.success({
        title: `新客户端密钥已签发（v${res.secretVersion}）`,
        content: (
          <div>
            <Typography.Paragraph type="secondary">请立即复制妥善保存，关闭后将不再展示明文：</Typography.Paragraph>
            <Typography.Text code copyable>
              {res.newSecretOnce}
            </Typography.Text>
          </div>
        ),
      })
      void qc.invalidateQueries({ queryKey: ['tq', 'oauth-clients-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.request(`/api/v1/tianquan/oauth/clients/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: () => {
      msg.success('客户端状态已更新')
      void qc.invalidateQueries({ queryKey: ['tq', 'oauth-clients-page'] })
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
          loading: clientsQ.isFetching,
          onSearch: () => {
            resetPage()
            void clientsQ.refetch()
          },
          onReset: () => {
            setFilters({ clientId: '', name: '', clientType: '', status: '' })
            resetPage()
          },
          items: [
            <Input
              key="clientId"
              placeholder="Client ID"
              style={{ width: '100%' }}
              value={filters.clientId}
              onChange={(e) => {
                setFilters((f) => ({ ...f, clientId: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="name"
              placeholder="客户端名称"
              style={{ width: '100%' }}
              value={filters.name}
              onChange={(e) => {
                setFilters((f) => ({ ...f, name: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="clientType"
              placeholder="全部类型"
              style={{ width: '100%' }}
              value={filters.clientType || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, clientType: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[
                { value: 'PUBLIC_PKCE', label: '公开客户端 (PKCE)' },
                { value: 'CONFIDENTIAL_M2M', label: '机密客户端 (M2M)' },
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
              options={[...COMMON_STATUS_OPTIONS]}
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
                  clientType: 'PUBLIC_PKCE',
                  grantTypesText: 'authorization_code,refresh_token',
                  scopes: 'openid profile email',
                  accessTokenTtl: '900s',
                  status: 'ACTIVE',
                })
                setModalOpen(true)
              }}
            >
              注册客户端
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<OAuthClientItem>
            rowKey="id"
            loading={clientsQ.isPending}
            dataSource={clientsQ.data?.records ?? []}
            locale={{ emptyText: '暂无 OAuth 客户端数据' }}
            columns={[
              { title: 'Client ID', dataIndex: 'clientId', width: 220, fieldType: 'text', code: true, strong: true },
              { title: '客户端名称', dataIndex: 'name', width: 180, fieldType: 'text', strong: true },
              {
                title: '客户端类型',
                dataIndex: 'clientType',
                width: 155,
                fieldType: 'enum',
                filterOptions: [
                  { label: '公开客户端 (PKCE)', value: 'PUBLIC_PKCE' },
                  { label: '机密客户端 (M2M)', value: 'CONFIDENTIAL_M2M' },
                ],
                render: (v: string) => (
                  <Tag color={v === 'PUBLIC_PKCE' ? 'processing' : 'warning'} style={{ margin: 0 }}>
                    {v}
                  </Tag>
                ),
              },
              {
                title: '密钥版本',
                dataIndex: 'secretVersion',
                width: 100,
                fieldType: 'number',
                render: (v: number) => <span className="tq-mono">v{v ?? 1}</span>,
              },
              {
                title: '授权模式',
                dataIndex: 'grantTypes',
                width: 220,
                fieldType: 'text',
                sortValue: (r) => r.grantTypes?.length ?? 0,
                filterValue: (r) => r.grantTypes ?? [],
                render: (g: string[]) => {
                  const list = g ?? []
                  return (
                    <WorkspaceOverflowTags
                      maxVisible={2}
                      popoverTitle={`授权模式 (${list.length})`}
                      items={list.map((item) => ({ key: item, label: item }))}
                    />
                  )
                },
              },
              {
                title: '允许 Scopes',
                dataIndex: 'scopes',
                width: 200,
                fieldType: 'text',
                render: (s: string) => {
                  const tokens = splitScopeTokens(s)
                  return (
                    <WorkspaceOverflowTags
                      maxVisible={2}
                      popoverTitle={`允许 Scopes (${tokens.length})`}
                      items={tokens.map((t) => ({ key: t, label: t, color: 'blue' }))}
                    />
                  )
                },
              },
              {
                title: 'Redirect URIs',
                dataIndex: 'redirectUris',
                width: 220,
                fieldType: 'text',
                render: (v: string) => <WorkspaceEllipsisText value={v} mono maxWidth={200} />,
              },
              { title: 'Token TTL', dataIndex: 'accessTokenTtl', width: 110, fieldType: 'text', mono: true },
              {
                title: '已授权资源服务器',
                dataIndex: 'resourceGrants',
                width: 220,
                fieldType: 'text',
                sortValue: (r) => r.resourceGrants?.length ?? 0,
                filterValue: (r) => (r.resourceGrants ?? []).map((x) => x.serverCode),
                render: (gs: OAuthClientItem['resourceGrants']) => {
                  const list = gs ?? []
                  return (
                    <WorkspaceOverflowTags
                      maxVisible={2}
                      alwaysShowPopover={list.length > 0}
                      popoverTitle={`已授权资源服务器 (${list.length})`}
                      items={list.map((g) => ({
                        key: g.serverCode,
                        label: `${g.serverCode} (${g.scopes.length})`,
                        color: 'success',
                      }))}
                      renderPopoverContent={() => (
                        <div className="tq-popover-list">
                          {list.map((g) => (
                            <div key={g.serverCode} className="tq-popover-row">
                              <Tag color="success" style={{ margin: 0 }}>
                                {g.serverCode}
                              </Tag>
                              <span className="tq-mono" style={{ color: '#64748B' }}>
                                {g.scopes.join(', ') || '默认'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    />
                  )
                },
              },
              {
                title: '状态',
                dataIndex: 'status',
                width: 100,
                fieldType: 'enum',
                filterOptions: COMMON_STATUS_OPTIONS,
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
                      icon={<SafetyOutlined />}
                      onClick={() => {
                        setGrantClient(r)
                        setSelectedServers((r.resourceGrants ?? []).map((x) => x.serverCode))
                      }}
                    >
                      资源授权
                    </Button>
                    <Button
                      type="link"
                      size="small"
                      onClick={() => {
                        setEditing(r)
                        form.setFieldsValue({ ...r, grantTypesText: (r.grantTypes ?? []).join(',') })
                        setModalOpen(true)
                      }}
                    >
                      编辑
                    </Button>
                    {r.clientType === 'CONFIDENTIAL_M2M' && (
                      <Popconfirm title="确认生成新 Secret 并轮转版本？" onConfirm={() => rotateMut.mutate(r.id)}>
                        <Button type="link" size="small">
                          轮转密钥
                        </Button>
                      </Popconfirm>
                    )}
                    <Button
                      type="link"
                      size="small"
                      danger={r.status === 'ACTIVE'}
                      onClick={() =>
                        statusMut.mutate({ id: r.id, status: r.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' })
                      }
                    >
                      {r.status === 'ACTIVE' ? '停用' : '启用'}
                    </Button>
                  </>
                ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(clientsQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(clientsQ)}
      />

      <Modal
        title={editing ? `编辑客户端 · ${editing.clientId}` : '注册 OAuth2 客户端'}
        open={modalOpen}
        width={640}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
            <Form.Item name="clientId" label="Client ID" rules={[{ required: true }]}>
              <Input disabled={Boolean(editing)} />
            </Form.Item>
            <Form.Item name="name" label="客户端名称" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="clientType" label="客户端类型">
              <Select
                options={[
                  { value: 'PUBLIC_PKCE', label: '公开客户端 (PKCE)' },
                  { value: 'CONFIDENTIAL_M2M', label: '机密客户端 (M2M)' },
                ]}
              />
            </Form.Item>
            <Form.Item name="accessTokenTtl" label="Access Token TTL">
              <Input />
            </Form.Item>
          </div>
          <Form.Item name="grantTypesText" label="授权模式（逗号分隔）" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="redirectUris" label="Redirect URIs">
            <Input />
          </Form.Item>
          <Form.Item name="scopes" label="允许 Scopes">
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`资源服务器授权 · ${grantClient?.clientId ?? ''}`}
        open={Boolean(grantClient)}
        onCancel={() => setGrantClient(null)}
        onOk={() => grantClient && grantMut.mutate({ id: grantClient.id, servers: selectedServers })}
        confirmLoading={grantMut.isPending}
      >
        <Checkbox.Group
          value={selectedServers}
          onChange={(vals) => setSelectedServers(vals as string[])}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          {(serversQ.data ?? []).map((rs) => (
            <Checkbox key={rs.code} value={rs.code}>
              <strong>{rs.name}</strong> <span className="tq-mono" style={{ color: '#64748B' }}>({rs.code})</span>
            </Checkbox>
          ))}
        </Checkbox.Group>
      </Modal>
    </div>
  )
}

// ============================================================================
// 11. 资源服务器 (/iam/oauth/resource-servers)
// ============================================================================
export function ResourceServersPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState({ code: '', name: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ResourceServerItem | null>(null)
  const [form] = Form.useForm()

  const rsQ = useQuery({
    queryKey: ['tq', 'oauth-rs-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<ResourceServerItem>>('/api/v1/tianquan/oauth/resource-servers/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })
  const saveMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editing
        ? api.request(`/api/v1/tianquan/oauth/resource-servers/${editing.id}`, { method: 'PUT', body: v })
        : api.request('/api/v1/tianquan/oauth/resource-servers', { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success('资源服务器已保存')
      setModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'oauth-rs-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'oauth-rs-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const delMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/oauth/resource-servers/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('资源服务器已删除')
      void qc.invalidateQueries({ queryKey: ['tq', 'oauth-rs-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'oauth-rs-all'] })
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
          loading: rsQ.isFetching,
          onSearch: () => {
            resetPage()
            void rsQ.refetch()
          },
          onReset: () => {
            setFilters({ code: '', name: '', status: '' })
            resetPage()
          },
          items: [
            <Input
              key="code"
              placeholder="服务编码"
              style={{ width: '100%' }}
              value={filters.code}
              onChange={(e) => {
                setFilters((f) => ({ ...f, code: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="name"
              placeholder="名称"
              style={{ width: '100%' }}
              value={filters.name}
              onChange={(e) => {
                setFilters((f) => ({ ...f, name: e.target.value }))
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
              options={[...COMMON_STATUS_OPTIONS]}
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
              注册资源服务器
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<ResourceServerItem>
            rowKey="id"
            loading={rsQ.isPending}
            dataSource={rsQ.data?.records ?? []}
            locale={{ emptyText: '暂无资源服务器数据' }}
            columns={[
              { title: '服务编码', dataIndex: 'code', width: 150, fieldType: 'text', code: true, strong: true },
              { title: '服务名称', dataIndex: 'name', width: 180, fieldType: 'text', strong: true },
              {
                title: 'Audience (aud)',
                dataIndex: 'audience',
                width: 240,
                fieldType: 'text',
                render: (v: string) => <WorkspaceEllipsisText value={v} mono maxWidth={220} />,
              },
              {
                title: '声明 Scopes',
                dataIndex: 'scopes',
                width: 240,
                fieldType: 'text',
                render: (v: string) => {
                  const tokens = splitScopeTokens(v)
                  return (
                    <WorkspaceOverflowTags
                      maxVisible={2}
                      popoverTitle={`声明 Scopes (${tokens.length})`}
                      items={tokens.map((t) => ({ key: t, label: t, color: 'blue' }))}
                    />
                  )
                },
              },
              { title: '说明', dataIndex: 'note', width: 200, fieldType: 'text' },
              {
                title: '状态',
                dataIndex: 'status',
                width: 100,
                fieldType: 'enum',
                filterOptions: COMMON_STATUS_OPTIONS,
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
                      onClick={() => {
                        setEditing(r)
                        form.setFieldsValue(r)
                        setModalOpen(true)
                      }}
                    >
                      编辑
                    </Button>
                    <Popconfirm title={`确认删除资源服务器「${r.code}」？`} onConfirm={() => delMut.mutate(r.id)}>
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
        pagination={buildTablePagination(rsQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(rsQ)}
      />

      <Modal
        title={editing ? `编辑资源服务器 · ${editing.code}` : '注册资源服务器'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <Form.Item name="code" label="服务编码" rules={[{ required: true }]}>
            <Input disabled={Boolean(editing)} />
          </Form.Item>
          <Form.Item name="name" label="名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="audience" label="Audience (JWT aud)" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="scopes" label="声明 Scopes（逗号分隔）" rules={[{ required: true }]}>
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
// 12. 登录设备与在线会话 (/iam/security/sessions)
// ============================================================================
export function SessionsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState({ username: '', channel: '', ip: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)

  const sessQ = useQuery({
    queryKey: ['tq', 'sessions-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<DeviceSessionItem>>('/api/v1/tianquan/security/sessions/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })
  const kickMut = useMutation({
    mutationFn: (id: number) =>
      api.request<{ platform: string; remainingDevices: number }>(`/api/v1/tianquan/security/sessions/${id}/revoke`, {
        method: 'POST',
        body: { reason: '单端强制下线' },
      }),
    onSuccess: (res) => {
      msg.success(`已下线「${res.platform}」，其余 ${res.remainingDevices} 个终端保持在线`)
      void qc.invalidateQueries({ queryKey: ['tq', 'sessions-page'] })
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
          loading: sessQ.isFetching,
          onSearch: () => {
            resetPage()
            void sessQ.refetch()
          },
          onReset: () => {
            setFilters({ username: '', channel: '', ip: '' })
            resetPage()
          },
          items: [
            <Input
              key="username"
              placeholder="登录账号"
              style={{ width: '100%' }}
              value={filters.username}
              onChange={(e) => {
                setFilters((f) => ({ ...f, username: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="channel"
              placeholder="全部终端类型"
              style={{ width: '100%' }}
              value={filters.channel || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, channel: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[
                { value: 'BROWSER', label: '浏览器' },
                { value: 'APP', label: 'App 移动端' },
              ]}
            />,
            <Input
              key="ip"
              placeholder="来源 IP"
              style={{ width: '100%' }}
              value={filters.ip}
              onChange={(e) => {
                setFilters((f) => ({ ...f, ip: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
          ],
        }}
        table={
          <WorkspaceTable<DeviceSessionItem>
            rowKey="id"
            loading={sessQ.isPending}
            dataSource={sessQ.data?.records ?? []}
            locale={{ emptyText: '暂无在线会话数据' }}
            columns={[
              { title: '会话标识', dataIndex: 'sessionKey', width: 180, fieldType: 'text', code: true },
              { title: '登录账号', dataIndex: 'username', width: 140, fieldType: 'text', mono: true, strong: true },
              {
                title: '在线端数',
                dataIndex: 'activeDevicesForUser',
                width: 110,
                fieldType: 'number',
                render: (_: number, r: DeviceSessionItem) => (
                  <Tag style={{ margin: 0 }}>
                    {r.activeDevicesForUser} / {r.maxDevicesPerUser} 端
                  </Tag>
                ),
              },
              { title: '所属租户', dataIndex: 'tenantCode', width: 115, fieldType: 'text', mono: true },
              {
                title: '终端类型',
                dataIndex: 'channel',
                width: 110,
                fieldType: 'enum',
                filterOptions: [
                  { label: '浏览器', value: 'BROWSER' },
                  { label: 'App', value: 'APP' },
                ],
                render: (c: string) => (
                  <Tag color={c === 'BROWSER' ? 'processing' : 'warning'} style={{ margin: 0 }}>
                    {c === 'BROWSER' ? '浏览器' : 'App'}
                  </Tag>
                ),
              },
              { title: '设备平台', dataIndex: 'platform', width: 160, fieldType: 'text' },
              { title: '接入客户端', dataIndex: 'clientName', width: 160, fieldType: 'text' },
              { title: '来源 IP', dataIndex: 'ipAddress', width: 145, fieldType: 'text', mono: true },
              {
                title: '登录时间',
                dataIndex: 'loginAt',
                width: 175,
                fieldType: 'datetime',
                render: (v: string) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '过期时间',
                dataIndex: 'expiresAt',
                width: 175,
                fieldType: 'datetime',
                render: (v: string) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '操作',
                key: 'actions',
                isAction: true,
                render: (_, r) => (
                  <Popconfirm
                    title={`仅下线「${r.platform}」？`}
                    description={`将仅吊销此终端会话，${r.username} 其余 ${Math.max(0, r.activeDevicesForUser - 1)} 个终端保持在线。`}
                    onConfirm={() => kickMut.mutate(r.id)}
                  >
                    <Button type="link" danger size="small">
                      仅下线该端
                    </Button>
                  </Popconfirm>
                ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(sessQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(sessQ)}
      />
    </div>
  )
}

// ============================================================================
// 13. 签名密钥 JWKS (/iam/security/keys)
// ============================================================================
export function SigningKeysPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [jwksOpen, setJwksOpen] = useState(false)
  const { pageNo, pageSize, onPageChange } = usePageState(10)

  const keysQ = useQuery({
    queryKey: ['tq', 'signing-keys-page', pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<SigningKeyItem>>('/api/v1/tianquan/security/keys/page', {
        query: { pageNo, pageSize },
      }),
  })
  const rotateMut = useMutation({
    mutationFn: () =>
      api.request<{ kid: string }>('/api/v1/tianquan/security/keys/rotate', {
        method: 'POST',
        body: { reason: '主签名密钥滚动轮转' },
      }),
    onSuccess: (res) => {
      msg.success(`新主密钥 ${res.kid} 已启用，旧主密钥已平滑降级为仅验签`)
      void qc.invalidateQueries({ queryKey: ['tq', 'signing-keys-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })
  const revokeMut = useMutation({
    mutationFn: (id: number) => api.request(`/api/v1/tianquan/security/keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      msg.success('历史签名密钥已吊销')
      void qc.invalidateQueries({ queryKey: ['tq', 'signing-keys-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const jwksJson = useMemo(
    () => JSON.stringify({ keys: (keysQ.data?.records ?? []).map((k) => k.publicJwk) }, null, 2),
    [keysQ.data],
  )

  return (
    <div className="tq-page">
      {ctxHolder}
      <WorkspaceList
        preserveTableOnEmpty
        actions={
          <Space size={8}>
            <Popconfirm
              title="轮转生成新的 RS256 主签发密钥？"
              description="旧主密钥将自动降级为仅验签 (VERIFY_ONLY) 以保障在线 Token 平滑过渡。"
              onConfirm={() => rotateMut.mutate()}
            >
              <Button type="primary" icon={<ReloadOutlined />} loading={rotateMut.isPending}>
                轮转生成新主密钥
              </Button>
            </Popconfirm>
            <Button icon={<KeyOutlined />} onClick={() => setJwksOpen(true)}>
              预览 JWKS 公钥集
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<SigningKeyItem>
            rowKey="id"
            loading={keysQ.isPending}
            dataSource={keysQ.data?.records ?? []}
            locale={{ emptyText: '暂无签名密钥数据' }}
            columns={[
              { title: 'Key ID (kid)', dataIndex: 'kid', width: 220, fieldType: 'text', code: true, strong: true },
              {
                title: '算法',
                dataIndex: 'algorithm',
                width: 110,
                fieldType: 'enum',
                render: (v: string) => <Tag style={{ margin: 0 }}>{v}</Tag>,
              },
              { title: '用途', dataIndex: 'use', width: 100, fieldType: 'enum', mono: true },
              {
                title: '密钥状态',
                dataIndex: 'keyStatus',
                width: 160,
                fieldType: 'enum',
                filterOptions: [
                  { label: '主签发 (ACTIVE)', value: 'ACTIVE' },
                  { label: '仅验签 (VERIFY_ONLY)', value: 'VERIFY_ONLY' },
                ],
                render: (s: string) =>
                  s === 'ACTIVE' ? (
                    <Tag color="success" style={{ margin: 0 }}>
                      主签发 (ACTIVE)
                    </Tag>
                  ) : (
                    <Tag color="warning" style={{ margin: 0 }}>
                      仅验签 (VERIFY_ONLY)
                    </Tag>
                  ),
              },
              {
                title: '创建时间',
                dataIndex: 'createdAt',
                width: 175,
                fieldType: 'datetime',
                render: (v: string) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '计划过期时间',
                dataIndex: 'expiresAt',
                width: 175,
                fieldType: 'datetime',
                render: (v: string) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '操作',
                key: 'actions',
                isAction: true,
                render: (_, r) =>
                  r.keyStatus === 'ACTIVE' ? (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      当前主签发
                    </Typography.Text>
                  ) : (
                    <Popconfirm title={`确认彻底吊销历史密钥 ${r.kid}？`} onConfirm={() => revokeMut.mutate(r.id)}>
                      <Button type="link" danger size="small">
                        吊销移除
                      </Button>
                    </Popconfirm>
                  ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(keysQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(keysQ)}
      />

      <Drawer
        title="JWKS 公钥集 (/.well-known/jwks.json)"
        open={jwksOpen}
        width={560}
        onClose={() => setJwksOpen(false)}
        extra={<Typography.Text copyable={{ text: jwksJson }}>复制 JSON</Typography.Text>}
      >
        <pre className="tq-json-pre">{jwksJson}</pre>
      </Drawer>
    </div>
  )
}

// ============================================================================
// 14. 操作日志 (/iam/operation-logs)
// ============================================================================
export function OperationLogsPage() {
  const api = useFeatureApi()
  const [filters, setFilters] = useState({ biz: '', appCode: '', action: '', result: '', summaryQuery: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [detailLog, setDetailLog] = useState<OperationLogItem | null>(null)

  const logsQ = useQuery({
    queryKey: ['tq', 'op-logs-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<OperationLogItem>>('/api/v1/tianquan/operation-logs/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })

  const detailJson = useMemo(
    () => (detailLog ? JSON.stringify(detailLog.summary, null, 2) : ''),
    [detailLog],
  )

  return (
    <div className="tq-page">
      <WorkspaceList
        preserveTableOnEmpty
        search={{
          defaultVisibleCount: 4,
          loading: logsQ.isFetching,
          onSearch: () => {
            resetPage()
            void logsQ.refetch()
          },
          onReset: () => {
            setFilters({ biz: '', appCode: '', action: '', result: '', summaryQuery: '' })
            resetPage()
          },
          items: [
            <Select
              key="biz"
              placeholder="全部业务"
              style={{ width: '100%' }}
              value={filters.biz || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, biz: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[...BIZ_OPTIONS]}
            />,
            <Input
              key="action"
              placeholder="动作编码 (action)"
              style={{ width: '100%' }}
              value={filters.action}
              onChange={(e) => {
                setFilters((f) => ({ ...f, action: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="result"
              placeholder="全部结果"
              style={{ width: '100%' }}
              value={filters.result || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, result: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[
                { value: 'SUCCESS', label: '成功' },
                { value: 'FAILED', label: '失败' },
              ]}
            />,
            <Input
              key="summaryQuery"
              placeholder="摘要关键字"
              style={{ width: '100%' }}
              value={filters.summaryQuery}
              onChange={(e) => {
                setFilters((f) => ({ ...f, summaryQuery: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
          ],
        }}
        table={
          <WorkspaceTable<OperationLogItem>
            rowKey="id"
            loading={logsQ.isPending}
            dataSource={logsQ.data?.records ?? []}
            locale={{ emptyText: '暂无操作日志数据' }}
            columns={[
              { title: 'ID', dataIndex: 'id', width: 92, fieldType: 'number', mono: true },
              {
                title: `时间 (${getBrowserTimeZone()})`,
                dataIndex: 'timestamp',
                width: 185,
                fieldType: 'datetime',
                render: (v: string) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '业务类型',
                dataIndex: 'biz',
                width: 145,
                fieldType: 'enum',
                filterOptions: BIZ_OPTIONS.map((b) => ({ label: `${b.label} (${b.value})`, value: b.value })),
                render: (v: string) => <Tag style={{ margin: 0 }}>{v}</Tag>,
              },
              {
                title: '所属租户',
                key: 'tenantCode',
                width: 115,
                fieldType: 'text',
                sortValue: (r) => r.tenantCode ?? r.tenantId,
                filterValue: (r) => String(r.tenantCode ?? r.tenantId),
                render: (_, r) => <WorkspaceEllipsisText value={r.tenantCode ?? r.tenantId} mono />,
              },
              { title: '所属应用', dataIndex: 'appCode', width: 115, fieldType: 'text', mono: true },
              {
                title: '操作职员',
                key: 'staffName',
                width: 125,
                fieldType: 'text',
                sortValue: (r) => r.staffName ?? r.staffId ?? '',
                filterValue: (r) => String(r.staffName ?? r.staffId ?? ''),
                render: (_, r) => <WorkspaceEllipsisText value={r.staffName ?? r.staffId} />,
              },
              {
                title: '所属组织',
                key: 'orgName',
                width: 150,
                fieldType: 'text',
                sortValue: (r) => r.orgName ?? r.orgId ?? '',
                filterValue: (r) => String(r.orgName ?? r.orgId ?? ''),
                render: (_, r) => <WorkspaceEllipsisText value={r.orgName ?? r.orgId} maxWidth={132} />,
              },
              { title: '动作编码', dataIndex: 'action', width: 170, fieldType: 'text', code: true, strong: true },
              {
                title: '执行结果',
                dataIndex: 'result',
                width: 105,
                fieldType: 'enum',
                filterOptions: [
                  { label: 'SUCCESS', value: 'SUCCESS' },
                  { label: 'FAILED', value: 'FAILED' },
                ],
                render: (v: string) =>
                  v === 'SUCCESS' ? (
                    <Tag color="success" style={{ margin: 0 }}>
                      SUCCESS
                    </Tag>
                  ) : (
                    <Tag color="error" style={{ margin: 0 }}>
                      {v}
                    </Tag>
                  ),
              },
              {
                title: '操作',
                key: 'actions',
                isAction: true,
                render: (_, r) => (
                  <Tooltip title={JSON.stringify(r.summary ?? {})}>
                    <Button type="link" size="small" onClick={() => setDetailLog(r)}>
                      查看详情
                    </Button>
                  </Tooltip>
                ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(logsQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(logsQ)}
      />

      <Drawer
        title={`操作日志详情 · #${detailLog?.id ?? ''}`}
        open={Boolean(detailLog)}
        width={580}
        onClose={() => setDetailLog(null)}
        extra={detailLog ? <Typography.Text copyable={{ text: detailJson }}>复制 JSON</Typography.Text> : null}
      >
        {detailLog && (
          <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={1}>
              <Descriptions.Item label="业务类型">
                <Tag>{detailLog.biz}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="动作编码">
                <Typography.Text code>{detailLog.action}</Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="所属租户">
                <span className="tq-mono">{detailLog.tenantCode ?? detailLog.tenantId}</span>
              </Descriptions.Item>
              <Descriptions.Item label="所属应用">
                <span className="tq-mono">{detailLog.appCode}</span>
              </Descriptions.Item>
              <Descriptions.Item label="操作职员">
                {detailLog.staffName ?? detailLog.staffId ?? '—'}
              </Descriptions.Item>
              <Descriptions.Item label="所属组织">
                {detailLog.orgName ?? detailLog.orgId ?? '—'}
              </Descriptions.Item>
              <Descriptions.Item label={`发生时间 (${getBrowserTimeZone()})`}>
                <span className="tq-mono">{formatLocalDateTime(detailLog.timestamp)}</span>
              </Descriptions.Item>
            </Descriptions>
            <pre className="tq-json-pre">{detailJson}</pre>
          </Space>
        )}
      </Drawer>
    </div>
  )
}

// ============================================================================
// 15. 登录日志 (/iam/security/login-logs)
// ============================================================================
export function LoginLogsPage() {
  const api = useFeatureApi()
  const [filters, setFilters] = useState({
    username: '',
    channel: '',
    result: '',
    ipAddress: '',
    keyword: '',
  })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)

  const logsQ = useQuery({
    queryKey: ['tq', 'login-logs-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<LoginLogItem>>('/api/v1/tianquan/security/login-logs/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })

  return (
    <div className="tq-page">
      <WorkspaceList
        preserveTableOnEmpty
        search={{
          defaultVisibleCount: 4,
          hiddenActiveCount: filters.keyword ? 1 : 0,
          loading: logsQ.isFetching,
          onSearch: () => {
            resetPage()
            void logsQ.refetch()
          },
          onReset: () => {
            setFilters({ username: '', channel: '', result: '', ipAddress: '', keyword: '' })
            resetPage()
          },
          items: [
            <Input
              key="username"
              placeholder="登录账号"
              style={{ width: '100%' }}
              value={filters.username}
              onChange={(e) => {
                setFilters((f) => ({ ...f, username: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="channel"
              placeholder="全部端类型"
              style={{ width: '100%' }}
              value={filters.channel || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, channel: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[
                { value: 'BROWSER', label: 'BROWSER' },
                { value: 'APP', label: 'APP' },
              ]}
            />,
            <Select
              key="result"
              placeholder="全部结果"
              style={{ width: '100%' }}
              value={filters.result || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, result: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[
                { value: 'SUCCESS', label: '成功' },
                { value: 'FAILED', label: '失败' },
              ]}
            />,
            <Input
              key="ipAddress"
              placeholder="登录 IP"
              style={{ width: '100%' }}
              value={filters.ipAddress}
              onChange={(e) => {
                setFilters((f) => ({ ...f, ipAddress: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="keyword"
              placeholder="关键字（终端 / 客户端 / 说明）"
              style={{ width: '100%' }}
              value={filters.keyword}
              onChange={(e) => {
                setFilters((f) => ({ ...f, keyword: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
          ],
        }}
        table={
          <WorkspaceTable<LoginLogItem>
            rowKey="id"
            loading={logsQ.isPending}
            dataSource={logsQ.data?.records ?? []}
            locale={{ emptyText: '暂无登录日志数据' }}
            columns={[
              {
                title: `登录时间 (${getBrowserTimeZone()})`,
                dataIndex: 'loginAt',
                width: 185,
                fieldType: 'datetime',
                render: (v: string) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              { title: '登录账号', dataIndex: 'username', width: 140, fieldType: 'text', code: true, strong: true },
              { title: '姓名 / 显示名', dataIndex: 'displayName', width: 130, fieldType: 'text' },
              {
                title: '登录结果',
                dataIndex: 'result',
                width: 100,
                fieldType: 'enum',
                filterOptions: [
                  { label: '成功', value: 'SUCCESS' },
                  { label: '失败', value: 'FAILED' },
                ],
                render: (v: string) =>
                  v === 'SUCCESS' ? (
                    <Tag color="success" style={{ margin: 0 }}>
                      成功
                    </Tag>
                  ) : (
                    <Tag color="error" style={{ margin: 0 }}>
                      失败
                    </Tag>
                  ),
              },
              {
                title: '端类型',
                dataIndex: 'channel',
                width: 105,
                fieldType: 'enum',
                filterOptions: [
                  { label: 'BROWSER', value: 'BROWSER' },
                  { label: 'APP', value: 'APP' },
                ],
                render: (v: string) => <Tag style={{ margin: 0 }}>{v || 'BROWSER'}</Tag>,
              },
              {
                title: '终端平台',
                dataIndex: 'platform',
                width: 210,
                fieldType: 'text',
                render: (v: string) => <WorkspaceEllipsisText value={v} maxWidth={190} />,
              },
              {
                title: '客户端',
                dataIndex: 'clientName',
                width: 170,
                fieldType: 'text',
                render: (v: string) => <WorkspaceEllipsisText value={v} maxWidth={150} />,
              },
              { title: '登录 IP', dataIndex: 'ipAddress', width: 145, fieldType: 'text', mono: true },
              {
                title: '所属租户',
                key: 'tenantCode',
                width: 115,
                fieldType: 'text',
                sortValue: (r) => r.tenantCode ?? r.tenantId,
                filterValue: (r) => String(r.tenantCode ?? r.tenantId),
                render: (_, r) => <WorkspaceEllipsisText value={r.tenantCode ?? r.tenantId} mono />,
              },
              {
                title: '说明',
                dataIndex: 'message',
                width: 210,
                fieldType: 'text',
                render: (v: string) => <WorkspaceEllipsisText value={v} maxWidth={190} />,
              },
            ]}
          />
        }
        pagination={buildTablePagination(logsQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(logsQ)}
      />
    </div>
  )
}
