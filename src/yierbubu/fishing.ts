import type { Character, HeadHitArea } from './bearScene';
import { mix } from './drawUtils';

export const fishingFrameMs = 90;
export const fishingEntryFrame = 8;
const frameSize = 240;
const frameCount = 20;
const patCycleLength = 10;

const ink = '#4a251f';
const bubuInnerEar = '#553029';
const furColors: Record<Character, string> = {
  一二: '#ffffff',
  布布: '#e4ad92',
};
const blushColors: Record<Character, string> = {
  一二: '#ffc2bb',
  布布: '#feca8c',
};
const fishBlue = '#88e6f7';
const deskYellow = '#f8d68d';
const staticArtworkOffsetY = 0.2;
const holdPawOffsetY = 0.14;

const head = new Path2D('M 13 60 C 3 50 5 32 25 32 L 40 34 C 68 14 109 15 131 22 C 142 9 164 16 163 42 C 183 57 185 88 184 108 C 196 139 173 165 129 168 C 96 171 43 181 23 150 C 7 135 7 83 13 60 Z');
const fishingScale = 1.68;
const fishingX = 75;
const fishingY = 34;

// 240×240 原摸鱼坐标系（经 positionMirroredArtwork 水平镜像后定位到主场景）。
const deskFillPath = new Path2D(
  'M 16 208 L 217 181 C 230 183 239 191 239 199 C 240 211 190 226 128 232 '
  + 'C 88 237 55 239 36 234 Q 19 230 16 208 Z',
);
const deskTopLine = new Path2D('M 17 208 L 218 181');

// 身体躯干（仅描近侧背缘，远侧由左手与脚丫衔接）。
const torsoFillPath = new Path2D(
  'M 49 148 C 43 162 45 182 54 198 L 62 206 L 176 188 '
  + 'C 180 176 179 156 175 138 L 160 124 L 62 132 Z',
);
const torsoOutline = new Path2D(
  'M 52 155 C 44 165 45 182 52 194 Q 56 201 60 204',
);

// 头部轮廓（画面左侧 y≈102 内收钝角、下颊微鼓；画面右侧椅背附近 y≈129 微内凹）。
const headFillPath = new Path2D(
  'M 17.5 129.5 C 12.8 119.5 11.2 108.5 11.4 96.5 C 11.6 82.0 14.5 68.0 21.0 55.5 '
  + 'C 31.0 38.5 52.0 24.5 79.0 21.0 C 90.0 19.8 101.0 19.8 112.0 20.6 '
  + 'C 138.0 22.8 159.5 37.0 170.5 59.0 C 178.0 73.0 180.4 87.5 179.8 102.0 '
  + 'C 184.8 111.0 186.4 120.5 185.6 128.5 C 184.8 135.5 182.0 140.5 177.5 144.5 '
  + 'C 167.0 160.0 136.0 167.0 102.0 166.5 C 72.0 166.5 47.6 160.9 36.7 156.0 '
  + 'C 24.8 150.8 18.8 141.0 17.5 129.5 Z',
);
const headStrokePath = new Path2D(
  'M 75.5 162.5 C 60.5 164.5 47.6 160.9 36.7 156.0 C 24.8 150.8 18.8 141.0 17.5 129.5 '
  + 'C 12.8 119.5 11.2 108.5 11.4 96.5 C 11.6 82.0 14.5 68.0 21.0 55.5 '
  + 'C 31.0 38.5 52.0 24.5 79.0 21.0 C 90.0 19.8 101.0 19.8 112.0 20.6 '
  + 'C 138.0 22.8 159.5 37.0 170.5 59.0 C 178.0 73.0 180.4 87.5 179.8 102.0 '
  + 'C 184.8 111.0 186.4 120.5 185.6 128.5 C 184.8 135.5 182.0 140.5 177.5 144.5',
);
// 交接帧（f=8）手臂与脸颊交界下方细圆弧（圆心在下方）。
const cheekUnderArcPath = new Path2D('M 75.5 164.4 Q 72.8 164.2 70.0 165.8');
// 宽缓平底的圆润 ω 小嘴。
const smilePath = new Path2D(
  'M 105.8 109.6 C 105.4 113.4 111.8 113.4 113.2 110.1 C 114.6 113.0 121.0 112.6 120.5 108.4',
);

// 蓝色小鱼随抚摸产生挤压回弹与鱼尾滞后拉伸（10 帧循环与拍鱼手爪同步，f=8 为交接帧）。
interface FishPose {
  // 鱼身受压下陷与向尾侧斜切程度（0=饱满弹起，1=峰值挤压）
  squash: number;
  // 鱼尾向后拉伸与微翘程度（带 1 帧弹性滞后；f=4 初压时微收）
  tail: number;
}

const fishKeyframes: readonly FishPose[] = [
  { squash: 0.00, tail: 0.00 }, // f=0: 高抬爪，鱼身完全饱满弹起
  { squash: 0.00, tail: 0.00 }, // f=1: 高抬略前倾
  { squash: 0.00, tail: 0.00 }, // f=2: 前挥落尚未压实
  { squash: 0.08, tail: 0.00 }, // f=3: 刚接触鱼背微微受压
  { squash: 0.30, tail: -0.15 }, // f=4: 前伸按压鱼背开始下陷，鱼尾微收蓄力
  { squash: 0.65, tail: 0.15 }, // f=5: 贴背回抚，鱼身明显下压斜切，鱼尾开始伸展
  { squash: 0.90, tail: 0.58 }, // f=6: 深度压抹，鱼尾显著后拉
  { squash: 1.00, tail: 1.00 }, // f=7: 峰值挤压与鱼尾最大拉伸微翘
  { squash: 0.65, tail: 0.60 }, // f=8: 交接帧，鱼身先回弹、鱼尾弹性滞后
  { squash: 0.08, tail: 0.30 }, // f=9: 爪离鱼背，鱼身迅速弹回、鱼尾收拢
];

// 画面左侧扶住鱼头的小爪。
const holdPawPath = new Path2D();
holdPawPath.ellipse(171.5, 157.5, 8.2, 10.4, -0.06, 0, Math.PI * 2);

// 搭在黄桌板上的两只脚丫（底端与桌边线无缝衔接，一二带深棕圆弧脚垫）。
const leftFootFill = new Path2D(
  'M 85.0 187.0 C 89.5 180.8 100.5 180.4 106.2 186.5 '
  + 'C 109.8 191.0 109.8 199.5 105.0 204.5 C 100.2 209.5 90.5 208.5 84.0 199.0 '
  + 'Q 87.2 193.0 85.0 187.0 Z',
);
const leftFootStroke = new Path2D(
  'M 85.0 187.0 C 89.5 180.8 100.5 180.4 106.2 186.5 '
  + 'C 109.8 191.0 109.8 199.5 105.0 204.5 C 100.2 209.5 90.5 208.5 84.0 199.0',
);
const leftFootYierPad = new Path2D(
  'M 110.5 192.0 C 106.0 189.8 101.0 190.0 98.2 193.5 '
  + 'C 95.8 196.5 95.0 201.5 94.8 209.0 L 111.0 209.0 Z',
);

const rightFootFill = new Path2D(
  'M 159.8 174.0 C 163.5 166.0 175.5 165.2 181.2 173.0 '
  + 'C 184.2 177.8 184.2 186.5 180.2 191.2 C 175.8 196.2 165.8 195.8 160.2 188.8 '
  + 'L 159.4 187.2 Z',
);
const rightFootStroke = new Path2D(
  'M 159.8 174.0 C 163.5 166.0 175.5 165.2 181.2 173.0 '
  + 'C 184.2 177.8 184.2 186.5 180.2 191.2 C 175.8 196.2 165.8 195.8 160.2 188.8 '
  + 'L 159.4 187.2',
);
const rightFootYierPad = new Path2D(
  'M 185.0 179.5 C 181.0 176.8 176.5 177.2 173.5 180.5 '
  + 'C 171.2 183.2 170.5 187.5 170.5 196.0 L 185.5 196.0 Z',
);

type PawPts = [
  number, number, number, number, number, number,
  number, number, number, number, number, number,
  number, number, number, number, number, number,
];

// 摸鱼手爪 10 帧循环关键姿（全循环 20 帧 = 2 轮 × 10 帧，f=8 为进退交接帧）。
interface PatPose {
  // 肩部起点 (p0x, p0y)：略探出脸颊下边线呈现关节尖；cheekStep 控制前伸帧（f=2..7）肩折下方柔和折痕
  p0x: number;
  p0y: number;
  cheekStep: number;
  // 从 (p0x, p0y) 出发的三段三次贝塞尔：[c1x,c1y, c2x,c2y, p1x,p1y, c3x,c3y, c4x,c4y, p2x,p2y, c5x,c5y, c6x,c6y, p3x,p3y]
  pts: Readonly<PawPts>;
}

const blendedPawPts: PawPts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

const patKeyframes: readonly PatPose[] = [
  // f=0: 竖直高抬小爪
  { p0x: 74.8, p0y: 165.2, cheekStep: 0.0, pts: [77.6, 153.5, 80.5, 140.5, 91.5, 139.8, 102.5, 139.5, 104.0, 150.0, 101.0, 160.0, 100.0, 163.5, 99.0, 166.5, 97.8, 169.2] },
  // f=1: 高抬略微前倾
  { p0x: 76.8, p0y: 165.4, cheekStep: 0.0, pts: [80.5, 154.5, 86.0, 141.5, 98.0, 140.8, 109.0, 140.5, 111.5, 150.0, 107.0, 159.5, 104.5, 163.5, 101.2, 166.5, 98.5, 168.8] },
  // f=2: 斜向 45° 前挥落
  { p0x: 80.2, p0y: 165.0, cheekStep: 0.7, pts: [85.8, 155.2, 93.5, 143.2, 107.0, 143.0, 116.5, 143.5, 117.5, 154.0, 111.5, 162.0, 108.0, 165.2, 103.0, 166.5, 98.8, 167.8] },
  // f=3: 前伸落向鱼背
  { p0x: 85.8, p0y: 164.8, cheekStep: 1.0, pts: [91.8, 156.5, 101.0, 148.5, 114.0, 148.6, 122.2, 149.4, 123.5, 157.5, 119.5, 163.5, 116.0, 167.2, 106.5, 168.8, 98.5, 168.8] },
  // f=4: 沿鱼背平抚最远伸展
  { p0x: 87.5, p0y: 164.8, cheekStep: 1.0, pts: [94.8, 157.5, 105.0, 152.8, 116.8, 153.2, 125.8, 154.2, 127.8, 162.5, 120.5, 167.2, 114.5, 170.5, 103.5, 171.2, 96.2, 169.6] },
  // f=5: 贴鱼背开始向后回抚
  { p0x: 86.5, p0y: 164.8, cheekStep: 1.0, pts: [93.8, 158.6, 102.0, 156.2, 110.2, 156.8, 118.8, 157.8, 120.8, 166.0, 115.8, 170.5, 111.5, 173.4, 102.0, 173.8, 95.2, 171.8] },
  // f=6: 继续向鱼尾方向回抚
  { p0x: 83.2, p0y: 164.8, cheekStep: 0.9, pts: [89.8, 158.2, 96.8, 156.0, 103.5, 156.8, 111.8, 158.0, 114.0, 166.5, 109.5, 171.2, 105.5, 173.6, 97.5, 173.8, 91.5, 172.0] },
  // f=7: 收到鱼背偏后段轻收
  { p0x: 80.8, p0y: 164.6, cheekStep: 0.6, pts: [86.5, 158.2, 92.5, 156.0, 98.5, 157.0, 106.8, 158.5, 109.0, 167.5, 104.5, 172.0, 100.2, 174.2, 92.5, 173.8, 88.2, 171.2] },
  // f=8: 进退交接帧
  { p0x: 76.5, p0y: 162.8, cheekStep: 0.0, pts: [79.5, 156.2, 86.5, 152.0, 95.5, 153.2, 103.5, 154.5, 105.0, 166.0, 98.5, 172.0, 94.0, 174.8, 89.8, 173.6, 88.2, 170.5] },
  // f=9: 抬离鱼背准备进入下一轮高抬爪
  { p0x: 75.2, p0y: 165.2, cheekStep: 0.0, pts: [78.2, 154.2, 84.5, 144.5, 96.0, 144.8, 105.5, 145.5, 107.5, 155.5, 102.5, 162.0, 100.2, 165.5, 96.8, 167.8, 93.8, 167.2] },
];

// 手写「摸鱼中…」双帧抖动纯矢量笔触（46×156 竖排字框，不镜像；圆润童趣歪扭手写体 + 外圈白边 + 奇偶帧轻微手绘抖动）。
interface MoyuTitleFrame {
  strokes: Path2D;
  dots: readonly [number, number][];
}

const moyuTitleFrames: readonly [MoyuTitleFrame, MoyuTitleFrame] = [
  {
    strokes: new Path2D([
      // 摸：左「扌」（微斜圆润）
      'M 8.2 24.4 Q 13.0 23.4 18.2 22.8',
      'M 13.4 17.5 Q 14.3 30.0 13.4 41.2 Q 12.8 44.2 9.4 41.4',
      'M 8.5 34.4 Q 13.2 33.0 17.6 31.2',
      // 摸：右「莫」（微歪童趣）
      'M 21.4 18.8 Q 29.8 17.6 37.6 18.2',
      'M 25.4 14.6 Q 26.0 18.0 26.2 21.2',
      'M 33.8 14.4 Q 33.4 18.0 32.8 21.0',
      'M 23.0 23.8 Q 30.2 22.6 37.2 23.8 Q 38.0 28.0 36.8 32.6 Q 30.2 33.4 23.6 32.6 Q 22.4 28.2 23.0 23.8 Z',
      'M 23.6 28.2 Q 30.2 27.5 36.6 28.0',
      'M 21.8 39.4 Q 29.8 38.4 37.6 39.2',
      'M 29.8 35.4 Q 28.4 41.2 22.8 45.6',
      'M 30.4 39.4 Q 33.6 42.4 37.4 44.6',

      // 鱼：圆胖「⺈」+ 微鼓「田」+ 微微右上翘的底横
      'M 19.6 50.8 Q 16.0 54.6 12.2 58.2',
      'M 18.0 52.8 Q 25.2 51.6 31.2 52.8 Q 29.8 55.8 27.2 58.2',
      'M 16.4 59.6 Q 25.2 58.0 33.6 59.2 Q 35.0 65.8 33.4 72.4 Q 25.0 73.8 17.2 72.6 Q 15.6 66.0 16.4 59.6 Z',
      'M 17.2 66.0 Q 25.2 65.0 33.0 65.6',
      'M 24.8 59.2 Q 25.3 65.8 24.8 72.4',
      'M 14.5 79.8 Q 26.5 78.6 38.6 77.2',

      // 中：圆角微歪「口」+ 微弧中竖
      'M 15.2 93.4 Q 25.4 92.2 35.2 93.2 Q 36.2 99.6 34.8 105.6 Q 25.0 107.0 16.2 105.8 Q 14.4 99.6 15.2 93.4 Z',
      'M 24.8 86.5 Q 25.5 100.5 25.0 114.6',
    ].join(' ')),
    dots: [
      [26.0, 121.6],
      [26.6, 135.0],
      [27.4, 145.6],
    ],
  },
  {
    // 奇数帧：细微有机手绘抖动（每笔偏移 0.6–1.4px 与轻微弧度变化）
    strokes: new Path2D([
      // 摸：左「扌」
      'M 7.8 25.0 Q 13.4 24.0 18.5 23.0',
      'M 13.9 18.0 Q 14.6 30.8 13.0 41.8 Q 12.2 44.6 9.0 41.8',
      'M 8.2 35.2 Q 13.0 33.4 17.8 31.8',
      // 摸：右「莫」
      'M 21.0 19.4 Q 30.2 18.2 38.0 18.8',
      'M 25.8 15.0 Q 26.2 18.4 25.8 21.8',
      'M 34.2 14.8 Q 33.6 18.4 33.2 21.6',
      'M 22.6 24.4 Q 30.6 23.2 37.6 24.2 Q 38.2 28.6 36.4 33.2 Q 29.8 33.8 23.2 33.0 Q 22.2 28.6 22.6 24.4 Z',
      'M 23.2 28.8 Q 30.0 28.0 36.4 28.6',
      'M 21.4 40.0 Q 30.2 39.0 38.0 39.8',
      'M 29.4 36.0 Q 27.8 41.8 22.4 46.2',
      'M 30.8 40.0 Q 34.0 43.0 37.8 45.2',

      // 鱼
      'M 19.2 51.4 Q 15.6 55.2 11.8 58.8',
      'M 18.4 53.4 Q 25.6 52.2 31.6 53.2 Q 30.2 56.4 27.6 58.8',
      'M 16.0 60.2 Q 25.6 58.6 34.0 59.8 Q 35.2 66.4 33.0 73.0 Q 24.6 74.2 16.8 73.0 Q 15.4 66.6 16.0 60.2 Z',
      'M 16.8 66.6 Q 25.6 65.6 33.4 66.2',
      'M 25.2 59.8 Q 24.8 66.4 25.2 73.0',
      'M 14.0 80.4 Q 26.8 79.0 38.2 77.8',

      // 中
      'M 14.8 94.0 Q 25.8 92.8 35.6 93.8 Q 36.4 100.2 34.4 106.2 Q 24.6 107.4 15.8 106.2 Q 14.2 100.2 14.8 94.0 Z',
      'M 25.2 87.2 Q 24.8 101.2 25.4 115.2',
    ].join(' ')),
    dots: [
      [25.6, 122.4],
      [27.0, 135.6],
      [27.0, 146.4],
    ],
  },
];

function positionMirroredArtwork(ctx: CanvasRenderingContext2D, offsetY = 0): void {
  ctx.translate(fishingX + frameSize * fishingScale, fishingY + offsetY);
  ctx.scale(-fishingScale, fishingScale);
}

function patPoseAt(elapsedMs: number): {
  pose: PatPose;
  fish: FishPose;
  eyeOpen: number;
  titleVariant: 0 | 1;
  underArcAlpha: number;
} {
  const f = (((elapsedMs / fishingFrameMs) % frameCount) + frameCount) % frameCount;
  const cyclePos = f % patCycleLength;
  const i0 = Math.floor(cyclePos);
  const i1 = (i0 + 1) % patCycleLength;
  const t = cyclePos - i0;
  const a = patKeyframes[i0];
  const b = patKeyframes[i1];
  const p0x = mix(a.p0x, b.p0x, t);
  const p0y = mix(a.p0y, b.p0y, t);
  const cheekStep = mix(a.cheekStep, b.cheekStep, t);
  for (let i = 0; i < blendedPawPts.length; i++) {
    blendedPawPts[i] = mix(a.pts[i], b.pts[i], t);
  }
  const fa = fishKeyframes[i0];
  const fb = fishKeyframes[i1];
  const fish: FishPose = {
    squash: mix(fa.squash, fb.squash, t),
    tail: mix(fa.tail, fb.tail, t),
  };

  // 第 11–13 帧闭眼眨一下（第 12 帧完全闭成横线）。
  let eyeOpen = 1;
  if (f >= 10.6 && f <= 13.6) {
    const dist = Math.abs(f - 12.1);
    eyeOpen = dist < 0.45 ? 0 : Math.min(1, (dist - 0.45) / 1.05);
  }
  const titleVariant: 0 | 1 = (Math.floor(f) % 2 === 0 ? 0 : 1);
  // 仅在交接帧 f=8 附近保留脸颊下方细圆弧，避免在抬爪帧（f=0/1/9）多出横向毛刺。
  const distTo8 = Math.min(Math.abs(cyclePos - 8), patCycleLength - Math.abs(cyclePos - 8));
  const underArcAlpha = Math.max(0, 1 - distTo8 / 0.7);
  return { pose: { p0x, p0y, cheekStep, pts: blendedPawPts }, fish, eyeOpen, titleVariant, underArcAlpha };
}

interface EarSpec {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
}

// 双耳椭圆几何参数（240×240 原摸鱼坐标系）。
const earSpecs: readonly EarSpec[] = [
  { cx: 24.5, cy: 51.0, rx: 19.6, ry: 18.8, angle: -0.52 },
  { cx: 142.5, cy: 34.0, rx: 19.2, ry: 17.8, angle: 0.44 },
];

// 布布头线只在双耳开口内留白（使用独立 Path2D 再 addPath，避免两个椭圆间产生连线）。
const bubuEarStrokeClip = (() => {
  const clip = new Path2D();
  clip.rect(-10, -10, frameSize + 20, frameSize + 20);
  for (const ear of earSpecs) {
    const hole = new Path2D();
    hole.ellipse(ear.cx, ear.cy, ear.rx - 4.0, ear.ry - 4.0, ear.angle, 0, Math.PI * 2);
    clip.addPath(hole);
  }
  return clip;
})();

function drawEar(ctx: CanvasRenderingContext2D, character: Character, ear: EarSpec): void {
  const { cx, cy, rx, ry, angle } = ear;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (character === '布布') {
    // 布布耳廓浅棕毛边（深棕内耳随后绘制并严格齐平于头线内侧边缘）
    ctx.fillStyle = furColors.布布;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx - 3.6, ry - 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFishingEye(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  tilt: number,
  eyeOpen: number,
): void {
  if (eyeOpen <= 0.12) {
    ctx.beginPath();
    ctx.moveTo(ex - 7.2, ey + tilt);
    ctx.lineTo(ex + 7.2, ey - tilt);
    ctx.lineWidth = 3.8;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(ex, ey, 8.1, 8.1 * eyeOpen, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHead(ctx: CanvasRenderingContext2D, character: Character, eyeOpen: number): void {
  ctx.save();
  ctx.translate(0, staticArtworkOffsetY);

  for (const ear of earSpecs) drawEar(ctx, character, ear);

  ctx.fillStyle = furColors[character];
  ctx.fill(headFillPath);

  if (character === '布布') {
    // 布布深棕内耳，再以缩进至头线内缘的头顶毛色裁平内耳底缘。
    for (const ear of earSpecs) {
      ctx.save();
      ctx.translate(ear.cx, ear.cy);
      ctx.rotate(ear.angle);
      ctx.fillStyle = bubuInnerEar;
      ctx.beginPath();
      ctx.ellipse(0, 0, ear.rx - 6.6, ear.ry - 6.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, frameSize, 100);
    ctx.clip();
    ctx.translate(98, 94);
    ctx.scale(0.972, 0.972);
    ctx.translate(-98, -94);
    ctx.fillStyle = furColors.布布;
    ctx.fill(headFillPath);
    ctx.restore();
  }

  ctx.save();
  ctx.clip(headFillPath);
  ctx.fillStyle = blushColors[character];
  ctx.beginPath();
  ctx.ellipse(59.0, 136.0, 16.5, 16.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(173.5, 117.5, 14.2, 16.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  if (character === '布布') ctx.clip(bubuEarStrokeClip, 'evenodd');
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(headStrokePath);
  ctx.restore();

  // 双眼与小嘴（眨眼横线顺应脸部微倾）
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawFishingEye(ctx, 81.0, 112.0, 1.25, eyeOpen);
  drawFishingEye(ctx, 144.0, 104.0, 0.35, eyeOpen);

  ctx.lineWidth = 3.5;
  ctx.stroke(smilePath);
  ctx.restore();
}

function traceFishBody(ctx: CanvasRenderingContext2D, { squash: s, tail: tl }: FishPose): void {
  const tailRootX = 92.8 - 1.1 * tl;
  const tailRootY = 175.0 + 0.6 * s;
  const upperTipX = 75.8 - 2.1 * tl;
  const upperTipLift = 0.55 * tl;
  ctx.beginPath();
  // 鱼尾根部 → 鱼背（受压时下陷并向尾侧微斜切，鱼吻由扶鱼爪固定）
  ctx.moveTo(tailRootX, tailRootY);
  ctx.bezierCurveTo(
    103.5 - 1.0 * s, 164.5 + 2.2 * s,
    115.5 - 1.2 * s, 151.5 + 3.0 * s,
    134.0 - 1.0 * s, 147.4 + 2.1 * s,
  );
  ctx.bezierCurveTo(
    145.5 - 0.8 * s, 144.4 + 1.4 * s,
    156.5 - 0.3 * s, 144.2 + 0.7 * s,
    163.5, 148.4,
  );
  // 鱼吻右缘（由扶鱼爪锚定不动）
  ctx.bezierCurveTo(166.5, 151.0, 167.0, 163.5, 162.0, 170.0);
  // 鱼腹（受压时略向外下鼓）
  ctx.bezierCurveTo(
    155.5, 178.0,
    142.0 - 0.5 * s, 186.4 + 0.5 * s,
    124.0 - 0.8 * s, 188.4 + 1.1 * s,
  );
  ctx.bezierCurveTo(
    110.0 - 1.0 * s, 189.4 + 1.2 * s,
    100.0 - 1.0 * tl, 183.5 + 0.3 * s,
    91.8 - 1.1 * tl, 182.2,
  );
  // 分叉鱼尾（随滞后参数向后拉伸，上尾叶同步微上翘）
  ctx.bezierCurveTo(
    87.8 - 1.3 * tl, 183.5,
    85.0 - 1.5 * tl, 188.5 + 0.2 * tl,
    82.2 - 1.7 * tl, 191.8 + 0.2 * tl,
  );
  ctx.bezierCurveTo(
    80.2 - 1.8 * tl, 193.5 + 0.2 * tl,
    78.0 - 1.8 * tl, 191.5 + 0.2 * tl,
    78.4 - 1.8 * tl, 188.5 + 0.1 * tl,
  );
  ctx.bezierCurveTo(
    78.8 - 1.6 * tl, 186.5,
    79.7 - 1.4 * tl, 185.0,
    80.4 - 1.3 * tl, 183.8,
  );
  ctx.bezierCurveTo(
    79.0 - 1.7 * tl, 181.5 - 0.15 * tl,
    upperTipX, 179.5 - 0.35 * tl,
    upperTipX, 176.5 - upperTipLift,
  );
  ctx.bezierCurveTo(
    upperTipX, 173.5 - upperTipLift,
    78.8 - 1.8 * tl, 172.3 - 0.4 * tl,
    83.6 - 1.4 * tl, 172.8 - 0.2 * tl,
  );
  ctx.bezierCurveTo(
    87.5 - 1.2 * tl, 173.2,
    89.8 - 1.1 * tl, 174.3 + 0.3 * s,
    tailRootX, tailRootY,
  );
  ctx.closePath();
}

function drawFish(ctx: CanvasRenderingContext2D, fish: FishPose): void {
  const s = fish.squash;
  ctx.save();
  ctx.translate(0, staticArtworkOffsetY);
  ctx.fillStyle = fishBlue;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  traceFishBody(ctx, fish);
  ctx.fill();
  ctx.stroke();

  // 鱼鳃（顶端随鱼背下沉并向尾侧斜切）
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(141.3 - 2.0 * s, 148.2 + 1.5 * s);
  ctx.bezierCurveTo(
    140.2 - 1.3 * s, 157.0 + 0.8 * s,
    143.0 - 1.0 * s, 167.5 + 0.4 * s,
    148.3 - 0.8 * s, 175.8 + 0.2 * s,
  );
  ctx.stroke();

  // 胸鳍（随鱼身轻微左下移）
  const fx = -0.9 * s;
  const fy = 0.45 * s;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(137.5 + fx, 170.3 + fy);
  ctx.bezierCurveTo(
    131.0 + fx, 170.3 + fy,
    131.0 + fx, 176.3 + fy,
    137.5 + fx, 176.3 + fy,
  );
  ctx.stroke();

  // 鱼眼（深棕外圆 + 白色反光月牙，随鱼头轻微压缩位移）
  const eyeX = 155.1 - 0.72 * s;
  const eyeY = 156.5 + 0.25 * s;
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, 6.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, 3.4, -0.75 * Math.PI, 0.55 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function tracePawCurves(ctx: CanvasRenderingContext2D, pose: PatPose): void {
  const [
    c1x, c1y, c2x, c2y, p1x, p1y,
    c3x, c3y, c4x, c4y, p2x, p2y,
    c5x, c5y, c6x, c6y, p3x, p3y,
  ] = pose.pts;
  ctx.beginPath();
  ctx.moveTo(pose.p0x, pose.p0y);
  ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p1x, p1y);
  ctx.bezierCurveTo(c3x, c3y, c4x, c4y, p2x, p2y);
  ctx.bezierCurveTo(c5x, c5y, c6x, c6y, p3x, p3y);
}

function drawPattingPaw(
  ctx: CanvasRenderingContext2D,
  character: Character,
  pose: PatPose,
  underArcAlpha: number,
): void {
  const { p0x, cheekStep } = pose;
  ctx.save();
  ctx.fillStyle = furColors[character];
  tracePawCurves(ctx, pose);
  ctx.lineTo(Math.min(75.5, p0x - 0.5), underArcAlpha > 0.5 ? 170.0 : 165.0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 手臂前伸时顺延脸颊下边线衔接至肩部交点。
  if (p0x > 75.8) {
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(75.5, 162.5);
    ctx.lineTo(p0x + 1.0, 162.6);
    ctx.stroke();
  }
  // 前伸帧（f=2..7）肩折下方柔和短折痕。
  if (cheekStep > 0.02) {
    ctx.save();
    ctx.globalAlpha *= cheekStep;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(Math.max(75.0, p0x - 5.2), 164.4);
    ctx.lineTo(p0x - 0.2, 164.6);
    ctx.stroke();
    ctx.restore();
  }
  // 交接帧（f=8）脸颊下边线正下方极细微拱小圆弧。
  if (underArcAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha *= underArcAlpha;
    ctx.lineWidth = 2.2;
    ctx.stroke(cheekUnderArcPath);
    ctx.restore();
  }
  ctx.lineWidth = 4.3;
  tracePawCurves(ctx, pose);
  ctx.stroke();
  ctx.restore();
}

function drawHoldPaw(ctx: CanvasRenderingContext2D, character: Character): void {
  ctx.save();
  ctx.translate(0, holdPawOffsetY);
  ctx.fillStyle = furColors[character];
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fill(holdPawPath);
  ctx.stroke(holdPawPath);
  ctx.restore();
}

function drawFoot(
  ctx: CanvasRenderingContext2D,
  character: Character,
  fillPath: Path2D,
  strokePath: Path2D,
  yierPad: Path2D,
): void {
  ctx.fillStyle = furColors[character];
  ctx.fill(fillPath);
  if (character === '一二') {
    ctx.save();
    ctx.clip(fillPath);
    ctx.fillStyle = ink;
    ctx.fill(yierPad);
    ctx.restore();
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(strokePath);
}

function drawDeskGeometry(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = deskYellow;
  ctx.fill(deskFillPath);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.stroke(deskTopLine);
}

function drawMoyuLayer(
  ctx: CanvasRenderingContext2D,
  frame: MoyuTitleFrame,
  color: string,
  lineWidth: number,
  dotRadius: number,
): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke(frame.strokes);
  for (const [dx, dy] of frame.dots) {
    ctx.beginPath();
    ctx.arc(dx, dy, dotRadius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMoyuTitle(ctx: CanvasRenderingContext2D, opacity: number, variant: 0 | 1): void {
  if (opacity <= 0.01) return;
  const frame = moyuTitleFrames[variant];
  ctx.save();
  ctx.translate(fishingX, fishingY);
  ctx.scale(fishingScale, fishingScale);
  ctx.globalAlpha *= opacity;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 先绘柔和白边确保暗背景可读，再绘深棕手写字本体。
  drawMoyuLayer(ctx, frame, '#ffffff', 10.6, 5.7);
  drawMoyuLayer(ctx, frame, ink, 4.2, 2.7);
  ctx.restore();
}

export function drawFishingFrame(
  ctx: CanvasRenderingContext2D,
  character: Character,
  elapsedMs: number,
  titleOpacity: number,
): HeadHitArea {
  const { pose, fish, eyeOpen, titleVariant, underArcAlpha } = patPoseAt(elapsedMs);
  ctx.save();
  positionMirroredArtwork(ctx);
  const transform = ctx.getTransform();

  // 1. 身体躯干
  ctx.fillStyle = furColors[character];
  ctx.fill(torsoFillPath);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  ctx.stroke(torsoOutline);

  // 2. 头部（含耳朵、腮红、眨眼与小嘴）
  drawHead(ctx, character, eyeOpen);

  // 3. 黄色桌板 + 画面左脚
  drawDeskGeometry(ctx);
  drawFoot(ctx, character, rightFootFill, rightFootStroke, rightFootYierPad);

  // 4. 蓝色小鱼（随抚摸微形变）+ 远侧扶鱼爪 + 抚摸小爪 + 画面右脚
  drawFish(ctx, fish);
  drawHoldPaw(ctx, character);
  drawPattingPaw(ctx, character, pose, underArcAlpha);
  drawFoot(ctx, character, leftFootFill, leftFootStroke, leftFootYierPad);

  ctx.restore();

  // 5. 左侧竖排「摸鱼中…」双帧抖动童趣手写字（带白边）
  drawMoyuTitle(ctx, titleOpacity, titleVariant);
  return { path: head, transform };
}

export function clipAboveDesk(ctx: CanvasRenderingContext2D): void {
  const left = fishingY + 177 * fishingScale;
  const right = fishingY + 217 * fishingScale;
  ctx.beginPath();
  ctx.moveTo(0, -160);
  ctx.lineTo(600, -160);
  ctx.lineTo(600, right);
  ctx.lineTo(0, left);
  ctx.closePath();
  ctx.clip();
}

export function drawFishingDesk(ctx: CanvasRenderingContext2D, opacity: number): void {
  ctx.save();
  ctx.globalAlpha *= opacity;
  positionMirroredArtwork(ctx);
  drawDeskGeometry(ctx);
  ctx.restore();
}

export function drawScoopingFish(ctx: CanvasRenderingContext2D, character: Character, scoop: number): void {
  ctx.save();
  clipAboveDesk(ctx);
  positionMirroredArtwork(ctx, 70 * (1 - scoop));
  drawFish(ctx, fishKeyframes[fishingEntryFrame]);
  drawHoldPaw(ctx, character);
  drawPattingPaw(ctx, character, patKeyframes[fishingEntryFrame], 1);
  ctx.restore();
}

export function drawFishingFeet(ctx: CanvasRenderingContext2D, character: Character, contact: number): void {
  ctx.save();
  ctx.globalAlpha *= contact;
  positionMirroredArtwork(ctx, -4 * (1 - contact));
  drawFoot(ctx, character, leftFootFill, leftFootStroke, leftFootYierPad);
  drawFoot(ctx, character, rightFootFill, rightFootStroke, rightFootYierPad);
  ctx.restore();
}
