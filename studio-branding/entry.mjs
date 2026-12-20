import { launchStudioSplash } from './studio-splash.mjs'

const view = location.pathname.split('/').at(-1)
const [navigation] = performance.getEntriesByType('navigation')
launchStudioSplash({
  showBranding: window.top === window && view !== 'review' && view !== 'dev-match' &&
    navigation?.type !== 'reload' && navigation?.type !== 'back_forward' && !document.hidden
})
