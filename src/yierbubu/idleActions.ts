import type { Character } from './bearScene';
import {
  bell, clamp, easeInCubic, easeInOutCubic, easeOutBack, easeOutCubic, mix, oval, plateau, smoothStep,
} from './drawUtils';
import { clipAboveKeyboard } from './keyboard';
import { stretchEnterMs, stretchExitPoseAt, stretchPoseAt, type StretchPose } from './stretchMotion';
import { whistleEnterMs, whistleExitPoseAt, whistlePoseAt, type WhistlePose } from './whistle';
import { makeupExitPoseAt, makeupPoseAt, type MakeupPose } from './makeupMotion';
import { nosePickExitPoseAt, nosePickPoseAt, type NosePickPose } from './nosePick';

type DeskIdleKind = DeskIdlePose['kind'];
export type IdleKind = 'fishing' | DeskIdleKind;

export const idleDelayMs = 2 * 60_000;
export const deepSleepIdleMs = 8 * 60_000;
export const deskIdleFrameMs = 33;
export const shortIdleMinMs = 25_000;
export const shortIdleMaxMs = 45_000;
export const shortIdleTriggerChance = 0.35;
export const shortIdleCooldownMs = 3 * 60_000;

const phoneEnterMs = 1_650;
const phoneExitMs = 650;
const teaEnterMs = 1_250;
const teaCycleMs = 5_350;
const teaExitMs = 850;
const bobaEnterMs = 1_150;
const bobaCycleMs = 1_080;
const bobaCycles = 5;
const bobaExitMs = 800;
const sleepEnterMs = 2_300;
const sleepExitMs = 950;

export const teaDurationMs = teaEnterMs + teaCycleMs;
export const bobaDurationMs = bobaEnterMs + bobaCycleMs * bobaCycles;

export const deskIdleEnterMs: Record<DeskIdleKind, number> = {
  phone: phoneEnterMs,
  tea: teaEnterMs,
  boba: bobaEnterMs,
  stretch: stretchEnterMs,
  whistle: whistleEnterMs,
  makeup: 0, // 补妆按图集的帧时间推进。
  nosePick: 0, // 抠鼻子由短待机定时器采样。
  sleep: sleepEnterMs,
};

export function isLateNight(now = new Date()): boolean {
  const hour = now.getHours();
  return hour >= 23 || hour < 5;
}

interface PhonePose {
  hunch: number;
  headExtraX: number;
  headExtraY: number;
  headExtraRot: number;
  headSquash: number;
  phoneLift: number;
  phoneTiltExtra: number;
  pawBlend: number;
  gazeX: number;
  gazeY: number;
  browAlpha: number;
  sweatBeat: number;
  sweatOpacity: number;
  shockAlpha: number;
  thumbShift: number;
}

interface SleepPose {
  sleepPose: number;
  pawFold: number;
  headDx: number;
  headDy: number;
  headRot: number;
  headSquashX: number;
  headSquashY: number;
  eyeOpen: number;
  sleepMouth: number;
  mouthScale: number;
  gazeY: number;
  zzzTime: number;
  zzzFade: number;
  shockAlpha: number;
}

interface TeaPose {
  armReach: number;
  mugLift: number;
  sip: number;
  headDx: number;
  headDy: number;
  headRot: number;
  eyeDash: number;
  mouthMode: 'smile' | 'blow' | 'happy';
  mouthBlend: number;
  mistAlpha: number;
  mistPhase: number;
  breathPuff: number;
}

interface BobaPose {
  armReach: number;
  cupLift: number;
  suck: number;
  blink: number;
  mouthLatch: number;
  headDx: number;
  headDy: number;
  headRot: number;
  headSquashX: number;
  headSquashY: number;
  slosh: number;
  pearlFloat: number;
  textAlpha: number;
  textScale: number;
  textStep: number;
}

export type BearIdlePose =
  | { kind: 'phone'; pose: PhonePose }
  | { kind: 'tea'; pose: TeaPose }
  | { kind: 'boba'; pose: BobaPose }
  | { kind: 'whistle'; pose: WhistlePose }
  | { kind: 'nosePick'; pose: NosePickPose }
  | { kind: 'sleep'; pose: SleepPose };

export type DeskIdlePose = BearIdlePose
  | { kind: 'stretch'; pose: StretchPose }
  | { kind: 'makeup'; pose: MakeupPose };

const ink = '#48241c';
const outlineWidth = 3.6;
const furColors: Record<Character, string> = {
  一二: '#fffefd',
  布布: '#e4ad92',
};

const sleepMouthFill = new Path2D('M -7.5 -1.2 C -9.2 3.2 -5.2 6.5 -0.8 5.2 C 0.2 4.9 0.8 4.9 1.6 5.2 C 5.8 6.4 9.2 3.0 7.5 -1.4 C 6.2 -4.2 2.4 -3.2 0 -2.4 C -2.4 -3.2 -6.2 -4.0 -7.5 -1.2 Z');
const sleepMouthStroke = new Path2D('M -1.5 5.4 C -5.8 6.4 -9.2 3.2 -7.5 -1.2 C -6.2 -4.0 -2.4 -3.2 0 -2.4 C 2.4 -3.2 6.2 -4.2 7.5 -1.4 C 9.2 3.0 5.8 6.4 1.6 5.2');
const teaBlowMouth = new Path2D('M 111 108.5 C 106 108 105 112.5 108.8 114 C 105.2 115.4 106.4 120 111 119.5');
const teaHappyMouthFill = new Path2D('M 105.5 112.8 C 105 123.5 117 123.5 116.5 112.8 C 114.3 115 112.3 114 111 111.5 C 109.7 114 107.7 115 105.5 112.8 Z');
const teaHappyMouthStroke = new Path2D('M 103.5 110.8 C 105.3 114.6 109 114.6 111 111.2 C 113 114.6 116.7 114.6 118.5 110.8 M 105.7 113.5 C 105.3 123.5 116.7 123.5 116.3 113.5');
const breathCloud = new Path2D('M -7 2 C -10 2 -10 -4 -5 -4 C -4 -9 4 -9 5 -4 C 10 -4 10 2 6 3 C 4 6 -4 6 -7 2 Z');
const rightForearmFill = new Path2D(`
  M 159 152
  C 163 156 164 166 162 174
  L 142 174
  C 122 170 103 170 96.5 165.5
  C 90.5 161.5 92.5 152.5 103 151.5
  C 114 150.5 126 153 138 155
  C 146 156 153 154.5 159 152 Z
`);
const rightForearmStroke = new Path2D(`
  M 136 154.8
  C 124 152.5 113 150.5 103 151.5
  C 92.5 152.5 90.5 161.5 96.5 165.5
  C 103 170 122 170 144 170
`);

function phonePoseAt(elapsedMs: number, reducedMotion: boolean): PhonePose {
  if (reducedMotion) {
    return {
      hunch: 1,
      headExtraX: 0,
      headExtraY: 0,
      headExtraRot: 0,
      headSquash: 0,
      phoneLift: 1,
      phoneTiltExtra: 0,
      pawBlend: 1,
      gazeX: -1.4,
      gazeY: 5.2,
      browAlpha: 1,
      sweatBeat: 1,
      sweatOpacity: 1,
      shockAlpha: 0,
      thumbShift: 0,
    };
  }

  if (elapsedMs < phoneEnterMs) {
    const p = clamp(elapsedMs / phoneEnterMs, 0, 1);
    const peekL = bell(p, 0.02, 0.14, 0.27);
    const peekR = bell(p, 0.24, 0.36, 0.50);
    const lookScan = -peekL + peekR * 1.1;

    const hunch = smoothStep((p - 0.46) / 0.44);
    const pawBlend = smoothStep((p - 0.50) / 0.24);
    const phoneLift = easeOutCubic((p - 0.54) / 0.42);
    const downGaze = smoothStep((p - 0.48) / 0.34);

    return {
      hunch,
      headExtraX: lookScan * 3.8,
      headExtraY: -1.2 * (peekL + peekR),
      headExtraRot: lookScan * 0.042,
      headSquash: 0,
      phoneLift,
      phoneTiltExtra: -0.09 * (1 - phoneLift),
      pawBlend,
      gazeX: lookScan * 6.8 + downGaze * -1.4,
      gazeY: -1.2 * (peekL + peekR) + downGaze * 5.2,
      browAlpha: 0,
      sweatBeat: 0,
      sweatOpacity: smoothStep((p - 0.84) / 0.16),
      shockAlpha: 0,
      thumbShift: 0,
    };
  }

  const loopMs = (elapsedMs - phoneEnterMs) % 3_500;
  const breath = Math.sin((elapsedMs - phoneEnterMs) * 0.0032);
  // 每隔一小段偷偷抬眼放风，确认安全再低头继续看。
  const checkUp = bell(loopMs, 1_620, 1_980, 2_450);
  const swipe = bell(loopMs % 1_400, 350, 620, 920) * (1 - checkUp);

  let sweatBeat = 0;
  let browAlpha = 0;
  if (loopMs < 600) {
    sweatBeat = 0;
    browAlpha = 0;
  } else if (loopMs < 1_200) {
    sweatBeat = 1;
    browAlpha = smoothStep((loopMs - 600) / 140);
  } else if (loopMs < 1_620) {
    sweatBeat = 2;
    browAlpha = 1;
  } else if (loopMs < 2_450) {
    sweatBeat = 2;
    browAlpha = 1 - checkUp;
  } else {
    sweatBeat = loopMs < 2_950 ? 1 : 2;
    browAlpha = smoothStep((loopMs - 2_420) / 180);
  }

  return {
    hunch: 1 - 0.34 * checkUp + 0.04 * breath,
    headExtraX: 2.2 * checkUp,
    headExtraY: -1.8 * checkUp + 0.45 * breath,
    headExtraRot: 0.025 * checkUp,
    headSquash: 0,
    phoneLift: 1 - 0.16 * checkUp,
    phoneTiltExtra: 0.03 * checkUp,
    pawBlend: 1,
    gazeX: mix(-1.4, 5.2, checkUp),
    gazeY: mix(5.2, -3.4, checkUp) + 0.25 * breath,
    browAlpha,
    sweatBeat,
    sweatOpacity: 1,
    shockAlpha: 0,
    thumbShift: swipe * 2.2,
  };
}

function phoneExitPoseAt(exitElapsedMs: number, from: PhonePose): PhonePose | null {
  const caught = from.phoneLift > 0.2;
  const duration = caught ? phoneExitMs : 260;
  if (exitElapsedMs >= duration) return null;

  const p = clamp(exitElapsedMs / duration, 0, 1);
  if (!caught) {
    const keep = 1 - smoothStep(p);
    return {
      hunch: from.hunch * keep,
      headExtraX: from.headExtraX * keep,
      headExtraY: from.headExtraY * keep,
      headExtraRot: from.headExtraRot * keep,
      headSquash: 0,
      phoneLift: from.phoneLift * keep,
      phoneTiltExtra: from.phoneTiltExtra * keep,
      pawBlend: from.pawBlend * keep,
      gazeX: from.gazeX * keep,
      gazeY: from.gazeY * keep,
      browAlpha: from.browAlpha * keep,
      sweatBeat: from.sweatBeat,
      sweatOpacity: from.sweatOpacity * keep,
      shockAlpha: 0,
      thumbShift: 0,
    };
  }

  const jolt = bell(p, 0, 0.11, 0.32);
  const shockAlpha = bell(p, 0, 0.08, 0.28);
  const hideP = clamp((p - 0.04) / 0.40, 0, 1);
  const hideFactor = 1 - easeInCubic(hideP);
  const uprightFactor = 1 - easeOutCubic(clamp((p - 0.05) / 0.42, 0, 1));
  const pawFactor = 1 - smoothStep((p - 0.34) / 0.24);
  const innocentLook = bell(p, 0.46, 0.68, 0.96);
  const downFade = 1 - smoothStep(p / 0.18);

  return {
    hunch: from.hunch * uprightFactor,
    headExtraX: from.headExtraX * uprightFactor + 1.2 * innocentLook,
    headExtraY: from.headExtraY * uprightFactor - 4.4 * jolt,
    headExtraRot: from.headExtraRot * uprightFactor - 0.02 * jolt + 0.018 * innocentLook,
    headSquash: 0.028 * jolt,
    phoneLift: from.phoneLift * hideFactor,
    phoneTiltExtra: from.phoneTiltExtra * hideFactor + 0.22 * easeInCubic(hideP),
    pawBlend: from.pawBlend * pawFactor,
    gazeX: from.gazeX * downFade + 4.4 * innocentLook,
    gazeY: from.gazeY * downFade - 1.2 * innocentLook,
    browAlpha: from.browAlpha * (1 - smoothStep(p / 0.08)),
    sweatBeat: from.sweatBeat,
    sweatOpacity: from.sweatOpacity * (1 - smoothStep((p - 0.06) / 0.28)),
    shockAlpha,
    thumbShift: 0,
  };
}

function sleepPoseAt(elapsedMs: number, reducedMotion: boolean): SleepPose {
  if (reducedMotion) {
    return {
      sleepPose: 1,
      pawFold: 1,
      headDx: -2.5,
      headDy: 7.2,
      headRot: -0.14,
      headSquashX: 1.01,
      headSquashY: 0.99,
      eyeOpen: 0,
      sleepMouth: 1,
      mouthScale: 1,
      gazeY: 4,
      zzzTime: 600,
      zzzFade: 1,
      shockAlpha: 0,
    };
  }

  if (elapsedMs < sleepEnterMs) {
    const p = clamp(elapsedMs / sleepEnterMs, 0, 1);
    const nod1 = bell(p, 0.04, 0.28, 0.45);
    const settle = easeInOutCubic((p - 0.44) / 0.48);
    const cushion = bell(p, 0.78, 0.89, 1);

    let eyeOpen = 1;
    if (p < 0.30) {
      eyeOpen = 1 - 0.88 * smoothStep(p / 0.28);
    } else if (p < 0.45) {
      eyeOpen = mix(0.12, 0.62, smoothStep((p - 0.30) / 0.12));
    } else {
      eyeOpen = mix(0.62, 0, smoothStep((p - 0.45) / 0.26));
    }

    const pawFold = smoothStep((p - 0.38) / 0.38);
    const zzzFade = smoothStep((p - 0.86) / 0.14);

    return {
      sleepPose: settle,
      pawFold,
      headDx: -1.8 * nod1 - 2.5 * settle,
      headDy: 4.6 * nod1 + 7.2 * settle + 1.4 * cushion,
      headRot: -0.06 * nod1 - 0.14 * settle,
      headSquashX: 1 + 0.028 * cushion + 0.012 * settle,
      headSquashY: 1 - 0.032 * cushion - 0.014 * settle,
      eyeOpen,
      sleepMouth: smoothStep((p - 0.74) / 0.22),
      mouthScale: 0.92 + 0.08 * cushion,
      gazeY: 3.5 * nod1 + 4 * settle,
      zzzTime: zzzFade > 0 ? (p - 0.86) * sleepEnterMs : -1,
      zzzFade,
      shockAlpha: 0,
    };
  }

  const loopMs = elapsedMs - sleepEnterMs;
  const breath = Math.sin(loopMs * 0.0042 - Math.PI / 2);
  const inhale = (breath + 1) * 0.5;

  return {
    sleepPose: 1,
    pawFold: 1,
    headDx: -2.5,
    headDy: 7.2 - 1.4 * inhale,
    headRot: -0.14 + 0.013 * inhale,
    headSquashX: 1.018 - 0.016 * inhale,
    headSquashY: 0.98 + 0.02 * inhale,
    eyeOpen: 0,
    sleepMouth: 1,
    mouthScale: 0.88 + 0.22 * inhale,
    gazeY: 4,
    zzzTime: loopMs + 320,
    zzzFade: 1,
    shockAlpha: 0,
  };
}

function sleepExitPoseAt(exitElapsedMs: number, from: SleepPose): SleepPose | null {
  const asleep = from.sleepPose > 0.35;
  const duration = asleep ? sleepExitMs : 320;
  if (exitElapsedMs >= duration) return null;

  const p = clamp(exitElapsedMs / duration, 0, 1);
  if (!asleep) {
    const keep = 1 - smoothStep(p);
    return {
      sleepPose: from.sleepPose * keep,
      pawFold: from.pawFold * keep,
      headDx: from.headDx * keep,
      headDy: from.headDy * keep,
      headRot: from.headRot * keep,
      headSquashX: mix(1, from.headSquashX, keep),
      headSquashY: mix(1, from.headSquashY, keep),
      eyeOpen: mix(1, from.eyeOpen, keep),
      sleepMouth: from.sleepMouth * keep,
      mouthScale: 1,
      gazeY: from.gazeY * keep,
      zzzTime: from.zzzTime < 0 ? -1 : from.zzzTime + exitElapsedMs,
      zzzFade: from.zzzFade * keep,
      shockAlpha: 0,
    };
  }

  const popUp = easeOutCubic(p / 0.34);
  const keep = 1 - popUp;
  const jolt = bell(p, 0.04, 0.17, 0.38);
  const shockAlpha = bell(p, 0, 0.08, 0.26);
  const pawFold = from.pawFold * (1 - smoothStep((p - 0.06) / 0.44));
  const shakeEnv = bell(p, 0.42, 0.62, 0.86);
  const shakeWave = Math.sin((p - 0.42) * Math.PI * 5.2) * shakeEnv;
  const awakeOpen = mix(from.eyeOpen, 1, smoothStep((p - 0.05) / 0.16));
  const drowsyBlink = bell(p, 0.52, 0.61, 0.72);

  return {
    sleepPose: from.sleepPose * keep,
    pawFold,
    headDx: from.headDx * keep + 2.4 * shakeWave,
    headDy: from.headDy * keep - 3.8 * jolt,
    headRot: from.headRot * keep + 0.048 * shakeWave,
    headSquashX: mix(from.headSquashX, 1, popUp) - 0.025 * jolt,
    headSquashY: mix(from.headSquashY, 1, popUp) + 0.032 * jolt,
    eyeOpen: clamp(awakeOpen * (1 - 0.92 * drowsyBlink), 0, 1),
    sleepMouth: from.sleepMouth * (1 - smoothStep(p / 0.12)),
    mouthScale: 1,
    gazeY: from.gazeY * keep,
    zzzTime: from.zzzTime < 0 ? -1 : from.zzzTime + exitElapsedMs,
    zzzFade: from.zzzFade * (1 - smoothStep(p / 0.18)),
    shockAlpha,
  };
}

function teaPoseAt(elapsedMs: number, reducedMotion: boolean): TeaPose {
  if (reducedMotion) {
    return {
      armReach: 1,
      mugLift: 1,
      sip: 0,
      headDx: 0,
      headDy: 1.5,
      headRot: 0,
      eyeDash: 1,
      mouthMode: 'happy',
      mouthBlend: 1,
      mistAlpha: 0,
      mistPhase: 0,
      breathPuff: 0,
    };
  }

  if (elapsedMs < teaEnterMs) {
    const p = clamp(elapsedMs / teaEnterMs, 0, 1);
    const armReach = easeInOutCubic(p / 0.85);
    const mugLift = easeOutCubic((p - 0.14) / 0.82);
    const eyeDash = smoothStep((p - 0.56) / 0.38);

    return {
      armReach,
      mugLift,
      sip: 0,
      headDx: -1 * armReach * (1 - mugLift),
      headDy: 2 * armReach - 0.5 * mugLift,
      headRot: -0.015 * armReach * (1 - mugLift),
      eyeDash,
      mouthMode: 'smile',
      mouthBlend: 0,
      mistAlpha: 0,
      mistPhase: 0,
      breathPuff: 0,
    };
  }

  // 还原 671.gif 节奏：微微摇头吹热气（2.15s）-> 仰杯咕嘟喝（1.7s）-> 满足吐气（1.5s）。
  const loopMs = (elapsedMs - teaEnterMs) % teaCycleMs;
  const blowBlend = plateau(loopMs, 40, 160, 1_980, 2_130);
  const swayEnv = plateau(loopMs, 80, 280, 1_850, 2_100);
  const swayWave = Math.sin((loopMs - 120) * 0.0056);
  const puffPulse = Math.sin((loopMs - 120) * 0.0062) * 0.5 + 0.5;

  let mistAlpha = 0;
  let mistPhase = 0;
  if (loopMs >= 120 && loopMs < 1_080) {
    mistAlpha = plateau(loopMs, 120, 280, 820, 1_080);
    mistPhase = (loopMs - 120) / 960;
  } else if (loopMs >= 1_080 && loopMs < 2_080) {
    mistAlpha = plateau(loopMs, 1_080, 1_240, 1_820, 2_080);
    mistPhase = (loopMs - 1_080) / 1_000;
  }

  const sip = plateau(loopMs, 2_150, 2_430, 3_570, 3_850);
  const happyBlend = plateau(loopMs, 3_820, 3_980, 5_150, 5_320);
  const breathPuff = loopMs > 4_020 && loopMs < 5_200 ? (loopMs - 4_020) / 1_180 : 0;
  const happyBounce = plateau(loopMs, 3_840, 3_980, 4_050, 4_280);

  let mouthMode: TeaPose['mouthMode'] = 'blow';
  let mouthBlend = blowBlend;
  if (loopMs >= 2_150 && loopMs < 3_850) {
    mouthMode = 'smile';
    mouthBlend = 0;
  } else if (loopMs >= 3_850) {
    mouthMode = 'happy';
    mouthBlend = happyBlend;
  }

  return {
    armReach: 1,
    mugLift: 1,
    sip,
    headDx: swayEnv * swayWave * 2.2 + 2.5 * sip,
    headDy: 1.5 + 1.4 * blowBlend + 0.7 * puffPulse * swayEnv - 2.2 * sip - 2.2 * happyBounce,
    headRot: swayEnv * swayWave * 0.042 + 0.105 * sip - 0.025 * happyBounce,
    eyeDash: 1,
    mouthMode,
    mouthBlend,
    mistAlpha,
    mistPhase,
    breathPuff,
  };
}

function teaExitPoseAt(exitElapsedMs: number, from: TeaPose): TeaPose | null {
  const lifted = from.mugLift > 0.12;
  const duration = lifted ? teaExitMs : 280;
  if (exitElapsedMs >= duration) return null;

  const p = clamp(exitElapsedMs / duration, 0, 1);
  if (!lifted) {
    const keep = 1 - smoothStep(p);
    return {
      armReach: from.armReach * keep,
      mugLift: from.mugLift * keep,
      sip: 0,
      headDx: from.headDx * keep,
      headDy: from.headDy * keep,
      headRot: from.headRot * keep,
      eyeDash: from.eyeDash * keep,
      mouthMode: 'smile',
      mouthBlend: 0,
      mistAlpha: 0,
      mistPhase: 0,
      breathPuff: 0,
    };
  }

  const sipFade = 1 - smoothStep(p / 0.34);
  const mugLift = from.mugLift * (1 - easeInOutCubic((p - 0.04) / 0.78));
  const armReach = from.armReach * (1 - easeInOutCubic((p - 0.12) / 0.86));
  const headKeep = 1 - smoothStep(p / 0.55);

  return {
    armReach,
    mugLift,
    sip: from.sip * sipFade,
    headDx: from.headDx * headKeep,
    headDy: from.headDy * headKeep,
    headRot: from.headRot * headKeep,
    eyeDash: from.eyeDash * (1 - smoothStep(p / 0.36)),
    mouthMode: from.mouthMode,
    mouthBlend: from.mouthBlend * (1 - smoothStep(p / 0.18)),
    mistAlpha: from.mistAlpha * (1 - smoothStep(p / 0.22)),
    mistPhase: from.mistPhase,
    breathPuff: 0,
  };
}

function bobaPoseAt(elapsedMs: number, reducedMotion: boolean): BobaPose {
  if (reducedMotion) {
    return {
      armReach: 1,
      cupLift: 1,
      suck: 0.5,
      blink: 0,
      mouthLatch: 1,
      headDx: 0,
      headDy: 0.5,
      headRot: -0.01,
      headSquashX: 0.99,
      headSquashY: 1.01,
      slosh: 0,
      pearlFloat: 0,
      textAlpha: 1,
      textScale: 1,
      textStep: 0,
    };
  }

  if (elapsedMs < bobaEnterMs) {
    const p = elapsedMs / bobaEnterMs;
    const armReach = easeInOutCubic(p / 0.78);
    const cupLift = easeOutCubic((p - 0.12) / 0.76);
    const mouthLatch = smoothStep((p - 0.72) / 0.24);
    const textAlpha = smoothStep((p - 0.80) / 0.20);
    const textScale = easeOutBack((p - 0.80) / 0.20, 1.8);

    return {
      armReach,
      cupLift,
      suck: 0,
      blink: 0,
      mouthLatch,
      headDx: -0.6 * armReach * (1 - cupLift),
      headDy: 1.4 * cupLift,
      headRot: -0.015 * cupLift,
      headSquashX: 1,
      headSquashY: 1,
      slosh: 0,
      pearlFloat: 0,
      textAlpha,
      textScale,
      textStep: 0,
    };
  }

  // 还原 675.gif 节奏：12 帧 × 90ms = 1080ms 一轮（每 360ms 吸一口，第 3 口顶点快速眨眼）。
  const activeMs = elapsedMs - bobaEnterMs;
  const loopMs = activeMs % bobaCycleMs;
  const suckPhase = (loopMs % 360) / 360;
  const suck = 0.5 - 0.5 * Math.cos(suckPhase * Math.PI * 2);
  const blink = plateau(loopMs, 840, 875, 955, 995);
  const textStep = Math.floor((activeMs + 90) / 180) % 2;

  return {
    armReach: 1,
    cupLift: 1,
    suck,
    blink,
    mouthLatch: 1,
    headDx: 0.4 * suck,
    headDy: 1.4 - 1.9 * suck,
    headRot: -0.015 + 0.012 * suck,
    headSquashX: 1 - 0.028 * suck,
    headSquashY: 1 + 0.032 * suck,
    slosh: Math.sin(activeMs * 0.012),
    pearlFloat: Math.sin(activeMs * 0.017),
    textAlpha: 1,
    textScale: 1 + 0.03 * suck,
    textStep,
  };
}

function bobaExitPoseAt(exitElapsedMs: number, from: BobaPose): BobaPose | null {
  const lifted = from.cupLift > 0.12;
  const duration = lifted ? bobaExitMs : 260;
  if (exitElapsedMs >= duration) return null;

  const p = clamp(exitElapsedMs / duration, 0, 1);
  if (!lifted) {
    const keep = 1 - smoothStep(p);
    return {
      armReach: from.armReach * keep,
      cupLift: from.cupLift * keep,
      suck: 0,
      blink: 0,
      mouthLatch: 0,
      headDx: from.headDx * keep,
      headDy: from.headDy * keep,
      headRot: from.headRot * keep,
      headSquashX: 1,
      headSquashY: 1,
      slosh: 0,
      pearlFloat: 0,
      textAlpha: 0,
      textScale: 1,
      textStep: from.textStep,
    };
  }

  const textFade = 1 - smoothStep(p / 0.22);
  const suckFade = 1 - smoothStep(p / 0.28);
  const latchFade = 1 - smoothStep(p / 0.30);
  const cupLift = from.cupLift * (1 - easeInOutCubic((p - 0.08) / 0.72));
  const armReach = from.armReach * (1 - easeInOutCubic((p - 0.16) / 0.84));
  const headKeep = 1 - smoothStep(p / 0.60);

  return {
    armReach,
    cupLift,
    suck: from.suck * suckFade,
    blink: 0,
    mouthLatch: from.mouthLatch * latchFade,
    headDx: from.headDx * headKeep,
    headDy: from.headDy * headKeep,
    headRot: from.headRot * headKeep,
    headSquashX: mix(1, from.headSquashX, suckFade),
    headSquashY: mix(1, from.headSquashY, suckFade),
    slosh: 0,
    pearlFloat: 0,
    textAlpha: from.textAlpha * textFade,
    textScale: mix(0.88, from.textScale, textFade),
    textStep: from.textStep,
  };
}

export function deskIdlePoseAt(kind: DeskIdleKind, elapsedMs: number, reducedMotion: boolean, character: Character): DeskIdlePose | null {
  if (kind === 'phone') return { kind: 'phone', pose: phonePoseAt(elapsedMs, reducedMotion) };
  if (kind === 'tea') return { kind: 'tea', pose: teaPoseAt(elapsedMs, reducedMotion) };
  if (kind === 'boba') return { kind: 'boba', pose: bobaPoseAt(elapsedMs, reducedMotion) };
  if (kind === 'stretch') return { kind: 'stretch', pose: stretchPoseAt(character, elapsedMs, reducedMotion) };
  if (kind === 'whistle') {
    const pose = whistlePoseAt(elapsedMs, reducedMotion);
    return pose ? { kind: 'whistle', pose } : null;
  }
  if (kind === 'makeup') {
    const pose = character === '一二' ? makeupPoseAt(elapsedMs, reducedMotion) : null;
    return pose ? { kind: 'makeup', pose } : null;
  }
  if (kind === 'nosePick') {
    const pose = character === '布布' ? nosePickPoseAt(elapsedMs, reducedMotion) : null;
    return pose ? { kind: 'nosePick', pose } : null;
  }
  return { kind: 'sleep', pose: sleepPoseAt(elapsedMs, reducedMotion) };
}

export function deskIdleExitPoseAt(from: DeskIdlePose, exitElapsedMs: number): DeskIdlePose | null {
  if (from.kind === 'phone') {
    const pose = phoneExitPoseAt(exitElapsedMs, from.pose);
    return pose ? { kind: 'phone', pose } : null;
  }
  if (from.kind === 'tea') {
    const pose = teaExitPoseAt(exitElapsedMs, from.pose);
    return pose ? { kind: 'tea', pose } : null;
  }
  if (from.kind === 'boba') {
    const pose = bobaExitPoseAt(exitElapsedMs, from.pose);
    return pose ? { kind: 'boba', pose } : null;
  }
  if (from.kind === 'stretch') {
    const pose = stretchExitPoseAt(from.pose, exitElapsedMs);
    return pose ? { kind: 'stretch', pose } : null;
  }
  if (from.kind === 'whistle') {
    const pose = whistleExitPoseAt(from.pose, exitElapsedMs);
    return pose ? { kind: 'whistle', pose } : null;
  }
  if (from.kind === 'makeup') {
    const pose = makeupExitPoseAt(from.pose, exitElapsedMs);
    return pose ? { kind: 'makeup', pose } : null;
  }
  if (from.kind === 'nosePick') {
    const pose = nosePickExitPoseAt(from.pose, exitElapsedMs);
    return pose ? { kind: 'nosePick', pose } : null;
  }
  const pose = sleepExitPoseAt(exitElapsedMs, from.pose);
  return pose ? { kind: 'sleep', pose } : null;
}

export function drawPhoneAndPaws(
  ctx: CanvasRenderingContext2D,
  character: Character,
  pose: PhonePose,
  bearToScene: DOMMatrix,
): void {
  if (pose.phoneLift <= 0.005) return;
  const fur = furColors[character];

  ctx.save();
  // 贴在键盘顶沿边框上方裁切，既让手机藏在键盘后，又不盖掉键盘后沿边框线。
  clipAboveKeyboard(ctx, -0.8);
  ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);

  const liftOffset = (1 - pose.phoneLift) * 38;
  const baseX = 104;
  const baseY = 156 + liftOffset;
  const rot = 0.052 + pose.phoneTiltExtra;

  ctx.globalAlpha *= smoothStep(pose.phoneLift / 0.20);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;

  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.rotate(rot);

  const pw = 60;
  const ph = 31;
  ctx.beginPath();
  ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 5.5);
  ctx.fillStyle = '#96dbf8';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-pw / 2 + 2.5, -ph / 2 + 2.5, pw - 5, 5.5, 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = ink;
  oval(ctx, pw / 2 - 9.2, -3.4, 2.1, 2.1);
  oval(ctx, pw / 2 - 8.3, 4.1, 2.4, 2.4);

  ctx.save();
  ctx.translate(-pw / 2 + 1.5, 2.2);
  ctx.rotate(-0.08);
  ctx.beginPath();
  ctx.ellipse(0, 0, 9.2, 13.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = fur;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  const gripX = baseX + Math.cos(rot) * (pw / 2 - 2) - Math.sin(rot) * 2.5;
  const gripY = baseY + Math.sin(rot) * (pw / 2 - 2) + Math.cos(rot) * 2.5 - pose.thumbShift * 0.55;
  const shX = 169;
  const shY = 155 + pose.hunch * 3 + (1 - pose.phoneLift) * 14;

  const rightArm = new Path2D();
  rightArm.moveTo(shX, shY);
  rightArm.bezierCurveTo(shX - 11, shY - 1, gripX + 12, gripY - 11, gripX + 2, gripY - 10.5);
  rightArm.bezierCurveTo(gripX - 8.5, gripY - 9.5, gripX - 9, gripY + 11, gripX + 2, gripY + 12);
  rightArm.bezierCurveTo(gripX + 14, gripY + 12.5, shX - 6, shY + 21, shX + 3, shY + 19);

  const rightArmFill = new Path2D(rightArm);
  rightArmFill.lineTo(shX + 6, shY + 5);
  rightArmFill.closePath();

  ctx.fillStyle = fur;
  ctx.fill(rightArmFill);
  ctx.lineWidth = 3.5;
  ctx.stroke(rightArm);
  ctx.restore();
}

export function drawSleepTorsoAndLeftArm(ctx: CanvasRenderingContext2D, pose: SleepPose): Path2D {
  const t = easeInOutCubic(pose.pawFold);
  const armpit = { x: 86, y: 171 };
  const shWiden = t * 3.5;

  const edge = new Path2D();
  edge.moveTo(armpit.x, armpit.y);
  edge.bezierCurveTo(armpit.x - 1, armpit.y + 7, 75, 196, 80, 201);
  edge.lineTo(148, 201);
  edge.bezierCurveTo(155 + shWiden * 0.5, 191, 152 + shWiden, 184, 166 + shWiden, 177);
  edge.bezierCurveTo(171 + shWiden, 165, 167 + shWiden * 0.8, 150, 157 + shWiden * 0.4, 145);

  const torso = new Path2D(edge);
  torso.bezierCurveTo(134, 139, 104, 139, 82, 145);
  torso.bezierCurveTo(78, 153, armpit.x + 2, armpit.y - 5, armpit.x, armpit.y);
  ctx.fill(torso);
  ctx.stroke(edge);

  // 原左臂连续往胸前弯曲，垫到左脸颊下，不再叠出第二套躯干。
  const leftArmpit = { x: mix(86, 99, t), y: mix(171, 168, t) };
  const palm = { x: mix(79, 91, t), y: mix(183, 159, t) - Math.sin(Math.PI * t) * 2.5 };
  const shoulder = { x: mix(73, 72, t), y: mix(141, 145, t) };
  const outerControl = { x: mix(61, 66, t), y: mix(148, 157, t) };
  const innerControl = { x: mix(83, 98, t), y: mix(168, 169, t) };
  const angle = mix(-1.05, -0.35, t);
  const radius = mix(11.5, 11.2, t);
  const ax = Math.cos(angle);
  const ay = Math.sin(angle);
  const ox = palm.x - ax * radius;
  const oy = palm.y - ay * radius;
  const ix = palm.x + ax * radius;
  const iy = palm.y + ay * radius;
  const tx = ay * 8;
  const ty = ax * 8;

  const arm = new Path2D();
  arm.moveTo(shoulder.x, shoulder.y);
  arm.bezierCurveTo(outerControl.x, outerControl.y, ox + tx, oy - ty, ox, oy);
  arm.arc(palm.x, palm.y, radius, angle - Math.PI, angle, true);
  arm.bezierCurveTo(ix + tx, iy - ty, innerControl.x, innerControl.y, leftArmpit.x, leftArmpit.y);

  const filled = new Path2D(arm);
  filled.lineTo(100, 146);
  filled.closePath();
  ctx.fill(filled);
  ctx.stroke(arm);
  return torso;
}

export function drawRightFoldedForearm(
  ctx: CanvasRenderingContext2D,
  character: Character,
  pose: SleepPose,
  torsoDx: number,
  torsoDy: number,
  bearToScene: DOMMatrix,
): void {
  if (pose.pawFold <= 0.005) return;
  const fur = furColors[character];
  const t = easeInOutCubic(pose.pawFold);

  ctx.save();
  clipAboveKeyboard(ctx, -0.8);
  ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);
  ctx.translate(torsoDx, torsoDy * 0.45);

  // 绕右肘支点从键盘后沿下方向胸前摆起，只画小臂，不另画第二条右肩线。
  const pivotX = 156;
  const pivotY = 165;
  ctx.translate(pivotX, pivotY + (1 - t) * 7);
  ctx.rotate(-(1 - t) * 0.78);
  ctx.translate(-pivotX, -pivotY);

  ctx.fillStyle = fur;
  ctx.fill(rightForearmFill);
  ctx.strokeStyle = ink;
  ctx.lineWidth = outlineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(rightForearmStroke);
  ctx.restore();
}

export function drawMorphEye(ctx: CanvasRenderingContext2D, cx: number, cy: number, open: number): void {
  ctx.fillStyle = ink;
  if (open <= 0.04) {
    ctx.beginPath();
    ctx.roundRect(cx - 8.2, cy - 1.7, 16.4, 3.4, 1.7);
    ctx.fill();
    return;
  }
  if (open >= 0.96) {
    oval(ctx, cx, cy, 7, 7.2);
    return;
  }
  ctx.save();
  const rx = mix(8.2, 7, open);
  const ry = mix(2.2, 7.2, open);
  const lidY = cy - ry + (1 - open) * 2.2;
  ctx.beginPath();
  ctx.rect(cx - rx - 2, lidY, (rx + 2) * 2, ry * 2 + 4);
  ctx.clip();
  oval(ctx, cx, cy + (1 - open) * 1.1, rx, ry);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.95, lidY + 0.8);
  ctx.lineTo(cx + rx * 0.95, lidY + 0.8);
  ctx.stroke();
  ctx.restore();
}

export function drawPhoneBrows(ctx: CanvasRenderingContext2D, opacity: number): void {
  if (opacity <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(80, 95.8);
  ctx.lineTo(88.2, 98.8);
  ctx.moveTo(142.5, 96.5);
  ctx.lineTo(134.3, 99.6);
  ctx.stroke();
  ctx.restore();
}

export function drawSleepMouth(ctx: CanvasRenderingContext2D, opacity: number, scale: number): void {
  if (opacity <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(111, 113.5);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#f69896';
  ctx.fill(sleepMouthFill);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(sleepMouthStroke);
  ctx.restore();
}

export function drawShockSparks(ctx: CanvasRenderingContext2D, opacity: number): void {
  if (opacity <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.strokeStyle = '#e06c53';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(192, 24);
  ctx.lineTo(203, 15);
  ctx.moveTo(200, 36);
  ctx.lineTo(213, 33);
  ctx.moveTo(182, 16);
  ctx.lineTo(187, 5);
  ctx.stroke();
  ctx.restore();
}

export function drawZzz(
  ctx: CanvasRenderingContext2D,
  zzzTime: number,
  fade: number,
  bearToScene: DOMMatrix,
): void {
  if (zzzTime < 0 || fade <= 0.01) return;
  ctx.save();
  ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);
  const cycle = 2_200;
  for (let i = 0; i < 3; i++) {
    const local = ((zzzTime + i * (cycle / 3)) % cycle) / cycle;
    const alpha = fade * smoothStep(local / 0.18) * (1 - smoothStep((local - 0.70) / 0.30));
    if (alpha <= 0.01) continue;
    const x = 186 + local * 28 + Math.sin(local * Math.PI * 2.4 + i) * 5;
    const y = 78 - local * 56;
    const scale = mix(0.65, 1.18, local);
    const rot = -0.14 + Math.sin(local * Math.PI * 2 + i) * 0.1;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.globalAlpha *= alpha * 0.85;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-5.5, -5.5);
    ctx.lineTo(5.5, -5.5);
    ctx.lineTo(-5.5, 5.5);
    ctx.lineTo(5.5, 5.5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawTeaEye(ctx: CanvasRenderingContext2D, cx: number, cy: number, dash: number, isLeft: boolean): void {
  ctx.fillStyle = ink;
  if (dash <= 0.04) {
    oval(ctx, cx, cy, 7, 7.2);
    return;
  }
  ctx.save();
  ctx.translate(cx, cy);
  if (!isLeft) ctx.rotate(0.10 * dash);
  const rx = mix(7, 8.6, dash);
  const ry = mix(7.2, 2.7, dash);
  ctx.beginPath();
  ctx.roundRect(-rx, -ry, rx * 2, ry * 2, ry);
  ctx.fill();
  ctx.restore();
}

export function drawTeaMouth(
  ctx: CanvasRenderingContext2D,
  mode: TeaPose['mouthMode'],
  blend: number,
  smilePath: Path2D,
): void {
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (mode === 'smile' || blend <= 0.02) {
    ctx.stroke(smilePath);
    return;
  }
  if (blend < 0.98) {
    ctx.save();
    ctx.globalAlpha *= 1 - blend;
    ctx.stroke(smilePath);
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha *= blend;
  if (mode === 'blow') {
    ctx.stroke(teaBlowMouth);
  } else {
    ctx.fillStyle = '#f59898';
    ctx.fill(teaHappyMouthFill);
    ctx.lineWidth = 2.7;
    ctx.stroke(teaHappyMouthStroke);
  }
  ctx.restore();
}

function drawStandingPartnerWithRose(ctx: CanvasRenderingContext2D, character: Character, sip: number): void {
  const partnerIsBubu = character === '一二';
  const partnerFur = partnerIsBubu ? '#dfa788' : '#fffefd';
  const partnerBlush = partnerIsBubu ? '#feca8c' : '#ffc2bb';

  ctx.save();
  ctx.translate(1.5, 4 - sip * 3.5);
  const scale = mix(1, 0.88, sip);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.moveTo(-10, 14);
  ctx.quadraticCurveTo(-11, 4, -8, 1);
  ctx.lineTo(8, 1);
  ctx.quadraticCurveTo(11, 4, 10, 14);
  ctx.closePath();
  ctx.fillStyle = partnerFur;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(10.5, 6.5, 4.2, 2.7, 0.25, 0, Math.PI * 2);
  ctx.fillStyle = partnerFur;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = ink;
  oval(ctx, -9.5, -13.5, 3.4, 3.4);
  oval(ctx, 9.5, -13.5, 3.4, 3.4);
  if (partnerIsBubu) {
    ctx.fillStyle = partnerFur;
    oval(ctx, -9.5, -13.5, 2.3, 2.3);
    oval(ctx, 9.5, -13.5, 2.3, 2.3);
    ctx.fillStyle = ink;
    oval(ctx, -9.5, -13.3, 1.3, 1.3);
    oval(ctx, 9.5, -13.3, 1.3, 1.3);
  }

  ctx.beginPath();
  ctx.ellipse(0, -5, 13.8, 11.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = partnerFur;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = partnerBlush;
  oval(ctx, -8.5, -2.5, 3, 2.6);
  oval(ctx, 8.5, -2.5, 3, 2.6);
  ctx.fillStyle = ink;
  oval(ctx, -4.6, -4.4, 1.35, 1.45);
  oval(ctx, 4.6, -4.4, 1.35, 1.45);
  ctx.beginPath();
  ctx.moveTo(-1.8, -3.6);
  ctx.quadraticCurveTo(0, -2.3, 1.8, -3.6);
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.save();
  ctx.translate(-11.5, 2);
  ctx.beginPath();
  ctx.moveTo(2, 9);
  ctx.lineTo(-1, -1.5);
  ctx.strokeStyle = '#5a7a42';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#7da55a';
  oval(ctx, -1.2, 3.5, 2.2, 1.1, -0.5);
  oval(ctx, 2.2, 3, 2.2, 1.1, 0.5);
  ctx.beginPath();
  ctx.arc(-1.4, -2.6, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#e65564';
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-1.4, -2.6, 1.5, 0.2, Math.PI * 1.6);
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(1.5, 5.2, 3.2, 2.4, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = partnerFur;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawChubbyBearArm(
  ctx: CanvasRenderingContext2D,
  fur: string,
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
  const len = Math.max(0.001, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const rootR = radius + 1.2;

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
  const c1x = midX + nx * (radius + 0.5);
  const c1y = midY + ny * (radius + 0.5);
  const c2x = midX - nx * (radius + 0.5);
  const c2y = midY - ny * (radius + 0.5);

  const a1 = Math.atan2(p1y - palmY, p1x - palmX);
  const a2 = Math.atan2(p2y - palmY, p2x - palmX);

  const arm = new Path2D();
  arm.moveTo(s1x, s1y);
  arm.quadraticCurveTo(c1x, c1y, p1x, p1y);
  arm.arc(palmX, palmY, radius, a1, a2, true);
  arm.quadraticCurveTo(c2x, c2y, s2x, s2y);

  const filled = new Path2D(arm);
  filled.closePath();

  ctx.fillStyle = fur;
  ctx.fill(filled);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(arm);
}

export function drawTeaMugAndArms(
  ctx: CanvasRenderingContext2D,
  character: Character,
  pose: TeaPose,
  bearToScene: DOMMatrix,
): void {
  if (pose.armReach <= 0.005 && pose.mugLift <= 0.005) return;
  const fur = furColors[character];
  const { armReach: reach, mugLift: lift, sip } = pose;

  ctx.save();
  clipAboveKeyboard(ctx, -0.8);
  ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);

  const liftY = (1 - lift) * 44;
  const cupX = mix(95, 105, sip);
  const cupY = 148 + liftY - sip * 23;
  const cupRot = mix(-0.01, 0.15, sip);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ink;

  const mw = 40;
  const mh = mix(39, 37, sip);

  if (lift > 0.005) {
    ctx.save();
    ctx.translate(cupX, cupY);
    ctx.rotate(cupRot);

    ctx.beginPath();
    ctx.arc(mw / 2 + 1.5, 1, 8.8, -Math.PI * 0.54, Math.PI * 0.54);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7.2;
    ctx.stroke();
    ctx.strokeStyle = '#fffcf8';
    ctx.lineWidth = 3;
    ctx.stroke();

    const topCurve = mix(4, 14, sip);
    const botCurve = mix(7, 13, sip);
    const bodyPath = new Path2D();
    bodyPath.moveTo(-mw / 2, -mh / 2 + topCurve * 0.5);
    bodyPath.quadraticCurveTo(0, -mh / 2 - topCurve * 0.65, mw / 2, -mh / 2 + topCurve * 0.5);
    bodyPath.lineTo(mw / 2, mh / 2 - botCurve * 0.45);
    bodyPath.quadraticCurveTo(0, mh / 2 + botCurve * 0.75, -mw / 2, mh / 2 - botCurve * 0.45);
    bodyPath.closePath();

    ctx.fillStyle = '#fffcf8';
    ctx.fill(bodyPath);

    ctx.save();
    ctx.clip(bodyPath);
    if (sip < 0.7) {
      const rimAlpha = 1 - smoothStep((sip - 0.15) / 0.50);
      ctx.save();
      ctx.globalAlpha *= rimAlpha;
      ctx.beginPath();
      ctx.ellipse(0, -mh / 2 + 4.5, mw / 2 - 2.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e7b875';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }
    drawStandingPartnerWithRose(ctx, character, sip);

    if (sip > 0.15) {
      const baseVis = smoothStep((sip - 0.15) / 0.55);
      ctx.save();
      ctx.globalAlpha *= baseVis;
      ctx.beginPath();
      ctx.ellipse(0, mh / 2 - 4.5 * baseVis, mw / 2 - 1, 9.2 * baseVis, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e8e4df';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.4;
    ctx.stroke(bodyPath);
    ctx.restore();
  }

  const cosR = Math.cos(cupRot);
  const sinR = Math.sin(cupRot);
  const mugPt = (lx: number, ly: number) => ({
    x: cupX + lx * cosR - ly * sinR,
    y: cupY + lx * sinR + ly * cosR,
  });

  const leftTarget = mugPt(-mw / 2 - 1.5, mix(5, 8.5, sip));
  const leftPalmX = mix(72, leftTarget.x, reach);
  const leftPalmY = mix(178, leftTarget.y, lift);
  const leftShX = mix(74, 77, lift);
  const leftShY = mix(176, 165, lift) - sip * 7;
  drawChubbyBearArm(ctx, fur, leftShX, leftShY, leftPalmX, leftPalmY, 9.4, -2.5 * reach, 2.5);

  const rightTarget = mugPt(mw / 2 + 3.5, mix(4, 3, sip));
  const rightPalmX = mix(154, rightTarget.x, reach);
  const rightPalmY = mix(178, rightTarget.y, lift);
  const rightShX = mix(162, 157, lift) + sip * 2;
  const rightShY = mix(176, 168, lift) + sip * 2;
  drawChubbyBearArm(ctx, fur, rightShX, rightShY, rightPalmX, rightPalmY, 9.6, 2 * reach, 4.5);

  if (pose.mistAlpha > 0.01) {
    const p = pose.mistPhase;
    const startX = cupX - 6 + pose.headDx * 0.5;
    const startY = cupY - mh / 2 + 2.5;
    ctx.save();
    ctx.globalAlpha *= pose.mistAlpha * 0.84;
    const reachLen = 32 + p * 26;
    const wave = Math.sin(p * Math.PI * 3.5) * 2.4;
    const mist = new Path2D();
    mist.moveTo(startX, startY - 1.5);
    mist.quadraticCurveTo(startX - reachLen * 0.48, startY - 4 + wave, startX - reachLen, startY - 14 - wave);
    mist.quadraticCurveTo(startX - reachLen - 3, startY - 8 - wave, startX - reachLen + 2, startY - 4 - wave);
    mist.quadraticCurveTo(startX - reachLen * 0.52, startY + 2.5 + wave, startX, startY + 2);
    mist.closePath();
    const grad = ctx.createLinearGradient(startX, startY, startX - reachLen, startY - 12);
    grad.addColorStop(0, 'rgba(240, 240, 244, 0.90)');
    grad.addColorStop(0.65, 'rgba(232, 234, 240, 0.72)');
    grad.addColorStop(1, 'rgba(232, 234, 240, 0)');
    ctx.fillStyle = grad;
    ctx.fill(mist);
    ctx.restore();
  }

  if (pose.breathPuff > 0.01 && pose.breathPuff < 0.99) {
    const p = pose.breathPuff;
    const alpha = smoothStep(p / 0.22) * (1 - smoothStep((p - 0.52) / 0.48));
    const px = 80 - p * 10;
    const py = 117 - p * 5;
    const scale = 0.78 + p * 0.42;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(scale, scale);
    ctx.globalAlpha *= alpha * 0.88;
    ctx.fillStyle = '#ffffff';
    ctx.fill(breathCloud);
    ctx.strokeStyle = 'rgba(185, 192, 200, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke(breathCloud);
    ctx.restore();
  }

  ctx.restore();
}

export function drawBobaEye(ctx: CanvasRenderingContext2D, cx: number, cy: number, blink: number, suck: number): void {
  ctx.fillStyle = ink;
  const eyeY = cy - suck * 0.9;
  if (blink > 0.4) {
    ctx.beginPath();
    ctx.roundRect(cx - 7.8, eyeY - 1.6, 15.6, 3.2, 1.6);
    ctx.fill();
    return;
  }
  const rx = mix(6.9, 7.6, blink * 2);
  const ry = mix(7.2, 2.2, blink * 2);
  oval(ctx, cx, eyeY, rx, ry);
}

export function drawBobaCupAndArms(
  ctx: CanvasRenderingContext2D,
  character: Character,
  pose: BobaPose,
  headTransform: DOMMatrix,
  bearToScene: DOMMatrix,
): void {
  if (pose.armReach <= 0.005 && pose.cupLift <= 0.005 && pose.textAlpha <= 0.01) return;
  const fur = furColors[character];
  const { armReach: reach, cupLift: lift, suck } = pose;

  if (reach > 0.005 || lift > 0.005) {
    ctx.save();
    clipAboveKeyboard(ctx, -0.8);
    ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);

    const liftY = (1 - lift) * 44;
    const cupX = 109.5;
    const cupY = 146.5 + liftY - suck * 1.1;
    const cupRot = -0.02 + suck * 0.01;
    const topHW = 15.5;
    const botHW = 11.8;
    const bodyTop = -14;
    const bodyBot = 17.0;

    if (lift > 0.005) {
      const mouthWorldPt = headTransform.transformPoint({ x: 111, y: 114.5 - suck * 0.9 });
      ctx.save();
      ctx.translate(cupX, cupY);
      ctx.rotate(cupRot);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 浅蓝粗吸管：从杯盖中间竖直向上伸入小熊的 ω 嘴中。
      const inv = new DOMMatrix().rotate(-cupRot * 180 / Math.PI).translate(-cupX, -cupY);
      const localMouth = inv.transformPoint(mouthWorldPt);
      const strawTopX = mix(0.6, localMouth.x, pose.mouthLatch * 0.75 + 0.25);
      const strawTopY = mix(-30.5, localMouth.y + 0.8, pose.mouthLatch);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-2.4, -18.5);
      ctx.lineTo(strawTopX - 2.3, strawTopY);
      ctx.lineTo(strawTopX + 2.3, strawTopY);
      ctx.lineTo(2.4, -18.5);
      ctx.closePath();
      ctx.fillStyle = '#a1e5f8';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();

      const cupPath = new Path2D();
      cupPath.moveTo(-topHW, bodyTop);
      cupPath.lineTo(topHW, bodyTop);
      cupPath.lineTo(botHW, bodyBot - 4);
      cupPath.quadraticCurveTo(botHW, bodyBot + 1, botHW - 4.5, bodyBot + 1.5);
      cupPath.quadraticCurveTo(0, bodyBot + 3.2, -botHW + 4.5, bodyBot + 1.5);
      cupPath.quadraticCurveTo(-botHW, bodyBot + 1, -botHW, bodyBot - 4);
      cupPath.closePath();

      ctx.fillStyle = '#fffefd';
      ctx.fill(cupPath);

      ctx.save();
      ctx.clip(cupPath);

      // 杯内上段空气区隐约可见吸管延伸。
      ctx.fillStyle = '#bcebfb';
      ctx.fillRect(-2.1, bodyTop, 4.2, 8);
      ctx.strokeStyle = 'rgba(72, 36, 28, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-2.1, bodyTop);
      ctx.lineTo(-2.1, bodyTop + 7.5);
      ctx.moveTo(2.1, bodyTop);
      ctx.lineTo(2.1, bodyTop + 7.5);
      ctx.stroke();

      // 暖奶咖色奶茶液面（随吸吮微晃）。
      const liquidY = bodyTop + 6.8 + suck * 0.9;
      const wave = pose.slosh * 0.7;
      ctx.beginPath();
      ctx.moveTo(-topHW - 2, liquidY);
      ctx.quadraticCurveTo(-topHW * 0.4, liquidY + 1.6 + wave, 0, liquidY + 0.6);
      ctx.quadraticCurveTo(topHW * 0.4, liquidY - 0.5 - wave, topHW + 2, liquidY + 0.5);
      ctx.lineTo(topHW + 2, bodyBot + 6);
      ctx.lineTo(-topHW - 2, bodyBot + 6);
      ctx.closePath();
      ctx.fillStyle = '#e2bca4';
      ctx.fill();

      ctx.fillStyle = 'rgba(182, 132, 102, 0.22)';
      ctx.fillRect(-topHW, bodyBot - 11, topHW * 2, 15);

      ctx.beginPath();
      ctx.moveTo(-topHW, liquidY);
      ctx.quadraticCurveTo(0, liquidY + 2.0 + wave * 0.5, topHW, liquidY + 0.4);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // 杯底双排共 7 颗深棕珍珠，全部位于键盘后沿上方。
      const pearls = [
        { x: -6.0, y: bodyBot - 8.5 + pose.pearlFloat * 0.35, r: 2.5 },
        { x: 0.2, y: bodyBot - 9.0 - pose.pearlFloat * 0.45, r: 2.55 },
        { x: 6.2, y: bodyBot - 8.3 + pose.pearlFloat * 0.3, r: 2.45 },
        { x: -7.6, y: bodyBot - 2.9, r: 2.45 },
        { x: -2.5, y: bodyBot - 2.3, r: 2.55 },
        { x: 2.6, y: bodyBot - 2.4, r: 2.55 },
        { x: 7.6, y: bodyBot - 3.0, r: 2.45 },
      ];
      for (const pearl of pearls) {
        ctx.fillStyle = '#754845';
        oval(ctx, pearl.x, pearl.y, pearl.r, pearl.r * 0.96);
        ctx.strokeStyle = 'rgba(72, 36, 28, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 240, 232, 0.42)';
        oval(ctx, pearl.x - 0.7, pearl.y - 0.7, 0.72, 0.55);
      }

      // 杯壁高光。
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.beginPath();
      ctx.roundRect(-topHW + 3.2, bodyTop + 2.5, 3.2, 24, 1.6);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.2;
      ctx.stroke(cupPath);

      // 白色扁圆杯盖。
      const lidW = topHW * 2 + 5.5;
      const lidH = 6.2;
      ctx.beginPath();
      ctx.roundRect(-lidW / 2, bodyTop - lidH + 0.5, lidW, lidH, 3.0);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.1;
      ctx.stroke();
      ctx.restore();
    }

    // 双胖爪抱紧奶茶杯两侧。
    const cosR = Math.cos(cupRot);
    const sinR = Math.sin(cupRot);
    const cupPt = (lx: number, ly: number) => ({
      x: cupX + lx * cosR - ly * sinR,
      y: cupY + lx * sinR + ly * cosR,
    });

    const leftTarget = cupPt(-topHW + 0.5, 3.2);
    const leftPalmX = mix(75, leftTarget.x, reach);
    const leftPalmY = mix(178, leftTarget.y, lift);
    const leftShX = mix(76, 80, lift);
    const leftShY = mix(176, 163, lift);
    drawChubbyBearArm(ctx, fur, leftShX, leftShY, leftPalmX, leftPalmY, 8.8, -1.6 * reach, 2.8);

    const rightTarget = cupPt(topHW - 0.5, 2.8);
    const rightPalmX = mix(154, rightTarget.x, reach);
    const rightPalmY = mix(178, rightTarget.y, lift);
    const rightShX = mix(162, 157, lift);
    const rightShY = mix(176, 163, lift);
    drawChubbyBearArm(ctx, fur, rightShX, rightShY, rightPalmX, rightPalmY, 9.0, 2.2 * reach, 3.8);

    ctx.restore();
  }

  // 含住吸管时，将 ω 小嘴描边叠在吸管顶端上方，呈现吸管插进嘴里的遮挡关系。
  if (pose.mouthLatch >= 0.5) {
    ctx.save();
    ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);
    ctx.transform(headTransform.a, headTransform.b, headTransform.c, headTransform.d, headTransform.e, headTransform.f);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const pinch = suck * 1.1;
    const liftMouth = suck * 0.9;
    ctx.beginPath();
    ctx.moveTo(103.5 + pinch, 113.2 - liftMouth);
    ctx.bezierCurveTo(104.5 + pinch, 117.4 - liftMouth, 109.2, 117.2 - liftMouth, 111, 113.0 - liftMouth);
    ctx.bezierCurveTo(112.8, 117.2 - liftMouth, 117.5 - pinch, 117.4 - liftMouth, 118.5 - pinch, 113.2 - liftMouth);
    ctx.stroke();
    ctx.restore();
  }

  // 头顶左右手绘「滋~ 滋~」字样，带白色外描边适配透明桌宠深浅壁纸。
  if (pose.textAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha *= pose.textAlpha;
    ctx.font = '900 32px "ZCOOL KuaiLe", "YouYuan", "PingFang SC", "Microsoft YaHei UI", "Hiragino Sans GB", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const step = pose.textStep;
    const items = [
      { x: 204 + (step ? -2.5 : 1.5), y: 38 + (step ? -2.0 : 1.5), rot: step ? -0.10 : -0.04 },
      { x: 374 + (step ? 2.5 : -1.5), y: 40 + (step ? -1.5 : 2.0), rot: step ? 0.08 : 0.02 },
    ];
    for (const item of items) {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.rot);
      ctx.scale(pose.textScale, pose.textScale);
      ctx.lineWidth = 8.5;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText('滋~', 0, 0);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.strokeText('滋~', 0, 0);
      ctx.fillText('滋~', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}
