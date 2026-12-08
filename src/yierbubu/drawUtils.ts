// 场景、待机动作与出场动画共用的插值、缓动和绘图小工具。

export const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const mix = (from: number, to: number, weight: number) => from + (to - from) * weight;

export function smoothStep(value: number): number {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(value: number): number {
  return 1 - (1 - clamp(value)) ** 3;
}

export function easeInCubic(value: number): number {
  return clamp(value) ** 3;
}

export function easeInOutCubic(value: number): number {
  const t = clamp(value);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function easeOutBack(value: number, overshoot = 1.70158): number {
  const t = clamp(value) - 1;
  return 1 + t * t * ((overshoot + 1) * t + overshoot);
}

export function bell(progress: number, start: number, peak: number, end: number): number {
  if (progress <= start || progress >= end) return 0;
  return progress < peak
    ? smoothStep((progress - start) / (peak - start))
    : 1 - smoothStep((progress - peak) / (end - peak));
}

export function plateau(progress: number, inStart: number, inEnd: number, outStart: number, outEnd: number): number {
  if (progress <= inStart || progress >= outEnd) return 0;
  if (progress < inEnd) return smoothStep((progress - inStart) / (inEnd - inStart));
  if (progress <= outStart) return 1;
  return 1 - smoothStep((progress - outStart) / (outEnd - outStart));
}

export function oval(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  tilt = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, tilt, 0, Math.PI * 2);
  ctx.fill();
}

// 裁掉键盘后沿（略向右下倾斜的透视线）以下的区域。
export function clipAboveKeyboard(ctx: CanvasRenderingContext2D, extraY = 0): void {
  const yAt = (x: number) => 350 + (x - 328) * 0.047 + extraY;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(600, 0);
  ctx.lineTo(600, yAt(600));
  ctx.lineTo(0, yAt(0));
  ctx.closePath();
  ctx.clip();
}
