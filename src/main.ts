import { createApp } from 'vue'
import App from './App.vue'
import { NetflixPageBridge } from './services/netflix/pageBridge'
import appCss from './styles/app.css?inline'
import overlayCss from './styles/overlay.css?inline'
import panelCss from './styles/panel.css?inline'
import toastCss from './styles/status.css?inline'

// The first text track list can arrive before the player or even the body exists.
const bridge = new NetflixPageBridge()
try { bridge.start() } catch { /* A missing page context leaves local and visible captions available. */ }

function mountApp(): void {
  if (document.getElementById('nbs-app-root')) return
  const host = document.createElement('div')
  host.id = 'nbs-app-root'
  let root: ShadowRoot | HTMLElement = host
  try { root = host.attachShadow({ mode: 'open' }) } catch { /* Use the prefixed light DOM styles. */ }
  const style = document.createElement('style')
  style.textContent = [appCss, overlayCss, panelCss, toastCss].join('\n')
  const content = document.createElement('div')
  root.append(style, content)
  const placeHost = () => {
    const target = document.fullscreenElement ?? document.body
    if (host.parentNode !== target) target.appendChild(host)
  }
  placeHost()
  document.addEventListener('fullscreenchange', placeHost)
  createApp(App, { bridge, isolated: !!host.shadowRoot }).mount(content)
}

if (document.body) mountApp()
else document.addEventListener('DOMContentLoaded', mountApp, { once: true })
