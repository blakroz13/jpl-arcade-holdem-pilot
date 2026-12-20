const presentationMs = 2_000
const fadeMs = 140

export function launchStudioSplash({ showBranding }) {
  const splash = document.querySelector('.ems-splash')
  const game = document.querySelector('main')
  if (!splash || !game) return

  const skip = splash.querySelector('button')
  const artwork = splash.querySelector('img')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const events = new AbortController()
  let delay, skipped = !showBranding

  function finish() {
    clearTimeout(delay)
    events.abort()
    splash.remove()
    game.inert = false
    if (showBranding && !document.hidden) game.focus({ preventScroll: true })
  }

  function reveal() {
    if (splash.dataset.ready !== 'true' || !game.hidden) return
    clearTimeout(delay)
    const fade = !skipped && !motion.matches && !document.hidden
    const remaining = skipped ? 0 : presentationMs - (fade ? fadeMs : 0) - performance.now()
    if (remaining > 0) {
      delay = setTimeout(reveal, remaining)
      return
    }

    game.hidden = false
    if (!fade) {
      finish()
      return
    }
    splash.classList.add('ems-splash-leaving')
    splash.addEventListener('transitionend', finish, { once: true, signal: events.signal })
    delay = setTimeout(finish, fadeMs + 20)
  }

  function skipPresentation() {
    skipped = true
    skip.disabled = true
    reveal()
  }

  skip.disabled = !showBranding
  skip.addEventListener('click', skipPresentation, { signal: events.signal })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') skipPresentation()
  }, { signal: events.signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) skipPresentation()
  }, { signal: events.signal })
  artwork.addEventListener('error', skipPresentation, { once: true, signal: events.signal })
  splash.addEventListener('arcade-ready', reveal, { once: true, signal: events.signal })
  if (artwork.complete && !artwork.naturalWidth) skipPresentation()
  reveal()
}
