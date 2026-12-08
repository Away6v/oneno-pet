import { clamp, mix, oval, smoothStep } from './drawUtils';

// 640.gif 的眼口与 641.gif 的音符节奏，全部以纯矢量路径实时绘制。
const frameMs = 80;
const relaxMs = 330;
const wakeMs = 260;
const noteRise = 13;
const staticFrame = 4;
const whistleInk = '#4a251f';
const noteColor = '#fee15a';

type FaceOffset = readonly [eyes: number, mouth: number];
const lookRight: FaceOffset = [1.14, 1.36];
const lookLeft: FaceOffset = [-2.66, -1.36];
const faceOffsets: readonly FaceOffset[] = [
  ...Array<FaceOffset>(10).fill(lookRight),
  [0.38, 0.68], [-0.76, 0], [-1.52, -0.68],
  ...Array<FaceOffset>(18).fill(lookLeft),
  [-1.52, -0.34], [-0.76, 0], [0.38, 1.02],
  ...Array<FaceOffset>(8).fill(lookRight),
];
const frameCount = faceOffsets.length;
const clipDurationMs = frameCount * frameMs;
const headOffsetFrames = new Set([0, 1, 2, 5, 6, 7, 8, 10, 11, 12, 31, 32, 33, 35, 36, 37, 38, 41]);
const tallMouthFrames = new Set([0, 1, 2, 11, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 32, 41]);
const halfBlinkFrames = new Set([10, 12, 31, 33]);
const closedBlinkFrames = new Set([11, 32]);

const whistleMouthPath = new Path2D('M 3.2 -7.0 C -2.2 -7.4 -2.8 -1.8 0.2 -0.2 C -3.0 1.4 -2.4 7.4 3.2 7.2');

// 5 个依次飘出的金色八分音符（272×330 原图集坐标系，1:1 对齐旧坐标与节奏，28–29 帧自然留白）。
interface NoteTrack {
  start: number;
  startX: number;
  driftX: number;
  endY: number;
}

const noteLife = 12;
const noteTracks: readonly NoteTrack[] = [
  { start: -2.0, startX: 164, driftX: 124, endY: 26 },
  { start: 6.0, startX: 176, driftX: 92, endY: 14 },
  { start: 16.0, startX: 152, driftX: 128, endY: 26 },
  { start: 30.0, startX: 150, driftX: 124, endY: 32 },
  { start: 40.0, startX: 168, driftX: 100, endY: 20 },
];

export const whistleEnterMs = 290;
export const whistleDurationMs = whistleEnterMs + clipDurationMs + relaxMs;

export interface WhistlePose {
  frame: number;
  tick: number;
  amount: number;
  headRise: number;
  note?: { opacity: number; lift: number };
}

function headOffsetAt(frame: number): number {
  return headOffsetFrames.has(frame) ? 0.48 : 0;
}

export function whistlePoseAt(elapsedMs: number, reducedMotion: boolean): WhistlePose | null {
  if (reducedMotion) {
    return {
      frame: staticFrame,
      tick: staticFrame,
      amount: 1,
      headRise: -2 + headOffsetAt(staticFrame),
      note: { opacity: 1, lift: 0 },
    };
  }
  if (elapsedMs <= 0 || elapsedMs >= whistleDurationMs) return null;

  const clipMs = elapsedMs - whistleEnterMs;
  const tail = clamp((clipMs - clipDurationMs) / relaxMs);
  const remaining = 1 - smoothStep(tail);
  const amount = smoothStep(elapsedMs / whistleEnterMs) * remaining;
  const time = clamp(clipMs, 0, frameMs * (frameCount - 1));
  const tick = time / frameMs;
  const frame = Math.floor(tick);
  const next = Math.min(frameCount - 1, frame + 1);
  const fraction = tick - frame;
  return {
    frame,
    tick,
    amount,
    headRise: -2 * amount + mix(headOffsetAt(frame), headOffsetAt(next), fraction) * amount,
    note: clipMs >= 0 ? { opacity: remaining, lift: tail * noteRise } : undefined,
  };
}

export function whistleExitPoseAt(from: WhistlePose, elapsedMs: number): WhistlePose | null {
  const progress = smoothStep(elapsedMs / wakeMs);
  if (progress === 1) return null;

  const remaining = 1 - progress;
  return {
    frame: from.frame,
    tick: from.tick,
    amount: from.amount * remaining,
    headRise: from.headRise * remaining,
    note: from.note ? { opacity: from.note.opacity * remaining, lift: from.note.lift + noteRise * progress } : undefined,
  };
}

export function drawWhistleEye(ctx: CanvasRenderingContext2D, x: number, y: number, pose: WhistlePose): void {
  const { frame, amount } = pose;
  if (amount <= 0.48) {
    oval(ctx, x, y, 6.9, mix(7.2, 1, smoothStep(amount / 0.48)));
    return;
  }

  const open = smoothStep((amount - 0.48) / 0.52);
  const scale = 0.74;
  const scaleY = scale * mix(0.1, 1, open);
  const offset = faceOffsets[frame][0] * amount;

  ctx.save();
  ctx.translate(x + offset, y);
  ctx.scale(scale, scaleY);
  ctx.strokeStyle = whistleInk;
  ctx.fillStyle = whistleInk;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (closedBlinkFrames.has(frame)) {
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-11, 0.5);
    ctx.lineTo(11, 0.5);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const halfBlink = halfBlinkFrames.has(frame);
  const rx = halfBlink ? 12.6 : 13.4;
  const ry = halfBlink ? 7.4 : 10.7;

  ctx.beginPath();
  ctx.ellipse(0, 0.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = whistleInk;
  const gazeDir = frame >= 13 && frame <= 30 ? -1 : 1;
  const pupilX = halfBlink ? 0.4 : gazeDir * 6.4;
  const pupilY = halfBlink ? -2.2 : -6.1;
  const pupilR = halfBlink ? 7.2 : 8.4;
  ctx.beginPath();
  ctx.arc(pupilX, pupilY, pupilR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(0, 0.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawWhistleMouth(ctx: CanvasRenderingContext2D, smile: Path2D, pose: WhistlePose): void {
  const { frame, amount } = pose;
  if (amount <= 0.49) {
    const p = smoothStep(amount / 0.49);
    ctx.save();
    ctx.translate(111, 114.7);
    ctx.scale(mix(1, 0.28, p), mix(1, 0.21, p));
    ctx.translate(-111, -114.7);
    ctx.stroke(smile);
    ctx.restore();
    return;
  }

  const open = smoothStep((amount - 0.49) / 0.51);
  const scale = 0.69;
  const puckerY = tallMouthFrames.has(frame) ? 1.04 : 0.92;
  const scaleY = scale * mix(0.13, 1, open) * puckerY;
  const offset = faceOffsets[frame][1] * amount;

  ctx.save();
  ctx.translate(110 + offset, 117);
  ctx.scale(scale, scaleY);
  ctx.strokeStyle = whistleInk;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(whistleMouthPath);
  ctx.restore();
}

function drawEighthNote(ctx: CanvasRenderingContext2D, tailProgress: number): void {
  ctx.fillStyle = noteColor;
  ctx.strokeStyle = noteColor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 饱满微斜的符头
  ctx.save();
  ctx.translate(-10.5, 17.5);
  ctx.rotate(-0.18);
  ctx.beginPath();
  ctx.ellipse(0, 0, 13.8, 10.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 略向右倾的符干与小弯符尾
  ctx.beginPath();
  ctx.moveTo(0.2, 16.5);
  ctx.lineTo(5.2, -26.5);
  ctx.lineWidth = 7.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(4.8, -26.5);
  ctx.quadraticCurveTo(9.5, -18.0, 18.8, -14.2);
  ctx.lineWidth = 6.8;
  ctx.stroke();

  // 补实符干与符尾转角，还原手绘厚实感
  ctx.beginPath();
  ctx.moveTo(2.4, -27.5);
  ctx.lineTo(8.8, -26.5);
  ctx.lineTo(13.5, -16.8);
  ctx.lineTo(3.4, -14.5);
  ctx.closePath();
  ctx.fill();

  // 音符刚吹出时的金色小尾巴（随飘起迅速收短消失）
  if (tailProgress > 0.02) {
    const startX = 11.5;
    const startY = 26.5;
    const midX = mix(startX, 22.5, tailProgress);
    const midY = mix(startY, 41.0, tailProgress);
    const endX = mix(startX, 37.5, tailProgress);
    const endY = mix(startY, 49.0, tailProgress);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(midX, midY, endX, endY);
    ctx.lineWidth = 4.2 * mix(0.75, 1, tailProgress);
    ctx.stroke();
  }
}

export function drawWhistleNotes(ctx: CanvasRenderingContext2D, pose: WhistlePose, visibility: number): void {
  const { tick, note } = pose;
  if (!note || visibility === 0) return;

  const scale = 0.69;
  const baseAlpha = note.opacity * visibility;

  ctx.save();
  ctx.translate(83 - 71 * scale - note.lift * 0.28, 107 - 145 * scale - note.lift);
  ctx.scale(scale * 0.5, scale * 0.5);

  for (const track of noteTracks) {
    const age = tick - track.start;
    if (age < 0 || age >= noteLife) continue;

    const u = age / noteLife;
    const noteX = track.startX - track.driftX * (1 - (1 - u) ** 1.45);
    const noteY = mix(280, track.endY, u ** 1.05);
    const noteScale = mix(0.72, 1.0, smoothStep(age / 2.4));
    const fadeIn = smoothStep((age + 0.35) / 0.45);
    const fadeOut = 1 - smoothStep((age - 8.6) / 3.4);
    const alpha = baseAlpha * fadeIn * fadeOut;
    if (alpha <= 0.01) continue;

    // 前 2.2 帧伸展小尾巴，2.2–3.8 帧快速收回
    const tailProgress = age < 3.8
      ? smoothStep(age / 1.1) * (1 - smoothStep((age - 2.0) / 1.8))
      : 0;

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(noteX, noteY);
    ctx.scale(noteScale, noteScale);
    drawEighthNote(ctx, tailProgress);
    ctx.restore();
  }

  ctx.restore();
}
