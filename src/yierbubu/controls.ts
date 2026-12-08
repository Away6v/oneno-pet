import { invoke } from '@tauri-apps/api/core';
import { emitTo } from '@tauri-apps/api/event';
import { getCurrentWindow, LogicalSize, PhysicalPosition, availableMonitors } from '@tauri-apps/api/window';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { loadPreferences, savePreferences, type PetPreferences } from './preferences';

export async function setupYierbubuControls(): Promise<void> {
  const input = (id: string) => document.getElementById(id) as HTMLInputElement;
  const select = (id: string) => document.getElementById(id) as HTMLSelectElement;
  const visible = input('yb-visible');
  const character = select('yb-character');
  const response = input('yb-input');
  const projection = input('yb-projection');
  const direction = select('yb-direction');
  const top = input('yb-top');
  const through = input('yb-through');
  const size = input('yb-size');
  const opacity = input('yb-opacity');
  const target = () => WebviewWindow.getByLabel('yierbubu');
  const output = (id: string, value: number) => { (document.getElementById(id) as HTMLOutputElement).value = `${value}%`; };
  let visibilityVersion = 0;
  const refresh = async () => {
    const version = visibilityVersion;
    const prefs = loadPreferences();
    character.value = prefs.character;
    response.checked = prefs.inputEnabled;
    projection.checked = prefs.keyProjection;
    direction.value = prefs.devicesFacePet ? 'reverse' : 'normal';
    top.checked = prefs.alwaysOnTop;
    through.checked = prefs.clickThrough;
    size.value = String(prefs.scale);
    opacity.value = String(prefs.opacity);
    output('yb-size-value', prefs.scale);
    output('yb-opacity-value', prefs.opacity);
    const win = await target();
    const isVisible = win ? await win.isVisible() : false;
    if (version === visibilityVersion) visible.checked = isVisible;
  };
  const update = async (change: Partial<PetPreferences>) => {
    const prefs = { ...loadPreferences(), ...change };
    savePreferences(prefs);
    await emitTo('yierbubu', 'pet-preferences', prefs);
    if (change.inputEnabled !== undefined) await emitTo('yierbubu', 'pet-input-enabled', prefs.inputEnabled);
  };
  visible.onchange = async () => {
    visible.disabled = true;
    try {
      const win = await target();
      if (!win) { visible.checked = false; return; }
      if (visible.checked) {
        await invoke('set_mode_visible', { mode: 'yierbubu', visible: true });
        await emitTo('yierbubu', 'pet-show');
      } else await invoke('set_mode_visible', { mode: 'yierbubu', visible: false });
    } catch { void refresh(); }
    finally { visible.disabled = false; }
  };
  character.onchange = () => { void update({ character: character.value === '布布' ? '布布' : '一二' }); };
  response.onchange = () => { void update({ inputEnabled: response.checked }); };
  projection.onchange = () => { void update({ keyProjection: projection.checked }); };
  direction.onchange = () => { void update({ devicesFacePet: direction.value === 'reverse' }); };
  top.onchange = async () => {
    try { const win = await target(); if (!win) throw new Error(); await win.setAlwaysOnTop(top.checked); await update({ alwaysOnTop: top.checked }); }
    catch { top.checked = !top.checked; }
  };
  through.onchange = async () => {
    try { const win = await target(); if (!win) throw new Error(); await win.setIgnoreCursorEvents(through.checked); await update({ clickThrough: through.checked }); }
    catch { through.checked = !through.checked; }
  };
  let resizeQueue = Promise.resolve();
  size.oninput = () => { output('yb-size-value', Number(size.value)); };
  size.onchange = () => {
    const scale = Number(size.value);
    resizeQueue = resizeQueue.then(async () => {
      const win = await target();
      if (!win) return;
      const [position, oldSize, monitors] = await Promise.all([win.outerPosition(), win.outerSize(), availableMonitors()]);
      await win.setSize(new LogicalSize(600 * scale / 100, 500 * scale / 100));
      const newSize = await win.outerSize();
      const monitor = monitors.find(m => position.x >= m.workArea.position.x && position.x < m.workArea.position.x + m.workArea.size.width && position.y >= m.workArea.position.y && position.y < m.workArea.position.y + m.workArea.size.height);
      if (monitor) {
        const area = monitor.workArea;
        const x = Math.max(area.position.x, Math.min(position.x + oldSize.width - newSize.width, area.position.x + area.size.width - newSize.width));
        const y = Math.max(area.position.y, Math.min(position.y + oldSize.height - newSize.height, area.position.y + area.size.height - newSize.height));
        await win.setPosition(new PhysicalPosition(x, y));
      }
      await update({ scale });
    }).catch(() => { void refresh(); });
  };
  opacity.oninput = () => { const value = Number(opacity.value); output('yb-opacity-value', value); void update({ opacity: value }); };
  const settingsWindow = getCurrentWindow();
  await settingsWindow.listen<boolean>('yierbubu-visibility-changed', ({ payload }) => { visibilityVersion++; visible.checked = payload; });
  await settingsWindow.onFocusChanged(({ payload }) => { if (payload) void refresh(); });
  await refresh();
}
