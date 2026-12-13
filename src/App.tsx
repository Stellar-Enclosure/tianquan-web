import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  BankOutlined,
  CheckOutlined,
  ClusterOutlined,
  EnvironmentOutlined,
  GlobalOutlined,
  IdcardOutlined,
  KeyOutlined,
  LaptopOutlined,
  LogoutOutlined,
  NotificationOutlined,
  SafetyCertificateOutlined,
  SecurityScanOutlined,
  SolutionOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { ConfigProvider, Spin, Typography } from 'antd'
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
  LoginLogsPage,
  OAuthClientsPage,
  OperationLogsPage,
  ResourceServersPage,
  SessionsPage,
  SigningKeysPage,
} from './features/tianquan/OAuthAndLogPages'
import { AnnouncementsPage } from './features/tianquan/AnnouncementsPage'
import './features/tianquan/unified.css'

const LOCALE_STORAGE_KEY = 'stellar.portal.tianshu.locale'

function readStoredLocale(): 'zh-CN' | 'en-US' {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY)
    if (saved?.toLowerCase().startsWith('en')) return 'en-US'
    if (saved?.toLowerCase().startsWith('zh')) return 'zh-CN'
  } catch {
    // ignore
  }
  return 'zh-CN'
}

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
  groupZh: string
  groupEn: string
  labelZh: string
  labelEn: string
  path: string
  superOnly?: boolean
  icon: ReactNode
  element: ReactNode
}

const PAGES: readonly PageEntry[] = [
  { key: 'tenants', groupKey: 'org-users', groupZh: '组织与用户', groupEn: 'Organization & Users', labelZh: '租户管理', labelEn: 'Tenants', path: '/iam/tenants', superOnly: true, icon: <BankOutlined />, element: <TenantsPage /> },
  { key: 'regions', groupKey: 'org-users', groupZh: '组织与用户', groupEn: 'Organization & Users', labelZh: '监管区划', labelEn: 'Regions', path: '/iam/regions', icon: <EnvironmentOutlined />, element: <RegionsPage /> },
  { key: 'organizations', groupKey: 'org-users', groupZh: '组织与用户', groupEn: 'Organization & Users', labelZh: '组织管理', labelEn: 'Organizations', path: '/iam/organizations', icon: <ApartmentOutlined />, element: <OrganizationsPage /> },
  { key: 'departments', groupKey: 'org-users', groupZh: '组织与用户', groupEn: 'Organization & Users', labelZh: '部门管理', labelEn: 'Departments', path: '/iam/departments', icon: <ClusterOutlined />, element: <DepartmentsPage /> },
  { key: 'positions', groupKey: 'org-users', groupZh: '组织与用户', groupEn: 'Organization & Users', labelZh: '岗位管理', labelEn: 'Positions', path: '/iam/positions', icon: <SolutionOutlined />, element: <PositionsPage /> },
  { key: 'staffs', groupKey: 'org-users', groupZh: '组织与用户', groupEn: 'Organization & Users', labelZh: '职员管理', labelEn: 'Staff', path: '/iam/staffs', icon: <IdcardOutlined />, element: <StaffsPage /> },
  { key: 'users', groupKey: 'org-users', groupZh: '组织与用户', groupEn: 'Organization & Users', labelZh: '用户管理', labelEn: 'Users', path: '/iam/users', icon: <UserOutlined />, element: <UsersPage /> },
  { key: 'roles', groupKey: 'authorization', groupZh: '授权', groupEn: 'Authorization', labelZh: '角色与权限', labelEn: 'Roles & Grants', path: '/iam/roles', icon: <SafetyCertificateOutlined />, element: <RolesAndGrantsPage /> },
  { key: 'catalog', groupKey: 'authorization', groupZh: '授权', groupEn: 'Authorization', labelZh: '资源目录', labelEn: 'Resource Catalog', path: '/iam/catalog/apps', superOnly: true, icon: <AppstoreOutlined />, element: <UnifiedResourceCatalogPage /> },
  { key: 'oauth-clients', groupKey: 'security', groupZh: '身份与安全', groupEn: 'Identity & Security', labelZh: 'OAuth 客户端', labelEn: 'OAuth Clients', path: '/iam/oauth/clients', icon: <KeyOutlined />, element: <OAuthClientsPage /> },
  { key: 'oauth-servers', groupKey: 'security', groupZh: '身份与安全', groupEn: 'Identity & Security', labelZh: '资源服务器', labelEn: 'Resource Servers', path: '/iam/oauth/resource-servers', superOnly: true, icon: <SecurityScanOutlined />, element: <ResourceServersPage /> },
  { key: 'sessions', groupKey: 'security', groupZh: '身份与安全', groupEn: 'Identity & Security', labelZh: '登录设备与会话', labelEn: 'Sessions', path: '/iam/security/sessions', icon: <LaptopOutlined />, element: <SessionsPage /> },
  { key: 'login-logs', groupKey: 'security', groupZh: '身份与安全', groupEn: 'Identity & Security', labelZh: '登录日志', labelEn: 'Login Logs', path: '/iam/security/login-logs', icon: <AuditOutlined />, element: <LoginLogsPage /> },
  { key: 'keys', groupKey: 'security', groupZh: '身份与安全', groupEn: 'Identity & Security', labelZh: '签名密钥', labelEn: 'Signing Keys', path: '/iam/security/keys', superOnly: true, icon: <KeyOutlined />, element: <SigningKeysPage /> },
  { key: 'oplogs', groupKey: 'security', groupZh: '身份与安全', groupEn: 'Identity & Security', labelZh: '操作日志', labelEn: 'Operation Logs', path: '/iam/operation-logs', icon: <AuditOutlined />, element: <OperationLogsPage /> },
  { key: 'announcements', groupKey: 'announcements', groupZh: '企业公告', groupEn: 'Announcements', labelZh: '公告管理', labelEn: 'Announcements', path: '/iam/announcements', icon: <NotificationOutlined />, element: <AnnouncementsPage /> },
]

const GROUP_META: readonly { key: string; labelZh: string; labelEn: string; icon: ReactNode }[] = [
  { key: 'org-users', labelZh: '组织与用户', labelEn: 'Organization & Users', icon: <TeamOutlined /> },
  { key: 'authorization', labelZh: '授权', labelEn: 'Authorization', icon: <SafetyCertificateOutlined /> },
  { key: 'security', labelZh: '身份与安全', labelEn: 'Identity & Security', icon: <SecurityScanOutlined /> },
  { key: 'announcements', labelZh: '企业公告', labelEn: 'Announcements', icon: <NotificationOutlined /> },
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
  locale,
}: {
  workbenchHost: WorkbenchHost
  locale: 'zh-CN' | 'en-US'
}) {
  const { me, loading } = useTianquanAuth()
  const navigate = useNavigate()
  const isEn = locale === 'en-US'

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
      label: isEn ? p.labelEn : p.labelZh,
      groupKey: p.groupKey,
      groupLabel: isEn ? p.groupEn : p.groupZh,
      identityParams: [],
      queryKeys: [],
    }))
  }, [catalogStatus, visiblePages, isEn])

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
          <Typography.Text type="secondary">{isEn ? 'Loading…' : '正在加载…'}</Typography.Text>
        </div>
      ) : !me ? (
        <div className="tq-center-loading" style={{ minHeight: 320 }}>
          <Typography.Text type="secondary">{isEn ? 'Please sign in via Portal' : '请先在门户登录'}</Typography.Text>
        </div>
      ) : (
        <EnterpriseLayout
          config={{
            platformName: isEn ? 'Tianquan IAM' : '天权 · 身份与权限治理',
            layoutMode: 'content',
            hideHeader: true,
            hideFooter: true,
            contentStyle: { overflow: 'hidden' },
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
  const { me, loading, logout } = useTianquanAuth()
  const navigate = useNavigate()
  const isEn = locale === 'en-US'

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
      label: isEn ? g.labelEn : g.labelZh,
      icon: g.icon,
      children: visiblePages
        .filter((p) => p.groupKey === g.key)
        .map((p) => ({
          key: p.key,
          label: isEn ? p.labelEn : p.labelZh,
          path: p.path,
          icon: p.icon,
        })),
    })).filter((g) => g.children.length > 0)
  }, [visiblePages, isEn])

  if (loading) {
    return (
      <div className="tq-center-loading">
        <Spin size="large" />
        <Typography.Text type="secondary">{isEn ? 'Loading…' : '正在加载…'}</Typography.Text>
      </div>
    )
  }

  if (!me) {
    return <StellarLoginPage locale={locale} onLocaleChange={onLocaleChange} />
  }

  const defaultPath = visiblePages[0]?.path || '/iam/regions'

  return (
    <EnterpriseLayout
      config={{
        platformName: isEn ? 'Tianquan IAM' : '天权 · 身份与权限治理',
        logo: (
          <img
            src={`${import.meta.env.BASE_URL}favicon.png`}
            alt="Tianquan"
            width={28}
            height={28}
            style={{ display: 'block', objectFit: 'contain' }}
          />
        ),
        layoutMode: 'standalone',
        contentStyle: { overflow: 'hidden' },
        navigation,
        onNavigate: (item) => {
          if (item.path) navigate(item.path)
        },
        user: {
          name: me.realName || me.username,
          description: (me.roleNames || []).join(' / ') || (me.superAdmin ? (isEn ? 'Super Admin' : '系统超级管理员') : ''),
          menu: [
            {
              key: 'language',
              icon: <GlobalOutlined />,
              label: isEn ? 'Language' : '语言',
              children: [
                {
                  key: 'lang-zh',
                  label: '简体中文',
                  extra: !isEn ? <CheckOutlined /> : undefined,
                  onClick: () => onLocaleChange('zh-CN'),
                },
                {
                  key: 'lang-en',
                  label: 'English',
                  extra: isEn ? <CheckOutlined /> : undefined,
                  onClick: () => onLocaleChange('en-US'),
                },
              ],
            },
            { type: 'divider' as const },
            {
              key: 'logout',
              icon: <LogoutOutlined />,
              label: isEn ? 'Sign Out' : '退出登录',
              danger: true,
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
  const [locale, setLocaleState] = useState<'zh-CN' | 'en-US'>(() => readStoredLocale())
  const rawBase = import.meta.env.BASE_URL || '/'
  const basename = rawBase === '/' ? '/' : rawBase.replace(/\/$/, '')
  const wujieProps = getWujieProps()
  const workbenchHost = wujieProps?.workbenchHost

  const handleLocaleChange = useCallback((next: 'zh-CN' | 'en-US') => {
    setLocaleState(next)
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next)
      document.documentElement.lang = next
      window.dispatchEvent(new CustomEvent('stellar:locale-change', { detail: next }))
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    const syncFromExternal = (raw?: string) => {
      const next: 'zh-CN' | 'en-US' = (raw ?? readStoredLocale()).toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
      setLocaleState(next)
    }
    const onCustom = (evt: Event) => {
      const detail = (evt as CustomEvent<string>).detail
      syncFromExternal(typeof detail === 'string' ? detail : undefined)
    }
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === LOCALE_STORAGE_KEY) {
        syncFromExternal(evt.newValue ?? undefined)
      }
    }
    window.addEventListener('stellar:locale-change', onCustom)
    window.addEventListener('storage', onStorage)
    let parentWin: Window | null = null
    try {
      if (window.parent && window.parent !== window) {
        parentWin = window.parent
        parentWin.addEventListener('stellar:locale-change', onCustom)
      }
    } catch {
      parentWin = null
    }
    return () => {
      window.removeEventListener('stellar:locale-change', onCustom)
      window.removeEventListener('storage', onStorage)
      try {
        parentWin?.removeEventListener('stellar:locale-change', onCustom)
      } catch {
        // ignore
      }
    }
  }, [])

  return (
    <AppErrorBoundary>
      <AdminThemeProvider>
        <ConfigProvider locale={locale === 'zh-CN' ? zhCN : enUS}>
          <QueryClientProvider client={queryClient}>
            <TianquanAuthProvider>
              {workbenchHost ? (
                <MemoryRouter initialEntries={['/iam/tenants']}>
                  <TianquanEmbeddedShell workbenchHost={workbenchHost} locale={locale} />
                </MemoryRouter>
              ) : (
                <BrowserRouter basename={basename}>
                  <TianquanStandaloneShell locale={locale} onLocaleChange={handleLocaleChange} />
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
