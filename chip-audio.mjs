const sounds = Object.freeze({
  bet: [.92, 1.08], call: [.85], raise: [.95, 1.13, .99],
  'all-in': [.85, 1.07, .92, 1.22], award: [1.03, .88, 1.15], split: [.97, 1.14]
})

export function chipCueFeed() {
  let hand = 0, offset = 0
  const number = view => view.completedHands + Number(!view.result)
  return {
    reset(view) {
      hand = view ? number(view) : 0
      offset = view?.events.length ?? 0
    },
    read(view) {
      const current = number(view)
      if (current !== hand) {
        hand = current
        offset = 0
      }
      const cues = []
      for (const event of view.events.slice(offset)) {
        if (event.type === 'settle') cues.push(event.winners.length === 2 ? 'split' : 'award')
        else if (Object.hasOwn(sounds, event.type)) cues.push(event.type)
      }
      offset = view.events.length
      return cues.slice(-2)
    }
  }
}

export function createChipAudio({ Audio = globalThis.AudioContext, settings } = {}) {
  let context, master, click, availableAt = 0
  function enabled() {
    const value = settings()
    return value.enabled && !value.muted && value.volume > 0
  }
  function update() {
    if (master) master.gain.value = enabled() ? settings().volume / 100 * .26 : 0
  }
  function unlock() {
    if (!Audio || !enabled()) return
    try {
      if (!context) {
        context = new Audio()
        master = context.createGain()
        master.connect(context.destination)
        const rate = context.sampleRate
        click = context.createBuffer(1, Math.ceil(rate * .085), rate)
        const wave = click.getChannelData(0)
        let texture = 58247
        for (let index = 0; index < wave.length; index += 1) {
          texture = (Math.imul(texture, 1664525) + 1013904223) >>> 0
          const t = index / rate
          const attack = Math.min(1, index / 14)
          wave[index] = attack * Math.exp(-t * 69) *
            (.33 * Math.sin(2 * Math.PI * 1132 * t) + .24 * Math.sin(2 * Math.PI * 2130 * t) +
              .28 * (texture / 2 ** 31 - 1) * Math.exp(-t * 68))
        }
      }
      update()
      if (context.state !== 'running') context.resume().catch(() => {})
    } catch { /* Audio is optional. */ }
  }
  function play(cues) {
    if (!enabled() || context?.state !== 'running') return
    try {
      const now = context.currentTime
      let at = Math.max(now, availableAt)
      if (at - now > .13) return
      for (const cue of cues.slice(-2)) {
        for (const pitch of sounds[cue] ?? []) {
          if (at - now > .29) return
          const source = context.createBufferSource()
          source.buffer = click
          source.playbackRate.value = pitch
          source.connect(master)
          source.onended = () => source.disconnect()
          source.start(at)
          at += .038
          availableAt = at
        }
        at += .032
      }
    } catch { /* A browser audio failure must never affect play. */ }
  }
  return { unlock, update, play }
}
