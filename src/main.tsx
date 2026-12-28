import '@fontsource-variable/hanken-grotesk'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { keepUpdated } from './update'

createRoot(document.getElementById('root')!).render(<App />)
keepUpdated()
