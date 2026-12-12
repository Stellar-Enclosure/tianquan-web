import { StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { injectTokens } from '@stellar-enclosure/stellar-enclosure-web-shared'
import App from './App'
import './index.css'

injectTokens()

interface WujieRuntimeWindow extends Window {
  __POWERED_BY_WUJIE__?: boolean
  __WUJIE_MOUNT?: () => void
  __WUJIE_UNMOUNT?: () => void
  __WUJIE?: { mount?: () => void }
}

const runtimeWindow = window as WujieRuntimeWindow
let root: Root | undefined

const mount = (): void => {
  if (root) return
  const container = document.getElementById('root')
  if (!container) return
  root = createRoot(container)
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

const unmount = (): void => {
  try {
    root?.unmount()
  } finally {
    root = undefined
  }
}

if (runtimeWindow.__POWERED_BY_WUJIE__) {
  runtimeWindow.__WUJIE_MOUNT = mount
  runtimeWindow.__WUJIE_UNMOUNT = unmount
  runtimeWindow.__WUJIE?.mount?.()
} else {
  mount()
}
