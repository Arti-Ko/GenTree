import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { Store } from './store'
import { preview } from './domain'
import type { Draft, Query, Layout } from '../src/model'

const store = new Store(process.argv[2])
let cached: { generation: string; positions: Promise<Layout> } | undefined
function compute(generation: string) {
  return new Promise<Layout>((resolve, reject) => {
    const worker = new Worker(join(__dirname, 'layout-worker.cjs'))
    worker.once('message', (data) => {
      void worker.terminate()
      if (data.generation !== store.generation) reject(Error('Архив изменился. Обновите древо.'))
      else resolve(data.positions)
    })
    worker.once('error', reject)
    worker.postMessage({ family: store.family, generation })
  })
}
async function handle(method: string, input: unknown) {
  const start = performance.now()
  if (!store.family) store.open()
  if (method === 'search') return store.search(input as Query)
  if (method === 'preview') return preview(store.family, input as Draft, store.generation)
  if (method === 'save') store.save(input as Draft)
  const generation = store.generation
  if (cached?.generation !== generation) cached = { generation, positions: compute(generation) }
  try {
    const positions = await cached.positions
    if (store.generation !== generation) throw Error('Архив изменился.')
    return {
      ...store.family,
      generation,
      positions,
      index: store.indexType,
      elapsed: Math.round(performance.now() - start),
    }
  } catch (err) {
    if (cached?.generation === generation) cached = undefined
    throw err
  }
}
process.parentPort.on('message', ({ data: { id, method, input } }) => {
  handle(method, input)
    .then((result) => process.parentPort.postMessage({ id, result }))
    .catch((e) => process.parentPort.postMessage({ id, error: String(e.message) }))
})
