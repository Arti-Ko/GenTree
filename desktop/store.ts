import {
  existsSync,
  unlinkSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  readdirSync,
} from 'node:fs'
import { join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { v7 as id, validate as uuid } from 'uuid'
import { type Family, type Person, type Draft, type Query, full, normalize, year } from '../src/model'
import { change, isQuery, matches, verify } from './domain'
import { seed } from './seed'

const hash = (s: string) => createHash('sha256').update(s).digest('hex')
type Type = 'person' | 'assertion' | 'relationship' | 'tree' | 'task' | 'history'
type Entry = { type: Type; id: string; rev: string; num: number; sha: string; fingerprint: string }
type Manifest = { generation: string; parent: string | null; entries: Entry[] }
type Decision = { generation: string; parent: string | null; sha: string; tx: string }
const keys = { tree: 'trees', relationship: 'links', task: 'tasks', history: 'changes' } as const
const types = ['person', 'assertion', ...Object.keys(keys)]
function read(file: string) {
  return readFileSync(file, 'utf8')
}
function atomic(file: string, text: string) {
  mkdirSync(dirname(file), { recursive: true })
  const temp = file + '.' + id() + '.tmp'
  writeFileSync(temp, text, { flag: 'wx', flush: true })
  renameSync(temp, file)
}
function valid(id: string) {
  if (!uuid(id)) throw Error('Повреждён идентификатор архива.')
  return id
}
function requireHash(file: string, h: string) {
  const text = read(file)
  if (hash(text) !== h) throw Error('Обнаружено повреждение данных. Запись остановлена.')
  return JSON.parse(text)
}

export class Store {
  family!: Family
  generation = ''
  private manifest?: Manifest
  private db?: DatabaseSync
  private facts = new Map<string, string>()
  private blocked = false
  constructor(
    public dir: string,
    private fault?: (stage: string) => void,
  ) {}
  private file(...path: string[]) {
    return join(this.dir, ...path)
  }
  private manifestFile(gen: string) {
    return this.file('state', 'generations', valid(gen) + '.json')
  }
  private revision(e: Entry) {
    if (!types.includes(e.type)) throw Error('Неизвестная запись.')
    return this.file('versions', e.type, valid(e.id), valid(e.rev) + '.json')
  }
  private pointer() {
    return this.file('state', 'current.json')
  }
  private current(): Decision | undefined {
    if (existsSync(this.pointer())) return JSON.parse(read(this.pointer()))
  }
  private restore(d: Decision) {
    const m: Manifest = requireHash(this.manifestFile(d.generation), d.sha)
    if (m.generation !== d.generation || m.parent !== d.parent) throw Error('Несогласованный манифест.')
    const f: Family = { people: [], links: [], trees: [], tasks: [], changes: [] }
    const personRecords: {
      id: string
      tree: string
      photo?: number
      assertion_ids: string[]
      relationship_ids: string[]
    }[] = []
    const assertions = new Map<string, { subject: string; field: string; value: object }>()
    for (const e of m.entries) {
      const r = requireHash(this.revision(e), e.sha)
      if (
        r.id !== e.id ||
        r.entity_type !== e.type ||
        r.revision.revision_id !== e.rev ||
        r.revision.number !== e.num ||
        hash(JSON.stringify(r.data)) !== e.fingerprint
      )
        throw Error('Несогласованная ревизия.')
      if (e.type === 'assertion') {
        assertions.set(e.id, r.data)
        this.facts.set(r.data.subject + ':' + r.data.field, e.id)
      } else if (e.type === 'person') personRecords.push(r.data)
      else f[keys[e.type]].push(r.data)
    }
    for (const { assertion_ids, relationship_ids, ...person } of personRecords) {
      const actual = f.links.filter((l) => l.a === person.id || l.b === person.id).map((l) => l.id)
      if (JSON.stringify(actual) !== JSON.stringify(relationship_ids))
        throw Error('Повреждены ссылки на родственников.')
      for (const key of assertion_ids) {
        const a = assertions.get(key)
        if (a?.subject !== person.id) throw Error('Отсутствует свидетельство.')
        Object.assign(person, a.value)
      }
      f.people.push(person as Person)
    }
    verify(f)
    return { manifest: m, generation: m.generation, family: f }
  }
  private journalPath(tx: string) {
    return this.file('transactions', valid(tx) + '.json')
  }
  private journal(d: Decision, state: string) {
    atomic(this.journalPath(d.tx), JSON.stringify({ ...d, state }))
  }
  open() {
    const folder = this.file('transactions')
    let current = this.current()
    const aborted = new Set<string>()
    for (const file of existsSync(folder) ? readdirSync(folder) : []) {
      if (!file.endsWith('.json')) continue
      const { state, ...d } = JSON.parse(read(join(folder, file)))
      if (!d.parent && (state === 'prepared' || state === 'aborted'))
        aborted.add(valid(d.generation) + '.json')
      if (state === 'prepared') this.journal(d as Decision, 'aborted')
      else if (state === 'commit_decided') {
        if (current?.generation !== d.generation && (current?.generation ?? null) !== d.parent)
          throw Error('Неоднозначное восстановление. Запись остановлена.')
        this.restore(d as Decision)
        atomic(this.pointer(), JSON.stringify(d))
        this.journal(d as Decision, 'completed')
        current = d as Decision
      }
    }
    if (current) Object.assign(this, this.restore(current))
    else if (
      existsSync(folder) &&
      readdirSync(folder).some(
        (file) => file.endsWith('.json') && JSON.parse(read(join(folder, file))).state === 'completed',
      )
    )
      throw Error('Отсутствует указатель на архив.')
    else if (
      existsSync(this.file('state', 'generations')) &&
      readdirSync(this.file('state', 'generations')).some(
        (file) => file.endsWith('.json') && !aborted.has(file),
      )
    )
      throw Error('Нашлись прежние поколения без указателя. Автосоздание архива остановлено.')
    else this.publish(seed())
    this.index()
    this.blocked = false
    return this.family
  }
  private publish(f: Family) {
    verify(f)
    if ((this.current()?.generation ?? '') !== this.generation) throw Error('Изменилось поколение проекта.')
    const m: Manifest = { generation: id(), parent: this.generation || null, entries: [] }
    const old = new Map(this.manifest?.entries.map((e) => [e.id, e]))
    const created_at = new Date().toISOString()
    const add = (type: Type, key: string, data: object) => {
      const fingerprint = hash(JSON.stringify(data))
      const prev = old.get(key)
      if (prev?.fingerprint === fingerprint) {
        m.entries.push(prev)
        return
      }
      const rev = id(),
        num = (prev?.num || 0) + 1
      const record = JSON.stringify({
        schema_version: '1.0.0',
        entity_type: type,
        id: key,
        revision: {
          revision_id: rev,
          number: num,
          previous_revision_id: prev?.rev ?? null,
          created_at,
          created_by_account_id: null,
        },
        data,
      })
      const entry = { type, id: key, rev, num, sha: hash(record), fingerprint }
      atomic(this.revision(entry), record)
      m.entries.push(entry)
    }
    for (const p of f.people) {
      const {
        id: who,
        tree,
        photo,
        first,
        middle,
        last,
        sex,
        birth,
        until,
        life,
        death,
        source,
        confidence,
        ...other
      } = p
      const fields = {
        name: { first, middle, last, sex },
        birth: { birth, until },
        life: { life, death },
        profile: { ...other, source, confidence },
      }
      const assertion_ids = Object.entries(fields).map(([field, value]) => {
        const key = who + ':' + field
        const fact = this.facts.get(key) || id()
        this.facts.set(key, fact)
        add('assertion', fact, {
          subject: who,
          field,
          value,
          source_note: source,
          confidence,
          status: 'accepted',
        })
        return fact
      })
      const relationship_ids = f.links.filter((l) => l.a === who || l.b === who).map((l) => l.id)
      add('person', who, { id: who, tree, photo, assertion_ids, relationship_ids })
    }
    for (const type of Object.keys(keys) as (keyof typeof keys)[])
      for (const item of f[keys[type]]) add(type, item.id, item)
    const data = JSON.stringify(m)
    atomic(this.manifestFile(m.generation), data)
    const decision = { generation: m.generation, parent: m.parent, tx: id(), sha: hash(data) }
    this.journal(decision, 'prepared')
    this.fault?.('prepared')
    const verified = this.restore(decision)
    this.journal(decision, 'commit_decided')
    this.fault?.('commit_decided')
    atomic(this.pointer(), JSON.stringify(decision))
    Object.assign(this, verified)
    this.fault?.('published')
    this.journal(decision, 'completed')
  }
  save(d: Draft) {
    if (this.blocked) throw Error('Перезапустите приложение для восстановления архива.')
    const fingerprint = hash(JSON.stringify(d))
    const prior = this.family.changes.find((c) => c.command === d.command)
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw Error('Другая команда с тем же номером уже выполнена.')
      return this.family
    }
    const next = change(this.family, d, this.generation)
    next.changes[0].fingerprint = fingerprint
    try {
      this.publish(next)
    } catch (e) {
      this.blocked = true
      this.close()
      throw e
    }
    this.index()
    return this.family
  }
  get indexType() {
    return this.db ? ('SQLite' as const) : ('direct' as const)
  }
  private index() {
    this.close()
    const file = this.file('indexes', 'people.sqlite')
    const tmp = file + '.' + id()
    try {
      mkdirSync(dirname(file), { recursive: true })
      const db = new DatabaseSync(tmp)
      try {
        db.exec(
          'CREATE TABLE people (id TEXT, name TEXT, tree TEXT, life TEXT, start INTEGER, finish INTEGER, exact INTEGER); BEGIN',
        )
        const stmt = db.prepare('INSERT INTO people VALUES(?,?,?,?,?,?,?)')
        for (const p of this.family.people)
          stmt.run(
            p.id,
            normalize(full(p)),
            p.tree,
            p.life,
            year(p.birth) || null,
            year(p.until || p.birth) || null,
            p.until ? 0 : 1,
          )
        db.exec('COMMIT')
      } finally {
        db.close()
      }
      renameSync(tmp, file)
      this.db = new DatabaseSync(file, { readOnly: true })
    } catch {
      this.db = undefined
    } finally {
      if (existsSync(tmp)) unlinkSync(tmp)
    }
  }
  close() {
    this.db?.close()
    this.db = undefined
  }
  search(q: Query) {
    if (!isQuery(q)) throw Error('Проверьте фильтры поиска.')
    if (this.db) {
      const where: string[] = []
      const args: (number | string)[] = []
      const clause = (sql: string, v: string | number) => {
        where.push(sql)
        args.push(v)
      }
      for (const term of normalize(q.q).split(' ')) clause('instr(name, ?) > 0', term)
      if (q.from) clause('finish>=?', q.from)
      if (q.to) clause('start<=?', q.to)
      if (q.life) clause('life=?', q.life)
      if (q.tree) clause('tree=?', q.tree)
      if (q.precise) where.push('exact=1')
      try {
        return this.db
          .prepare('SELECT id FROM people WHERE ' + where.join(' AND '))
          .all(...args)
          .map((r) => String(r.id))
      } catch {
        this.close()
      }
    }
    return this.family.people.filter((p) => matches(p, q)).map((p) => p.id)
  }
}
