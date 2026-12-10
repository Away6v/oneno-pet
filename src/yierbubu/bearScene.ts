import type { LayoutId } from '../keyboard/keyboard-layout';
import { aKey, clipAboveKeyboard, drawKeyboard, keyboardCenterX, keyPoint, type Facing, type KeyPlacement } from './keyboard';
import { drawMouse, mouseHome, type MousePosition } from './mouse';
import { drawSwivelChair, type ChairMotion } from './swivelChair';
import { drawChairFeet, drawChairHands, drawChairTorso, seatedWeight } from './chairLimbs';
import { clipAboveDesk, drawFishingDesk, drawFishingFeet, drawScoopingFish } from './fishing';
import {
  drawBobaCupAndArms, drawBobaEye, drawMorphEye, drawPhoneAndPaws, drawPhoneBrows, drawRightFoldedForearm,
  drawShockSparks, drawSleepMouth, drawSleepTorsoAndLeftArm, drawTeaEye, drawTeaMouth, drawTeaMugAndArms, drawZzz,
  type BearIdlePose,
} from './idleActions';
import { clamp, mix, oval, smoothStep } from './drawUtils';
import { drawWhistleEye, drawWhistleMouth, drawWhistleNotes } from './whistle';
import { drawNosePickEye, drawNosePickMouth, drawNosePickPaw } from './nosePick';

export const scene = { width: 600, height: 500 };

export const ink = '#48241c';
export const colors = {
  一二: { fur: '#fffefd', blush: '#ffc2bb' },
  布布: { fur: '#e4ad92', blush: '#feca8c' },
};
export type Character = keyof typeof colors;
export const outlineWidth = 3.6;
export const bearToScene = new DOMMatrix()
  .translate(keyboardCenterX - 7, 318)
  .scale(2)
  .translate(-120, -150);
const sceneToBear = bearToScene.inverse();

interface Point {
  x: number;
  y: number;
}

export interface PawMotion {
  aim: Point;
  swing: number;
  pressDepth: number;
  mouseGrip?: number;
}

export interface HeadRubMotion extends Point {
  amount: number;
}

interface SweatMotion {
  elapsedMs: number;
  opacity: number;
}

export interface HeadHitArea {
  path: Path2D;
  cheek?: Path2D;
  transform: DOMMatrix;
}

interface HeadPaths {
  outline: Path2D;
  cheeks: Path2D;
  chin: Path2D;
}

interface PawPose {
  palm: Point;
  shoulder: Point;
  outerControl: Point;
  armpit: Point;
  innerShoulder?: Point;
  innerControl: Point;
  chest: Point;
  reach: number;
  angle: number;
  palmRadius: number;
  palmTangent: number;
  pressDepth: number;
  headTurn: number;
  headDip: number;
  forwardReach: number;
  mouseReach: number;
}

const mixPoint = (from: Point, to: Point, weight: number): Point => ({
  x: mix(from.x, to.x, weight), y: mix(from.y, to.y, weight),
});
const offset = (point: Point, direction: Point, length: number): Point => ({
  x: point.x + direction.x * length, y: point.y + direction.y * length,
});

function makeHeadPaths(segments: readonly number[][]): HeadPaths {
  const cheeks = `M ${segments[0].join(' ')} C ${segments.slice(1, -2).flat().join(' ')}`;
  const chinStart = segments[segments.length - 3].slice(-2).join(' ');
  const chin = ` C ${segments.slice(-2).flat().join(' ')}`;
  return {
    outline: new Path2D(cheeks + chin + ' Z'),
    cheeks: new Path2D(cheeks),
    chin: new Path2D(`M ${chinStart}${chin}`),
  };
}

// 揉头时共用一二的侧脸。最后两段曲线单独绘制，让布布的下巴线接到肩部。
const sideHeadSegments = [
  [57, 142],
  [47, 137, 44, 125, 49, 111],
  [46, 91, 49, 72, 58, 57],
  [70, 36, 92, 26, 117, 26],
  [148, 25, 170, 35, 183, 55],
  [194, 71, 199, 92, 195, 113],
  [192, 129, 184, 140, 169, 145],
  [155, 150, 132, 151, 111, 151],
  [90, 151, 69, 149, 57, 142],
];
const bubuHeadSegments = [
  [78, 149],
  [54, 147, 41, 136, 48, 111],
  [45, 88, 49, 69, 59, 55],
  [71, 35, 94, 25, 117, 25],
  [146, 24, 169, 35, 183, 54],
  [194, 71, 199, 93, 196, 111],
  [202, 135, 191, 146, 166, 149],
  [155.5, 150.5, 138.75, 151.25, 122, 151.25],
  [105.25, 151.25, 88.5, 150.5, 78, 149],
];
export const sideHead = makeHeadPaths(sideHeadSegments);
export const bubuHead = makeHeadPaths(bubuHeadSegments);

export function bubuHeadWhileRubbing(amount: number): HeadPaths {
  if (amount === 0) return bubuHead;
  if (amount === 1) return sideHead;
  return makeHeadPaths(bubuHeadSegments.map((values, segment) =>
    values.map((value, coordinate) => mix(value, sideHeadSegments[segment][coordinate], amount)),
  ));
}

export const collar = new Path2D(`
  M 74 145 Q 118 157 167 145 Q 154 154 126 156
  C 130 161 127 168 121 168 C 117 168 114 165 113 162
  C 111 168 105 170 102 165 Q 99 161 102 156 Q 83 153 74 145 Z
`);
export const smile = new Path2D(`
  M 103 113 C 104 117 109 117 111 113 C 113 117 118 117 119 113
`);
const nearEarX = 173;
const nearEarTilt = 0.35;
const earFurRadiusX = 13;
const earFurRadiusY = 13.5;
// 头线延伸到耳廓的内沿，只在耳内留白。
function makeEarClip(x: number, y: number): Path2D {
  const clip = new Path2D();
  clip.rect(0, 0, 240, 200);
  clip.ellipse(x, y, earFurRadiusX, earFurRadiusY, nearEarTilt, 0, Math.PI * 2);
  return clip;
}

export const bubuHeadStrokeClip = makeEarClip(nearEarX, 40);

function headWithEars(outline: Path2D, leftEar: number, rightEar: number): Path2D {
  const path = new Path2D(outline);
  for (const x of [leftEar, rightEar]) {
    const ear = new Path2D();
    ear.ellipse(x, 40, 16.5, 16.5, x === leftEar ? -0.32 : nearEarTilt, 0, Math.PI * 2);
    path.addPath(ear);
  }
  return path;
}

const frontHeadHitArea = headWithEars(bubuHead.outline, 69, 175);
const sideHeadHitArea = headWithEars(sideHead.outline, 67, nearEarX);
const bubuSideHitArea = headWithEars(bubuHead.outline, 66, nearEarX);
function makeCheekHitArea(x: number, y: number): Path2D {
  const path = new Path2D();
  path.ellipse(x, y, 24, 23, -0.15, 0, Math.PI * 2);
  return path;
}
const leftCheekHitArea = makeCheekHitArea(57, 124);
const frontCheekHitArea = makeCheekHitArea(72, 129);

const rubPaw = new Path2D(`
  M -34 -20 C -24 -18 -13 -14 -5 -13
  C 1 -12 6 -14 10 -13 C 15 -12 15 -9 13 -6
  C 11 -3 16 -3 17 0 C 20 4 16 6 13 8
  C 11 10 16 12 15 16 C 14 19 10 19 6 19
  C 3 19 4 24 0 25 C -4 26 -8 22 -13 22
  C -20 22 -26 23 -34 24
`);
const rubEyes = new Path2D(`
  M 66.6 97.7 C 70.1 97.5 74.4 98.8 77.8 100.3
  Q 79.1 101.1 77.8 101.9 C 74.6 103.4 70.4 104.5 67.3 104.1
  Q 66.3 103.9 67.3 103.2 L 71.7 101.3 L 66.6 99
  Q 65.6 98.2 66.6 97.7 Z
  M 130.4 97.9 C 126.8 97.5 122.5 98.5 118.6 100.2
  Q 117.2 101 118.6 101.8 C 122 103.2 126 104.3 129.3 103.9
  Q 130.3 103.6 129.3 103 L 125.1 101.1 L 130.5 99
  Q 131.5 98.2 130.4 97.9 Z
`);
const rubMouth = new Path2D('M 94 106.8 C 96 104.7 98.5 104.7 100.6 106.7');
const sweatDrop = new Path2D('M -2.5 -1.8 C -3.1 0.5 -1.8 3.3 0.3 3.3 C 2.5 3.3 3.2 0.8 1.8 -2.3');

function drawBubuEar(ctx: CanvasRenderingContext2D, x: number, tilt: number, y: number): void {
  ctx.fillStyle = ink;
  oval(ctx, x, y, 16, 16.5, tilt);
  ctx.fillStyle = colors.布布.fur;
  oval(ctx, x, y, earFurRadiusX, earFurRadiusY, tilt);
  ctx.fillStyle = ink;
  oval(ctx, x, y + 1, 9.5, 10, tilt);
}

function drawRubbingPaw(ctx: CanvasRenderingContext2D, rub: HeadRubMotion, character: Character): void {
  const pawColor = character === '布布' ? colors.一二.fur : '#dba88e';
  ctx.save();
  ctx.globalAlpha *= rub.amount;
  ctx.translate(77 + rub.x * 0.09 - rub.y * 0.06 - 6 * (1 - rub.amount), 43 + rub.y * 0.12);
  ctx.rotate(-0.1 + rub.y * 0.0035 - rub.x * 0.001);
  ctx.scale(1, 0.76 + rub.y * 0.0013);
  // 只保留贴着额头的爪尖和一小段斜向前臂，淡出截短的腕部。
  const fill = ctx.createLinearGradient(-34, 0, -23, 0);
  fill.addColorStop(0, `${pawColor}00`);
  fill.addColorStop(1, pawColor);
  const edge = ctx.createLinearGradient(-34, 0, -23, 0);
  edge.addColorStop(0, `${ink}00`);
  edge.addColorStop(1, ink);
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2.6;
  ctx.fill(rubPaw);
  ctx.stroke(rubPaw);
  ctx.restore();
}

function drawSweatDrop(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, opacity: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.globalAlpha *= opacity;
  ctx.fillStyle = '#a9e0f4';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.9;
  ctx.fill(sweatDrop);
  ctx.stroke(sweatDrop);
  ctx.restore();
}

function drawSweat(ctx: CanvasRenderingContext2D, { elapsedMs, opacity }: SweatMotion): void {
  const phase = (elapsedMs % 1_500) / 1_500;
  const slide = smoothStep(phase / 0.88);
  drawSweatDrop(ctx, 156 + 12 * slide, 72 + 16 * slide, mix(0.8, 1.3, slide),
    opacity * (1 - smoothStep((phase - 0.82) / 0.18)));

  // 第一滴滑到太阳穴时，额头上又冒出一颗小汗滴。
  if (phase > 0.62) {
    const next = (phase - 0.62) / 0.38;
    drawSweatDrop(ctx, 148 + 4 * next, 68 + 6 * next, 0.8, opacity * Math.sin(Math.PI * next));
  }
}

function drawPhoneSweat(ctx: CanvasRenderingContext2D, beat: number, opacity: number): void {
  if (opacity <= 0.01) return;
  if (beat === 0) {
    drawSweatDrop(ctx, 152, 74, 0.90, opacity);
  } else if (beat === 1) {
    drawSweatDrop(ctx, 156, 80, 0.96, opacity);
  } else {
    drawSweatDrop(ctx, 146, 70, 0.86, opacity);
    drawSweatDrop(ctx, 161, 83, 0.96, opacity);
  }
}

interface HeadRenderResult {
  hitArea: HeadHitArea;
  transform: DOMMatrix;
  paths: HeadPaths;
}

function drawHead(
  ctx: CanvasRenderingContext2D, left: PawPose, right: PawPose | null,
  bothExtended: number, neckLift: number, character: Character, facing: Facing, rub: HeadRubMotion,
  sweat: SweatMotion | null, bodyPaths: readonly Path2D[] | undefined, gather = 0, align = 0,
  deskIdle?: BearIdlePose | null, gazeOffset?: Point,
): HeadRenderResult {
  const rightReach = right?.reach ?? 0;
  const rightTurn = rightReach * (right?.headTurn ?? 0);
  const rightDip = rightReach * mix(0.22, 0.78, right?.headDip ?? 0);
  const rightPress = right?.pressDepth ?? 0;
  const leftKeyReach = left.reach - left.mouseReach;
  const leftTurn = leftKeyReach * (1 - 0.48 * rightReach);
  const leftPress = left.pressDepth * (1 - 0.48 * rightReach);
  const dip = Math.max(leftKeyReach, 0.2 * left.mouseReach, rightDip);
  const centered = facing === 'center';
  const lookingDown = facing !== 'left';
  const headDrop = Math.max(3 * leftKeyReach, 1.2 * left.mouseReach, rightReach * mix(0.7, 5.8, right?.headDip ?? 0));
  const rightForward = right?.forwardReach ?? 0;
  const lean = 4 * Math.max(left.forwardReach, rightForward) + 2 * Math.min(left.forwardReach, rightForward);
  const pressDrop = 1.5 * Math.max(left.pressDepth, 0.53 * rightPress);
  // 双爪伸出时由躯干撑高颈部。触键时头仍然会跟着按键深度轻点。
  const pairedNod = 1 + 1.4 * Math.max(left.forwardReach, rightForward) + 0.8 * Math.max(left.pressDepth, rightPress);
  const keyNod = lookingDown ? 2 * Math.max(leftKeyReach, rightReach) : 0;
  const drop = mix(headDrop + lean + pressDrop, pairedNod, bothExtended) - neckLift + keyNod;
  // 右爪敲近键时只轻点头，越往外够才略微侧转，颈部仍贴着身体。
  const angle = -0.035 * leftTurn - 0.018 * leftPress + 0.021 * rightTurn + 0.005 * rightPress * (right?.headTurn ?? 0);
  const squeeze = rub.amount * clamp(0.30 + rub.y / 115, 0, 1);

  const phone = deskIdle?.kind === 'phone' ? deskIdle.pose : null;
  const tea = deskIdle?.kind === 'tea' ? deskIdle.pose : null;
  const boba = deskIdle?.kind === 'boba' ? deskIdle.pose : null;
  const sleep = deskIdle?.kind === 'sleep' ? deskIdle.pose : null;
  const whistle = deskIdle?.kind === 'whistle' ? deskIdle.pose : null;
  const nosePick = deskIdle?.kind === 'nosePick' && deskIdle.pose.expression > 0.003 ? deskIdle.pose : null;
  const idleDx = phone ? phone.hunch * 1.4 + phone.headExtraX : tea ? tea.headDx : boba ? boba.headDx : sleep ? sleep.headDx : 0;
  const idleDy = phone ? phone.hunch * 10.2 + phone.headExtraY : tea ? tea.headDy : boba ? boba.headDy
    : sleep ? sleep.headDy : whistle?.headRise ?? 0;
  const idleRot = phone ? phone.hunch * 0.02 + phone.headExtraRot : tea ? tea.headRot : boba ? boba.headRot : sleep ? sleep.headRot : 0;
  const idleScaleX = phone ? 1 - phone.headSquash : boba ? boba.headSquashX : sleep ? sleep.headSquashX : 1;
  const idleScaleY = phone ? 1 + phone.headSquash : boba ? boba.headSquashY : sleep ? sleep.headSquashY : 1;

  const transform = new DOMMatrix().translateSelf(120 + 1.5 * align, 84 - 2.6 * align)
    .scaleSelf(1 - 0.012 * align, 1 - 0.045 * align).translateSelf(-120, -84)
    .translateSelf(
    120 + mix(-10 * leftTurn + 3.5 * rightTurn, -1.6, rub.amount) + rub.x * 0.13 + idleDx * (1 - rub.amount),
    145 + mix(drop, -neckLift, rub.amount) + rub.y * 0.075 + idleDy * (1 - rub.amount),
  ).rotateSelf(((angle + idleRot) * (1 - rub.amount) + rub.x * 0.00065) * 180 / Math.PI)
    .scaleSelf((1 + 0.014 * squeeze) * mix(idleScaleX, 1, rub.amount), (1 - 0.028 * squeeze) * mix(idleScaleY, 1, rub.amount))
    .translateSelf(-120, -145);
  if (facing === 'right') transform.translateSelf(244, 0).scaleSelf(-1, 1);

  ctx.save();
  ctx.transform(transform.a, transform.b, transform.c, transform.d, transform.e, transform.f);
  const isBubu = character === '布布';
  const paths = centered ? bubuHead : isBubu ? bubuHeadWhileRubbing(rub.amount) : sideHead;
  const { outline } = paths;
  const bubuLeftEarX = mix(66, 67, rub.amount);
  const hitPath = centered ? frontHeadHitArea
    : paths === sideHead ? sideHeadHitArea
    : paths === bubuHead ? bubuSideHitArea
    : headWithEars(outline, bubuLeftEarX, nearEarX);
  // 抬爪时按朝左的原帧排列耳朵、脸颊和视线。
  const mirrored = facing === 'right';
  const cheekPath = mirrored ? undefined : centered ? frontCheekHitArea : leftCheekHitArea;
  const hitArea: HeadHitArea = { path: hitPath, cheek: cheekPath, transform: ctx.getTransform() };
  const leftEarX = mirrored ? 57 : 85;
  const leftEarY = mirrored ? 50 : 35;
  const rightEarX = mix(centered ? 175 : nearEarX, mirrored ? 159 : 187, gather) + 2 * align;
  const rightEarY = mix(40, mirrored ? 35 : 50, gather) + 2 * align;
  if (isBubu) {
    drawBubuEar(ctx, mix(centered ? 69 : bubuLeftEarX, leftEarX, gather), -0.32, mix(40, leftEarY, gather));
    drawBubuEar(ctx, rightEarX, centered ? 0.32 : nearEarTilt, rightEarY);
  } else {
    ctx.fillStyle = ink;
    oval(ctx, mix(centered ? 69 : 67, leftEarX, gather), mix(41, leftEarY, gather), centered ? 15.6 : 15.2, 15.8, -0.32);
    if (centered) oval(ctx, rightEarX, rightEarY + 1, 15.6, 15.8, 0.32);
  }

  ctx.fillStyle = colors[character].fur;
  ctx.fill(outline);
  ctx.save();
  ctx.clip(outline);
  ctx.fillStyle = colors[character].blush;
  const idleBlushDrop = phone ? phone.hunch * 1.6 : boba ? -boba.suck * 0.8 : sleep ? sleep.sleepPose * 2.2 : 0;
  const idleBlushX = (phone ? phone.gazeX * 0.18 : 0) + (gazeOffset?.x ?? 0) * 0.18;
  const bobaBlushIn = boba ? boba.suck * 1.4 : 0;
  const blushDrop = (lookingDown ? 2.5 : 0) + idleBlushDrop;
  const rubFaceY = rub.y * 0.045;
  const leftBlush = centered ? { x: 72.5, y: 129.5 + blushDrop } : {
    x: mix(56.5 + idleBlushX + bobaBlushIn, 53, rub.amount), y: mix(128 + blushDrop, 120, rub.amount) + rubFaceY,
  };
  const rightBlush = centered ? { x: 171.5, y: 129.5 + blushDrop } : {
    x: mix(155.5 + idleBlushX - bobaBlushIn * 0.7, 144, rub.amount), y: mix(130.5 + blushDrop, 117, rub.amount) + rubFaceY,
  };
  oval(ctx, mix(leftBlush.x, mirrored ? 82 : 65, gather) - 7 * align,
    mix(leftBlush.y, mirrored ? 124 : 112, gather) - 0.5 * align,
    centered ? 14.5 : 14.2, centered ? 14.7 : 14.8, centered ? 0 : -0.19);
  oval(ctx, mix(rightBlush.x, mirrored ? 179 : 162, gather) - 7 * align,
    mix(rightBlush.y, mirrored ? 112 : 124, gather) + 3 * align,
    centered ? 14.5 : 14.7, centered ? 14.7 : 14.6);
  ctx.restore();
  if (isBubu) {
    ctx.save();
    if (!centered) ctx.clip(gather > 0 ? makeEarClip(rightEarX, rightEarY) : bubuHeadStrokeClip, 'evenodd');
    ctx.stroke(paths.cheeks);
    // 下巴描边保持同一宽度，进入胸口或手臂的部分由身体轮廓裁掉。
    if (!sleep || sleep.pawFold < 0.7) {
      const toHead = transform.inverse();
      for (const body of bodyPaths ?? []) {
        const outside = new Path2D();
        outside.rect(0, 0, 240, 220);
        outside.addPath(body, toHead);
        ctx.clip(outside, 'evenodd');
      }
    }
    ctx.stroke(paths.chin);
    ctx.restore();
  } else {
    ctx.stroke(outline);
  }

  ctx.fillStyle = ink;
  if (!isBubu && !centered) oval(ctx, rightEarX, rightEarY, 16.6, 16.1, 0.35);
  if (rub.amount < 1) {
    ctx.save();
    ctx.globalAlpha *= 1 - rub.amount;
    const baseGazeX = centered ? 11 : -2 * leftTurn - 0.7 * left.mouseReach + 1.2 * rightTurn;
    const baseGazeY = 2.5 * dip + (lookingDown ? 6 : 0);
    const gazeX = baseGazeX + (phone?.gazeX ?? 0) + (gazeOffset?.x ?? 0);
    const gazeY = baseGazeY + (phone?.gazeY ?? sleep?.gazeY ?? 0) + (gazeOffset?.y ?? 0);
    ctx.translate(mix(gazeX, mirrored ? 20 : 4, gather) - 7 * align, mix(gazeY, -7, gather) - align);
    if (gather > 0) {
      ctx.translate(111, 109);
      ctx.rotate((mirrored ? -0.12 : 0.12) * gather);
      ctx.translate(-111, -109);
    }
    ctx.lineWidth = 2.9;
    if (whistle) {
      drawWhistleEye(ctx, 84.5, centered ? 109 : 108.5, whistle);
      drawWhistleEye(ctx, 137.5, centered ? 109 : 109.5, whistle);
    } else if (nosePick) {
      drawNosePickEye(ctx, 84.5, 108.5, false, nosePick);
      drawNosePickEye(ctx, 137.5, 109.5, true, nosePick);
    } else if (sleep && sleep.eyeOpen < 0.99) {
      drawMorphEye(ctx, 84.5, centered ? 109 : 108.5, sleep.eyeOpen);
      drawMorphEye(ctx, 137.5, centered ? 109 : 109.5, sleep.eyeOpen);
    } else if (tea && tea.eyeDash > 0.04) {
      drawTeaEye(ctx, 84.5, centered ? 109 : 108.5, tea.eyeDash, true);
      drawTeaEye(ctx, 137.5, centered ? 109 : 109.5, tea.eyeDash, false);
    } else if (boba) {
      drawBobaEye(ctx, 84.5, centered ? 109 : 108.5, boba.blink, boba.suck);
      drawBobaEye(ctx, 137.5, centered ? 109 : 109.5, boba.blink, boba.suck);
    } else {
      oval(ctx, 84.5, centered ? 109 : 108.5, centered ? 7 : 6.9, 7.2);
      oval(ctx, 137.5, centered ? 109 : 109.5, centered ? 7 : 7.1, 7.2);
    }
    if (phone && phone.browAlpha > 0.01) drawPhoneBrows(ctx, phone.browAlpha);
    if (whistle) {
      drawWhistleMouth(ctx, smile, whistle);
    } else if (nosePick) {
      drawNosePickMouth(ctx, smile, nosePick.expression);
    } else if (sleep && sleep.sleepMouth > 0.01) {
      if (sleep.sleepMouth < 0.99) {
        ctx.save();
        ctx.globalAlpha *= 1 - sleep.sleepMouth;
        ctx.stroke(smile);
        ctx.restore();
      }
      drawSleepMouth(ctx, sleep.sleepMouth, sleep.mouthScale);
    } else if (tea) {
      drawTeaMouth(ctx, tea.mouthMode, tea.mouthBlend, smile);
    } else if (!boba || boba.mouthLatch < 0.5) {
      ctx.stroke(smile);
    }
    ctx.restore();
  }
  if (sweat && sweat.opacity > 0) drawSweat(ctx, sweat);
  if (phone && phone.sweatOpacity > 0.01) drawPhoneSweat(ctx, phone.sweatBeat, phone.sweatOpacity);
  const shockAlpha = phone?.shockAlpha ?? sleep?.shockAlpha ?? 0;
  if (shockAlpha > 0.01) drawShockSparks(ctx, shockAlpha);
  if (rub.amount > 0) {
    ctx.save();
    ctx.globalAlpha *= rub.amount;
    ctx.translate(0, rubFaceY);
    ctx.fill(rubEyes);
    ctx.lineWidth = 1.65;
    ctx.stroke(rubMouth);
    ctx.restore();
    drawRubbingPaw(ctx, rub, character);
  }
  if (whistle) drawWhistleNotes(ctx, whistle, 1 - rub.amount);
  ctx.restore();
  return { hitArea, transform, paths };
}

function shoulderUnderHead(shoulder: Point, control: Point, overlap: number): Point {
  const length = Math.hypot(shoulder.x - control.x, shoulder.y - control.y);
  return mixPoint(shoulder, control, -overlap * Math.min(1, 15 / length));
}

function drawTorso(
  ctx: CanvasRenderingContext2D, left: PawPose, right: PawPose | null, neckLift: number, overlap: number,
  rightArmFade = 1,
): Path2D {
  const { armpit } = left;
  const edge = new Path2D();
  edge.moveTo(armpit.x, armpit.y);
  edge.bezierCurveTo(armpit.x - 1, armpit.y + 7, 75, 196, 80, 201);
  edge.lineTo(148, 201);
  if (right) {
    const x = 240 - right.armpit.x;
    const y = right.armpit.y;
    edge.bezierCurveTo(165, 196, x + 1, y + 7, x, y);
  } else if (rightArmFade <= 0.01) {
    edge.bezierCurveTo(156, 192, 162, 168, 159, 145);
  } else {
    const rest = (1 - (left.reach - left.mouseReach)) * rightArmFade;
    const shoulder = { x: 157, y: 145 };
    const shoulderControl = { x: 173 - 6 * rest, y: 148 + 2 * rest };
    edge.bezierCurveTo(155, 191, 158 - 8 * rest, 177 + 9 * rest, 158 - 11 * rest, 164 + 16 * rest);
    edge.bezierCurveTo(164 - 12 * rest, 172 + 15 * rest, 177 - 6 * rest, 171 + 16 * rest, 179 - 8 * rest, 163 + 14 * rest);
    edge.bezierCurveTo(182 - 10 * rest, 155 + 10 * rest, shoulderControl.x, shoulderControl.y, shoulder.x, shoulder.y);
    if (overlap > 0) {
      const underHead = shoulderUnderHead(shoulder, shoulderControl, overlap);
      edge.lineTo(underHead.x, underHead.y);
    }
  }

  // 胸腹顶部与前爪相接的边缘藏在角色内部，只填色。
  const torso = new Path2D(edge);
  if (right) torso.bezierCurveTo(238 - right.armpit.x, right.armpit.y - 5, 162, 153 - neckLift, 157, 145 - neckLift);
  torso.bezierCurveTo(134, 139 - neckLift, 104, 139 - neckLift, 82, 145 - neckLift);
  torso.bezierCurveTo(78, 153 - neckLift, armpit.x + 2, armpit.y - 5, armpit.x, armpit.y);
  ctx.fill(torso);
  ctx.stroke(edge);
  return torso;
}

const palmRadius = 11.5;
const crossover = 0.5;
const aRestPoint = sceneToBear.transformPoint(keyPoint(aKey, 0));

function poseLongReach(pose: PawPose, keyY: number, bothExtended: number): PawPose {
  // 够到前排时，胸侧和肩线一起向键面靠近，手臂只用一条连续的轮廓。
  const amount = smoothStep((keyY - 193) / 5) * smoothStep((pose.palm.y - 160) / 25) * (1 - pose.mouseReach);
  if (!amount) return pose;

  const { palm } = pose;
  const root = { x: 77 + clamp((palm.x - 63) * 0.18, -6, 11), y: 160 };
  const span = Math.hypot(palm.x - root.x, Math.max(8, palm.y - root.y));
  const angle = Math.atan2(root.x - palm.x, Math.max(8, palm.y - root.y));
  const across = { x: Math.cos(angle), y: Math.sin(angle) };
  const along = { x: -across.y, y: across.x };
  const shoulder = { x: root.x - 10, y: 150 - 4 * bothExtended };
  const armpit = { x: root.x + 12 * across.x, y: 168 + 2 * Math.max(0, across.y) };
  const shoulderGuide = offset(offset(root, across, -14), along, Math.min(12, span * 0.29));
  shoulderGuide.y = Math.max(shoulder.y + 9, shoulderGuide.y + 4);

  return {
    ...pose,
    shoulder: mixPoint(pose.shoulder, shoulder, amount),
    outerControl: mixPoint(pose.outerControl, shoulderGuide, amount),
    armpit: mixPoint(pose.armpit, armpit, amount),
    innerControl: mixPoint(pose.innerControl, offset(armpit, along, Math.min(12, span * 0.28)), amount),
    angle: mix(pose.angle, angle, amount),
    palmRadius: pose.palmRadius + 1.2 * amount,
    palmTangent: mix(pose.palmTangent, clamp(span * 0.3, 6, 13), amount),
    forwardReach: amount,
  };
}

function poseCenterReach(pose: PawPose, keyX: number, keyY: number, bothExtended: number): PawPose {
  const amount = smoothStep((keyX - 85) / 12) * smoothStep((keyY - 190) / 4) * smoothStep((pose.reach - 0.2) / 0.45) * (1 - pose.mouseReach);
  if (!amount) return pose;

  // 往键盘中间伸时，肩线和爪尖用同一个方向，内侧轮廓独立于躯干侧边。
  const { palm, palmRadius: radius } = pose;
  const root = {
    // 双爪同时够中间的键时，肩位略向两侧打开，胸口仍露在两条手臂之间。
    x: 82 + clamp((palm.x - 82) * 0.65, 0, 25) - 12 * bothExtended,
    y: Math.min(148 - 3.5 * bothExtended, palm.y - 10),
  };
  const span = Math.hypot(palm.x - root.x, palm.y - root.y);
  const angle = Math.atan2(root.x - palm.x, palm.y - root.y);
  const across = { x: Math.cos(angle), y: Math.sin(angle) };
  const guide = mixPoint(root, palm, 0.4);
  // 内侧描边从胸前起笔，让上臂融进胸口，双爪并用时中间仍有留白。
  const innerRoot = mixPoint(root, palm, Math.min(0.38, 15 / span));
  const innerGuide = mixPoint(root, palm, 0.53);
  return {
    ...pose,
    shoulder: mixPoint(pose.shoulder, offset(root, across, -radius - 0.6), amount),
    innerShoulder: mixPoint(pose.armpit, offset(innerRoot, across, radius + 0.6), amount),
    outerControl: mixPoint(pose.outerControl, offset(guide, across, -radius), amount),
    innerControl: mixPoint(pose.innerControl, offset(innerGuide, across, radius), amount),
    chest: mixPoint(pose.chest, { x: root.x, y: root.y - 7 }, amount),
    angle: mix(pose.angle, angle, amount),
    palmTangent: mix(pose.palmTangent, span * 0.32, amount),
  };
}

function poseMouseReach(pose: PawPose): PawPose {
  if (!pose.mouseReach) return pose;

  const root = { x: 64, y: 151 };
  const { palm } = pose;
  const length = Math.hypot(palm.x - root.x, palm.y - root.y);
  // 沿肩到掌心的方向成对布置轮廓。鼠标上移时缩短臂长，前臂宽度仍与圆掌相称。
  const angle = Math.atan2(root.x - palm.x, palm.y - root.y);
  const across = { x: Math.cos(angle), y: Math.sin(angle) };
  const guide = mixPoint(root, palm, 0.48);
  const radius = palmRadius * 0.92;
  const weight = pose.mouseReach * smoothStep((length - 8) / 16);

  return {
    ...pose,
    shoulder: mixPoint(pose.shoulder, offset(root, across, -palmRadius), weight),
    armpit: mixPoint(pose.armpit, offset(root, across, palmRadius), weight),
    outerControl: mixPoint(pose.outerControl, offset(guide, across, -radius), weight),
    innerControl: mixPoint(pose.innerControl, offset(guide, across, radius), weight),
    angle: mix(pose.angle, angle, weight),
    palmRadius: mix(pose.palmRadius, radius, weight),
    palmTangent: mix(pose.palmTangent, Math.min(12, length * 0.27), weight),
  };
}

function drawFrontPaw(ctx: CanvasRenderingContext2D, pose: PawPose, overlap: number): Path2D {
  const { shoulder, innerShoulder = pose.armpit, chest, angle, palmTangent } = pose;
  const across = { x: Math.cos(angle), y: Math.sin(angle) };
  const shoulderCenter = mixPoint(shoulder, innerShoulder, 0.5);
  const armLength = Math.hypot(pose.palm.x - shoulderCenter.x, pose.palm.y - shoulderCenter.y);
  // 伸手够远键时收窄前臂，圆掌沿伸展方向补足距离，保留按键落点。
  const keyReach = pose.reach - pose.mouseReach;
  const taper = smoothStep((armLength - 34) / 22) * smoothStep((keyReach - 0.44) / 0.48);
  const shrink = 2.4 * taper;
  const palmRadius = pose.palmRadius - shrink;
  const palm = offset(pose.palm, { x: -across.y, y: across.x }, shrink);
  const outerControl = offset(pose.outerControl, across, shrink);
  const innerControl = offset(pose.innerControl, across, -shrink);
  const { x: acrossX, y: acrossY } = across;
  const pawOffsetX = acrossX * palmRadius;
  const pawOffsetY = acrossY * palmRadius;
  const outerX = palm.x - pawOffsetX;
  const outerY = palm.y - pawOffsetY;
  const innerX = palm.x + pawOffsetX;
  const innerY = palm.y + pawOffsetY;
  const tangentX = acrossY * palmTangent;
  const tangentY = acrossX * palmTangent;

  const arm = new Path2D();
  const underHead = shoulderUnderHead(shoulder, outerControl, overlap);
  arm.moveTo(underHead.x, underHead.y);
  if (overlap > 0) arm.lineTo(shoulder.x, shoulder.y);
  arm.bezierCurveTo(outerControl.x, outerControl.y, outerX + tangentX, outerY - tangentY, outerX, outerY);
  // 圆掌和两侧轮廓相切。够键时肩线前移，掌的宽度和圆度保持一致。
  arm.arc(palm.x, palm.y, palmRadius, angle - Math.PI, angle, true);
  arm.bezierCurveTo(innerX + tangentX, innerY - tangentY, innerControl.x, innerControl.y, innerShoulder.x, innerShoulder.y);

  // 填色延伸到胸口内部，抬爪过程中肩部和胸口也会相接。
  const filledArm = new Path2D(arm);
  filledArm.lineTo(chest.x, chest.y);
  filledArm.closePath();
  ctx.fill(filledArm);
  ctx.stroke(arm);
  return filledArm;
}

function posePaw(motion: PawMotion | null, reach: number, mirrored: boolean, bothExtended: number, toBear: DOMMatrix): PawPose {
  const pressDepth = motion?.pressDepth ?? 0;
  const mouseGrip = motion?.mouseGrip ?? 0;
  const mouseReach = mouseGrip * reach;
  const lift = Math.sin(Math.PI * reach);
  const lowered = Math.max(0, 1 - reach / crossover) ** 2;
  const reference = pressDepth === 0 ? aRestPoint : sceneToBear.transformPoint(keyPoint(aKey, pressDepth));
  const key = motion ? toBear.transformPoint(motion.aim) : aRestPoint;
  const x = mirrored ? 240 - key.x : key.x;
  const dx = x - reference.x;
  // 保留 A 键的原姿势，并在相邻键之间平滑过渡到随肩至掌方向变化的轮廓。
  const weight = (mirrored ? 1 : clamp(Math.hypot(dx, key.y - reference.y) / 11, 0, 1)) * clamp(reach / 0.42, 0, 1);
  const oldAcross = clamp(dx, -42, 55) * reach;
  const oldAngle = clamp(0.3 - dx * 0.028, -0.95, 1.02);
  const oldContactX = x + 4 + 10 * (Math.sin(oldAngle) - Math.sin(0.3));
  const oldContactY = key.y - 10 + 10 * (Math.cos(0.3) - Math.cos(oldAngle));
  // 握鼠标时肩位朝键盘左侧打开，掌心搭在鼠标背上。
  const keyRootX = 76 + clamp((x - 76) * 0.45, mirrored ? -7 : -15, 19) * reach;
  const rootX = mix(keyRootX, 62, mouseReach);
  const shoulderForward = 7 * clamp((key.y - 184) / 28, 0, 1) * reach;
  const rootY = 143 - Math.max(0, 74 - rootX) * 0.3 + clamp((key.y - 185) * 0.1, -2.2, 2.6) * reach + shoulderForward;
  const targetX = x - rootX;
  const targetY = key.y - rootY;
  const targetLength = Math.hypot(targetX, targetY);
  const contactX = mix(oldContactX, x - 10.5 * (1 - mouseGrip) * targetX / targetLength, weight);
  const contactY = mix(oldContactY, key.y - 10.5 * (1 - mouseGrip) * targetY / targetLength, weight);
  // 取鼠标时肩膀先靠过去，前爪随后向下搭到鼠标背上。
  const horizontalTravel = mix(reach, reach ** 1.5, mouseGrip);
  const forwardTravel = mix(reach ** 4, reach ** 3, mouseGrip);
  const palm = {
    x: 79 + (contactX - 79) * horizontalTravel,
    // 抬起阶段先离开后沿，再往各排不同深度落下。
    y: 155 + (reference.y - 10 - 155) * reach + (contactY - reference.y + 10) * forwardTravel
      - 18 * lift + 28 * lowered,
  };
  const angle = mix(oldAngle + (-1.05 - oldAngle) * (1 - reach), Math.atan2(rootX - palm.x, Math.max(8, palm.y - rootY)), weight);
  const normalX = Math.cos(angle);
  const normalY = Math.sin(angle);
  const alongX = -normalY;
  const alongY = normalX;
  const length = Math.max(2, (palm.x - rootX) * alongX + (palm.y - rootY) * alongY);
  // 短行程的控制点跟着臂长缩短，前缘和内侧都顺着前臂走。
  const outerRootY = mix(rootY - 12.5 * normalY, 143, mouseReach);
  const shoulder = {
    x: rootX - 12.5 * normalX,
    y: outerRootY - shoulderForward * (1 - mouseReach),
  };
  const shoulderRun = length * 0.46;
  const sideCurve = clamp((length - 22) * 0.16, 0, 7);
  const armpitRun = Math.min(13, length * 0.26);
  const armpit = { x: rootX + 11.2 * normalX + armpitRun * alongX, y: rootY + 11.2 * normalY + armpitRun * alongY };
  const insideRun = (length - armpitRun) * 0.37;
  const oldShoulder = { x: 73 - 2 * reach + 0.32 * oldAcross, y: 141 + 8 * reach };
  const oldArmpit = {
    x: 86 - 6 * reach + 0.27 * oldAcross,
    y: 148 + 14 * reach - 4 * lift + 23 * lowered + clamp(contactY - reference.y + 10, -12, 12) * 0.3 * reach,
  };
  const pose = poseLongReach({
    palm, reach, angle, pressDepth, mouseReach,
    palmRadius: mix(palmRadius, 9.4, mouseReach),
    shoulder: mixPoint(oldShoulder, shoulder, weight),
    outerControl: mixPoint(
      { x: oldShoulder.x - 12 - 5 * reach, y: oldShoulder.y + 7 },
      { x: shoulder.x + shoulderRun * alongX - sideCurve * normalX, y: outerRootY + shoulderRun * alongY - sideCurve * normalY },
      weight,
    ),
    armpit: mixPoint(oldArmpit, armpit, weight),
    innerControl: mixPoint(
      { x: oldArmpit.x - 3, y: oldArmpit.y - 3 + 10 * reach },
      { x: armpit.x + insideRun * alongX - sideCurve * normalX * 0.35, y: armpit.y + insideRun * alongY - sideCurve * normalY * 0.35 },
      weight,
    ),
    chest: { x: mix(100, 110, weight), y: mix(146, 140, weight) },
    palmTangent: mix(8 + 6 * reach, Math.min(13, length * 0.32), weight),
    headTurn: clamp((115 - x) / 84, 0, 1),
    headDip: clamp((key.y - 165) / 43, 0, 1),
    forwardReach: 0,
  }, key.y, bothExtended);
  return poseMouseReach(poseCenterReach(pose, x, key.y, bothExtended));
}

function positionShoulder(pose: PawPose, neckLift: number, frontOverlap = 0): void {
  // 每帧的爪姿独立生成。先让肩根随颈部抬起，再确定胸前的轮廓。
  pose.shoulder.x += 0.48 * neckLift;
  pose.shoulder.y -= 1.4 * neckLift;
  pose.outerControl.x += 0.15 * neckLift;
  pose.outerControl.y -= 0.45 * neckLift;
  pose.chest.y -= neckLift;
  if (!frontOverlap) return;
  // 镜像爪的 x 朝胸口增大。身侧藏在爪后，手臂的内线在胸前单独收笔。
  const shoulder = { x: 76, y: 145 - neckLift };
  const innerShoulder = { x: 94, y: 157 - neckLift };
  const angle = Math.atan2(86 - pose.palm.x, Math.max(10, pose.palm.y - shoulder.y));
  const across = { x: Math.cos(angle), y: Math.sin(angle) };
  const innerPalm = offset(pose.palm, across, pose.palmRadius);
  const outerPalm = offset(pose.palm, across, -pose.palmRadius);
  const innerGuide = mixPoint(innerShoulder, innerPalm, 0.45);
  innerGuide.y += 2;
  pose.innerShoulder = mixPoint(pose.innerShoulder ?? pose.armpit, innerShoulder, frontOverlap);
  pose.armpit = mixPoint(pose.armpit, { x: 72, y: 143 - neckLift }, frontOverlap);
  pose.innerControl = mixPoint(pose.innerControl, innerGuide, frontOverlap);
  pose.shoulder = mixPoint(pose.shoulder, shoulder, frontOverlap);
  pose.outerControl = mixPoint(pose.outerControl, mixPoint(shoulder, outerPalm, 0.45), frontOverlap);
  pose.angle = mix(pose.angle, angle, frontOverlap);
}

const rightPawMirror = new DOMMatrix([-1, 0, 0, 1, 240, 0]);

function drawPaws(
  ctx: CanvasRenderingContext2D, left: PawPose, right: PawPose | null, above: boolean, overlap: number,
  bodyPaths: Path2D[] | undefined,
): void {
  if ((left.reach >= crossover) === above) {
    // 握鼠标时肩位向外打开，把轮廓延伸到脸颊后方，转头够键时也能接上身体。
    const paw = drawFrontPaw(ctx, left, Math.max(overlap, left.mouseReach));
    bodyPaths?.push(paw);
  }
  if (right && (right.reach >= crossover) === above) {
    ctx.save();
    ctx.translate(240, 0);
    ctx.scale(-1, 1);
    const paw = drawFrontPaw(ctx, right, overlap);
    ctx.restore();
    if (bodyPaths) {
      const mirrored = new Path2D();
      mirrored.addPath(paw, rightPawMirror);
      bodyPaths.push(mirrored);
    }
  }
}

function applyBearStyle(ctx: CanvasRenderingContext2D, transform: DOMMatrix, character: Character): void {
  ctx.transform(transform.a, transform.b, transform.c, transform.d, transform.e, transform.f);
  ctx.fillStyle = colors[character].fur;
  ctx.strokeStyle = ink;
  ctx.lineWidth = outlineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

export function drawSceneChair(
  ctx: CanvasRenderingContext2D, character: Character,
  { camera, swivel = 0 }: Partial<Pick<ChairMotion, 'camera' | 'swivel'>> = {},
): void {
  ctx.save();
  clipAboveDesk(ctx);
  const matrix = camera ? camera.multiply(bearToScene) : bearToScene;
  ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
  drawSwivelChair(ctx, swivel, character === '一二');
  ctx.restore();
}

export interface Workstation {
  pressDepths: ReadonlyMap<KeyPlacement, number>;
  mouse: MousePosition;
  devicesFacePet: boolean;
  keyboardLayout: LayoutId;
}

export function drawWorkstation(
  ctx: CanvasRenderingContext2D, { pressDepths, mouse, devicesFacePet, keyboardLayout }: Workstation,
  character: Character, opacity = 1,
): void {
  if (opacity === 0) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  drawKeyboard(ctx, pressDepths, character, devicesFacePet, keyboardLayout);
  drawMouse(ctx, mouse, character === '一二', devicesFacePet);
  ctx.restore();
}

export function drawBearScene(
  ctx: CanvasRenderingContext2D, leftMotion: PawMotion | null, rightMotion: PawMotion | null,
  workstation: Workstation, character: Character, facing: Facing, rub: HeadRubMotion,
  sweat: SweatMotion | null, chair?: ChairMotion, workstationOpacity = 1, deskIdle?: BearIdlePose | null,
  characterOnly = false, gazeOffset?: Point,
): HeadHitArea {
  const { mouse } = workstation;
  const seatBlend = chair?.seatBlend ?? 0;
  const phone = deskIdle?.kind === 'phone' ? deskIdle.pose : null;
  const tea = deskIdle?.kind === 'tea' ? deskIdle.pose : null;
  const boba = deskIdle?.kind === 'boba' ? deskIdle.pose : null;
  const sleep = deskIdle?.kind === 'sleep' ? deskIdle.pose : null;
  const nosePick = deskIdle?.kind === 'nosePick' ? deskIdle.pose : null;
  const idleBusy = phone ? phone.pawBlend : tea ? tea.armReach : boba ? boba.armReach : sleep ? sleep.pawFold : 0;
  const pawFree = 1 - idleBusy;
  const leftReach = smoothStep(leftMotion?.swing ?? 0) * pawFree;
  // 抠鼻的爪子收回来时，画面右侧的爪子才逐渐接过按键。
  const rightReach = smoothStep(rightMotion?.swing ?? 0) * pawFree * (1 - (nosePick?.lift ?? 0));
  const mouseReach = leftReach * (leftMotion?.mouseGrip ?? 0);
  const leftKeyReach = leftReach - mouseReach;
  const bothExtended = smoothStep(Math.min(leftKeyReach, rightReach) / 0.86);
  const neckLift = 5 * bothExtended;

  // 上身绕坐姿下方倾向鼠标，双爪用新坐标换算落点，仍能对准鼠标和键帽。
  const lean = mouseReach * (1 - 0.18 * rightReach);
  const towardMouse = 15 + (mouseHome.x - mouse.x) * 0.25;
  let bodyTransform = lean > 0 ? bearToScene
    .translate(-towardMouse * lean, (1.6 + (mouse.y - mouseHome.y) * 0.1) * lean)
    .translate(120, 172).rotate(-6 * lean).translate(-120, -172) : bearToScene;
  let frontOverlap = 0;
  if (rightMotion && rightReach > 0) {
    // 够右上角时重心先跟向键帽，避免前爪从脸颊下方横拉出去。
    const target = sceneToBear.transformPoint(rightMotion.aim);
    const outward = smoothStep((target.x - 161) / 47);
    const backRow = 1 - smoothStep((target.y - 190) / 24);
    frontOverlap = smoothStep((target.x - 145) / 30) * backRow * smoothStep((rightReach - 0.12) / 0.5);
    const shift = rightReach * outward * backRow * (1 - 0.45 * leftReach);
    if (shift > 0) {
      bodyTransform = bodyTransform.translate(16 * shift, 0)
        .translateSelf(120, 195).rotateSelf(4 * shift).translateSelf(-120, -195);
    }
  }
  const toBear = bodyTransform === bearToScene ? sceneToBear : bodyTransform.inverse();
  const left = posePaw(leftMotion, leftReach, false, bothExtended, toBear);
  const right = rightMotion && rightReach > 0 ? posePaw(rightMotion, rightReach, true, bothExtended, toBear) : null;
  positionShoulder(left, neckLift);
  if (right) positionShoulder(right, neckLift, frontOverlap);
  const headFacing = rub.amount > 0 || deskIdle ? 'left' : facing;
  // 头抬高时肩线向上延伸一小段，身体下方的轮廓仍沿用坐姿。
  const shoulderOverlap = rub.amount * clamp(-rub.y / 55, 0, 1);
  const bodyInScene = chair ? chair.camera.multiply(bodyTransform).multiply(seatedWeight(chair)) : bodyTransform;
  const seatedScale = new DOMMatrix().translate(132, 190)
    .scale(chair?.bodyScale ?? 1).translate(-132, -190);
  const tabletop = ctx.getTransform().multiply(bearToScene);

  const torsoDx = phone ? phone.hunch * 1.2 + phone.headExtraX * 0.25
    : tea ? tea.headDx * 0.25 : boba ? boba.headDx * 0.25 : sleep ? sleep.headDx * 0.22 : 0;
  const torsoDy = phone ? phone.hunch * 7.2 + phone.headExtraY * 0.35
    : tea ? tea.mugLift * 1.5 + Math.min(0, tea.headDy) * 0.25
    : boba ? boba.cupLift * 1.2
    : sleep ? sleep.sleepPose * 4.2 + Math.min(0, sleep.headDy) * 0.3 : 0;
  const chairShiftX = phone ? phone.hunch * 1.0 : tea ? tea.mugLift * 0.8 : boba ? boba.cupLift * 0.6 : sleep ? sleep.sleepPose * 2.0 : 0;
  const chairShiftY = phone ? phone.hunch * 2.2 : tea ? tea.mugLift * 1.2 : boba ? boba.cupLift * 0.9 : sleep ? sleep.sleepPose * 2.5 : 0;
  const chairOverlay = !chair && (chairShiftX !== 0 || chairShiftY !== 0)
    ? { camera: new DOMMatrix().translate(chairShiftX * 2, chairShiftY * 2) }
    : chair;

  if (!characterOnly) drawSceneChair(ctx, character, chairOverlay);
  ctx.save();
  applyBearStyle(ctx, bodyInScene, character);
  let bodyPaths: Path2D[] | undefined;
  if (seatBlend < 1) {
    ctx.save();
    ctx.globalAlpha *= 1 - seatBlend;
    if (torsoDx !== 0 || torsoDy !== 0) ctx.translate(torsoDx, torsoDy);
    const localBodies: Path2D[] | undefined = character === '布布' || (character === '一二' && rub.amount > 0)
      ? [] : undefined;
    if (sleep && sleep.pawFold > 0.005) {
      const torso = drawSleepTorsoAndLeftArm(ctx, sleep);
      localBodies?.push(torso);
    } else {
      const restFade = phone ? 1 - phone.pawBlend : 1;
      const torso = drawTorso(ctx, left, right, neckLift, shoulderOverlap, restFade);
      localBodies?.push(torso);
      if (restFade > 0.01) {
        ctx.save();
        ctx.globalAlpha *= restFade;
        drawPaws(ctx, left, right, false, shoulderOverlap, localBodies);
        ctx.restore();
      }
    }
    if (localBodies) {
      if (torsoDx !== 0 || torsoDy !== 0) {
        const shift = new DOMMatrix().translate(torsoDx, torsoDy);
        bodyPaths = localBodies.map((path) => {
          const shifted = new Path2D();
          shifted.addPath(path, shift);
          return shifted;
        });
      } else {
        bodyPaths = localBodies;
      }
    }
    ctx.restore();
  }
  if (chair && seatBlend > 0) {
    ctx.save();
    ctx.transform(seatedScale.a, 0, 0, seatedScale.d, seatedScale.e, seatedScale.f);
    ctx.globalAlpha *= seatBlend;
    const seatedTorso = drawChairTorso(ctx, character);
    if (character === '布布' && seatBlend >= 0.5) {
      const occlusion = new Path2D();
      occlusion.addPath(seatedTorso, seatedScale);
      bodyPaths = [occlusion];
    }
    drawChairFeet(ctx, character, chair, tabletop, false);
    ctx.restore();
  }
  const collarVis = sleep ? 1 - smoothStep((sleep.sleepPose - 0.55) / 0.30) : 1;
  if (character === '一二' && collarVis > 0.01) {
    ctx.save();
    if (rub.amount > 0 && bodyPaths) {
      const collarClip = new Path2D();
      for (const path of bodyPaths) collarClip.addPath(path);
      ctx.clip(collarClip);
    }
    ctx.globalAlpha *= collarVis;
    ctx.fillStyle = ink;
    const align = chair?.headAlign ?? 0;
    if (align > 0) {
      ctx.translate(120 + 1.5 * align, 84 - 2.6 * align);
      ctx.scale(1 - 0.012 * align, 1 - 0.045 * align);
      ctx.translate(-120, -84);
    }
    if (seatBlend > 0) {
      const collarScale = 1 - 0.15 * seatBlend;
      ctx.translate(114 - 8 * seatBlend, 151);
      ctx.scale(collarScale, collarScale);
      ctx.translate(-114, -151);
    }
    const idleCollarLift = sleep ? Math.min(0, sleep.headDy) * 0.65
      : tea ? Math.min(0, tea.headDy) * 0.65
      : boba ? Math.min(0, boba.headDy) * 0.55 : 0;
    ctx.translate(rub.x * 0.065 + torsoDx, -neckLift + Math.min(0, rub.y * 0.075) + torsoDy + idleCollarLift);
    ctx.fill(collar);
    ctx.restore();
  }
  if (chair && seatBlend > 0 && chair.scoop < 0.44) {
    ctx.save();
    ctx.transform(seatedScale.a, 0, 0, seatedScale.d, seatedScale.e, seatedScale.f);
    ctx.globalAlpha *= seatBlend * (1 - smoothStep((chair.scoop - 0.12) / 0.32));
    drawChairHands(ctx, character, chair);
    ctx.restore();
  }
  ctx.restore();

  // 桌面固定在键盘所在的位置，椅子带着角色移动，脚抬过桌沿才画到前面。
  if (!characterOnly) {
    if (chair && chair.desk > 0) drawFishingDesk(ctx, chair.desk);
    drawWorkstation(ctx, workstation, character, workstationOpacity * (1 - (chair?.desk ?? 0)));
  }

  ctx.save();
  applyBearStyle(ctx, bodyInScene, character);
  if (seatBlend < 1 && pawFree > 0.01) {
    ctx.save();
    ctx.globalAlpha *= (1 - seatBlend) * pawFree;
    drawPaws(ctx, left, right, true, shoulderOverlap, bodyPaths);
    ctx.restore();
  }
  const footContact = chair ? smoothStep((chair.tableReach - 0.79) / 0.21) : 0;
  if (chair && seatBlend > 0 && footContact < 1) {
    ctx.save();
    ctx.transform(seatedScale.a, 0, 0, seatedScale.d, seatedScale.e, seatedScale.f);
    ctx.globalAlpha *= 1 - footContact;
    drawChairFeet(ctx, character, chair, tabletop, true);
    ctx.restore();
  }
  const head = drawHead(ctx, left, right, bothExtended, neckLift, character, headFacing, rub, sweat, bodyPaths,
    chair?.swivel ?? 0, chair?.headAlign, deskIdle, gazeOffset);
  ctx.restore();
  if (nosePick) {
    ctx.save();
    if (!characterOnly && workstationOpacity > 0) clipAboveKeyboard(ctx, -1);
    applyBearStyle(ctx, bodyInScene.multiply(head.transform), character);
    drawNosePickPaw(ctx, nosePick);
    ctx.restore();
  }
  if (footContact > 0) drawFishingFeet(ctx, character, footContact);
  if (chair && chair.scoop > 0) {
    drawScoopingFish(ctx, character, chair.scoop);
  }
  if (phone) {
    drawPhoneAndPaws(ctx, character, phone, bearToScene);
  } else if (tea) {
    drawTeaMugAndArms(ctx, character, tea, bearToScene);
  } else if (boba) {
    drawBobaCupAndArms(ctx, character, boba, head.transform, bearToScene);
  } else if (sleep) {
    drawRightFoldedForearm(ctx, character, sleep, torsoDx, torsoDy, bearToScene);
    // 用原头轮廓在颈肩交界处精准重描右脸颊下沿，避免右脸边缘露白点或双线。
    if (sleep.pawFold > 0.01) {
      ctx.save();
      applyBearStyle(ctx, bodyInScene, character);
      ctx.transform(head.transform.a, head.transform.b, head.transform.c, head.transform.d, head.transform.e, head.transform.f);
      ctx.beginPath();
      ctx.rect(134, 134, 72, 26);
      ctx.clip();
      ctx.fillStyle = colors[character].fur;
      ctx.fill(head.paths.outline);
      ctx.save();
      ctx.clip(head.paths.outline);
      ctx.fillStyle = colors[character].blush;
      oval(ctx, 155.5, 130.5 + sleep.sleepPose * 2.2, 14.7, 14.6);
      ctx.restore();
      ctx.stroke(head.paths.outline);
      ctx.restore();
    }
    drawZzz(ctx, sleep.zzzTime, sleep.zzzFade, bearToScene);
  }
  return head.hitArea;
}
