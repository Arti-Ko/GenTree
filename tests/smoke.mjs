import { _electron as electron } from 'playwright'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const dir = mkdtempSync(join(tmpdir(), 'gentree-e2e-'))
mkdirSync('test-results', { recursive: true })
const errors = []
let app
async function launch() {
  app = await electron.launch({ args: ['.'], env: { ...process.env, GENTREE_TEST_DIR: dir } })
  const pg = await app.firstWindow()
  pg.on('pageerror', (e) => errors.push(String(e)))
  pg.setDefaultTimeout(12000)
  await pg.locator('.node.chosen').waitFor({ timeout: 30000 })
  return pg
}
try {
  const pg = await launch()
  const button = (name) => pg.getByRole('button', { name, exact: true })
  const search = pg.getByPlaceholder('Найти человека')
  const snap = async (name) => {
    await pg.waitForTimeout(470)
    await pg.screenshot({ path: 'test-results/' + name + '.png' })
  }
  await snap('home')
  const initial = await pg.evaluate(() => window.archive.open())
  assert(initial.people.length >= 150)
  assert.equal(initial.index, 'SQLite')
  const scene = pg.locator('.scene')
  const canvas = pg.locator('canvas.space')
  assert(await canvas.evaluate((el) => !!el.getContext('webgl2')))
  const matrix = () =>
    pg
      .locator('.axes line')
      .evaluateAll((lines) => lines.map((l) => l.getAttribute('x2') + ',' + l.getAttribute('y2')).join(';'))
  const start = await matrix()
  const box = await scene.boundingBox()
  const drag = async (dx, dy, button = 'left') => {
    await pg.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.55)
    await pg.mouse.down({ button })
    await pg.mouse.move(box.x + box.width * 0.5 + dx, box.y + box.height * 0.55 + dy, { steps: 10 })
    await pg.mouse.up({ button })
  }
  await drag(176, 145)
  const orbit = await matrix()
  assert.notEqual(start, orbit)
  await snap('orbit')
  await pg.keyboard.down('Shift')
  await drag(90, 0)
  await pg.keyboard.up('Shift')
  assert.notEqual(await matrix(), orbit)
  const before = await pg.locator('.node.chosen').boundingBox()
  await drag(50, 25, 'right')
  const after = await pg.locator('.node.chosen').boundingBox()
  assert(Math.abs(after.x - before.x) > 15)
  await button('Сбросить камеру').click()
  await pg.waitForTimeout(470)
  assert.equal(await matrix(), start)
  await button('Повернуть вправо').click()
  await snap('rotate')
  await button('Приблизить').click()
  assert.equal((await pg.evaluate(() => window.archive.open())).generation, initial.generation)
  await button('Сбросить камеру').click()
  await button('Показать всё древо').click()
  await snap('overview')
  assert((await pg.locator('.node').count()) > 120)
  await button('К центральному человеку').click()
  await button('Лес').click()
  await snap('forest')
  assert.equal(await pg.locator('.treecard').count(), 4)
  await button('Люди').click()
  await pg.getByPlaceholder('Имя или фамилия').fill('Ветрова Мария')
  await pg.waitForTimeout(300)
  await snap('people')
  await button('Задачи').click()
  await pg.locator('.table .person-row').first().click()
  await search.fill('Мария Петровна Ветрова')
  await search.press('Enter')
  await pg.locator('.profile h2', { hasText: 'Мария Ветрова' }).waitFor()
  await pg.getByText('Добавить родственника').click()
  await button('Добавить ребёнка').click()
  const dialog = pg.locator('dialog')
  await dialog.getByLabel('Имя', { exact: true }).fill('Анна')
  await dialog.getByLabel('Отчество').fill('Алексеевна')
  await dialog.getByLabel('Дата рождения').fill('1930')
  await dialog.locator('select').nth(1).selectOption('f')
  await dialog.locator('select').nth(2).selectOption('alive')
  await dialog.getByLabel('Уверенность').fill('95')
  await button('Проверить').click()
  await dialog.getByText(/DATE_PARENT/).waitFor()
  await dialog.getByLabel('Дата рождения').fill('1981-03-03')
  await snap('form')
  await button('Проверить').click()
  await button('Сохранить').click()
  await pg.locator('.profile h2', { hasText: 'Анна Ветрова' }).waitFor()
  await snap('child')
  const updated = await pg.evaluate(() => window.archive.open())
  assert.equal(updated.people.length, initial.people.length + 1)
  assert.equal(updated.links.length, initial.links.length + 2)
  await button('Редактировать').click()
  await dialog.getByLabel('Профессия').fill('Художник')
  await button('Проверить').click()
  await button('Сохранить').click()
  await pg.locator('.fact', { hasText: 'Художник' }).waitFor()
  await button('Добавить').click()
  await button('Нового человека').click()
  await dialog.getByLabel('Имя', { exact: true }).fill('Иван')
  await dialog.getByLabel('Уверенность').fill('95')
  await button('Проверить').click()
  await button('Сохранить').click()
  await pg.locator('.profile h2', { hasText: 'Иван' }).waitFor()
  await app.close()
  const pg2 = await launch()
  const state = await pg2.evaluate(() => window.archive.open())
  assert.equal(state.trees.length, 5)
  assert.equal(state.people.length, initial.people.length + 2)
  assert.equal(state.people.find((p) => p.id === updated.changes[0].who).profession, 'Художник')
  assert.deepEqual(errors, [])
  process.stdout.write(
    'OK · ' +
      initial.people.length +
      ' people · ' +
      initial.links.length +
      ' links · camera · overview · forest · search · validation · add · edit · new tree · reopen\n',
  )
} catch (e) {
  const pg = app?.windows()[0]
  if (pg) await pg.screenshot({ path: 'test-results/failure.png' })
  process.stderr.write(errors.join('\n'))
  throw e
} finally {
  if (app) await app.close()
  rmSync(dir, { recursive: true, force: true })
}
