import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
export interface MeMenuEntry {
  id: number
  group: string
  code: string
  name: string
  route: string
  superOnly?: boolean
}

export interface MePermissions {
  tenantId: number
  tenantCode: string
  superAdmin: boolean
  userId?: number
  staffId?: number
  username: string
  realName: string
  subscribedApps: string[]
  roleCodes: string[]
  roleNames: string[]
  pageCodes: string[]
  actionCodes: string[]
  menus: MeMenuEntry[]
}

const TOKEN_STORAGE_KEY = 'stellar.tianquan.access_token'
const TENANT_STORAGE_KEY = 'stellar.tianquan.active_tenant'

export interface FeatureRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Record<string, unknown>
  body?: unknown
}

export interface UploadedFileRef {
  objectKey: string
  fileName: string
  contentType: string
  size: number
  url: string
}

export interface FeatureApiClient {
  request: <T = unknown>(path: string, options?: FeatureRequestOptions) => Promise<T>
  uploadFile: (file: File, category?: string) => Promise<UploadedFileRef>
  openFile: (objectKeyOrUrl: string, fileName?: string) => Promise<void>
}

export interface ResolvedTenantInfo {
  id: number
  code: string
  name: string
  subdomain: string
  domain: string
  status: string
  baseDomain?: string
}

export interface LoginPayload {
  tenantCode?: string
  username: string
  password: string
}

export interface TianquanAuthContextValue {
  token: string | null
  me: MePermissions | null
  activeTenantCode: string
  loading: boolean
  api: FeatureApiClient
  resolveTenantByHost: (host?: string) => Promise<ResolvedTenantInfo>
  login: (payload: LoginPayload) => Promise<MePermissions>
  logout: () => Promise<void>
  switchTenant: (tenantCode: string) => Promise<void>
  refreshMe: () => Promise<MePermissions | null>
}

interface ApiEnvelope<T> {
  success: boolean
  code: number
  message?: string
  data: T
}

function getApiBaseUrl(): string {
  const cfg = (window as unknown as { __STELLAR_CONFIG__?: { apiBaseUrl?: string } }).__STELLAR_CONFIG__
  if (cfg?.apiBaseUrl) {
    return cfg.apiBaseUrl.replace(/\/$/, '')
  }
  const baseUrl = import.meta.env.BASE_URL || '/'
  return baseUrl === '/' ? '' : baseUrl.replace(/\/$/, '')
}

function buildUrl(path: string, query?: Record<string, unknown>): string {
  const base = getApiBaseUrl()
  const fullPath = path.startsWith('http') ? path : `${base}${path}`
  if (!query) return fullPath
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value))
    }
  }
  const qs = params.toString()
  return qs ? `${fullPath}?${qs}` : fullPath
}

const TianquanAuthContext = createContext<TianquanAuthContextValue | null>(null)

export function TianquanAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY))
  const [activeTenantCode, setActiveTenantCode] = useState<string>(
    () => localStorage.getItem(TENANT_STORAGE_KEY) || 'control',
  )
  const [me, setMe] = useState<MePermissions | null>(null)
  const [loading, setLoading] = useState<boolean>(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)))

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    localStorage.removeItem(TENANT_STORAGE_KEY)
    setToken(null)
    setMe(null)
    setActiveTenantCode('control')
  }, [])

  const rawRequest = useCallback(
    async <T,>(
      path: string,
      options: FeatureRequestOptions | undefined,
      overrideToken?: string | null,
      overrideTenant?: string,
    ): Promise<T> => {
      const effToken = overrideToken !== undefined ? overrideToken : token
      const effTenant = overrideTenant !== undefined ? overrideTenant : activeTenantCode
      const headers: Record<string, string> = {
        Accept: 'application/json',
      }
      if (effToken) {
        headers.Authorization = `Bearer ${effToken}`
      }
      if (effTenant) {
        headers['X-Tenant-Code'] = effTenant
      }
      if (options?.body !== undefined) {
        headers['Content-Type'] = 'application/json'
      }

      const resp = await fetch(buildUrl(path, options?.query), {
        method: options?.method ?? 'GET',
        headers,
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
      })

      if (resp.status === 401 && !path.endsWith('/auth/login')) {
        clearSession()
        throw new Error('登录会话已失效或被单端下线，请重新登录')
      }

      const text = await resp.text()
      let parsed: ApiEnvelope<T> | null = null
      if (text) {
        try {
          parsed = JSON.parse(text) as ApiEnvelope<T>
        } catch {
          throw new Error(`服务返回异常响应 (${resp.status})`)
        }
      }

      if (!resp.ok || (parsed && parsed.success === false)) {
        throw new Error(parsed?.message || `请求失败 (${resp.status})`)
      }

      return parsed ? parsed.data : (undefined as T)
    },
    [token, activeTenantCode, clearSession],
  )

  const uploadFile = useCallback(
    async (file: File, category = 'attachments'): Promise<UploadedFileRef> => {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', category)
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (token) headers.Authorization = `Bearer ${token}`
      if (activeTenantCode) headers['X-Tenant-Code'] = activeTenantCode
      const resp = await fetch(buildUrl('/api/v1/tianquan/files/upload'), {
        method: 'POST',
        headers,
        body: formData,
      })
      const parsed = (await resp.json()) as ApiEnvelope<UploadedFileRef>
      if (!resp.ok || !parsed.success) {
        throw new Error(parsed?.message || `附件上传失败 (${resp.status})`)
      }
      return parsed.data
    },
    [token, activeTenantCode],
  )

  const openFile = useCallback(
    async (objectKeyOrUrl: string, fileName?: string): Promise<void> => {
      const targetUrl = objectKeyOrUrl.startsWith('http') || objectKeyOrUrl.startsWith('/')
        ? objectKeyOrUrl
        : buildUrl('/api/v1/tianquan/files/download', { key: objectKeyOrUrl })
      const headers: Record<string, string> = {}
      if (token) headers.Authorization = `Bearer ${token}`
      if (activeTenantCode) headers['X-Tenant-Code'] = activeTenantCode
      const resp = await fetch(targetUrl, { headers })
      if (!resp.ok) throw new Error(`附件下载失败 (${resp.status})`)
      const blob = await resp.blob()
      const blobUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.target = '_blank'
      if (fileName) a.download = fileName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000)
    },
    [token, activeTenantCode],
  )

  const api = useMemo<FeatureApiClient>(
    () => ({
      request: <T = unknown,>(path: string, options?: FeatureRequestOptions) => rawRequest<T>(path, options),
      uploadFile,
      openFile,
    }),
    [rawRequest, uploadFile, openFile],
  )

  const refreshMe = useCallback(
    async (overrideToken?: string | null, overrideTenant?: string): Promise<MePermissions | null> => {
      const effToken = overrideToken !== undefined ? overrideToken : token
      if (!effToken) {
        setMe(null)
        setLoading(false)
        return null
      }
      setLoading(true)
      try {
        const view = await rawRequest<MePermissions>(
          '/api/v1/tianquan/me/permissions',
          { method: 'GET' },
          effToken,
          overrideTenant,
        )
        setMe(view)
        if (view.tenantCode) {
          setActiveTenantCode(view.tenantCode)
          localStorage.setItem(TENANT_STORAGE_KEY, view.tenantCode)
        }
        return view
      } catch {
        clearSession()
        return null
      } finally {
        setLoading(false)
      }
    },
    [token, rawRequest, clearSession],
  )

  useEffect(() => {
    if (!token) return
    let active = true
    const bootstrap = async () => {
      try {
        const view = await rawRequest<MePermissions>(
          '/api/v1/tianquan/me/permissions',
          { method: 'GET' },
          token,
          activeTenantCode,
        )
        if (!active) return
        setMe(view)
        if (view.tenantCode) {
          setActiveTenantCode(view.tenantCode)
          localStorage.setItem(TENANT_STORAGE_KEY, view.tenantCode)
        }
      } catch {
        if (active) clearSession()
      } finally {
        if (active) setLoading(false)
      }
    }
    void bootstrap()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const resolveTenantByHost = useCallback(
    async (host?: string): Promise<ResolvedTenantInfo> => {
      const targetHost = (host ?? window.location.hostname).trim()
      return rawRequest<ResolvedTenantInfo>(
        '/api/v1/tianquan/auth/resolve-tenant',
        { method: 'GET', query: targetHost ? { host: targetHost } : undefined },
        null,
        '',
      )
    },
    [rawRequest],
  )

  const login = useCallback(
    async (payload: LoginPayload): Promise<MePermissions> => {
      const effTenant = payload.tenantCode?.trim() || undefined
      const res = await rawRequest<{
        accessToken: string
        tenantCode: string
        me: MePermissions
      }>(
        '/api/v1/tianquan/auth/login',
        {
          method: 'POST',
          body: {
            ...(effTenant ? { tenantCode: effTenant } : {}),
            username: payload.username,
            password: payload.password,
            channel: 'BROWSER',
            platform: navigator.userAgent.slice(0, 64) || 'Web Browser',
          },
        },
        null,
        effTenant ?? '',
      )
      localStorage.setItem(TOKEN_STORAGE_KEY, res.accessToken)
      localStorage.setItem(TENANT_STORAGE_KEY, res.tenantCode)
      setToken(res.accessToken)
      setActiveTenantCode(res.tenantCode)
      setMe(res.me)
      setLoading(false)
      return res.me
    },
    [rawRequest],
  )

  const logout = useCallback(async () => {
    try {
      if (token) {
        await rawRequest('/api/v1/tianquan/auth/logout', { method: 'POST' }, token, activeTenantCode)
      }
    } catch {
      // ignore network error on logout
    } finally {
      clearSession()
    }
  }, [token, activeTenantCode, rawRequest, clearSession])

  const switchTenant = useCallback(
    async (tenantCode: string) => {
      setActiveTenantCode(tenantCode)
      localStorage.setItem(TENANT_STORAGE_KEY, tenantCode)
      await refreshMe(token, tenantCode)
    },
    [token, refreshMe],
  )

  const value = useMemo<TianquanAuthContextValue>(
    () => ({
      token,
      me,
      activeTenantCode,
      loading,
      api,
      resolveTenantByHost,
      login,
      logout,
      switchTenant,
      refreshMe: () => refreshMe(token, activeTenantCode),
    }),
    [token, me, activeTenantCode, loading, api, resolveTenantByHost, login, logout, switchTenant, refreshMe],
  )

  return <TianquanAuthContext.Provider value={value}>{children}</TianquanAuthContext.Provider>
}

export function useTianquanAuth(): TianquanAuthContextValue {
  const ctx = useContext(TianquanAuthContext)
  if (!ctx) {
    throw new Error('useTianquanAuth must be used inside TianquanAuthProvider')
  }
  return ctx
}

export function useFeatureApi(): FeatureApiClient {
  return useTianquanAuth().api
}
