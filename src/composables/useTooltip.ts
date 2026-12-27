import { reactive } from 'vue'

const tipState = reactive({
  visible: false,
  pinned: false,
  entityKey: '',
  x: 0,
  y: 0,
})

function clampPos(cx: number, cy: number) {
  const w = 340
  const h = 280
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1400
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900
  const x = cx + 18 + w > vw ? Math.max(12, cx - w - 16) : Math.max(12, cx + 16)
  const y = cy + 16 + h > vh ? Math.max(12, vh - h - 16) : Math.max(12, cy + 16)
  return { x, y }
}

export function useTooltip() {
  function show(key: string, ev: MouseEvent | FocusEvent, pin = false) {
    if (!key) return
    if (tipState.pinned && !pin) return
    let cx = 240
    let cy = 180
    if ('clientX' in ev && (ev.clientX || ev.clientY)) {
      cx = ev.clientX
      cy = ev.clientY
    } else if (ev.target instanceof HTMLElement) {
      const rect = ev.target.getBoundingClientRect()
      cx = rect.right
      cy = rect.top
    }
    const pos = clampPos(cx, cy)
    tipState.entityKey = key
    tipState.x = pos.x
    tipState.y = pos.y
    tipState.visible = true
    if (pin) tipState.pinned = true
  }

  function move(ev: MouseEvent) {
    if (!tipState.visible || tipState.pinned) return
    const pos = clampPos(ev.clientX, ev.clientY)
    tipState.x = pos.x
    tipState.y = pos.y
  }

  function hide(force = false) {
    if (tipState.pinned && !force) return
    tipState.visible = false
    if (force) tipState.pinned = false
  }

  return { tipState, show, move, hide }
}
