import type { ReadThrough } from '../../../shared/entities'

export const readThroughLabel = ({ number, name }: ReadThrough): string =>
  name ?? `Read-through ${number}`
