/** 纹理只在挂载/换主题时创建，Canvas 与 GPU 使用同一白芯柔边轮廓。 */
export function createSoftTexture(color = '#ffffff'): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, '#ffffff')
  gradient.addColorStop(0.12, '#ffffff')
  gradient.addColorStop(0.3, color)
  gradient.addColorStop(1, `${color}00`)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  return canvas
}
