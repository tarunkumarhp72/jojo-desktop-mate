import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles/global.css'
import '../styles/christmas.css'
import '../styles/festivals.css'
import '../styles/seasons.css'
import { SettingsApp } from './SettingsApp'

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <SettingsApp />
  </StrictMode>
)
