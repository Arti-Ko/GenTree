import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

assert.equal(process.platform, 'win32', 'This test launches the Windows portable executable.')
const exe = resolve('release/windows/GenTree-Windows-x64.exe')
assert(existsSync(exe))
const profile = mkdtempSync(join(tmpdir(), 'gentree-win-'))
mkdirSync('test-results', { recursive: true })

async function freePort() {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}

async function checkLaunch(run) {
  const port = await freePort()
  const url = 'http://127.0.0.1:' + port
  const child = spawn(exe, ['--user-data-dir=' + profile, '--remote-debugging-port=' + port], {
    stdio: 'inherit',
  })
  const exited = once(child, 'exit')
  let browser, page
  try {
    const deadline = Date.now() + 90000
    while (true) {
      assert.equal(child.exitCode, null, 'Portable closed before creating a window')
      assert(Date.now() < deadline, 'Timed out waiting for portable')
      try {
        const targets = await (await fetch(url + '/json/list')).json()
        if (targets.some((t) => t.type === 'page' && t.url.startsWith('file:'))) break
      } catch (error) {
        if (error.cause?.code !== 'ECONNREFUSED' && error.cause?.code !== 'ECONNRESET') throw error
      }
      await delay(400)
    }
    browser = await chromium.connectOverCDP(url)
    page = browser
      .contexts()[0]
      .pages()
      .find((p) => p.url().startsWith('file:'))
    assert(page)
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.locator('.node.chosen').waitFor({ timeout: 90000 })
    const state = await page.evaluate(() => window.archive.open())
    assert.equal(state.index, 'SQLite')
    assert.equal(state.people.length, 154)
    assert.equal(state.trees.length, 4)
    assert.equal(state.links.length, 250)
    assert.equal(Object.keys(state.positions).length, 154)
    assert.equal(state.people.filter((p) => p.tree === state.trees[0].id).length, 133)
    assert.equal(
      await page.evaluate(
        async () => (await window.archive.search({ q: 'Игорь Алексеевич Ветров' })).length,
      ),
      1,
    )
    const images = await page.evaluate(async () =>
      Promise.all(
        ['archive.png', 'portraits.png'].map(async (url) => {
          const img = new Image()
          img.src = url
          await img.decode()
          return img.naturalWidth
        }),
      ),
    )
    assert(images.every((n) => n >= 1000))
    await page.getByRole('button', { name: 'Показать всё древо' }).click()
    await page.waitForFunction(() => document.querySelectorAll('.node').length === 133)
    await page.getByRole('button', { name: 'К центральному человеку' }).click()
    await page.waitForTimeout(700)
    await page.screenshot({ path: 'test-results/windows-' + run + '.png' })
    assert.deepEqual(errors, [])
    process.stdout.write(
      'Portable launch ' +
        run +
        ' OK, ' +
        state.people.length +
        ' people, ' +
        state.links.length +
        ' links, ' +
        state.index +
        ', generation ' +
        state.generation +
        '\n',
    )
    return state.generation
  } catch (e) {
    if (page && !page.isClosed()) {
      process.stderr.write((await page.locator('body').innerText()).slice(0, 500) + '\n')
      await page.screenshot({ path: 'test-results/windows-failure.png' })
    }
    throw e
  } finally {
    if (page && !page.isClosed()) await page.close()
    if (browser) await browser.close()
    const stopped = await Promise.race([exited, delay(15000, null, { ref: false })])
    if (!stopped) {
      child.kill()
      throw Error('Portable did not exit cleanly')
    }
    assert.equal(stopped[0], 0)
  }
}

try {
  const first = await checkLaunch(1)
  const second = await checkLaunch(2)
  assert.equal(first, second, 'The second launch must reuse the local archive')
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 })
}
