import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ApartmentOutlined,
  BankOutlined,
  ClusterOutlined,
  DeleteOutlined,
  PlusOutlined,
  SafetyOutlined,
  SettingOutlined,
  UserOutlined,
} from '@ant-design/icons'
import {
  Avatar,
  Button,
  Card,
  Checkbox,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Splitter,
  Tag,
  Tree,
  Typography,
  message,
  type TreeDataNode,
} from 'antd'
import {
  WorkspaceList,
  WorkspaceOverflowTags,
  WorkspaceTable,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useFeatureApi } from '../../api/tianquanClient'
import { AttachmentListUploader, AvatarUploader } from './AttachmentUploader'
import { buildPageState, buildTablePagination, usePageState, type PageData } from './usePageQuery'
import {
  IDENTITY_DOC_TYPE_OPTIONS,
  identityDocTypeLabel,
  type BankCardItem,
  type DeptItem,
  type EmpNoRule,
  type IdentityDocItem,
  type OrgItem,
  type PositionItem,
  type RoleItem,
  type StaffItem,
  type UserItem,
} from './types'

const USER_STATUS_OPTIONS = [
  { label: '已启用', value: 'ACTIVE' },
  { label: '已停用', value: 'DISABLED' },
] as const

const STAFF_STATUS_OPTIONS = [
  { label: '在职', value: 'ACTIVE' },
  { label: '已离职归档', value: 'ARCHIVED' },
] as const

const GENDER_OPTIONS = [
  { label: '男', value: 'MALE' },
  { label: '女', value: 'FEMALE' },
  { label: '保密', value: 'UNDISCLOSED' },
] as const

const genderLabel = (gender?: string) =>
  gender === 'MALE' ? '男' : gender === 'FEMALE' ? '女' : '保密'

function maskCardNo(cardNo?: string): string {
  if (!cardNo) return '—'
  if (cardNo.length <= 8) return cardNo
  return `${cardNo.slice(0, 4)} **** **** ${cardNo.slice(-4)}`
}

// ============================================================================
// 6. 用户管理 (/iam/users)
// ============================================================================
export function UsersPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState({ username: '', realName: '', mobile: '', email: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<UserItem | null>(null)
  const [form] = Form.useForm()

  const usersQ = useQuery({
    queryKey: ['tq', 'users-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<UserItem>>('/api/v1/tianquan/users/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })

  const saveMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editing
        ? api.request(`/api/v1/tianquan/users/${editing.id}`, { method: 'PUT', body: v })
        : api.request('/api/v1/tianquan/users', { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success(editing ? '用户信息已更新' : '用户已创建')
      setModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'users-page'] })
      void qc.invalidateQueries({ queryKey: ['tq', 'users-all'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      api.request(`/api/v1/tianquan/users/${id}/status`, {
        method: 'PATCH',
        body: { status, reason: '管理员变更账号状态' },
      }),
    onSuccess: () => {
      msg.success('用户状态已更新')
      void qc.invalidateQueries({ queryKey: ['tq', 'users-page'] })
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
          hiddenActiveCount: filters.status ? 1 : 0,
          loading: usersQ.isFetching,
          onSearch: () => {
            resetPage()
            void usersQ.refetch()
          },
          onReset: () => {
            setFilters({ username: '', realName: '', mobile: '', email: '', status: '' })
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
            <Input
              key="realName"
              placeholder="真实姓名"
              style={{ width: '100%' }}
              value={filters.realName}
              onChange={(e) => {
                setFilters((f) => ({ ...f, realName: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="mobile"
              placeholder="手机号"
              style={{ width: '100%' }}
              value={filters.mobile}
              onChange={(e) => {
                setFilters((f) => ({ ...f, mobile: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Input
              key="email"
              placeholder="邮箱"
              style={{ width: '100%' }}
              value={filters.email}
              onChange={(e) => {
                setFilters((f) => ({ ...f, email: e.target.value }))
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
              options={[...USER_STATUS_OPTIONS]}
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
                form.setFieldsValue({ gender: 'UNDISCLOSED', status: 'ACTIVE', identityDocs: [], bankCards: [] })
                setModalOpen(true)
              }}
            >
              新增用户
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<UserItem>
            rowKey="id"
            loading={usersQ.isPending}
            dataSource={usersQ.data?.records ?? []}
            locale={{ emptyText: '暂无用户数据' }}
            columns={[
              {
                title: '头像',
                dataIndex: 'avatarUrl',
                width: 68,
                sortable: false,
                columnFilter: 'none',
                render: (v: string) => <Avatar src={v || undefined} icon={<UserOutlined />} size="small" />,
              },
              { title: '登录账号', dataIndex: 'username', width: 140, fieldType: 'text', code: true },
              { title: '真实姓名', dataIndex: 'realName', width: 120, fieldType: 'text', strong: true },
              {
                title: '性别',
                dataIndex: 'gender',
                width: 86,
                fieldType: 'enum',
                filterOptions: GENDER_OPTIONS,
                render: (g: string) => genderLabel(g),
              },
              { title: '民族 / 种族', dataIndex: 'ethnicity', width: 115, fieldType: 'text' },
              { title: '手机号', dataIndex: 'mobile', width: 145, fieldType: 'text', mono: true },
              { title: '邮箱', dataIndex: 'email', width: 200, fieldType: 'text' },
              {
                title: '国籍与法定证件',
                dataIndex: 'identityDocs',
                width: 190,
                fieldType: 'text',
                sortValue: (r) => r.identityDocs?.length ?? 0,
                filterValue: (r) => (r.identityDocs ?? []).map((d) => d.country),
                render: (docs: IdentityDocItem[]) => {
                  const list = docs ?? []
                  return (
                    <WorkspaceOverflowTags
                      maxVisible={2}
                      alwaysShowPopover={list.length > 0}
                      popoverTitle={`国籍与法定证件 (${list.length})`}
                      items={list.map((d, idx) => ({
                        key: `${d.country}-${idx}`,
                        label: d.country,
                        color: 'blue',
                      }))}
                      renderPopoverContent={() => (
                        <div className="tq-popover-list">
                          {list.map((d, idx) => (
                            <div key={idx} className="tq-popover-row">
                              <Space size={6}>
                                <Tag color="blue" style={{ margin: 0 }}>
                                  {d.country}
                                </Tag>
                                <span>{identityDocTypeLabel(d.docType, d.nationalityType)}</span>
                              </Space>
                              <span className="tq-mono" style={{ color: '#64748B' }}>
                                {[
                                  d.idCardNo ? `证件:${d.idCardNo}` : '',
                                  d.passportNo ? `护照:${d.passportNo}` : '',
                                  d.validFrom && d.validUntil
                                    ? `${d.validFrom} 至 ${d.validUntil}`
                                    : d.validUntil
                                      ? `至 ${d.validUntil}`
                                      : d.validFrom
                                        ? `${d.validFrom} 起`
                                        : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || '已登记'}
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
                title: '银行卡',
                dataIndex: 'bankCards',
                width: 170,
                fieldType: 'text',
                sortValue: (r) => r.bankCards?.length ?? 0,
                filterValue: (r) => (r.bankCards ?? []).map((c) => c.bankName),
                render: (cards: BankCardItem[]) => {
                  const list = cards ?? []
                  return (
                    <WorkspaceOverflowTags
                      maxVisible={1}
                      alwaysShowPopover={list.length > 0}
                      popoverTitle={`银行卡 (${list.length})`}
                      items={list.map((c, idx) => ({
                        key: `${c.bankName}-${idx}`,
                        label: c.bankName,
                      }))}
                      renderPopoverContent={() => (
                        <div className="tq-popover-list">
                          {list.map((c, idx) => (
                            <div key={idx} className="tq-popover-row">
                              <strong>{c.bankName}</strong>
                              <span className="tq-mono">{maskCardNo(c.cardNo)}</span>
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
                filterOptions: USER_STATUS_OPTIONS,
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
        pagination={buildTablePagination(usersQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(usersQ)}
      />

      <Modal
        title={editing ? `编辑用户 · ${editing.realName}` : '新增全局用户'}
        open={modalOpen}
        width={820}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 12px' }}>
            <Form.Item name="username" label="登录账号" rules={[{ required: true }]}>
              <Input disabled={Boolean(editing)} />
            </Form.Item>
            <Form.Item name="realName" label="真实姓名" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="gender" label="性别">
              <Select options={[...GENDER_OPTIONS]} />
            </Form.Item>
            <Form.Item name="ethnicity" label="民族 / 种族">
              <Input placeholder="如：汉族" />
            </Form.Item>
            <Form.Item name="mobile" label="手机号">
              <Input />
            </Form.Item>
            <Form.Item name="email" label="邮箱">
              <Input />
            </Form.Item>
            <Form.Item name="avatarUrl" label="用户头像">
              <AvatarUploader />
            </Form.Item>
          </div>

          <Divider plain>国籍与法定证件列表（按国家聚合）</Divider>
          <Form.List name="identityDocs">
            {(fields, { add, remove }) => (
              <>
                {fields.map((f) => (
                  <div key={f.key} className="tq-subcard">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 10px' }}>
                      <Form.Item {...f} name={[f.name, 'country']} label="国家 / 签发地" rules={[{ required: true }]}>
                        <Input placeholder="中国 (CN)" />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'docType']} label="证件类型" initialValue="CITIZENSHIP">
                        <Select options={[...IDENTITY_DOC_TYPE_OPTIONS]} />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'idCardNo']} label="身份证 / 国民号">
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'passportNo']} label="护照号">
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'driverLicenseNo']} label="驾照号及车型">
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'validFrom']} label="有效期开始">
                        <Input type="date" />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'validUntil']} label="有效期截止">
                        <Input type="date" />
                      </Form.Item>
                    </div>
                    <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                      <Form.Item
                        {...f}
                        name={[f.name, 'note']}
                        label="备注"
                        style={{ flex: 1, marginBottom: 0, width: 520 }}
                      >
                        <Input placeholder="填写签发机关或说明" />
                      </Form.Item>
                      <Button danger type="text" icon={<DeleteOutlined />} onClick={() => remove(f.name)}>
                        移除该国证件
                      </Button>
                    </Space>
                    <Form.Item
                      {...f}
                      name={[f.name, 'attachments']}
                      label="证件照片 / 扫描件附件"
                      style={{ marginTop: 8, marginBottom: 0 }}
                    >
                      <AttachmentListUploader category="identity-docs" buttonText="上传证件照片" />
                    </Form.Item>
                  </div>
                ))}
                <Button
                  type="dashed"
                  block
                  icon={<PlusOutlined />}
                  onClick={() => add({ country: '中国 (CN)', docType: 'CITIZENSHIP', validFrom: '', validUntil: '', attachments: [] })}
                >
                  添加国家证件组
                </Button>
              </>
            )}
          </Form.List>

          <Divider plain>银行卡列表</Divider>
          <Form.List name="bankCards">
            {(fields, { add, remove }) => (
              <>
                {fields.map((f) => (
                  <div key={f.key} className="tq-subcard">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 10px' }}>
                      <Form.Item {...f} name={[f.name, 'bankName']} label="开户行" rules={[{ required: true }]}>
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'cardNo']} label="银行卡号" rules={[{ required: true }]}>
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'accountHolder']} label="持卡人">
                        <Input />
                      </Form.Item>
                    </div>
                    <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                      <Form.Item
                        {...f}
                        name={[f.name, 'note']}
                        label="备注"
                        style={{ flex: 1, marginBottom: 0, width: 520 }}
                      >
                        <Input placeholder="如：工资卡 / 报销卡" />
                      </Form.Item>
                      <Button danger type="text" icon={<DeleteOutlined />} onClick={() => remove(f.name)}>
                        移除
                      </Button>
                    </Space>
                    <Form.Item
                      {...f}
                      name={[f.name, 'attachments']}
                      label="银行卡照片 / 凭证附件"
                      style={{ marginTop: 8, marginBottom: 0 }}
                    >
                      <AttachmentListUploader category="bank-cards" buttonText="上传银行卡附件" />
                    </Form.Item>
                  </div>
                ))}
                <Button
                  type="dashed"
                  block
                  icon={<PlusOutlined />}
                  onClick={() => add({ bankName: '', cardNo: '', attachments: [] })}
                >
                  添加银行卡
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
// 7. 职员管理 (/iam/staffs) — Ant Design Splitter + Tree + WorkspaceList
// ============================================================================
export function StaffsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [selectedOrgId, setSelectedOrgId] = useState<number | undefined>()
  const [selectedDeptId, setSelectedDeptId] = useState<number | undefined>()
  const [filters, setFilters] = useState({ empNo: '', name: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<StaffItem | null>(null)
  const [roleModalStaff, setRoleModalStaff] = useState<StaffItem | null>(null)
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([])
  const [ruleOpen, setRuleOpen] = useState(false)
  const [form] = Form.useForm()
  const [ruleForm] = Form.useForm()

  const orgsQ = useQuery({
    queryKey: ['tq', 'orgs-all'],
    queryFn: () => api.request<OrgItem[]>('/api/v1/tianquan/organizations'),
  })
  const deptsQ = useQuery({
    queryKey: ['tq', 'depts-all'],
    queryFn: () => api.request<DeptItem[]>('/api/v1/tianquan/departments'),
  })
  const posQ = useQuery({
    queryKey: ['tq', 'pos-all'],
    enabled: modalOpen,
    queryFn: () => api.request<PositionItem[]>('/api/v1/tianquan/positions'),
  })
  const usersQ = useQuery({
    queryKey: ['tq', 'users-all'],
    enabled: modalOpen,
    queryFn: () => api.request<UserItem[]>('/api/v1/tianquan/users'),
  })
  const rolesQ = useQuery({
    queryKey: ['tq', 'roles-all'],
    enabled: Boolean(roleModalStaff),
    queryFn: () => api.request<RoleItem[]>('/api/v1/tianquan/roles'),
  })
  const ruleQ = useQuery({
    queryKey: ['tq', 'empno-rule'],
    queryFn: () => api.request<EmpNoRule>('/api/v1/tianquan/staffs/emp-no-rule'),
  })
  const staffsQ = useQuery({
    queryKey: ['tq', 'staffs-page', selectedOrgId, selectedDeptId, filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<StaffItem>>('/api/v1/tianquan/staffs/page', {
        query: { ...filters, orgId: selectedOrgId, deptId: selectedDeptId, pageNo, pageSize },
      }),
  })

  const saveMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      editing
        ? api.request(`/api/v1/tianquan/staffs/${editing.id}`, { method: 'PUT', body: v })
        : api.request('/api/v1/tianquan/staffs', { method: 'POST', body: v }),
    onSuccess: () => {
      msg.success(editing ? '职员档案已更新' : '职员已新增')
      setModalOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'staffs-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const bindRolesMut = useMutation({
    mutationFn: ({ id, roleIds }: { id: number; roleIds: number[] }) =>
      api.request(`/api/v1/tianquan/staffs/${id}/roles`, {
        method: 'PUT',
        body: { roleIds, reason: '职员角色绑定调整' },
      }),
    onSuccess: () => {
      msg.success('职员角色已保存')
      setRoleModalStaff(null)
      void qc.invalidateQueries({ queryKey: ['tq', 'staffs-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const archiveMut = useMutation({
    mutationFn: (id: number) =>
      api.request(`/api/v1/tianquan/staffs/${id}/archive`, {
        method: 'POST',
        body: { reason: '办理离职归档' },
      }),
    onSuccess: () => {
      msg.success('职员已离职归档')
      void qc.invalidateQueries({ queryKey: ['tq', 'staffs-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const saveRuleMut = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      api.request('/api/v1/tianquan/staffs/emp-no-rule', { method: 'PUT', body: v }),
    onSuccess: () => {
      msg.success('工号规则已保存')
      setRuleOpen(false)
      void qc.invalidateQueries({ queryKey: ['tq', 'empno-rule'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const orgs = useMemo(() => orgsQ.data ?? [], [orgsQ.data])
  const depts = useMemo(() => deptsQ.data ?? [], [deptsQ.data])

  const treeData = useMemo<TreeDataNode[]>(() => {
    return [
      {
        key: 'all',
        title: '全部职员',
        icon: <ApartmentOutlined />,
        children: orgs.map((o) => ({
          key: `org:${o.id}`,
          title: o.name,
          icon: <BankOutlined />,
          children: depts
            .filter((d) => d.orgId === o.id)
            .map((d) => ({
              key: `dept:${o.id}:${d.id}`,
              title: d.name,
              icon: <ClusterOutlined />,
            })),
        })),
      },
    ]
  }, [orgs, depts])

  const selectedTreeKey = selectedDeptId
    ? `dept:${selectedOrgId}:${selectedDeptId}`
    : selectedOrgId
      ? `org:${selectedOrgId}`
      : 'all'

  return (
    <div className="tq-page">
      {ctxHolder}
      <Splitter className="tq-splitter">
        <Splitter.Panel defaultSize={256} min={200} max={360} className="tq-splitter-left">
          <Card size="small" title="组织 / 部门架构" className="tq-side-card" styles={{ body: { padding: 8 } }}>
            <Tree
              showIcon
              blockNode
              defaultExpandAll
              selectedKeys={[selectedTreeKey]}
              treeData={treeData}
              onSelect={(keys) => {
                const k = String(keys[0] ?? 'all')
                if (k.startsWith('dept:')) {
                  const [, oid, did] = k.split(':')
                  setSelectedOrgId(Number(oid))
                  setSelectedDeptId(Number(did))
                } else if (k.startsWith('org:')) {
                  setSelectedOrgId(Number(k.slice(4)))
                  setSelectedDeptId(undefined)
                } else {
                  setSelectedOrgId(undefined)
                  setSelectedDeptId(undefined)
                }
                resetPage()
              }}
            />
          </Card>
        </Splitter.Panel>

        <Splitter.Panel className="tq-splitter-right">
          <WorkspaceList
            preserveTableOnEmpty
            search={{
              defaultVisibleCount: 4,
              loading: staffsQ.isFetching,
              onSearch: () => {
                resetPage()
                void staffsQ.refetch()
              },
              onReset: () => {
                setFilters({ empNo: '', name: '', status: '' })
                resetPage()
              },
              items: [
                <Input
                  key="empNo"
                  placeholder="工号"
                  style={{ width: '100%' }}
                  value={filters.empNo}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, empNo: e.target.value }))
                    resetPage()
                  }}
                  allowClear
                />,
                <Input
                  key="name"
                  placeholder="职员姓名"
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
                  options={[...STAFF_STATUS_OPTIONS]}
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
                      orgId: selectedOrgId,
                      deptId: selectedDeptId,
                      extraDeptIds: [],
                      extraPositionIds: [],
                      workExperiences: [],
                      educationExperiences: [],
                      resumes: [],
                    })
                    setModalOpen(true)
                  }}
                >
                  新增职员
                </Button>
                <Button
                  icon={<SettingOutlined />}
                  onClick={() => {
                    ruleForm.setFieldsValue(
                      ruleQ.data ?? { prefix: 'EMP', dateFormat: 'YYYY', seqLength: 4, nextSeq: 1 },
                    )
                    setRuleOpen(true)
                  }}
                >
                  工号规则设置
                </Button>
              </Space>
            }
            table={
              <WorkspaceTable<StaffItem>
                rowKey="id"
                loading={staffsQ.isPending}
                dataSource={staffsQ.data?.records ?? []}
                locale={{ emptyText: '暂无职员数据' }}
                columns={[
                  { title: '工号', dataIndex: 'empNo', width: 130, fieldType: 'text', code: true, strong: true },
                  { title: '职员姓名', dataIndex: 'name', width: 120, fieldType: 'text', strong: true },
                  { title: '关联账号', dataIndex: 'username', width: 140, fieldType: 'text', mono: true },
                  {
                    title: '主组织',
                    dataIndex: 'orgName',
                    width: 160,
                    fieldType: 'enum',
                    filterOptions: orgs.map((o) => ({ label: o.name, value: o.name })),
                  },
                  {
                    title: '主部门',
                    dataIndex: 'deptName',
                    width: 150,
                    fieldType: 'enum',
                    filterOptions: depts.map((d) => ({ label: d.name, value: d.name })),
                  },
                  { title: '主岗位', dataIndex: 'positionName', width: 150, fieldType: 'text' },
                  {
                    title: '已绑定角色',
                    dataIndex: 'roles',
                    width: 210,
                    fieldType: 'text',
                    sortValue: (r) => r.roles?.length ?? 0,
                    filterValue: (r) => (r.roles ?? []).map((x) => x.name),
                    render: (roles: StaffItem['roles']) => {
                      const list = roles ?? []
                      return list.length ? (
                        <WorkspaceOverflowTags
                          maxVisible={2}
                          alwaysShowPopover
                          popoverTitle={`已绑定角色 (${list.length})`}
                          items={list.map((rl) => ({
                            key: rl.id,
                            label: rl.name,
                            detail: `(${rl.code})`,
                            color: 'processing',
                          }))}
                        />
                      ) : (
                        <Typography.Text type="secondary">未绑定</Typography.Text>
                      )
                    },
                  },
                  { title: '入职日期', dataIndex: 'hireDate', width: 120, fieldType: 'datetime', mono: true },
                  {
                    title: '离职日期',
                    dataIndex: 'leaveDate',
                    width: 120,
                    fieldType: 'datetime',
                    mono: true,
                    render: (v: string) =>
                      v ? (
                        <span className="tq-mono" style={{ color: '#CF1322' }}>
                          {v}
                        </span>
                      ) : (
                        <Typography.Text type="secondary">—</Typography.Text>
                      ),
                  },
                  {
                    title: '状态',
                    dataIndex: 'status',
                    width: 110,
                    fieldType: 'enum',
                    filterOptions: STAFF_STATUS_OPTIONS,
                    render: (s: string) =>
                      s === 'ACTIVE' ? (
                        <Tag color="success" style={{ margin: 0 }}>
                          在职
                        </Tag>
                      ) : (
                        <Tag color="warning" style={{ margin: 0 }}>
                          已离职归档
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
                            setRoleModalStaff(r)
                            setSelectedRoleIds((r.roles ?? []).map((x) => x.id))
                          }}
                        >
                          角色绑定
                        </Button>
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
                        {r.status === 'ACTIVE' && (
                          <Button type="link" danger size="small" onClick={() => archiveMut.mutate(r.id)}>
                            离职归档
                          </Button>
                        )}
                      </>
                    ),
                  },
                ]}
              />
            }
            pagination={buildTablePagination(staffsQ.data?.page, pageNo, pageSize, onPageChange)}
            pageState={buildPageState(staffsQ)}
          />
        </Splitter.Panel>
      </Splitter>

      <Modal
        title={editing ? `编辑职员档案 · ${editing.name}` : '新增职员'}
        open={modalOpen}
        width={840}
        onCancel={() => setModalOpen(false)}
        onOk={() => void form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMut.mutate(v)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 12px' }}>
            <Form.Item name="userId" label="关联全局用户" rules={[{ required: true }]}>
              <Select
                disabled={Boolean(editing)}
                options={(usersQ.data ?? []).map((u) => ({ value: u.id, label: `${u.realName} (${u.username})` }))}
              />
            </Form.Item>
            <Form.Item name="name" label="职员姓名" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="empNo" label="工号（留空按规则自动生成）">
              <Input placeholder={ruleQ.data?.preview ?? '自动生成'} />
            </Form.Item>
            <Form.Item name="orgId" label="主组织">
              <Select allowClear options={orgs.map((o) => ({ value: o.id, label: o.name }))} />
            </Form.Item>
            <Form.Item name="deptId" label="主部门">
              <Select allowClear options={depts.map((d) => ({ value: d.id, label: d.name }))} />
            </Form.Item>
            <Form.Item name="positionId" label="主岗位">
              <Select
                allowClear
                options={(posQ.data ?? []).map((p) => ({ value: p.id, label: `${p.name} (${p.grade})` }))}
              />
            </Form.Item>
            <Form.Item name="extraDeptIds" label="兼职部门">
              <Select mode="multiple" options={depts.map((d) => ({ value: d.id, label: d.name }))} />
            </Form.Item>
            <Form.Item name="hireDate" label="入职日期">
              <Input placeholder="2026-01-01" />
            </Form.Item>
            <Form.Item name="leaveDate" label="离职日期">
              <Input placeholder="在职留空" />
            </Form.Item>
          </div>
          <Form.Item name="bio" label="个人介绍">
            <Input.TextArea rows={2} />
          </Form.Item>

          <Divider plain>就业经历列表</Divider>
          <Form.List name="workExperiences">
            {(fields, { add, remove }) => (
              <>
                {fields.map((f) => (
                  <div key={f.key} className="tq-subcard">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0 8px' }}>
                      <Form.Item {...f} name={[f.name, 'company']} label="公司名称">
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'title']} label="职位">
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'startDate']} label="开始时间">
                        <Input placeholder="2022-01" />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'endDate']} label="结束时间">
                        <Input placeholder="至今" />
                      </Form.Item>
                    </div>
                    <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                      <Form.Item {...f} name={[f.name, 'note']} label="备注" style={{ marginBottom: 0, width: 560 }}>
                        <Input />
                      </Form.Item>
                      <Button danger type="text" icon={<DeleteOutlined />} onClick={() => remove(f.name)}>
                        移除
                      </Button>
                    </Space>
                    <Form.Item
                      {...f}
                      name={[f.name, 'attachments']}
                      label="证明材料附件"
                      style={{ marginTop: 8, marginBottom: 0 }}
                    >
                      <AttachmentListUploader category="staff-work" buttonText="上传就业证明" />
                    </Form.Item>
                  </div>
                ))}
                <Button
                  type="dashed"
                  block
                  icon={<PlusOutlined />}
                  onClick={() => add({ company: '', title: '', attachments: [] })}
                >
                  添加就业经历
                </Button>
              </>
            )}
          </Form.List>

          <Divider plain>学习经历列表</Divider>
          <Form.List name="educationExperiences">
            {(fields, { add, remove }) => (
              <>
                {fields.map((f) => (
                  <div key={f.key} className="tq-subcard">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0 8px' }}>
                      <Form.Item {...f} name={[f.name, 'school']} label="毕业院校">
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'major']} label="专业">
                        <Input />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'degree']} label="学历">
                        <Input placeholder="本科 / 硕士" />
                      </Form.Item>
                      <Form.Item {...f} name={[f.name, 'endDate']} label="毕业时间">
                        <Input placeholder="2020-06" />
                      </Form.Item>
                    </div>
                    <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                      <Form.Item {...f} name={[f.name, 'note']} label="备注" style={{ marginBottom: 0, width: 560 }}>
                        <Input />
                      </Form.Item>
                      <Button danger type="text" icon={<DeleteOutlined />} onClick={() => remove(f.name)}>
                        移除
                      </Button>
                    </Space>
                    <Form.Item
                      {...f}
                      name={[f.name, 'attachments']}
                      label="学历 / 学位证明附件"
                      style={{ marginTop: 8, marginBottom: 0 }}
                    >
                      <AttachmentListUploader category="staff-education" buttonText="上传学历证明" />
                    </Form.Item>
                  </div>
                ))}
                <Button
                  type="dashed"
                  block
                  icon={<PlusOutlined />}
                  onClick={() => add({ school: '', major: '', attachments: [] })}
                >
                  添加学习经历
                </Button>
              </>
            )}
          </Form.List>

          <Divider plain>个人简历附件</Divider>
          <Form.Item name="resumes" style={{ marginBottom: 0 }}>
            <AttachmentListUploader category="staff-resumes" buttonText="上传个人简历" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`角色绑定 · ${roleModalStaff?.name ?? ''}`}
        open={Boolean(roleModalStaff)}
        onCancel={() => setRoleModalStaff(null)}
        onOk={() => roleModalStaff && bindRolesMut.mutate({ id: roleModalStaff.id, roleIds: selectedRoleIds })}
        confirmLoading={bindRolesMut.isPending}
      >
        <Checkbox.Group
          value={selectedRoleIds}
          onChange={(vals) => setSelectedRoleIds(vals as number[])}
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          {(rolesQ.data ?? []).map((r) => (
            <Checkbox key={r.id} value={r.id}>
              <strong>{r.name}</strong> <span className="tq-mono" style={{ color: '#64748B' }}>({r.code})</span>
            </Checkbox>
          ))}
        </Checkbox.Group>
      </Modal>

      <Modal
        title="工号生成规则设置"
        open={ruleOpen}
        onCancel={() => setRuleOpen(false)}
        onOk={() => void ruleForm.submit()}
        confirmLoading={saveRuleMut.isPending}
      >
        <Form form={ruleForm} layout="vertical" onFinish={(v) => saveRuleMut.mutate(v)}>
          <Form.Item name="prefix" label="前缀" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="dateFormat" label="日期段">
            <Select
              options={[
                { value: 'NONE', label: '无日期' },
                { value: 'YYYY', label: '年份 (YYYY)' },
                { value: 'YYYYMM', label: '年月 (YYYYMM)' },
                { value: 'YYYYMMDD', label: '年月日 (YYYYMMDD)' },
              ]}
            />
          </Form.Item>
          <Space style={{ width: '100%' }}>
            <Form.Item name="seqLength" label="流水号位数">
              <InputNumber min={2} max={8} />
            </Form.Item>
            <Form.Item name="nextSeq" label="下一个序号">
              <InputNumber min={1} />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </div>
  )
}
