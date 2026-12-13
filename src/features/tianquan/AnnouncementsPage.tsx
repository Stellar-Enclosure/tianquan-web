import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  PushpinFilled,
  SendOutlined,
  StopOutlined,
} from '@ant-design/icons'
import {
  Button,
  DatePicker,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  message,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import {
  WorkspaceEllipsisText,
  WorkspaceList,
  WorkspaceTable,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useFeatureApi } from '../../api/tianquanClient'
import { formatLocalDateTime, parseToDate } from '../../utils/dateTime'
import { buildPageState, buildTablePagination, usePageState, type PageData } from './usePageQuery'
import type { AnnouncementCategory, AnnouncementItem, AnnouncementPriority } from './types'

const CATEGORY_OPTIONS: readonly { value: AnnouncementCategory; label: string; color: string }[] = [
  { value: 'NOTICE', label: '通知公告', color: 'blue' },
  { value: 'SYSTEM', label: '系统升级', color: 'purple' },
  { value: 'POLICY', label: '制度规范', color: 'cyan' },
  { value: 'ACTIVITY', label: '企业活动', color: 'geekblue' },
]

const PRIORITY_OPTIONS: readonly { value: AnnouncementPriority; label: string; color: string }[] = [
  { value: 'NORMAL', label: '普通', color: 'default' },
  { value: 'IMPORTANT', label: '重要', color: 'warning' },
  { value: 'URGENT', label: '紧急', color: 'error' },
]

const STATUS_FILTER_OPTIONS = [
  { value: 'PUBLISHED', label: '已发布' },
  { value: 'DRAFT', label: '草稿' },
  { value: 'ARCHIVED', label: '已下线' },
] as const

function categoryTag(cat: string) {
  const found = CATEGORY_OPTIONS.find((x) => x.value === cat)
  return (
    <Tag color={found?.color ?? 'default'} style={{ margin: 0 }}>
      {found?.label ?? cat}
    </Tag>
  )
}

function priorityTag(p: string) {
  const found = PRIORITY_OPTIONS.find((x) => x.value === p)
  return (
    <Tag color={found?.color ?? 'default'} style={{ margin: 0 }}>
      {found?.label ?? p}
    </Tag>
  )
}

function announcementStatusTag(effStatus?: string, rawStatus?: string) {
  const st = effStatus || rawStatus || 'DRAFT'
  if (st === 'PUBLISHED') {
    return (
      <Tag color="success" style={{ margin: 0 }}>
        已发布
      </Tag>
    )
  }
  if (st === 'EXPIRED') {
    return (
      <Tag color="warning" style={{ margin: 0 }}>
        已过期
      </Tag>
    )
  }
  if (st === 'ARCHIVED') {
    return (
      <Tag color="default" style={{ margin: 0 }}>
        已下线
      </Tag>
    )
  }
  return (
    <Tag color="processing" style={{ margin: 0 }}>
      草稿
    </Tag>
  )
}

export function AnnouncementsPage() {
  const api = useFeatureApi()
  const qc = useQueryClient()
  const [msg, ctxHolder] = message.useMessage()
  const [filters, setFilters] = useState({ title: '', category: '', status: '' })
  const { pageNo, pageSize, onPageChange, resetPage } = usePageState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AnnouncementItem | null>(null)
  const [previewing, setPreviewing] = useState<AnnouncementItem | null>(null)
  const [publishOnSave, setPublishOnSave] = useState(false)
  const [form] = Form.useForm()

  const listQ = useQuery({
    queryKey: ['tq', 'announcements-page', filters, pageNo, pageSize],
    queryFn: () =>
      api.request<PageData<AnnouncementItem>>('/api/v1/tianquan/announcements/page', {
        query: { ...filters, pageNo, pageSize },
      }),
  })

  const saveMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      editing
        ? api.request<AnnouncementItem>(`/api/v1/tianquan/announcements/${editing.id}`, {
            method: 'PUT',
            body: payload,
          })
        : api.request<AnnouncementItem>('/api/v1/tianquan/announcements', {
            method: 'POST',
            body: payload,
          }),
    onSuccess: (res) => {
      msg.success(res?.status === 'PUBLISHED' ? '企业公告已保存并发布至本企业门户首页' : '企业公告草稿已保存')
      setModalOpen(false)
      setEditing(null)
      void qc.invalidateQueries({ queryKey: ['tq', 'announcements-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const publishMut = useMutation({
    mutationFn: (id: number) =>
      api.request<AnnouncementItem>(`/api/v1/tianquan/announcements/${id}/publish`, {
        method: 'POST',
      }),
    onSuccess: () => {
      msg.success('公告已发布，本企业门户首页即可查看')
      void qc.invalidateQueries({ queryKey: ['tq', 'announcements-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const archiveMut = useMutation({
    mutationFn: (id: number) =>
      api.request<AnnouncementItem>(`/api/v1/tianquan/announcements/${id}/archive`, {
        method: 'POST',
      }),
    onSuccess: () => {
      msg.success('公告已下线')
      void qc.invalidateQueries({ queryKey: ['tq', 'announcements-page'] })
    },
    onError: (e: Error) => msg.error(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      api.request(`/api/v1/tianquan/announcements/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      msg.success('公告已删除')
      void qc.invalidateQueries({ queryKey: ['tq', 'announcements-page'] })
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
          loading: listQ.isFetching,
          onSearch: () => {
            resetPage()
            void listQ.refetch()
          },
          onReset: () => {
            setFilters({ title: '', category: '', status: '' })
            resetPage()
          },
          items: [
            <Input
              key="title"
              placeholder="公告标题"
              style={{ width: '100%' }}
              value={filters.title}
              onChange={(e) => {
                setFilters((f) => ({ ...f, title: e.target.value }))
                resetPage()
              }}
              allowClear
            />,
            <Select
              key="category"
              placeholder="全部分类"
              style={{ width: '100%' }}
              value={filters.category || undefined}
              onChange={(v) => {
                setFilters((f) => ({ ...f, category: v ?? '' }))
                resetPage()
              }}
              allowClear
              options={CATEGORY_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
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
                setPublishOnSave(true)
                form.resetFields()
                form.setFieldsValue({
                  category: 'NOTICE',
                  priority: 'NORMAL',
                  pinned: false,
                  expireTime: null,
                })
                setModalOpen(true)
              }}
            >
              新增公告
            </Button>
          </Space>
        }
        table={
          <WorkspaceTable<AnnouncementItem>
            rowKey="id"
            loading={listQ.isPending}
            dataSource={listQ.data?.records ?? []}
            locale={{ emptyText: '暂无公告数据' }}
            columns={[
              {
                title: '公告标题',
                dataIndex: 'title',
                width: 240,
                fieldType: 'text',
                strong: true,
                render: (v: string, r: AnnouncementItem) => (
                  <a
                    onClick={() => setPreviewing(r)}
                    style={{ fontWeight: 600, cursor: 'pointer' }}
                  >
                    <WorkspaceEllipsisText value={v} />
                  </a>
                ),
              },
              {
                title: '分类',
                dataIndex: 'category',
                width: 115,
                fieldType: 'enum',
                filterOptions: CATEGORY_OPTIONS.map((c) => ({ label: c.label, value: c.value })),
                render: (v: string) => categoryTag(v),
              },
              {
                title: '重要级别',
                dataIndex: 'priority',
                width: 105,
                fieldType: 'enum',
                filterOptions: PRIORITY_OPTIONS.map((p) => ({ label: p.label, value: p.value })),
                render: (v: string) => priorityTag(v),
              },
              {
                title: '置顶',
                dataIndex: 'pinned',
                width: 85,
                fieldType: 'enum',
                filterOptions: [
                  { label: '置顶', value: true },
                  { label: '否', value: false },
                ],
                sortValue: (r) => (r.pinned ? 1 : 0),
                render: (v: boolean) =>
                  v ? (
                    <Tag color="gold" icon={<PushpinFilled />} style={{ margin: 0 }}>
                      置顶
                    </Tag>
                  ) : (
                    <Typography.Text type="secondary">否</Typography.Text>
                  ),
              },
              {
                title: '状态',
                dataIndex: 'status',
                width: 105,
                fieldType: 'enum',
                filterOptions: STATUS_FILTER_OPTIONS,
                render: (_: string, r: AnnouncementItem) => announcementStatusTag(r.effectiveStatus, r.status),
              },
              { title: '摘要', dataIndex: 'summary', width: 230, fieldType: 'text' },
              { title: '发布人', dataIndex: 'publisherName', width: 115, fieldType: 'text' },
              {
                title: '发布时间',
                dataIndex: 'publishTime',
                width: 175,
                fieldType: 'datetime',
                mono: true,
                sortValue: (r) => r.publishTime ?? '',
                render: (v?: string | null) => (v ? formatLocalDateTime(v) : '—'),
              },
              {
                title: '失效时间',
                dataIndex: 'expireTime',
                width: 175,
                fieldType: 'datetime',
                mono: true,
                sortValue: (r) => r.expireTime ?? '9999',
                render: (v?: string | null) => (v ? formatLocalDateTime(v) : '长期有效'),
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
                      icon={<EyeOutlined />}
                      onClick={() => setPreviewing(r)}
                    >
                      查看
                    </Button>
                    {r.status !== 'PUBLISHED' ? (
                      <Button
                        type="link"
                        size="small"
                        icon={<SendOutlined />}
                        loading={publishMut.isPending && publishMut.variables === r.id}
                        onClick={() => publishMut.mutate(r.id)}
                      >
                        发布
                      </Button>
                    ) : (
                      <Popconfirm
                        title={`确认下线公告「${r.title}」？下线后将不在门户首页展示。`}
                        onConfirm={() => archiveMut.mutate(r.id)}
                      >
                        <Button
                          type="link"
                          size="small"
                          icon={<StopOutlined />}
                          loading={archiveMut.isPending && archiveMut.variables === r.id}
                        >
                          下线
                        </Button>
                      </Popconfirm>
                    )}
                    <Button
                      type="link"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={() => {
                        setEditing(r)
                        setPublishOnSave(r.status === 'PUBLISHED')
                        const expDate = parseToDate(r.expireTime)
                        form.setFieldsValue({
                          title: r.title,
                          category: r.category,
                          priority: r.priority,
                          pinned: r.pinned,
                          summary: r.summary,
                          content: r.content,
                          expireTime: expDate ? dayjs(expDate) : null,
                        })
                        setModalOpen(true)
                      }}
                    >
                      编辑
                    </Button>
                    <Popconfirm
                      title={`确认删除公告「${r.title}」？`}
                      onConfirm={() => deleteMut.mutate(r.id)}
                    >
                      <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                        删除
                      </Button>
                    </Popconfirm>
                  </>
                ),
              },
            ]}
          />
        }
        pagination={buildTablePagination(listQ.data?.page, pageNo, pageSize, onPageChange)}
        pageState={buildPageState(listQ)}
      />

      <Modal
        title={editing ? `编辑企业公告 · ${editing.title}` : '新增企业公告'}
        open={modalOpen}
        width={680}
        onCancel={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        footer={
          <Space>
            <Button
              onClick={() => {
                setModalOpen(false)
                setEditing(null)
              }}
            >
              取消
            </Button>
            {(!editing || editing.status !== 'PUBLISHED') && (
              <Button
                loading={saveMut.isPending && !publishOnSave}
                onClick={() => {
                  setPublishOnSave(false)
                  void form.submit()
                }}
              >
                保存草稿
              </Button>
            )}
            <Button
              type="primary"
              icon={<SendOutlined />}
              loading={saveMut.isPending && publishOnSave}
              onClick={() => {
                setPublishOnSave(true)
                void form.submit()
              }}
            >
              {editing?.status === 'PUBLISHED' ? '保存修改' : '保存并发布'}
            </Button>
          </Space>
        }
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(v: {
            title: string
            category: AnnouncementCategory
            priority: AnnouncementPriority
            pinned?: boolean
            expireTime?: Dayjs | null
            summary?: string
            content: string
          }) => {
            saveMut.mutate({
              title: v.title,
              category: v.category,
              priority: v.priority,
              pinned: Boolean(v.pinned),
              summary: v.summary ?? '',
              content: v.content,
              expireTime: v.expireTime ? v.expireTime.toDate().toISOString() : null,
              publishNow: publishOnSave,
            })
          }}
        >
          <Form.Item name="title" label="公告标题" rules={[{ required: true, message: '请输入公告标题' }]}>
            <Input maxLength={180} placeholder="如：关于本季度系统维护升级与权限核查的通知" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 12px' }}>
            <Form.Item name="category" label="公告分类" rules={[{ required: true }]}>
              <Select options={CATEGORY_OPTIONS.map((c) => ({ value: c.value, label: c.label }))} />
            </Form.Item>
            <Form.Item name="priority" label="重要级别" rules={[{ required: true }]}>
              <Select options={PRIORITY_OPTIONS.map((p) => ({ value: p.value, label: p.label }))} />
            </Form.Item>
            <Form.Item name="pinned" label="首页置顶" valuePropName="checked">
              <Switch checkedChildren="置顶" unCheckedChildren="常规" />
            </Form.Item>
          </div>
          <Form.Item name="expireTime" label="失效时间（选填，留空则长期在门户首页有效）">
            <DatePicker
              showTime
              allowClear
              format="YYYY-MM-DD HH:mm:ss"
              style={{ width: '100%' }}
              placeholder="长期有效（留空永不过期）"
              presets={[
                { label: '7 天后失效', value: () => dayjs().startOf('second').add(7, 'day') },
                { label: '30 天后失效', value: () => dayjs().startOf('second').add(30, 'day') },
                { label: '90 天后失效', value: () => dayjs().startOf('second').add(90, 'day') },
              ]}
            />
          </Form.Item>
          <Form.Item name="summary" label="公告摘要（选填，留空将自动截取正文前 140 字）">
            <Input maxLength={240} placeholder="门户首页摘要说明" />
          </Form.Item>
          <Form.Item name="content" label="公告正文" rules={[{ required: true, message: '请输入公告正文' }]}>
            <Input.TextArea rows={6} placeholder="请输入完整公告内容..." />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={previewing?.title ?? '企业公告详情'}
        open={Boolean(previewing)}
        width={640}
        footer={
          <Button type="primary" onClick={() => setPreviewing(null)}>
            关闭
          </Button>
        }
        onCancel={() => setPreviewing(null)}
      >
        {previewing && (
          <div>
            <Space wrap size={8} style={{ marginBottom: 12 }}>
              {previewing.pinned && (
                <Tag color="gold" icon={<PushpinFilled />} style={{ margin: 0 }}>
                  置顶
                </Tag>
              )}
              {categoryTag(previewing.category)}
              {priorityTag(previewing.priority)}
              {announcementStatusTag(previewing.effectiveStatus, previewing.status)}
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {previewing.publisherName ? `发布人：${previewing.publisherName}` : ''}
                {previewing.publishTime ? ` · 发布于 ${formatLocalDateTime(previewing.publishTime)}` : ''}
              </Typography.Text>
            </Space>
            <div
              style={{
                padding: '14px 16px',
                background: '#F8FAFC',
                borderRadius: 8,
                border: '1px solid #E2E8F0',
                whiteSpace: 'pre-wrap',
                lineHeight: 1.75,
                color: '#1E293B',
                maxHeight: 420,
                overflowY: 'auto',
              }}
            >
              {previewing.content}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
