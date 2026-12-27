import { parentPort } from 'node:worker_threads'
import { layout } from './layout'
parentPort!.on('message', ({ family, generation }) =>
  parentPort!.postMessage({ positions: layout(family), generation }),
)
