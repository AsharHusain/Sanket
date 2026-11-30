import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import '@fontsource/jost/400.css'
import '@fontsource/jost/500.css'
import '@fontsource/jost/600.css'
import '@fontsource/share-tech-mono'
import '@fontsource-variable/anek-devanagari'
import '@fontsource-variable/anek-malayalam'
import '@fontsource-variable/anek-bangla'
import './ui/styles/tokens.css'
import './ui/styles/base.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(<App />)
