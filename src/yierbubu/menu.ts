import './menu.css';
import { emitTo } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { loadPreferences } from './preferences';

const win = getCurrentWindow();
const items = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
const input = document.querySelector<HTMLButtonElement>('[data-action="input"]')!;
const through = document.querySelector<HTMLButtonElement>('[data-action="through"]')!;

function refresh() {
  const prefs = loadPreferences();
  input.textContent = prefs.inputEnabled ? '暂停键鼠响应' : '恢复键鼠响应';
  through.textContent = prefs.clickThrough ? '关闭鼠标穿透' : '开启鼠标穿透';
  items[0].focus({ preventScroll: true });
}

async function dismiss(action?: string) {
  await win.hide();
  if (action) await emitTo('yierbubu', 'yierbubu-menu-action', action);
}

for (const item of items) item.addEventListener('click', () => { void dismiss(item.dataset.action); });
document.addEventListener('keydown', event => {
  const current = items.indexOf(document.activeElement as HTMLButtonElement);
  let next: number;
  switch (event.key) {
    case 'Escape':
    case 'Tab': event.preventDefault(); void dismiss(); return;
    case 'Home': next = 0; break;
    case 'End': next = items.length - 1; break;
    case 'ArrowDown': next = (current + 1) % items.length; break;
    case 'ArrowUp': next = (current - 1 + items.length) % items.length; break;
    default: return;
  }
  event.preventDefault();
  items[next].focus();
});
document.addEventListener('contextmenu', event => event.preventDefault());
void win.onFocusChanged(({ payload }) => { if (payload) refresh(); else void win.hide(); });
if (document.hasFocus()) refresh();
