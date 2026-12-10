import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow, availableMonitors, LogicalSize, PhysicalPosition } from '@tauri-apps/api/window';
import { emitMenuOpen } from '../core/bus';
import { watchPetDesktopOptions } from '../core/desktopOptions';
import { keyCode } from './keyCodes';
import { loadPreferences, type PetPreferences } from './preferences';
export type { PetPreferences } from './preferences';

export interface PetSettings {
  preferences: PetPreferences;
  inputEnabled: boolean;
  linuxInput?: 'running' | 'wayland' | 'unavailable';
}

type Input = { kind: string; code: number; down: boolean; x: number; y: number; delta: number };
async function placeWindowInDefaultCorner(): Promise<void> {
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
    } else await placeWindowInDefaultCorner();
  } catch { await placeWindowInDefaultCorner(); }
  await win.onMoved(({ payload }) => localStorage.setItem('yierbubu.position', JSON.stringify({ x: payload.x, y: payload.y })));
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
    let locked = false;
    void watchPetDesktopOptions(value => { locked = value; });
    void restoreWindow();
    return {
      startDragging: async () => { if (!locked) await win.startDragging(); },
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
      await emitMenuOpen('yierbubu', Number(args?.x) || 0, Number(args?.y) || 0);
      return undefined as T;
    }
    return undefined as T;
  } },
} : undefined;
