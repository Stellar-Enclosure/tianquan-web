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
  Flex,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd'
import { WorkspaceList } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useFeatureApi } from '../../api/tianquanClient'
import { formatLocalDateTime, getBrowserTimeZone } from '../../utils/dateTime'
import { buildPageState, buildTablePagination, usePageState, type PageData } from './usePageQuery'
import type {
  DeviceSessionItem,
  OAuthClientItem,
  OperationLogItem,
  ResourceServerItem,
  SigningKeyItem,
} from './types'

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
        filters={
          <Flex justify="space-between" align="center" wrap gap={8}>
            <Space wrap>
              <Input
                placeholder="Client ID"
                style={{ width: 170 }}
                value={filters.clientId}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, clientId: e.target.value }))
                  resetPage()
                }}
                allowClear
              />
              <Input
                placeholder="客户端名称"
                style={{ width: 160 }}
                value={filters.name}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, name: e.target.value }))
                  resetPage()
                }}
                allowClear
              />
              <Select
                placeholder="全部类型"
                style={{ width: 165 }}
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
              />
              <Select
                placeholder="全部状态"
                style={{ width: 120 }}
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
              />
              <Button
                onClick={() => {
                  setFilters({ clientId: '', name: '', clientType: '', status: '' })
                  resetPage()
                }}
              >
                重置
              </Button>
            </Space>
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
          </Flex>
        }
        table={
          <Table<OAuthClientItem>
            rowKey="id"
            size="middle"
            pagination={false}
            loading={clientsQ.isPending}
            dataSource={clientsQ.data?.records ?? []}
            scroll={{ x: 1080 }}
            columns={[
              {
                title: 'Client ID',
                dataIndex: 'clientId',
                render: (v) => <Typography.Text code strong>{v}</Typography.Text>,
              },
              { title: '客户端名称', dataIndex: 'name' },
              {
                title: '类型',
                dataIndex: 'clientType',
                render: (v) => <Tag color={v === 'PUBLIC_PKCE' ? 'processing' : 'warning'}>{v}</Tag>,
              },
              {
                title: '授权模式',
                dataIndex: 'grantTypes',
                render: (g: string[]) => <span className="tq-mono">{(g ?? []).join(', ')}</span>,
              },
              { title: 'Token TTL', dataIndex: 'accessTokenTtl', render: (v) => <span className="tq-mono">{v}</span> },
              {
                title: '已授权资源服务器',
                dataIndex: 'resourceGrants',
                render: (gs: OAuthClientItem['resourceGrants']) =>
                  gs?.length ? (
                    <Space size={[4, 4]} wrap>
                      {gs.map((g) => (
                        <Tag color="success" key={g.serverCode}>
                          {g.serverCode} ({g.scopes.length})
                        </Tag>
                      ))}
                    </Space>
                  ) : (
                    '—'
                  ),
              },
              {
                title: '状态',
                dataIndex: 'status',
                render: (s) => (s === 'ACTIVE' ? <Tag color="success">已启用</Tag> : <Tag color="error">已停用</Tag>),
              },
              {
                title: '操作',
                key: 'actions',
                render: (_, r) => (
                  <Space>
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
                      onClick={() => statusMut.mutate({ id: r.id, status: r.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' })}
                    >
                      {r.status === 'ACTIVE' ? '停用' : '启用'}
                    </Button>
                  </Space>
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
        filters={
          <Flex justify="space-between" align="center" wrap gap={8}>
            <Space wrap>
              <Input
                placeholder="服务编码"
                style={{ width: 150 }}
                value={filters.code}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, code: e.target.value }))
                  resetPage()
                }}
                allowClear
              />
              <Input
                placeholder="名称"
                style={{ width: 160 }}
                value={filters.name}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, name: e.target.value }))
                  resetPage()
                }}
                allowClear
              />
              <Select
                placeholder="全部状态"
                style={{ width: 120 }}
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
              />
              <Button
                onClick={() => {
                  setFilters({ code: '', name: '', status: '' })
                  resetPage()
                }}
              >
                重置
              </Button>
            </Space>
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
          </Flex>
        }
        table={
          <Table<ResourceServerItem>
            rowKey="id"
            size="middle"
            pagination={false}
            loading={rsQ.isPending}
            dataSource={rsQ.data?.records ?? []}
            columns={[
              {
                title: '编码',
                dataIndex: 'code',
                render: (v) => <Typography.Text code strong>{v}</Typography.Text>,
              },
              { title: '名称', dataIndex: 'name' },
              { title: 'Audience (aud)', dataIndex: 'audience', render: (v) => <span className="tq-mono">{v}</span> },
              { title: '声明 Scopes', dataIndex: 'scopes', render: (v) => <span className="tq-mono">{v}</span> },
              {
                title: '状态',
                dataIndex: 'status',
                render: (s) => (s === 'ACTIVE' ? <Tag color="success">已启用</Tag> : <Tag color="error">已停用</Tag>),
              },
              {
                title: '操作',
                key: 'actions',
                render: (_, r) => (
                  <Space>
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
                  </Space>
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
        filters={
          <Space wrap>
            <Input
              placeholder="登录账号"
              style={{ width: 150 }}
              value={filters.username}
              onChange={(e) => {
                setFilters((f) => ({ ...f, username: e.target.value }))
                resetPage()
              }}
              allowClear
            />
            <Select
              placeholder="全部终端类型"
              style={{ width: 140 }}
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
            />
            <Input
              placeholder="来源 IP"
              style={{ width: 140 }}
              value={filters.ip}
              onChange={(e) => {
                setFilters((f) => ({ ...f, ip: e.target.value }))
                resetPage()
              }}
              allowClear
            />
            <Button
              onClick={() => {
                setFilters({ username: '', channel: '', ip: '' })
                resetPage()
              }}
            >
              重置
            </Button>
          </Space>
        }
        table={
          <Table<DeviceSessionItem>
            rowKey="id"
            size="middle"
            pagination={false}
            loading={sessQ.isPending}
            dataSource={sessQ.data?.records ?? []}
            scroll={{ x: 1060 }}
            columns={[
              { title: '会话标识', dataIndex: 'sessionKey', render: (v) => <Typography.Text code>{v}</Typography.Text> },
              {
                title: '账号（在线端数）',
                key: 'user',
                render: (_, r) => (
                  <Space>
                    <strong className="tq-mono">{r.username}</strong>
                    <Tag>
                      {r.activeDevicesForUser} / {r.maxDevicesPerUser} 端
                    </Tag>
                  </Space>
                ),
              },
              { title: '租户', dataIndex: 'tenantCode', render: (v) => <span className="tq-mono">{v}</span> },
              {
                title: '终端类型',
                dataIndex: 'channel',
                render: (c) => (
                  <Tag color={c === 'BROWSER' ? 'processing' : 'warning'}>{c === 'BROWSER' ? '浏览器' : 'App'}</Tag>
                ),
              },
              { title: '设备 / 平台', dataIndex: 'platform' },
              { title: '接入客户端', dataIndex: 'clientName' },
              { title: '来源 IP', dataIndex: 'ipAddress', render: (v) => <span className="tq-mono">{v}</span> },
              {
                title: '登录时间',
                dataIndex: 'loginAt',
                width: 175,
                render: (v) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '过期时间',
                dataIndex: 'expiresAt',
                width: 175,
                render: (v) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '操作',
                key: 'actions',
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
        toolbar={
          <Flex justify="flex-end" style={{ width: '100%' }}>
            <Space>
              <Button icon={<KeyOutlined />} onClick={() => setJwksOpen(true)}>
                预览 JWKS 公钥集
              </Button>
              <Popconfirm
                title="轮转生成新的 RS256 主签发密钥？"
                description="旧主密钥将自动降级为仅验签 (VERIFY_ONLY) 以保障在线 Token 平滑过渡。"
                onConfirm={() => rotateMut.mutate()}
              >
                <Button type="primary" icon={<ReloadOutlined />} loading={rotateMut.isPending}>
                  轮转生成新主密钥
                </Button>
              </Popconfirm>
            </Space>
          </Flex>
        }
        table={
          <Table<SigningKeyItem>
            rowKey="id"
            size="middle"
            pagination={false}
            loading={keysQ.isPending}
            dataSource={keysQ.data?.records ?? []}
            columns={[
              {
                title: 'Key ID (kid)',
                dataIndex: 'kid',
                render: (v) => <Typography.Text code strong>{v}</Typography.Text>,
              },
              { title: '算法', dataIndex: 'algorithm', render: (v) => <Tag>{v}</Tag> },
              { title: '用途', dataIndex: 'use', render: (v) => <span className="tq-mono">{v}</span> },
              {
                title: '密钥状态',
                dataIndex: 'keyStatus',
                render: (s) =>
                  s === 'ACTIVE' ? (
                    <Tag color="success">主签发 (ACTIVE)</Tag>
                  ) : (
                    <Tag color="warning">仅验签 (VERIFY_ONLY)</Tag>
                  ),
              },
              {
                title: '创建时间',
                dataIndex: 'createdAt',
                width: 175,
                render: (v) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '计划过期时间',
                dataIndex: 'expiresAt',
                width: 175,
                render: (v) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              {
                title: '操作',
                key: 'actions',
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
        filters={
          <Space wrap>
            <Select
              placeholder="全部业务"
              style={{ width: 150 }}
              value={filters.biz || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, biz: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={[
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
              ]}
            />
            <Input
              placeholder="动作编码 (action)"
              style={{ width: 160 }}
              value={filters.action}
              onChange={(e) => {
                setFilters((f) => ({ ...f, action: e.target.value }))
                resetPage()
              }}
              allowClear
            />
            <Select
              placeholder="全部结果"
              style={{ width: 120 }}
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
            />
            <Input
              placeholder="摘要关键字"
              style={{ width: 190 }}
              value={filters.summaryQuery}
              onChange={(e) => {
                setFilters((f) => ({ ...f, summaryQuery: e.target.value }))
                resetPage()
              }}
              allowClear
            />
            <Button
              onClick={() => {
                setFilters({ biz: '', appCode: '', action: '', result: '', summaryQuery: '' })
                resetPage()
              }}
            >
              重置
            </Button>
          </Space>
        }
        table={
          <Table<OperationLogItem>
            rowKey="id"
            size="middle"
            pagination={false}
            loading={logsQ.isPending}
            dataSource={logsQ.data?.records ?? []}
            scroll={{ x: 1120 }}
            columns={[
              { title: 'ID', dataIndex: 'id', width: 88, render: (v) => <span className="tq-mono">{v}</span> },
              {
                title: `时间 (${getBrowserTimeZone()})`,
                dataIndex: 'timestamp',
                width: 185,
                render: (v) => <span className="tq-mono">{formatLocalDateTime(v)}</span>,
              },
              { title: '业务 (biz)', dataIndex: 'biz', render: (v) => <Tag>{v}</Tag> },
              {
                title: '租户 / 应用',
                key: 'ta',
                render: (_, r) => (
                  <span className="tq-mono">
                    {r.tenantCode ?? r.tenantId} / {r.appCode}
                  </span>
                ),
              },
              {
                title: '操作职员 / 组织',
                key: 'so',
                render: (_, r) => `${r.staffName ?? r.staffId ?? '—'} (${r.orgName ?? r.orgId ?? '—'})`,
              },
              {
                title: '动作 (action)',
                dataIndex: 'action',
                render: (v) => <Typography.Text code strong>{v}</Typography.Text>,
              },
              {
                title: '结果',
                dataIndex: 'result',
                render: (v) => (v === 'SUCCESS' ? <Tag color="success">SUCCESS</Tag> : <Tag color="error">{v}</Tag>),
              },
              {
                title: '摘要',
                key: 'summary',
                render: (_, r) => (
                  <Button type="link" size="small" onClick={() => setDetailLog(r)}>
                    查看详情
                  </Button>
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
              <Descriptions.Item label="租户 / 应用">
                <span className="tq-mono">
                  {detailLog.tenantCode ?? detailLog.tenantId} / {detailLog.appCode}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="操作职员 / 组织">
                {detailLog.staffName ?? detailLog.staffId ?? '—'} ({detailLog.orgName ?? detailLog.orgId ?? '—'})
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
