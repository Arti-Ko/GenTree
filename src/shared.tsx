import type { CSSProperties, ReactNode } from 'react'
import { Mars, Venus } from 'lucide-react'
import { type Person, type Sex, short, lifespan } from './model'

export function Logo() {
  return (
    <svg width="36" height="38" viewBox="0 0 40 42" aria-hidden="true" fill="currentColor">
      <path d="M20 1Q11 10 20 17Q29 10 20 1M5 6Q5 18 16 18Q16 8 5 6M35 6Q35 18 24 18Q24 8 35 6M0 18Q3 29 15 26Q12 17 0 18M40 18Q37 29 25 26Q28 17 40 18" />
      <path d="M20 19C17 27 13 32 6 34Q15 35 18 31L18 36L12 40H28L22 36L22 31Q26 35 34 34C27 32 23 27 20 19" />
    </svg>
  )
}
export function Avatar({ p, size = 38 }: { p: Person; size?: number }) {
  const i = p.photo
  const style: CSSProperties = { width: size, height: size, fontSize: size * 0.36 }
  if (i !== undefined) {
    style.backgroundImage = 'url(./' + (i < 16 ? 'portraits' : 'archive') + '.png)'
    style.backgroundPosition = ((i % 4) * 100) / 3 + '% ' + (Math.floor((i % 16) / 4) * 100) / 3 + '%'
  }
  return (
    <span aria-hidden className={'avatar ' + p.sex} style={style}>
      {i === undefined ? (p.first[0] || '') + (p.last[0] || '') : ''}
    </span>
  )
}
export function Gender({ sex }: { sex: Sex }) {
  return sex === 'm' ? (
    <Mars className="male" size={13} />
  ) : sex === 'f' ? (
    <Venus className="female" size={13} />
  ) : null
}
export function Icon({
  label,
  children,
  click,
  disabled = false,
  active = false,
}: {
  label: string
  children: ReactNode
  click: () => void
  disabled?: boolean
  active?: boolean
}) {
  return (
    <button
      title={label}
      aria-label={label}
      type="button"
      disabled={disabled}
      className={'icon' + (active ? ' active' : '')}
      onClick={click}
    >
      {children}
    </button>
  )
}
export function PersonRow({
  p,
  extra,
  click,
  tail,
}: {
  p: Person
  extra?: string
  click: () => void
  tail?: ReactNode
}) {
  return (
    <button className="person-row" onClick={click}>
      <Avatar p={p} />
      <span className="grow">
        <b>{short(p)}</b>
        <small>{extra || lifespan(p)}</small>
      </span>
      {tail}
    </button>
  )
}
export function errorText(e: unknown) {
  return String(e).replace(/^.*Error: /, '')
}
