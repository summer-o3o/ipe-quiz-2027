import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'

// 오프라인 캐시(서비스 워커). 새 버전이 있으면 받아서 바로 적용하고, 앱이 새 데이터로 다시 열린다.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    // 앱을 오래 켜 두어도 1시간마다 새 묶음이 있는지 확인
    if (reg) setInterval(() => void reg.update(), 60 * 60 * 1000)
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
