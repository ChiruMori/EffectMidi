/** 将 Canvas 缓冲区与其 CSS 尺寸保持一致，便于叠加画布共享坐标。 */
export function resizeCanvasToElement(canvas: HTMLCanvasElement): void {
  canvas.width = canvas.clientWidth
  canvas.height = canvas.clientHeight
}
