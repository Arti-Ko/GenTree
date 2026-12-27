import { createRoot } from 'react-dom/client'
import { useState, useMemo, useRef, useEffect, type ReactNode } from 'react'
import {
  Network,
  Trees,
  UsersRound,
  ListTodo,
  History,
  Settings2,
  Plus,
  Search,
  ChevronDown,
  ChevronRight,
  PanelRight,
  Check,
  X,
  Pencil,
  CalendarDays,
  MapPin,
  BriefcaseBusiness,
  BookOpen,
  UserRoundPlus,
  UserRound,
  Heart,
  TreeDeciduous,
  FolderOpen,
  CircleHelp,
  HardDrive,
  ArrowUpRight,
  ChevronLeft,
  MousePointer2,
  Clock3,
  ScrollText,
  CheckCircle2,
  FileQuestion,
  Info,
  SlidersHorizontal,
  TreePine,
} from 'lucide-react'
import {
  graph,
  full,
  short,
  dateLabel,
  lifespan,
  peopleCount,
  plural,
  year,
  type Graph,
  type Snapshot,
  type Person,
  type Mode,
  type Query,
  type Life,
} from './model'
import { Logo, Avatar, Icon, PersonRow, Gender, errorText } from './shared'
import Scene from './Scene'
import Editor from './Editor'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './style.css'

const isMac = navigator.platform.includes('Mac')
const searchShortcut = isMac ? '⌘ K' : 'Ctrl + K'
const nav = [
  ['Древо', Network],
  ['Лес', Trees],
  ['Люди', UsersRound],
  ['Задачи', ListTodo],
  ['История', History],
] as const
const lifeLabels = { alive: 'Живые', dead: 'Умершие', unknown: 'Неизвестно' }
function useSearch(query: Query, db: Snapshot) {
  const [result, set] = useState<string[]>([])
  const [error, fail] = useState('')
  useEffect(() => {
    let active = true
    const timer = setTimeout(
      () =>
        window.archive
          .search(query)
          .then((ids) => {
            if (active) {
              set(ids)
              fail('')
            }
          })
          .catch((e) => {
            if (active) fail(errorText(e))
          }),
      65,
    )
    return () => {
      clearTimeout(timer)
      active = false
    }
  }, [JSON.stringify(query), db])
  return { result, error }
}
function age(p: Person) {
  if (!p.birth || p.until || p.life !== 'alive' || p.birth.length < 5) return ''
  const now = new Date()
  const a =
    now.getFullYear() -
    year(p.birth) -
    (now.toLocaleDateString('sv-SE').slice(5) < p.birth.slice(5) ? 1 : 0)
  return ' · ' + plural(a, ['год', 'года', 'лет'])
}
function treeInfo(data: Snapshot, g: Graph, tree: string) {
  const items = data.people.filter((q) => q.tree === tree)
  const memo = new Map<string, number>()
  function levels(q: Person): number {
    if (!memo.has(q.id)) memo.set(q.id, 1 + Math.max(0, ...g.info[q.id].kids.map(levels)))
    return memo.get(q.id)!
  }
  const dates = items.filter((q) => q.birth).map((q) => year(q.birth))
  const depth = Math.max(...items.map(levels))
  return {
    depth: plural(depth, ['поколение', 'поколения', 'поколений']),
    count: peopleCount(items.length),
    range: dates.length ? Math.min(...dates) + ' — ' + Math.max(...dates) : 'Нет дат',
  }
}
type Common = { data: Snapshot; g: Graph; p: Person; go: (id: string) => void }
function Inspector({
  data,
  p,
  g,
  go,
  edit,
  close,
}: { edit: (m: Mode) => void; close: () => void } & Common) {
  const [tab, set] = useState(0)
  const [more, menu] = useState(false)
  const info = g.info[p.id]
  const groups = [
    ['Родители', info.parents],
    ['Супруги', info.partners],
    ['Дети', info.kids],
    ['Братья и сёстры', g.siblings(p.id)],
  ] as const
  const relatives = groups.reduce((n, [, list]) => n + list.length, 0)
  const tasks = data.tasks.filter((t) => t.who === p.id)
  const row = (icon: ReactNode, label: string, value: string) => (
    <div className="fact">
      {icon}
      <div>
        <small>{label}</small>
        <span>{value}</span>
      </div>
    </div>
  )
  const life =
    p.life === 'alive'
      ? p.sex === 'f'
        ? 'Жива'
        : 'Жив'
      : p.life === 'dead'
        ? p.sex === 'f'
          ? 'Умерла'
          : 'Умер'
        : 'Статус неизвестен'
  return (
    <aside className="inspector">
      <div className="sidehead">
        <span>Карточка человека</span>
        <Icon label="Редактировать" click={() => edit('edit')}>
          <Pencil />
        </Icon>
        <Icon label="Закрыть карточку" click={close}>
          <X />
        </Icon>
      </div>
      <div className="profile" key={p.id}>
        <Avatar p={p} size={94} />
        <h2>{short(p)}</h2>
        <div className="person-meta">
          <Gender sex={p.sex} />
          {life}
          {age(p)}
        </div>
      </div>
      <div className="tabs">
        <button className={tab === 0 ? 'sel' : ''} onClick={() => set(0)}>
          Сведения
        </button>
        <button className={tab === 1 ? 'sel' : ''} onClick={() => set(1)}>
          Семья <em>{relatives}</em>
        </button>
      </div>
      <div className="sidebody" key={p.id + '-' + tab}>
        {!tab ? (
          <>
            {row(<UserRound />, 'Полное имя', full(p))}
            {row(
              <CalendarDays />,
              'Дата рождения',
              p.until ? '≈ ' + p.birth + ' — ' + p.until : dateLabel(p.birth),
            )}
            {!!p.death && row(<Clock3 />, 'Дата смерти', dateLabel(p.death))}
            {!!p.place && row(<MapPin />, 'Место рождения', p.place)}
            {!!p.profession && row(<BriefcaseBusiness />, 'Профессия', p.profession)}
            {p.bio && (
              <section>
                <h4>Биография</h4>
                <p>{p.bio}</p>
              </section>
            )}
            {tasks.map((t) => (
              <button
                className="notice"
                key={t.id}
                onClick={() => edit(t.title.includes('связь') ? 'parent' : 'edit')}
              >
                <FileQuestion size={16} />
                {t.title}
              </button>
            ))}
            <details>
              <summary>
                <BookOpen size={16} />
                Источник сведений
                <ChevronDown size={15} />
              </summary>
              <p>{p.source}</p>
              <b>Уверенность · {p.confidence}%</b>
            </details>
          </>
        ) : (
          <>
            {groups.map(([title, list]) =>
              list.length ? (
                <div key={title} className="kin">
                  <h4>{title}</h4>
                  {list.map((q) => (
                    <PersonRow key={q.id} click={() => go(q.id)} p={q} tail={<ChevronRight size={16} />} />
                  ))}
                </div>
              ) : null,
            )}
            {!relatives && <p>У этой карточки пока нет связей.</p>}
          </>
        )}
      </div>
      <div className="sidefoot">
        {more && (
          <div className="popover upward">
            <button
              onClick={() => {
                menu(false)
                edit('child')
              }}
            >
              <UserRoundPlus />
              Добавить ребёнка
            </button>
            <button
              disabled={info.parents.length >= 2}
              onClick={() => {
                menu(false)
                edit('parent')
              }}
            >
              <UserRound />
              Добавить родителя
            </button>
            <button
              onClick={() => {
                menu(false)
                edit('partner')
              }}
            >
              <Heart />
              Добавить супруга
            </button>
          </div>
        )}
        <button className="outline full" onClick={() => menu(!more)}>
          <UserRoundPlus />
          Добавить родственника
          <ChevronDown size={14} />
        </button>
      </div>
    </aside>
  )
}
function People({ data, g, go }: Common) {
  const [filter, set] = useState<Query>({ q: '' })
  const { result, error } = useSearch(filter, data)
  const people = result
    .map(g.person)
    .filter(Boolean)
    .sort((a, b) => full(a).localeCompare(full(b), 'ru'))
  const update = (q: Partial<Query>) => set({ ...filter, ...q })
  return (
    <>
      <h1>
        Люди <em>{result.length}</em>
      </h1>
      <div className="filters">
        <label className="input">
          <Search size={16} />
          <input
            type="search"
            maxLength={200}
            placeholder="Имя или фамилия"
            value={filter.q}
            onChange={(e) => update({ q: e.target.value })}
          />
        </label>
        <select
          aria-label="Древо"
          value={filter.tree || ''}
          onChange={(e) => update({ tree: e.target.value })}
        >
          <option value="">Все деревья</option>
          {data.trees.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Статус"
          value={filter.life || ''}
          onChange={(e) => update({ life: (e.target.value as Life) || undefined })}
        >
          <option value="">Все статусы</option>
          {Object.entries(lifeLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <input
          aria-label="Год рождения от"
          type="number"
          placeholder="Год от"
          value={filter.from || ''}
          onChange={(e) => update({ from: Number(e.target.value) || undefined })}
        />
        <input
          aria-label="Год рождения до"
          type="number"
          placeholder="Год до"
          value={filter.to || ''}
          onChange={(e) => update({ to: Number(e.target.value) || undefined })}
        />
        <label className="checkrow">
          <input
            type="checkbox"
            checked={!filter.precise}
            onChange={(e) => update({ precise: !e.target.checked })}
          />
          С примерными датами
        </label>
        <button className="link" onClick={() => set({ q: '' })}>
          Сбросить
        </button>
      </div>
      <div className="table">
        <div className="tr head">
          <span>Человек</span>
          <span>Годы жизни</span>
          <span>Древо</span>
          <span>Статус</span>
        </div>
        {people.map((q) => (
          <button className="tr" key={q.id} onClick={() => go(q.id)}>
            <span>
              <Avatar p={q} />
              <b>{full(q)}</b>
              {data.tasks.some((t) => t.who === q.id) && <FileQuestion size={15} className="amber" />}
            </span>
            <span>{q.until ? '≈ ' + q.birth + ' – ' + q.until : lifespan(q)}</span>
            <span>{data.trees.find((t) => t.id === q.tree)?.name}</span>
            <span>
              {q.life === 'alive'
                ? q.sex === 'f'
                  ? 'Жива'
                  : 'Жив'
                : q.life === 'dead'
                  ? q.sex === 'f'
                    ? 'Умерла'
                    : 'Умер'
                  : 'Неизвестно'}
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        {(!people.length || error) && (
          <p className="empty">{error || 'Никого не нашли. Попробуйте изменить фильтры.'}</p>
        )}
      </div>
    </>
  )
}
function Forest({ data, g, go }: Common) {
  return (
    <>
      <h1>
        Лес <em>{data.trees.length}</em>
      </h1>
      <div className="grove">
        {data.trees.map((t) => {
          const info = treeInfo(data, g, t.id)
          const people = data.people.filter((q) => q.tree === t.id)
          const positions = people.map((q) => data.positions[q.id])
          const x = positions.map((v) => v.x),
            y = positions.map((v) => v.y)
          const point = (id: string) => {
            const a = data.positions[id]
            return {
              x:
                12 +
                356 *
                  ((a.x - Math.min(...x)) / (Math.max(...x) - Math.min(...x)) ||
                    0.5 * (people.length === 1 ? 1 : 0)),
              y:
                10 +
                120 *
                  ((Math.max(...y) - a.y) / (Math.max(...y) - Math.min(...y)) ||
                    0.5 * (people.length === 1 ? 1 : 0)),
            }
          }
          return (
            <button className="treecard" key={t.id} onClick={() => go(t.center)}>
              <svg viewBox="0 0 380 140">
                {data.links
                  .filter((l) => g.person(l.a).tree === t.id)
                  .map((l) => {
                    const a = point(l.a),
                      b = point(l.b)
                    return (
                      <path
                        key={l.id}
                        d={`M${a.x} ${a.y} L${b.x} ${b.y}`}
                        stroke={l.type === 'marriage' ? '#cc9193' : '#729184'}
                        opacity=".65"
                        fill="none"
                      />
                    )
                  })}
                {people.map((q) => {
                  const v = point(q.id)
                  return (
                    <circle
                      key={q.id}
                      cx={v.x}
                      cy={v.y}
                      r={q.id === t.center ? 5 : 2.6}
                      fill={q.id === t.center ? '#d2f697' : '#8dbcad'}
                    />
                  )
                })}
              </svg>
              <h2>
                {t.name}
                <ArrowUpRight size={20} />
              </h2>
              <p>
                {info.count} · {info.depth} · {info.range}
              </p>
            </button>
          )
        })}
      </div>
    </>
  )
}
function Archive({ initial }: { initial: Snapshot }) {
  const [data, setData] = useState(initial)
  const g = useMemo(() => graph(data), [data])
  const [tab, show] = useState(0)
  const [stack, navigate] = useState({ items: [initial.trees[0].center], at: 0 })
  const p = g.person(stack.items[stack.at])
  const [side, inspector] = useState(true)
  const [dialog, edit] = useState<Mode>()
  const [menu, setMenu] = useState('')
  const [q, query] = useState('')
  const [tick, reset] = useState(0)
  const [toast, notify] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const tree = data.trees.find((t) => t.id === p.tree)!
  const info = useMemo(() => treeInfo(data, g, tree.id), [data, g, tree])
  const { result, error } = useSearch({ q }, data)
  function go(id: string) {
    if (id !== p.id) navigate({ items: [...stack.items.slice(0, stack.at + 1), id], at: stack.at + 1 })
    else reset(tick + 1)
    show(0)
    inspector(true)
    setMenu('')
    query('')
  }
  function dismiss() {
    setMenu('')
    query('')
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dialog) return
      if ((e.metaKey || e.ctrlKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        searchRef.current?.focus()
        setMenu('search')
      }
      if (e.key === 'Escape') {
        dismiss()
        searchRef.current?.blur()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [dialog])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => notify(''), 3500)
    return () => clearTimeout(t)
  }, [toast])
  const common = { data, g, p, go }
  const choose = (s: string) => setMenu(menu === s ? '' : s)
  return (
    <div
      className="shell"
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest('.head-pop')) setMenu('')
      }}
    >
      <header className={isMac ? 'mac' : ''}>
        <button className="brand" onClick={() => go(data.trees[0].center)}>
          <Logo />
          GenTree
        </button>
        <div className="switcher head-pop relative">
          <button onClick={() => choose('tree')}>
            <span>
              {tree.name}
              <ChevronDown size={15} />
            </span>
            <small>
              {info.count} · {info.depth}
            </small>
          </button>
          {menu === 'tree' && (
            <div className="popover">
              {data.trees.map((t) => (
                <button key={t.id} onClick={() => go(t.center)}>
                  <TreeDeciduous />
                  {t.name}
                  {tree === t && <Check className="check" />}
                </button>
              ))}
              <button
                onClick={() => {
                  show(1)
                  dismiss()
                }}
              >
                <Trees />
                Открыть лес
              </button>
            </div>
          )}
        </div>
        <div className="head-pop search relative">
          <label className="input">
            <Search />
            <input
              placeholder="Найти человека"
              type="search"
              maxLength={200}
              ref={searchRef}
              value={q}
              onChange={(e) => {
                query(e.target.value)
                setMenu('search')
              }}
              onFocus={() => setMenu('search')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const input = e.currentTarget
                  window.archive
                    .search({ q })
                    .then((ids) => {
                      if (input.value === q && document.activeElement === input && ids.length) {
                        go(ids[0])
                        input.blur()
                      }
                    })
                    .catch((e) => notify(errorText(e)))
                }
              }}
            />
            <kbd>{searchShortcut}</kbd>
          </label>
          {menu === 'search' && (
            <div className="popover">
              <h4>{q ? 'Найдено · ' + result.length : 'Люди в архиве'}</h4>
              {error && <p>{error}</p>}
              {result.slice(0, 8).map((id) => (
                <PersonRow
                  key={id}
                  p={g.person(id)}
                  click={() => go(id)}
                  extra={
                    lifespan(g.person(id)) +
                    ' · ' +
                    data.trees.find((t) => t.id === g.person(id).tree)?.name
                  }
                />
              ))}
              {!result.length && <p>Попробуйте другое имя или фамилию</p>}
              <button
                onClick={() => {
                  show(2)
                  dismiss()
                }}
              >
                <SlidersHorizontal />
                Все люди и фильтры
              </button>
            </div>
          )}
        </div>
        <div className="head-pop relative">
          <button className="primary" onClick={() => choose('add')}>
            <Plus />
            Добавить
            <ChevronDown size={14} />
          </button>
          {menu === 'add' && (
            <div className="popover right">
              <button
                onClick={() => {
                  dismiss()
                  edit('separate')
                }}
              >
                <UserRoundPlus />
                Нового человека
              </button>
              <h4>{short(p)}</h4>
              <button
                onClick={() => {
                  dismiss()
                  edit('child')
                }}
              >
                <Plus />
                Ребёнка
              </button>
              <button
                disabled={g.info[p.id].parents.length >= 2}
                onClick={() => {
                  dismiss()
                  edit('parent')
                }}
              >
                <Plus />
                Родителя
              </button>
              <button
                onClick={() => {
                  dismiss()
                  edit('partner')
                }}
              >
                <Plus />
                Супруга
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="workspace">
        <nav>
          {nav.map(([title, I], i) => (
            <button key={i} className={tab === i ? 'current' : ''} onClick={() => show(i)}>
              <I />
              <span>{title}</span>
              {i === 3 && !!data.tasks.length && <i />}
            </button>
          ))}
          <div className="spacer" />
          <button className={tab === 6 ? 'current' : ''} onClick={() => show(6)}>
            <CircleHelp />
            <span>Помощь</span>
          </button>
          <button className={tab === 5 ? 'current' : ''} onClick={() => show(5)}>
            <Settings2 />
            <span>Система</span>
          </button>
        </nav>
        {tab === 0 ? (
          <>
            <Scene
              {...common}
              homeTick={tick}
              back={stack.at ? () => navigate({ ...stack, at: stack.at - 1 }) : undefined}
              forward={
                stack.at < stack.items.length - 1
                  ? () => navigate({ ...stack, at: stack.at + 1 })
                  : undefined
              }
            />
            {side ? (
              <Inspector {...common} edit={edit} close={() => inspector(false)} />
            ) : (
              <div className="tool reopen">
                <Icon label="Открыть карточку" click={() => inspector(true)}>
                  <PanelRight />
                </Icon>
              </div>
            )}
          </>
        ) : (
          <main>
            <button className="return" onClick={() => show(0)}>
              <ChevronLeft />К древу
            </button>
            {tab === 1 && <Forest {...common} />}
            {tab === 2 && <People {...common} />}
            {tab === 3 && (
              <>
                <h1>
                  Задачи <em>{data.tasks.length}</em>
                </h1>
                <div className="table">
                  {data.tasks.map((t) => (
                    <PersonRow
                      key={t.id}
                      p={g.person(t.who)}
                      extra={t.title}
                      click={() => go(t.who)}
                      tail={<ChevronRight />}
                    />
                  ))}
                  {!data.tasks.length && <p className="empty">Все сведения заполнены</p>}
                </div>
              </>
            )}
            {tab === 4 && (
              <>
                <h1>История</h1>
                <div className="table">
                  {data.changes.map((c) => (
                    <button className="person-row" key={c.id} onClick={() => go(c.who)}>
                      <Clock3 />
                      <span className="grow">
                        <b>{c.text}</b>
                        <small>{new Date(c.at).toLocaleString('ru-RU')}</small>
                      </span>
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              </>
            )}
            {tab === 5 && (
              <>
                <h1>Система</h1>
                <div className="help">
                  <h2>
                    <HardDrive /> Локальный архив
                  </h2>
                  <p>
                    Демонстрационные семьи и портреты вымышлены. Изменения сохраняются на этом компьютере в
                    папке FamilyArchive.
                  </p>
                  <button className="outline" onClick={() => window.archive.folder()}>
                    <FolderOpen />
                    Показать файлы
                  </button>
                  <h2>
                    <Info /> Диагностика
                  </h2>
                  <p>
                    {peopleCount(data.people.length)} · {data.links.length} связей · {data.trees.length}{' '}
                    древа
                  </p>
                  <p>
                    Поиск · {data.index === 'SQLite' ? 'SQLite' : 'В памяти'}
                    <br />
                    Время последней загрузки · {data.elapsed} мс
                    <br />
                    Поколение архива · {data.generation}
                  </p>
                </div>
              </>
            )}
            {tab === 6 && (
              <>
                <h1>Как смотреть древо</h1>
                <div className="help">
                  <h2>
                    <TreePine /> Семейные связи
                  </h2>
                  <p>
                    Сверху расположены потомки, снизу — предки. Высота соответствует дате рождения. Сердце
                    соединяет супругов, общая линия от пары ведёт к детям. Знак ≈ означает примерную дату,
                    вопросительный знак — неизвестную.
                  </p>
                  <h2>
                    <MousePointer2 /> Навигация
                  </h2>
                  <p>
                    Выберите человека на древе или найдите его по имени через {searchShortcut}. Откройте
                    вкладку «Семья» справа, чтобы перейти к родственнику. Для обзора всех ветвей выберите
                    «Всё древо» и «Вписать в окно».
                  </p>
                  <p>
                    Вращайте древо левой кнопкой мыши в любом направлении. Правая кнопка или{' '}
                    {isMac ? 'Option' : 'Alt'} с перетаскиванием сдвигает камеру. Колесо меняет масштаб.
                    Удерживайте Shift для крена. Нажмите на X, Y или Z для вида сбоку, сверху или спереди.
                    Кнопка с прицелом внизу вернёт начальный ракурс.
                  </p>
                  <h2>
                    <ScrollText /> Работа с архивом
                  </h2>
                  <p>
                    Добавьте родственника из карточки или создайте отдельное древо через «Добавить».
                    Проверьте сведения перед сохранением. Все изменения останутся на этом компьютере.
                  </p>
                </div>
              </>
            )}
          </main>
        )}
      </div>
      {dialog && (
        <Editor
          {...common}
          mode={dialog}
          close={() => edit(undefined)}
          saved={(next, id) => {
            setData(next)
            edit(undefined)
            go(id)
            notify('Карточка сохранена')
          }}
        />
      )}
      {toast && (
        <div className="toast">
          <CheckCircle2 />
          {toast}
        </div>
      )}
    </div>
  )
}
function App() {
  const [initial, set] = useState<Snapshot>()
  const [err, fail] = useState('')
  useEffect(() => {
    window.archive
      .open()
      .then(set)
      .catch((e) => fail(errorText(e)))
  }, [])
  if (!initial)
    return (
      <div className="loading">
        <Logo />
        <h2>GenTree</h2>
        <p>{err || 'Открываем семейный архив…'}</p>
        {err && (
          <button className="outline" onClick={() => location.reload()}>
            Повторить
          </button>
        )}
      </div>
    )
  return <Archive initial={initial} />
}
createRoot(document.getElementById('root')!).render(<App />)
