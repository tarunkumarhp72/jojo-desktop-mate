/** A fork of lightning: the way down and its branches, as lists of points. */
export interface Fork {
  trunk: [number, number][]
  branches: [number, number][][]
}

/** A crooked line from one point to another, broken again and again at its middle. */
function crooked(from: [number, number], to: [number, number], bend: number): [number, number][] {
  let points: [number, number][] = [from, to]
  for (let round = 0, sway = bend; round < 6; round++, sway *= 0.52) {
    points = points.flatMap((point, i): [number, number][] => {
      const next = points[i + 1]
      if (!next) return [point]
      const along = 0.35 + Math.random() * 0.3
      const [dx, dy] = [next[0] - point[0], next[1] - point[1]]
      const length = Math.hypot(dx, dy) || 1
      const aside = (Math.random() - 0.5) * 2 * sway
      return [point, [point[0] + dx * along - (dy / length) * aside, point[1] + dy * along + (dx / length) * aside]]
    })
  }
  return points
}

export function fork(x: number, top: number, bottom: number): Fork {
  const tall = bottom - top
  const trunk = crooked([x, top], [x + (Math.random() - 0.5) * tall * 0.5, bottom], tall * 0.13)
  const branches = Array.from({ length: 3 + Math.floor(Math.random() * 3) }, () => {
    const at = Math.floor(trunk.length * (0.12 + Math.random() * 0.6))
    const from = trunk[at]
    const long = tall * (0.14 + Math.random() * 0.24)
    const side = Math.random() < 0.5 ? -1 : 1
    return crooked(from, [from[0] + side * long * (0.5 + Math.random() * 0.5), from[1] + long * (0.6 + Math.random() * 0.4)], long * 0.15)
  })
  return { trunk, branches }
}
