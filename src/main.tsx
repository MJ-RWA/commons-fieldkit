import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import WikimediaOAuthCallback from './WikimediaOAuthCallback'
import './index.css'

const Root = window.location.pathname === '/oauth/callback' ? WikimediaOAuthCallback : App

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
)