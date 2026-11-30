import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import './ui/styles.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(<App />)
