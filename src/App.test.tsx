import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { TianquanAuthProvider } from './api/tianquanClient'
import { OperationLogsPage } from './features/tianquan/OAuthAndLogPages'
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
})
