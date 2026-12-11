import { useMemo, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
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
  EnterpriseLayout,
  type EnterpriseNavigationItem,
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
  group: '目录' | '授权' | '身份与安全' | '日志'
  label: string
  path: string
  superOnly?: boolean
  icon: ReactNode
  element: ReactNode
}

const PAGES: readonly PageEntry[] = [
  // 1. 目录 (7)
  { key: 'tenants', group: '目录', label: '租户管理', path: '/iam/tenants', superOnly: true, icon: <BankOutlined />, element: <TenantsPage /> },
  { key: 'regions', group: '目录', label: '监管区划', path: '/iam/regions', icon: <EnvironmentOutlined />, element: <RegionsPage /> },
  { key: 'organizations', group: '目录', label: '组织管理', path: '/iam/organizations', icon: <ApartmentOutlined />, element: <OrganizationsPage /> },
  { key: 'departments', group: '目录', label: '部门管理', path: '/iam/departments', icon: <ClusterOutlined />, element: <DepartmentsPage /> },
  { key: 'positions', group: '目录', label: '岗位管理', path: '/iam/positions', icon: <SolutionOutlined />, element: <PositionsPage /> },
  { key: 'staffs', group: '目录', label: '职员管理', path: '/iam/staffs', icon: <IdcardOutlined />, element: <StaffsPage /> },
  { key: 'users', group: '目录', label: '用户管理', path: '/iam/users', icon: <UserOutlined />, element: <UsersPage /> },
  // 2. 授权 (2)
  { key: 'roles', group: '授权', label: '角色与权限', path: '/iam/roles', icon: <SafetyCertificateOutlined />, element: <RolesAndGrantsPage /> },
  { key: 'catalog', group: '授权', label: '资源目录', path: '/iam/catalog/apps', superOnly: true, icon: <AppstoreOutlined />, element: <UnifiedResourceCatalogPage /> },
  // 3. 身份与安全 (4)
  { key: 'oauth-clients', group: '身份与安全', label: 'OAuth 客户端', path: '/iam/oauth/clients', icon: <KeyOutlined />, element: <OAuthClientsPage /> },
  { key: 'oauth-servers', group: '身份与安全', label: '资源服务器', path: '/iam/oauth/resource-servers', superOnly: true, icon: <SecurityScanOutlined />, element: <ResourceServersPage /> },
  { key: 'sessions', group: '身份与安全', label: '登录设备与会话', path: '/iam/security/sessions', icon: <LaptopOutlined />, element: <SessionsPage /> },
  { key: 'keys', group: '身份与安全', label: '签名密钥', path: '/iam/security/keys', superOnly: true, icon: <KeyOutlined />, element: <SigningKeysPage /> },
  // 4. 日志 (1)
  { key: 'oplogs', group: '日志', label: '操作日志', path: '/iam/operation-logs', icon: <AuditOutlined />, element: <OperationLogsPage /> },
]

const GROUP_META: readonly { key: PageEntry['group']; label: string; icon: ReactNode }[] = [
  { key: '目录', label: '目录', icon: <TeamOutlined /> },
  { key: '授权', label: '授权', icon: <SafetyCertificateOutlined /> },
  { key: '身份与安全', label: '身份与安全', icon: <SecurityScanOutlined /> },
  { key: '日志', label: '日志', icon: <AuditOutlined /> },
]

function TianquanShell({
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
  const isEmbedded = Boolean((window as unknown as { __POWERED_BY_WUJIE__?: boolean }).__POWERED_BY_WUJIE__)

  const handleTenantSwitch = async (code: string) => {
    await switchTenant(code)
    queryClient.clear()
  }

  return (
    <EnterpriseLayout
      config={{
        platformName: '天权 · 身份与权限治理',
        layoutMode: isEmbedded ? 'embedded' : 'standalone',
        hideHeader: isEmbedded,
        hideFooter: isEmbedded,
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

  return (
    <AppErrorBoundary>
      <AdminThemeProvider>
        <ConfigProvider locale={locale === 'zh-CN' ? zhCN : enUS}>
          <QueryClientProvider client={queryClient}>
            <TianquanAuthProvider>
              <BrowserRouter basename={basename}>
                <TianquanShell locale={locale} onLocaleChange={setLocale} />
              </BrowserRouter>
            </TianquanAuthProvider>
          </QueryClientProvider>
        </ConfigProvider>
      </AdminThemeProvider>
    </AppErrorBoundary>
  )
}

export default App
