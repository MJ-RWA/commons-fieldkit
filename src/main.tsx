import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import WikimediaOAuthCallback from './WikimediaOAuthCallback'
import './index.css'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.warn('FieldKit offline support could not be enabled:', error)
    })
  })
}

const Root = window.location.pathname === '/oauth/callback' ? WikimediaOAuthCallback : App

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
)
