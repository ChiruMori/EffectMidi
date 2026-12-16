import type { VisualEffects } from '@renderer/config/visualEffects'
import { getMidColor } from '@renderer/common/colors'

interface NoteShape {
  x: number
  y: number
  width: number
  height: number
}

/** 玻璃只填极淡透明色，立体感来自两层细描边及内侧反光，不用实心色块冒充。 */
function crystal(ctx: CanvasRenderingContext2D, note: NoteShape, gradient: CanvasGradient): void {
  const { x, y, width, height } = note
  ctx.beginPath()
  ctx.roundRect(x + 1, y, Math.max(1, width - 2), height, Math.min(6, width / 3, height / 2))
  ctx.fillStyle = '#ffffff07'
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.globalAlpha = 0.18
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.globalAlpha = 0.95
  ctx.strokeStyle = gradient
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x + 4, y + Math.min(7, height / 2))
  ctx.lineTo(x + 4, y + Math.max(height - 7, height / 2))
  ctx.strokeStyle = '#ffffffb0'
  ctx.lineWidth = 0.8
  ctx.stroke()
}

function softEndpoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string
): void {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
  glow.addColorStop(0, '#ffffff')
  glow.addColorStop(0.2, `${color}ee`)
  glow.addColorStop(1, `${color}00`)
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}

/** 三种方案共享生命周期，但不共享形状：实心、空心玻璃、双星细虚线。 */
export function paintWaterfallNote(
  ctx: CanvasRenderingContext2D,
  note: NoteShape,
  style: VisualEffects['waterfallStyle'],
  main: string,
  sub: string
): void {
  if (style === 'off' || note.height <= 0 || note.width <= 0) return
  const { x, y, width, height } = note
  const gradient = ctx.createLinearGradient(x, y, x, y + height)
  gradient.addColorStop(0, main)
  gradient.addColorStop(1, sub)
  ctx.save()
  ctx.globalAlpha = 0.8
  if (style === 'crystal') crystal(ctx, note, gradient)
  else if (style === 'constellation') {
    const radius = Math.min(10, width * 0.65)
    const center = x + width / 2
    const inset = Math.min(radius * 0.45, height / 2)
    ctx.beginPath()
    ctx.setLineDash([3, 5])
    ctx.moveTo(center, y + inset)
    ctx.lineTo(center, y + height - inset)
    ctx.strokeStyle = gradient
    ctx.shadowColor = getMidColor(0.5, main, sub)
    ctx.shadowBlur = 7
    ctx.globalAlpha = 0.7
    ctx.lineWidth = 2.5
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
    ctx.beginPath()
    ctx.setLineDash([3, 5])
    ctx.moveTo(center, y + inset)
    ctx.lineTo(center, y + height - inset)
    ctx.lineWidth = 1
    ctx.strokeStyle = gradient
    ctx.stroke()
    ctx.setLineDash([])
    softEndpoint(ctx, center, y + inset, radius, main)
    softEndpoint(ctx, center, y + height - inset, radius, sub)
  } else {
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, Math.min(5, height / 2))
    ctx.fillStyle = gradient
    ctx.fill()
    ctx.strokeStyle = '#ffffffb0'
    ctx.lineWidth = 1
    ctx.stroke()
  }
  ctx.restore()
}
