// Stateful local streams for presentation and policy replay, never deck shuffling.
import { localId } from './local-id.mjs'

export function localRandom(saved = parseInt(localId().slice(0, 8), 16)) {
  if (!Number.isInteger(saved) || saved < 0 || saved > 0xffffffff) throw new RangeError('Invalid saved random stream')
  let seed = saved
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  return Object.assign(random, { snapshot: () => seed })
}
