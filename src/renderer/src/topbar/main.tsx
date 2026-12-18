import { createRoot } from 'react-dom/client'
import '../styles/global.css'
import { TopBarApp } from './TopBarApp'

document.body.classList.add('pm-avatar-body')

createRoot(document.getElementById('root') as HTMLElement).render(<TopBarApp />)
