import { defaultLayout, layouts, type LayoutId } from '../keyboard/keyboard-layout';
import { keyCode } from './keyCodes';
import { keyColor, palettes, type KeyboardPalette, type KeyColor } from './keyboardPalette';

type Hand = 'left' | 'right';
export type Facing = 'left' | 'center' | 'right';

interface KeyPosition {
  x: number;
  y: number;
  hand: Hand;
  facing: Facing;
}

export interface KeyPlacement {
  label: string;
  code: string;
  fill: KeyColor;
  layout: LayoutId;
  width: number;
  height: number;
  normal: KeyPosition;
  reversed: KeyPosition;
}

const desktopLabels: Record<string, string> = {
  Backspace: 'Backspace', Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter',
  ShiftLeft: 'Shift', ShiftRight: 'Shift', Space: '空格',
};
const padding = 8;
const capDepth = 4;
const deckWidth = 466;
const deckHeight = 141;

const rearCenter = { x: 328, y: 350 };
const edgeSlope = 0.047;
const depthX = -0.176;
const depthY = 0.624;
const rearScale = 0.725;
const widthGrowth = (0.875 - rearScale) / deckHeight;
const scaleAt = (y: number) => rearScale + y * widthGrowth;

// 保持后沿中点和坡度，沿桌面深度逐渐放宽，键帽和键盘轮廓使用同一套透视。
function project(x: number, y: number) {
  const across = (x - deckWidth / 2) * scaleAt(y);
  return { x: rearCenter.x + across + depthX * y, y: rearCenter.y + depthY * y + across * edgeSlope };
}

function unproject(x: number, y: number) {
  const across = x - rearCenter.x;
  const depth = (y - rearCenter.y - across * edgeSlope) / (depthY - depthX * edgeSlope);
  return { x: deckWidth / 2 + (across - depthX * depth) / scaleAt(depth), y: depth };
}

function surfaceTransform(x: number, y: number): [number, number, number, number, number, number] {
  const center = project(x, y);
  const across = scaleAt(y);
  const growth = (x - deckWidth / 2) * widthGrowth;
  return [across, across * edgeSlope, depthX + growth, depthY + growth * edgeSlope, center.x, center.y];
}

export const keyboardCenterX = project(deckWidth / 2, deckHeight / 2).x;

/** 以画面中的一点为原点，把小面积的平面图形贴到键盘所在的桌面。 */
export function deskSurfaceAt(x: number, y: number): DOMMatrix {
  const point = unproject(x, y);
  return new DOMMatrix(surfaceTransform(point.x, point.y));
}

export function clipAboveKeyboard(ctx: CanvasRenderingContext2D, offsetY = 0): void {
  const edgeY = (x: number) => rearCenter.y + (x - rearCenter.x) * edgeSlope + offsetY;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(600, 0);
  ctx.lineTo(600, edgeY(600));
  ctx.lineTo(0, edgeY(0));
  ctx.closePath();
  ctx.clip();
}

function placeKey(x: number, y: number, width: number, height: number, code: string, reversed: boolean): KeyPosition {
  // 按投影到画面上的位置分配前爪。空格键从靠近当前前爪的一侧按下。
  const center = project(x + width / 2, y + height / 2).x;
  const distance = center - keyboardCenterX;
  const hand = code === 'Space' ? (reversed ? 'right' : 'left') : distance < -7 ? 'left' : 'right';
  const facing = distance < -57 ? 'left' : distance > 57 ? 'right' : 'center';
  return { x, y, hand, facing };
}

const keyboards = new Map<LayoutId, { positions: KeyPlacement[]; byCode: Map<string, KeyPlacement> }>();

function getKeyboard(id: LayoutId) {
  const cached = keyboards.get(id);
  if (cached) return cached;
  const layout = layouts[id];
  // 布局共用桌面位置和底座尺寸，键帽按各自的列数和行数排列。
  const columnPitch = (deckWidth - 2 * padding) / layout.columns;
  const rowPitch = (deckHeight - 2 * padding) / layout.rows;
  const positions = layout.keys.map((key): KeyPlacement => {
    const code = key.code === undefined ? 'Fn' : keyCode(key.code) ?? key.id;
    const width = key.width * columnPitch - 3;
    const height = (key.height - 0.2) * rowPitch;
    const x = padding + key.x * columnPitch;
    const y = padding + key.y * rowPitch;
    return {
      code, label: desktopLabels[code] ?? key.label, fill: keyColor(code, id), layout: id, width, height,
      normal: placeKey(x, y, width, height, code, false),
      reversed: placeKey(deckWidth - x - width, deckHeight - y - height, width, height, code, true),
    };
  });
  const byCode = new Map(positions.map(key => [key.code, key]));
  for (const [actual, fallback] of [['MetaRight', 'MetaLeft'], ['NumpadEnter', 'Enter']]) {
    const key = byCode.get(fallback);
    if (key && !byCode.has(actual)) byCode.set(actual, key);
  }
  const keyboard = { positions, byCode };
  keyboards.set(id, keyboard);
  return keyboard;
}

export function keyForCode(layout: LayoutId, code: string): KeyPlacement | undefined {
  return getKeyboard(layout).byCode.get(code);
}

export const aKey = keyForCode(defaultLayout, 'KeyA')!;

export function keyPosition(key: KeyPlacement, devicesFacePet: boolean): KeyPosition {
  return devicesFacePet ? key.reversed : key.normal;
}

export function keyAtPoint(layout: LayoutId, x: number, y: number, devicesFacePet: boolean): KeyPlacement | undefined {
  const point = unproject(x, y);
  return getKeyboard(layout).positions.find(key => {
    const { x, y } = keyPosition(key, devicesFacePet);
    return point.x >= x && point.x <= x + key.width && point.y >= y && point.y <= y + key.height + capDepth;
  });
}

export function keyPoint(key: KeyPlacement, pressDepth: number, devicesFacePet = false) {
  const { x, y } = keyPosition(key, devicesFacePet);
  // 空格键的落点跟随按键的那只爪换边。
  const contact = key.code === 'Space' ? (devicesFacePet ? 0.69 : 0.31) : 0.5;
  return project(x + key.width * contact, y + key.height * 0.3 + capDepth * pressDepth);
}

function projectedBox(x: number, y: number, width: number, height: number, radius: number): Path2D {
  const path = new Path2D();
  const point = (dx: number, dy: number) => project(x + dx, y + dy);
  const line = (dx: number, dy: number) => {
    const end = point(dx, dy);
    path.lineTo(end.x, end.y);
  };
  const corner = (dx: number, dy: number, endX: number, endY: number) => {
    const control = point(dx, dy);
    const end = point(endX, endY);
    path.quadraticCurveTo(control.x, control.y, end.x, end.y);
  };
  const start = point(radius, 0);
  path.moveTo(start.x, start.y);
  line(width - radius, 0);
  corner(width, 0, width, radius);
  line(width, height - radius);
  corner(width, height, width - radius, height);
  line(radius, height);
  corner(0, height, 0, height - radius);
  line(0, radius);
  corner(0, 0, radius, 0);
  path.closePath();
  return path;
}

const deckOutline = projectedBox(0, 0, deckWidth, deckHeight, 15);
const keyOutlines = new WeakMap<KeyPosition, { side: Path2D; top: Path2D }>();

function paintBox(ctx: CanvasRenderingContext2D, path: Path2D, fill: string, lineWidth: number): void {
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.lineWidth = lineWidth;
  ctx.stroke(path);
}

function drawKeycap(
  ctx: CanvasRenderingContext2D, key: KeyPlacement, position: KeyPosition,
  palette: KeyboardPalette, depth: number, devicesFacePet: boolean,
): void {
  const { x, y } = position;
  const { width, height } = key;
  const pressed = capDepth * depth;
  // 待机轮廓和侧壁共用缓存，只有正在移动的键面逐帧计算。
  let outlines = keyOutlines.get(position);
  if (!outlines) {
    outlines = {
      side: projectedBox(x, y + capDepth, width, height, 5),
      top: projectedBox(x, y, width, height, 5),
    };
    keyOutlines.set(position, outlines);
  }
  const top = pressed <= 0 ? outlines.top : pressed >= capDepth ? outlines.side : projectedBox(x, y + pressed, width, height, 5);
  const compactColor = key.layout === '68' ? palette.compact[key.fill] : undefined;
  const fill = compactColor ?? palette.extended[key.fill];
  if (pressed < capDepth) paintBox(ctx, outlines.side, compactColor ? palette.side : fill.pressed, 1.15);
  paintBox(ctx, top, pressed > 0 ? fill.pressed : fill.released, 1.2);

  // 字符按所在键位的局部透视绘制，和键帽的宽度、倾角与下沉位置保持一致。
  ctx.fillStyle = palette.ink;
  ctx.font = `700 ${key.label.length > 1 ? 9 : 12}px system-ui, sans-serif`;
  const labelX = x + width / 2;
  const labelY = y + pressed + height / 2 + 0.5;
  ctx.save();
  ctx.transform(...surfaceTransform(labelX, labelY));
  if (devicesFacePet) ctx.rotate(Math.PI);
  ctx.fillText(key.label, 0, 0, width - 3);
  ctx.restore();
}

export function createKeycapProjection(key: KeyPlacement, character: keyof typeof palettes, devicesFacePet: boolean) {
  const canvas = document.createElement('canvas');
  const position = keyPosition(key, devicesFacePet);
  const { x, y } = position;
  const bottomY = y + key.height + capDepth;
  const center = project(x + key.width / 2, (y + bottomY) / 2);
  const corners = [project(x, y), project(x + key.width, y), project(x, bottomY), project(x + key.width, bottomY)];
  const resolution = 4;
  canvas.width = Math.ceil((2 * Math.max(...corners.map(point => Math.abs(point.x - center.x))) + 4) * resolution);
  canvas.height = Math.ceil((2 * Math.max(...corners.map(point => Math.abs(point.y - center.y))) + 4) * resolution);
  const width = canvas.width / resolution;
  const ctx = canvas.getContext('2d')!;
  const palette = palettes[character];
  ctx.scale(resolution, resolution);
  ctx.translate(width / 2 - center.x, canvas.height / (2 * resolution) - center.y);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = palette.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawKeycap(ctx, key, position, palette, 0, devicesFacePet);
  const light = key.layout === '68' ? palette.compact.primary : palette.extended.primary;
  return { canvas, center, width, light };
}

export function drawKeyboard(
  ctx: CanvasRenderingContext2D, pressDepths: ReadonlyMap<KeyPlacement, number>, character: keyof typeof palettes,
  devicesFacePet: boolean, layout: LayoutId,
): void {
  const palette = palettes[character];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = palette.ink;

  ctx.save();
  ctx.translate(0, 5);
  paintBox(ctx, deckOutline, palette.frame, 2.5);
  ctx.restore();
  paintBox(ctx, deckOutline, palette.deck, 2.4);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const key of getKeyboard(layout).positions) {
    drawKeycap(ctx, key, keyPosition(key, devicesFacePet), palette, pressDepths.get(key) ?? 0, devicesFacePet);
  }

  ctx.restore();
}
