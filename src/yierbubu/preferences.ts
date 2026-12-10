import { emitTo } from '@tauri-apps/api/event';
import { defaultLayout, layoutIds, type LayoutId } from '../keyboard/keyboard-layout';

export interface PetPreferences {
  character: '一二' | '布布';
  scale: number;
  opacity: number;
  keyProjection: boolean;
  devicesFacePet: boolean;
  inputEnabled: boolean;
  keyboardLayout: LayoutId;
}

const defaults: PetPreferences = {
  character: '一二', scale: 60, opacity: 100,
  keyProjection: false, devicesFacePet: false, inputEnabled: true,
  keyboardLayout: defaultLayout,
};
const key = 'yierbubu.preferences';
export function loadPreferences(): PetPreferences {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<PetPreferences>;
    return {
      character: stored.character === '布布' ? '布布' : '一二',
      scale: Number.isFinite(stored.scale) ? Math.max(25, Math.min(150, Number(stored.scale))) : defaults.scale,
      opacity: Number.isFinite(stored.opacity) ? Math.max(20, Math.min(100, Number(stored.opacity))) : defaults.opacity,
      keyProjection: stored.keyProjection === true,
      devicesFacePet: stored.devicesFacePet === true,
      inputEnabled: stored.inputEnabled !== false,
      keyboardLayout: layoutIds.find(id => id === stored.keyboardLayout) ?? defaultLayout,
    };
  } catch { return { ...defaults }; }
}
export function updatePreferences(change: Partial<PetPreferences>): Promise<void> {
  const value = { ...loadPreferences(), ...change };
  localStorage.setItem(key, JSON.stringify(value));
  return emitTo('yierbubu', 'pet-preferences', value);
}

export function resetPreferences(): PetPreferences {
  localStorage.removeItem(key);
  return { ...defaults };
}
