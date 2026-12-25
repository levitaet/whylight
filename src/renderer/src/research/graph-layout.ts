export interface Point {
  x: number
  y: number
}

export interface LinkedPair {
  from: string
  to: string
}

interface Size {
  width: number
  height: number
}

const STEPS = 240
const MARGIN = 48

/**
 * Places nodes so that linked ones are near each other and the others keep their distance
 * (Fruchterman and Reingold). The same input always gives the same picture.
 */
export function layoutGraph(
  ids: readonly string[],
  pairs: readonly LinkedPair[],
  { width, height }: Size
): Map<string, Point> {
  const center = { x: width / 2, y: height / 2 }
  if (ids.length <= 1) return new Map(ids.map((id) => [id, center]))

  const points = ids.map((_, index) => {
    const angle = (2 * Math.PI * index) / ids.length
    return { x: Math.cos(angle), y: Math.sin(angle) }
  })
  const indexOf = new Map(ids.map((id, index) => [id, index]))
  const edges = pairs.flatMap(({ from, to }) => {
    const [a, b] = [indexOf.get(from), indexOf.get(to)]
    return a === undefined || b === undefined || a === b ? [] : [[a, b] as const]
  })
  const ideal = 1 / Math.sqrt(ids.length)

  for (let step = 0; step < STEPS; step++) {
    const moves = points.map(() => ({ x: 0, y: 0 }))
    const push = (a: number, b: number, strength: (distance: number) => number): void => {
      const dx = points[a].x - points[b].x
      const dy = points[a].y - points[b].y
      const distance = Math.max(Math.hypot(dx, dy), 1e-3)
      const force = strength(distance) / distance
      moves[a].x += dx * force
      moves[a].y += dy * force
      moves[b].x -= dx * force
      moves[b].y -= dy * force
    }
    for (let a = 0; a < points.length; a++) {
      for (let b = a + 1; b < points.length; b++) push(a, b, (d) => (ideal * ideal) / d)
    }
    for (const [a, b] of edges) push(a, b, (d) => -(d * d) / ideal)

    const largestMove = 0.2 * (1 - step / STEPS)
    points.forEach((point, index) => {
      const { x, y } = moves[index]
      const scale = Math.min(1, largestMove / Math.max(Math.hypot(x, y), 1e-9))
      // Groups without links between them would drift apart for ever.
      point.x = (point.x + x * scale) * 0.99
      point.y = (point.y + y * scale) * 0.99
    })
  }
  const fitted = fit(points, { width, height })
  return new Map(ids.map((id, index) => [id, fitted[index]]))
}

/** Stretches the drawing over the space there is. */
function fit(points: readonly Point[], { width, height }: Size): Point[] {
  const scale = (values: number[], size: number): ((value: number) => number) => {
    const [low, high] = [Math.min(...values), Math.max(...values)]
    const span = high - low
    return (value) =>
      span < 1e-6 ? size / 2 : MARGIN + ((value - low) / span) * (size - 2 * MARGIN)
  }
  const toX = scale(
    points.map(({ x }) => x),
    width
  )
  const toY = scale(
    points.map(({ y }) => y),
    height
  )
  return points.map(({ x, y }) => ({ x: toX(x), y: toY(y) }))
}

export interface DrawnEdge {
  key: string
  from: string
  to: string
  /** Several links between the same papers in the same direction share a line. */
  label: string
  path: string
  middle: Point
}

const BEND = 0.12
const NODE_GAP = 14

/** Lines bend a little, so that links in both directions don't cover each other. */
export function drawEdges(
  edges: readonly (LinkedPair & { label: string })[],
  positions: ReadonlyMap<string, Point>
): DrawnEdge[] {
  const groups = Map.groupBy(edges, ({ from, to }) => `${from} ${to}`)
  return [...groups].flatMap(([key, group]) => {
    const { from, to } = group[0]
    const [start, end] = [positions.get(from), positions.get(to)]
    if (!start || !end) return []
    const [dx, dy] = [end.x - start.x, end.y - start.y]
    const control = {
      x: (start.x + end.x) / 2 - dy * BEND * 2,
      y: (start.y + end.y) / 2 + dx * BEND * 2
    }
    const [tail, head] = [towards(start, control), towards(end, control)]
    return {
      key,
      from,
      to,
      label: [...new Set(group.map(({ label }) => label))].join(', '),
      path: `M ${tail.x} ${tail.y} Q ${control.x} ${control.y} ${head.x} ${head.y}`,
      middle: {
        x: (start.x + end.x + 2 * control.x) / 4,
        y: (start.y + end.y + 2 * control.y) / 4
      }
    }
  })
}

/** Starts and ends lines beside the dots instead of under them. */
function towards(from: Point, to: Point): Point {
  const distance = Math.max(Math.hypot(to.x - from.x, to.y - from.y), 1e-3)
  const step = Math.min(NODE_GAP / distance, 0.4)
  return { x: from.x + (to.x - from.x) * step, y: from.y + (to.y - from.y) * step }
}
