export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Joins boxes that touch on the same line, so a highlight has one box per line and column. */
export function mergeLines(boxes: readonly Box[], gap = 6): Box[] {
  const sorted = [...boxes].sort((a, b) => a.top - b.top || a.left - b.left)
  const lines: Box[] = []
  for (const { left, top, right, bottom } of sorted) {
    const line = lines.find(
      (candidate) =>
        isSameLine(candidate, { left, top, right, bottom }) &&
        left <= candidate.right + gap &&
        right >= candidate.left - gap
    )
    if (line) {
      line.left = Math.min(line.left, left)
      line.top = Math.min(line.top, top)
      line.right = Math.max(line.right, right)
      line.bottom = Math.max(line.bottom, bottom)
    } else {
      lines.push({ left, top, right, bottom })
    }
  }
  return lines
}

function isSameLine(a: Box, b: Box): boolean {
  const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return overlap > 0.5 * Math.min(a.bottom - a.top, b.bottom - b.top)
}
