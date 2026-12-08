export interface PetPreferences {
  character: '一二' | '布布';
  scale: number;
  opacity: number;
  alwaysOnTop: boolean;
  keyProjection: boolean;
  devicesFacePet: boolean;
  inputEnabled: boolean;
  clickThrough: boolean;
}

const defaults: PetPreferences = {
  character: '一二', scale: 60, opacity: 100, alwaysOnTop: true,
  keyProjection: false, devicesFacePet: false, inputEnabled: true, clickThrough: false,
};
const key = 'yierbubu.preferences';
export function loadPreferences(): PetPreferences {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<PetPreferences>;
    return {
      character: stored.character === '布布' ? '布布' : '一二',
      scale: Number.isFinite(stored.scale) ? Math.max(25, Math.min(150, Number(stored.scale))) : defaults.scale,
      opacity: Number.isFinite(stored.opacity) ? Math.max(20, Math.min(100, Number(stored.opacity))) : defaults.opacity,
      alwaysOnTop: stored.alwaysOnTop !== false,
      keyProjection: stored.keyProjection === true,
      devicesFacePet: stored.devicesFacePet === true,
      inputEnabled: stored.inputEnabled !== false,
      clickThrough: stored.clickThrough === true,
    };
  } catch { return { ...defaults }; }
}
export function savePreferences(value: PetPreferences): void { localStorage.setItem(key, JSON.stringify(value)); }
