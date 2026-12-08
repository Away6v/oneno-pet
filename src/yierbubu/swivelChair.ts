export interface ChairMotion {
  camera: DOMMatrix;
  swivel: number;
  headAlign: number;
  scoop: number;
  feet: readonly [number, number];
  weightShift: number;
  hipsForward: number;
  tableReach: number;
  seatBlend: number;
  bodyScale: number;
  desk: number;
}

const scale = 0.30;
const ink = '#48241c';
const shadowColor = '#c5b8b3';
const baseColor = '#b2a69d';

const palettes = {
  pink: { shell: '#f2b3b5', lower: '#ffc1c3', crease: '#e4a3a6' },
  gray: { shell: '#7b6966', lower: '#8b7570', crease: '#63504d' },
} as const;

// 460×410 原图坐标系下的纯矢量转椅部件（缩放 0.30 后与原图 1:1 对齐）。
const rearLegPath = new Path2D('M 156 309 L 136 309 C 117 309 114 331 130 336 L 156 330 Z');
const baseLegsPath = new Path2D(
  'M 152 323 C 127 332 103 345 96 357 C 92 365 97 375 109 376 C 122 377 137 370 155 361 '
  + 'L 180 349 L 207 361 C 225 369 240 374 252 371 C 263 368 267 358 261 349 '
  + 'C 252 337 229 328 204 321 Z',
);
const stemPath = new Path2D('M 152 293 L 152 323 Q 178 332 204 322 L 204 294 Z');

const shellPath = new Path2D(
  'M 21 224 C 46 211 82 211 124 221 C 165 231 206 238 242 222 '
  + 'C 214 196 198 164 199 127 C 200 84 221 48 264 25 '
  + 'C 311 2 374 0 416 7 C 438 19 447 46 441 80 '
  + 'C 433 128 408 184 368 232 C 327 276 266 301 195 300 '
  + 'C 122 299 56 278 33 255 C 24 245 20 234 21 224 Z',
);
const shellLowerBandPath = new Path2D(
  'M 18 231 C 74 250 138 268 196 271 C 260 274 320 250 378 194 '
  + 'L 422 145 L 415 265 L 260 320 L 20 300 Z',
);
const shellCreasePath = new Path2D(
  'M 24 233 C 78 251 140 268 196 271 C 260 274 320 250 380 192',
);

function drawWheel(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, 24, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.lineWidth = 11;
  ctx.stroke();
}

export function drawSwivelChair(ctx: CanvasRenderingContext2D, swivel: number, pink: boolean): void {
  const palette = pink ? palettes.pink : palettes.gray;
  ctx.save();
  ctx.translate(62 + 3 * swivel, 114 - swivel);
  ctx.scale(scale, scale);
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 底部地面阴影
  ctx.beginPath();
  ctx.ellipse(177.5, 364, 116.5, 46, 0, 0, Math.PI * 2);
  ctx.fillStyle = shadowColor;
  ctx.fill();

  // 滚轮
  drawWheel(ctx, 111, 378);
  drawWheel(ctx, 250, 373);

  // 后支脚、主支脚与气压杆
  ctx.fillStyle = baseColor;
  ctx.lineWidth = 10;
  ctx.fill(rearLegPath);
  ctx.stroke(rearLegPath);
  ctx.fill(baseLegsPath);
  ctx.stroke(baseLegsPath);
  ctx.fill(stemPath);
  ctx.stroke(stemPath);

  // 椅壳底色 + 下缘浅色反光带与折线 + 外轮廓
  ctx.fillStyle = palette.shell;
  ctx.fill(shellPath);

  ctx.save();
  ctx.clip(shellPath);
  ctx.fillStyle = palette.lower;
  ctx.fill(shellLowerBandPath);
  ctx.strokeStyle = palette.crease;
  ctx.lineWidth = 6;
  ctx.stroke(shellCreasePath);
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 10.5;
  ctx.stroke(shellPath);
  ctx.restore();
}
