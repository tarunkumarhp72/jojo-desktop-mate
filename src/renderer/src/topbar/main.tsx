import { createRoot } from 'react-dom/client'
import '../styles/global.css'
import '../styles/christmas.css'
import '../styles/festivals.css'
import '../styles/seasons.css'
import '../styles/topbar.css'
import { TopBarApp } from './TopBarApp'

document.body.classList.add('pm-avatar-body')

createRoot(document.getElementById('root') as HTMLElement).render(<TopBarApp />)
