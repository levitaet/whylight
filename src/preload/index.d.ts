import type { WhylightApi } from '../shared/api'

declare global {
  interface Window {
    whylight: WhylightApi
  }
}
