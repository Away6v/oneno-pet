import {
  bearToScene, collar, colors, drawSceneChair, drawWorkstation, ink, outlineWidth, sideHead, smile,
  type HeadHitArea, type Workstation,
} from './bearScene';
import { bell, clamp, easeInOutCubic, easeOutCubic, mix, oval, smoothStep } from './drawUtils';
import { makeupReturnMs, makeupTileAt, type MakeupPose } from './makeupMotion';

const left = 123;
const top = 58;
const strokeW = 6.0;

const compactPink = '#f6cde4';
const mintRibbon = '#b4dfd0';
const puffFill = '#fffcfa';
const powderPink = '#f4c9c6';

const head = new Path2D('M 164 218 C 156 160 176 116 195 103 C 183 60 225 42 248 80 C 291 64 353 64 387 80 C 422 42 459 72 445 108 C 477 146 479 212 465 254 C 455 295 417 316 308 318 C 219 319 166 305 163 266 C 162 250 167 234 164 218 Z');

// 将 bearScene (240x200) 坐标系映射到补妆局部坐标系 (390x366)，与待机态零跳变对齐。
const bearToTile = new DOMMatrix().translate(-left, -top).multiply(bearToScene);
const tileToBear = bearToTile.inverse();

// 键盘后沿在 tile 坐标系下的裁切线（与 drawUtils.clipAboveKeyboard 一致，留 4px 余量自然藏入键帽后）。
function clipAboveDeskInTile(ctx: CanvasRenderingContext2D): void {
  const yAt = (x: number) => 296 + (x - 205) * 0.047;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(390, 0);
  ctx.lineTo(390, yAt(390));
  ctx.lineTo(0, yAt(0));
  ctx.closePath();
  ctx.clip();
}

function buildIdleLeftPawPath(tuck: number): { edge: Path2D; fill: Path2D } {
  const k = clamp(tuck);
  const angle = -1.05;
  const r = mix(11.5, 7.5, k);
  // 从待机左爪位置平滑向内、向下收入左躯干边缘与键盘后方，k=1 时完全藏入体内无跳变
  const shX = mix(73, 85, k);
  const shY = mix(141, 144, k);
  const ocX = mix(61, 83, k);
  const ocY = mix(148, 162, k);
  const palmX = mix(79, 88, k);
  const palmY = mix(183, 204, k);
  const ax = Math.cos(angle);
  const ay = Math.sin(angle);
  const ox = palmX - ax * r;
  const oy = palmY - ay * r;
  const ix = palmX + ax * r;
  const iy = palmY + ay * r;
  const tx = ay * 8 * (1 - k * 0.4);
  const ty = ax * 8 * (1 - k * 0.4);
  const edge = new Path2D();
  edge.moveTo(shX, shY);
  edge.bezierCurveTo(ocX, ocY, ox + tx, oy - ty, ox, oy);
  edge.arc(palmX, palmY, r, angle - Math.PI, angle, true);
  edge.bezierCurveTo(ix + tx, iy - ty, mix(83, 89, k), mix(168, 182, k), mix(86, 89, k), mix(171, 180, k));
  const fill = new Path2D(edge);
  fill.lineTo(100, 146);
  fill.closePath();
  return { edge, fill };
}

type EyeMode = 'open' | 'blink' | 'happy';
type PuffMode = 'none' | 'flat' | 'lift' | 'pat';
type CloudKind =
  | 'none'
  | 'dab1' | 'dab2' | 'dab3'
  | 'rightHit1' | 'rightDrift1' | 'rightDrift2' | 'rightHit2' | 'rightDrift3' | 'rightFade'
  | 'leftHit1' | 'leftDrift1' | 'leftHit2' | 'leftDrift2' | 'leftHit3' | 'leftDrift3';

interface FrameSpec {
  // 0 = 完全待机躯干（与 bearScene 一致），1 = 补妆抬手躯干
  torsoOpen: number;
  // 待机态左右休眠爪向下探入桌后取物的进度（0 = 正常停放，1 = 完全收回桌后）
  idleLeftDip: number;
  idleRightRest: number;
  // 头部变换以两耳中点 (184, 38.4) 为枢轴
  hx: number;
  hy: number;
  hDeg: number;
  hSx: number;
  hSy: number;
  earSpread: number;
  // 五官在头内局部偏移与嘴型收紧比例
  faceDx: number;
  faceDy: number;
  tightMouth: number;
  eyeMode: EyeMode;
  // 粉红圆镜 + 手柄 + 左爪
  mirrorVisible: boolean;
  mirrorClipDesk: boolean;
  lidX: number;
  lidY: number;
  lidR: number;
  mirrorTiltDeg: number;
  handleTipX: number;
  handleTipY: number;
  leftPawX: number;
  leftPawY: number;
  leftPawRx: number;
  leftPawRy: number;
  leftPawDeg: number;
  showLeftArm: boolean;
  // 粉扑 + 薄荷绿丝带 + 右爪
  puffMode: PuffMode;
  puffClipDesk: boolean;
  puffX: number;
  puffY: number;
  puffDeg: number;
  puffW: number;
  puffH: number;
  puffSkew: number;
  puffLeftLeg: number;
  puffRightLeg: number;
  cloud: CloudKind;
}

function mixSpec(a: FrameSpec, b: FrameSpec, t: number): FrameSpec {
  const k = clamp(t);
  return {
    torsoOpen: mix(a.torsoOpen, b.torsoOpen, k),
    idleLeftDip: mix(a.idleLeftDip, b.idleLeftDip, k),
    idleRightRest: mix(a.idleRightRest, b.idleRightRest, k),
    hx: mix(a.hx, b.hx, k),
    hy: mix(a.hy, b.hy, k),
    hDeg: mix(a.hDeg, b.hDeg, k),
    hSx: mix(a.hSx, b.hSx, k),
    hSy: mix(a.hSy, b.hSy, k),
    earSpread: mix(a.earSpread, b.earSpread, k),
    faceDx: mix(a.faceDx, b.faceDx, k),
    faceDy: mix(a.faceDy, b.faceDy, k),
    tightMouth: mix(a.tightMouth, b.tightMouth, k),
    eyeMode: k < 0.5 ? a.eyeMode : b.eyeMode,
    mirrorVisible: a.mirrorVisible || b.mirrorVisible,
    mirrorClipDesk: k < 0.5 ? a.mirrorClipDesk : b.mirrorClipDesk,
    lidX: mix(a.lidX, b.lidX, k),
    lidY: mix(a.lidY, b.lidY, k),
    lidR: mix(a.lidR, b.lidR, k),
    mirrorTiltDeg: mix(a.mirrorTiltDeg, b.mirrorTiltDeg, k),
    handleTipX: mix(a.handleTipX, b.handleTipX, k),
    handleTipY: mix(a.handleTipY, b.handleTipY, k),
    leftPawX: mix(a.leftPawX, b.leftPawX, k),
    leftPawY: mix(a.leftPawY, b.leftPawY, k),
    leftPawRx: mix(a.leftPawRx, b.leftPawRx, k),
    leftPawRy: mix(a.leftPawRy, b.leftPawRy, k),
    leftPawDeg: mix(a.leftPawDeg, b.leftPawDeg, k),
    showLeftArm: a.showLeftArm || b.showLeftArm,
    puffMode: k < 0.5 ? a.puffMode : b.puffMode,
    puffClipDesk: k < 0.5 ? a.puffClipDesk : b.puffClipDesk,
    puffX: mix(a.puffX, b.puffX, k),
    puffY: mix(a.puffY, b.puffY, k),
    puffDeg: mix(a.puffDeg, b.puffDeg, k),
    puffW: mix(a.puffW, b.puffW, k),
    puffH: mix(a.puffH, b.puffH, k),
    puffSkew: mix(a.puffSkew, b.puffSkew, k),
    puffLeftLeg: mix(a.puffLeftLeg, b.puffLeftLeg, k),
    puffRightLeg: mix(a.puffRightLeg, b.puffRightLeg, k),
    cloud: k < 0.5 ? a.cloud : b.cloud,
  };
}

// 补妆核心 29 帧（tile 33..61）：蘸粉、举扑半闭眼、左右脸拍打与收手起势。
function coreSpec(tile: number): FrameSpec {
  const baseDab: FrameSpec = {
    torsoOpen: 1,
    idleLeftDip: 1,
    idleRightRest: 0,
    hx: 4.0, hy: 2.0, hDeg: 0.6, hSx: 0.996, hSy: 0.962, earSpread: 1.5,
    faceDx: -9.5, faceDy: 4.5, tightMouth: 1, eyeMode: 'open',
    mirrorVisible: true, mirrorClipDesk: false,
    lidX: 85, lidY: 232, lidR: 42.5, mirrorTiltDeg: 0,
    handleTipX: 196, handleTipY: 294,
    leftPawX: 96, leftPawY: 286, leftPawRx: 25, leftPawRy: 15.5, leftPawDeg: 8,
    showLeftArm: false,
    puffMode: 'flat', puffClipDesk: false,
    puffX: 165, puffY: 271, puffDeg: 14, puffW: 86, puffH: 20, puffSkew: 0,
    puffLeftLeg: 14, puffRightLeg: 12,
    cloud: 'dab1',
  };

  if (tile === 33 || tile === 34 || tile === 38 || tile === 40) return baseDab;
  if (tile === 35) {
    return {
      ...baseDab,
      puffX: 163, puffY: 266, puffDeg: 16, puffW: 86, puffH: 23,
      handleTipX: 196, handleTipY: 292,
      cloud: 'dab2',
    };
  }
  if (tile === 36) {
    return {
      ...baseDab,
      hx: 4.3, hy: 1.5, hDeg: 0.32,
      lidX: 82, lidY: 231, handleTipX: 192, handleTipY: 290,
      puffX: 163, puffY: 259, puffDeg: 20, puffW: 88, puffH: 30,
      cloud: 'dab3',
    };
  }
  if (tile === 37 || tile === 39) {
    return {
      ...baseDab,
      hx: 4.3, hy: 1.5, hDeg: 0.32,
      lidX: 83, lidY: 231, handleTipX: 192, handleTipY: 289,
      puffX: 162, puffY: 253, puffDeg: 22, puffW: 90, puffH: 34,
      cloud: 'dab3',
    };
  }

  // t41：竖起翻转粉扑 + 半闭眼（- w -）
  if (tile === 41) {
    return {
      ...baseDab,
      hx: 12.5, hy: 0.2, hDeg: 1.27, hSx: 0.998, hSy: 0.96, earSpread: 4.5,
      faceDx: -12, faceDy: -5.5, tightMouth: 1, eyeMode: 'blink',
      lidX: 73, lidY: 229, lidR: 42.5,
      handleTipX: 160, handleTipY: 283,
      leftPawX: 90, leftPawY: 286, leftPawRx: 25.5, leftPawRy: 15, leftPawDeg: 4,
      puffMode: 'lift',
      puffX: 178, puffY: 233, puffDeg: 70, puffW: 98, puffH: 27, puffSkew: 0,
      cloud: 'none',
    };
  }

  // 右脸拍打基准（t42..t48）
  const rightBase: FrameSpec = {
    ...baseDab,
    hx: 34.0, hy: -2.0, hDeg: 4.05, hSx: 1.002, hSy: 0.962, earSpread: 5.8,
    faceDx: -22.5, faceDy: -12.5, tightMouth: 1, eyeMode: 'happy',
    lidX: 54, lidY: 231, lidR: 42.5,
    handleTipX: 138, handleTipY: 273,
    leftPawX: 84, leftPawY: 286, leftPawRx: 25.5, leftPawRy: 15, leftPawDeg: 0,
    puffMode: 'pat',
    puffX: 258, puffY: 239, puffDeg: -6, puffW: 128, puffH: 83, puffSkew: 4,
    puffLeftLeg: 18, puffRightLeg: 14,
    cloud: 'none',
  };

  if (tile === 42) {
    return {
      ...rightBase,
      hx: 23.5, hy: -1.8, hDeg: 2.48, earSpread: 4.8,
      faceDx: -18, faceDy: -9.5,
      lidX: 64, lidY: 231, handleTipX: 142, handleTipY: 275,
      leftPawX: 88, leftPawY: 286,
      puffX: 251, puffY: 258, puffDeg: -10, puffW: 118, puffH: 81, puffSkew: 2,
      puffLeftLeg: 16, puffRightLeg: 13,
      cloud: 'none',
    };
  }
  if (tile === 43 || tile === 46) {
    return {
      ...rightBase,
      hx: 34.6, hy: -1.6, hDeg: 3.98, earSpread: 5.5,
      faceDx: -23, faceDy: -13.0,
      puffX: 277, puffY: 274, puffDeg: 10, puffW: 128, puffH: 63, puffSkew: 7,
      puffLeftLeg: 14, puffRightLeg: 11,
      cloud: tile === 46 ? 'rightDrift2' : 'none',
    };
  }
  if (tile === 44 || tile === 47) {
    return {
      ...rightBase,
      hx: 33.9, hy: -2.4, hDeg: 4.09, hSy: 0.968, earSpread: 6.2,
      faceDx: -22.5, faceDy: -13.5,
      puffX: 258, puffY: 239, puffDeg: -6, puffW: 128, puffH: 83, puffSkew: 4,
      puffLeftLeg: 18, puffRightLeg: 14,
      cloud: tile === 44 ? 'rightHit1' : 'rightHit2',
    };
  }
  if (tile === 45) {
    return {
      ...rightBase,
      hx: 33.6, hy: -1.8, hDeg: 4.05, earSpread: 6.2,
      faceDx: -22.5, faceDy: -12.5,
      puffX: 269, puffY: 256, puffDeg: 4, puffW: 126, puffH: 76, puffSkew: 5,
      puffLeftLeg: 16, puffRightLeg: 13,
      cloud: 'rightDrift1',
    };
  }
  if (tile === 48) {
    return {
      ...rightBase,
      hx: 25.5, hy: -3.5, hDeg: 1.23, hSx: 0.99, earSpread: 4.0,
      faceDx: -7.5, faceDy: -11.5,
      lidX: 59, lidY: 232, handleTipX: 141, handleTipY: 274,
      leftPawX: 86, leftPawY: 287,
      puffX: 245, puffY: 256, puffDeg: -20, puffW: 122, puffH: 79, puffSkew: -2,
      puffLeftLeg: 16, puffRightLeg: 13,
      cloud: 'rightDrift3',
    };
  }

  // 左脸拍打基准（t49..t56）：头微左倾，五官右转露左颊
  const leftBase: FrameSpec = {
    ...baseDab,
    hx: 17.5, hy: -4.2, hDeg: -1.9, hSx: 0.978, hSy: 0.965, earSpread: 0.6,
    faceDx: 24, faceDy: -9.5, tightMouth: 1, eyeMode: 'happy',
    lidX: 59, lidY: 233, lidR: 42.5,
    handleTipX: 141, handleTipY: 274,
    leftPawX: 87, leftPawY: 287, leftPawRx: 25.5, leftPawRy: 15, leftPawDeg: 0,
    puffMode: 'pat',
    puffX: 181, puffY: 239, puffDeg: -40, puffW: 118, puffH: 82, puffSkew: -2,
    puffLeftLeg: 18, puffRightLeg: 14,
    cloud: 'none',
  };

  if (tile === 49) {
    return {
      ...leftBase,
      hx: 17.5, hy: -4.2, hDeg: -2.1,
      puffX: 215, puffY: 264, puffDeg: -24, puffW: 118, puffH: 66, puffSkew: -4,
      puffLeftLeg: 14, puffRightLeg: 12,
      cloud: 'rightFade',
    };
  }
  if (tile === 50 || tile === 53 || tile === 56) {
    return {
      ...leftBase,
      hx: 17.5, hy: -4.8, hDeg: -1.85, hSy: 0.97, earSpread: 1.0,
      puffX: 181, puffY: 239, puffDeg: -40, puffW: 118, puffH: 82, puffSkew: -2,
      puffLeftLeg: 18, puffRightLeg: 14,
      cloud: tile === 50 ? 'leftHit1' : tile === 53 ? 'leftHit2' : 'leftHit3',
    };
  }
  if (tile === 51 || tile === 54) {
    return {
      ...leftBase,
      hx: 17.2, hy: -3.8, hDeg: -1.65, earSpread: 0.8,
      puffX: 193, puffY: 255, puffDeg: -34, puffW: 118, puffH: 76, puffSkew: -2,
      puffLeftLeg: 16, puffRightLeg: 14,
      cloud: tile === 51 ? 'leftDrift1' : 'leftDrift2',
    };
  }
  if (tile === 52 || tile === 55) {
    return {
      ...leftBase,
      hx: 17.5, hy: -4.2, hDeg: -2.1,
      puffX: 203, puffY: 269, puffDeg: -27, puffW: 116, puffH: 68, puffSkew: -3,
      puffLeftLeg: 14, puffRightLeg: 12,
      cloud: 'none',
    };
  }

  // t57：收尾半闭眼（- w -）
  if (tile === 57) {
    return {
      ...leftBase,
      hx: 15.0, hy: -3.2, hDeg: -2.1, hSx: 0.985, hSy: 0.965, earSpread: 3.0,
      faceDx: 14, faceDy: -6.5, eyeMode: 'blink',
      lidX: 64, lidY: 232, handleTipX: 140, handleTipY: 276,
      leftPawX: 88, leftPawY: 287,
      puffX: 184, puffY: 244, puffDeg: -37, puffW: 110, puffH: 72, puffSkew: -2,
      puffLeftLeg: 16, puffRightLeg: 13,
      cloud: 'leftDrift3',
    };
  }

  // t58：睁回圆眼，粉扑折叠收回过渡
  if (tile === 58) {
    return {
      ...baseDab,
      hx: 11.5, hy: -1.5, hDeg: -1.4, hSx: 0.99, hSy: 0.965, earSpread: 3.2,
      faceDx: 5.0, faceDy: -2.5, eyeMode: 'open',
      lidX: 70, lidY: 231, handleTipX: 152, handleTipY: 282,
      leftPawX: 90, leftPawY: 286,
      puffMode: 'pat',
      puffX: 168, puffY: 247, puffDeg: -50, puffW: 92, puffH: 58, puffSkew: -2,
      puffLeftLeg: 10, puffRightLeg: 7,
      cloud: 'none',
    };
  }

  // t59 / t60：回正至与原图对齐的待收姿态
  if (tile === 59 || tile === 60) {
    return {
      ...baseDab,
      faceDx: -4.0, faceDy: 3.5,
      cloud: 'none',
    };
  }

  // t61：与原图对齐的收手起势（t62 起顺滑放回）
  return {
    ...baseDab,
    faceDx: -4.0, faceDy: 3.5,
    lidY: 233, handleTipY: 295, leftPawY: 287,
    puffX: 166, puffY: 272, puffDeg: 14.5,
    cloud: 'none',
  };
}

// 自然进场（tile 0..32）：低头探手收起双休眠爪，再分拍弧线托起粉红圆镜与粉扑。
function enterSpec(progress: number): FrameSpec {
  const p = clamp(progress);
  const ready = coreSpec(34);

  const idleLeftDip = easeInOutCubic(p / 0.28);
  const idleRightRest = 1 - easeInOutCubic(p / 0.30);
  const torsoOpen = easeInOutCubic((p - 0.14) / 0.42);

  const reachNod = bell(p, 0.02, 0.24, 0.62);
  const headEase = smoothStep((p - 0.24) / 0.72);
  const gazeEase = smoothStep((p - 0.56) / 0.44);

  const mirrorLift = easeOutCubic((p - 0.18) / 0.74);
  const puffLift = easeOutCubic((p - 0.24) / 0.72);

  const mirrorArcOut = Math.sin(Math.PI * mirrorLift) * -10;
  const mirrorDropY = (1 - mirrorLift) * 116;
  const lidX = ready.lidX + mirrorArcOut;
  const lidY = ready.lidY + mirrorDropY;
  const mirrorTiltDeg = (1 - mirrorLift) * -20;

  const leftPawX = ready.leftPawX + mirrorArcOut * 0.85;
  const leftPawY = ready.leftPawY + mirrorDropY;

  const puffArcX = Math.sin(Math.PI * puffLift) * 16;
  const puffArcY = -Math.sin(Math.PI * puffLift) * 10;
  const puffX = mix(274, ready.puffX, puffLift) + puffArcX;
  const puffY = mix(356, ready.puffY, puffLift) + puffArcY;
  const puffDeg = mix(32, ready.puffDeg, puffLift);

  return {
    torsoOpen,
    idleLeftDip,
    idleRightRest,
    hx: ready.hx * headEase - 2.0 * reachNod,
    hy: ready.hy * headEase + 1.4 * reachNod,
    hDeg: ready.hDeg * headEase - 1.0 * reachNod,
    hSx: mix(1, ready.hSx, headEase),
    hSy: mix(1, ready.hSy, smoothStep((p - 0.55) / 0.45)),
    earSpread: ready.earSpread * headEase,
    faceDx: ready.faceDx * gazeEase - 1.5 * reachNod,
    faceDy: ready.faceDy * gazeEase + 4.5 * reachNod,
    tightMouth: gazeEase,
    eyeMode: 'open',
    mirrorVisible: mirrorLift > 0.02,
    mirrorClipDesk: mirrorLift < 0.98,
    lidX,
    lidY,
    lidR: ready.lidR,
    mirrorTiltDeg,
    handleTipX: lidX + (ready.handleTipX - ready.lidX),
    handleTipY: lidY + (ready.handleTipY - ready.lidY),
    leftPawX,
    leftPawY,
    leftPawRx: ready.leftPawRx,
    leftPawRy: ready.leftPawRy,
    leftPawDeg: ready.leftPawDeg + mirrorTiltDeg * 0.5,
    showLeftArm: mirrorLift > 0.02,
    puffMode: puffLift > 0.02 ? 'flat' : 'none',
    puffClipDesk: puffLift < 0.98,
    puffX,
    puffY,
    puffDeg,
    puffW: ready.puffW,
    puffH: ready.puffH,
    puffSkew: 0,
    puffLeftLeg: 14,
    puffRightLeg: 12,
    cloud: 'none',
  };
}

// 退场放回缓动：起手平滑接续，中段顺滑下落，落入键盘后轻柔减速。
function softDrop(t: number): number {
  const u = clamp(t);
  return 0.32 * (1 - (1 - u) * (1 - u)) + 0.68 * smoothStep(u);
}

// 顺滑退场（tile 62..96）：右手先收粉扑、左手紧随收镜入键盘后，双休眠爪回位至待机态。
function returnSpec(progress: number): FrameSpec {
  const r = clamp(progress);
  const ready = coreSpec(61);

  const puffDrop = softDrop(r / 0.90);
  const puffLift = 1 - puffDrop;
  const mirrorDrop = softDrop((r - 0.03) / 0.92);
  const mirrorLift = 1 - mirrorDrop;

  const torsoOpen = 1 - smoothStep((r - 0.32) / 0.56);
  const idleRightRest = smoothStep((r - 0.66) / 0.34);
  const idleLeftDip = 1 - smoothStep((r - 0.70) / 0.30);

  const headEase = 1 - smoothStep(r / 0.94);
  const gazeEase = 1 - smoothStep(r / 0.62);
  const reachNod = bell(r, 0.22, 0.64, 0.98);

  const mirrorArcOut = Math.sin(Math.PI * mirrorLift) * -10;
  const mirrorDropY = mirrorDrop * 116;
  const lidX = ready.lidX + mirrorArcOut;
  const lidY = ready.lidY + mirrorDropY;
  const mirrorTiltDeg = mirrorDrop * -20;

  const leftPawX = ready.leftPawX + mirrorArcOut * 0.85;
  const leftPawY = ready.leftPawY + mirrorDropY;

  const puffArcX = Math.sin(Math.PI * puffLift) * 14;
  const puffArcY = Math.sin(Math.PI * puffLift) * 2;
  const puffX = mix(ready.puffX, 272, puffDrop) + puffArcX;
  const puffY = mix(ready.puffY, 342, puffDrop) + puffArcY;
  const puffDeg = mix(ready.puffDeg, 32, puffDrop);

  return {
    torsoOpen,
    idleLeftDip,
    idleRightRest,
    hx: ready.hx * headEase - 1.6 * reachNod,
    hy: ready.hy * headEase + 1.1 * reachNod,
    hDeg: ready.hDeg * headEase - 0.8 * reachNod,
    hSx: mix(1, ready.hSx, headEase),
    hSy: mix(1, ready.hSy, 1 - smoothStep(r / 0.72)),
    earSpread: ready.earSpread * headEase,
    faceDx: ready.faceDx * gazeEase - 1.2 * reachNod,
    faceDy: ready.faceDy * gazeEase + 3.6 * reachNod,
    tightMouth: gazeEase,
    eyeMode: 'open',
    mirrorVisible: mirrorLift > 0.02,
    mirrorClipDesk: mirrorLift < 0.98,
    lidX,
    lidY,
    lidR: ready.lidR,
    mirrorTiltDeg,
    handleTipX: lidX + (ready.handleTipX - ready.lidX),
    handleTipY: lidY + (ready.handleTipY - ready.lidY),
    leftPawX,
    leftPawY,
    leftPawRx: ready.leftPawRx,
    leftPawRy: ready.leftPawRy,
    leftPawDeg: ready.leftPawDeg + mirrorTiltDeg * 0.5,
    showLeftArm: mirrorLift > 0.02,
    puffMode: puffLift > 0.02 ? 'flat' : 'none',
    puffClipDesk: puffLift < 0.98,
    puffX,
    puffY,
    puffDeg,
    puffW: ready.puffW,
    puffH: ready.puffH,
    puffSkew: 0,
    puffLeftLeg: 14,
    puffRightLeg: 12,
    cloud: 'none',
  };
}

function specForTile(tile: number): FrameSpec {
  if (tile <= 0) return enterSpec(0);
  if (tile < 33) return enterSpec(tile / 33);
  if (tile <= 61) return coreSpec(tile);
  if (tile >= 96) return returnSpec(1);
  return returnSpec((tile - 61) / 35);
}

function applyHeadTransform(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  ctx.translate(184 + spec.hx, 38.4 + spec.hy);
  ctx.rotate((spec.hDeg * Math.PI) / 180);
  ctx.scale(spec.hSx, spec.hSy);
  ctx.translate(-184, -38.4);
  ctx.transform(bearToTile.a, bearToTile.b, bearToTile.c, bearToTile.d, bearToTile.e, bearToTile.f);
}

// 连续参数化躯干 + 严密贴合下巴并裁在躯干内的领结：
// 1. 左侧身轮廓始终从颈下连续画到底部，避免待机左爪下探时左侧躯干缺一块；
// 2. 右侧身全程采用统一 3 段三次贝塞尔连续插值（无 if 分支切换），彻底消除起手闪烁；
// 3. 领结采用与头部一致的 applyHeadTransform 并裁切在躯干剪影内（零白缝 + 零悬空黑带）。
function drawTorsoAndCollar(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  const rest = clamp(spec.idleRightRest);
  const open = clamp(spec.torsoOpen);
  const shiftBearX = (spec.hx * 0.14) / 2;

  // 左侧身：t00 待机左爪在前方，但躯干左侧轮廓本身始终从肩颈 (85, 143) 连续延伸到底部 (80, 201)
  const lTopX = mix(85, 85.5 + shiftBearX, open);
  const lTopY = 143;
  const lBotX = mix(80, 78.5 + shiftBearX, open);
  const lBotY = mix(201, 197, open);
  const rBotX = mix(148, 183 + shiftBearX, open);

  // 目标平滑展开右侧身（3 等分三次贝塞尔，与 bearScene 3 段待机右爪逐控制点线性融合，零拓扑跳变）
  const rShX = mix(157, 168.5 + shiftBearX, open);
  const rShY = mix(145, 142, open);
  const s1x = mix(153, 181.5 + shiftBearX, open);
  const s1y = mix(184, 179, open);
  const s2x = mix(158, 176.5 + shiftBearX, open);
  const s2y = mix(164, 160, open);

  // 待机蜷起右爪（rest=1 时精确等于 bearScene.ts 原始 3 段曲线）
  const edgeBear = new Path2D();
  edgeBear.moveTo(lTopX, lTopY);
  edgeBear.bezierCurveTo(
    mix(84, 82.5 + shiftBearX, open), mix(160, 158, open),
    mix(77, 80 + shiftBearX, open), mix(184, 177, open),
    lBotX, lBotY,
  );
  edgeBear.lineTo(rBotX, lBotY);
  edgeBear.bezierCurveTo(
    mix(s1x + 1, 155, rest), mix(lBotY - 6, 191, rest),
    mix(s1x + 1, 150, rest), mix(s1y + 6, 186, rest),
    mix(s1x, 147, rest), mix(s1y, 180, rest),
  );
  edgeBear.bezierCurveTo(
    mix(s1x + 1, 152, rest), mix(s1y - 6, 187, rest),
    mix(s2x + 1, 171, rest), mix(s2y + 6, 187, rest),
    mix(s2x, 171, rest), mix(s2y, 177, rest),
  );
  edgeBear.bezierCurveTo(
    mix(s2x - 1, 172, rest), mix(s2y - 6, 165, rest),
    mix(rShX + 3, 167, rest), mix(rShY + 6, 150, rest),
    rShX, rShY,
  );

  const fillBear = new Path2D(edgeBear);
  fillBear.bezierCurveTo(148 + shiftBearX, 130, 100 + shiftBearX, 130, lTopX - 2, 136);
  fillBear.lineTo(lTopX, lTopY);
  fillBear.closePath();

  const showIdleLeftPaw = spec.idleLeftDip < 0.99;
  const idleLeftPaw = showIdleLeftPaw ? buildIdleLeftPawPath(spec.idleLeftDip) : null;

  ctx.save();
  ctx.transform(bearToTile.a, bearToTile.b, bearToTile.c, bearToTile.d, bearToTile.e, bearToTile.f);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = colors.一二.fur;
  ctx.strokeStyle = ink;
  ctx.lineWidth = mix(outlineWidth, strokeW / 2, open);

  // 1. 先绘制连续躯干与待机左爪（与 bearScene.ts 保持一致：左爪在领结之下，避免回收左爪时切掉领结左翼）
  ctx.fill(fillBear);
  ctx.stroke(edgeBear);

  if (idleLeftPaw) {
    ctx.fill(idleLeftPaw.fill);
    ctx.stroke(idleLeftPaw.edge);
  }

  // 2. 领结严格裁切在躯干（含待机左爪）剪影内，且随头部下巴同步变换（零白缝 + 零悬空黑带 + 零被左爪截断）
  ctx.save();
  const collarClip = new Path2D();
  collarClip.addPath(fillBear);
  if (idleLeftPaw) collarClip.addPath(idleLeftPaw.fill);
  ctx.clip(collarClip);

  ctx.transform(tileToBear.a, tileToBear.b, tileToBear.c, tileToBear.d, tileToBear.e, tileToBear.f);
  applyHeadTransform(ctx, spec);
  ctx.translate(0, -0.5 * open);
  ctx.fillStyle = ink;
  ctx.fill(collar);
  ctx.restore();

  ctx.restore();
}

function drawChevronEye(ctx: CanvasRenderingContext2D, x: number, y: number, pointRight: boolean): void {
  const dir = pointRight ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(x - dir * 4.5, y - 3.9);
  ctx.lineTo(x + dir * 4.4, y);
  ctx.lineTo(x - dir * 4.5, y + 3.9);
  ctx.stroke();
}

function drawHead(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  ctx.save();
  applyHeadTransform(ctx, spec);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const spreadBear = spec.earSpread / 2;

  ctx.fillStyle = ink;
  oval(ctx, 67 - spreadBear, 41, 15.2, 15.8, -0.32);

  ctx.fillStyle = colors.一二.fur;
  ctx.fill(sideHead.outline);

  const fdx = spec.faceDx / 2;
  const fdy = spec.faceDy / 2;
  ctx.save();
  ctx.clip(sideHead.outline);
  ctx.fillStyle = colors.一二.blush;
  oval(ctx, 56.5 + fdx * 0.68, 128 + fdy * 0.52, 14.2, 14.8, -0.19);
  oval(ctx, 155.5 + fdx * 0.68, 130.5 + fdy * 0.52, 14.7, 14.6);
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = mix(outlineWidth, 3.25, spec.torsoOpen);
  ctx.stroke(sideHead.outline);

  ctx.fillStyle = ink;
  oval(ctx, 173 + spreadBear, 40, 16.6, 16.1, 0.35);

  ctx.save();
  ctx.translate(fdx, fdy);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;

  if (spec.eyeMode === 'open') {
    oval(ctx, 84.5, 108.5, 6.8, 7.1);
    oval(ctx, 137.5, 109.5, 7.0, 7.1);
  } else if (spec.eyeMode === 'blink') {
    oval(ctx, 84.5, 107.5, 6.9, 4.1);
    oval(ctx, 137.5, 108.5, 7.0, 4.1);
  } else {
    ctx.lineWidth = 3.35;
    drawChevronEye(ctx, 85, 107, true);
    drawChevronEye(ctx, 138, 108, false);
  }

  ctx.save();
  const mouthScaleX = mix(1, 0.84, spec.tightMouth);
  const mouthLiftY = -2.2 * spec.tightMouth;
  ctx.translate(111, 114 + mouthLiftY);
  ctx.scale(mouthScaleX, 1);
  ctx.translate(-111, -114);
  ctx.lineWidth = 2.9;
  ctx.stroke(smile);
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

// 复用 idleActions 风格胖熊弧形小臂，全不透明从键盘后方自然托起道具（无空中半透明淡出）。
function drawChubbyArm(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  palmX: number,
  palmY: number,
  radius: number,
  bowX: number,
  bowY: number,
): void {
  const dx = palmX - shX;
  const dy = palmY - shY;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const nx = -dy / len;
  const ny = dx / len;
  const rootR = radius + 2.4;

  const s1x = shX + nx * rootR;
  const s1y = shY + ny * rootR;
  const s2x = shX - nx * rootR;
  const s2y = shY - ny * rootR;
  const p1x = palmX + nx * radius;
  const p1y = palmY + ny * radius;
  const p2x = palmX - nx * radius;
  const p2y = palmY - ny * radius;

  const midX = (shX + palmX) * 0.5 + bowX;
  const midY = (shY + palmY) * 0.5 + bowY;
  const c1x = midX + nx * (radius + 1);
  const c1y = midY + ny * (radius + 1);
  const c2x = midX - nx * (radius + 1);
  const c2y = midY - ny * (radius + 1);

  ctx.save();
  ctx.fillStyle = colors.一二.fur;
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(s1x, s1y);
  ctx.quadraticCurveTo(c1x, c1y, p1x, p1y);
  ctx.lineTo(p2x, p2y);
  ctx.quadraticCurveTo(c2x, c2y, s2x, s2y);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(s1x, s1y);
  ctx.quadraticCurveTo(c1x, c1y, p1x, p1y);
  ctx.moveTo(p2x, p2y);
  ctx.quadraticCurveTo(c2x, c2y, s2x, s2y);
  ctx.stroke();
  ctx.restore();
}

// 粉饼盒底座（位于粉扑下方，完整承托平放粉扑）
function drawCompactTray(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  if (!spec.mirrorVisible) return;
  ctx.save();
  if (spec.mirrorClipDesk) clipAboveDeskInTile(ctx);

  ctx.translate(spec.leftPawX, spec.leftPawY);
  ctx.rotate((spec.mirrorTiltDeg * Math.PI) / 180);
  ctx.translate(-spec.leftPawX, -spec.leftPawY);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;

  const sx = spec.lidX + 18;
  const sy = spec.lidY + spec.lidR * 0.88;
  const ex = spec.handleTipX;
  const ey = spec.handleTipY;
  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.max(10, Math.hypot(dx, dy));
  const ang = Math.atan2(dy, dx);
  const hHalf = 8.2;

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.roundRect(-6, -hHalf, len + 6, hHalf * 2, hHalf);
  ctx.fillStyle = compactPink;
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// 粉红圆镜盖 + 握持白左爪（位于粉扑前方，避免粉扑盖住圆镜边缘）
function drawMirrorLidAndLeftPaw(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  if (!spec.mirrorVisible) return;
  ctx.save();
  if (spec.mirrorClipDesk) clipAboveDeskInTile(ctx);

  // 进退场举镜阶段：胖熊左小臂自左身侧键盘后自然弧线连到握镜左爪
  if (spec.showLeftArm) {
    drawChubbyArm(ctx, 114, 336, spec.leftPawX + 4, spec.leftPawY + 3, 15.5, -6, 6);
  }

  ctx.save();
  ctx.translate(spec.leftPawX, spec.leftPawY);
  ctx.rotate((spec.mirrorTiltDeg * Math.PI) / 180);
  ctx.translate(-spec.leftPawX, -spec.leftPawY);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;

  // 1. 粉红圆镜面
  ctx.beginPath();
  ctx.ellipse(spec.lidX, spec.lidY, spec.lidR, spec.lidR * 1.02, -0.08, 0, Math.PI * 2);
  ctx.fillStyle = compactPink;
  ctx.fill();
  ctx.stroke();

  // 2. 握住镜盒的圆润白左爪
  ctx.save();
  ctx.translate(spec.leftPawX, spec.leftPawY);
  ctx.rotate((spec.leftPawDeg * Math.PI) / 180);
  ctx.beginPath();
  ctx.ellipse(0, 0, spec.leftPawRx, spec.leftPawRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = colors.一二.fur;
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

function drawFlatPuff(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  ctx.save();
  if (spec.puffClipDesk) clipAboveDeskInTile(ctx);

  // 将手腕延伸限在右侧躯干外轮廓以内，避免向右外探出身体背景
  const bodyRightLimitX = 286 + spec.hx * 0.14;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, bodyRightLimitX, 366);
  ctx.clip();

  const rad = (spec.puffDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const toTile = (lx: number, ly: number): [number, number] => [
    spec.puffX + lx * cos - ly * sin,
    spec.puffY + lx * sin + ly * cos,
  ];

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;

  const hw = spec.puffW / 2;
  const hh = spec.puffH / 2;
  const puffBulge = Math.max(0, (spec.puffH - 20) * 0.42);
  // 蘸粉抬起形变（t35..t39）时手背贴在鼓起粉扑后上缘，平放时保持饱满白色手背
  const archBaseY = -hh * 0.78 - 3;

  // 在 tile 坐标系下由手背高度 pArchEndY 直接决定肩线高度与曲率：
  // 上升（#14..#32）与下降（#62..#85）在任意高度上肩线形态完全一致，绝不上弯起拱，且永不超过头下缘
  const [pStartX, pStartY] = toTile(-26, archBaseY + 4);
  const [c1X, c1Y] = toTile(-24, archBaseY - 24);
  const [c2X, c2Y] = toTile(6, archBaseY - 24);
  const [pArchEndX, pArchEndY] = toTile(17, archBaseY - 14);
  const tRise = clamp((278 - pArchEndY) / 28);
  const shX = Math.max(pArchEndX + 24, 276 + spec.hx * 0.14);
  const lowShY = clamp(pArchEndY + 12, 260, 292);
  const highShY = 254.0 + spec.hy * 0.5;
  const shY = Math.max(highShY, mix(lowShY, highShY, tRise));
  const cp1X = mix(pArchEndX + 10, Math.max(pArchEndX + 12, 202), tRise);
  const cp1Y = mix(pArchEndY + 7, 260.0 + spec.hy * 0.4, tRise);
  const cp2X = mix(cp1X, shX, 0.52);
  const cp2Y = mix(shY - 1, 259.5 + spec.hy * 0.5, tRise);
  const [pBotLeftX, pBotLeftY] = toTile(-26, hh + 3);
  const [pBotRightX, pBotRightY] = toTile(hw - 8, hh + 6);

  // 1. 背面圆润小爪拱形：右侧不再向下封死在粉扑上，而是随手推进抬升并汇入右肩/下巴线
  ctx.beginPath();
  ctx.moveTo(pStartX, pStartY);
  ctx.bezierCurveTo(c1X, c1Y, c2X, c2Y, pArchEndX, pArchEndY);
  ctx.bezierCurveTo(cp1X, cp1Y, cp2X, cp2Y, shX, shY);
  ctx.lineTo(shX + 10, Math.max(shY + 36, pBotRightY + 12));
  ctx.lineTo(pBotRightX, pBotRightY);
  ctx.lineTo(pBotLeftX, pBotLeftY);
  ctx.closePath();
  ctx.fillStyle = colors.一二.fur;
  ctx.fill();

  // 仅描手背左缘 -> 圆拱 -> 抬升找向肩线的开放上缘（不闭合回粉扑）
  ctx.beginPath();
  ctx.moveTo(pStartX, pStartY);
  ctx.bezierCurveTo(c1X, c1Y, c2X, c2Y, pArchEndX, pArchEndY);
  ctx.bezierCurveTo(cp1X, cp1Y, cp2X, cp2Y, shX, shY);
  ctx.stroke();

  // 平行条状薄荷绿绑手带 + 前方完整扁粉扑垫
  ctx.save();
  ctx.translate(spec.puffX, spec.puffY);
  ctx.rotate(rad);

  ctx.beginPath();
  ctx.moveTo(-5.5, archBaseY + 4);
  ctx.quadraticCurveTo(-6.5, archBaseY - 6, -4.8, archBaseY - 18.5);
  ctx.quadraticCurveTo(0, archBaseY - 20, 4.8, archBaseY - 18.5);
  ctx.quadraticCurveTo(6.5, archBaseY - 6, 5.5, archBaseY + 4);
  ctx.closePath();
  ctx.fillStyle = mintRibbon;
  ctx.fill();
  ctx.stroke();

  // 2. 前方轻薄圆角扁粉扑垫（与原图等厚，完整外圈无缺失）
  ctx.beginPath();
  ctx.moveTo(-hw + 11, -hh);
  ctx.bezierCurveTo(-hw * 0.4, -hh - puffBulge - 1.5, hw * 0.4, -hh - puffBulge - 1.5, hw - 11, -hh);
  ctx.bezierCurveTo(hw + 3, -hh + 1, hw + 3, hh - 1, hw - 11, hh);
  ctx.bezierCurveTo(hw * 0.4, hh + 1.5, -hw * 0.4, hh + 1.5, -hw + 11, hh);
  ctx.bezierCurveTo(-hw - 3, hh - 1, -hw - 3, -hh + 1, -hw + 11, -hh);
  ctx.closePath();
  ctx.fillStyle = puffFill;
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

function drawLiftPuff(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  ctx.save();
  const bodyRightLimitX = 286 + spec.hx * 0.14;
  ctx.beginPath();
  ctx.rect(0, 0, bodyRightLimitX, 336);
  ctx.clip();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;

  // 1. 连续的右手背与右肩连线（顶部白色手背饱满圆润，下侧汇入头下缘下方）
  const shX = 276 + spec.hx * 0.14;
  const shY = 252 + spec.hy * 0.5;
  ctx.beginPath();
  ctx.moveTo(188, 222);
  ctx.bezierCurveTo(211, 214, 227, 220, 232, 236);
  ctx.bezierCurveTo(234, 247, 239, 255, 255, 255);
  ctx.quadraticCurveTo(266, 255, shX, shY);
  ctx.lineTo(shX + 10, 315);
  ctx.lineTo(184, 315);
  ctx.closePath();
  ctx.fillStyle = colors.一二.fur;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(188, 222);
  ctx.bezierCurveTo(211, 214, 227, 220, 232, 236);
  ctx.bezierCurveTo(234, 247, 239, 255, 255, 255);
  ctx.quadraticCurveTo(266, 255, shX, shY);
  ctx.stroke();

  // 2. 斜套在手背下侧的平行薄荷绿绑手带（留出上方饱满白色手背）
  ctx.beginPath();
  ctx.moveTo(196, 247);
  ctx.quadraticCurveTo(215, 245, 232, 239);
  ctx.lineTo(234, 249);
  ctx.quadraticCurveTo(216, 256, 198, 258);
  ctx.closePath();
  ctx.fillStyle = mintRibbon;
  ctx.fill();
  ctx.stroke();

  // 3. 前方竖起翻转的饱满粉扑
  ctx.save();
  ctx.translate(spec.puffX, spec.puffY);
  ctx.rotate((spec.puffDeg * Math.PI) / 180);
  const hw = spec.puffW / 2;
  const hh = spec.puffH / 2;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, spec.puffW, spec.puffH, hh);
  ctx.fillStyle = puffFill;
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawPatPuff(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  ctx.save();
  // 将顺延到键盘后方的白色手腕裁在角色底沿以内，避免在无键盘预览中探出躯干底部
  ctx.beginPath();
  ctx.rect(0, 0, 390, 336);
  ctx.clip();

  const hw = spec.puffW / 2;
  const domeH = spec.puffH;
  const skew = spec.puffSkew;
  const leftLeg = spec.puffLeftLeg;
  const rightLeg = spec.puffRightLeg;
  // 按粉扑宽度自适应手爪宽度，并在绑手带上方留出与 OLD 一致的饱满白色爪顶
  const pawHalf = clamp(hw * 0.39, 17, 25);
  const pawDomeCtrlY = -Math.min(39, domeH * 0.49);

  const rad = (spec.puffDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const toTile = (lx: number, ly: number): [number, number] => [
    spec.puffX + lx * cos - ly * sin,
    spec.puffY + lx * sin + ly * cos,
  ];
  const leftWristLen = domeH < 60 ? 14 : Math.min(54, domeH * 0.65);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;

  const fillPatForearm = () => {
    ctx.beginPath();
    ctx.moveTo(-pawHalf - 3, 118);
    ctx.quadraticCurveTo(-pawHalf - 2, 46, -pawHalf, 8);
    ctx.bezierCurveTo(-pawHalf, pawDomeCtrlY, pawHalf, pawDomeCtrlY, pawHalf, 8);
    ctx.quadraticCurveTo(pawHalf + 3, 46, pawHalf + 6, 118);
    ctx.closePath();
    ctx.fillStyle = colors.一二.fur;
    ctx.fill();
  };

  // 1. 先绘制全部白色底色再统一描边：手腕靠近/高于头下缘时将手上边线平滑汇入固定最高肩线，
  //    手部下移至下巴下方时肩线维持在头下缘最高处不动。
  const shY = 245.5 + spec.hy * 0.5;
  const [exitX, exitY] = toTile(pawHalf, 8);
  const connectUpperShoulder = spec.puffDeg < -22 && exitY <= shY + 2;

  if (connectUpperShoulder) {
    const bodyRightLimitX = 285 + spec.hx * 0.14;
    const [inX, inY] = toTile(-pawHalf, 30);
    const shX = Math.max(exitX + 24, 282 + spec.hx * 0.14);
    const cp1X = exitX + 12;
    const cp1Y = shY + 0.5;
    const cp2X = mix(cp1X, shX, 0.45);
    const cp2Y = shY + 1.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, bodyRightLimitX, 336);
    ctx.clip();

    ctx.beginPath();
    ctx.moveTo(exitX, exitY);
    ctx.bezierCurveTo(cp1X, cp1Y, cp2X, cp2Y, shX, shY);
    ctx.lineTo(shX, 336);
    ctx.lineTo(inX, 336);
    ctx.lineTo(inX, inY);
    ctx.closePath();
    ctx.fillStyle = colors.一二.fur;
    ctx.fill();

    ctx.save();
    ctx.translate(spec.puffX, spec.puffY);
    ctx.rotate(rad);
    fillPatForearm();
    ctx.restore();

    const [wStartX, wStartY] = toTile(-pawHalf - 2, leftWristLen);
    const [wMidX, wMidY] = toTile(-pawHalf - 1, Math.min(28, leftWristLen * 0.6));
    const [pLeftX, pLeftY] = toTile(-pawHalf, 8);
    const [d1X, d1Y] = toTile(-pawHalf, pawDomeCtrlY);
    const [d2X, d2Y] = toTile(pawHalf, pawDomeCtrlY);
    ctx.beginPath();
    ctx.moveTo(wStartX, wStartY);
    ctx.quadraticCurveTo(wMidX, wMidY, pLeftX, pLeftY);
    ctx.bezierCurveTo(d1X, d1Y, d2X, d2Y, exitX, exitY);
    ctx.bezierCurveTo(cp1X, cp1Y, cp2X, cp2Y, shX, shY);
    ctx.stroke();
    ctx.restore();
  }

  ctx.translate(spec.puffX, spec.puffY);
  ctx.rotate(rad);

  if (!connectUpperShoulder) {
    fillPatForearm();

    ctx.beginPath();
    ctx.moveTo(-pawHalf - 2, leftWristLen);
    ctx.quadraticCurveTo(-pawHalf - 1, 28, -pawHalf, 8);
    ctx.bezierCurveTo(-pawHalf, pawDomeCtrlY, pawHalf, pawDomeCtrlY, pawHalf, 8);
    ctx.lineTo(pawHalf + 1, spec.puffDeg < -22 ? 12 : Math.min(22, domeH * 0.32));
    ctx.stroke();
  }

  // 2. 横箍在小爪正面的弧形薄荷绿丝带（上方留出饱满白色爪顶，与原图比例一致）
  ctx.beginPath();
  ctx.moveTo(-pawHalf - 1, -1);
  ctx.quadraticCurveTo(0, 7, pawHalf + 1, -1);
  ctx.lineTo(pawHalf + 1, 9);
  ctx.quadraticCurveTo(0, 17, -pawHalf - 1, 9);
  ctx.closePath();
  ctx.fillStyle = mintRibbon;
  ctx.fill();
  ctx.stroke();

  // 3. 蓬松 C 形大粉扑本体（内拱与饱满爪顶完全贴合，不压扁绑带上方的白色手背）
  ctx.beginPath();
  ctx.moveTo(-pawHalf - 1, leftLeg);
  ctx.bezierCurveTo(-pawHalf - 13, leftLeg + 5, -hw + 2, leftLeg - 2, -hw, -18);
  ctx.bezierCurveTo(-hw - 2, -domeH * 0.80, -hw * 0.54 + skew, -domeH, skew, -domeH);
  ctx.bezierCurveTo(hw * 0.54 + skew, -domeH, hw + 2, -domeH * 0.80, hw, -18);
  ctx.bezierCurveTo(hw - 2, rightLeg - 2, pawHalf + 13, rightLeg + 5, pawHalf + 1, rightLeg);
  ctx.bezierCurveTo(pawHalf + 2, pawDomeCtrlY - 1, -pawHalf - 2, pawDomeCtrlY - 1, -pawHalf - 1, leftLeg);
  ctx.closePath();
  ctx.fillStyle = puffFill;
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawPuffByMode(ctx: CanvasRenderingContext2D, spec: FrameSpec): void {
  if (spec.puffMode === 'none') return;
  if (spec.puffMode === 'flat') drawFlatPuff(ctx, spec);
  else if (spec.puffMode === 'lift') drawLiftPuff(ctx, spec);
  else drawPatPuff(ctx, spec);
}

function drawScallopArc(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha: number, lineWidth: number): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = powderPink;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y + h * 0.3);
  ctx.quadraticCurveTo(x - w * 0.25, y - h, x, y + h * 0.1);
  ctx.quadraticCurveTo(x + w * 0.25, y - h, x + w / 2, y + h * 0.3);
  ctx.stroke();
  ctx.restore();
}

function traceWavyPoints(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i][0] + points[i + 1][0]) / 2;
    const yc = (points[i][1] + points[i + 1][1]) / 2;
    ctx.quadraticCurveTo(points[i][0], points[i][1], xc, yc);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last[0], last[1]);
}

function drawFaceWavyRipple(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], alpha: number, lineWidth: number): void {
  if (points.length < 2) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = powderPink;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  traceWavyPoints(ctx, points);
  ctx.stroke();
  ctx.restore();
}

function drawOutsideWavyCloud(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], alpha: number, pinkWidth: number): void {
  if (points.length < 2) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  traceWavyPoints(ctx, points);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = pinkWidth + 4.0;
  ctx.stroke();
  traceWavyPoints(ctx, points);
  ctx.strokeStyle = powderPink;
  ctx.lineWidth = pinkWidth;
  ctx.stroke();
  ctx.restore();
}

function drawPowderClouds(ctx: CanvasRenderingContext2D, cloud: CloudKind): void {
  if (cloud === 'none') return;
  if (cloud === 'dab1') {
    drawScallopArc(ctx, 161, 215, 24, 5, 0.72, 5.8);
    return;
  }
  if (cloud === 'dab2') {
    drawScallopArc(ctx, 161, 211, 26, 5, 0.64, 5.4);
    return;
  }
  if (cloud === 'dab3') {
    drawFaceWavyRipple(ctx, [[144, 204], [150, 198], [156, 202]], 0.50, 4.8);
    drawFaceWavyRipple(ctx, [[168, 202], [174, 196], [179, 200]], 0.46, 4.8);
    return;
  }
  if (cloud === 'rightHit1') {
    drawScallopArc(ctx, 264, 126, 60, 11, 0.78, 6.2);
    drawFaceWavyRipple(ctx, [[170, 216], [163, 227], [171, 238], [165, 249], [170, 258]], 0.78, 6.2);
    drawOutsideWavyCloud(ctx, [[358, 195], [372, 211], [362, 230], [375, 248], [356, 267]], 0.94, 4.8);
    return;
  }
  if (cloud === 'rightDrift1') {
    drawFaceWavyRipple(ctx, [[236, 121], [248, 111], [262, 118]], 0.56, 5.4);
    drawFaceWavyRipple(ctx, [[272, 120], [284, 112], [296, 120]], 0.52, 5.4);
    drawFaceWavyRipple(ctx, [[156, 238], [151, 248], [156, 256]], 0.48, 5.2);
    drawOutsideWavyCloud(ctx, [[366, 204], [377, 220], [370, 238]], 0.84, 4.4);
    drawOutsideWavyCloud(ctx, [[367, 260], [357, 274]], 0.76, 4.4);
    return;
  }
  if (cloud === 'rightDrift2') {
    drawFaceWavyRipple(ctx, [[228, 113], [234, 110]], 0.36, 4.4);
    drawFaceWavyRipple(ctx, [[284, 113], [292, 111]], 0.36, 4.4);
    drawOutsideWavyCloud(ctx, [[375, 214], [381, 226]], 0.66, 4.0);
    drawOutsideWavyCloud(ctx, [[372, 266], [367, 274]], 0.60, 4.0);
    return;
  }
  if (cloud === 'rightHit2') {
    drawScallopArc(ctx, 280, 134, 52, 9, 0.76, 6.0);
    drawFaceWavyRipple(ctx, [[170, 206], [164, 218], [172, 231], [166, 245]], 0.78, 6.2);
    drawOutsideWavyCloud(ctx, [[362, 208], [372, 222], [362, 238], [370, 253], [356, 266]], 0.92, 4.8);
    return;
  }
  if (cloud === 'rightDrift3') {
    drawFaceWavyRipple(ctx, [[258, 132], [264, 124], [270, 129]], 0.52, 5.2);
    drawFaceWavyRipple(ctx, [[292, 127], [300, 120], [308, 125]], 0.52, 5.2);
    drawFaceWavyRipple(ctx, [[156, 222], [151, 234], [156, 246]], 0.50, 5.2);
    drawOutsideWavyCloud(ctx, [[368, 214], [376, 228]], 0.78, 4.2);
    drawOutsideWavyCloud(ctx, [[368, 256], [358, 268]], 0.72, 4.2);
    return;
  }
  if (cloud === 'rightFade') {
    drawFaceWavyRipple(ctx, [[258, 128], [263, 124]], 0.34, 4.4);
    drawFaceWavyRipple(ctx, [[300, 120], [308, 116]], 0.34, 4.4);
    drawOutsideWavyCloud(ctx, [[362, 246], [367, 256], [358, 266]], 0.62, 4.0);
    return;
  }
  if (cloud === 'leftHit1') {
    drawScallopArc(ctx, 138, 126, 48, 9, 0.76, 6.0);
    drawFaceWavyRipple(ctx, [[254, 198], [260, 209], [252, 221], [259, 234]], 0.78, 6.2);
    return;
  }
  if (cloud === 'leftDrift1') {
    drawFaceWavyRipple(ctx, [[116, 122], [126, 113], [136, 119]], 0.54, 5.2);
    drawFaceWavyRipple(ctx, [[146, 118], [155, 112], [162, 118]], 0.50, 5.2);
    drawFaceWavyRipple(ctx, [[262, 200], [267, 210]], 0.52, 5.2);
    drawFaceWavyRipple(ctx, [[260, 226], [264, 234]], 0.48, 5.2);
    return;
  }
  if (cloud === 'leftHit2') {
    drawScallopArc(ctx, 162, 122, 54, 9, 0.78, 6.0);
    drawFaceWavyRipple(ctx, [[252, 196], [258, 208], [250, 220], [257, 234]], 0.78, 6.2);
    return;
  }
  if (cloud === 'leftDrift2') {
    drawFaceWavyRipple(ctx, [[130, 120], [142, 112], [154, 118]], 0.54, 5.2);
    drawFaceWavyRipple(ctx, [[168, 118], [180, 111], [190, 118]], 0.52, 5.2);
    drawFaceWavyRipple(ctx, [[258, 198], [264, 210], [258, 224]], 0.52, 5.2);
    return;
  }
  if (cloud === 'leftHit3') {
    drawScallopArc(ctx, 140, 128, 48, 8, 0.74, 6.0);
    drawFaceWavyRipple(ctx, [[118, 152], [113, 164], [118, 174]], 0.54, 5.2);
    drawFaceWavyRipple(ctx, [[252, 196], [258, 208], [250, 220], [257, 234]], 0.78, 6.2);
    return;
  }
  if (cloud === 'leftDrift3') {
    drawFaceWavyRipple(ctx, [[128, 124], [136, 118]], 0.42, 4.6);
    drawFaceWavyRipple(ctx, [[258, 204], [262, 218]], 0.46, 5.0);
  }
}

function drawCharacterSpec(ctx: CanvasRenderingContext2D, spec: FrameSpec, puffOverlay?: { spec: FrameSpec; alpha: number }): void {
  ctx.save();
  ctx.translate(left, top);
  drawTorsoAndCollar(ctx, spec);
  drawHead(ctx, spec);
  drawCompactTray(ctx, spec);
  if (puffOverlay) {
    ctx.save();
    ctx.globalAlpha *= 1 - puffOverlay.alpha;
    drawPuffByMode(ctx, spec);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha *= puffOverlay.alpha;
    drawPuffByMode(ctx, puffOverlay.spec);
    ctx.restore();
  } else {
    drawPuffByMode(ctx, spec);
  }
  drawMirrorLidAndLeftPaw(ctx, spec);
  drawPowderClouds(ctx, spec.cloud);
  ctx.restore();
}

function drawCharacter(ctx: CanvasRenderingContext2D, { elapsedMs, returnBlend = 0 }: MakeupPose): void {
  const fromSpec = specForTile(makeupTileAt(elapsedMs));
  if (returnBlend <= 0) {
    drawCharacterSpec(ctx, fromSpec);
    return;
  }
  const toSpec = specForTile(makeupTileAt(makeupReturnMs));
  const blended = mixSpec(fromSpec, toSpec, returnBlend);
  if (fromSpec.puffMode !== toSpec.puffMode) {
    drawCharacterSpec(ctx, { ...blended, puffMode: fromSpec.puffMode }, { spec: toSpec, alpha: returnBlend });
  } else {
    drawCharacterSpec(ctx, blended);
  }
}

export function drawMakeupFrame(ctx: CanvasRenderingContext2D, workstation: Workstation, pose: MakeupPose): HeadHitArea {
  drawSceneChair(ctx, '一二');
  drawCharacter(ctx, pose);
  drawWorkstation(ctx, workstation, '一二');
  return { path: head, transform: ctx.getTransform() };
}
