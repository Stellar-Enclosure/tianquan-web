import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { TianquanAuthProvider } from './api/tianquanClient'
import { TenantsPage } from './features/tianquan/DirectoryPages'
import { OperationLogsPage } from './features/tianquan/OAuthAndLogPages'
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

  it('renders OperationLogsPage with Ant Design Pagination, no duplicate header/tag, and no total-count text', async () => {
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
    expect(container.querySelector('.ant-pagination')).not.toBeNull()
    expect(container.querySelector('[data-region="pagination"]')?.textContent ?? '').not.toMatch(/共\s*\d+\s*条/)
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

  it('renders TenantsPage with single-value columns, tenant admin binding action, and visible bottom pagination', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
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
                  subscribedApps: ['tianquan', 'tianshu', 'yuheng'],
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
        return new Response(JSON.stringify({ success: true, code: 200, data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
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
    expect(screen.getByRole('button', { name: /绑定管理员/ })).toBeInTheDocument()
    expect(container.querySelector('[data-region="pagination"] .ant-pagination')).not.toBeNull()
  })
})
