import { smoothStep } from './drawUtils';
import type { ChairMotion } from './swivelChair';

export const fishingEnterMs = 1_740;
export const fishingHandoff = 0.79;

export function fishingChairMotion(amount: number): ChairMotion {
  // 先退到桌沿外露出全身，停一拍之后才动脚。
  const push = Math.sin(Math.PI * smoothStep((amount - 0.04) / 0.27));
  const roll = smoothStep((amount - 0.08) / 0.23) * (1 - smoothStep((amount - 0.57) / 0.19));
  const swivel = smoothStep((amount - 0.21) / 0.52);
  const bank = Math.sin(Math.PI * swivel);
  const scale = 1 - 0.23 * roll;
  const camera = new DOMMatrix()
    .translate(315 + 18 * roll, 256 - 84 * roll + 4 * push)
    .rotate(-4 * bank)
    .scale(scale * (1 - 0.035 * bank), scale * (1 - 0.025 * push))
    .translate(-315, -256);

  return {
    camera,
    swivel,
    // 臀部先在坐垫上向靠背侧挪，脚离开坐面后重心再向桌边收回。
    weightShift: smoothStep((amount - 0.38) / 0.10) * (1 - smoothStep((amount - 0.56) / 0.18)),
    hipsForward: smoothStep((amount - 0.56) / 0.14) * (1 - smoothStep((amount - 0.72) / 0.07)),
    feet: [smoothStep((amount - 0.46) / 0.27), smoothStep((amount - 0.50) / 0.25)],
    tableReach: smoothStep((amount - 0.61) / 0.15),
    desk: smoothStep((amount - 0.60) / 0.16),
    scoop: smoothStep((amount - 0.65) / (fishingHandoff - 0.65)),
    seatBlend: smoothStep((amount - 0.08) / 0.14),
    headAlign: smoothStep((amount - 0.53) / 0.15),
    bodyScale: 1 + 0.14 * roll,
  };
}
