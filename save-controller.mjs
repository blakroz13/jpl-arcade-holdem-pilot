import { openArcadeStorage } from './arcade-storage.mjs'
import { abandonedReceipt, completedReceipt, makeCheckpoint, newMatchRecord, validPreferences, validateCheckpoint } from './checkpoint.mjs'

export function createSaveController({ scope, open = openArcadeStorage, now = Date.now }) {
  let store, current, record
  let preferences = validPreferences()

  const expected = () => ({
    epoch: current.epoch, present: current.active !== null,
    id: current.active?.id, revision: current.active?.revision
  })

  async function reload() {
    store ??= await open({ scope })
    current = await store.load()
    preferences = validPreferences(current.preferences)
    return current.active
  }

  return {
    reload,
    get preferences() { return preferences },
    get active() { return current?.active ?? null },
    readReceipts() {
      if (!store) throw new Error('Local Arcade records are unavailable.')
      return store.readReceipts()
    },
    async prefer(value) {
      if (!store) return
      preferences = validPreferences(value)
      await store.savePreferences(current.epoch, preferences)
    },
    start(identity) {
      if (!store) throw new Error('Arcade storage is unavailable.')
      record = newMatchRecord(identity)
    },
    resume() {
      const saved = current?.active
      if (!saved) throw new Error('No saved Arcade match is available.')
      const restored = validateCheckpoint(saved)
      record = {
        id: saved.id, version: saved.version, rulesVersion: saved.rulesVersion, variant: restored.identity.variant, blindVersion: saved.blindVersion,
        humanId: saved.humanId, opponentId: saved.opponentId, difficulty: saved.difficulty,
        profile: saved.profile, profileVersion: saved.profileVersion
      }
      return { ...restored, saved }
    },
    async save(payload) {
      const draft = makeCheckpoint(record, payload, Math.max(payload.started, now()))
      const checkpoint = await store.commit(expected(), draft, completedReceipt)
      current = { ...current, active: checkpoint }
      return checkpoint
    },
    async retire({ preserve = false } = {}) {
      if (!current || current.active === null) return
      const receipt = preserve ? undefined : abandonedReceipt(current.active, now())
      await store.retire(expected(), { receipt, preserve })
      current = { ...current, active: null }
    },
    async reset(word) {
      store ??= await open({ scope })
      const epoch = await store.reset(word)
      current = { epoch, active: null }
      preferences = validPreferences()
    }
  }
}
