import { emitTo } from '@tauri-apps/api/event';
import { defaultLayout, layoutIds, type LayoutId } from './keyboard-layout';

export interface KeyboardPreferences {
  keyboardLayout: LayoutId;
  inputEnabled: boolean;
  keyProjection: boolean;
  devicesFacePet: boolean;
}

const defaults: KeyboardPreferences = {
  keyboardLayout: defaultLayout, inputEnabled: true, keyProjection: true, devicesFacePet: true,
};

export function loadKeyboardPreferences(): KeyboardPreferences {
  const layout = localStorage.getItem('keyboard.keyboardLayout');
  return {
    keyboardLayout: layoutIds.find(id => id === layout) ?? defaults.keyboardLayout,
    inputEnabled: localStorage.getItem('keyboard.inputEnabled') !== 'false',
    keyProjection: localStorage.getItem('keyboard.keyProjection') !== 'false',
    devicesFacePet: localStorage.getItem('keyboard.devicesFacePet') !== 'false',
  };
}

export function updateKeyboardPreferences(change: Partial<KeyboardPreferences>): Promise<void> {
  for (const [key, value] of Object.entries(change)) localStorage.setItem(`keyboard.${key}`, String(value));
  return emitTo('keyboard', 'keyboard-preferences', loadKeyboardPreferences());
}

export function resetKeyboardPreferences(): Promise<void> {
  for (const key of Object.keys(defaults)) localStorage.removeItem(`keyboard.${key}`);
  return emitTo('keyboard', 'keyboard-preferences', defaults);
}
