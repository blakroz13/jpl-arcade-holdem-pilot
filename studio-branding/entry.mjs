import { launchStudioSplash } from './studio-splash.mjs'

const view = location.pathname.split('/').at(-1)
if (window.top === window && view !== 'review' && view !== 'dev-match') {
  launchStudioSplash({
    imageUrl: new URL('./ems-splash-static.webp', import.meta.url).href,
    focusTarget: () => document.querySelector('main')
  })
}
