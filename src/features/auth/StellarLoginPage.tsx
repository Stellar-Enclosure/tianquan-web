import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react'
import { GlobalOutlined, LockOutlined, UserOutlined } from '@ant-design/icons'
import { Alert, Button, Form, Input } from 'antd'
import { useTianquanAuth, type ResolvedTenantInfo } from '../../api/tianquanClient'
import { AuroraBackground } from './AuroraBackground'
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
  const [tenantReady, setTenantReady] = useState(false)
  const [resolvedTenant, setResolvedTenant] = useState<ResolvedTenantInfo | null>(null)
  const [tenantError, setTenantError] = useState('')
  const [spot, setSpot] = useState({ x: 50, y: 0, active: false })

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
        if (currentHost === 'localhost' || currentHost === '127.0.0.1') {
          setResolvedTenant({ id: 1, code: 'control', name: 'control', subdomain: 'control', domain: currentHost, status: 'ACTIVE' })
          return
        }
        setResolvedTenant(null)
        setTenantError(err instanceof Error ? err.message : 'Domain is not bound to an active tenant')
      })
      .finally(() => {
        if (active) setTenantReady(true)
      })
    return () => {
      active = false
    }
  }, [currentHost, resolveTenantByHost])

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
      setErrorMsg(err instanceof Error ? err.message : isEn ? 'Invalid credentials' : '账号或密码错误')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCardMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    setSpot({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    })
  }

  return (
    <div className="tq-login-page">
      <AuroraBackground />
      <div className="rb-grid-overlay" aria-hidden="true" />

      <div className="tq-login-topbar">
        <button
          type="button"
          className="rb-lang-pill"
          onClick={() => onLocaleChange(isEn ? 'zh-CN' : 'en-US')}
          aria-label={isEn ? 'Switch to Chinese' : '切换到英文'}
        >
          <GlobalOutlined />
          <span>{isEn ? '简体中文' : 'English'}</span>
        </button>
      </div>

      <section
        className="tq-login-card"
        aria-label={isEn ? 'Sign In' : '登录'}
        onMouseMove={handleCardMouseMove}
        onMouseLeave={() => setSpot((s) => ({ ...s, active: false }))}
        style={
          {
            '--spot-x': `${spot.x}%`,
            '--spot-y': `${spot.y}%`,
            '--spot-opacity': spot.active ? 1 : 0,
          } as CSSProperties
        }
      >
        <div className="tq-login-brand-center">
          <div className="tq-login-logo-wrap">
            <img
              src={`${import.meta.env.BASE_URL}favicon.png`}
              alt="Stellar Enclosure"
              width={36}
              height={36}
              className="tq-login-logo"
            />
          </div>
          <h1 className="tq-login-card-title">
            {isEn ? 'Stellar Enclosure' : '星垣 · 天权'}
          </h1>
        </div>

        {tenantReady && tenantError && (
          <Alert type="error" showIcon title={tenantError} style={{ marginBottom: 16 }} />
        )}

        {errorMsg && (
          <Alert type="error" showIcon title={errorMsg} style={{ marginBottom: 16 }} />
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
            rules={[{ required: true, message: isEn ? 'Please enter your username' : '请输入账号' }]}
          >
            <Input
              size="large"
              prefix={<UserOutlined />}
              placeholder={isEn ? 'Username' : '请输入账号'}
              autoComplete="username"
              disabled={tenantReady && !resolvedTenant}
            />
          </Form.Item>

          <Form.Item
            name="password"
            label={isEn ? 'Password' : '密码'}
            rules={[{ required: true, message: isEn ? 'Please enter your password' : '请输入密码' }]}
          >
            <Input.Password
              size="large"
              prefix={<LockOutlined />}
              placeholder={isEn ? 'Password' : '请输入密码'}
              autoComplete="current-password"
              disabled={tenantReady && !resolvedTenant}
            />
          </Form.Item>

          <Button
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={submitting}
            disabled={tenantReady && !resolvedTenant}
            className="rb-login-submit"
          >
            {isEn ? 'Sign In' : '登录'}
          </Button>
        </Form>
      </section>
    </div>
  )
}
