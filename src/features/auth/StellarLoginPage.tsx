import { useEffect, useState } from 'react'
import {
  ApartmentOutlined,
  GlobalOutlined,
  KeyOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Alert, Button, Form, Input, Spin } from 'antd'
import { useTianquanAuth, type ResolvedTenantInfo } from '../../api/tianquanClient'
import './login.css'

export interface StellarLoginPageProps {
  locale: 'zh-CN' | 'en-US'
  onLocaleChange: (next: 'zh-CN' | 'en-US') => void
}

export function StellarLoginPage({ locale, onLocaleChange }: StellarLoginPageProps) {
  const { login, resolveTenantByHost } = useTianquanAuth()
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [tenantLoading, setTenantLoading] = useState(true)
  const [resolvedTenant, setResolvedTenant] = useState<ResolvedTenantInfo | null>(null)
  const [tenantError, setTenantError] = useState('')

  const isEn = locale === 'en-US'
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : ''

  useEffect(() => {
    let active = true
    resolveTenantByHost(currentHost)
      .then((t) => {
        if (!active) return
        setTenantError('')
        setResolvedTenant(t)
      })
      .catch((err: unknown) => {
        if (!active) return
        setResolvedTenant(null)
        setTenantError(
          err instanceof Error
            ? err.message
            : isEn
              ? `No active tenant bound to host ${currentHost}`
              : `当前域名 (${currentHost}) 未绑定已启用的租户`,
        )
      })
      .finally(() => {
        if (active) setTenantLoading(false)
      })
    return () => {
      active = false
    }
  }, [currentHost, resolveTenantByHost, isEn])

  const handleFinish = async (values: { username: string; password: string }) => {
    setErrorMsg('')
    setSubmitting(true)
    try {
      await login({
        tenantCode: resolvedTenant?.code,
        username: values.username.trim(),
        password: values.password,
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isEn ? 'Sign-in failed' : '登录失败，请检查账号和密码')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="tq-login-page">
      <div className="tq-login-grid">
        <section className="tq-login-brand">
          <div className="tq-login-badge">
            <SafetyCertificateOutlined />
            <span>STELLAR ENCLOSURE · TIANQUAN IAM</span>
          </div>
          <h1 className="tq-login-title">
            {isEn ? 'Tianquan Identity & Authorization' : '天权 · 统一身份与权限治理'}
          </h1>
          <p className="tq-login-subtitle">
            {isEn
              ? 'Tenant identity is resolved automatically from your subdomain. Unified enterprise directory, RBAC3 inheritance, DataScope governance, OAuth2/JWKS, and multi-device session control.'
              : '通过租户专属子域名自动识别所属企业，无需手动切换租户。提供组织职员目录、RBAC3 角色与数据权限治理、Cilium 路由下发、OAuth2/JWKS 及多端单端踢线能力。'}
          </p>
          <div className="tq-login-highlights">
            <div className="tq-login-highlight-item">
              <ApartmentOutlined style={{ color: '#38bdf8', fontSize: 18 }} />
              <span>
                {isEn
                  ? 'Tenant Subdomain Routing (Cilium Gateway) + Enterprise Directory'
                  : '租户子域名自动识别 + Cilium Gateway API 路由下发 + 组织职员目录'}
              </span>
            </div>
            <div className="tq-login-highlight-item">
              <SafetyCertificateOutlined style={{ color: '#818cf8', fontSize: 18 }} />
              <span>
                {isEn
                  ? 'RBAC3 Inheritance & Mutex · ButtonScope <= PageQueryScope Auto-Shrink'
                  : 'RBAC3 继承与互斥 · 页面即查询 · 按钮范围自动不超出页面查询范围'}
              </span>
            </div>
            <div className="tq-login-highlight-item">
              <KeyOutlined style={{ color: '#34d399', fontSize: 18 }} />
              <span>
                {isEn
                  ? 'OAuth2 Clients & Resource Servers · RS256 Rolling JWKS · Single-Terminal Kick'
                  : 'OAuth2 客户端 / 资源服务器 · RS256 密钥滚动轮转 · 多端在线单端下线'}
              </span>
            </div>
          </div>
        </section>

        <section className="tq-login-card" aria-label="Tianquan Login">
          <div className="tq-login-card-header">
            <h2 className="tq-login-card-title">{isEn ? 'Sign In' : '账号登录'}</h2>
            <Button
              size="small"
              type="text"
              icon={<GlobalOutlined />}
              style={{ color: '#94a3b8' }}
              onClick={() => onLocaleChange(isEn ? 'zh-CN' : 'en-US')}
            >
              {isEn ? '简体中文' : 'English'}
            </Button>
          </div>

          <div className="tq-login-tenant-banner">
            {tenantLoading ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Spin size="small" />
                <span>{isEn ? 'Resolving tenant from URL...' : '正在根据访问域名识别租户…'}</span>
              </div>
            ) : resolvedTenant ? (
              <>
                <div className="tq-login-tenant-name">
                  <ApartmentOutlined style={{ color: '#38bdf8' }} />
                  <span>{resolvedTenant.name}</span>
                </div>
                <div className="tq-login-tenant-host">
                  <GlobalOutlined />
                  <span>{resolvedTenant.domain || currentHost}</span>
                </div>
              </>
            ) : (
              <div className="tq-login-tenant-host" style={{ color: '#fca5a5' }}>
                <GlobalOutlined />
                <span>{currentHost || (isEn ? 'Unknown Host' : '未知域名')}</span>
              </div>
            )}
          </div>

          {tenantError && (
            <Alert
              type="error"
              showIcon
              title={isEn ? 'Unbound Tenant Domain' : '当前域名未绑定有效租户'}
              description={tenantError}
              style={{ marginBottom: 16 }}
            />
          )}

          {errorMsg && (
            <Alert
              type="error"
              showIcon
              title={errorMsg}
              style={{ marginBottom: 16 }}
            />
          )}

          <Form
            form={form}
            layout="vertical"
            initialValues={{ username: '', password: '' }}
            onFinish={handleFinish}
            requiredMark={false}
          >
            <Form.Item
              name="username"
              label={isEn ? 'Username' : '账号'}
              rules={[{ required: true, message: isEn ? 'Please enter username' : '请输入登录账号' }]}
            >
              <Input
                size="large"
                prefix={<UserOutlined />}
                placeholder={isEn ? 'Enter username' : '请输入登录账号'}
                autoComplete="username"
                disabled={tenantLoading || !resolvedTenant}
              />
            </Form.Item>

            <Form.Item
              name="password"
              label={isEn ? 'Password' : '密码'}
              rules={[{ required: true, message: isEn ? 'Please enter password' : '请输入密码' }]}
            >
              <Input.Password
                size="large"
                prefix={<LockOutlined />}
                placeholder={isEn ? 'Enter password' : '请输入密码'}
                autoComplete="current-password"
                disabled={tenantLoading || !resolvedTenant}
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={submitting}
              disabled={tenantLoading || !resolvedTenant}
              style={{
                height: 44,
                marginTop: 6,
                fontWeight: 600,
                background: 'linear-gradient(90deg, #2563eb 0%, #4f46e5 100%)',
                border: 'none',
              }}
            >
              {isEn ? 'Sign In to Tianquan' : '登录天权工作台'}
            </Button>
          </Form>
        </section>
      </div>
    </div>
  )
}
