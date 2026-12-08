import {
  bearToScene, colors, drawBearScene, drawSceneChair, drawWorkstation,
  ink, outlineWidth, smile, type Character, type HeadHitArea, type Workstation,
} from './bearScene';
import { clamp, easeOutBack, easeOutCubic, mix, oval, smoothStep } from './drawUtils';

export interface CheekPinchMotion {
  x: number;
  y: number;
  amount: number;
  returning: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface HeadWarp {
  point: (x: number, y: number) => Point;
  pullY: number;
  outPull: number;
  downPull: number;
  pullMag: number;
  stretchRatio: number;
  liftRatio: number;
  pushRatio: number;
}

interface DeformedHead {
  outline: Path2D;
  cheeks: Path2D;
  chin: Path2D;
  tip: Point;
  chinAnchor: Point;
  chinAngle: number;
}

const zeroRub = { x: 0, y: 0, amount: 0 };
const nearEarX = 173;
const nearEarTilt = 0.35;
const earFurRadiusX = 13;
const earFurRadiusY = 13.5;

// 与 bearScene.ts 一致的 9 段闭合头部基准控制点（240×200 角色坐标系）。
const yierBaseSegments: readonly (readonly number[])[] = [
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

const bubuBaseSegments: readonly (readonly number[])[] = [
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

const pinchPalette: Record<Character, { pawRgb: string; mouthFill: string }> = {
  一二: { pawRgb: '228, 173, 146', mouthFill: '#f68f8e' },
  布布: { pawRgb: '255, 254, 253', mouthFill: '#f96f6f' },
};

// 一二双瓣心形领结（原点贴紧下巴中点）。
const pinchCollarFluff = new Path2D(
  'M -12.5 -1.5 C -14.5 4.0 -14.0 11.2 -10.0 14.8 '
  + 'C -6.6 17.6 -2.2 14.8 -0.8 10.6 '
  + 'C 0.8 14.6 5.2 17.4 8.8 14.8 '
  + 'C 13.0 11.4 13.8 4.2 11.8 -1.5 '
  + 'Q 0 -4.2 -12.5 -1.5 Z',
);

// 构造一二完整颈部丝带 + 双瓣心形领结（与 bearScene.collar 曲线完全一致，经躯干裁切永不露尖、进入揉脸零消失）。
function drawYierCollar(
  ctx: CanvasRenderingContext2D,
  leftNeck: Point,
  midNeck: Point,
  rightNeck: Point,
  chinAngle: number,
  clipPaths: readonly Path2D[],
): void {
  ctx.save();
  // 仅在躯干与肩臂轮廓内绘制丝带，确保两侧贴着脖颈自然收边，绝不探出空气变成细尖。
  const chestClip = new Path2D();
  for (const path of clipPaths) chestClip.addPath(path);
  ctx.clip(chestClip);

  // 1. 紧贴下巴底缘并自然垂过锁骨的黑色领口丝带（静息时与 bearScene.collar 的 Q(83,153)/(102,156)/(126,156)/Q(154,154) 精确重合）
  const lx = leftNeck.x - 4;
  const ly = leftNeck.y - 3;
  const rx = rightNeck.x + 11;
  const ry = rightNeck.y - 3;
  const midL = { x: midNeck.x - 12, y: midNeck.y + 5.6 };
  const midR = { x: midNeck.x + 12, y: midNeck.y + 5.6 };

  ctx.beginPath();
  ctx.moveTo(lx, ly);
  ctx.quadraticCurveTo(midNeck.x + 4, midNeck.y + 6.0, rx, ry);
  ctx.quadraticCurveTo(rightNeck.x - 2, rightNeck.y + 7.2, midR.x, midR.y);
  ctx.lineTo(midL.x, midL.y);
  ctx.quadraticCurveTo(leftNeck.x + 7, leftNeck.y + 6.8, lx, ly);
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();

  // 2. 居中的圆润双瓣心形领结（锚定下巴中点随动）
  ctx.translate(midNeck.x, midNeck.y + 1.5);
  ctx.rotate(chinAngle * 0.65);
  ctx.fill(pinchCollarFluff);
  ctx.restore();
}

// 肉乎乎的胖熊前臂 + 上下双圆指捏口（模块级预建，热路径零分配）。
const pinchPawOutline = new Path2D(
  'M -58 -21.5 C -40 -19.5 -20 -16.2 -5.5 -13.0 '
  + 'C 2.8 -11.2 4.4 -4.0 -2.0 -1.2 Q -4.4 0 -2.0 1.2 '
  + 'C 4.2 4.2 2.4 11.8 -6.0 13.6 C -20 16.5 -40 19.6 -58 21.5',
);
const pinchPawFill = (() => {
  const path = new Path2D(pinchPawOutline);
  path.closePath();
  return path;
})();

const pinchHeadHitPath = new Path2D(
  'M 155 215 C 155 120 220 58 314 58 C 408 58 468 118 468 212 C 468 290 412 332 314 332 C 216 332 155 292 155 215 Z',
);
const pinchCheekHitPath = (() => {
  const path = new Path2D();
  path.ellipse(180, 266, 52, 48, -0.15, 0, Math.PI * 2);
  return path;
})();

function lerpPt(a: Point, b: Point, t: number): Point {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
}

function splitCubic(p0: Point, c1: Point, c2: Point, p3: Point, t: number) {
  const q0 = lerpPt(p0, c1, t);
  const q1 = lerpPt(c1, c2, t);
  const q2 = lerpPt(c2, p3, t);
  const r0 = lerpPt(q0, q1, t);
  const r1 = lerpPt(q1, q2, t);
  const mid = lerpPt(r0, r1, t);
  return { l1: q0, l2: r0, mid, r1, r2: q2 };
}

function makeBubuRightEarClip(x: number, y: number, angle: number, scale: number): Path2D {
  const clip = new Path2D();
  clip.rect(-100, -80, 440, 360);
  // 半径比马蹄描边中心线略小 0.8px：既彻底裁净耳底内部可能露出的头顶黑线，又与马蹄外描边紧密咬合零缺口。
  clip.ellipse(x, y, 13.7 * scale, 14.2 * scale, angle, 0, Math.PI * 2);
  return clip;
}

function drawBubuRightEar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  turnLeft: number,
): void {
  const reveal = smoothStep(clamp(turnLeft, 0, 1));
  const rx = 14.5 * scale;
  const ry = 15.0 * scale;
  // 严格还原原版 WebP 布布右耳：前景马蹄形开放外轮廓 + 平底 D 形深色内耳。
  // 即使在轻捏/右推挤等小幅度下，双端微钩也自然衔接并略过头顶交点，配合耳孔裁切杜绝耳底残留黑线。
  const topHook = mix(0.34, 0.44, reveal);
  const botHook = mix(0.36, 0.52, reveal);
  const startAngle = Math.PI - topHook;
  const endAngle = Math.PI * 2 + botHook;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // 1. 耳内浅棕毛色填充（内缘向头内轻拱，与头部毛色完全融为一体）
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, startAngle, endAngle, false);
  ctx.quadraticCurveTo(0, ry * 0.68, -rx * Math.cos(topHook), ry * Math.sin(topHook));
  ctx.closePath();
  ctx.fillStyle = colors.布布.fur;
  ctx.fill();

  // 2. 开放式马蹄外轮廓描边（两端圆帽随转头自然探过头顶边界线）
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, startAngle, endAngle, false);
  ctx.strokeStyle = ink;
  ctx.lineWidth = outlineWidth;
  ctx.lineCap = 'round';
  ctx.stroke();

  // 3. 平底圆角 D 形深色内耳（外弧与马蹄轮廓同心，底边保持平直并随耳根越过头界）
  const irx = 9.3 * scale;
  const iry = 9.7 * scale;
  const baseY = mix(2.2, 3.0, reveal) * scale;
  const joinAngle = 0.05;
  ctx.beginPath();
  ctx.ellipse(0, 0, irx, iry, 0, Math.PI - joinAngle, Math.PI * 2 + joinAngle, false);
  ctx.quadraticCurveTo(irx * 0.96, baseY + 0.3 * scale, irx * 0.60, baseY);
  ctx.lineTo(-irx * 0.60, baseY);
  ctx.quadraticCurveTo(
    -irx * 0.96,
    baseY + 0.3 * scale,
    -irx * Math.cos(joinAngle),
    iry * Math.sin(joinAngle),
  );
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();

  ctx.restore();
}

// 双层高斯软体变形场：
// - 左脸颊核心层（46%，(44, 132)，σx=36, σy=22）：驱动左脸颊大幅外凸并刻出上颊 S 型凹弧；
// - 全头广域跟随层（52%，σ=250，+0.08 基础项）：带动右眼、右腮红与右脸外边缘按原版比例牵拉；
// - 颈根区域柔和收敛竖向位移，确保躯干稳坐转椅。
function createHeadWarp(pullX: number, pullY: number, amount: number): HeadWarp {
  const outPull = Math.max(0, -pullX);
  const inPush = Math.max(0, pullX);
  const upPull = Math.max(0, -pullY);
  const downPull = Math.max(0, pullY);
  const pullMag = Math.hypot(outPull, pullY);
  const stretchRatio = clamp(outPull / 30, 0, 1);
  const liftRatio = clamp(upPull / 24, 0, 1);
  const pushRatio = clamp(inPush / 12, 0, 1);

  const cheekX = 44;
  const cheekY = 132;
  const centerX = 118;
  const centerY = 94;

  const rawMag = Math.hypot(pullX, pullY);
  const ux = rawMag > 0.01 ? pullX / rawMag : -1;
  const uy = rawMag > 0.01 ? pullY / rawMag : 0;
  const vx = -uy;
  const vy = ux;
  const poisson = -0.055 * clamp(pullMag / 34, 0, 1) + 0.045 * pushRatio;

  const cheekSigX2 = 2 * 36 * 36;
  const cheekSigY2 = 2 * 22 * 22;
  const broadSig2 = 2 * 250 * 250;

  const point = (x: number, y: number): Point => {
    const dx = x - cheekX;
    const dy = y - cheekY;

    const cheekCore = Math.exp(-(dx * dx) / cheekSigX2 - (dy * dy) / cheekSigY2);
    const headFollow = Math.exp(-((dx * 0.75) ** 2 + (dy * 0.90) ** 2) / broadSig2);

    const neckDx = x - 122;
    const neckDy = y - 154;
    const neckPin = Math.exp(-(neckDx * neckDx) / (2 * 42 * 42) - (neckDy * neckDy) / (2 * 22 * 22));

    const xWeight = (0.46 * cheekCore + 0.52 * headFollow + 0.08) * (1 - 0.14 * neckPin);
    const yWeight = (0.50 * cheekCore + 0.44 * headFollow + 0.06) * (1 - 0.46 * neckPin);

    const rx = x - centerX;
    const ry = y - centerY;
    const perpProj = rx * vx + ry * vy;
    const squeezeScale = poisson * (0.35 + 0.65 * headFollow);

    const restPuffX = -(2.4 * amount + 3.0 * clamp(Math.abs(pullY) / 22, 0, 1)) * cheekCore * (1 - pushRatio);

    return {
      x: x + pullX * xWeight + restPuffX + vx * perpProj * squeezeScale,
      y: y + pullY * yWeight + vy * perpProj * squeezeScale,
    };
  };

  return { point, pullY, outPull, downPull, pullMag, stretchRatio, liftRatio, pushRatio };
}

// 构造经过「左颊主导 + 全头连带」软体变形的 100% 闭合无缺口头部轮廓。
// 布布进入捏脸后按 easeAmount 将右脸轮廓平滑插值到一二的圆滑侧脸（同 bearScene.bubuHeadWhileRubbing），消除右侧外凸腮角。
function buildDeformedHead(character: Character, warp: HeadWarp, amount: number): DeformedHead {
  const isBubu = character === '布布';
  const base = isBubu
    ? bubuBaseSegments.map((seg, idx) => {
      // 保留左颊与下巴平滑衔接，随 amount 将右侧轮廓 [5..7] 插值成一二的顺滑圆弧（零外凸）
      if (idx < 5 || idx > 7 || amount <= 0) return seg;
      const target = yierBaseSegments[idx];
      const w = clamp(amount);
      return seg.map((v, i) => mix(v, target[i], w));
    })
    : yierBaseSegments;
  const splitT = isBubu ? 0.56 : 0.50;

  const p0: Point = { x: base[0][0], y: base[0][1] };
  const c1: Point = { x: base[1][0], y: base[1][1] };
  const c2: Point = { x: base[1][2], y: base[1][3] };
  const p3: Point = { x: base[1][4], y: base[1][5] };

  const { l1, l2, mid: restTip, r1, r2 } = splitCubic(p0, c1, c2, p3, splitT);

  const wp0 = warp.point(p0.x, p0.y);
  const wl1 = warp.point(l1.x, l1.y);
  const wtip = warp.point(restTip.x, restTip.y);
  const wp3 = warp.point(p3.x, p3.y);

  // 保证被手爪捏住的脸颊顶点 tip 保持饱满圆润的麻薯弧度（自动垂直于拉伸方向、绝不挤出尖角）。
  const rawL2 = warp.point(l2.x, l2.y);
  const rawR1 = warp.point(r1.x, r1.y);
  const tanX = rawR1.x - rawL2.x;
  const tanY = rawR1.y - rawL2.y;
  const tanLen = Math.hypot(tanX, tanY) || 1;
  const uTx = tanX / tanLen;
  const uTy = tanY / tanLen;
  const plumpBoost = 1 + 0.16 * warp.stretchRatio + 0.10 * warp.liftRatio;
  const hL = Math.hypot(wtip.x - rawL2.x, wtip.y - rawL2.y) * plumpBoost;
  const hR = Math.hypot(rawR1.x - wtip.x, rawR1.y - wtip.y) * plumpBoost;
  const wl2: Point = { x: wtip.x - uTx * hL, y: wtip.y - uTy * hL };
  const wr1: Point = { x: wtip.x + uTx * hR, y: wtip.y + uTy * hR };
  const wr2 = warp.point(r2.x, r2.y);

  // 上颊太阳穴段 [2] 的首控制点略微内收，与大幅外凸的左脸颊衔接出原版标志性的柔和 S 型内凹！
  const s2 = base[2];
  const s2c1Raw = warp.point(s2[0], s2[1]);
  const s2c2 = warp.point(s2[2], s2[3]);
  const s2end = warp.point(s2[4], s2[5]);
  const scoopPull = clamp(warp.pullMag / 26, 0, 1) * (1 - warp.pushRatio);
  const s2c1: Point = {
    x: s2c1Raw.x + 12.5 * scoopPull,
    y: s2c1Raw.y + 5.5 * warp.stretchRatio - 2.5 * warp.liftRatio,
  };

  const wSeg = (s: readonly number[]) => {
    const a = warp.point(s[0], s[1]);
    const b = warp.point(s[2], s[3]);
    const c = warp.point(s[4], s[5]);
    return ` C ${a.x} ${a.y} ${b.x} ${b.y} ${c.x} ${c.y}`;
  };

  const cheeksD =
    `M ${wp0.x} ${wp0.y}`
    + ` C ${wl1.x} ${wl1.y} ${wl2.x} ${wl2.y} ${wtip.x} ${wtip.y}`
    + ` C ${wr1.x} ${wr1.y} ${wr2.x} ${wr2.y} ${wp3.x} ${wp3.y}`
    + ` C ${s2c1.x} ${s2c1.y} ${s2c2.x} ${s2c2.y} ${s2end.x} ${s2end.y}`
    + wSeg(base[3])
    + wSeg(base[4])
    + wSeg(base[5])
    + wSeg(base[6]);

  const s6End = warp.point(base[6][4], base[6][5]);
  const chinSegs = wSeg(base[7]) + wSeg(base[8]);

  const chinAnchor = warp.point(114, 151.0);
  const chinL = warp.point(102, 150.8);
  const chinR = warp.point(126, 150.8);
  const chinAngle = Math.atan2(chinR.y - chinL.y, chinR.x - chinL.x);

  return {
    outline: new Path2D(`${cheeksD}${chinSegs} Z`),
    cheeks: new Path2D(cheeksD),
    chin: new Path2D(`M ${s6End.x} ${s6End.y}${chinSegs}`),
    tip: wtip,
    chinAnchor,
    chinAngle,
  };
}

// 静息坐姿躯干 + 左垂臂（下缘与键盘/转椅 100% 锚定不跑偏，左右肩顶自动向上藏入变形后的下巴内侧）。
function buildSeatedBody(
  leftChin: DOMPoint,
  midChin: DOMPoint,
  rightChin: DOMPoint,
): {
  torsoEdge: Path2D;
  torsoFill: Path2D;
  leftArmStroke: Path2D;
  leftArmFill: Path2D;
  bodyPaths: readonly Path2D[];
} {
  const lsx = 73 + clamp((leftChin.x - 75) * 0.25, -5.0, 3.8);
  const lsy = Math.min(141, leftChin.y - 4);
  const rsx = 157 + clamp((rightChin.x - 155) * 0.20, -3.5, 3.2);
  const rsy = Math.min(145, rightChin.y - 4);
  const neckTopY = Math.min(139, midChin.y - 5);
  const lLift = 141 - lsy;
  const rLift = 145 - rsy;

  const torsoEdge = new Path2D(
    `M 86 171 C 85 178 75 196 80 201 L 148 201 `
    + `C 155 191 150 186 147 180 C 152 187 171 187 171 177 `
    + `C 172 ${165 - rLift * 0.35} ${167 + (rsx - 157) * 0.6} ${150 - rLift * 0.65} ${rsx} ${rsy}`,
  );
  const torsoFill = new Path2D(torsoEdge);
  torsoFill.bezierCurveTo(134, neckTopY, 104, neckTopY, lsx + 9, lsy + 2);
  torsoFill.bezierCurveTo(78 + (lsx - 73) * 0.5, 153 - lLift * 0.35, 88, 166, 86, 171);

  const angle = -1.05;
  const r = 11.5;
  const acrossX = Math.cos(angle);
  const acrossY = Math.sin(angle);
  const outerX = 79 - acrossX * r;
  const outerY = 183 - acrossY * r;
  const innerX = 79 + acrossX * r;
  const innerY = 183 + acrossY * r;
  const tanX = acrossY * 8;
  const tanY = acrossX * 8;

  const leftArmStroke = new Path2D();
  leftArmStroke.moveTo(lsx, lsy);
  leftArmStroke.bezierCurveTo(61 + (lsx - 73) * 0.65, 148 - lLift * 0.45, outerX + tanX, outerY - tanY, outerX, outerY);
  leftArmStroke.arc(79, 183, r, angle - Math.PI, angle, true);
  leftArmStroke.bezierCurveTo(innerX + tanX, innerY - tanY, 83, 168, 86, 171);

  const leftArmFill = new Path2D(leftArmStroke);
  leftArmFill.lineTo(100, neckTopY + 5);
  leftArmFill.closePath();

  return {
    torsoEdge,
    torsoFill,
    leftArmStroke,
    leftArmFill,
    bodyPaths: [torsoFill, leftArmFill],
  };
}

function drawBubuLeftEar(ctx: CanvasRenderingContext2D, x: number, y: number, tilt: number, scale: number): void {
  ctx.fillStyle = ink;
  oval(ctx, x, y, 16 * scale, 16.5 * scale, tilt);
  ctx.fillStyle = colors.布布.fur;
  oval(ctx, x, y, earFurRadiusX * scale, earFurRadiusY * scale, tilt);
  ctx.fillStyle = ink;
  oval(ctx, x, y + 1 * scale, 9.5 * scale, 10 * scale, tilt);
}

// 1:1 对齐原版 WebP 嘴巴实测形态：上唇微平/微凹、下腹更圆润饱满的微笑小船豆瓣（两端圆角无尖角），
// 锚定在恒定相对右眼的偏移位置 mouthPos 上（确保右眼与嘴巴的间距严格恒定！）。
function drawPinchMouth(
  ctx: CanvasRenderingContext2D,
  character: Character,
  warp: HeadWarp,
  amount: number,
  headRot: number,
  mouthPos: Point,
): void {
  const { x: mx, y: my } = mouthPos;

  const smileAlpha = 1 - smoothStep(amount / 0.38);
  if (smileAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha *= smileAlpha;
    ctx.translate(mx - 111, my - 113);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.9;
    ctx.stroke(smile);
    ctx.restore();
  }

  const openBlend = smoothStep((amount - 0.12) / 0.52);
  if (openBlend <= 0.01) return;

  const horizPull = warp.stretchRatio * (1 - 0.40 * warp.liftRatio);
  const downSoften = clamp(warp.downPull / 20, 0, 1);

  const halfW = (7.4 + 3.8 * horizPull + 1.1 * warp.liftRatio - 1.2 * warp.pushRatio) * mix(0.72, 1, openBlend);
  const cornerR = (2.1 - 0.55 * horizPull + 0.15 * warp.liftRatio) * mix(0.75, 1, openBlend);
  const upperSag = (1.15 - 0.85 * horizPull + 0.35 * warp.liftRatio) * openBlend;
  const lowerBelly = (5.3 - 1.55 * horizPull + 0.25 * warp.liftRatio + 0.3 * warp.pushRatio) * openBlend;

  const targetWorldRot = (
    0.26 + 0.09 * horizPull + 0.25 * warp.liftRatio - 0.18 * downSoften - 0.18 * warp.pushRatio
  ) * amount;
  const mouthRot = clamp(targetWorldRot - headRot, -0.22, 0.44);

  ctx.save();
  ctx.globalAlpha *= openBlend;
  ctx.translate(mx, my);
  ctx.rotate(mouthRot);

  const innerX = Math.max(2.0, halfW - cornerR);
  const topY = -cornerR * 0.85;
  const botCornerY = cornerR * 0.65;

  ctx.beginPath();
  ctx.moveTo(-innerX, topY);
  ctx.quadraticCurveTo(0, topY + upperSag, innerX, topY);
  ctx.bezierCurveTo(
    halfW + cornerR * 0.35, topY + cornerR * 0.15,
    halfW + cornerR * 0.25, botCornerY + cornerR * 0.45,
    innerX * 0.92, botCornerY + cornerR * 0.55,
  );
  ctx.bezierCurveTo(
    innerX * 0.45, lowerBelly,
    -innerX * 0.45, lowerBelly,
    -innerX * 0.92, botCornerY + cornerR * 0.55,
  );
  ctx.bezierCurveTo(
    -halfW - cornerR * 0.25, botCornerY + cornerR * 0.45,
    -halfW - cornerR * 0.35, topY + cornerR * 0.15,
    -innerX, topY,
  );
  ctx.closePath();

  ctx.fillStyle = pinchPalette[character].mouthFill;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

// 捏脸胖熊爪：紧扣大幅外凸的左脸颊顶点 tip，双指圆润嵌入麻薯脸颊外沿，腕部平滑淡出。
function drawPinchingPaw(
  ctx: CanvasRenderingContext2D,
  character: Character,
  tip: Point,
  amount: number,
  warp: HeadWarp,
  returning: boolean,
): void {
  const slideProgress = returning ? smoothStep(amount) : easeOutCubic(clamp(amount / 0.85));
  const opacity = smoothStep(amount / 0.34);
  if (opacity <= 0.01) return;

  const { pawRgb } = pinchPalette[character];
  const slideOffsetX = -26 * (1 - slideProgress);
  const pawAngle = clamp(warp.pullY * 0.015, -0.38, 0.36);
  const pinchSqueeze = 1 - 0.10 * clamp(warp.pullMag / 28, 0, 1);

  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(tip.x + 6.5 + slideOffsetX, tip.y);
  ctx.rotate(pawAngle);
  ctx.scale(1, pinchSqueeze);

  const fillGrad = ctx.createLinearGradient(-56, 0, -28, 0);
  fillGrad.addColorStop(0, `rgba(${pawRgb}, 0)`);
  fillGrad.addColorStop(0.5, `rgba(${pawRgb}, 0.72)`);
  fillGrad.addColorStop(1, `rgba(${pawRgb}, 1)`);
  ctx.fillStyle = fillGrad;
  ctx.fill(pinchPawFill);

  const strokeGrad = ctx.createLinearGradient(-56, 0, -28, 0);
  strokeGrad.addColorStop(0, 'rgba(72, 36, 28, 0)');
  strokeGrad.addColorStop(0.5, 'rgba(72, 36, 28, 0.72)');
  strokeGrad.addColorStop(1, 'rgba(72, 36, 28, 1)');
  ctx.strokeStyle = strokeGrad;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(pinchPawOutline);
  ctx.restore();
}

export function drawCheekPinchFrame(
  ctx: CanvasRenderingContext2D,
  workstation: Workstation,
  character: Character,
  pinch: CheekPinchMotion,
  reducedMotion = false,
): HeadHitArea {
  const { x, y, amount, returning } = pinch;
  const hitArea: HeadHitArea = {
    path: pinchHeadHitPath,
    cheek: pinchCheekHitPath,
    transform: ctx.getTransform(),
  };

  if (amount <= 0.001) {
    return drawBearScene(ctx, null, null, workstation, character, 'left', zeroRub, null);
  }

  const p = clamp(amount);
  const easeAmount = reducedMotion ? p : (returning ? 1 - easeOutBack(1 - p, 1.25) : easeOutCubic(p));

  // 左脸颊为主的大幅软弹拉程（左拉可达 49 单位突出饱满脸颊，上提 31、下拽 22、右挤 12）。
  const rawBx = (reducedMotion && Math.hypot(x, y) <= 8 ? -52 : x) * 0.5;
  const rawBy = (reducedMotion && Math.hypot(x, y) <= 8 ? -20 : y) * 0.5;
  const pullX = (rawBx < 0 ? -49 * Math.tanh(-rawBx / 36) : 12 * Math.tanh(rawBx / 24)) * easeAmount;
  const pullY = (rawBy < 0 ? -31 * Math.tanh(-rawBy / 30) : 22 * Math.tanh(rawBy / 28)) * easeAmount;

  const warp = createHeadWarp(pullX, pullY, easeAmount);

  // 1. 转椅与躯干稳稳锚定在原坐姿（仅微幅承重晃动，绝不拽跑身体！）
  const torsoDx = clamp(pullX * 0.045, -1.8, 1.2);
  const torsoDy = clamp(pullY * 0.02, -0.8, 1.0);
  drawSceneChair(ctx, character, {
    camera: new DOMMatrix().translate(torsoDx * 1.4, torsoDy * 1.2),
  });

  // 2. 头部围绕头心 (116, 108) 微倾：不再抵消右眼、右腮红与右脸外边缘的向左牵拉位移！
  const headRot = clamp(
    (0.045 + 0.055 * warp.stretchRatio + 0.085 * warp.liftRatio - 0.065 * clamp(warp.downPull / 20, 0, 1))
      * easeAmount * (1 - warp.pushRatio * 1.15),
    -0.10,
    0.17,
  );
  const headLocalMatrix = new DOMMatrix()
    .translateSelf(116, 108)
    .rotateSelf((headRot * 180) / Math.PI)
    .translateSelf(-116, -108);

  const head = buildDeformedHead(character, warp, easeAmount);
  const leftChinPt = warp.point(76, 148);
  const rightChinPt = warp.point(156, 148);
  const leftChinInBody = headLocalMatrix.transformPoint(new DOMPoint(leftChinPt.x, leftChinPt.y));
  const midChinInBody = headLocalMatrix.transformPoint(new DOMPoint(head.chinAnchor.x, head.chinAnchor.y));
  const rightChinInBody = headLocalMatrix.transformPoint(new DOMPoint(rightChinPt.x, rightChinPt.y));
  const seated = buildSeatedBody(leftChinInBody, midChinInBody, rightChinInBody);

  // 3. 坐姿躯干 + 静息垂臂 + 一二完整颈部黑丝带与双瓣领结（经躯干裁切、位于键盘之后，零消失也绝不露尖）
  const bodyMatrix = bearToScene.translate(torsoDx, torsoDy);
  ctx.save();
  ctx.transform(bodyMatrix.a, bodyMatrix.b, bodyMatrix.c, bodyMatrix.d, bodyMatrix.e, bodyMatrix.f);
  ctx.fillStyle = colors[character].fur;
  ctx.strokeStyle = ink;
  ctx.lineWidth = outlineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fill(seated.torsoFill);
  ctx.stroke(seated.torsoEdge);
  ctx.fill(seated.leftArmFill);
  ctx.stroke(seated.leftArmStroke);
  if (character === '一二') {
    drawYierCollar(
      ctx,
      leftChinInBody,
      midChinInBody,
      rightChinInBody,
      head.chinAngle + headRot,
      seated.bodyPaths,
    );
  }
  ctx.restore();

  // 4. 键盘与鼠标
  drawWorkstation(ctx, workstation, character);

  // 5. 全头绘制（左颊主导大形变 + 其余部分自然连带 + 精确匹配原版左眼与圆头胶囊豆瓣嘴）
  ctx.save();
  ctx.transform(bodyMatrix.a, bodyMatrix.b, bodyMatrix.c, bodyMatrix.d, bodyMatrix.e, bodyMatrix.f);
  ctx.transform(
    headLocalMatrix.a, headLocalMatrix.b, headLocalMatrix.c,
    headLocalMatrix.d, headLocalMatrix.e, headLocalMatrix.f,
  );
  ctx.lineWidth = outlineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;

  const isBubu = character === '布布';
  // 严格对齐原版 WebP 实测的头部左转微透视：
  // 一二左耳宽基本不变仅略向额后缩藏（外露高度约 -2.5~3.5px），右耳约 +13%（实测 37.8 vs 待机 33.2）；
  // 布布左耳约 -7% 微缩藏，右耳约 +10%（实测内耳 20.7×21.6 vs 待机 19×20）。
  const turnLeft = clamp(
    (0.28 + 0.72 * clamp(warp.stretchRatio * 0.85 + warp.liftRatio * 0.55, 0, 1)) * easeAmount
      - 0.45 * warp.pushRatio * easeAmount,
    -0.25,
    1,
  );
  const leftEarScale = 1 - (isBubu ? 0.07 : 0.05) * turnLeft;
  const rightEarScale = 1 + (isBubu ? 0.10 : 0.13) * turnLeft;

  const leftEarRaw = warp.point(isBubu ? 66 : 67, isBubu ? 40 : 41);
  const rightEarRaw = warp.point(nearEarX, 40);
  const leftEarPt: Point = {
    x: leftEarRaw.x + 2.0 * turnLeft,
    y: leftEarRaw.y + 3.0 * turnLeft,
  };
  const rightEarPt: Point = isBubu
    ? {
        x: rightEarRaw.x - 2.2 * turnLeft,
        y: rightEarRaw.y + 2.4 * turnLeft,
      }
    : {
        x: rightEarRaw.x - 1.8 * turnLeft,
        y: rightEarRaw.y + 2.0 * turnLeft,
      };
  const earSkewRot = clamp(-warp.outPull * 0.004 + pullY * 0.0025, -0.18, 0.14);
  const leftEarTilt = -0.32 + earSkewRot;

  if (isBubu) {
    drawBubuLeftEar(ctx, leftEarPt.x, leftEarPt.y, leftEarTilt, leftEarScale);
  } else {
    ctx.fillStyle = ink;
    oval(ctx, leftEarPt.x, leftEarPt.y, 15.2 * leftEarScale, 15.8 * leftEarScale, leftEarTilt);
  }

  ctx.fillStyle = colors[character].fur;
  ctx.fill(head.outline);

  // 先确定受牵拉后的右眼锚点，再以恒定间距锚定右腮红与嘴巴（与原版实测完全一致：右眼–嘴巴与右眼–右腮红间距恒定！）。
  const gazeX = -5.2 * easeAmount + clamp(pullX * 0.06, -3.2, 2.8);
  const gazeY = 1.6 * easeAmount + clamp(pullY * 0.07, -2.5, 2.5);
  const horizPull = warp.stretchRatio * (1 - 0.35 * warp.liftRatio);
  const downSoften = clamp(warp.downPull / 20, 0, 1);

  const lEyeBase = warp.point(84.5 + gazeX, 108.5 + gazeY);
  const rEyeBase = warp.point(137.5 + gazeX, 109.5 + gazeY);
  const rEye: Point = {
    x: rEyeBase.x - 2.4 * horizPull - 1.2 * warp.liftRatio,
    y: rEyeBase.y - 0.8 * warp.liftRatio + 0.5 * downSoften,
  };
  const lEye: Point = {
    x: lEyeBase.x - 3.6 * horizPull - 0.6 * warp.liftRatio,
    y: lEyeBase.y - 1.4 * warp.liftRatio + 0.9 * downSoften,
  };

  // 右侧面部单元微倾角：右腮红与嘴巴绕右眼刚性随转，严格保持与右眼的恒定距离！
  const rightClusterTilt = clamp(
    (0.08 + 0.07 * horizPull + 0.14 * warp.liftRatio - 0.12 * downSoften) * easeAmount * (1 - warp.pushRatio),
    -0.14,
    0.26,
  );
  const cosC = Math.cos(rightClusterTilt);
  const sinC = Math.sin(rightClusterTilt);
  const fromRightEye = (ox: number, oy: number): Point => ({
    x: rEye.x + ox * cosC - oy * sinC,
    y: rEye.y + ox * sinC + oy * cosC,
  });

  // 静息基准偏移：rEye=(137.5,109.5) -> rBlush=(155.5,130.5) => (+18.0, +21.0)；mouth=(111,113.5) => (-26.5, +4.0)
  const rBlush = fromRightEye(18.0, 21.0);
  const mouthPos = fromRightEye(-26.5, 4.2 + 0.8 * easeAmount);

  // 在画面坐标系中约束左眼始终高于嘴巴至少 4.5 单位，防止大幅下拽时倒置。
  const toHeadLocal = headLocalMatrix.inverse();
  const lEyeWorld = headLocalMatrix.transformPoint(new DOMPoint(lEye.x, lEye.y));
  const mouthWorld = headLocalMatrix.transformPoint(new DOMPoint(mouthPos.x, mouthPos.y));
  const maxAllowedEyeWorldY = mouthWorld.y - 4.5;
  if (lEyeWorld.y > maxAllowedEyeWorldY) {
    const clampedLocal = toHeadLocal.transformPoint(new DOMPoint(lEyeWorld.x, maxAllowedEyeWorldY));
    lEye.x = clampedLocal.x;
    lEye.y = clampedLocal.y;
  }

  // 双腮红：左腮红随左脸颊滑出，右腮红按恒定偏移紧跟右眼。
  ctx.save();
  ctx.clip(head.outline);
  ctx.fillStyle = colors[character].blush;
  const lBlush = warp.point(56.5, 128);
  const lBlushStretch = 1 + 0.16 * warp.stretchRatio - 0.10 * warp.pushRatio;
  const blushRot = clamp(0.18 * warp.stretchRatio + 0.35 * warp.liftRatio - 0.18, -0.45, 0.55);
  oval(ctx, lBlush.x, lBlush.y, 14.5 * lBlushStretch, 14.6 / Math.sqrt(lBlushStretch), blushRot);
  oval(ctx, rBlush.x, rBlush.y, 14.7, 14.6);
  ctx.restore();

  // 头部描边与前景右耳
  if (isBubu) {
    const bubuRightEarAngle = 0.72 + earSkewRot * 0.5;
    ctx.save();
    ctx.clip(makeBubuRightEarClip(rightEarPt.x, rightEarPt.y, bubuRightEarAngle, rightEarScale), 'evenodd');
    ctx.stroke(head.cheeks);
    for (const body of seated.bodyPaths) {
      const outside = new Path2D();
      outside.rect(-100, -80, 440, 360);
      outside.addPath(body, toHeadLocal);
      ctx.clip(outside, 'evenodd');
    }
    ctx.stroke(head.chin);
    ctx.restore();
    drawBubuRightEar(ctx, rightEarPt.x, rightEarPt.y, bubuRightEarAngle, rightEarScale, turnLeft);
  } else {
    ctx.stroke(head.outline);
    ctx.fillStyle = ink;
    oval(ctx, rightEarPt.x, rightEarPt.y, 16.6 * rightEarScale, 16.1 * rightEarScale, nearEarTilt + earSkewRot * 0.5);
  }

  // 双眼：左眼精准匹配原版横向拉扁/高提上扬；右眼大幅跟移且保持圆润（与原版实测 ratio≈0.97 一致）！
  const lEyeRx = mix(6.9, 6.9 + 1.60 * horizPull + 0.30 * warp.liftRatio - 0.35 * warp.pushRatio, easeAmount);
  const lEyeRy = mix(
    7.2,
    5.95 - 1.95 * horizPull - 1.25 * warp.liftRatio - 0.75 * downSoften + 0.65 * warp.pushRatio,
    easeAmount,
  );
  const targetWorldEyeRot = (
    0.20 - 0.02 * horizPull + 0.17 * warp.liftRatio - 0.18 * downSoften - 0.14 * warp.pushRatio
  ) * easeAmount;
  const lEyeRot = clamp(targetWorldEyeRot - headRot, -0.22, 0.32);

  ctx.fillStyle = ink;
  oval(ctx, lEye.x, lEye.y, lEyeRx, Math.max(3.9, lEyeRy), lEyeRot);
  oval(ctx, rEye.x, rEye.y, 7.0, 6.85);

  drawPinchMouth(ctx, character, warp, easeAmount, headRot, mouthPos);

  drawPinchingPaw(ctx, character, head.tip, p, warp, returning);
  ctx.restore();

  return hitArea;
}
