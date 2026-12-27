export type Life = 'alive' | 'dead' | 'unknown'
export type Sex = 'm' | 'f' | 'u'
export type Details = {
  first: string
  last: string
  middle: string
  sex: Sex
  birth: string
  until: string
  life: Life
  death: string
  place: string
  profession: string
  bio: string
  source: string
  confidence: number
}
export type Person = Details & { id: string; tree: string; photo?: number }
export type Link = {
  id: string
  a: string
  b: string
  type: 'marriage' | 'biological_parent'
  union?: string
}
export type Tree = { id: string; name: string; center: string }
export type Change = {
  id: string
  at: string
  text: string
  who: string
  command: string
  fingerprint?: string
}
export type Task = { id: string; who: string; title: string }
export type Family = { people: Person[]; links: Link[]; trees: Tree[]; changes: Change[]; tasks: Task[] }
export type Point = { x: number; y: number; z: number; inferred: boolean }
export type Layout = Record<string, Point>
export type Snapshot = Family & {
  generation: string
  positions: Layout
  index: 'SQLite' | 'direct'
  elapsed: number
}
export type Mode = 'separate' | 'child' | 'parent' | 'partner' | 'edit'
export type Draft = {
  mode: Mode
  person: Details
  target: string
  union: string
  command: string
  generation: string
}
export type Preview = { duplicates: Person[]; notes: string[]; effects: string[] }
export type Query = { q: string; tree?: string; from?: number; to?: number; life?: Life; precise?: boolean }
export interface Bridge {
  open(): Promise<Snapshot>
  search(q: Query): Promise<string[]>
  preview(d: Draft): Promise<Preview>
  save(d: Draft): Promise<Snapshot>
  folder(): Promise<void>
}
declare global {
  interface Window {
    archive: Bridge
  }
}
export const full = (p: Details) => [p.last, p.first, p.middle].filter(Boolean).join(' ')
export const short = (p: Details) => p.first + ' ' + p.last
export const normalize = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim().replace(/\s+/g, ' ')
export const year = (date: string) => Number(date.slice(0, 4))
export const dateLabel = (date: string) =>
  date.length < 5
    ? date || 'Неизвестно'
    : new Date(date + 'T00:00:00Z')
        .toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
        .replace(' г.', '')
export function lifespan(p: Details) {
  const b = p.until ? '≈ ' + Math.round((year(p.birth) + year(p.until)) / 2) : p.birth.slice(0, 4) || '?'
  if (p.life === 'dead') return b + ' — ' + (p.death.slice(0, 4) || '?')
  if (!p.birth) return 'Дата неизвестна'
  return 'р. ' + b
}
export function plural(n: number, forms: string[]) {
  const m = n % 10
  return n + ' ' + forms[n % 100 >= 11 && n % 100 <= 14 ? 2 : m === 1 ? 0 : m >= 2 && m <= 4 ? 1 : 2]
}
export const peopleCount = (n: number) => plural(n, ['человек', 'человека', 'человек'])
export function graph(f: Pick<Family, 'people' | 'links'>) {
  const people = new Map(f.people.map((p) => [p.id, p]))
  const person = (id: string) => people.get(id)!
  const info = Object.fromEntries(
    f.people.map((p) => [
      p.id,
      { parents: [] as Person[], kids: [] as Person[], partners: [] as Person[], unions: [] as Link[] },
    ]),
  )
  for (const l of f.links) {
    const a = info[l.a],
      b = info[l.b]
    if (l.type === 'marriage') {
      a.partners.push(person(l.b))
      b.partners.push(person(l.a))
      a.unions.push(l)
      b.unions.push(l)
    } else {
      a.kids.push(person(l.b))
      b.parents.push(person(l.a))
    }
  }
  const siblings = (id: string) =>
    [...new Set(info[id].parents.flatMap((p) => info[p.id].kids))].filter((p) => p.id !== id)
  const byDate = (a: Person, b: Person) => (a.birth || '9999').localeCompare(b.birth || '9999')
  for (const item of Object.values(info)) {
    item.kids.sort(byDate)
    item.parents.sort(byDate)
  }
  function traverse(id: string, key: 'parents' | 'kids') {
    const seen = new Set([id])
    for (const k of seen) for (const p of info[k][key]) seen.add(p.id)
    return seen
  }
  return { person, info, siblings, traverse }
}
export type Graph = ReturnType<typeof graph>
