import { registerSW } from 'virtual:pwa-register'

/** Aplica cada versión nueva en cuanto se descarga, salvo que haya algo a medio escribir o importar. */
export function keepUpdated() {
  let ready = false
  const busy = () => !!document.querySelector('dialog[open], .preview')
  const apply = () => { if (ready && !busy()) { ready = false; void update(true) } }
  const update = registerSW({
    immediate: true,
    onNeedRefresh() { ready = true; apply() },
    onRegisteredSW(_url, reg) {
      // Una app instalada puede pasar días abierta en segundo plano: se mira al volver a ella.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) reg?.update().catch(() => {})
      })
    },
  })
  setInterval(apply, 2000)
}
