import { drawBearScene, drawSceneChair, drawWorkstation, scene, type Character, type HeadHitArea, type Workstation } from './bearScene';
import { clamp, smoothStep } from './drawUtils';
import { stretchFrameCount, type StretchArtwork } from './stretchMotion';
import type { ChairMotion } from './swivelChair';

const frames = new Image();
frames.src = new URL('./assets/stretch-frames.webp', import.meta.url).href;

const frameSize = 240;
const framesPerRow = 6;
const rowsPerCharacter = Math.ceil(stretchFrameCount / framesPerRow);
const artworkX = 147;
const artworkY = 59;
const artworkScale = 1.67;
const reachingHead = new Path2D('M 35 92 C 16 93 12 65 29 57 L 45 51 C 65 20 104 9 143 18 C 166 15 177 26 184 47 C 190 65 200 84 197 105 C 197 127 170 143 128 146 C 89 151 55 145 45 123 C 40 113 37 101 35 92 Z');
const restingHead = new Path2D('M 40 86 C 19 89 17 63 37 58 L 52 54 C 71 29 101 22 133 25 C 153 22 171 30 181 49 C 193 65 197 87 192 112 C 184 137 152 151 113 155 C 81 158 55 149 44 128 C 37 113 37 98 40 86 Z');
const identity = new DOMMatrix();
const stillRub = { x: 0, y: 0, amount: 0 };
const transitionLayer = document.createElement('canvas');
transitionLayer.width = scene.width;
transitionLayer.height = scene.height;
const transitionContext = transitionLayer.getContext('2d', { willReadFrequently: true })!;

// 交接帧只对齐两套原画的轮廓。播 GIF 时直接取图集中的原帧。
const rows = [0, 76, 108, 136, 175, 224, 253, 283, 313, 345, 382, 450];
const enterRows = {
  center: [0, 81, 112, 144, 158, 188, 211, 242, 291, 331, 382, 450],
  left: [0, 83, 119, 144, 160, 202, 222, 251, 298, 333, 382, 450],
  right: [0, 88, 156, 172, 183, 218, 242, 266, 303, 339, 382, 450],
};
const exitRows = {
  center: [0, 99, 130, 154, 190, 217, 241, 272, 303, 341, 382, 450],
  left: [0, 98, 128, 149, 188, 219, 239, 272, 299, 341, 382, 450],
  right: [0, 94, 152, 173, 189, 230, 253, 282, 309, 344, 382, 450],
};

export function stretchFramesReady(): boolean {
  return frames.complete && frames.naturalWidth > 0;
}

function drawArtwork(ctx: CanvasRenderingContext2D, character: Character, frame: number): HeadHitArea {
  const column = frame % framesPerRow;
  const row = Math.floor(frame / framesPerRow) + (character === '布布' ? rowsPerCharacter : 0);
  ctx.save();
  ctx.translate(artworkX + frameSize * artworkScale, artworkY);
  ctx.scale(-artworkScale, artworkScale);
  ctx.drawImage(frames, column * frameSize, row * frameSize, frameSize, frameSize, 0, 0, frameSize, frameSize);
  const transform = ctx.getTransform();
  ctx.restore();
  return { path: frame < 12 ? reachingHead : restingHead, transform };
}

function alignTransition(ctx: CanvasRenderingContext2D, handoff: number, returning: boolean, showingArtwork: boolean): void {
  const leftEdge = 95;
  const width = 430;
  const height = rows[rows.length - 1];
  const stride = 4 * width;
  const source = ctx.getImageData(leftEdge, 0, width, height).data;
  const output = ctx.createImageData(width, height);
  const guide = returning ? exitRows : enterRows;
  const artworkRows = new Float64Array(rows.length);
  const targetRows = new Float64Array(rows.length);
  const sourceRows = showingArtwork ? artworkRows : rows;
  for (let column = 0; column < width; column++) {
    const x = leftEdge + column;
    const left = smoothStep((268 - x) / 67);
    const right = smoothStep((x - 376) / 58);
    for (let index = 0; index < rows.length; index++) {
      artworkRows[index] = guide.center[index] * (1 - left - right) + guide.left[index] * left + guide.right[index] * right;
      targetRows[index] = rows[index] * (1 - handoff) + artworkRows[index] * handoff;
    }
    for (let index = 1; index < rows.length; index++) {
      const top = targetRows[index - 1];
      const bottom = targetRows[index];
      const end = Math.min(height - 1, Math.ceil(bottom));
      for (let y = Math.ceil(top); y < end; y++) {
        const ratio = (y - top) / (bottom - top);
        const sourceY = sourceRows[index - 1] + ratio * (sourceRows[index] - sourceRows[index - 1]);
        const firstRow = Math.floor(sourceY);
        const input = firstRow * stride + column * 4;
        const share = sourceY - firstRow;
        const firstAlpha = (1 - share) * source[input + 3];
        const secondAlpha = share * source[input + stride + 3];
        const alpha = firstAlpha + secondAlpha;
        if (alpha === 0) continue;
        const target = y * stride + column * 4;
        output.data[target + 3] = alpha;
        for (let channel = 0; channel < 3; channel++) {
          output.data[target + channel] = (firstAlpha * source[input + channel]
            + secondAlpha * source[input + stride + channel]) / alpha;
        }
      }
    }
  }
  ctx.putImageData(output, leftEdge, 0);
}

function drawTransition(
  ctx: CanvasRenderingContext2D, workstation: Workstation, character: Character,
  artwork: StretchArtwork, chair: ChairMotion,
): HeadHitArea {
  const { frame, progress, returning } = artwork;
  const handoff = returning ? smoothStep((progress - 0.30) / 0.27) : smoothStep((progress - 0.42) / 0.21);
  const showingArtwork = handoff >= 0.5;
  const pivotX = 312;
  const pivotY = 210;
  const layer = transitionContext;
  layer.clearRect(0, 0, scene.width, scene.height);
  layer.save();
  let hit: HeadHitArea;
  if (showingArtwork) {
    const motion = returning ? clamp((1 - progress) / 0.55) : 1 - smoothStep((progress - 0.43) / 0.57);
    layer.translate(pivotX - (returning ? 23 : 16) * motion, pivotY + 4 * motion);
    layer.rotate((returning ? -0.05 : -0.055) * motion);
    layer.translate(-pivotX, -pivotY);
    hit = drawArtwork(layer, character, frame);
  } else {
    const motion = smoothStep(progress / 0.58);
    const scale = 1 - (returning ? 0.12 : 0.075) * motion;
    layer.translate(pivotX + (returning ? 33 : 24) * motion, pivotY - 6 * motion);
    layer.rotate((returning ? 0.09 : 0.15) * motion);
    layer.scale(scale, scale);
    layer.translate(-pivotX, -pivotY);
    hit = drawBearScene(layer, null, null, workstation, character, 'left', stillRub, null,
      { ...chair, camera: identity }, 1, null, true);
  }
  layer.restore();
  if (handoff > 0 && handoff < 1) alignTransition(layer, handoff, returning, showingArtwork);
  ctx.drawImage(transitionLayer, 0, 0);
  return { path: hit.path, transform: ctx.getTransform().multiply(hit.transform) };
}

export function drawStretchFrame(
  ctx: CanvasRenderingContext2D, workstation: Workstation, character: Character,
  artwork: StretchArtwork, chair: ChairMotion,
): HeadHitArea {
  drawSceneChair(ctx, character, chair);
  ctx.save();
  const { a, b, c, d, e, f } = chair.camera;
  ctx.transform(a, b, c, d, e, f);
  const hit = artwork.progress < 1 ? drawTransition(ctx, workstation, character, artwork, chair)
    : drawArtwork(ctx, character, artwork.frame);
  ctx.restore();
  drawWorkstation(ctx, workstation, character);
  return hit;
}
