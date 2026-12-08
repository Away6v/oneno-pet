import { drawBearScene, drawSceneChair, type Character, type Workstation } from './bearScene';
import { clamp, mix, smoothStep } from './drawUtils';
import { fishingChairMotion, fishingEnterMs } from './fishingChairMotion';
import type { Facing } from './keyboard';

export const characterSwitchMs = 4_720;
const retreatDuration = 640;
const returnStart = characterSwitchMs - retreatDuration;
const jumpOffStart = 850;
const jumpOffEnd = 1_150;
const pairStart = 1_540;
const pairEnd = 2_980;
const floor = 387;

const sprites = new Image();
sprites.src = new URL('./assets/character-switch.webp', import.meta.url).href;
const tileSize = 240;
const columns = 8;
const jumpFrame = { 一二: 0, 布布: 8 };
const pairFrame = 16;
const stepFrame = 31;
const bubuWalkFrame = 45;
const exitFrame = { 一二: 33, 布布: 59 };
const yierApproachFrame = 71;
const stepFeet = [211, 210];
const noRub = { x: 0, y: 0, amount: 0 };

export function switchSpritesReady(): boolean {
  return sprites.complete && sprites.naturalWidth > 0;
}

const between = (time: number, start: number, end: number) => smoothStep((time - start) / (end - start));

interface SpritePose {
  x: number;
  y: number;
  pivotX: number;
  pivotY: number;
  scale: number;
  scaleY?: number;
  alpha: number;
  mirror?: boolean;
  tilt?: number;
}

function paint(ctx: CanvasRenderingContext2D, frame: number, {
  x, y, pivotX, pivotY, scale, scaleY = scale, alpha, mirror = false, tilt = 0,
}: SpritePose): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(mirror ? -scale : scale, scaleY);
  ctx.drawImage(sprites, frame % columns * tileSize, Math.floor(frame / columns) * tileSize,
    tileSize, tileSize, -pivotX, -pivotY, tileSize, tileSize);
  ctx.restore();
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#503b32';
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.135, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function standing(ctx: CanvasRenderingContext2D, character: Character, frame: number,
  x: number, y: number, scale: number, alpha: number,
): void {
  paint(ctx, jumpFrame[character] + frame, { x, y, pivotX: 101, pivotY: 228, scale, alpha });
}

function hopAt(elapsed: number, x0: number, x1: number): { x: number; index: number } {
  // 642 的八张图保留原来的 90 毫秒间隔。落地帧保持位置，形成两次分开的跳跃。
  const tick = Math.min(elapsed / 90, 7.999);
  const index = Math.floor(tick);
  const travel = [0, 0.18, 0.37, 0.62, 0.87, 1, 1, 1, 1];
  return { x: mix(x0, x1, mix(travel[index], travel[index + 1], tick - index)), index };
}

function drawJumpOff(ctx: CanvasRenderingContext2D, time: number, character: Character, landingX: number, alpha: number): void {
  const progress = clamp((time - jumpOffStart) / (jumpOffEnd - jumpOffStart));
  const x = mix(503, landingX, 1 - (1 - progress) ** 2);
  const y = mix(284, floor, progress ** 2) - 28 * Math.sin(Math.PI * progress);
  const scale = mix(1.36, 1.08, progress);
  const frame = progress > 0.12 && progress < 0.87 ? 1 : 0;
  const compression = Math.sin(Math.PI * clamp((time - jumpOffEnd) / 110));
  shadow(ctx, x, floor + 3, 44, 0.12 * alpha * between(time, 960, jumpOffEnd));
  const bubu = character === '布布';
  paint(ctx, bubu ? bubuWalkFrame + frame * 4 : stepFrame + frame, {
    x, y, scale, scaleY: scale * (1 - 0.055 * compression), alpha,
    mirror: !bubu, tilt: -0.105 * Math.sin(Math.PI * progress), pivotX: 121, pivotY: bubu ? 222 : stepFeet[frame],
  });
}

function drawExit(ctx: CanvasRenderingContext2D, time: number, from: Character, startX: number, alpha: number): void {
  const walk = clamp((time - pairEnd) / 1_050);
  if (walk === 1) return;
  const x = mix(startX, -137, 0.2 * walk + 0.8 * walk ** 1.36);
  const y = mix(floor, 460, between(time, pairEnd, pairEnd + 640));
  const stride = Math.min(11, Math.floor((time - pairEnd) / 90));
  shadow(ctx, x, y + 5, 60, 0.1 * alpha);
  paint(ctx, exitFrame[from] + stride, {
    x, y, scale: from === '一二' ? 1.09 : 1.07, alpha,
    pivotX: 116, pivotY: 205,
  });
}

function upright(ctx: CanvasRenderingContext2D, character: Character, x: number, y: number,
  scale: number, alpha: number, walkTime?: number,
): void {
  const bubu = character === '布布';
  const stride = Math.floor((walkTime ?? 0) / 40);
  const frame = bubu ? bubuWalkFrame + stride
    : walkTime === undefined ? stepFrame : yierApproachFrame + stride % 12;
  paint(ctx, frame, {
    x, y, scale, alpha, pivotX: 121, pivotY: bubu ? 222 : stepFeet[0],
    mirror: bubu,
  });
}

function retreatAt(time: number) {
  return fishingChairMotion(Math.min(time, retreatDuration) / fishingEnterMs);
}

function drawParkedChair(ctx: CanvasRenderingContext2D, character: Character, dx: number, dy: number, alpha: number): void {
  ctx.save();
  ctx.translate(50 + dx, -10 + dy);
  ctx.globalAlpha *= alpha;
  drawSceneChair(ctx, character, retreatAt(retreatDuration));
  ctx.restore();
}

function drawSeated(ctx: CanvasRenderingContext2D, character: Character, facing: Facing, retreatTime: number,
  workstation: Workstation, dx = 0, dy = 0,
): void {
  ctx.save();
  ctx.translate(50 + dx, -10 + dy);
  drawBearScene(ctx, null, null, workstation, character, facing, noRub, null,
    retreatAt(retreatTime), 1 - between(retreatTime, 120, 550));
  ctx.restore();
}

export function drawCharacterSwitch(ctx: CanvasRenderingContext2D, time: number, from: Character, to: Character,
  facing: Facing, workstation: Workstation,
): void {
  const oldX = from === '一二' ? 423 : 418;
  const newX = from === '一二' ? 239 : 258;
  // 站立段的构图比桌前更宽，等接班角色坐好后再回到原比例。
  const wide = between(time, retreatDuration, jumpOffStart) * (1 - between(time, 3_640, 4_040));
  const scale = 1 - 0.16 * wide;
  ctx.save();
  ctx.translate(310, 397);
  ctx.scale(scale, scale);
  ctx.translate(-360, -387);

  if (time >= 4_040) {
    // 接班角色和椅子沿摸鱼退椅的同一段轨迹倒着滑回桌前。
    drawSeated(ctx, to, facing, Math.min(retreatDuration, characterSwitchMs - Math.max(time, returnStart)), workstation);
    ctx.restore();
    return;
  }

  const offChair = time >= jumpOffStart;
  const sharedDrift = 122 * between(time, retreatDuration, jumpOffStart);
  const parkDistance = 196;
  const park = sharedDrift + (parkDistance - 122) * between(time, jumpOffStart, 1_080);
  const unpark = 1 - between(time, 3_370, 3_830);
  const chairColor = between(time, 3_510, 3_780);
  const chairY = -4 * park / parkDistance * unpark;
  if (!offChair) {
    drawSeated(ctx, from, facing, time, workstation, sharedDrift, chairY);
  } else {
    if (chairColor < 1) drawParkedChair(ctx, from, park * unpark, chairY, 1);
    if (chairColor > 0) drawParkedChair(ctx, to, park * unpark, chairY, chairColor);
  }

  const meetIn = between(time, pairStart, pairStart + 115);
  const meetOut = between(time, pairEnd, pairEnd + 110);
  if (time < pairStart + 115) {
    if (offChair) drawJumpOff(ctx, time, from, oldX, 1 - meetIn);
    if (time >= 100) {
      const incoming = time < 820 ? hopAt(time - 100, -75, 139) : hopAt(time - 820, 139, newX);
      const lift = [0, 0, 10, 20, 13, 0, 0, 0][incoming.index];
      shadow(ctx, incoming.x, floor + 4, 58 - lift * 0.7, (0.13 - lift * 0.002) * (1 - meetIn));
      standing(ctx, to, incoming.index, incoming.x, floor, 1.08, 1 - meetIn);
    }
  }
  if (time >= pairStart && time < pairEnd + 110) {
    const alpha = meetIn * (1 - meetOut);
    const frame = Math.min(14, Math.floor((time - pairStart) / 90));
    const mirror = from === '一二';
    shadow(ctx, newX, 386, 64, 0.1 * alpha);
    shadow(ctx, oldX, 386, 68, 0.1 * alpha);
    paint(ctx, pairFrame + frame, { x: mirror ? 507 : 152, y: 22, pivotX: 0, pivotY: 0, scale: 1.6, alpha, mirror });
  }
  if (time >= pairEnd) {
    const approach = between(time, 3_260, 3_800);
    const mount = between(time, 3_800, 4_040);
    const x = mix(mix(newX, 343, approach), 381, mount);
    const y = mix(floor, 284, mount) - 12 * Math.sin(Math.PI * mount);
    shadow(ctx, x, floor + 4, 59, 0.1 * (1 - mount) * meetOut);
    const walkTime = time >= 3_260 && time < 3_800 ? time - 3_260 : undefined;
    upright(ctx, to, x, y, mix(1.08, 1.31, mount), meetOut, walkTime);
    drawExit(ctx, time, from, oldX, meetOut);
  }
  ctx.restore();
}
