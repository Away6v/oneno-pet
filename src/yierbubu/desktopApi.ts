import { invoke, isTauri } from '@tauri-apps/api/core';
import { emitTo } from '@tauri-apps/api/event';
import { getCurrentWindow, availableMonitors, LogicalSize, PhysicalPosition } from '@tauri-apps/api/window';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { loadPreferences, savePreferences, type PetPreferences } from './preferences';
export type { PetPreferences } from './preferences';

export interface PetSettings {
  preferences: PetPreferences;
  inputEnabled: boolean;
  linuxInput?: 'running' | 'wayland' | 'unavailable';
}

type Input = { kind: string; code: number; down: boolean; x: number; y: number; delta: number };
const codeNames: Record<number, string> = {
  8:'Backspace', 9:'Tab', 13:'Enter', 20:'CapsLock', 27:'Escape', 32:'Space',
  37:'ArrowLeft', 38:'ArrowUp', 39:'ArrowRight', 40:'ArrowDown',
  91:'MetaLeft', 92:'MetaRight', 160:'ShiftLeft', 161:'ShiftRight',
  162:'ControlLeft', 163:'ControlRight', 164:'AltLeft', 165:'AltRight',
  186:'Semicolon', 187:'Equal', 188:'Comma', 189:'Minus', 190:'Period',
  191:'Slash', 220:'Backslash', 219:'BracketLeft', 221:'BracketRight', 222:'Quote',
};
function keyCode(code: number): string | undefined {
  if (code >= 65 && code <= 90) return `Key${String.fromCharCode(code)}`;
  if (code >= 48 && code <= 57) return `Digit${String.fromCharCode(code)}`;
  return codeNames[code];
}

async function resetPosition(): Promise<void> {
  const win = getCurrentWindow();
  const monitors = await availableMonitors();
  const monitor = monitors[0];
  if (!monitor) return;
  const size = await win.outerSize();
  const area = monitor.workArea;
  await win.setPosition(new PhysicalPosition(
    area.position.x + Math.max(0, area.size.width - size.width - 24),
    area.position.y + Math.max(0, area.size.height - size.height - 24),
  ));
}

async function restoreWindow(): Promise<void> {
  const win = getCurrentWindow();
  const prefs = loadPreferences();
  await win.setSize(new LogicalSize(600 * prefs.scale / 100, 500 * prefs.scale / 100));
  await win.setAlwaysOnTop(prefs.alwaysOnTop);
  await win.setIgnoreCursorEvents(prefs.clickThrough);
  const monitors = await availableMonitors();
  try {
    const position = JSON.parse(localStorage.getItem('yierbubu.position') ?? 'null') as { x: number; y: number } | null;
    const monitor = position && monitors.find(m =>
      position.x >= m.workArea.position.x && position.y >= m.workArea.position.y &&
      position.x < m.workArea.position.x + m.workArea.size.width && position.y < m.workArea.position.y + m.workArea.size.height);
    if (position && Number.isFinite(position.x) && Number.isFinite(position.y) && monitor) {
      const size = await win.outerSize();
      const area = monitor.workArea;
      await win.setPosition(new PhysicalPosition(
        Math.max(area.position.x, Math.min(position.x, area.position.x + area.size.width - size.width)),
        Math.max(area.position.y, Math.min(position.y, area.position.y + area.size.height - size.height)),
      ));
    } else await resetPosition();
  } catch { await resetPosition(); }
  await win.onMoved(({ payload }) => localStorage.setItem('yierbubu.position', JSON.stringify({ x: payload.x, y: payload.y })));
}

async function handleTrayAction(action: string): Promise<void> {
  const win = getCurrentWindow();
  const prefs = loadPreferences();
  if (action === 'yierbubu-input') {
    prefs.inputEnabled = !prefs.inputEnabled;
    savePreferences(prefs);
    await emitTo('yierbubu', 'pet-input-enabled', prefs.inputEnabled);
  } else if (action === 'yierbubu-through') {
    prefs.clickThrough = !prefs.clickThrough;
    await win.setIgnoreCursorEvents(prefs.clickThrough);
    savePreferences(prefs);
  } else if (action === 'yierbubu-reset') await resetPosition();
  else if (action === 'yierbubu-exit') {
    await invoke('set_mode_visible', { mode: 'yierbubu', visible: true });
    await emitTo('yierbubu', 'pet-exit');
  }
}

async function handleMenuAction(action: string): Promise<void> {
  const win = getCurrentWindow();
  const prefs = loadPreferences();
  if (action === 'settings') await emitTo('settings', 'yierbubu-open-settings');
  else if (action === 'hide') await invoke('set_mode_visible', { mode: 'yierbubu', visible: false });
  else if (action === 'input') {
    prefs.inputEnabled = !prefs.inputEnabled;
    savePreferences(prefs);
    await emitTo('yierbubu', 'pet-input-enabled', prefs.inputEnabled);
  } else if (action === 'through') {
    prefs.clickThrough = !prefs.clickThrough;
    await win.setIgnoreCursorEvents(prefs.clickThrough);
    savePreferences(prefs);
  } else if (action === 'reset') await resetPosition();
  else if (action === 'exit') await emitTo('yierbubu', 'pet-exit');
}

async function openMenu(x: number, y: number): Promise<void> {
  const win = getCurrentWindow();
  const menu = await WebviewWindow.getByLabel('yierbubu-menu');
  if (!menu) throw new Error('找不到一二布布快捷菜单');
  const [origin, scale, size, monitors] = await Promise.all([
    win.innerPosition(), win.scaleFactor(), menu.outerSize(), availableMonitors(),
  ]);
  const anchorX = origin.x + x * scale;
  const anchorY = origin.y + y * scale;
  const monitor = monitors.find(m => anchorX >= m.workArea.position.x && anchorY >= m.workArea.position.y &&
    anchorX < m.workArea.position.x + m.workArea.size.width && anchorY < m.workArea.position.y + m.workArea.size.height);
  let left = anchorX;
  let top = anchorY;
  if (monitor) {
    const area = monitor.workArea;
    const fit = (anchor: number, start: number, span: number, length: number) => {
      const end = start + span;
      return Math.max(start, Math.min(anchor + length > end ? anchor - length : anchor, Math.max(start, end - length)));
    };
    left = fit(anchorX, area.position.x, area.size.width, size.width);
    top = fit(anchorY, area.position.y, area.size.height, size.height);
  }
  await menu.setPosition(new PhysicalPosition(Math.round(left), Math.round(top)));
  await menu.show();
  await menu.setFocus();
}

function adaptInput(callback: (event: { payload: unknown }) => void): Promise<() => void> {
  let last: { x: number; y: number } | undefined;
  return getCurrentWindow().listen<Input>('desktop-input', ({ payload }) => {
    if (payload.kind === 'key') {
      const code = keyCode(payload.code);
      callback({ payload: code ? { kind: 'key', code, down: payload.down } : { kind: 'activity' } });
    } else if (payload.kind === 'move') {
      const dx = last ? payload.x - last.x : 0;
      const dy = last ? payload.y - last.y : 0;
      last = { x: payload.x, y: payload.y };
      callback({ payload: { kind: 'mouse', dx, dy } });
    } else callback({ payload: { kind: 'activity' } });
  });
}

export const tauri = isTauri() ? {
  window: { getCurrentWindow() {
    const win = getCurrentWindow();
    void restoreWindow();
    void win.listen<string>('yierbubu-tray-action', ({ payload }) => { void handleTrayAction(payload); });
    void win.listen<string>('yierbubu-menu-action', ({ payload }) => { void handleMenuAction(payload); });
    return {
      startDragging: () => win.startDragging(),
      hide: () => invoke<void>('set_mode_visible', { mode: 'yierbubu', visible: false }),
      show: () => invoke<void>('set_mode_visible', { mode: 'yierbubu', visible: true }),
      listen<T>(event: string, callback: (event: { payload: T }) => void): Promise<() => void> {
        if (event === 'pet-input') return adaptInput(callback as (event: { payload: unknown }) => void);
        return win.listen<T>(event, callback);
      },
    };
  } },
  core: { async invoke<T>(command: string, _args?: Record<string, unknown> | ArrayBuffer): Promise<T> {
    if (command === 'get_pet_settings') {
      const preferences = loadPreferences();
      return { preferences, inputEnabled: preferences.inputEnabled } as T;
    }
    if (command === 'open_pet_menu') {
      const args = _args as { x?: number; y?: number } | undefined;
      await openMenu(Number(args?.x) || 0, Number(args?.y) || 0);
      return undefined as T;
    }
    return undefined as T;
  } },
} : undefined;
