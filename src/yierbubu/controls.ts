import { emitTo } from '@tauri-apps/api/event';
import { getCurrentWindow, LogicalSize, PhysicalPosition, availableMonitors } from '@tauri-apps/api/window';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { layoutIds } from '../keyboard/keyboard-layout';
import { syncRange } from '../settings/range';
import { loadPreferences, resetPreferences, updatePreferences } from './preferences';

export async function setupYierbubuControls(): Promise<void> {
  const input = (id: string) => document.getElementById(id) as HTMLInputElement;
  const select = (id: string) => document.getElementById(id) as HTMLSelectElement;
  const character = select('yb-character');
  const response = input('yb-input');
  const projection = input('yb-projection');
  const direction = select('yb-direction');
  const layout = select('yb-keyboard-layout');
  layout.innerHTML = layoutIds.map(id => `<option value="${id}">${id} 键</option>`).join('');
  const size = input('yb-size');
  const opacity = input('yb-opacity');
  const target = () => WebviewWindow.getByLabel('yierbubu');
  const output = (id: string, value: number) => { (document.getElementById(id) as HTMLOutputElement).value = `${value}%`; };
  const refresh = async () => {
    const prefs = loadPreferences();
    character.value = prefs.character;
    response.checked = prefs.inputEnabled;
    projection.checked = prefs.keyProjection;
    direction.value = prefs.devicesFacePet ? 'reverse' : 'normal';
    layout.value = prefs.keyboardLayout;
    syncRange(size, prefs.scale);
    syncRange(opacity, prefs.opacity);
    output('yb-size-value', prefs.scale);
    output('yb-opacity-value', prefs.opacity);
  };
  character.onchange = () => { void updatePreferences({ character: character.value === '布布' ? '布布' : '一二' }); };
  response.onchange = () => { void updatePreferences({ inputEnabled: response.checked }); };
  projection.onchange = () => { void updatePreferences({ keyProjection: projection.checked }); };
  direction.onchange = () => { void updatePreferences({ devicesFacePet: direction.value === 'reverse' }); };
  layout.onchange = () => {
    const keyboardLayout = layoutIds.find(id => id === layout.value);
    if (keyboardLayout) void updatePreferences({ keyboardLayout });
  };
  let resizeQueue = Promise.resolve();
  size.oninput = () => { output('yb-size-value', Number(size.value)); };
  size.onchange = () => {
    const scale = Number(size.value);
    resizeQueue = resizeQueue.then(async () => {
      const win = await target();
      if (!win) return;
      await resizePetWindow(win, scale);
      await updatePreferences({ scale });
    }).catch(() => { void refresh(); });
  };
  opacity.oninput = () => { const value = Number(opacity.value); output('yb-opacity-value', value); void updatePreferences({ opacity: value }); };
  const settingsWindow = getCurrentWindow();
  window.addEventListener('yierbubu-settings-refresh', () => { void refresh(); });
  await settingsWindow.onFocusChanged(({ payload }) => { if (payload) void refresh(); });
  await refresh();
}

/** 恢复默认时同步窗口属性、角色和交互状态。 */
export async function resetYierbubuControls(): Promise<void> {
  const prefs = resetPreferences();
  const target = await WebviewWindow.getByLabel('yierbubu');
  if (target) {
    await resizePetWindow(target, prefs.scale);
    await emitTo('yierbubu', 'pet-preferences', prefs);
  }
  window.dispatchEvent(new Event('yierbubu-settings-refresh'));
}

/** 调整尺寸时保持右下角位置，并将窗口限制在当前屏幕内。 */
async function resizePetWindow(target: WebviewWindow, scale: number): Promise<void> {
  const [position, oldSize, monitors] = await Promise.all([target.outerPosition(), target.outerSize(), availableMonitors()]);
  await target.setSize(new LogicalSize(600 * scale / 100, 500 * scale / 100));
  const newSize = await target.outerSize();
  const monitor = monitors.find(m => position.x >= m.workArea.position.x && position.x < m.workArea.position.x + m.workArea.size.width && position.y >= m.workArea.position.y && position.y < m.workArea.position.y + m.workArea.size.height);
  if (monitor) {
    const area = monitor.workArea;
    const x = Math.max(area.position.x, Math.min(position.x + oldSize.width - newSize.width, area.position.x + area.size.width - newSize.width));
    const y = Math.max(area.position.y, Math.min(position.y + oldSize.height - newSize.height, area.position.y + area.size.height - newSize.height));
    await target.setPosition(new PhysicalPosition(x, y));
  }
}
