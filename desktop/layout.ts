import { graph, type Family, type Layout, type Person, year } from '../src/model'

// World units are independent of the current camera. The Y axis is linear in UTC days.
export const timeY = (date: string) =>
  ((Date.parse(date.length === 4 ? date + '-07-02' : date) - Date.UTC(1970, 0, 1)) / 86400000 / 365.2425) *
  8
export function layout(f: Family): Layout {
  const { person, info, siblings } = graph(f)
  const out: Layout = {}
  let origin = 0
  for (const tree of f.trees) {
    const group = f.people.filter((p) => p.tree === tree.id)
    const occupied: Person[] = []
    const y = new Map<string, number>()
    for (const p of group)
      if (p.birth) y.set(p.id, p.until ? (timeY(p.birth) + timeY(p.until)) / 2 : timeY(p.birth))
    // Propagate bounds across undated chains without inventing birth assertions.
    function bound(p: Person, up: boolean): number {
      if (y.has(p.id)) return y.get(p.id)!
      const next = up ? info[p.id].kids : info[p.id].parents
      const values = next.map((q) => bound(q, up))
      return up ? Math.min(...values) : Math.max(...values)
    }
    for (const p of group)
      if (!p.birth) {
        const lo = bound(p, false),
          hi = bound(p, true)
        y.set(
          p.id,
          Number.isFinite(lo)
            ? Math.min(lo + 216, (lo + hi) / 2)
            : Number.isFinite(hi)
              ? hi - 216
              : (info[p.id].partners.map((q) => y.get(q.id)).find((v) => v != null) ?? 0),
        )
      }
    function put(p: Person | undefined, slot: number, z: number, direction = 0) {
      if (!p || out[p.id]) return
      const h = y.get(p.id)!
      const blocked = (s: number) =>
        occupied.some(
          (q) => Math.abs(out[q.id].y - h) < 86 && Math.abs(out[q.id].x - (origin + s * 228)) < 207,
        )
      let s = slot
      for (let i = 1; blocked(s); i++)
        s = slot + (direction ? direction * i : (i % 2 ? 1 : -1) * Math.ceil(i / 2))
      out[p.id] = { x: origin + s * 228, y: h, z, inferred: !p.birth }
      occupied.push(p)
    }
    const root = person(tree.center)
    const home = info[root.id]
    const slot = (p: Person) => (out[p.id].x - origin) / 228
    put(root, home.partners.length ? -0.5 : 0, 0)
    home.partners.forEach((p, i) => put(p, i + 0.5, 24, 1))
    const line = (list: Person[], mid: number, z: number, spread = 1) => {
      let last = -Infinity
      list.forEach((p, i) => {
        const s = Math.max(last + 0.99, mid + (i - (list.length - 1) / 2) * spread)
        put(p, s, z + (i - list.length / 2) * 35, 1)
        last = slot(p)
      })
    }
    line(home.kids, 0, 110)
    line(home.parents, 0, -120)
    home.parents.forEach((p, i) => line(info[p.id].parents, (i - 0.5) * 2, -240))
    const sib = siblings(root.id).sort((a, b) => year(a.birth) - year(b.birth))
    sib
      .filter((p) => p.birth && p.birth < root.birth)
      .reverse()
      .forEach((p, i) => put(p, -1.5 - i, -45, -1))
    sib.filter((p) => !p.birth || p.birth >= root.birth).forEach((p, i) => put(p, 1.5 + i, 70, 1))

    // Expand outward from the central branch, grouping spouses and ordered children.
    for (const p of occupied) {
      const s = slot(p),
        dir = s < 0 ? -1 : 1,
        d = out[p.id].z
      const family = info[p.id]
      family.partners.forEach((q, i) => put(q, s + (i + 1) * dir, d + 28, dir))
      line(family.parents, 2 * s, d - 155)
      for (const u of family.unions) {
        const kids = family.kids.filter((q) => f.links.some((l) => l.b === q.id && l.union === u.id))
        const center = (slot(person(u.a)) + slot(person(u.b))) / 2
        const spread = kids.some((q) => info[q.id].kids.length) ? 2 : 1
        if (!kids.some((q) => out[q.id])) {
          const width = ((kids.length - 1) * spread) / 2
          const start = dir < 0 ? Math.min(center, -2.5 - width) : Math.max(center, 2.5 + width)
          const ordered = dir < 0 ? [...kids].reverse() : kids
          let edge = start - dir * (width + spread)
          ordered.forEach((q, i) => {
            put(q, edge + dir * spread, d + 147 + i * dir * 52, dir)
            edge = slot(q)
          })
        } else {
          for (const q of kids) {
            if (out[q.id]) continue
            const before = kids
              .slice(0, kids.indexOf(q))
              .reverse()
              .find((k) => out[k.id])
            const after = kids.slice(kids.indexOf(q) + 1).find((k) => out[k.id])
            put(q, before ? slot(before) + 1 : after ? slot(after) - 1 : s, d + 132, before ? 1 : -1)
          }
        }
      }
      for (const q of family.kids) put(q, s, d + 150, dir)
    }
    for (const p of group) put(p, 0, 0)
    // A previously positioned sibling can fall between two newly inserted children.
    // Move the out-of-order suffix to the first free slots, keeping Y unchanged.
    for (const p of group) {
      const kids = info[p.id].kids
      for (let i = 1; i < kids.length; i++) {
        const q = kids[i],
          prev = out[kids[i - 1].id],
          point = out[q.id]
        if (point.x > prev.x) continue
        point.x = prev.x + 228
        while (
          group.some(
            (r) => r !== q && Math.abs(out[r.id].y - point.y) < 86 && Math.abs(out[r.id].x - point.x) < 207,
          )
        )
          point.x += 228
      }
    }
    const min = Math.min(...group.map((p) => out[p.id].x))
    for (const p of group) out[p.id].x += origin - min
    origin = Math.max(...group.map((p) => out[p.id].x)) + 1000
  }
  return out
}
