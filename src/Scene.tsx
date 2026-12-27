import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Quaternion, Vector3, Euler } from 'three'
import { Space, Axes, initial, turn, projection, type View as Camera, type XYZ, type Stroke } from './Space'
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Check,
  Focus,
  Heart,
  Layers3,
  LocateFixed,
  Maximize,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Scan,
  UsersRound,
  Network,
  ArrowUpFromLine,
  ArrowDownFromLine,
} from 'lucide-react'
import { type Snapshot, type Person, type Graph, type Link, full, short, lifespan } from './model'
import { Avatar, Gender, Icon } from './shared'

const modes = [
  ['Ближняя семья', UsersRound],
  ['Всё древо', Network],
  ['Предки', ArrowDownFromLine],
  ['Потомки', ArrowUpFromLine],
] as const

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
const avg = (a: number[]) => a.reduce((v, n) => v + n, 0) / a.length
function near(g: Graph, p: Person) {
  const { partners, kids, parents } = g.info[p.id]
  return new Set(
    [
      p,
      ...partners,
      ...kids,
      ...parents,
      ...g.siblings(p.id),
      ...parents.flatMap((q) => g.info[q.id].parents),
    ].map((q) => q.id),
  )
}
type Props = {
  data: Snapshot
  g: Graph
  p: Person
  go: (id: string) => void
  back?: () => void
  forward?: () => void
  homeTick: number
}
export default function Scene({ data, g, p, go, back, forward, homeTick }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [{ w, h }, size] = useState({ w: 1000, h: 800 })
  const [mode, setMode] = useState(0)
  const fitNext = useRef(false)
  const [menu, setMenu] = useState('')
  const [layers, setLayers] = useState({ time: true, photos: true, marriages: true, kin: true, map: false })
  const [fallback, setFallback] = useState(false)
  const [activeLine, line] = useState('')
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, z: 0, zoom: 1, rotation: initial() })
  const drag = useRef<{ x: number; y: number; action: string; camera: Camera } | null>(null)
  const animation = useRef(0)
  const dragged = useRef(false)
  const live = useRef(camera)
  live.current = camera
  const pos = data.positions
  const family = useMemo(() => data.people.filter((q) => q.tree === p.tree), [data, p.tree])
  const center = data.trees.find((t) => t.id === p.tree)!.center
  const visible = useMemo(() => {
    if (mode === 0) return near(g, p)
    if (mode === 1) return new Set(family.map((q) => q.id))
    const ids = g.traverse(p.id, mode === 2 ? 'parents' : 'kids')
    if (mode === 3) for (const id of [...ids]) for (const q of g.info[id].partners) ids.add(q.id)
    return ids
  }, [g, p, mode, family])
  const members = useMemo(() => family.filter((q) => visible.has(q.id)), [visible, family])
  const sx = clamp((w - (layers.time ? 82 : 28)) / 1040, 0.48, 1.15),
    sy = clamp((h - 232) / 752, 0.47, 1.25)
  const offset = layers.time ? 23 : 0
  const zoom = camera.zoom
  const ratio = clamp(sx * zoom, 0.01, 1.38)
  const tiny = ratio < 0.34
  const xScale = sx * zoom,
    yScale = sy * (zoom < 1 ? Math.pow(zoom, 0.38) : zoom)
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([r]) => size({ w: r.contentRect.width, h: r.contentRect.height }))
    ro.observe(host.current!)
    return () => ro.disconnect()
  }, [])
  function stop() {
    cancelAnimationFrame(animation.current)
  }
  function move(to: Camera, instant = false) {
    stop()
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCamera(to)
      return
    }
    const start = performance.now(),
      from = live.current
    const frame = (now: number) => {
      const t = clamp((now - start) / 370, 0, 1),
        s = t * t * (3 - 2 * t)
      const next = { ...to }
      for (const key of ['x', 'y', 'z', 'zoom'] as const) next[key] = from[key] + s * (to[key] - from[key])
      next.rotation = from.rotation.clone().slerp(to.rotation, s)
      setCamera(next)
      if (t < 1) animation.current = requestAnimationFrame(frame)
    }
    animation.current = requestAnimationFrame(frame)
  }
  function home(fit = false, instant = false) {
    const all = members.map((q) => pos[q.id]),
      cur = pos[p.id]
    const x = all.map((v) => v.x),
      y = all.map((v) => v.y)
    const width = Math.max(...x) - Math.min(...x) + 218,
      height = Math.max(...y) - Math.min(...y) + 100
    const scale = Math.min((w - 65) / width / sx, Math.pow((h - 120) / height / sy, 1 / 0.38), 1)
    const overview = fit || mode > 1
    const frame = overview || (mode === 0 && p.id === center)
    const mid = frame ? avg([Math.min(...x), Math.max(...x)]) : cur.x
    const targetY = frame ? avg([Math.min(...y), Math.max(...y)]) : cur.y
    move(
      {
        x: mid + (frame && !overview ? 38 : 0),
        y: targetY + (frame && !overview ? 26 : 0),
        z: frame ? avg(all.map((v) => v.z)) : cur.z,
        zoom: overview ? Math.max(0.015, scale * 0.92) : 1,
        rotation: overview ? new Quaternion() : initial(),
      },
      instant,
    )
  }
  useLayoutEffect(() => {
    setMenu('')
    line('')
    home(fitNext.current, live.current.x === 0 && live.current.y === 0)
    fitNext.current = false
    return stop
  }, [p, mode, homeTick])
  function scale(factor: number) {
    stop()
    setCamera((c) => ({ ...c, zoom: clamp(c.zoom * factor, 0.015, 5) }))
  }
  useEffect(() => {
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (e.shiftKey) {
        stop()
        setCamera((c) => ({ ...c, rotation: turn(c.rotation, 0, 0, (e.deltaY + e.deltaX) * 0.006) }))
      } else scale(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)))
    }
    const el = host.current!
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  function start(e: PointerEvent) {
    dragged.current = false
    if ((e.target as HTMLElement).closest('button:not(.node),.tool,.popover,.axes')) return
    stop()
    setMenu('')
    line('')
    if (!(e.target as HTMLElement).closest('.node')) e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      action: e.shiftKey ? 'roll' : e.button !== 0 || e.altKey ? 'pan' : 'rotate',
      camera,
    }
  }
  function pan(e: PointerEvent) {
    if (!drag.current) return
    const { x, y, action, camera: c } = drag.current
    const dx = e.clientX - x,
      dy = e.clientY - y
    if (!dragged.current && Math.hypot(dx, dy) < 3) return
    dragged.current = true
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
    if (action === 'pan') {
      const delta = new Vector3(-dx, dy, 0).applyQuaternion(c.rotation).divideScalar(xScale)
      setCamera({ ...c, x: c.x + delta.x, y: c.y + (delta.y * xScale) / yScale, z: c.z + delta.z })
    } else {
      setCamera({
        ...c,
        rotation:
          action === 'roll'
            ? turn(c.rotation, 0, 0, (dx + dy) * 0.007)
            : turn(c.rotation, -dy * 0.006, -dx * 0.006),
      })
    }
  }
  const view = useMemo(() => projection(camera, w, h, sx, sy, offset), [camera, w, h, sx, sy, offset])
  const coords = useMemo(
    () => Object.fromEntries(members.map((q) => [q.id, view.project(pos[q.id])])),
    [members, view, pos],
  )
  const angle = new Euler().setFromQuaternion(camera.rotation, 'YXZ')
  const wire = fallback || tiny
  const viewportFloor = useMemo(
    () => ({ x: pos[p.id].x, y: Math.min(...members.map((q) => pos[q.id].y)) - 88, z: pos[p.id].z }),
    [members, p, pos],
  )
  const local = g.info[p.id]
  const bound = new Set([p, ...local.parents, ...local.kids, ...local.partners].map((q) => q.id))
  const { couples, paths } = useMemo(() => {
    const paths: Stroke[] = []
    const lines = data.links.filter((l) => visible.has(l.a) && visible.has(l.b))
    const couples = lines.filter((l) => l.type === 'marriage')
    const unions = new Map(couples.map((l) => [l.id, l]))
    const branches = new Map<string, Link[]>()
    for (const l of lines)
      if (l.type === 'biological_parent') {
        const key = l.union && unions.has(l.union) ? l.union : l.a
        const list = branches.get(key) || []
        if (!list.some((e) => e.b === l.b)) list.push(l)
        branches.set(key, list)
      }
    for (const u of couples) {
      const tone = layers.marriages ? 'union' : 'normal'
      if (layers.marriages || (layers.kin && branches.has(u.id)))
        paths.push({ tone, path: [pos[u.a], pos[u.b]] })
    }
    if (layers.kin)
      for (const [key, links] of branches) {
        const u = unions.get(key),
          a = u ? midpoint(u) : pos[key],
          kids = links.map((l) => pos[l.b])
        const selected = u?.a === p.id || u?.b === p.id || key === p.id || links.some((l) => l.b === p.id)
        const bus = a.y + (Math.min(...kids.map((b) => b.y)) - a.y) * 0.52
        const joint = { ...a, y: bus }
        const tone = selected ? 'family' : 'normal'
        paths.push({ tone, path: [a, joint] })
        for (const b of kids) paths.push({ tone, path: [joint, { ...b, y: bus }, b] })
      }
    return { couples, branches, paths }
  }, [visible, pos, layers, p, data])
  function midpoint(u: Link): XYZ {
    const a = pos[u.a],
      b = pos[u.b]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }
  }
  const tick = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].find((t) => 8 * t * yScale >= 56) ?? 1000
  const top = 1970 + (camera.y + h / 2 / yScale) / 8
  const years = Array.from(
    { length: Math.ceil(h / 8 / yScale / tick) + 1 },
    (_, i) => (Math.floor(top / tick) - i) * tick,
  )
  const minX = Math.min(...family.map((q) => pos[q.id].x)),
    maxX = Math.max(...family.map((q) => pos[q.id].x))
  const minY = Math.min(...family.map((q) => pos[q.id].y)),
    maxY = Math.max(...family.map((q) => pos[q.id].y))
  const menuButton = (s: string) => setMenu(menu === s ? '' : s)
  const ModeIcon = modes[mode][1]
  return (
    <div
      className="scene"
      ref={host}
      onPointerDown={start}
      onPointerMove={pan}
      onPointerUp={() => (drag.current = null)}
      onLostPointerCapture={() => (drag.current = null)}
      onContextMenu={(e) => e.preventDefault()}
      data-camera-target-person-id={p.id}
    >
      <Space
        view={view}
        w={w}
        h={h}
        floor={viewportFloor}
        paths={paths}
        overview={tiny}
        fallback={() => setFallback(true)}
      />
      {layers.time && family.some((q) => q.birth) && (
        <div className="ruler">
          {years.map((y) => {
            const a = view.project({ x: camera.x, y: (y - 1970) * 8, z: camera.z })
            return (
              a.depth > 20 &&
              a.y > 61 &&
              a.y < h - 60 &&
              Math.abs(Math.cos(angle.x) * Math.cos(angle.z)) > 0.55 && (
                <div key={y} style={{ top: a.y }}>
                  <span>{y}</span>
                </div>
              )
            )
          })}
        </div>
      )}
      <svg className="edges" width={w} height={h}>
        {paths.map(({ tone, path }, i) => {
          const pts = path.map(view.project)
          if (pts.some((t) => t.depth < 10)) return null
          return (
            <g
              key={i}
              className={'branch ' + (tone === 'family' ? 'direct' : tone === 'union' ? 'marriage' : '')}
            >
              <path
                opacity={wire ? 1 : 0}
                d={pts.map((v, j) => (j ? 'L' : 'M') + v.x + ' ' + v.y).join(' ')}
              />
            </g>
          )
        })}
        {couples.map((u) => {
          const mid = view.project(midpoint(u))
          if (mid.depth < 15) return null
          return (
            <g
              key={u.id}
              className={'marriage ' + (activeLine === u.id ? 'lit' : '')}
              onMouseEnter={() => line(u.id)}
              onMouseLeave={() => line('')}
            >
              <title>{short(g.person(u.a)) + ' и ' + short(g.person(u.b)) + ' · Брак'}</title>
              {layers.marriages && !tiny && (
                <g transform={`translate(${mid.x},${mid.y}) scale(${Math.min(1, ratio)})`}>
                  <circle r="10.5" />
                  <Heart x="-5.5" y="-5" size={11} fill="currentColor" />
                </g>
              )}
            </g>
          )
        })}
      </svg>
      {members.map((q) => {
        const a = coords[q.id],
          chosen = q.id === p.id
        const size = clamp(a.k, 0.01, 1.58),
          compact = size < 0.73,
          tiny = size < 0.34
        if (a.depth < 15 || a.x < -155 || a.x > w + 155 || a.y < -75 || a.y > h + 75) return null
        const style = {
          left: a.x,
          top: a.y,
          zIndex: chosen ? 110 : Math.round(clamp(a.k * 43, 1, 90)) + (bound.has(q.id) ? 5 : 0),
          transform: `translate(-50%,-50%) scale(${tiny ? 1 : size})`,
        }
        return (
          <button
            className={
              'node ' + (chosen ? 'chosen ' : '') + (tiny ? 'dot ' : compact ? 'compact ' : '') + q.sex
            }
            key={q.id}
            data-person-id={q.id}
            title={full(q) + ' · ' + lifespan(q)}
            aria-label={full(q)}
            onClick={(e) => {
              if (e.detail && dragged.current) return
              setMenu('')
              if (chosen) home()
              else go(q.id)
            }}
            style={style}
          >
            {!tiny && (
              <>
                {layers.photos && <Avatar p={q} size={compact ? 42 : 44} />}
                <span className="caption">
                  <b>{compact ? q.first : short(q)}</b>
                  <small>
                    <Gender sex={q.sex} />
                    {lifespan(q)}
                  </small>
                </span>
              </>
            )}
          </button>
        )
      })}
      <div className="tools top">
        <div className="tool">
          <Icon label="Назад" click={() => back?.()} disabled={!back}>
            <ArrowLeft />
          </Icon>
          <Icon label="Вперёд" click={() => forward?.()} disabled={!forward}>
            <ArrowRight />
          </Icon>
        </div>
        <div className="relative">
          <button className="tool focus-mode" onClick={() => menuButton('focus')}>
            <ModeIcon size={17} />
            {modes[mode][0]}
            <ChevronDown size={14} />
          </button>
          {menu === 'focus' && (
            <div className="popover">
              {modes.map(([title, I], i) => (
                <button
                  key={i}
                  onClick={() => {
                    setMenu('')
                    if (i === mode) home(i === 1)
                    else {
                      fitNext.current = i === 1
                      setMode(i)
                    }
                  }}
                >
                  <I />
                  {title}
                  {i === mode && <Check className="check" />}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="relative">
          <div className="tool">
            <Icon label="Слои и отображение" click={() => menuButton('layers')} active={menu === 'layers'}>
              <Layers3 />
            </Icon>
          </div>
          {menu === 'layers' && (
            <div className="popover">
              {(Object.keys(layers) as (keyof typeof layers)[]).map((k, i) => (
                <button key={k} onClick={() => setLayers({ ...layers, [k]: !layers[k] })}>
                  {['Шкала времени', 'Портреты', 'Браки', 'Родство', 'Мини-карта'][i]}
                  {layers[k] && <Check className="check" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="tool top-right">
        <Icon
          label="Показать всё древо"
          click={() => {
            if (mode !== 1) {
              fitNext.current = true
              setMode(1)
            } else home(true)
          }}
        >
          <Scan />
        </Icon>
        <Icon
          label="К центральному человеку"
          click={() => {
            setMode(0)
            if (p.id !== center) go(center)
            else home()
          }}
        >
          <LocateFixed />
        </Icon>
      </div>
      {layers.map && (
        <svg
          className="map tool"
          viewBox="0 0 180 96"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            const x = minX + ((e.clientX - rect.left) / rect.width) * (maxX - minX)
            const y = maxY - ((e.clientY - rect.top) / rect.height) * (maxY - minY)
            const dist = (q: Person) =>
              Math.hypot(
                (pos[q.id].x - x) / Math.max(maxX - minX, 1),
                (pos[q.id].y - y) / Math.max(maxY - minY, 1),
              )
            go([...family].sort((a, b) => dist(a) - dist(b))[0].id)
          }}
        >
          {family.map((q) => (
            <circle
              key={q.id}
              cx={8 + ((pos[q.id].x - minX) * 164) / Math.max(maxX - minX, 1)}
              cy={8 + ((maxY - pos[q.id].y) * 80) / Math.max(maxY - minY, 1)}
              r={p.id === q.id ? 3 : 1.4}
              fill={visible.has(q.id) ? '#d0eeab' : '#748183'}
            />
          ))}
        </svg>
      )}
      <Axes rotation={camera.rotation} rotate={(rotation) => move({ ...camera, rotation })} />
      <div className="scene-hint">ЛКМ · вращение　ПКМ · сдвиг　Shift · крен</div>
      <div className="tools bottom">
        <div className="tool">
          <Icon
            label="Повернуть влево"
            click={() => move({ ...camera, rotation: turn(camera.rotation, 0, -Math.PI / 8) })}
          >
            <RotateCcw />
          </Icon>
          <button
            className="angle"
            title="Сбросить поворот"
            onClick={() => move({ ...camera, rotation: new Quaternion() })}
          >
            {Math.round((angle.y * 180) / Math.PI) % 360}°
          </button>
          <Icon
            label="Повернуть вправо"
            click={() => move({ ...camera, rotation: turn(camera.rotation, 0, Math.PI / 8) })}
          >
            <RotateCw />
          </Icon>
        </div>
        <div className="tool">
          <Icon label="Отдалить" click={() => scale(0.8)}>
            <Minus />
          </Icon>
          <button className="scale" onClick={() => move({ ...camera, zoom: 1 })} title="Исходный масштаб">
            {Math.round(zoom * 100)}%
          </button>
          <Icon label="Приблизить" click={() => scale(1.25)}>
            <Plus />
          </Icon>
          <i />
          <Icon label="Вписать в окно" click={() => home(true)}>
            <Maximize />
          </Icon>
          <Icon label="Сбросить камеру" click={() => home()}>
            <Focus />
          </Icon>
        </div>
      </div>
    </div>
  )
}
