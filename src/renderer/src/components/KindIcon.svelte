<script lang="ts">
  import { KIND_ICONS } from './kind-icons'

  interface Props {
    icon: string
    size?: number
  }
  const { icon, size = 15 }: Props = $props()

  const Icon = $derived(KIND_ICONS[icon] ?? KIND_ICONS.flag)
</script>

<Icon {size} />
