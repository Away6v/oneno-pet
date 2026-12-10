import {
  bearToScene, bubuHead, bubuHeadStrokeClip, bubuHeadWhileRubbing, collar, colors, drawSceneChair, ink, outlineWidth,
  smile, drawWorkstation, type Character, type Workstation,
} from './bearScene';
import { bell, clamp, easeInCubic, easeOutBack, easeOutCubic, mix, oval, smoothStep } from './drawUtils';
import { clipAboveKeyboard } from './keyboard';

// 还原 681.gif（一二）与 682.gif（布布）的 24 帧「粗现」节奏（0–2300ms），
// 再在 2300–3000ms 平滑过渡到正常 3/4 坐姿待机。
export const entranceMs = 3_000;

// 椅子摇晃时的场景枢轴（对应熊坐标系下的椅座中心）。
const chairPivot = bearToScene.transformPoint({ x: 131, y: 188 });

function drawBubuEar(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, tilt: number, squashX = 1, squashY = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(squashX, squashY);
  ctx.fillStyle = ink;
  oval(ctx, 0, 0, 16, 16.5);
  ctx.fillStyle = colors.布布.fur;
  oval(ctx, 0, 0, 13, 13.5);
  ctx.fillStyle = ink;
  oval(ctx, 0, 1, 9.5, 10);
  ctx.restore();
}

function drawYierEar(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, rx: number, ry: number, tilt: number, squashX = 1, squashY = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(squashX, squashY);
  ctx.fillStyle = ink;
  oval(ctx, 0, 0, rx, ry);
  ctx.restore();
}

// 与 bearScene.ts 待机态（reach = 0）完全一致的躯干和左爪，确保 3000ms 无缝交接。
function drawRestingTorsoAndPaw(ctx: CanvasRenderingContext2D, character: Character, alpha: number): Path2D[] {
  const bodies: Path2D[] = [];
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = colors[character].fur;
  ctx.strokeStyle = ink;
  ctx.lineWidth = outlineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const edge = new Path2D();
  edge.moveTo(86, 171);
  edge.bezierCurveTo(85, 178, 75, 196, 80, 201);
  edge.lineTo(148, 201);
  edge.bezierCurveTo(155, 191, 150, 186, 147, 180);
  edge.bezierCurveTo(152, 187, 171, 187, 171, 177);
  edge.bezierCurveTo(172, 165, 167, 150, 157, 145);

  const torso = new Path2D(edge);
  torso.bezierCurveTo(134, 139, 104, 139, 82, 145);
  torso.bezierCurveTo(78, 153, 88, 166, 86, 171);
  ctx.fill(torso);
  ctx.stroke(edge);
  bodies.push(torso);

  // posePaw(null, 0) 的精确几何
  const angle = -1.05;
  const radius = 11.5;
  const tangent = 8;
  const ax = Math.cos(angle);
  const ay = Math.sin(angle);
  const ox = 79 - ax * radius;
  const oy = 183 - ay * radius;
  const ix = 79 + ax * radius;
  const iy = 183 + ay * radius;
  const tx = ay * tangent;
  const ty = ax * tangent;

  const arm = new Path2D();
  arm.moveTo(73, 141);
  arm.bezierCurveTo(61, 148, ox + tx, oy - ty, ox, oy);
  arm.arc(79, 183, radius, angle - Math.PI, angle, true);
  arm.bezierCurveTo(ix + tx, iy - ty, 83, 168, 86, 171);

  const filledArm = new Path2D(arm);
  filledArm.lineTo(100, 146);
  filledArm.closePath();
  ctx.fill(filledArm);
  ctx.stroke(arm);
  bodies.push(filledArm);

  ctx.restore();
  return bodies;
}

function drawRimPaws(ctx: CanvasRenderingContext2D, character: Character, pawLift: number, alpha: number): void {
  if (pawLift <= 0.01 || alpha <= 0.005) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);

  ctx.fillStyle = colors[character].fur;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const height = mix(5, 26, pawLift);
  const width = mix(12, 10.4, clamp((pawLift - 0.38) / 0.62));

  // 沿着键盘后沿轻微向右下方倾斜的透视线扒住边缘。
  for (const [x, y, tilt] of [[77, 164.5, -0.05], [165, 168.8, 0.09]] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt * pawLift);
    ctx.beginPath();
    ctx.moveTo(-width, 1);
    ctx.bezierCurveTo(-width - 1, -height * 0.58, -width * 0.85, -height, 0, -height);
    ctx.bezierCurveTo(width * 0.85, -height, width + 1, -height * 0.58, width, 1);
    ctx.quadraticCurveTo(0, 5.5, -width, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawSparkLines(ctx: CanvasRenderingContext2D): void {
  const lines = [
    [-56, -24, -68, -34],
    [-46, -34, -52, -46],
    [54, -22, 66, -32],
  ] as const;
  for (const [x1, y1, x2, y2] of lines) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}

function drawCuxianText(
  ctx: CanvasRenderingContext2D,
  popScale: number, alpha: number, wobbleStep: number, sparkAlpha: number,
): void {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  const angle = wobbleStep === 0 ? -0.12 : -0.075;
  const dx = wobbleStep === 0 ? -1.2 : 1.4;
  const dy = wobbleStep === 0 ? -1.0 : 1.2;

  ctx.translate(132 + dx, 84 + dy);
  ctx.rotate(angle);
  ctx.scale(popScale, popScale);

  ctx.font = '900 42px "ZCOOL KuaiLe", "YouYuan", "PingFang SC", "Microsoft YaHei UI", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 透明桌宠叠在任意深浅壁纸上都需要白色外描边保持清晰。
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('粗现', 0, 0);

  ctx.lineWidth = 2.2;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.strokeText('粗现', 0, 0);
  ctx.fillText('粗现', 0, 0);

  if (sparkAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha *= sparkAlpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    drawSparkLines(ctx);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    drawSparkLines(ctx);
    ctx.restore();
  }
  ctx.restore();
}

type EyeMode = 'squint' | 'open' | 'blink';

interface EntrancePose {
  chairDy: number;
  chairRotDeg: number;
  pawLift: number;
  pawAlpha: number;
  dropY: number;
  scaleX: number;
  scaleY: number;
  earSquish: number;
  earPop: number;
  eyeMode: EyeMode;
  tongueOpen: number;
  sideMix: number;
  torsoAlpha: number;
  collarVis: number;
  clipBehindDesk: boolean;
  textAlpha: number;
  textScale: number;
  textWobble: number;
  sparkAlpha: number;
}

function poseAt(t: number): EntrancePose {
  let chairDy = 0;
  let chairRotDeg = 0;
  let pawLift = 0;
  let pawAlpha = 1;
  let dropY = 148;
  let scaleX = 1;
  let scaleY = 1;
  let earSquish = 0;
  let earPop = 0;
  let eyeMode: EyeMode = 'open';
  let tongueOpen = 0;
  let sideMix = 0;
  let torsoAlpha = 0;
  let collarVis = 0;

  let textAlpha = 0;
  let textScale = 0.5;
  let textWobble = 0;
  let sparkAlpha = 0;

  if (t < 400) {
    // #0–#3：藏在键盘后轻轻晃动两次，椅背随之窸窣微动。
    const w1 = bell(t, 0, 60, 175);
    const w2 = bell(t, 195, 255, 375);
    chairRotDeg = (w1 - w2) * 2.6;
    chairDy = -(w1 + w2 * 0.95) * 2.5;
  } else if (t < 770) {
    // #4–#6：双爪扒上键盘后沿 -> 高举伸爪 -> 压回边缘蓄力 180ms。
    if (t < 500) {
      pawLift = mix(0, 0.36, easeOutCubic((t - 400) / 100));
    } else if (t < 590) {
      pawLift = mix(0.36, 1.0, easeOutBack((t - 500) / 90, 1.3));
    } else {
      const drop = easeOutCubic((t - 590) / 85);
      pawLift = mix(1.0, 0.38, drop);
      chairDy = 2.0 * drop;
    }
  } else if (t < 950) {
    // #7–#8：头顶探出，接着挤出一半、耳朵压扁、眯起 > < 眼用力顶出。
    pawLift = 0.40;
    earSquish = 1;
    eyeMode = 'squint';
    if (t < 860) {
      const p = easeOutCubic((t - 770) / 90);
      dropY = mix(132, 86, p);
      chairDy = mix(2.0, 0.8, p);
    } else {
      const p = easeOutCubic((t - 860) / 90);
      dropY = mix(86, 40, p);
      scaleX = 1.03;
      scaleY = 0.96;
    }
  } else if (t < 1_220) {
    // #9–#11：弹性冲顶「粗现」+ 吐粉舌 -> 压扁落位睁圆眼 -> 轻回弹站稳。
    pawLift = 0.38;
    earPop = bell(t, 970, 1_020, 1_140);
    if (t < 1_040) {
      const p = easeOutBack((t - 950) / 90, 1.4);
      dropY = mix(40, -10, p);
      scaleX = mix(1.03, 0.96, clamp((t - 950) / 90));
      scaleY = mix(0.96, 1.06, clamp((t - 950) / 90));
      earSquish = 1 - easeOutCubic((t - 950) / 65);
      eyeMode = 'squint';
      tongueOpen = easeOutCubic((t - 950) / 60);
      collarVis = smoothStep((t - 950) / 70);
    } else if (t < 1_130) {
      const p = smoothStep((t - 1_040) / 90);
      dropY = mix(-10, 4, p);
      scaleX = mix(0.96, 1.035, p);
      scaleY = mix(1.06, 0.965, p);
      eyeMode = 'open';
      tongueOpen = 1;
      collarVis = 1;
    } else {
      const p = smoothStep((t - 1_130) / 90);
      dropY = mix(4, 0, p);
      scaleX = mix(1.035, 1.0, p);
      scaleY = mix(0.965, 1.0, p);
      eyeMode = 'open';
      tongueOpen = 1;
      collarVis = 1;
    }
  } else if (t < 2_300) {
    // #12–#23：开心停留并在 #14（1400ms）、#16（1585ms）完成招牌双眨眼。
    pawLift = 0.38;
    const breath = Math.sin((t - 1_220) * 0.0055);
    dropY = breath * 0.9;
    scaleX = 1 + breath * 0.006;
    scaleY = 1 - breath * 0.006;
    tongueOpen = 1;
    collarVis = 1;
    const blink1 = t >= 1_400 && t < 1_495;
    const blink2 = t >= 1_585 && t < 1_680;
    eyeMode = blink1 || blink2 ? 'blink' : 'open';
  } else {
    // 2300–3000ms：收舌、收爪、头部从正脸平滑转回正常 3/4 待机坐姿。
    const p = clamp((t - 2_300) / (entranceMs - 2_300));
    dropY = 0;
    tongueOpen = 1 - smoothStep(p / 0.42);
    sideMix = smoothStep((p - 0.1) / 0.72);
    collarVis = 1;
    pawLift = mix(0.38, 0, easeInCubic(p / 0.42));
    pawAlpha = 1 - smoothStep((p - 0.22) / 0.26);
    torsoAlpha = smoothStep((p - 0.22) / 0.48);
  }

  // 「粗现」在 #9 弹出，随原图节奏轻微手绘抖动，收尾阶段淡出。
  if (t >= 950 && t < 2_620) {
    if (t < 1_100) {
      const p = clamp((t - 950) / 150);
      textScale = easeOutBack(p, 2.2);
      textAlpha = smoothStep(p / 0.35);
    } else if (t < 2_300) {
      textScale = 1;
      textAlpha = 1;
    } else {
      const out = smoothStep((t - 2_300) / 320);
      textScale = mix(1, 0.9, out);
      textAlpha = 1 - out;
    }
    textWobble = Math.floor((t - 950) / 180) % 2;
    sparkAlpha = bell(t, 950, 1_020, 1_220);
  }

  return {
    chairDy, chairRotDeg,
    pawLift, pawAlpha,
    dropY, scaleX, scaleY, earSquish, earPop,
    eyeMode, tongueOpen, sideMix, torsoAlpha, collarVis,
    clipBehindDesk: t < 2_350,
    textAlpha, textScale, textWobble, sparkAlpha,
  };
}

export function drawEntrance(
  ctx: CanvasRenderingContext2D,
  elapsedMs: number,
  character: Character,
  workstation: Workstation,
): void {
  const pose = poseAt(clamp(elapsedMs, 0, entranceMs));
  const isBubu = character === '布布';

  // 1. 转椅：开场窸窣晃动时随小熊一起微摆。
  const chairCamera = pose.chairDy !== 0 || pose.chairRotDeg !== 0
    ? new DOMMatrix()
      .translate(chairPivot.x, chairPivot.y + pose.chairDy * 2)
      .rotate(pose.chairRotDeg)
      .translate(-chairPivot.x, -chairPivot.y)
    : undefined;
  drawSceneChair(ctx, character, chairCamera ? { camera: chairCamera } : undefined);

  // 2. 钻出阶段的躯干与项圈（键盘后方图层）。
  let bodyPaths: Path2D[] = [];
  ctx.save();
  if (pose.clipBehindDesk) clipAboveKeyboard(ctx, -0.5);
  ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);
  ctx.fillStyle = colors[character].fur;
  ctx.strokeStyle = ink;
  ctx.lineWidth = outlineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (pose.torsoAlpha > 0.01) {
    bodyPaths = drawRestingTorsoAndPaw(ctx, character, pose.torsoAlpha);
  }
  if (pose.torsoAlpha < 0.99) {
    const entranceTorso = new Path2D();
    entranceTorso.moveTo(74, 144);
    entranceTorso.bezierCurveTo(64, 155, 62, 173, 66, 188);
    entranceTorso.lineTo(178, 188);
    entranceTorso.bezierCurveTo(182, 173, 180, 155, 170, 144);
    entranceTorso.closePath();

    const torsoTransform = new DOMMatrix()
      .translate(122, 145 + pose.dropY)
      .scale(pose.scaleX, pose.scaleY)
      .translate(-122, -145);

    ctx.save();
    ctx.globalAlpha *= 1 - pose.torsoAlpha;
    ctx.transform(torsoTransform.a, torsoTransform.b, torsoTransform.c, torsoTransform.d, torsoTransform.e, torsoTransform.f);
    ctx.fill(entranceTorso);
    ctx.stroke(entranceTorso);
    ctx.restore();

    const transformedTorso = new Path2D();
    transformedTorso.addPath(entranceTorso, torsoTransform);
    bodyPaths.push(transformedTorso);
  }

  if (!isBubu && pose.collarVis > 0.01) {
    ctx.save();
    ctx.globalAlpha *= pose.collarVis;
    ctx.translate(120, 150 + pose.dropY);
    ctx.scale(pose.scaleX, pose.scaleY);
    ctx.translate(-120, -150);
    ctx.translate(mix(6, 0, pose.sideMix), 0);
    ctx.fillStyle = ink;
    ctx.fill(collar);
    ctx.restore();
  }
  ctx.restore();

  // 3. 键盘与鼠标：固定在前景，支持出场期间按键帽仍实时响应。
  drawWorkstation(ctx, workstation, character);

  // 4. 头部：钻出期严格裁在键盘后沿上方，落座后与 bearScene.ts 绘制层级一致。
  ctx.save();
  if (pose.clipBehindDesk) clipAboveKeyboard(ctx, -0.5);
  ctx.transform(bearToScene.a, bearToScene.b, bearToScene.c, bearToScene.d, bearToScene.e, bearToScene.f);
  ctx.strokeStyle = ink;
  ctx.lineWidth = outlineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const headTransform = new DOMMatrix()
    .translate(120, 145 + pose.dropY)
    .scale(pose.scaleX, pose.scaleY)
    .translate(-120, -145);
  ctx.transform(headTransform.a, headTransform.b, headTransform.c, headTransform.d, headTransform.e, headTransform.f);

  const paths = isBubu ? bubuHead : bubuHeadWhileRubbing(pose.sideMix);
  const baseLeftEarX = mix(69, isBubu ? 66 : 67, pose.sideMix);
  const baseRightEarX = mix(175, 173, pose.sideMix);
  const leftEarX = mix(baseLeftEarX, 55, pose.earSquish);
  const leftEarY = mix((isBubu ? 40 : 41) - pose.earPop * 3.5, 59, pose.earSquish);
  const rightEarX = mix(baseRightEarX, 189, pose.earSquish);
  const rightEarY = mix((isBubu ? 40 : mix(41, 40, pose.sideMix)) - pose.earPop * 3.5, 59, pose.earSquish);
  const leftEarTilt = mix(-0.32, -0.95, pose.earSquish);
  const rightEarTilt = mix(mix(0.32, 0.35, pose.sideMix), 0.95, pose.earSquish);
  const earSqX = mix(1, 0.78, pose.earSquish);
  const earSqY = mix(1, 1.12, pose.earSquish);

  if (isBubu) {
    drawBubuEar(ctx, leftEarX, leftEarY, leftEarTilt, earSqX, earSqY);
    drawBubuEar(ctx, rightEarX, rightEarY, rightEarTilt, earSqX, earSqY);
  } else {
    drawYierEar(ctx, leftEarX, leftEarY, mix(15.6, 15.2, pose.sideMix), 15.8, leftEarTilt, earSqX, earSqY);
    if (pose.sideMix < 0.5) {
      drawYierEar(ctx, rightEarX, rightEarY, 15.6, 15.8, rightEarTilt, earSqX, earSqY);
    }
  }

  ctx.fillStyle = colors[character].fur;
  ctx.fill(paths.outline);

  ctx.save();
  ctx.clip(paths.outline);
  ctx.fillStyle = colors[character].blush;
  oval(
    ctx,
    mix(72.5, 56.5, pose.sideMix),
    mix(129.5, 128, pose.sideMix),
    mix(14.5, 14.2, pose.sideMix),
    mix(14.7, 14.8, pose.sideMix),
    mix(0, -0.19, pose.sideMix),
  );
  oval(
    ctx,
    mix(171.5, 155.5, pose.sideMix),
    mix(129.5, 130.5, pose.sideMix),
    mix(14.5, 14.7, pose.sideMix),
    mix(14.7, 14.6, pose.sideMix),
  );
  ctx.restore();

  if (isBubu) {
    ctx.save();
    if (pose.sideMix > 0.5) ctx.clip(bubuHeadStrokeClip, 'evenodd');
    ctx.stroke(paths.cheeks);
    if (bodyPaths.length > 0) {
      const toHead = headTransform.inverse();
      for (const body of bodyPaths) {
        const outside = new Path2D();
        outside.rect(0, 0, 240, 220);
        outside.addPath(body, toHead);
        ctx.clip(outside, 'evenodd');
      }
    }
    ctx.stroke(paths.chin);
    ctx.restore();
  } else {
    ctx.stroke(paths.outline);
    if (pose.sideMix >= 0.5) {
      drawYierEar(ctx, rightEarX, rightEarY, mix(15.6, 16.6, pose.sideMix), mix(15.8, 16.1, pose.sideMix),
        rightEarTilt, earSqX, earSqY);
    }
  }

  // 五官：正脸（+11）平滑过渡到正常待机视线。
  ctx.save();
  ctx.translate(mix(11, 0, pose.sideMix), 0);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  const leftEyeY = mix(109, 108.5, pose.sideMix);
  const rightEyeY = mix(109, 109.5, pose.sideMix);

  if (pose.eyeMode === 'squint') {
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(79, leftEyeY - 5);
    ctx.lineTo(90, leftEyeY);
    ctx.lineTo(79, leftEyeY + 5);
    ctx.moveTo(143, rightEyeY - 5);
    ctx.lineTo(132, rightEyeY);
    ctx.lineTo(143, rightEyeY + 5);
    ctx.stroke();
  } else if (pose.eyeMode === 'blink') {
    ctx.beginPath();
    ctx.roundRect(76.5, leftEyeY - 1.8, 16, 3.6, 1.8);
    ctx.roundRect(129.5, rightEyeY - 1.8, 16, 3.6, 1.8);
    ctx.fill();
  } else {
    oval(ctx, 84.5, leftEyeY, mix(7, 6.9, pose.sideMix), 7.2);
    oval(ctx, 137.5, rightEyeY, mix(7, 7.1, pose.sideMix), 7.2);
  }

  ctx.lineWidth = 2.9;
  if (pose.tongueOpen > 0.02) {
    const height = 12.2 * pose.tongueOpen;
    const width = 6.2;
    ctx.beginPath();
    ctx.moveTo(111 - width, 114.8);
    ctx.bezierCurveTo(111 - width, 114.8 + height, 111 + width, 114.8 + height, 111 + width, 114.8);
    ctx.closePath();
    ctx.fillStyle = '#f2959d';
    ctx.fill();
    ctx.lineWidth = 2.7;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(102.5, 112.5);
    ctx.bezierCurveTo(103.8, 117.2, 109, 117.2, 111, 112.8);
    ctx.bezierCurveTo(113, 117.2, 118.2, 117.2, 119.5, 112.5);
    ctx.stroke();
  } else {
    ctx.stroke(smile);
  }
  ctx.restore();
  ctx.restore();

  // 5. 扒在键盘后沿的两只小爪，放在键盘前景上方。
  drawRimPaws(ctx, character, pose.pawLift, pose.pawAlpha);

  // 6. 左上角手绘「粗现」字样。
  drawCuxianText(ctx, pose.textScale, pose.textAlpha, pose.textWobble, pose.sparkAlpha);
}
