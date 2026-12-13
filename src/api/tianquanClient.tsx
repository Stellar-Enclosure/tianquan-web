import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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

const LEGACY_TOKEN_STORAGE_KEY = 'stellar.tianquan.access_token'
const SESSION_HINT_STORAGE_KEY = 'stellar.tianquan.session_active'
const TENANT_STORAGE_KEY = 'stellar.tianquan.active_tenant'
const CSRF_HEADER = 'X-Tianquan-Requested-By'
const CSRF_HEADER_VALUE = 'stellar-web'

interface StellarTianquanAuthBridge {
  readonly getAccessToken: () => string | null
  readonly ensureFreshAccessToken: (signal?: AbortSignal) => Promise<string | null>
  readonly getTenantCode: () => string
}

interface HostAwareWindow extends Window {
  __STELLAR_TIANQUAN_AUTH__?: StellarTianquanAuthBridge
  __POWERED_BY_WUJIE__?: boolean
  __WUJIE_RAW_WINDOW__?: HostAwareWindow
}

let moduleAccessToken: string | null = null
let moduleExpiresAtMs: number | null = null
let moduleRefreshInFlight: Promise<string | null> | null = null

function parseJwtExpMs(token: string | null): number | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const parsed = JSON.parse(atob(padded)) as { exp?: unknown }
    return typeof parsed.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp * 1000 : null
  } catch {
    return null
  }
}

function findHostBridge(): StellarTianquanAuthBridge | null {
  if (typeof window === 'undefined') return null
  const win = window as HostAwareWindow
  if (win.__STELLAR_TIANQUAN_AUTH__) return win.__STELLAR_TIANQUAN_AUTH__
  try {
    if (win.parent && win.parent !== window) {
      const parentBridge = (win.parent as HostAwareWindow).__STELLAR_TIANQUAN_AUTH__
      if (parentBridge) return parentBridge
    }
  } catch {
    // Ignore cross-origin restrictions
  }
  try {
    const rawParent = win.__WUJIE_RAW_WINDOW__?.parent as HostAwareWindow | undefined
    if (rawParent?.__STELLAR_TIANQUAN_AUTH__) return rawParent.__STELLAR_TIANQUAN_AUTH__
  } catch {
    // Ignore sandbox restrictions
  }
  return null
}

function setModuleToken(token: string | null, expiresInSec?: number): void {
  moduleAccessToken = token
  moduleExpiresAtMs = token
    ? parseJwtExpMs(token) ?? (typeof expiresInSec === 'number' && expiresInSec > 0 ? Date.now() + expiresInSec * 1000 : null)
    : null
  try {
    localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY)
    if (token) {
      localStorage.setItem(SESSION_HINT_STORAGE_KEY, '1')
    } else {
      localStorage.removeItem(SESSION_HINT_STORAGE_KEY)
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function readTianquanAccessToken(): string | null {
  const bridge = findHostBridge()
  if (bridge) {
    const hostToken = bridge.getAccessToken()
    if (hostToken) return hostToken
  }
  try {
    const legacy = localStorage.getItem(LEGACY_TOKEN_STORAGE_KEY)
    if (legacy && legacy.trim()) {
      setModuleToken(legacy.trim())
      return moduleAccessToken
    }
  } catch {
    // Ignore storage restrictions
  }
  try {
    if (localStorage.getItem(SESSION_HINT_STORAGE_KEY) !== '1') {
      moduleAccessToken = null
      moduleExpiresAtMs = null
      return null
    }
  } catch {
    // Ignore storage restrictions
  }
  return moduleAccessToken
}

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
  loading: boolean
  api: FeatureApiClient
  resolveTenantByHost: (host?: string) => Promise<ResolvedTenantInfo>
  login: (payload: LoginPayload) => Promise<MePermissions>
  logout: () => Promise<void>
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

function shouldAttemptBootstrap(): boolean {
  if (readTianquanAccessToken()) return true
  try {
    return localStorage.getItem(SESSION_HINT_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

const TianquanAuthContext = createContext<TianquanAuthContextValue | null>(null)

export function TianquanAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => readTianquanAccessToken())
  const [me, setMe] = useState<MePermissions | null>(null)
  const [loading, setLoading] = useState<boolean>(() => shouldAttemptBootstrap())
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const clearSession = useCallback(() => {
    if (refreshTimerRef.current !== undefined) {
      clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = undefined
    }
    setModuleToken(null)
    try {
      localStorage.removeItem(TENANT_STORAGE_KEY)
    } catch {
      // Ignore
    }
    setToken(null)
    setMe(null)
  }, [])

  const ensureValidToken = useCallback(async (rejectedToken?: string | null): Promise<string | null> => {
    const bridge = findHostBridge()
    if (bridge) {
      const hostFresh = await bridge.ensureFreshAccessToken()
      if (hostFresh) {
        moduleAccessToken = hostFresh
        setToken(hostFresh)
        return hostFresh
      }
    }
    const current = readTianquanAccessToken()
    if (
      current &&
      current !== rejectedToken &&
      (!moduleExpiresAtMs || moduleExpiresAtMs - Date.now() > 30_000)
    ) {
      return current
    }
    if (typeof window !== 'undefined' && (window as HostAwareWindow).__POWERED_BY_WUJIE__) {
      return current !== rejectedToken ? current : null
    }
    if (!shouldAttemptBootstrap()) return null
    if (moduleRefreshInFlight) return moduleRefreshInFlight
    const p = (async (): Promise<string | null> => {
      try {
        const resp = await globalThis.fetch(buildUrl('/api/v1/tianquan/auth/refresh'), {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            [CSRF_HEADER]: CSRF_HEADER_VALUE,
          },
        })
        if (!resp.ok) {
          if (resp.status === 401 || resp.status === 403) {
            clearSession()
          }
          return null
        }
        const parsed = (await resp.json()) as ApiEnvelope<{ accessToken?: string; expiresIn?: number; tenantCode?: string }>
        const nextToken = parsed.data?.accessToken?.trim()
        if (!parsed.success || !nextToken) {
          clearSession()
          return null
        }
        setModuleToken(nextToken, parsed.data?.expiresIn)
        if (parsed.data?.tenantCode) {
          try {
            localStorage.setItem(TENANT_STORAGE_KEY, parsed.data.tenantCode)
          } catch {
            // Ignore
          }
        }
        setToken(nextToken)
        return nextToken
      } catch {
        return null
      }
    })().finally(() => {
      if (moduleRefreshInFlight === p) moduleRefreshInFlight = null
    })
    moduleRefreshInFlight = p
    return p
  }, [clearSession])

  useEffect(() => {
    if (refreshTimerRef.current !== undefined) {
      clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = undefined
    }
    if (!token || !moduleExpiresAtMs) return
    if (typeof window !== 'undefined' && (window as HostAwareWindow).__POWERED_BY_WUJIE__) return
    const delayMs = Math.max(15_000, moduleExpiresAtMs - Date.now() - 60_000)
    refreshTimerRef.current = setTimeout(() => {
      void ensureValidToken()
    }, delayMs)
    return () => {
      if (refreshTimerRef.current !== undefined) {
        clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = undefined
      }
    }
  }, [token, ensureValidToken])

  const rawRequest = useCallback(
    async <T,>(
      path: string,
      options: FeatureRequestOptions | undefined,
      overrideToken?: string | null,
      allowRetry = true,
    ): Promise<T> => {
      const isAuthCookiePath =
        path.endsWith('/auth/login') || path.endsWith('/auth/refresh') || path.endsWith('/auth/logout')
      const isPublicPath = path.endsWith('/auth/login') || path.includes('/auth/resolve-tenant')

      let effToken = overrideToken !== undefined ? overrideToken : readTianquanAccessToken() ?? token
      if (overrideToken === undefined && !isPublicPath && !isAuthCookiePath && !effToken && shouldAttemptBootstrap()) {
        effToken = await ensureValidToken()
      }

      const sendRequest = async (bearerToken: string | null): Promise<Response> => {
        const headers: Record<string, string> = {
          Accept: 'application/json',
        }
        if (bearerToken) {
          headers.Authorization = `Bearer ${bearerToken}`
        }
        if (path.endsWith('/auth/refresh') || path.endsWith('/auth/logout')) {
          headers[CSRF_HEADER] = CSRF_HEADER_VALUE
        }
        if (options?.body !== undefined) {
          headers['Content-Type'] = 'application/json'
        }
        return fetch(buildUrl(path, options?.query), {
          method: options?.method ?? 'GET',
          credentials: isAuthCookiePath ? 'same-origin' : undefined,
          headers,
          body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
        })
      }

      let resp = await sendRequest(effToken)

      if (resp.status === 401 && !isPublicPath && !path.endsWith('/auth/logout')) {
        if (allowRetry && overrideToken === undefined) {
          const refreshed = await ensureValidToken(effToken)
          if (refreshed) {
            resp = await sendRequest(refreshed)
          }
        }
        if (resp.status === 401) {
          clearSession()
          throw new Error('登录会话已失效或被单端下线，请重新登录')
        }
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
    [token, clearSession, ensureValidToken],
  )

  const uploadFile = useCallback(
    async (file: File, category = 'attachments'): Promise<UploadedFileRef> => {
      const effToken = (await ensureValidToken()) ?? token
      const formData = new FormData()
      formData.append('file', file)
      formData.append('category', category)
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (effToken) headers.Authorization = `Bearer ${effToken}`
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
    [token, ensureValidToken],
  )

  const openFile = useCallback(
    async (objectKeyOrUrl: string, fileName?: string): Promise<void> => {
      const effToken = (await ensureValidToken()) ?? token
      const targetUrl = objectKeyOrUrl.startsWith('http') || objectKeyOrUrl.startsWith('/')
        ? objectKeyOrUrl
        : buildUrl('/api/v1/tianquan/files/download', { key: objectKeyOrUrl })
      const headers: Record<string, string> = {}
      if (effToken) headers.Authorization = `Bearer ${effToken}`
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
    [token, ensureValidToken],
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
    async (overrideToken?: string | null): Promise<MePermissions | null> => {
      const effToken = overrideToken !== undefined ? overrideToken : (await ensureValidToken()) ?? token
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
        )
        setMe(view)
        if (view.tenantCode) {
          try {
            localStorage.setItem(TENANT_STORAGE_KEY, view.tenantCode)
          } catch {
            // Ignore
          }
        }
        return view
      } catch {
        clearSession()
        return null
      } finally {
        setLoading(false)
      }
    },
    [token, rawRequest, clearSession, ensureValidToken],
  )

  useEffect(() => {
    if (!shouldAttemptBootstrap()) {
      return
    }
    let active = true
    const bootstrap = async () => {
      try {
        const effToken = await ensureValidToken()
        if (!active) return
        if (!effToken) {
          clearSession()
          return
        }
        setToken(effToken)
        const view = await rawRequest<MePermissions>(
          '/api/v1/tianquan/me/permissions',
          { method: 'GET' },
          effToken,
        )
        if (!active) return
        setMe(view)
        if (view.tenantCode) {
          try {
            localStorage.setItem(TENANT_STORAGE_KEY, view.tenantCode)
          } catch {
            // Ignore
          }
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
      )
    },
    [rawRequest],
  )

  const login = useCallback(
    async (payload: LoginPayload): Promise<MePermissions> => {
      const effTenant = payload.tenantCode?.trim() || undefined
      const res = await rawRequest<{
        accessToken: string
        expiresIn?: number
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
      )
      setModuleToken(res.accessToken, res.expiresIn)
      try {
        localStorage.setItem(TENANT_STORAGE_KEY, res.tenantCode)
      } catch {
        // Ignore
      }
      setToken(res.accessToken)
      setMe(res.me)
      setLoading(false)
      return res.me
    },
    [rawRequest],
  )

  const logout = useCallback(async () => {
    try {
      const effToken = readTianquanAccessToken() ?? token
      await rawRequest('/api/v1/tianquan/auth/logout', { method: 'POST' }, effToken, false)
    } catch {
      // ignore network error on logout
    } finally {
      clearSession()
    }
  }, [token, rawRequest, clearSession])

  const value = useMemo<TianquanAuthContextValue>(
    () => ({
      token: readTianquanAccessToken() ?? token,
      me,
      loading,
      api,
      resolveTenantByHost,
      login,
      logout,
      refreshMe: () => refreshMe(),
    }),
    [token, me, loading, api, resolveTenantByHost, login, logout, refreshMe],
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
