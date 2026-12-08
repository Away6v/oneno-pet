import { smoothStep } from './drawUtils';

export const makeupReturnMs = 2_730;
export const makeupDurationMs = 3_560;

// 图集中每张画面只保存一次，收尾停顿复用第一帧。
const frameStarts = [
  0, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300,
  320, 340, 360, 380, 400, 420, 440, 460, 480, 500, 520, 540, 560, 580,
  600, 620, 640, 660, 680, 700,
  720, 740, 760, 780, 840, 900, 960, 1020, 1110, 1200, 1290, 1380, 1470, 1560,
  1650, 1740, 1830, 1920, 2010, 2100, 2190, 2280, 2370, 2460, 2550, 2640,
  2750, 2770, 2790, 2810, 2830, 2840, 2860, 2880, 2900, 2920, 2940, 2960, 2980, 3000,
  3020, 3040, 3060, 3080, 3100, 3120, 3140, 3160, 3180, 3200, 3220, 3240, 3260, 3280,
  3300, 3320, 3340, 3360, 3380, 3400, 3420, 3440, 3460, 3480,
] as const;
const restStart = frameStarts[frameStarts.length - 1];
const makeupEnterMs = 720;
const stillPoseMs = 1_110;
const exitBlendMs = 100;
const exitSpeed = 1.75;

export interface MakeupPose {
  elapsedMs: number;
  returnBlend?: number;
}

function nextFrameIndex(elapsedMs: number): number {
  const index = frameStarts.findIndex(start => start > elapsedMs);
  return index < 0 ? frameStarts.length : index;
}

export function makeupTileAt(elapsedMs: number): number {
  return elapsedMs >= restStart ? 0 : Math.max(0, nextFrameIndex(elapsedMs) - 1);
}

export function makeupNextFrameIn(elapsedMs: number): number {
  return (frameStarts[nextFrameIndex(elapsedMs)] ?? makeupDurationMs) - elapsedMs;
}

export function makeupPoseAt(elapsedMs: number, reducedMotion: boolean): MakeupPose | null {
  if (elapsedMs >= makeupDurationMs) return null;
  return { elapsedMs: reducedMotion ? stillPoseMs : Math.max(0, elapsedMs) };
}

export function makeupExitPoseAt(from: MakeupPose, elapsedMs: number): MakeupPose | null {
  const played = from.elapsedMs;
  if (played < makeupEnterMs) {
    const rewind = played - elapsedMs * exitSpeed;
    return rewind >= frameStarts[1] ? { elapsedMs: rewind } : null;
  }
  if (played < makeupReturnMs && elapsedMs < exitBlendMs) {
    return { elapsedMs: played, returnBlend: smoothStep(elapsedMs / exitBlendMs) };
  }
  const returning = played >= makeupReturnMs
    ? played + elapsedMs * exitSpeed
    : makeupReturnMs + (elapsedMs - exitBlendMs) * exitSpeed;
  return returning < restStart ? { elapsedMs: returning } : null;
}
