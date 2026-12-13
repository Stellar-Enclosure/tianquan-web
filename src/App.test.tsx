import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { TianquanAuthProvider } from './api/tianquanClient'
import { TenantsPage } from './features/tianquan/DirectoryPages'
import { AnnouncementsPage } from './features/tianquan/AnnouncementsPage'
import { LoginLogsPage, OperationLogsPage } from './features/tianquan/OAuthAndLogPages'
import { UnifiedResourceCatalogPage } from './features/tianquan/RbacPages'
import { accessLevelLabel, isScopeWithin } from './features/tianquan/types'
import { formatLocalDateTime } from './utils/dateTime'

describe('Tianquan unified DataScope policy helpers', () => {
  it('enforces ButtonScope <= PageQueryScope containment', () => {
    expect(isScopeWithin('FOLLOW_PAGE', 'DEPT')).toBe(true)
    expect(isScopeWithin('SELF', 'DEPT')).toBe(true)
    expect(isScopeWithin('DEPT', 'DEPT')).toBe(true)
    expect(isScopeWithin('ALL', 'DEPT')).toBe(false)
    expect(isScopeWithin('ORG', 'DEPT')).toBe(false)
    expect(isScopeWithin('DEPT_AND_SUB', 'ORG')).toBe(true)
    expect(accessLevelLabel('MASKED')).toBe('脱敏可见')
    expect(accessLevelLabel('WRITABLE')).toBe('明文可写')
  })

  it('formats UTC timestamps in the browser local timezone', () => {
    const formatted = formatLocalDateTime('2026-12-12T00:00:00Z')
    expect(formatted).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    expect(formatLocalDateTime('2026-12-12 00:00:00')).toBe(formatted)
  })
})

describe('Tianquan unified App entry', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  })

  it('renders unified Dark Aurora login page when unauthenticated', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: /星垣|Stellar Enclosure/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /登\s*录|Sign In/ })).toBeInTheDocument()
    expect(screen.queryByText('所属租户')).not.toBeInTheDocument()
  })

  it('renders OperationLogsPage with unified top pagination bar, separated query row, and no empty toolbar', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('/operation-logs/page')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: {
              records: [
                {
                  id: 100001,
                  timestamp: '2026-12-12T01:13:47Z',
                  biz: 'AUTH_LOGIN',
                  tenantId: 1,
                  tenantCode: 'control',
                  appCode: 'tianquan',
                  staffId: 1001,
                  staffName: '星垣超管',
                  orgId: 101,
                  orgName: '星垣平台总部',
                  action: 'USER_LOGIN',
                  result: 'SUCCESS',
                  summary: { channel: 'BROWSER' },
                },
              ],
              page: {
                total: 25,
                pageNo: 1,
                pageSize: 10,
                pages: 3,
                hasNext: true,
                hasPrevious: false,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ success: true, code: 200, data: null }), { status: 200 })
    })

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={qc}>
        <TianquanAuthProvider>
          <OperationLogsPage />
        </TianquanAuthProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('USER_LOGIN')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '操作日志' })).not.toBeInTheDocument()
    expect(screen.queryByText(/PostgreSQL JSON/)).not.toBeInTheDocument()
    const queryRegion = container.querySelector('[data-region="query"]')
    const toolbarRegion = container.querySelector('[data-region="toolbar"]')
    const paginationRegion = container.querySelector('[data-region="pagination"]')
    const tableRegion = container.querySelector('[data-region="table"]')
    expect(queryRegion).not.toBeNull()
    expect(toolbarRegion).not.toBeNull()
    expect(toolbarRegion?.textContent ?? '').toContain('刷新')
    expect(paginationRegion).not.toBeNull()
    expect(tableRegion).not.toBeNull()
    expect(paginationRegion?.classList.contains('se-tl-pagination-bar')).toBe(true)
    expect(paginationRegion?.textContent ?? '').toContain('共 25 条')
    expect(paginationRegion?.textContent ?? '').toContain('共 3 页')
    // Top pagination bar sits before table region
    expect(paginationRegion!.compareDocumentPosition(tableRegion!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('renders UnifiedResourceCatalogPage with single-value columns, horizontal button row, and +N field overflow badge', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('/catalog/apps')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: [
              {
                appCode: 'tianquan',
                appName: '天权 · 身份与权限治理',
                domain: '身份与权限',
                defaultPath: '/iam/tenants',
                status: 'ACTIVE',
                menus: [
                  {
                    id: 1,
                    appCode: 'tianquan',
                    group: '目录',
                    code: 'tianquan.page.tenants',
                    name: '租户管理',
                    route: '/iam/tenants',
                    superOnly: true,
                    actions: [
                      { id: 11, menuId: 1, code: 'tenant:create', name: '新增租户' },
                      { id: 12, menuId: 1, code: 'tenant:edit', name: '编辑租户' },
                    ],
                    fields: [
                      { id: 21, menuId: 1, key: 'tenant.name', name: '租户名称', sensitive: false, defaultAccess: 'WRITABLE' },
                      { id: 22, menuId: 1, key: 'tenant.code', name: '租户编码', sensitive: false, defaultAccess: 'READONLY' },
                      { id: 23, menuId: 1, key: 'tenant.phone', name: '联系电话', sensitive: true, defaultAccess: 'MASKED' },
                      { id: 24, menuId: 1, key: 'tenant.status', name: '租户状态', sensitive: false, defaultAccess: 'READONLY' },
                    ],
                  },
                ],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ success: true, code: 200, data: null }), { status: 200 })
    })

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={qc}>
        <TianquanAuthProvider>
          <UnifiedResourceCatalogPage />
        </TianquanAuthProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('tianquan.page.tenants')).toBeInTheDocument()
    expect(screen.getAllByText('页面名称').length).toBeGreaterThan(0)
    expect(screen.getAllByText('路由路径').length).toBeGreaterThan(0)
    expect(screen.getByText('+2')).toBeInTheDocument()
    expect(container.querySelector('.tq-inline-btn-row')).not.toBeNull()
  })

  it('renders TenantsPage with 4-row layout (query, actions toolbar, top pagination, table) and app subscription modal', async () => {
    let savedAppsBody: Record<string, unknown> | null = null
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('/tenants/2/apps') && init?.method === 'PUT') {
        savedAppsBody = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: { cascadedRoles: [], routeSyncMessage: '已同步' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/tenants/page')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: {
              records: [
                {
                  id: 2,
                  code: 'test1',
                  name: '测试企业一 (test1)',
                  subdomain: 'test1',
                  domain: 'test1.stellar.k8s.internal.egon.top',
                  subscribedApps: ['tianquan', 'tianshu'],
                  configuredApps: ['tianquan', 'tianshu', 'yuheng'],
                  appSubscriptions: [
                    {
                      appCode: 'tianquan',
                      appName: '天权 · 身份与权限治理',
                      effectiveFrom: '2026-01-01T00:00:00Z',
                      effectiveTo: null,
                      updatedAt: '2026-12-12T01:00:00Z',
                      validityStatus: 'ACTIVE',
                    },
                    {
                      appCode: 'tianshu',
                      appName: '天枢 · 配置与注册中心',
                      effectiveFrom: '2026-01-01T00:00:00Z',
                      effectiveTo: '2027-12-31T23:59:59Z',
                      updatedAt: '2026-12-12T02:00:00Z',
                      validityStatus: 'ACTIVE',
                    },
                    {
                      appCode: 'yuheng',
                      appName: '玉衡 · API 网关',
                      effectiveFrom: '2026-01-01T00:00:00Z',
                      effectiveTo: '2026-06-01T00:00:00Z',
                      updatedAt: '2026-12-12T03:00:00Z',
                      validityStatus: 'EXPIRED',
                    },
                  ],
                  adminUsers: [
                    {
                      userId: 1002,
                      staffId: 1002,
                      username: 'tenant-admin',
                      realName: 'test1 管理员',
                      roleCode: 'TENANT_ADMIN',
                      roleName: '租户管理员',
                    },
                  ],
                  contactName: '租户管理员',
                  contactPhone: '+8613800000002',
                  status: 'ACTIVE',
                  routeSyncStatus: 'SYNCED',
                  note: '测试租户 1',
                },
              ],
              page: {
                total: 3,
                pageNo: 1,
                pageSize: 10,
                pages: 1,
                hasNext: false,
                hasPrevious: false,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/tenants/gateway-meta')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: { enabled: true, namespace: 'ziwei-test', gatewayName: 'stellar-test-gw', baseDomain: 'stellar.k8s.internal.egon.top' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url.includes('/catalog/apps')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: [
              { appCode: 'tianquan', appName: '天权 · 身份与权限治理', domain: 'ziwei', defaultPath: '/iam/staffs', status: 'ACTIVE', menus: [] },
              { appCode: 'tianshu', appName: '天枢 · 配置与注册中心', domain: 'ziwei', defaultPath: '/registry', status: 'ACTIVE', menus: [] },
              { appCode: 'yuheng', appName: '玉衡 · API 网关', domain: 'ziwei', defaultPath: '/dashboard', status: 'ACTIVE', menus: [] },
            ],
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        )
      }
      return new Response(JSON.stringify({ success: true, code: 200, data: [] }), { status: 200 })
    })

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={qc}>
        <TianquanAuthProvider>
          <TenantsPage />
        </TianquanAuthProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('test1 管理员 (tenant-admin)')).toBeInTheDocument()
    expect(screen.getAllByText('租户管理员').length).toBeGreaterThan(0)
    expect(screen.getByText('绑定管理员')).toBeInTheDocument()
    expect(screen.getAllByText('数据初始化').length).toBeGreaterThan(0)
    expect(screen.getByText('+1')).toBeInTheDocument()
    expect(container.querySelector('[data-region="query"]')).not.toBeNull()
    expect(container.querySelector('[data-region="toolbar"]')?.textContent ?? '').toContain('新增租户')
    expect(container.querySelector('[data-region="query"]')?.textContent ?? '').not.toContain('新增租户')
    expect(container.querySelector('[data-region="pagination"].se-tl-pagination-bar')).not.toBeNull()

    // Open app validity configuration modal
    fireEvent.click(screen.getByText('开通应用'))
    expect(await screen.findByText(/开通应用及有效期配置/)).toBeInTheDocument()
    expect(screen.getByText('生效时间')).toBeInTheDocument()
    expect(screen.getByText('失效时间（留空为长期有效）')).toBeInTheDocument()
    expect(screen.getByText('编辑时间')).toBeInTheDocument()
    expect(screen.getByText('已过期')).toBeInTheDocument()
    expect(screen.getByText(formatLocalDateTime('2026-12-12T01:00:00Z'))).toBeInTheDocument()

    // Batch set 1 year validity and save
    fireEvent.click(screen.getByText('批量设为 1 年'))
    fireEvent.click(screen.getByText('保存配置'))

    await waitFor(() => {
      expect(savedAppsBody).not.toBeNull()
    })
    const subs = (savedAppsBody as unknown as { appSubscriptions: Array<{ appCode: string; effectiveFrom: string; effectiveTo: string | null }> })
      .appSubscriptions
    expect(subs.map((s) => s.appCode)).toEqual(['tianquan', 'tianshu', 'yuheng'])
    expect(subs.every((s) => Boolean(s.effectiveFrom) && Boolean(s.effectiveTo))).toBe(true)
  })

  it('renders AnnouncementsPage with unified WorkspaceTable list, local-timezone timestamps, and pagination', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('/announcements/page')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: {
              records: [
                {
                  id: 501,
                  tenantId: 2,
                  title: '星垣平台本季度权限巡检公告',
                  category: 'NOTICE',
                  priority: 'IMPORTANT',
                  pinned: true,
                  summary: '请各部门核查在职人员岗位与角色绑定。',
                  content: '请各部门负责人于本月底前完成在职人员岗位与角色绑定核查。',
                  status: 'PUBLISHED',
                  effectiveStatus: 'PUBLISHED',
                  publisherName: 'test1 管理员',
                  publishTime: '2026-12-12T06:00:00Z',
                  expireTime: null,
                },
              ],
              page: {
                total: 1,
                pageNo: 1,
                pageSize: 10,
                pages: 1,
                hasNext: false,
                hasPrevious: false,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ success: true, code: 200, data: null }), { status: 200 })
    })

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={qc}>
        <TianquanAuthProvider>
          <AnnouncementsPage />
        </TianquanAuthProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('星垣平台本季度权限巡检公告')).toBeInTheDocument()
    expect(screen.getByText('已发布')).toBeInTheDocument()
    expect(screen.getByText('新增公告')).toBeInTheDocument()
    expect(screen.getByText(formatLocalDateTime('2026-12-12T06:00:00Z'))).toBeInTheDocument()
    expect(container.querySelector('[data-region="toolbar"]')?.textContent ?? '').toContain('新增公告')
    expect(container.querySelector('[data-region="pagination"].se-tl-pagination-bar')).not.toBeNull()
  })

  it('auto-collapses >4 search fields on LoginLogsPage and preserves table headers on 0 rows', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes('/login-logs/page')) {
        return new Response(
          JSON.stringify({
            success: true,
            code: 200,
            data: {
              records: [],
              page: {
                total: 0,
                pageNo: 1,
                pageSize: 10,
                pages: 0,
                hasNext: false,
                hasPrevious: false,
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ success: true, code: 200, data: null }), { status: 200 })
    })

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container } = render(
      <QueryClientProvider client={qc}>
        <TianquanAuthProvider>
          <LoginLogsPage />
        </TianquanAuthProvider>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('展开 (1)')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('关键字（终端 / 客户端 / 说明）')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('展开 (1)'))
    expect(screen.getByPlaceholderText('关键字（终端 / 客户端 / 说明）')).toBeInTheDocument()
    // Table column headers remain visible on 0 rows (preserveTableOnEmpty)
    expect(container.querySelector('[data-workspace-table="true"]')).not.toBeNull()
    expect(container.querySelector('.ant-table-thead')?.textContent ?? '').toContain('登录账号')
    expect(screen.getByText('暂无登录日志数据')).toBeInTheDocument()
  })
})
