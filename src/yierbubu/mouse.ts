import { deskSurfaceAt } from './keyboard';

export interface MousePosition {
  x: number;
  y: number;
}

export const mouseHome: Readonly<MousePosition> = { x: 86, y: 377 };

const ink = '#58342c';
const body = new Path2D(`
  M 0 -33 C -14 -33 -19 -24 -20 -12
  L -21 8 C -22 24 -13 33 0 33
  C 13 33 22 24 21 8 L 20 -12 C 19 -24 14 -33 0 -33 Z
`);
const buttons = new Path2D('M -20.5 -2 Q 0 -7 20.5 -2 M 0 -33 V -25 M 0 -12 V -4.5');
const wheel = new Path2D();
wheel.roundRect(-3.6, -25, 7.2, 13, 3.6);

export function mouseGripPoint({ x, y }: MousePosition): MousePosition {
  // 掌心对准鼠标靠近角色的一侧，跟随鼠标移动。
  return deskSurfaceAt(x, y).transformPoint({ x: 0, y: -16 });
}

export function drawMouse(ctx: CanvasRenderingContext2D, position: MousePosition, pink: boolean, devicesFacePet: boolean): void {
  const surface = deskSurfaceAt(position.x, position.y);
  if (devicesFacePet) surface.rotateSelf(180);
  surface.scaleSelf(1.5, 1);
  const { a, b, c, d, e, f } = surface;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.8;

  // 底壳沿画面竖直落在桌面上，顶盖、按键和滚轮共用桌面投影。
  ctx.save();
  ctx.transform(a, b, c, d, e, f + 3);
  ctx.fillStyle = pink ? '#dc8ea4' : '#a5c9c8';
  ctx.fill(body);
  ctx.stroke(body);
  ctx.restore();

  ctx.transform(a, b, c, d, e, f);
  ctx.fillStyle = pink ? '#ffc6d5' : '#cde5e3';
  ctx.fill(body);
  ctx.stroke(body);

  ctx.lineWidth = 1.6;
  ctx.stroke(buttons);
  ctx.fillStyle = '#fffdf6';
  ctx.fill(wheel);
  ctx.stroke(wheel);
  ctx.restore();
}
