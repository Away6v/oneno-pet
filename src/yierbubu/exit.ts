import { bearToScene, drawBearScene, drawWorkstation, ink, type Character, type Workstation } from './bearScene';
import { clamp, easeOutCubic, smoothStep } from './drawUtils';
import { drawKeyboard } from './keyboard';
import { drawMouse } from './mouse';

// 还原 697.gif（一二）与 698.gif（布布）的「蹬桌下班」退场动作：
// 0–160ms 静默态实心微沉起势 + 皱眉，160–2700ms 播放 #3–#23 蹬远旋转退场，
// 并在 #9 蹬桌瞬间同步触发键盘被蹬走滑动，#10 起以纯矢量笔触绘制「下班」。
export const exitMs = 2_700;

const frames = new Image();
frames.src = new URL('./assets/exit-frames.webp', import.meta.url).href;

// 640×560 高清无损图集（原始 240×210 区域的 8/3 倍超采样重建）：
// 6 列 × 7 行，前 20 格为一二（#3–#22），后 20 格为布布（#3–#22）。
const tileWidth = 640;
const tileHeight = 560;
const cols = 6;
const slotsPerCharacter = 20;
const startFrame = 3;
const endFrame = 23;
const lastBearFrame = 21;
const prepMs = 160;
const frameDurationMs = (exitMs - prepMs) / (endFrame - startFrame + 1);

const gifScale = 2.06;
const drawWidth = 240 * gifScale;
const drawHeight = 210 * gifScale;
const spriteX = 96;
const spriteY = 2;

const spriteFrame = document.createElement('canvas');
spriteFrame.width = tileWidth;
spriteFrame.height = tileHeight;
const spriteContext = spriteFrame.getContext('2d');
let cachedSlot = -1;

const noRub = { x: 0, y: 0, amount: 0 };

// 矢量「下班」手写笔触（在原始 240×240 GIF 坐标系中定位，避免低清位图白边与闪烁）。
const xiabanStrokes = new Path2D([
  // 下
  'M 14 49 Q 29 48 45 48',
  'M 29.5 49 Q 29.8 65 30.2 80',
  'M 35 59 Q 39.5 61.5 43.5 65',
  // 班：左「王」
  'M 10 101 Q 16.5 100.5 23 100',
  'M 11 113 Q 17 113 23 113',
  'M 17 101 L 17.5 126.5',
  'M 11 128 Q 17.5 127 24.5 125.5',
  // 班：中「丶」与竖撇
  'M 28.5 107.5 L 28.5 115.5',
  'M 35 94 Q 34 114 32 130.5',
  // 班：右「王」
  'M 39.5 101.5 Q 46.5 101 52.5 100.5',
  'M 39 113.5 Q 46.5 113 53.5 113',
  'M 46.5 102 Q 46.2 114 45.5 127',
  'M 38.5 128 Q 47 127.5 55.5 127.5',
].join(' '));

function exitFramesReady(): boolean {
  return frames.complete && frames.naturalWidth > 0;
}

export function redrawWhenExitLoads(render: () => void): void {
  if (!frames.complete) frames.addEventListener('load', render, { once: true });
}

function drawTransitionBrows(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(82, 95);
  ctx.lineTo(90, 99);
  ctx.moveTo(140, 95);
  ctx.lineTo(132, 99);
  ctx.stroke();
  ctx.restore();
}

function drawSpriteFrame(
  ctx: CanvasRenderingContext2D,
  character: Character,
  frameIndex: number,
  rawFrame: number,
): void {
  if (!exitFramesReady() || frameIndex > lastBearFrame || !spriteContext) return;
  const localIndex = clamp(frameIndex - startFrame, 0, slotsPerCharacter - 1);
  const slot = localIndex + (character === '布布' ? slotsPerCharacter : 0);
  if (slot !== cachedSlot) {
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    // 先按原尺寸复制单帧，避免缩放时采到相邻格的像素。
    spriteContext.clearRect(0, 0, tileWidth, tileHeight);
    spriteContext.drawImage(frames, col * tileWidth, row * tileHeight, tileWidth, tileHeight,
      0, 0, tileWidth, tileHeight);
    cachedSlot = slot;
  }
  // 退场后段（#14–#17）顺滑补齐右侧 10px，确保角色完全滑出画布右缘而非在 x=590 处截断。
  const exitSlideX = 10 * smoothStep((rawFrame - 14) / 3);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(spriteFrame, spriteX + exitSlideX, spriteY, drawWidth, drawHeight);
  ctx.restore();
}

function drawXiabanText(ctx: CanvasRenderingContext2D, rawFrame: number): void {
  if (rawFrame < 10) return;
  const enter = clamp((rawFrame - 10) / 0.85);
  const pop = 0.84 + 0.16 * easeOutCubic(enter) + 0.04 * Math.sin(enter * Math.PI);
  const bobY = Math.sin((rawFrame - 10) * 0.95) * 1.1;

  ctx.save();
  ctx.globalAlpha *= smoothStep(enter * 1.4);
  ctx.translate(spriteX + 29 * gifScale, spriteY + 90 * gifScale + bobY);
  ctx.scale(gifScale * pop, gifScale * pop);
  ctx.translate(-32, -90);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 保留原画风格的细白描边（纯矢量渲染，深色桌面上清晰且无闪烁）
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4.6 + 3.0;
  ctx.stroke(xiabanStrokes);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.6;
  ctx.stroke(xiabanStrokes);
  ctx.restore();
}

function drawKickedWorkstation(
  ctx: CanvasRenderingContext2D,
  rawFrame: number,
  character: Character,
  { pressDepths, mouse, devicesFacePet, keyboardLayout }: Workstation,
): void {
  const isBubu = character === '布布';
  let kbDx = 0;
  let kbDy = 0;
  let kbRot = 0;
  let mouseDx = 0;
  let mouseDy = 0;

  if (rawFrame >= 6 && rawFrame < 9) {
    const p = (rawFrame - 6) / 3;
    const tremble = Math.sin(p * Math.PI * 5) * 1.4;
    kbDx = -2 * p + tremble * 0.5;
    kbDy = 2 * p + tremble * 0.4;
  } else if (rawFrame >= 9) {
    const kick = easeOutCubic(clamp((rawFrame - 9) / 4.2));
    kbDx = -2 - 34 * kick;
    kbDy = 2 + 22 * kick;
    kbRot = (-6.5 * kick * Math.PI) / 180;
    mouseDx = -12 * kick;
    mouseDy = 7 * kick;
  }

  ctx.save();
  ctx.translate(300 + kbDx, 395 + kbDy);
  ctx.rotate(kbRot);
  ctx.translate(-300, -395);
  drawKeyboard(ctx, pressDepths, character, devicesFacePet, keyboardLayout);
  ctx.restore();

  ctx.save();
  ctx.translate(mouseDx, mouseDy);
  drawMouse(ctx, mouse, !isBubu, devicesFacePet);
  ctx.restore();
}

export function drawExit(
  ctx: CanvasRenderingContext2D,
  elapsedMs: number,
  character: Character,
  workstation: Workstation,
): void {
  const t = clamp(elapsedMs, 0, exitMs);

  if (t < prepMs) {
    const p = easeOutCubic(t / prepMs);
    ctx.save();
    ctx.translate(0, 4 * p);
    drawBearScene(ctx, null, null, workstation, character, 'left', noRub, null, undefined, 0);
    if (t >= 60) drawTransitionBrows(ctx);
    ctx.restore();

    drawWorkstation(ctx, workstation, character);
    return;
  }

  const rawFrame = startFrame + (t - prepMs) / frameDurationMs;
  const frameIndex = Math.min(endFrame, Math.floor(rawFrame));

  drawSpriteFrame(ctx, character, frameIndex, rawFrame);
  drawXiabanText(ctx, rawFrame);
  drawKickedWorkstation(ctx, rawFrame, character, workstation);
}
