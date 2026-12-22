import { localId } from './local-id.mjs'

export const storageVersion = 1
export const stores = Object.freeze(['checkpoints', 'preferences', 'completed', 'abandoned', 'metadata', 'recovery'])

const slot = 'active'
const initialEpoch = 'initial'

export class StorageConflict extends Error {
  constructor() { super('Another tab changed this Arcade save. Reload the latest checkpoint before playing.'); this.name = 'StorageConflict' }
}

function request(value) {
  return new Promise((resolve, reject) => {
    value.onsuccess = () => resolve(value.result)
    value.onerror = () => reject(value.error)
  })
}

function completed(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve
    transaction.onabort = () => reject(transaction.error ?? new Error('Arcade storage transaction was interrupted.'))
  })
}

export function openArcadeStorage({ indexedDB = globalThis.indexedDB, scope = 'game' } = {}) {
  if (!indexedDB) return Promise.reject(new Error('This browser has disabled IndexedDB.'))
  if (!['game', 'review'].includes(scope)) return Promise.reject(new RangeError('Unknown Arcade storage scope.'))
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(`jpl-arcade-holdem-${scope}`, storageVersion)
    opening.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion === 0) for (const name of stores) opening.result.createObjectStore(name)
    }
    opening.onblocked = () => reject(new Error('Close other Arcade tabs to allow the local storage upgrade.'))
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => {
      const database = opening.result
      database.onversionchange = () => database.close()
      resolve(createStore(database))
    }
  })
}

function createStore(database) {
  async function transact(names, mode, work) {
    const tx = database.transaction(names, mode)
    const done = completed(tx)
    done.catch(() => {}) // Observe abort even if a request failed first.
    const get = name => tx.objectStore(name)
    try {
      const value = await work(get)
      await done
      return value
    } catch (error) {
      try { tx.abort() } catch { /* Already closed or aborted. */ }
      await done.catch(() => {})
      throw error
    }
  }

  async function state(get) {
    const [metadata, active] = await Promise.all([
      request(get('metadata').get('generation')),
      request(get('checkpoints').get(slot))
    ])
    return { epoch: metadata?.epoch ?? initialEpoch, active: active ?? null }
  }

  function assertCurrent(current, expected) {
    if ((current.active !== null) !== (expected.present ?? expected.id !== undefined) ||
        current.epoch !== expected.epoch || current.active?.id !== expected.id ||
        current.active?.revision !== expected.revision) throw new StorageConflict()
  }

  return {
    load: () => transact(['metadata', 'checkpoints', 'preferences'], 'readonly', async get => {
      const current = await state(get)
      return { ...current, preferences: await request(get('preferences').get('settings')) }
    }),
    readReceipts() {
      return transact(['completed', 'abandoned'], 'readonly', async get => {
        const entries = async name => {
          const store = get(name)
          const [keys, values] = await Promise.all([request(store.getAllKeys()), request(store.getAll())])
          return keys.map((key, index) => ({ key, value: values[index] }))
        }
        const [completed, abandoned] = await Promise.all([entries('completed'), entries('abandoned')])
        return { completed, abandoned }
      })
    },
    savePreferences(epoch, value) {
      return transact(['metadata', 'preferences'], 'readwrite', async get => {
        const metadata = await request(get('metadata').get('generation'))
        if ((metadata?.epoch ?? initialEpoch) !== epoch) throw new StorageConflict()
        await request(get('preferences').put(value, 'settings'))
      })
    },
    commit(expected, draft, receiptFor) {
      return transact(['metadata', 'checkpoints', 'completed'], 'readwrite', async get => {
        const current = await state(get)
        assertCurrent(current, expected)
        const same = current.active?.id === draft.id
        if ((same && current.active.terminal) || (!same && current.active !== null && !current.active.terminal)) {
          throw new StorageConflict()
        }
        const checkpoint = { ...draft, revision: same ? current.active.revision + 1 : 1 }
        if (!same && await request(get('completed').getKey(checkpoint.id)) !== undefined) throw new StorageConflict()
        if (checkpoint.terminal) await request(get('completed').add(receiptFor(checkpoint), checkpoint.id))
        await request(get('checkpoints').put(checkpoint, slot))
        return checkpoint
      })
    },
    retire(expected, { receipt, preserve = false } = {}) {
      return transact(['metadata', 'checkpoints', 'abandoned', 'recovery'], 'readwrite', async get => {
        const current = await state(get)
        assertCurrent(current, expected)
        if (current.active === null || (receipt && (current.active.terminal || receipt.matchId !== current.active.id))) {
          throw new StorageConflict()
        }
        if (preserve) await request(get('recovery').add(current.active, localId()))
        if (receipt) await request(get('abandoned').add(receipt, receipt.matchId))
        await request(get('checkpoints').delete(slot))
      })
    },
    reset(confirmation) {
      if (confirmation !== 'RESET') return Promise.reject(new Error('Type RESET to clear local Arcade data.'))
      return transact(stores, 'readwrite', async get => {
        const epoch = localId()
        for (const name of stores) await request(get(name).clear())
        await request(get('metadata').put({ version: storageVersion, epoch }, 'generation'))
        return epoch
      })
    },
    close: () => database.close()
  }
}
