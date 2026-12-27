import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertTriangle, Check, ChevronRight, X } from 'lucide-react'
import {
  type Person,
  type Details,
  type Graph,
  type Preview,
  type Mode,
  type Snapshot,
  short,
  full,
  dateLabel,
} from './model'
import { Icon, errorText } from './shared'
const titles = {
  edit: 'Изменить карточку',
  child: 'Добавить ребёнка',
  partner: 'Добавить супруга',
  separate: 'Новый человек',
  parent: 'Добавить родителя',
}
const blank: Details = {
  first: '',
  last: '',
  middle: '',
  sex: 'u',
  birth: '',
  until: '',
  death: '',
  life: 'unknown',
  place: '',
  profession: '',
  bio: '',
  source: 'Локальный ввод владельца',
  confidence: 0,
}
type Props = {
  data: Snapshot
  g: Graph
  p: Person
  mode: Mode
  close: () => void
  saved: (next: Snapshot, id: string) => void
}
export default function Editor({ data, g, p, mode, close, saved }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [value, set] = useState<Details>(() => {
    if (mode !== 'edit') return { ...blank, last: mode === 'separate' ? '' : p.last }
    const { tree, id, photo, ...rest } = p
    return rest
  })
  const unions = g.info[p.id].unions
  const [union, select] = useState(mode === 'child' && unions.length === 1 ? unions[0].id : '')
  const [command] = useState(crypto.randomUUID())
  const [preview, inspect] = useState<Preview>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const sending = useRef(false)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const update = (q: Partial<Details>) => {
    set({ ...value, ...q })
    fail('')
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (sending.current) return
    sending.current = true
    wait(true)
    fail('')
    const person = { ...value }
    for (const k of ['first', 'last', 'middle', 'place', 'profession', 'source', 'bio'] as const)
      person[k] = person[k].trim()
    const d = { mode, generation: data.generation, command, target: p.id, union, person }
    try {
      if (!preview) inspect(await window.archive.preview(d))
      else {
        const next = await window.archive.save(d)
        saved(next, next.changes.find((c) => c.command === command)!.who)
      }
    } catch (e) {
      fail(errorText(e))
    } finally {
      sending.current = false
      wait(false)
    }
  }
  function text(
    key: 'first' | 'last' | 'middle' | 'birth' | 'death' | 'until' | 'place' | 'profession' | 'source',
    title: string,
    placeholder = '',
  ) {
    return (
      <label>
        {title}
        <input
          value={value[key]}
          onChange={(e) => update({ [key]: e.target.value })}
          maxLength={key === 'source' ? 500 : 120}
          required={key === 'source'}
          placeholder={placeholder}
        />
      </label>
    )
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form onSubmit={submit}>
        <div className="modalhead">
          <h2>{preview ? 'Проверьте сведения' : titles[mode]}</h2>
          <Icon disabled={busy} click={close} label="Отмена">
            <X />
          </Icon>
        </div>
        <div className="formbody" key={preview ? 'preview' : 'edit'}>
          {preview ? (
            <div className="preview">
              <h2>{full(value)}</h2>
              <p>
                {dateLabel(value.birth)}
                {value.until ? ' — ' + dateLabel(value.until) : ''} · {value.place || 'Место не указано'}
              </p>
              {preview.effects.map((s) => (
                <p key={s}>
                  <Check />
                  {s}
                </p>
              ))}
              <p>
                <Check />
                Источник · {value.source} · {value.confidence}%
              </p>
              {preview.notes.map((n) => (
                <p className="amber" key={n}>
                  {n}
                </p>
              ))}
              {preview.duplicates.map((q) => (
                <div className="notice" key={q.id}>
                  <AlertTriangle />
                  Возможный дубликат · {full(q)}, {dateLabel(q.birth)}. Сохранение создаст отдельную запись.
                </div>
              ))}
            </div>
          ) : (
            <>
              {mode === 'child' && unions.length > 0 ? (
                <label>
                  Семья
                  <select required value={union} onChange={(e) => select(e.target.value)}>
                    <option value="">Выберите союз</option>
                    {unions.map((l) => (
                      <option key={l.id} value={l.id}>
                        {short(g.person(l.a))} и {short(g.person(l.b))}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                mode !== 'edit' && (
                  <p>
                    {mode === 'separate'
                      ? 'Будет создано отдельное древо.'
                      : 'Связанная карточка · ' + full(p)}
                  </p>
                )
              )}
              <div className="grid three">
                {text('last', 'Фамилия')}
                {text('first', 'Имя')}
                {text('middle', 'Отчество')}
              </div>
              <div className="grid">
                <label>
                  Пол
                  <select
                    value={value.sex}
                    onChange={(e) => update({ sex: e.target.value as Details['sex'] })}
                  >
                    <option value="u">Не указан</option>
                    <option value="m">Мужской</option>
                    <option value="f">Женский</option>
                  </select>
                </label>
                <label>
                  Статус жизни
                  <select
                    value={value.life}
                    onChange={(e) =>
                      update({
                        life: e.target.value as Details['life'],
                        death: e.target.value === 'dead' ? value.death : '',
                      })
                    }
                  >
                    <option value="unknown">Неизвестно</option>
                    <option value="alive">Жив / жива</option>
                    <option value="dead">Умер / умерла</option>
                  </select>
                </label>
                {text('birth', 'Дата рождения', 'ГГГГ или ГГГГ-ММ-ДД')}
                {text('until', 'Конец диапазона', 'Если дата приблизительная')}
                {value.life === 'dead' && text('death', 'Дата смерти', 'ГГГГ или ГГГГ-ММ-ДД')}
              </div>
              <small>Оставьте дату пустой, если она неизвестна.</small>
              <div className="grid">
                {text('place', 'Место рождения')}
                {text('profession', 'Профессия')}
              </div>
              <label>
                Биография
                <textarea
                  rows={3}
                  value={value.bio}
                  maxLength={3000}
                  onChange={(e) => update({ bio: e.target.value })}
                />
              </label>
              <div className="grid source">
                {text('source', 'Источник сведений')}
                <label>
                  Уверенность, %
                  <input
                    type="number"
                    required
                    min="1"
                    max="100"
                    placeholder="1–100"
                    value={value.confidence || ''}
                    onChange={(e) => update({ confidence: +e.target.value })}
                  />
                </label>
              </div>
            </>
          )}
        </div>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <div className="modalfoot">
          <button
            type="button"
            className="outline"
            disabled={busy}
            onClick={() => {
              if (preview) {
                inspect(undefined)
                fail('')
              } else close()
            }}
          >
            {preview ? 'Назад' : 'Отменить'}
          </button>
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Подождите…' : preview ? 'Сохранить' : 'Проверить'}
            {preview ? <Check /> : <ChevronRight />}
          </button>
        </div>
      </form>
    </dialog>
  )
}
