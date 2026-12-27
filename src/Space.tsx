import { useLayoutEffect, useRef } from 'react'
import {
  Vector3,
  Quaternion,
  Euler,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  GridHelper,
  Mesh,
  MeshStandardMaterial,
  AmbientLight,
  DirectionalLight,
  TubeGeometry,
  LineCurve3,
  SphereGeometry,
  Group,
  FogExp2,
} from 'three'
import type { Point } from './model'

export type XYZ = Pick<Point, 'x' | 'y' | 'z'>
export type View = { x: number; y: number; z: number; zoom: number; rotation: Quaternion }
export type Stroke = { path: XYZ[]; tone: 'family' | 'union' | 'normal' }
export const initial = () => new Quaternion().setFromEuler(new Euler(-0.23, -0.29, 0, 'YXZ'))
export const turn = (q: Quaternion, x: number, y: number, z = 0) =>
  q
    .clone()
    .multiply(new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ')))
    .normalize()
export function projection(v: View, w: number, h: number, sx: number, sy: number, offset: number) {
  const focal = 1480 * sx
  const dist = 1480 / v.zoom
  const vertical = (sy / sx) * Math.pow(Math.min(1, v.zoom), -0.62)
  const cam = new PerspectiveCamera((360 / Math.PI) * Math.atan(h / 2 / focal), w / h, 10, 320000)
  const pivot = new Vector3(v.x, v.y * vertical, v.z)
  cam.quaternion.copy(v.rotation)
  cam.position.set(0, 0, dist).applyQuaternion(v.rotation).add(pivot)
  cam.setViewOffset(w, h, -offset, 0, w, h)
  cam.updateMatrixWorld()
  function project(p: XYZ) {
    const a = new Vector3(p.x, p.y * vertical, p.z).applyMatrix4(cam.matrixWorldInverse)
    const depth = -a.z
    a.applyMatrix4(cam.projectionMatrix)
    return { x: ((a.x + 1) * w) / 2, y: ((1 - a.y) * h) / 2, depth, k: focal / Math.max(1, depth) }
  }
  return { cam, project, vertical, dist }
}

type ThreeView = ReturnType<typeof projection>
const vec = (p: XYZ) => new Vector3(p.x, p.y, p.z)
function space(canvas: HTMLCanvasElement) {
  let width = 0,
    height = 0
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const scene = new Scene()
  const lights = new DirectionalLight(0xfff9e8, 2.25)
  lights.position.set(-300, 600, 500)
  const objects = new Group()
  const grid = new GridHelper(6000, 60, 0x5b897d, 0x5a7b89)
  grid.material.transparent = true
  grid.material.opacity = 0.27
  scene.add(new AmbientLight(0xf4f7ff, 1.85), lights, objects, grid)
  const mat = {
    family: new MeshStandardMaterial({ color: 0xb3e393, roughness: 0.38 }),
    normal: new MeshStandardMaterial({ color: 0x8ea6b4, roughness: 0.46 }),
    union: new MeshStandardMaterial({ color: 0xeea4b3, roughness: 0.38 }),
  }
  const joint = new SphereGeometry(1, 14, 10)
  function clear() {
    objects.children.forEach((mesh) => {
      if (mesh instanceof Mesh && mesh.geometry !== joint) mesh.geometry.dispose()
    })
    objects.clear()
  }
  function setGeometry(lines: Stroke[]) {
    clear()
    for (const { path, tone } of lines) {
      const radius = tone === 'family' ? 1.6 : 1.32
      for (let i = 1; i < path.length; i++) {
        const a = vec(path[i - 1]),
          b = vec(path[i])
        if (a.distanceTo(b) < 0.01) continue
        const tube = new Mesh(new TubeGeometry(new LineCurve3(a, b), 1, radius, 8, false), mat[tone])
        objects.add(tube)
        if (i < path.length - 1) {
          const ball = new Mesh(joint, mat[tone])
          ball.position.copy(b)
          ball.scale.setScalar(radius * 1.4)
          objects.add(ball)
        }
      }
    }
  }
  function draw(view: ThreeView, w: number, h: number, floor: XYZ, overview: boolean) {
    if (width !== w || height !== h) {
      renderer.setSize(w, h)
      width = w
      height = h
    }
    objects.visible = !overview
    objects.scale.y = view.vertical
    grid.position.set(floor.x, floor.y * view.vertical, floor.z)
    scene.fog = new FogExp2(0x131c22, (0.00039 * 1480) / view.dist)
    grid.visible = !overview
    renderer.render(scene, view.cam)
  }
  function dispose() {
    clear()
    grid.dispose()
    joint.dispose()
    Object.values(mat).forEach((m) => m.dispose())
    renderer.dispose()
  }
  return { setGeometry, draw, dispose }
}
type Props = {
  view: ThreeView
  w: number
  h: number
  floor: XYZ
  paths: Stroke[]
  overview: boolean
  fallback: () => void
}
export function Space({ view, w, h, floor, paths, overview, fallback }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const current = useRef<ReturnType<typeof space> | null>(null)
  useLayoutEffect(() => {
    const el = canvas.current!
    el.addEventListener('webglcontextlost', fallback)
    try {
      current.current = space(el)
    } catch {
      fallback()
    }
    return () => {
      el.removeEventListener('webglcontextlost', fallback)
      current.current?.dispose()
      current.current = null
    }
  }, [])
  useLayoutEffect(() => {
    current.current?.setGeometry(paths)
  }, [paths])
  useLayoutEffect(() => {
    current.current?.draw(view, w, h, floor, overview)
  }, [view, w, h, floor, paths, overview])
  return <canvas ref={canvas} className="space" aria-hidden />
}

export function Axes({
  rotation,
  rotate,
}: {
  rotation: Quaternion
  rotate: (rotation: Quaternion) => void
}) {
  const inv = rotation.clone().invert()
  const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)]
  const presets = [new Euler(0, Math.PI / 2, 0), new Euler(-Math.PI / 2, 0, 0), new Euler()]
  return (
    <svg className="axes" width={84} height={84} viewBox="-42 -42 84 84">
      {axes
        .map((v, i) => ({ v: v.applyQuaternion(inv), i }))
        .sort((a, b) => a.v.z - b.v.z)
        .map(({ v, i }) => {
          const x = v.x * 29,
            y = -v.y * 29,
            c = ['#e88a84', '#b7e394', '#85b6ff'][i]
          return (
            <g key={i} onClick={() => rotate(new Quaternion().setFromEuler(presets[i]))}>
              <title>{['Вид сбоку', 'Вид сверху', 'Вид спереди'][i]}</title>
              <line x1={-x} y1={-y} x2={x} y2={y} stroke={c} opacity=".8" strokeWidth="1.6" />
              <circle cx={-x} cy={-y} r="3" fill={c} opacity=".7" />
              <circle cx={x} cy={y} r="8" fill={c} />
              <text x={x} y={y + 3.3} textAnchor="middle" fill="#10191d" fontSize="10" fontWeight="700">
                {'XYZ'[i]}
              </text>
            </g>
          )
        })}
    </svg>
  )
}
