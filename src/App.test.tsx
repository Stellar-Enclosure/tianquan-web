import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'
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
})
