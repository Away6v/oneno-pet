import './style.css';
import * as THREE from 'three';
import { emitTo } from '@tauri-apps/api/event';
import { currentMonitor, getCurrentWindow, LogicalSize, PhysicalPosition } from '@tauri-apps/api/window';
import { createDeskScene } from './desk';
import { createDevices } from './devices';
import { defaultLayout, layoutIds, layouts, type LayoutId } from './keyboard-layout';

type DesktopInput =
  | { kind: 'key' | 'button'; code: number; down: boolean }
  | { kind: 'move'; x: number; y: number }
  | { kind: 'wheel'; delta: number };

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = '<div class="desk-visual"><canvas id="devices"></canvas></div><div id="area-border" aria-hidden="true"></div>';
const visual = app.querySelector<HTMLDivElement>('.desk-visual')!;
const canvas = app.querySelector<HTMLCanvasElement>('#devices')!;
const areaBorder = app.querySelector<HTMLDivElement>('#area-border')!;
areaBorder.hidden = localStorage.getItem('keyboard.showArea') !== 'true';
const win = getCurrentWindow();
void win.setIgnoreCursorEvents(localStorage.getItem('keyboard.clickThrough') === 'true');
const storedLayout = localStorage.getItem('keyboard.keyboardLayout');
const initialLayout = layoutIds.find(id => id === storedLayout) ?? defaultLayout;
const storedPercent = (key: string, min: number, max: number) => {
  const stored = localStorage.getItem(key);
  const value = stored === null ? 100 : Number(stored);
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 100;
};
let petSize = storedPercent('keyboard.petSize', 20, 150);
let petOpacity = storedPercent('keyboard.petOpacity', 20, 100);
const savedAngle = Number(localStorage.getItem('keyboard.viewAngle') ?? 0);
let viewAngle = Number.isFinite(savedAngle) ? THREE.MathUtils.clamp(savedAngle, -15, 15) : 0;

async function resizePet(percent: number) {
  const [monitor, position, previousSize] = await Promise.all([currentMonitor(), win.outerPosition(), win.outerSize()]);
  await win.setSize(new LogicalSize(312 * percent / 100, 145 * percent / 100));
  if (!monitor) return;
  const size = await win.outerSize();
  const area = monitor.workArea;
  const x = Math.max(area.position.x, Math.min(position.x + previousSize.width - size.width,
    area.position.x + area.size.width - size.width));
  const y = Math.max(area.position.y, Math.min(position.y + previousSize.height - size.height,
    area.position.y + area.size.height - size.height));
  if (x !== position.x || y !== position.y) await win.setPosition(new PhysicalPosition(x, y));
}

let resizeQueue = Promise.resolve();
async function openSettings() {
  await emitTo('settings', 'keyboard-open-settings');
}
app.addEventListener('contextmenu', event => { event.preventDefault(); void openSettings(); });
const ray = new THREE.Raycaster();
let pendingKey: { code: number; pointer: number; x: number; y: number } | undefined;
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(
    2 * (event.clientX - rect.left) / rect.width - 1,
    1 - 2 * (event.clientY - rect.top) / rect.height,
  ), stage.camera);
  const code = stage.keyboard.pickKey(ray);
  if (code !== undefined) {
    pendingKey = { code, pointer: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    return;
  }
  void win.startDragging();
});
canvas.addEventListener('pointermove', event => {
  if (!pendingKey || pendingKey.pointer !== event.pointerId) return;
  if (Math.hypot(event.clientX - pendingKey.x, event.clientY - pendingKey.y) <= 4) return;
  pendingKey = undefined;
  canvas.releasePointerCapture(event.pointerId);
  void win.startDragging();
});
canvas.addEventListener('pointerup', event => {
  if (!pendingKey || pendingKey.pointer !== event.pointerId || event.button !== 0) return;
  const { code } = pendingKey;
  pendingKey = undefined;
  if (heldKeys.has(code)) return;
  const now = performance.now();
  stage.keyboard.handleKey(code, true, now);
  stage.keyboard.handleKey(code, false, now);
});
canvas.addEventListener('lostpointercapture', () => { pendingKey = undefined; });

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

function createStage(id: LayoutId) {
  const layout = layouts[id];
  const desk = createDeskScene(layout);
  desk.setAngle(viewAngle);
  return { ...desk, ...createDevices(desk.devices, desk.scene, layout) };
}

function disposeStage(scene: THREE.Scene) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  scene.traverse(object => {
    if (object instanceof THREE.Mesh) {
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
      if (object instanceof THREE.InstancedMesh) object.dispose();
    } else if (object instanceof THREE.Sprite) {
      materials.add(object.material);
    }
  });
  for (const material of materials) {
    if ((material instanceof THREE.MeshBasicMaterial || material instanceof THREE.SpriteMaterial) && material.map) {
      textures.add(material.map);
    } else if (material instanceof THREE.ShaderMaterial && material.uniforms.atlas?.value instanceof THREE.Texture) {
      textures.add(material.uniforms.atlas.value);
    }
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
  scene.clear();
}

let stage = createStage(initialLayout);
const heldKeys = new Set<number>();
void win.listen<{ kind: string; value?: string | number | boolean }>('settings-change', ({ payload }) => {
  switch (payload.kind) {
    case 'layout': {
      const id = layoutIds.find(value => value === payload.value);
      if (!id) break;
      const next = createStage(id);
      const now = performance.now();
      // 切换布局时保留仍按住的键，不重复显示气泡。
      for (const code of heldKeys) next.keyboard.handleKey(code, true, now, false);
      disposeStage(stage.scene);
      stage = next;
      resize();
      break;
    }
    case 'top': void win.setAlwaysOnTop(Boolean(payload.value)); break;
    case 'area': areaBorder.hidden = payload.value !== true; break;
    case 'angle': {
      const value = Number(payload.value);
      if (Number.isFinite(value)) {
        viewAngle = THREE.MathUtils.clamp(value, -15, 15);
        stage.setAngle(viewAngle);
      }
      break;
    }
    case 'size': petSize = Number(payload.value); resize(); break;
    case 'size-commit': {
      const size = Number(payload.value);
      resizeQueue = resizeQueue.then(() => resizePet(size));
      break;
    }
    case 'opacity': petOpacity = Number(payload.value); updateOpacity(); break;
    case 'hide': void win.hide(); break;
  }
});

function resize() {
  const width = 312 * petSize / 100;
  const height = 330 * petSize / 100;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  stage.resize(width, height);
  renderer.setSize(width, height, false);
}
window.addEventListener('resize', resize);
resize();
void win.setAlwaysOnTop(localStorage.getItem('keyboard.topmost') !== 'false');
function updateOpacity() {
  visual.style.opacity = String(petOpacity / 100);
}
updateOpacity();
resizeQueue = resizeQueue.then(() => resizePet(petSize));

void win.listen<DesktopInput>('desktop-input', ({ payload }) => {
  const now = performance.now();
  switch (payload.kind) {
    case 'key':
      if (payload.down && payload.code !== 0x13) heldKeys.add(payload.code);
      else heldKeys.delete(payload.code);
      stage.keyboard.handleKey(payload.code, payload.down, now);
      break;
    case 'button':
      stage.mouse.button(payload.code, payload.down, now);
      break;
    case 'move':
      stage.mouse.move(payload.x, payload.y);
      break;
    case 'wheel':
      stage.mouse.scroll(payload.delta, now);
      break;
  }
});

let previous = performance.now();
renderer.setAnimationLoop(now => {
  const dt = THREE.MathUtils.clamp((now - previous) / 1000, 0, 0.05);
  previous = now;
  stage.keyboard.update(now, dt);
  stage.mouse.update(now, dt);
  renderer.render(stage.scene, stage.camera);
});
