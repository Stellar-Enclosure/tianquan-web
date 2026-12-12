import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BankOutlined,
  ClusterOutlined,
  EnvironmentOutlined,
  GlobalOutlined,
  IdcardOutlined,
  KeyOutlined,
  LaptopOutlined,
  LogoutOutlined,
  SafetyCertificateOutlined,
  SecurityScanOutlined,
  SolutionOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Button, ConfigProvider, Select, Space, Spin, Tag, Typography } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import enUS from 'antd/locale/en_US'
import {
  AdminThemeProvider,
  AppErrorBoundary,
  EmbeddedWorkbench,
  EnterpriseLayout,
  bridgeOk,
  type AppCatalogStatus,
  type AppPageDescriptor,
  type EnterpriseNavigationItem,
  type Presentation,
  type WorkbenchHost,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { TianquanAuthProvider, useTianquanAuth } from './api/tianquanClient'
import { StellarLoginPage } from './features/auth/StellarLoginPage'
import {
  DepartmentsPage,
  OrganizationsPage,
  PositionsPage,
  RegionsPage,
  TenantsPage,
} from './features/tianquan/DirectoryPages'
import { StaffsPage, UsersPage } from './features/tianquan/UserAndStaffPages'
import { RolesAndGrantsPage, UnifiedResourceCatalogPage } from './features/tianquan/RbacPages'
import {
  OAuthClientsPage,
  OperationLogsPage,
  ResourceServersPage,
  SessionsPage,
  SigningKeysPage,
} from './features/tianquan/OAuthAndLogPages'
import './features/tianquan/unified.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
})

interface PageEntry {
  key: string
  groupKey: string
  group: '目录' | '授权' | '身份与安全' | '日志'
  label: string
  path: string
  superOnly?: boolean
  icon: ReactNode
  element: ReactNode
}

const PAGES: readonly PageEntry[] = [
  // 1. 目录 (7)
  { key: 'tenants', groupKey: 'directory', group: '目录', label: '租户管理', path: '/iam/tenants', superOnly: true, icon: <BankOutlined />, element: <TenantsPage /> },
  { key: 'regions', groupKey: 'directory', group: '目录', label: '监管区划', path: '/iam/regions', icon: <EnvironmentOutlined />, element: <RegionsPage /> },
  { key: 'organizations', groupKey: 'directory', group: '目录', label: '组织管理', path: '/iam/organizations', icon: <ApartmentOutlined />, element: <OrganizationsPage /> },
  { key: 'departments', groupKey: 'directory', group: '目录', label: '部门管理', path: '/iam/departments', icon: <ClusterOutlined />, element: <DepartmentsPage /> },
  { key: 'positions', groupKey: 'directory', group: '目录', label: '岗位管理', path: '/iam/positions', icon: <SolutionOutlined />, element: <PositionsPage /> },
  { key: 'staffs', groupKey: 'directory', group: '目录', label: '职员管理', path: '/iam/staffs', icon: <IdcardOutlined />, element: <StaffsPage /> },
  { key: 'users', groupKey: 'directory', group: '目录', label: '用户管理', path: '/iam/users', icon: <UserOutlined />, element: <UsersPage /> },
  // 2. 授权 (2)
  { key: 'roles', groupKey: 'authorization', group: '授权', label: '角色与权限', path: '/iam/roles', icon: <SafetyCertificateOutlined />, element: <RolesAndGrantsPage /> },
  { key: 'catalog', groupKey: 'authorization', group: '授权', label: '资源目录', path: '/iam/catalog/apps', superOnly: true, icon: <AppstoreOutlined />, element: <UnifiedResourceCatalogPage /> },
  // 3. 身份与安全 (4)
  { key: 'oauth-clients', groupKey: 'security', group: '身份与安全', label: 'OAuth 客户端', path: '/iam/oauth/clients', icon: <KeyOutlined />, element: <OAuthClientsPage /> },
  { key: 'oauth-servers', groupKey: 'security', group: '身份与安全', label: '资源服务器', path: '/iam/oauth/resource-servers', superOnly: true, icon: <SecurityScanOutlined />, element: <ResourceServerPageWrapper /> },
  { key: 'sessions', groupKey: 'security', group: '身份与安全', label: '登录设备与会话', path: '/iam/security/sessions', icon: <LaptopOutlined />, element: <SessionsPage /> },
  { key: 'keys', groupKey: 'security', group: '身份与安全', label: '签名密钥', path: '/iam/security/keys', superOnly: true, icon: <KeyOutlined />, element: <SigningKeysPage /> },
  // 4. 日志 (1)
  { key: 'oplogs', groupKey: 'audit', group: '日志', label: '操作日志', path: '/iam/operation-logs', icon: <AuditOutlined />, element: <OperationLogsPage /> },
]

function ResourceServerPageWrapper() {
  return <ResourceServersPage />
}

const GROUP_META: readonly { key: PageEntry['group']; label: string; icon: ReactNode }[] = [
  { key: '目录', label: '目录', icon: <TeamOutlined /> },
  { key: '授权', label: '授权', icon: <SafetyCertificateOutlined /> },
  { key: '身份与安全', label: '身份与安全', icon: <SecurityScanOutlined /> },
  { key: '日志', label: '日志', icon: <AuditOutlined /> },
]

interface WujieProps {
  readonly embedded?: boolean
  readonly workbenchHost?: WorkbenchHost
}

function getWujieProps(): WujieProps | undefined {
  return (window as unknown as { $wujie?: { props?: WujieProps } }).$wujie?.props
}

function TianquanEmbeddedShell({
  workbenchHost,
}: {
  workbenchHost: WorkbenchHost
}) {
  const { me, loading } = useTianquanAuth()
  const navigate = useNavigate()

  const visiblePages = useMemo(() => {
    if (!me) return []
    const allowedRoutes = new Set((me.menus || []).map((m) => m.route))
    return PAGES.filter((p) => {
      if (p.superOnly && !me.superAdmin) return false
      if (me.superAdmin) return true
      return allowedRoutes.size === 0 || allowedRoutes.has(p.path)
    })
  }, [me])

  const catalogStatus: AppCatalogStatus = loading ? 'authorizing' : me ? 'ready' : 'denied'

  const catalogPages = useMemo<readonly AppPageDescriptor[]>(() => {
    if (catalogStatus !== 'ready') return []
    return visiblePages.map((p) => ({
      pageId: p.key,
      pattern: p.path,
      label: p.label,
      groupKey: p.groupKey,
      groupLabel: p.group,
      identityParams: [],
      queryKeys: [],
    }))
  }, [catalogStatus, visiblePages])

  const defaultPath = visiblePages[0]?.path || '/iam/regions'

  const handlePresent = useCallback(
    (presentation: Presentation) => {
      if (presentation.mode === 'show') {
        const targetPath = presentation.target.path === '/workbench' || !presentation.target.path
          ? defaultPath
          : presentation.target.path
        const search = presentation.target.search || ''
        navigate(`${targetPath}${search}`, { replace: true })
      }
      return bridgeOk()
    },
    [defaultPath, navigate],
  )

  return (
    <EmbeddedWorkbench
      host={workbenchHost}
      status={catalogStatus}
      pages={catalogPages}
      onPresent={handlePresent}
    >
      {loading ? (
        <div className="tq-center-loading" style={{ minHeight: 320 }}>
          <Spin size="large" />
          <Typography.Text type="secondary">正在加载天权菜单与权限配置…</Typography.Text>
        </div>
      ) : !me ? (
        <div className="tq-center-loading" style={{ minHeight: 320 }}>
          <Typography.Text type="secondary">请先在星垣门户完成统一身份登录</Typography.Text>
        </div>
      ) : (
        <EnterpriseLayout
          config={{
            platformName: '天权 · 身份与权限治理',
            layoutMode: 'content',
            hideHeader: true,
            hideFooter: true,
          }}
        >
          <Routes>
            {visiblePages.map((p) => (
              <Route key={p.key} path={p.path} element={p.element} />
            ))}
            <Route path="*" element={<Navigate to={defaultPath} replace />} />
          </Routes>
        </EnterpriseLayout>
      )}
    </EmbeddedWorkbench>
  )
}

function TianquanStandaloneShell({
  locale,
  onLocaleChange,
}: {
  locale: 'zh-CN' | 'en-US'
  onLocaleChange: (next: 'zh-CN' | 'en-US') => void
}) {
  const { me, loading, activeTenantCode, switchTenant, logout } = useTianquanAuth()
  const navigate = useNavigate()

  const visiblePages = useMemo(() => {
    if (!me) return []
    const allowedRoutes = new Set((me.menus || []).map((m) => m.route))
    return PAGES.filter((p) => {
      if (p.superOnly && !me.superAdmin) return false
      if (me.superAdmin) return true
      return allowedRoutes.size === 0 || allowedRoutes.has(p.path)
    })
  }, [me])

  const navigation = useMemo<EnterpriseNavigationItem[]>(() => {
    return GROUP_META.map((g) => ({
      key: `group-${g.key}`,
      label: g.label,
      icon: g.icon,
      children: visiblePages
        .filter((p) => p.group === g.key)
        .map((p) => ({
          key: p.key,
          label: p.label,
          path: p.path,
          icon: p.icon,
        })),
    })).filter((g) => g.children.length > 0)
  }, [visiblePages])

  if (loading) {
    return (
      <div className="tq-center-loading">
        <Spin size="large" />
        <Typography.Text type="secondary">正在加载天权身份与权限配置…</Typography.Text>
      </div>
    )
  }

  if (!me) {
    return <StellarLoginPage locale={locale} onLocaleChange={onLocaleChange} />
  }

  const defaultPath = visiblePages[0]?.path || '/iam/regions'

  const handleTenantSwitch = async (code: string) => {
    await switchTenant(code)
    queryClient.clear()
  }

  return (
    <EnterpriseLayout
      config={{
        platformName: '天权 · 身份与权限治理',
        logo: (
          <img
            src={`${import.meta.env.BASE_URL}favicon.png`}
            alt="天权"
            width={28}
            height={28}
            style={{ display: 'block', objectFit: 'contain' }}
          />
        ),
        layoutMode: 'standalone',
        navigation,
        onNavigate: (item) => {
          if (item.path) navigate(item.path)
        },
        actions: (
          <Space size={10}>
            {me.superAdmin ? (
              <Select
                size="small"
                value={activeTenantCode}
                style={{ width: 170 }}
                onChange={(val) => void handleTenantSwitch(val)}
                options={[
                  { value: 'control', label: '租户: control' },
                  { value: 'test1', label: '租户: test1' },
                  { value: 'test2', label: '租户: test2' },
                ]}
              />
            ) : (
              <Tag color="blue" style={{ margin: 0 }}>
                租户: {me.tenantCode}
              </Tag>
            )}
            <Button
              size="small"
              type="text"
              icon={<GlobalOutlined />}
              onClick={() => onLocaleChange(locale === 'zh-CN' ? 'en-US' : 'zh-CN')}
            >
              {locale === 'zh-CN' ? 'EN' : '中文'}
            </Button>
          </Space>
        ),
        user: {
          name: me.realName || me.username,
          description: `${me.tenantCode} · ${(me.roleNames || []).join(' / ') || (me.superAdmin ? '系统超级管理员' : '普通成员')}`,
          menu: [
            {
              key: 'logout',
              icon: <LogoutOutlined />,
              label: '退出当前端会话',
              onClick: () => {
                void logout().then(() => {
                  queryClient.clear()
                  navigate('/', { replace: true })
                })
              },
            },
          ],
        },
        footer: {
          copyrightName: 'Stellar Enclosure · Tianquan',
          version: '0.1.0',
        },
      }}
    >
      <Routes>
        {visiblePages.map((p) => (
          <Route key={p.key} path={p.path} element={p.element} />
        ))}
        <Route path="*" element={<Navigate to={defaultPath} replace />} />
      </Routes>
    </EnterpriseLayout>
  )
}

export function App() {
  const [locale, setLocale] = useState<'zh-CN' | 'en-US'>('zh-CN')
  const rawBase = import.meta.env.BASE_URL || '/'
  const basename = rawBase === '/' ? '/' : rawBase.replace(/\/$/, '')
  const wujieProps = getWujieProps()
  const workbenchHost = wujieProps?.workbenchHost

  return (
    <AppErrorBoundary>
      <AdminThemeProvider>
        <ConfigProvider locale={locale === 'zh-CN' ? zhCN : enUS}>
          <QueryClientProvider client={queryClient}>
            <TianquanAuthProvider>
              {workbenchHost ? (
                <MemoryRouter initialEntries={['/iam/tenants']}>
                  <TianquanEmbeddedShell workbenchHost={workbenchHost} />
                </MemoryRouter>
              ) : (
                <BrowserRouter basename={basename}>
                  <TianquanStandaloneShell locale={locale} onLocaleChange={setLocale} />
                </BrowserRouter>
              )}
            </TianquanAuthProvider>
          </QueryClientProvider>
        </ConfigProvider>
      </AdminThemeProvider>
    </AppErrorBoundary>
  )
}

export default App
