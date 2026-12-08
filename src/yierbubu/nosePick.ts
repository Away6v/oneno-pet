import { clamp, mix, oval, smoothStep } from './drawUtils';

type ScratchFrame = readonly [tipX: number, tipY: number]
  | readonly [tipX: number, tipY: number, markX: number, markY: number];

// 左右翻转后的参考帧坐标。最后一段低头看爪，原片在这里停留稍久。
const scratchFrames: readonly ScratchFrame[] = [
  [107.5, 139, 101.7, 134.3], [108.5, 137, 105.1, 131.4], [109, 140, 108, 133.6],
  [109.5, 141, 104.4, 137], [106, 143, 98.6, 140.5], [106, 141, 100, 137.1],
  [107.5, 139, 101.7, 134.3], [108.5, 137, 104.7, 131.6], [109, 140, 108.2, 133.7],
  [109.5, 141, 104.6, 136.8], [106, 143, 98.4, 140.5], [106, 141, 100.3, 137],
  [107.5, 139, 103.7, 133.8], [108, 137, 104.7, 132.1], [109, 140, 108.2, 133.8],
  [109.5, 141, 104.6, 136.8], [106, 143, 98.4, 140.5], [106.5, 141, 100.2, 137],
  [108, 139, 102.2, 134], [108.5, 137, 105.1, 132.1], [109, 140, 108.1, 133.8],
  [109.5, 141, 104.6, 136.8], [106, 143, 98.3, 140.5],
  [101.5, 149], [97, 156], [95, 158], [95, 160], [95, 160], [95, 160],
  [95, 160], [95, 160], [95, 158], [97, 156],
];
const frameDurations = scratchFrames.map((_, index) => index === 29 || index === 30 ? 180 : 90);
const eyeOpenDuringInspection = [1, 0.48, 0.045, 0.52, 1, 1, 1, 1, 1, 0.52, 0.045];
const lookDownFrame = 23;

const liftStartMs = 440;
const liftEndMs = liftStartMs + 680;
const scratchDurationMs = frameDurations.reduce((sum, duration) => sum + duration, 0);
const lowerStartMs = liftEndMs + scratchDurationMs;
const lowerEndMs = lowerStartMs + 640;
export const nosePickDurationMs = lowerEndMs + 440;

export interface NosePickPose {
  lift: number;
  expression: number;
  tipX: number;
  tipY: number;
  eyeOpen: number;
  lookDown: number;
  nostril: number;
  motionMark?: { x: number; y: number };
}

function scratchPoseAt(elapsedMs: number): NosePickPose {
  const lastFrame = scratchFrames.length - 1;
  let index = 0;
  while (index < lastFrame && elapsedMs >= frameDurations[index]) {
    elapsedMs -= frameDurations[index++];
  }
  const [x, y, markX, markY] = scratchFrames[index];
  const [nextX, nextY, nextMarkX, nextMarkY] = scratchFrames[Math.min(index + 1, lastFrame)];
  const fraction = clamp(elapsedMs / frameDurations[index]);
  const blend = smoothStep(fraction);
  const eyeIndex = index - (lookDownFrame - 1);
  const markBaseX = markX ?? nextMarkX;
  const markBaseY = markY ?? nextMarkY;

  return {
    lift: 1,
    expression: 1,
    tipX: (mix(x, nextX, blend) - 107.5) * 0.68,
    tipY: (mix(y, nextY, blend) - 139) * 0.72,
    eyeOpen: mix(eyeOpenDuringInspection[eyeIndex] ?? 1, eyeOpenDuringInspection[eyeIndex + 1] ?? 1, blend),
    lookDown: smoothStep((index + fraction - lookDownFrame) / 3),
    nostril: mix(markX === undefined ? 0 : 1, nextMarkX === undefined ? 0 : 1, blend),
    motionMark: markBaseX === undefined || markBaseY === undefined ? undefined : {
      x: 107.1 + (mix(markBaseX, nextMarkX ?? markBaseX, blend) - 101.7) * 0.69,
      y: 112.2 + (mix(markBaseY, nextMarkY ?? markBaseY, blend) - 134.3) * 0.69,
    },
  };
}

const stillPose = scratchPoseAt(0);
const lastScratchPose = scratchPoseAt(scratchDurationMs);

function lowerPose(from: NosePickPose, progress: number): NosePickPose {
  const remaining = 1 - smoothStep(progress);
  return {
    lift: from.lift * remaining,
    expression: from.expression * (1 - smoothStep((progress - 0.06) / 0.79)),
    tipX: from.tipX * remaining,
    tipY: from.tipY * remaining,
    eyeOpen: mix(from.eyeOpen, 1, smoothStep(progress / 0.34)),
    lookDown: from.lookDown * (1 - smoothStep(progress / 0.74)),
    nostril: from.nostril * (1 - smoothStep(progress / 0.18)),
    motionMark: from.motionMark,
  };
}

export function nosePickPoseAt(elapsedMs: number, reducedMotion: boolean): NosePickPose | null {
  if (elapsedMs >= nosePickDurationMs) return null;
  if (reducedMotion) return stillPose;
  if (elapsedMs <= liftStartMs || elapsedMs >= lowerEndMs) return null;
  if (elapsedMs < liftEndMs) {
    const progress = (elapsedMs - liftStartMs) / (liftEndMs - liftStartMs);
    const lift = smoothStep(progress);
    return {
      lift,
      expression: smoothStep((progress - 0.30) / 0.67),
      tipX: 0,
      tipY: 0,
      eyeOpen: 1,
      lookDown: 0,
      nostril: smoothStep((lift - 0.935) / 0.065),
    };
  }
  if (elapsedMs < lowerStartMs) return scratchPoseAt(elapsedMs - liftEndMs);
  return lowerPose(lastScratchPose, (elapsedMs - lowerStartMs) / (lowerEndMs - lowerStartMs));
}

export function nosePickExitPoseAt(from: NosePickPose, elapsedMs: number): NosePickPose | null {
  const duration = mix(140, 420, from.lift);
  if (elapsedMs >= duration) return null;
  return lowerPose(from, elapsedMs / duration);
}

export function nosePickNextFrameIn(elapsedMs: number, frameMs: number): number {
  if (elapsedMs < liftStartMs) return liftStartMs - elapsedMs;
  if (elapsedMs >= lowerEndMs) return nosePickDurationMs - elapsedMs;
  return Math.min(frameMs, lowerEndMs - elapsedMs);
}

export function drawNosePickEye(
  ctx: CanvasRenderingContext2D, x: number, y: number, rightEye: boolean, pose: NosePickPose,
): void {
  const { expression, eyeOpen, lookDown } = pose;
  const width = mix(7, 10.7, expression);
  const lid = mix(7.2, 2.8 + 3.5 * lookDown, expression) * eyeOpen;
  const lower = mix(7.2, 8.9, expression) * eyeOpen;
  const left = x - width;
  const right = x + width;
  y -= (rightEye ? 0.55 : 0.8) * expression;
  const eye = new Path2D();
  eye.moveTo(left, y);
  eye.bezierCurveTo(left, y - lid * 1.15, x - width * 0.6, y - lid, x, y - lid);
  eye.bezierCurveTo(x + width * 0.65, y - lid, right, y - lid * 0.95, right, y);
  eye.bezierCurveTo(right, y + lower * 0.66, x + width * 0.43, y + lower, x, y + lower);
  eye.bezierCurveTo(x - width * 0.53, y + lower, left, y + lower * 0.65, left, y);
  eye.closePath();

  ctx.save();
  ctx.clip(eye);
  ctx.fillStyle = '#fffdfa';
  ctx.fill(eye);
  ctx.fillStyle = ctx.strokeStyle;
  oval(ctx, x + expression * mix(-4.6, rightEye ? -1.8 : 2.1, lookDown),
    y + mix(0, 1 + 4.2 * lookDown, expression) * eyeOpen,
    mix(7.5, 6.45 + 0.25 * lookDown, expression), mix(7.6, 8.15 - lookDown, expression) * Math.max(0.5, eyeOpen));
  ctx.restore();
  ctx.lineWidth = mix(0.2, 2.55, expression);
  ctx.stroke(eye);
}

export function drawNosePickMouth(ctx: CanvasRenderingContext2D, smile: Path2D, expression: number): void {
  ctx.save();
  ctx.translate(-6.5 * expression, 12 * expression);
  ctx.lineWidth = mix(2.9, 2, expression);
  if (expression < 0.17) {
    ctx.stroke(smile);
  } else {
    ctx.translate(111, 113);
    const width = mix(8, 3.3, expression);
    const tip = mix(0, -1, expression);
    const peak = mix(0, -3.4, expression);
    const curve = mix(4, -3.8, expression);
    const innerCurve = mix(4, -3.4, expression);
    const bottom = mix(0, 1.75, expression);
    const mouth = new Path2D();
    mouth.moveTo(-width, tip);
    mouth.bezierCurveTo(-width * 0.83, curve, -width * 0.22, innerCurve, 0, peak);
    mouth.bezierCurveTo(width * 0.22, innerCurve, width * 0.83, curve, width, tip);
    mouth.bezierCurveTo(width * 1.08, bottom, width * 0.45, 1.5, 0, 1.5);
    mouth.bezierCurveTo(-width * 0.45, 1.5, -width * 1.08, bottom, -width, tip);
    ctx.save();
    ctx.fillStyle = '#f49f92';
    ctx.globalAlpha *= smoothStep((expression - 0.22) / 0.55);
    ctx.fill(mouth);
    ctx.restore();
    ctx.stroke(mouth);
  }
  ctx.restore();
}

const motionArc = new Path2D('M -2.5 1.15 Q -0.25 -1.45 2.75 -1.15');
const nostrilArc = new Path2D('M -3.7 -0.64 C -1.9 -1.9 1.9 -2 3.8 -0.72');

export function drawNosePickPaw(ctx: CanvasRenderingContext2D, pose: NosePickPose): void {
  const { lift, tipX, tipY, nostril, motionMark } = pose;
  if (motionMark && nostril > 0) {
    ctx.save();
    ctx.translate(motionMark.x, motionMark.y);
    ctx.globalAlpha *= 0.58 * nostril;
    ctx.strokeStyle = '#fff4e7';
    ctx.lineWidth = 1.15;
    ctx.stroke(motionArc);
    ctx.restore();
  }

  const lowered = 1 - lift;
  // 整只短爪贴着胸口内侧上划。轻轻晃动时，指尖的位移大于前臂根部。
  ctx.save();
  ctx.translate(111 + (14 + 8 * lift) * lowered, 118 + 56 * lowered);
  ctx.rotate(-0.22 * lowered);
  ctx.translate(-111, -118);
  const paw = new Path2D();
  const innerX = 114 + 0.35 * tipX;
  const innerY = 151 + 0.35 * tipY;
  paw.moveTo(innerX, innerY);
  paw.bezierCurveTo(109 + 0.72 * tipX, 142 + 0.72 * tipY, 103 + tipX, 126 + tipY, 107.6 + tipX, 119 + tipY);
  paw.bezierCurveTo(109 + tipX, 115.7 + tipY, 113.5 + tipX, 114.3 + tipY, 115.4 + 0.85 * tipX, 118.3 + 0.85 * tipY);
  paw.bezierCurveTo(123 + 0.56 * tipX, 117.6 + 0.56 * tipY, 133.4 + 0.14 * tipX, 120.2 + 0.14 * tipY, 140, 145);
  const fill = new Path2D(paw);
  fill.quadraticCurveTo(145, 151, 140, 155);
  fill.bezierCurveTo(132, 161, 123, 160, innerX, innerY);
  fill.closePath();
  ctx.fill(fill);
  ctx.lineWidth = 3.3;
  ctx.stroke(paw);

  if (nostril > 0) {
    // 鼻孔压在指尖最高处，中段叠住描边，两端略微伸出。
    ctx.translate(111.96 + 0.972 * tipX, 115.86 + 0.972 * tipY);
    ctx.scale(nostril, nostril);
    ctx.lineWidth = 1.95;
    ctx.stroke(nostrilArc);
  }
  ctx.restore();
}
