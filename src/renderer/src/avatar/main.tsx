import { createRoot } from 'react-dom/client'
import '../styles/global.css'
import '../styles/topbar.css'
import { AvatarApp } from './AvatarApp'

document.body.classList.add('pm-avatar-body')

// No StrictMode here on purpose: React double-invokes effects in development,
// which would dispose the shared materials and geometries this scene owns.
createRoot(document.getElementById('root') as HTMLElement).render(<AvatarApp />)
