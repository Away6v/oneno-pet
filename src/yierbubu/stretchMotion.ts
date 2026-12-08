import type { Character } from './bearScene';
import { clamp } from './drawUtils';
import { fishingChairMotion, fishingEnterMs } from './fishingChairMotion';

// 沿用摸鱼推椅的首段，在抬脚前接上伸懒腰。
const retreatAmount = 0.31;
const retreatMs = Math.ceil(fishingEnterMs * retreatAmount);
const settleMs = 100;
const enterMs = 420;
const releaseMs = 360;

export const stretchEnterMs = retreatMs + settleMs + enterMs;
export const stretchFrameCount = 29;
const lastFrame = stretchFrameCount - 1;
const frameMs: Record<Character, number> = { 一二: 90, 布布: 100 };
const clipMs: Record<Character, number> = {
  一二: lastFrame * frameMs.一二 + 360,
  布布: stretchFrameCount * frameMs.布布,
};
const rollForwardAt = stretchEnterMs + Math.max(clipMs.一二, clipMs.布布) + 160;
export const stretchDurationMs = rollForwardAt + retreatMs;

export interface StretchArtwork {
  frame: number;
  progress: number;
  returning: boolean;
}

export interface StretchPose {
  chairMs: number;
  artwork?: StretchArtwork;
}

export function stretchChairMotion(chairMs: number) {
  return fishingChairMotion(clamp(chairMs / fishingEnterMs, 0, retreatAmount));
}

function frameAt(character: Character, elapsedMs: number): number {
  return clamp(Math.floor(elapsedMs / frameMs[character]), 0, lastFrame);
}

export function stretchPoseAt(character: Character, elapsedMs: number, reducedMotion: boolean): StretchPose {
  if (reducedMotion) {
    return { chairMs: retreatMs, artwork: { frame: frameAt(character, 360), progress: 1, returning: false } };
  }

  const clipElapsedMs = elapsedMs - stretchEnterMs;
  if (clipElapsedMs <= -enterMs) return { chairMs: clamp(elapsedMs, 0, retreatMs) };
  if (clipElapsedMs < clipMs[character]) {
    return {
      chairMs: retreatMs,
      artwork: {
        frame: frameAt(character, clipElapsedMs),
        progress: clamp(1 + clipElapsedMs / enterMs),
        returning: false,
      },
    };
  }

  const chairMs = clamp(rollForwardAt + retreatMs - elapsedMs, 0, retreatMs);
  const progress = 1 - clamp((clipElapsedMs - clipMs[character]) / releaseMs);
  return progress > 0 ? { chairMs, artwork: { frame: lastFrame, progress, returning: true } } : { chairMs };
}

export function stretchExitPoseAt(from: StretchPose, elapsedMs: number): StretchPose | null {
  const { artwork } = from;
  // 输入打断时从当前坐姿折返，并让椅子在收爪期间开始滑回。
  const delay = artwork && !artwork.returning ? 60 : 0;
  const chairMs = Math.max(0, from.chairMs - Math.max(0, elapsedMs - delay));
  if (artwork) {
    const progress = artwork.progress - elapsedMs / releaseMs;
    if (progress > 0) {
      return { chairMs, artwork: { frame: artwork.frame, progress, returning: artwork.returning || artwork.progress === 1 } };
    }
  }
  return chairMs > 0 ? { chairMs } : null;
}
