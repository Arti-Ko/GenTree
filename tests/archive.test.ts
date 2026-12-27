import { it, expect, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { v7 } from 'uuid'
import { Store } from '../desktop/store'
import { layout } from '../desktop/layout'
import { seed } from '../desktop/seed'
import { change, verify } from '../desktop/domain'
import { graph, type Family, type Draft } from '../src/model'
const dirs: string[] = []
function temp() {
  const dir = mkdtempSync(join(tmpdir(), 'gentree-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})
function child(f: Family, generation: string, index = 2, birth = '1981-03-03'): Draft {
  const target = f.people[index].id
  return {
    generation,
    command: v7(),
    mode: 'child',
    target,
    union: graph(f).info[target].unions[0].id,
    person: {
      first: 'Анна',
      last: 'Ветрова',
      middle: 'Алексеевна',
      sex: 'f',
      birth,
      until: '',
      death: '',
      life: 'alive',
      place: '',
      bio: '',
      profession: '',
      source: 'Семейный альбом',
      confidence: 95,
    },
  }
}
function checkLayout(f: Family) {
  const pos = layout(f)
  const g = graph(f)
  for (const [i, p] of f.people.entries()) {
    const a = pos[p.id]
    for (const q of f.people.slice(i + 1)) {
      const b = pos[q.id]
      if (Math.abs(a.y - b.y) < 80) expect(Math.abs(a.x - b.x)).toBeGreaterThan(195)
    }
    const { kids } = g.info[p.id]
    for (const [j, kid] of kids.entries()) {
      expect(pos[kid.id].y).toBeGreaterThan(a.y)
      if (j) expect(pos[kid.id].x).toBeGreaterThan(pos[kids[j - 1].id].x)
    }
  }
}
it('проверяет большую семью, геометрию и порядок добавленных детей', () => {
  const f = seed()
  verify(f)
  expect(f.people.length).toBeGreaterThan(150)
  checkLayout(f)
  checkLayout(change(f, child(f, 'g'), 'g'))
  checkLayout(change(f, child(f, 'g', 2, ''), 'g'))
  checkLayout(
    change(
      f,
      child(
        f,
        'g',
        f.people.findIndex((p) => p.photo === 18),
        '1888',
      ),
      'g',
    ),
  )
})
it('блокирует ошибочную хронологию и старую команду', () => {
  const f = seed()
  expect(() => change(f, child(f, 'g', 2, '1930'), 'g')).toThrow(/DATE_PARENT/)
  expect(() => change(f, child(f, 'g', 2, '1953'), 'g')).toThrow(/DATE_PARENT/)
  const unknown = f.people.find((p) => p.photo === 21)!
  expect(() =>
    change(f, { ...child(f, 'g', 2, '1970'), target: unknown.id, mode: 'parent', union: '' }, 'g'),
  ).toThrow(/DATE_PARENT/)
  expect(() => change(f, child(f, 'g'), 'h')).toThrow(/изменился/)
})
it('сохраняет семью, выполняет поиск и пересобирает испорченный индекс', () => {
  const dir = temp(),
    s = new Store(dir),
    f = s.open()
  expect(s.indexType).toBe('SQLite')
  const d = child(f, s.generation)
  const count = s.save(d).people.length
  expect(s.save(d).people.length).toBe(count)
  expect(() => s.save({ ...d, person: { ...d.person, first: 'Татьяна' } })).toThrow(/команда/)
  expect(s.search({ q: 'мАрия Ветрова' })).toContain(f.people[3].id)
  expect(s.search({ q: '', from: 1901, to: 1903 })).toContain(f.people.find((p) => p.until)!.id)
  s.close()
  writeFileSync(join(dir, 'indexes', 'people.sqlite'), 'corrupt')
  const r = new Store(dir)
  r.open()
  expect(r.indexType).toBe('SQLite')
  expect(r.search({ q: 'анна Ветрова алексеевна' })).toHaveLength(1)
  expect(r.family.links.length).toBe(f.links.length + 2)
  r.close()
})
for (const stage of ['prepared', 'commit_decided', 'published'])
  it('восстановление после ' + stage, () => {
    const dir = temp()
    let armed = false
    const s = new Store(dir, (phase) => {
      if (armed && phase === stage) throw Error('fault')
    })
    const f = s.open(),
      d = child(f, s.generation)
    armed = true
    expect(() => s.save(d)).toThrow(/fault/)
    expect(s.family.people.length).toBe(f.people.length + (stage === 'published' ? 1 : 0))
    s.close()
    const r = new Store(dir)
    expect(r.open().people.length).toBe(f.people.length + (stage === 'prepared' ? 0 : 1))
    expect(r.save(d).people.length).toBe(f.people.length + 1)
    r.close()
  })

it('повторяет прерванное первое открытие из отменённого состояния', () => {
  const dir = temp()
  const first = new Store(dir, (phase) => {
    if (phase === 'prepared') throw Error('fault')
  })
  expect(() => first.open()).toThrow(/fault/)
  const second = new Store(dir)
  expect(second.open().people.length).toBe(154)
  second.close()
}, 60000)
