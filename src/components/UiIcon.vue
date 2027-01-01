<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  name: string
}>()

const paths = computed<string[]>(() => {
  switch (props.name) {
    // Classes
    case 'cls:all':
      return ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z']
    case 'cls:Witch':
      return ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z']
    case 'cls:Ranger':
      return ['M5 19C7 11 11 7 19 5', 'M5 19L19 5', 'M15 5h4v4', 'M5 19l-2 2']
    case 'cls:Duelist':
      return ['M14.5 17.5L3 6V3h3l11.5 11.5', 'M13 19l6-6', 'M16 16l4 4', 'M19 21l2-2']
    case 'cls:Shadow':
      return ['M18 4L8 14', 'M18 4l2 2-10 10-3 1 1-3L18 4z', 'M6 16l2 2', 'M4 20l3-3']
    case 'cls:Warrior':
      return ['M12 3l7 3v5c0 4.5-3 7.5-7 10-4-2.5-7-5.5-7-10V6l7-3z', 'M12 8v8', 'M9 11h6']
    case 'cls:Sorceress':
      return ['M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3z']
    case 'cls:Huntress':
      return ['M4 20L19 5', 'M14 5h5v5', 'M9 15l3 3']
    case 'cls:Mercenary':
      return ['M12 2v4', 'M12 18v4', 'M2 12h4', 'M18 12h4', 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z']
    case 'cls:Monk':
      return ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 3a4.5 4.5 0 0 0 0 9 4.5 4.5 0 0 1 0 9']
    case 'cls:Druid':
      return ['M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z', 'M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12']

    // Categories & actions
    case 'cat:all':
      return ['M12 2L2 7l10 5 10-5-10-5z', 'M2 12l10 5 10-5', 'M2 17l10 5 10-5']
    case 'cat:popular':
      return ['M3 18h18l-2-10-4 4-3-6-3 6-4-4-2 10z']
    case 'cat:elemental':
      return ['M12 3c.5 3-1 5-2.5 6.5C8 11 7 12.8 7 15a5 5 0 0 0 10 0c0-3-2-5.5-2-8-.8 1.5-1.5 2-2 2-.2-2-.5-4-1-6z']
    case 'cat:chaos':
      return ['M12 3a7 7 0 0 0-4 12.7V18a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3A7 7 0 0 0 12 3z', 'M9.5 11.5h.01', 'M14.5 11.5h.01', 'M10 16h4']
    case 'cat:physical':
      return ['M4 20l11-11', 'M14 4l6 6-3 3-6-6 3-3z']
    case 'cat:bow':
      return ['M5 19C7 11 11 7 19 5', 'M5 19L19 5', 'M15 5h4v4']
    case 'cat:spear':
      return ['M4 20L19 5', 'M13 5h6v6']
    case 'cat:trigger':
      return ['M13 2L4 14h7l-1 8 10-12h-7l0-8z']
    case 'cat:staff':
      return ['M5 20L15 10', 'M17.5 6.5m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0']
    case 'cat:tech':
      return ['M9 3h6', 'M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3', 'M8.5 15h7']
    case 'cat:fav':
      return ['M12 3l2.7 5.5 6 .9-4.4 4.2 1 6L12 16.8 6.7 19.6l1-6L3.3 9.4l6-.9L12 3z']
    case 'cat:trap':
      return ['M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01']
    case 'action:share':
      return ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71']
    case 'action:check':
      return ['M20 6L9 17l-5-5']
    case 'action:thumb-up':
      return ['M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z', 'M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3']
    case 'action:thumb-down':
      return ['M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z', 'M17 2h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17']
    case 'action:chevron-down':
      return ['M6 9l6 6 6-6']
    case 'action:external':
      return ['M15 3h6v6', 'M10 14L21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6']
    case 'action:file-plus':
      return ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M12 18v-6', 'M9 15h6']
    case 'action:wrench':
      return ['M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z']
    case 'action:download':
      return ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3']
    default:
      return ['M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z']
  }
})
</script>

<template>
  <svg
    class="ui-ico"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(d, idx) in paths" :key="idx" :d="d" />
  </svg>
</template>
