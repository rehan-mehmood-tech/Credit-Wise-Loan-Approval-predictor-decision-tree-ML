import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { connectBridge } from './services/api'
import '@fontsource-variable/inter/wght.css'
import './index.css'

connectBridge()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
