import type { Character } from './bearScene';
import { mix } from './drawUtils';
import type { ChairMotion } from './swivelChair';

const scale = 0.30;
// 和椅子的 667 原图坐标对齐，脚掌、髋和胸口共享比例。
const x = 59;
const y = 128.1;
const ink = '#48241c';
const furColors: Record<Character, string> = {
  一二: '#fffefd',
  布布: '#e4ad92',
};

const legs = [
  { tile: 1, hip: { x: 115, y: 170 }, pad: { x: 66, y: 176 }, landing: { x: 55.5, y: 164 } },
  { tile: 2, hip: { x: 148, y: 171 }, pad: { x: 117, y: 189 }, landing: { x: 120, y: 175 } },
] as const;

const forepaws = [
  { tile: 3, x: 80, y: 156, dx: -17, dy: -9, turn: -12 },
  { tile: 4, x: 136, y: 158, dx: -19, dy: -6, turn: 15 },
] as const;

// 344×240 原坐姿图集单格坐标系下的 5 个纯矢量身体部件。
const torsoPath = new Path2D(
  'M 86 16 C 148 14 222 23 276 42 C 314 55 327 86 325 126 '
  + 'C 323 170 296 204 252 216 C 228 221 200 218 168 208 '
  + 'C 134 198 104 190 76 183 C 46 175 36 150 36 112 '
  + 'C 36 66 50 18 86 16 Z',
);

const leftLegFill = new Path2D(
  'M 56 123 C 86 125 112 125 142 120 C 166 116 184 111 198 118 '
  + 'C 214 128 214 160 196 174 C 174 184 142 182 110 178 '
  + 'C 88 175 70 185 38 185 C 14 185 9 169 10 153 C 11 135 28 122 56 123 Z',
);
const leftLegStroke = new Path2D(
  'M 59 124 C 28 123 11 135 10 155 C 10 175 21 185 42 185 L 78 185',
);
const leftLegYierCap = new Path2D('M 0 110 L 34 110 C 44 132 45 166 37 198 L 0 198 Z');

const rightLegFill = new Path2D(
  'M 202 167 C 228 152 256 132 282 108 C 296 98 308 112 308 136 '
  + 'C 308 164 286 188 256 200 C 232 208 212 217 184 219 '
  + 'C 170 214 170 194 178 182 C 185 174 193 171 202 167 Z',
);
const rightLegStroke = new Path2D(
  'M 201 167 C 184 174 172 186 173 204 C 174 218 194 222 226 218',
);
const rightLegYierCap = new Path2D('M 160 155 L 188 164 C 202 184 207 206 204 234 L 160 234 Z');

const leftForepawFill = new Path2D(
  'M 86 64 C 105 64 105 94 86 111 C 62 124 32 124 29 101 C 27 77 56 64 86 64 Z',
);
const leftForepawStroke = new Path2D(
  'M 59 69 C 35 76 26 94 31 110 C 37 123 64 122 87 109',
);

const rightForepawFill = new Path2D(
  'M 272 67 C 296 67 308 84 305 104 C 302 124 282 134 260 132 '
  + 'C 238 130 231 112 234 94 C 237 76 252 67 272 67 Z',
);
const rightForepawStroke = new Path2D(
  'M 290 73 C 271 63 242 68 235 90 C 228 112 243 132 266 132 C 276 132 283 128 289 123',
);

// 与坐姿图集的上半身对齐，布布的下巴在胸口重叠处收笔。
const torsoOcclusion = new Path2D('M 82.1 133.5 C 100.1 131.4 127.1 133.8 144.2 141.6 C 151.7 145.2 156.8 152.7 156.8 163.8 L 154 186 L 72 182 L 69.8 163 C 70.4 155 68.9 147 71 143.5 C 73 137.5 76.7 135.6 82.1 133.5 Z');

export function seatedWeight(chair: ChairMotion): DOMMatrix {
  const shift = chair.weightShift;
  const forward = chair.hipsForward;
  // 臀部沿坐垫后移，后仰从坐面上的支点转动。
  return new DOMMatrix()
    .translate(7 * shift - 7 * forward, -1.5 * shift - 2 * forward)
    .translate(134, 190).rotate(8 * shift - 5 * forward).translate(-134, -190);
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  character: Character,
  fillPath: Path2D,
  strokePath: Path2D,
  yierCap: Path2D,
): void {
  ctx.fillStyle = furColors[character];
  ctx.fill(fillPath);
  if (character === '一二') {
    ctx.save();
    ctx.clip(fillPath);
    ctx.fillStyle = ink;
    ctx.fill(yierCap);
    ctx.restore();
  }
  ctx.lineWidth = 10;
  ctx.stroke(strokePath);
}

function drawTile(ctx: CanvasRenderingContext2D, character: Character, tile: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (tile) {
    case 0:
      ctx.fillStyle = furColors[character];
      ctx.fill(torsoPath);
      ctx.lineWidth = 10;
      ctx.stroke(torsoPath);
      break;
    case 1:
      drawLeg(ctx, character, leftLegFill, leftLegStroke, leftLegYierCap);
      break;
    case 2:
      drawLeg(ctx, character, rightLegFill, rightLegStroke, rightLegYierCap);
      break;
    case 3:
      ctx.fillStyle = furColors[character];
      ctx.fill(leftForepawFill);
      ctx.lineWidth = 9.5;
      ctx.stroke(leftForepawStroke);
      break;
    case 4:
      ctx.fillStyle = furColors[character];
      ctx.fill(rightForepawFill);
      ctx.lineWidth = 9.5;
      ctx.stroke(rightForepawStroke);
      break;
  }
  ctx.restore();
}

export function drawChairTorso(ctx: CanvasRenderingContext2D, character: Character): Path2D {
  drawTile(ctx, character, 0);
  return torsoOcclusion;
}

export function drawChairHands(ctx: CanvasRenderingContext2D, character: Character, chair: ChairMotion): void {
  for (const paw of forepaws) {
    const travel = chair.scoop;
    ctx.save();
    ctx.translate(paw.x + paw.dx * travel, paw.y + paw.dy * travel);
    ctx.rotate(paw.turn * Math.PI / 180 * travel);
    ctx.translate(-paw.x, -paw.y);
    drawTile(ctx, character, paw.tile);
    ctx.restore();
  }
}

export function drawChairFeet(
  ctx: CanvasRenderingContext2D, character: Character, chair: ChairMotion, tabletop: DOMMatrix, above: boolean,
): void {
  const fromTable = ctx.getTransform().inverse().multiply(tabletop);
  for (const [side, leg] of legs.entries()) {
    const lift = chair.feet[side];
    if ((lift > 0.66) !== above) continue;
    const { hip, pad, landing } = leg;
    const contact = fromTable.transformPoint(landing);
    const reach = mix(pad.x + (side === 0 ? 3 : 7) * lift, contact.x, chair.tableReach);
    const height = mix(pad.y - 20 * lift, contact.y, chair.tableReach);

    // 脚掌沿抬脚弧线移动，连接端一直留在臀部；脚搭上后锁在桌面坐标。
    const restX = pad.x - hip.x;
    const restY = pad.y - hip.y;
    const nextX = reach - hip.x;
    const nextY = height - hip.y;
    const restAngle = Math.atan2(restY, restX);
    const nextAngle = Math.atan2(nextY, nextX);
    const stretch = Math.hypot(nextX, nextY) / Math.hypot(restX, restY);
    ctx.save();
    ctx.translate(hip.x, hip.y);
    ctx.rotate(nextAngle);
    ctx.scale(stretch, 1);
    ctx.rotate(-restAngle);
    ctx.translate(-hip.x, -hip.y);
    drawTile(ctx, character, leg.tile);
    ctx.restore();
  }
}
