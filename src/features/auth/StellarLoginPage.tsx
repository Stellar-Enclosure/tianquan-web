import { useState } from 'react'
import {
  ApartmentOutlined,
  GlobalOutlined,
  KeyOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Alert, Button, Form, Input, Select, Space } from 'antd'
import { useTianquanAuth } from '../../api/tianquanClient'
import './login.css'

export interface StellarLoginPageProps {
  locale: 'zh-CN' | 'en-US'
  onLocaleChange: (next: 'zh-CN' | 'en-US') => void
}

const TENANT_OPTIONS = [
  { value: 'control', label: 'control（平台总控租户）' },
  { value: 'test1', label: 'test1（星垣测试企业一）' },
  { value: 'test2', label: 'test2（星垣测试企业二）' },
]

export function StellarLoginPage({ locale, onLocaleChange }: StellarLoginPageProps) {
  const { login } = useTianquanAuth()
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const isEn = locale === 'en-US'

  const handleFinish = async (values: { tenantCode: string; username: string; password: string }) => {
    setErrorMsg('')
    setSubmitting(true)
    try {
      await login({
        tenantCode: values.tenantCode.trim(),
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
              ? 'Unified enterprise directory, RBAC3 role inheritance, page/action/field DataScope governance, OAuth2/JWKS security, and multi-device session control.'
              : '面向多租户的一体化身份认证、组织职员目录、RBAC3 角色与数据权限治理、OAuth2/JWKS 密钥轮转及多端单端踢线控制台。'}
          </p>
          <div className="tq-login-highlights">
            <div className="tq-login-highlight-item">
              <ApartmentOutlined style={{ color: '#38bdf8', fontSize: 18 }} />
              <span>
                {isEn
                  ? 'Tenant Subscriptions + Region/Org/Dept/Position/Staff/User Directory'
                  : '租户应用开通联动 + 监管区划 / 组织 / 部门 / 岗位 / 职员 / 用户目录'}
              </span>
            </div>
            <div className="tq-login-highlight-item">
              <SafetyCertificateOutlined style={{ color: '#818cf8', fontSize: 18 }} />
              <span>
                {isEn
                  ? 'RBAC3 Inheritance & Mutex · ButtonScope ≤ PageQueryScope Auto-Shrink'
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
            initialValues={{ tenantCode: 'control', username: '', password: '' }}
            onFinish={handleFinish}
            requiredMark={false}
          >
            <Form.Item
              name="tenantCode"
              label={isEn ? 'Tenant' : '所属租户'}
              rules={[{ required: true, message: isEn ? 'Please select tenant' : '请选择租户' }]}
            >
              <Select options={TENANT_OPTIONS} size="large" />
            </Form.Item>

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
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={submitting}
              style={{
                height: 44,
                marginTop: 6,
                fontWeight: 600,
                background: 'linear-gradient(90deg, #2563eb 0%, #4f46e5 100%)',
                border: 'none',
              }}
            >
              {isEn ? 'Sign In to Tianquan' : '进入天权控制台'}
            </Button>
          </Form>

          <div className="tq-login-quick">
            <span>{isEn ? 'Quick Fill:' : '快捷体验账号：'}</span>
            <Space size={6}>
              <Button
                size="small"
                type="link"
                style={{ padding: 0, color: '#7dd3fc' }}
                onClick={() => form.setFieldsValue({ tenantCode: 'control', username: 'stellar-tester' })}
              >
                control 超管
              </Button>
              <span>·</span>
              <Button
                size="small"
                type="link"
                style={{ padding: 0, color: '#a5b4fc' }}
                onClick={() => form.setFieldsValue({ tenantCode: 'test1', username: 'tenant-admin' })}
              >
                test1 租户管理员
              </Button>
            </Space>
          </div>
        </section>
      </div>
    </div>
  )
}
