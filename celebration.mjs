export function createCelebrations({ burst, clear, reduced }) {
  let lastHand = 0
  return {
    render(view) {
      if (!view?.result || view.completedHands <= lastHand) return
      lastHand = view.completedHands
      if (reduced()) return
      const matchWin = view.phase === 'complete' && view.winner === 0
      const showdownWin = view.result.reason === 'showdown' &&
        view.result.winners.length === 1 && view.result.winners[0] === 0
      if (matchWin || showdownWin) burst(matchWin ? 'match' : 'showdown')
    },
    reset(seenHand = 0) {
      lastHand = seenHand
      clear()
    }
  }
}

export function createFireworks(layer, makeParticle = () => document.createElement('span')) {
  let active = []
  function clear() {
    for (const { node, effect } of active) {
      effect.cancel()
      node.remove()
    }
    active = []
  }

  function burst(kind) {
    clear()
    const count = kind === 'match' ? 30 : 16
    for (let index = 0; index < count; index += 1) {
      const node = makeParticle()
      const side = index % 2 === 0 ? 1 : -1
      node.className = `spark ${side === 1 ? 'left' : 'right'} tone-${index % 3}`
      layer.append(node)
      const angle = (index * 2.39996) % (Math.PI * 2)
      const distance = 30 + index % 7 * 10
      const x = Math.round(Math.cos(angle) * distance)
      const y = Math.round(Math.sin(angle) * distance)
      const effect = node.animate([
        { transform: 'translate(0, 0) scale(.3)', opacity: 0 },
        { opacity: 1, offset: .14 },
        { transform: `translate(${x}px, ${y}px) scale(.15)`, opacity: 0 }
      ], { duration: kind === 'match' ? 950 : 630, delay: index % 5 * 35 })
      const particle = { node, effect }
      active.push(particle)
      const remove = () => {
        node.remove()
        active = active.filter(entry => entry !== particle)
      }
      effect.finished.then(remove, remove)
    }
  }
  return { burst, clear }
}
