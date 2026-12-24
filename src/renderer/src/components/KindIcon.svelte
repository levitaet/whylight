<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open'
  import ChartColumn from '@lucide/svelte/icons/chart-column'
  import CircleQuestionMark from '@lucide/svelte/icons/circle-question-mark'
  import Flag from '@lucide/svelte/icons/flag'
  import Key from '@lucide/svelte/icons/key-round'
  import Lightbulb from '@lucide/svelte/icons/lightbulb'
  import Quote from '@lucide/svelte/icons/quote'
  import Star from '@lucide/svelte/icons/star'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Wrench from '@lucide/svelte/icons/wrench'
  import X from '@lucide/svelte/icons/x'
  import type { Component } from 'svelte'

  interface Props {
    icon: string
    size?: number
  }
  const { icon, size = 15 }: Props = $props()

  const ICONS: Record<string, Component<{ size?: number }>> = {
    key: Key,
    book: BookOpen,
    wrench: Wrench,
    chart: ChartColumn,
    warning: TriangleAlert,
    question: CircleQuestionMark,
    cross: X,
    bulb: Lightbulb,
    quote: Quote,
    star: Star
  }
  const Icon = $derived(ICONS[icon] ?? Flag)
</script>

<Icon {size} />
