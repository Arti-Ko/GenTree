import { _electron as electron } from 'playwright'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
const dir = resolve('test-results', 'preview')
mkdirSync(dir, { recursive: true })
const app = await electron.launch({ args: ['.'], env: { ...process.env, GENTREE_TEST_DIR: dir } })
app.process().stderr.on('data', (b) => process.stderr.write(b))
try {
  const pg = await app.firstWindow()
  pg.on('pageerror', (e) => process.stderr.write(String(e)))
  await pg.waitForSelector('.node', { timeout: 22000 }).catch(() => {})
  await pg.waitForTimeout(500)
  process.stdout.write((await pg.locator('body').innerText()).slice(0, 680))
  await pg.screenshot({ path: 'test-results/home.png' })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1150, 735))
  await pg.waitForTimeout(450)
  await pg.screenshot({ path: 'test-results/small.png' })
} finally {
  await app.close()
}
