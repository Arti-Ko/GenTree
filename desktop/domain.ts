import Ajv from 'ajv/dist/2020'
import { v7 as id, validate as uuid } from 'uuid'
import {
  full,
  graph,
  normalize,
  short,
  year,
  type Details,
  type Draft,
  type Family,
  type Person,
  type Preview,
  type Query,
} from '../src/model'
import { syncTasks } from './seed'

const ajv = new Ajv()
const text = { type: 'string', maxLength: 120 }
const date = { type: 'string', pattern: '^(?:[1-9][0-9]{3}(?:-[0-9]{2}-[0-9]{2})?)?$' }
const fields = {
  first: text,
  last: text,
  middle: text,
  sex: { enum: ['m', 'f', 'u'] },
  birth: date,
  until: date,
  death: date,
  life: { enum: ['alive', 'dead', 'unknown'] },
  place: text,
  profession: text,
  bio: { type: 'string', maxLength: 3000 },
  source: { type: 'string', maxLength: 500 },
  confidence: { type: 'integer', minimum: 1, maximum: 100 },
}
const details = {
  type: 'object',
  properties: fields,
  required: Object.keys(fields),
  additionalProperties: false,
}
const isPerson = ajv.compile({
  ...details,
  properties: { ...fields, id: text, tree: text, photo: { type: 'integer', minimum: 0, maximum: 31 } },
})
const isDraft = ajv.compile({
  type: 'object',
  properties: {
    person: details,
    mode: { enum: ['child', 'parent', 'partner', 'edit', 'separate'] },
    command: text,
    target: text,
    union: text,
    generation: text,
  },
  required: ['person', 'mode', 'command', 'target', 'union', 'generation'],
  additionalProperties: false,
})
export const isQuery = ajv.compile({
  type: 'object',
  properties: {
    q: { type: 'string', maxLength: 256 },
    tree: text,
    from: { type: 'integer' },
    to: { type: 'integer' },
    life: fields.life,
    precise: { type: 'boolean' },
  },
  required: ['q'],
  additionalProperties: false,
})

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message)
}
function end(d: string) {
  return d.length === 4 ? d + '-12-31' : d
}
function validateDetails(p: Details) {
  check(p.first.trim() || p.last.trim(), 'Введите имя или фамилию.')
  check(p.source.trim(), 'Укажите источник сведений.')
  for (const d of [p.birth, p.death, p.until]) {
    if (!d) continue
    if (d.length > 4) {
      const stamp = Date.parse(d)
      check(
        Number.isFinite(stamp) && new Date(stamp).toISOString().startsWith(d),
        'Некорректная дата. Проверьте день и месяц.',
      )
    }
    check(d <= new Date().toISOString().slice(0, 10), 'Указана дата в будущем.')
  }
  check(!p.until || (p.birth && end(p.until) >= p.birth), 'Проверьте границы периода рождения.')
  check(
    !p.death || (p.life === 'dead' && end(p.death) >= p.birth),
    'Дата смерти не может быть раньше рождения. Проверьте статус жизни.',
  )
}
function representative(p: Details) {
  const stamp = (s: string) => Date.parse(s.length === 4 ? s + '-07-02' : s)
  return (stamp(p.birth) + stamp(p.until || p.birth)) / 2
}
function chronology(a: Details, b: Details) {
  check(
    !a.birth || !b.birth || representative(a) < representative(b),
    'Родитель должен родиться раньше ребёнка. Проверьте даты. (DATE_PARENT_AFTER_CHILD)',
  )
}
export function verify(f: Family) {
  const people = new Map(f.people.map((p) => [p.id, p]))
  const trees = new Set(f.trees.map((t) => t.id))
  const links = new Map(f.links.map((l) => [l.id, l]))
  const ids = Object.values(f)
    .flat()
    .map((r) => r.id)
  check(ids.every((v) => uuid(v)) && ids.length === new Set(ids).size, 'Нарушена уникальность записей.')
  for (const p of f.people) {
    check(isPerson(p) && trees.has(p.tree), 'Некорректная карточка в архиве.')
    validateDetails(p)
  }
  for (const t of f.trees) check(people.get(t.center)?.tree === t.id, 'Не найден центр древа.')
  for (const record of [...f.tasks, ...f.changes]) check(people.has(record.who), 'Отсутствует карточка.')
  for (const l of f.links) {
    const a = people.get(l.a),
      b = people.get(l.b)
    check(a && b && a !== b && a.tree === b.tree, 'Ошибка родственной связи.')
    if (l.type === 'marriage') continue
    check(l.type === 'biological_parent', 'Неизвестный тип связи.')
    chronology(a, b)
    if (l.union) {
      const u = links.get(l.union)
      check(
        u?.type === 'marriage' &&
          (u.a === a.id || u.b === a.id) &&
          f.links.some((e) => e.union === u.id && e.b === b.id && e.a === (u.a === a.id ? u.b : u.a)),
        'Отсутствует родительская пара.',
      )
    }
  }
  const { info } = graph(f)
  const visiting = new Set<string>(),
    done = new Set<string>()
  function visit(p: Person) {
    if (done.has(p.id)) return
    check(!visiting.has(p.id), 'Обнаружен цикл родства.')
    visiting.add(p.id)
    const parents = info[p.id].parents
    check(parents.length <= 2 && new Set(parents).size === parents.length, 'Проверьте состав родителей.')
    parents.forEach(visit)
    visiting.delete(p.id)
    done.add(p.id)
  }
  f.people.forEach(visit)
}
export function preview(f: Family, d: Draft, generation: string): Preview {
  check(isDraft(d) && uuid(d.command), 'Проверьте формат полей и укажите уверенность от 1 до 100%.')
  check(d.generation === generation, 'Архив изменился. Откройте форму заново.')
  const p = d.person
  validateDetails(p)
  const { person, info, traverse } = graph(f)
  const target = person(d.target)
  const notes: string[] = [],
    effects: string[] = []
  const checkAncestors = (q: Person) => {
    for (const id of traverse(q.id, 'parents')) chronology(person(id), p)
  }
  const checkDescendants = (q: Person) => {
    for (const id of traverse(q.id, 'kids')) chronology(p, person(id))
  }
  if (d.mode !== 'separate') check(target, 'Карточка не найдена.')
  if (d.mode === 'edit') {
    info[target.id].parents.forEach(checkAncestors)
    info[target.id].kids.forEach(checkDescendants)
    effects.push('Обновится карточка «' + short(target) + '». Прежняя версия останется в архиве.')
  }
  if (d.mode === 'separate') effects.push('Появится отдельное древо и задача на добавление связи.')
  if (d.mode === 'partner') effects.push('Новый брак с ' + short(target))
  if (d.mode === 'parent') {
    check(info[target.id].parents.length < 2, 'Уже указаны два биологических родителя.')
    checkDescendants(target)
    effects.push('Новый родитель для ' + short(target))
  }
  if (d.mode === 'child') {
    const unions = info[target.id].unions
    const u = unions.find((l) => l.id === d.union)
    check(u || (!d.union && !unions.length), 'Выберите существующий союз.')
    const parents = u ? [person(u.a), person(u.b)] : [target]
    for (const q of parents) {
      checkAncestors(q)
      if (q.birth && p.birth && year(p.birth) - year(q.birth) < 14)
        notes.push('Маленькая разница в возрасте с ' + short(q))
    }
    effects.push('Родители · ' + parents.map(short).join(' и '))
  }
  if (!p.birth) notes.push('Без даты рождения положение будет приблизительным.')
  const duplicates = f.people.filter(
    (q) =>
      !(d.mode === 'edit' && q.id === target.id) &&
      normalize(short(q)) === normalize(short(p)) &&
      (!p.middle || !q.middle || normalize(p.middle) === normalize(q.middle)) &&
      (!p.birth || !q.birth || (p.birth <= end(q.until || q.birth) && q.birth <= end(p.until || p.birth))),
  )
  return { duplicates, notes, effects }
}
export function change(f: Family, d: Draft, generation: string) {
  preview(f, d, generation)
  const next = structuredClone(f)
  const target = next.people.find((p) => p.id === d.target)
  const p: Person = {
    ...d.person,
    tree: d.mode === 'separate' ? id() : target!.tree,
    id: d.mode === 'edit' ? d.target : id(),
  }
  if (d.mode === 'edit') Object.assign(target!, d.person)
  else next.people.push(p)
  if (d.mode === 'separate') next.trees.push({ id: p.tree, name: short(p), center: p.id })
  if (d.mode === 'partner') next.links.push({ type: 'marriage', id: id(), a: d.target, b: p.id })
  if (d.mode === 'parent') next.links.push({ type: 'biological_parent', id: id(), a: p.id, b: d.target })
  if (d.mode === 'child') {
    const u = next.links.find((l) => l.id === d.union)
    for (const a of u ? [u.a, u.b] : [d.target])
      next.links.push({ type: 'biological_parent', id: id(), a, b: p.id, ...(u ? { union: u.id } : {}) })
  }
  const label = {
    separate: 'Новое древо',
    child: 'Добавлен ребёнок',
    parent: 'Добавлен родитель',
    partner: 'Добавлен супруг',
    edit: 'Изменена карточка',
  }
  next.changes.unshift({
    id: id(),
    at: new Date().toISOString(),
    text: label[d.mode] + ' · ' + full(p),
    who: p.id,
    command: d.command,
  })
  syncTasks(next)
  verify(next)
  return next
}

export function matches(p: Person, q: Query) {
  return (
    normalize(q.q)
      .split(' ')
      .every((s) => normalize(full(p)).includes(s)) &&
    (!q.life || q.life === p.life) &&
    (!q.tree || q.tree === p.tree) &&
    (!q.precise || !p.until) &&
    ((!q.from && !q.to) ||
      (!!p.birth && year(p.until || p.birth) >= (q.from || 0) && year(p.birth) <= (q.to || 9999)))
  )
}
