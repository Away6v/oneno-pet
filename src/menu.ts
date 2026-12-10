import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import { getCurrentWindow, availableMonitors, PhysicalPosition } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { loadConfig, saveConfig } from "./core/config";
import { setDesktopOptions, watchDesktopOptions, type DesktopOptions } from "./core/desktopOptions";
import {
  onConfigChanged,
  onAssetsChanged,
  onCountdownState,
  emitCountdownToggle,
  emitCountdownQuery,
  emitConfigChanged,
  emitSpeak,
} from "./core/bus";
import {
  getAvatarSrc,
  refreshCustomAssets,
  setHiddenBuiltins,
} from "./core/assetManager";
import { avatarUrl } from "./core/characters";
import { layoutIds } from "./keyboard/keyboard-layout";
import { loadKeyboardPreferences, updateKeyboardPreferences, type KeyboardPreferences } from "./keyboard/preferences";
import { loadPreferences, updatePreferences } from "./yierbubu/preferences";
import { EVENTS, type AppConfig, type FanSide, type MenuOpenPayload } from "./types";

/**
 * 放射菜单项，一级父项可展开二级扇环。
 */
interface RadialItem {
  id: string;
  label: string;
  icon: string; // 图标的 SVG 内部图形
  danger?: boolean;
  active?: boolean;
  current?: boolean;
  action?: () => void | Promise<void>;
  children?: RadialItem[];
}

// 空格键和箭头标记键盘面向的一侧，反向时一起翻转。
const KEYBOARD_FACING_ICON =
  '<rect x="3" y="3" width="18" height="10" rx="2.5"/>' +
  '<path d="M7 6.5h.01m5 0h.01m5 0h.01M7.5 10h9M12 16.5V22m-3-3 3 3 3-3"/>';

// 圆盘图标共用线宽和圆角，保留最容易辨认的轮廓。
const ICONS = {
  settings: '<path d="M4 8h3m6 0h7M4 16h7m6 0h3"/><circle cx="10" cy="8" r="3"/><circle cx="14" cy="16" r="3"/>',
  desktop: '<rect x="3" y="4.5" width="18" height="13" rx="3"/><path d="M12 17.5v3m-4 0h8"/>',
  exit: '<path d="M11 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4m0-8h10m-4-4 4 4-4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  moon: '<path d="M20.3 14.4A8.5 8.5 0 0 1 9.6 3.7a8.5 8.5 0 1 0 10.7 10.7Z"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="3"/><path d="M6.5 10h.01m3.7 0h.01m3.6 0h.01m3.7 0h.01m-11 4h.01m3.5 0h7.5"/>',
  layout: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 11h18m-12 0v8m6-8v8"/>',
  projection: '<path d="M5 16h14l1.6 3a1 1 0 0 1-.9 1.5H4.3a1 1 0 0 1-.9-1.5L5 16Zm7-4V3.5M8.5 7 12 3.5 15.5 7"/>',
  direction: '<rect x="2" y="7" width="13" height="10" rx="2.5"/><path d="M5.5 10.5h.01m3 0h.01m3 0h.01M5.5 14h6M20 4.5v15m-2.5-12.5L20 4.5 22.5 7m-5 10 2.5 2.5 2.5-2.5"/>',
  directionNormal: KEYBOARD_FACING_ICON,
  directionReverse: `<g transform="rotate(180 12 12)">${KEYBOARD_FACING_ICON}</g>`,
  back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
  modes: '<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>',
  bear: '<path d="M5.6 8.7a3 3 0 1 1 4-4 10 10 0 0 1 4.8 0 3 3 0 1 1 4 4A8 8 0 0 1 20 13.4c0 4.1-3.3 7-8 7s-8-2.9-8-7a8 8 0 0 1 1.6-4.7Z"/><path d="M8.5 12h.01m7 0h.01M10 16q2 1.8 4 0"/>',
  bears: '<path d="M11.5 6a2.5 2.5 0 0 1 3.7-2.6 6.5 6.5 0 0 1 2.4 0 2.5 2.5 0 0 1 3.7 2.8c.7 1 1 2 1 3.3 0 3-2.3 5.3-5.5 5.5"/><path d="M3.3 12a2.5 2.5 0 0 1 3.5-3.2 7.5 7.5 0 0 1 3.1 0 2.5 2.5 0 0 1 3.6 3.2c.7.8 1.1 2 1.1 3.3 0 3-2.5 5.2-6.2 5.2s-6.2-2.2-6.2-5.2c0-1.3.4-2.5 1.1-3.3Z"/><path d="M6.2 14.5h.01m4.4 0h.01m-3 2.6q.8.7 1.6 0m9.3-8h.01"/>',
  hide: '<path d="M3 4l18 16M2.8 12c2.2-3.3 5.3-5 9.2-5s7 1.7 9.2 5a12 12 0 0 1-2.8 2.9M15 16.6c-.9.3-2 .4-3 .4-3.9 0-7-1.7-9.2-5"/>',
  through: '<path d="M5 4v14l4-3 2.5 5.4 2.8-1.3-2.5-5.4 5.2-.5L5 4Zm14 0h1m0 4v1m0 4v1m0 4h-1"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  pin: '<path transform="rotate(35 12 12)" d="M7 4h10m-8.2 0v6.3L6.5 13v2h11v-2l-2.3-2.7V4M12 15v6"/>',
  area: '<rect x="4" y="4" width="16" height="16" rx="3" stroke-dasharray="3 2.5"/>',
  reset: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5V7m0 10v4.5M2.5 12H7m10 0h4.5M12 12h.01"/>',
  pause: '<path d="M9 6v12m6-12v12" stroke-width="2.6"/>',
  play: '<path d="M9 5.8a.6.6 0 0 0-.9.5v11.4a.6.6 0 0 0 .9.5l9-5.7a.6.6 0 0 0 0-1Z"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
} as const;

// —— 动画桌宠菜单 ——
// 给任一项加 children 即成为可展开父项，点击会展开二级环（见 expand / collapseLevel2）。
// ⚠️ 每个菜单项 id 必须唯一（含二级）——expand() 靠 id 匹配高亮父项/淡出其余项。
const ANIMATED_PET_MENU: RadialItem[] = [
  { id: "quiet", label: "勿扰", icon: ICONS.moon, action: toggleQuietMode },
  {
    id: "countdown",
    label: "下班倒计时",
    icon: ICONS.clock,
    action: toggleCountdown,
  },
];

const MODE_OPTIONS = [
  { mode: "main", label: "动画桌宠", icon: ICONS.bear },
  { mode: "keyboard", label: "键鼠显示", icon: ICONS.keyboard },
  { mode: "yierbubu", label: "互动桌宠", icon: ICONS.bears },
] as const;
// —— 几何参数（窗口 480×480，中心即头像圆心；菜单是绕头像的扇环带）——
// 各级都用扇形按钮；二级扇形在对应入口外侧展开。
const CX = 240; // 窗口中心 X（头像圆心）
const CY = 240; // 窗口中心 Y
const L1_IN = 30; // 一级扇环内半径（头像半径 32，留约 3px 空隙）
const L1_OUT = 60; // 一级扇环外半径
const L2_IN = 70; // 二级扇环内半径（落在一级之外，留约 6px 空隙）
const L2_OUT = 100; // 二级扇环外半径
const L1_SPAN = 30; // 一级每项角宽（度）
const L1_GAP = 5; // 一级相邻扇区的间隙（度）
const FULL_RING_MIN = 5;
const L2_SPAN = 24; // 二级每项角宽（度）
const L2_THREE_ITEM_SPAN = 36; // 三项各占 36°，加两段间隔总计 120°
const L2_GAP = 6; // 二级相邻项角间隙（度）
const L1_ICON = 18; // 一级图标像素
const L2_ICON = 16; // 二级图标像素
const LABEL_OUT = 12; // 标签锚点浮在外弧之外的距离（px）
const LABEL_SLIDE = 5; // 标签浮现时沿径向朝圆心回缩的距离（px，做出「滑出来」的手感）
const LABEL_HIT_PAD = 5; // 标签命中矩形四周的外扩量（px）：贴着字形边缘也不丢悬浮
const L1_LEFT_DEG = 180; // 扇形朝左（默认）时的一级基准角
const L1_RIGHT_DEG = 0; // 扇形朝右（贴近屏幕左缘时翻转）
const STAGGER = 0.04; // 每项入场延迟（秒）
const BLOOM_PULL = 0.34; // 绽放起点：扇面沿「原点 → 质心」方向回缩的比例（越大越像从中心弹射出来）
const FAN_REACH = 182; // 包含扇面、投影和悬浮标签的横向余量
const RING_REACH = 152; // 圆环背向展开方向的一侧预留一级标签和外环尾部的空间
const FAN_BACK_REACH = 96; // 扇形的末端子项可能绕到圆心另一侧
const FAN_HEIGHT = 132; // 给二级标签和透明命中层留出上下余量

const win = getCurrentWindow();
let hasFocused = false; // 已获得过焦点：避免 show 后瞬时失焦误关
let opened = false; // 当前是否展示中：每次 show 重放绽放动画
let mode: MenuOpenPayload["mode"] = "main";
let openVersion = 0;
let current: AppConfig; // 最近一次配置（用于按当前角色 + 头像重绘）
let desktop: DesktopOptions;
let l1Side: FanSide = "left"; // 当前扇形朝向：默认朝左，靠屏幕左缘时翻向右
let expandedId: string | null = null; // 当前展开的一级父项 id
let level2Page: RadialItem | null = null;
let countdownOn = false; // 下班倒计时面板当前是否打开（由主窗口广播，用于菜单项高亮）

/** 朝向 → 一级基准角（度） */
const sideDeg = (s: FanSide): number =>
  s === "right" ? L1_RIGHT_DEG : L1_LEFT_DEG;

const itemById = new Map<string, RadialItem>();
function indexItems(items: RadialItem[]): void {
  for (const it of items) {
    itemById.set(it.id, it);
    if (it.children) indexItems(it.children);
  }
}

function deviceMenu(sourceMode: "keyboard" | "yierbubu"): RadialItem {
  const isKeyboard = sourceMode === "keyboard";
  const prefs = isKeyboard ? loadKeyboardPreferences() : loadPreferences();
  const change = async (patch: Partial<KeyboardPreferences>) => {
    await closeMenu();
    await (isKeyboard ? updateKeyboardPreferences(patch) : updatePreferences(patch));
  };
  return {
    id: "devices",
    label: "键鼠",
    icon: ICONS.keyboard,
    children: [
      {
        id: "keyboard-layout",
        label: "键盘布局",
        icon: ICONS.layout,
        children: layoutIds.map(id => ({
          id: `layout-${id}`,
          label: `${id} 键`,
          icon: `<text x="12" y="12" fill="currentColor" stroke="none" font-size="${id.length === 3 ? 12 : 15}" font-weight="700" text-anchor="middle" dominant-baseline="central">${id}</text>`,
          current: id === prefs.keyboardLayout,
          action: () => change({ keyboardLayout: id }),
        })),
      },
      { id: "input", label: "键鼠响应", icon: prefs.inputEnabled ? ICONS.pause : ICONS.play, active: prefs.inputEnabled, action: () => change({ inputEnabled: !prefs.inputEnabled }) },
      { id: "key-projection", label: "按键投影", icon: ICONS.projection, active: prefs.keyProjection, action: () => change({ keyProjection: !prefs.keyProjection }) },
      {
        id: "device-direction",
        label: "键鼠方向",
        icon: ICONS.direction,
        children: [false, true].map(reversed => ({
          id: reversed ? "direction-reverse" : "direction-normal",
          label: reversed ? "反向" : "正向",
          icon: reversed ? ICONS.directionReverse : ICONS.directionNormal,
          current: reversed === prefs.devicesFacePet,
          action: () => change({ devicesFacePet: reversed }),
        })),
      },
    ],
  };
}

function menuItems(sourceMode: MenuOpenPayload["mode"]): RadialItem[] {
  const items: RadialItem[] = [
    { id: "settings", label: "设置", icon: ICONS.settings, action: openSettings },
    { id: "top", label: "始终置顶", icon: ICONS.pin, active: desktop.alwaysOnTop, action: () => toggleDesktopOption("alwaysOnTop") },
  ];
  if (sourceMode === "main") {
    items.push(...ANIMATED_PET_MENU.filter(({ id }) =>
      (id === "quiet" || id === "countdown") && current.rightClickMenu[id],
    ));
  }
  if (sourceMode === "yierbubu") {
    items.push({ id: "exit", label: "下班", icon: ICONS.exit, action: startPetExit });
  }

  const submenus: RadialItem[] = [{
    id: "modes",
    label: "模式",
    icon: ICONS.modes,
    children: MODE_OPTIONS.map(({ mode: target, label, icon }) => ({
      id: `mode-${target}`,
      label,
      icon,
      current: target === sourceMode,
      action: () => switchMode(target),
    })),
  }, {
    id: "desktop",
    label: "桌面",
    icon: ICONS.desktop,
    children: [
      { id: "lock", label: "锁定位置", icon: ICONS.lock, active: desktop.locked, action: () => toggleDesktopOption("locked") },
      { id: "through", label: "鼠标穿透", icon: ICONS.through, active: desktop.clickThrough, action: () => toggleDesktopOption("clickThrough") },
      { id: "area", label: "区域显示", icon: ICONS.area, active: desktop.showArea, action: () => toggleDesktopOption("showArea") },
      { id: "reset", label: "重置位置", icon: ICONS.reset, action: resetPosition },
      { id: "hide", label: "隐藏", icon: ICONS.hide, action: hideMode },
    ],
  }];
  if (sourceMode !== "main") submenus.push(deviceMenu(sourceMode));
  items.splice(Math.floor(items.length / 2), 0, ...submenus);
  return items;
}

// —— DOM 引用 ——
function el<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}
const radialEl = (): HTMLElement => el("radial");
const layerEl = (): SVGGElement =>
  document.getElementById("radial-layer") as unknown as SVGGElement;

// —— 极坐标 → 画布绝对坐标（原点=窗口中心，y 向下；deg 增大为顺时针）——
function polarPt(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}

// —— 环形扇面路径（外弧顺时针 + 径向边 + 内弧逆时针闭合，要求 deg1<deg2）——
function sectorPath(
  rIn: number,
  rOut: number,
  deg1: number,
  deg2: number,
): string {
  const [ax, ay] = polarPt(rOut, deg1);
  const [bx, by] = polarPt(rOut, deg2);
  const [cx2, cy2] = polarPt(rIn, deg2);
  const [dx, dy] = polarPt(rIn, deg1);
  const large = Math.abs(deg2 - deg1) > 180 ? 1 : 0;
  return (
    `M${ax.toFixed(2)} ${ay.toFixed(2)}` +
    `A${rOut} ${rOut} 0 ${large} 1 ${bx.toFixed(2)} ${by.toFixed(2)}` +
    `L${cx2.toFixed(2)} ${cy2.toFixed(2)}` +
    `A${rIn} ${rIn} 0 ${large} 0 ${dx.toFixed(2)} ${dy.toFixed(2)}` +
    "Z"
  );
}

// —— HTML 转义（扇面标签/aria 文本安全）——
function esc(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string,
  );
}

function iconSvg(shape: string, position = ""): string {
  return `<svg ${position} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`;
}

// 外层承担动效，图标始终以扇面质心为中心旋转。
function iconMarkup(shape: string, cx: number, cy: number, size: number): string {
  const x = (cx - size / 2).toFixed(2);
  const y = (cy - size / 2).toFixed(2);
  return (
    `<g class="node-glyph" style="transform-origin:${cx.toFixed(1)}px ${cy.toFixed(1)}px">` +
    iconSvg(shape, `x="${x}" y="${y}" width="${size}" height="${size}"`) +
    `</g>`
  );
}

// —— 生成一级或二级菜单项的 SVG 标记 ——
// deg1/deg2 决定间隔和中心角，ox/oy 决定绽放原点
// （一级从窗口中心绽放，二级从父项质心绽放）。
function nodeMarkup(
  item: RadialItem,
  level: 1 | 2,
  deg1: number,
  deg2: number,
  delay: number,
  ox: number,
  oy: number,
): string {
  const rIn = level === 1 ? L1_IN : L2_IN;
  const rOut = level === 1 ? L1_OUT : L2_OUT;
  const sector = sectorPath(rIn, rOut, deg1, deg2);
  const iconSize = level === 1 ? L1_ICON : L2_ICON;
  const mid = (deg1 + deg2) / 2;
  const [icx, icy] = polarPt((rIn + rOut) / 2, mid);
  const [lx, ly] = polarPt(rOut + LABEL_OUT, mid);
  // 绽放起点：沿「绽放原点 → 扇面质心」方向回缩一段，让扇面从中心一侧弹射出来（比单纯缩放更有冲劲）
  const tx = (icx - ox) * -BLOOM_PULL;
  const ty = (icy - oy) * -BLOOM_PULL;
  // 左右标签向外展开，接近正上或正下的标签居中，避免文字偏在扇区一侧。
  const rad = (mid * Math.PI) / 180;
  const horizontal = Math.cos(rad);
  const anchor = Math.abs(horizontal) < 0.28 ? "middle" : horizontal < 0 ? "end" : "start";
  // 标签浮现时沿径向朝圆心回缩一点，做出「从扇面里滑出来」的手感
  const ltx = -horizontal * LABEL_SLIDE;
  const lty = -Math.sin(rad) * LABEL_SLIDE;
  const hasChildren = !!(item.children && item.children.length);
  const cls =
    `node node--l${level}` +
    (item.danger ? " node--danger" : "") +
    (hasChildren ? " node--parent" : "") +
    (item.active || item.current ? " node--on" : "");
  return (
    `<g class="${cls}" data-id="${esc(item.id)}" data-mid="${mid.toFixed(2)}" ` +
    `role="${item.active === undefined ? "menuitem" : "menuitemcheckbox"}" tabindex="-1" aria-haspopup="${hasChildren ? "true" : "false"}" ` +
    (item.active === undefined ? "" : `aria-checked="${item.active}" `) +
    (hasChildren ? 'aria-expanded="false" ' : "") +
    (item.current ? 'aria-current="true" aria-disabled="true" ' : "") +
    `aria-label="${esc(item.label)}" ` +
    `style="--delay:${delay.toFixed(3)}s;--tx:${tx.toFixed(1)}px;--ty:${ty.toFixed(
      1,
    )}px;transform-origin:${ox.toFixed(1)}px ${oy.toFixed(1)}px;">` +
    `<path class="node-sector" d="${sector}" ` +
    `style="transform-origin:${ox.toFixed(1)}px ${oy.toFixed(1)}px"/>` +
    `<path class="node-sector-hit" d="${sector}"/>` +
    iconMarkup(item.icon, icx, icy, iconSize) +
    `<text class="node-label" x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" ` +
    `text-anchor="${anchor}" dominant-baseline="middle" ` +
    `style="--lx:${ltx.toFixed(1)}px;--ly:${lty.toFixed(1)}px;` +
    `transform-origin:${lx.toFixed(1)}px ${ly.toFixed(1)}px;">` +
    `${esc(item.label)}</text>` +
    // 标签的透明命中层：尺寸由 syncLabelHits() 在插入 DOM 后按文字实测盒填上
    `<rect class="node-hit"/>` +
    `</g>`
  );
}

// —— 给标签铺一层覆盖整段文字的透明命中矩形 ——
// SVG <text> 的命中区只有字形本身，鼠标沿文字横移会不停掉进字间空隙 → 标签忽隐忽现。
// 这层矩形的显隐跟着 .node:hover（而不是跟着标签），所以鼠标从扇面滑过来时它已经就位，
// 不会出现「要先命中标签才能显示标签」的死锁。
// 尺寸只能渲染后实测：文字盒取决于字体度量，靠字数估算会偏。
function syncLabelHits(scope: ParentNode): void {
  scope.querySelectorAll<SVGGElement>(".node").forEach((g) => {
    const text = g.querySelector<SVGTextElement>(".node-label");
    const hit = g.querySelector<SVGRectElement>(".node-hit");
    if (!text || !hit) return;
    const b = text.getBBox(); // 本地盒（不含 CSS transform），与同级的 rect 同坐标系
    hit.setAttribute("x", (b.x - LABEL_HIT_PAD).toFixed(2));
    hit.setAttribute("y", (b.y - LABEL_HIT_PAD).toFixed(2));
    hit.setAttribute("width", (b.width + LABEL_HIT_PAD * 2).toFixed(2));
    hit.setAttribute("height", (b.height + LABEL_HIT_PAD * 2).toFixed(2));
  });
}
// —— 一级菜单按项目数量选择扇形或整圈 ——
function buildLevel1(visibleItems = menuItems(mode)): void {
  const layer = layerEl();
  layer.querySelectorAll(".node--l1").forEach((n) => n.remove());
  itemById.clear();
  indexItems(visibleItems);
  const n = visibleItems.length;
  const fullRing = n >= FULL_RING_MIN;
  const step = fullRing ? 360 / n : L1_SPAN + L1_GAP;
  const span = step - L1_GAP;
  const submenus = visibleItems.flatMap((item, index) => item.children?.length ? [index] : []);
  const submenuCenter = (submenus[0] + submenus[submenus.length - 1]) / 2;
  // 把可展开的入口放在屏幕余量较大的一侧，给外侧扇环留出空间。
  const start = sideDeg(l1Side) - (fullRing ? submenuCenter * step + span / 2 : (n * step - L1_GAP) / 2);
  let html = "";
  visibleItems.forEach((item, i) => {
    const d1 = start + i * step;
    html += nodeMarkup(item, 1, d1, d1 + span, i * STAGGER, CX, CY);
  });
  layer.insertAdjacentHTML("beforeend", html);
  applyCountdownActive(); // 节点刚被重建，重新套用「已开启」高亮
  applyModeActive();
  syncLabelHits(layer); // 节点刚被重建，按实测文字盒重铺标签命中层
}

/** 根据当前工作模式高亮勿扰菜单项，重新打开菜单时也能看出当前状态。 */
function applyModeActive(): void {
  layerEl().querySelectorAll<SVGGElement>(".node--l1").forEach((node) => {
    const id = node.dataset.id;
    if (id === "quiet") node.classList.toggle("node--on", current.appMode === "doNotDisturb");
  });
}

// —— 开关型菜单项高亮：给当前处于开启态的那一项（如下班倒计时）套上 node--on ——
function applyCountdownActive(): void {
  layerEl()
    .querySelectorAll<SVGGElement>('.node--l1[data-id="countdown"]')
    .forEach((g) => g.classList.toggle("node--on", countdownOn));
}
// —— 把菜单归零到「完全收起」的初始态 ——
// 窗口 hide 后立即调用：下次 show 的第一帧必须是全透明，否则会先闪出上一轮残留的扇面。
// 归零期间挂 is-instant 关掉过渡 —— 窗口已不可见，不需要动画，也免得残留过渡在下次弹出时跳帧。
function resetAll(): void {
  const radial = radialEl();
  radial.classList.add("is-instant");
  radial.classList.remove("is-open");
  collapseLevel2(true);
  layerEl()
    .querySelectorAll<SVGGElement>(".node--l1")
    .forEach((n) => n.classList.remove("is-shown", "is-dim", "is-active"));
}

/** 统一使用物理坐标，在光标所在显示器内安排扇面。 */
async function showMenu(request: MenuOpenPayload): Promise<void> {
  const version = ++openVersion;
  const source = await WebviewWindow.getByLabel(request.mode);
  if (!source) return;
  const [origin, scale, monitors, size, menuScale] = await Promise.all([
    source.innerPosition(), source.scaleFactor(), availableMonitors(), win.outerSize(), win.scaleFactor(),
  ]);
  let x = origin.x + request.x * scale;
  let y = origin.y + request.y * scale;
  const monitor = monitors.find(({ position, size }) =>
    x >= position.x && x < position.x + size.width &&
    y >= position.y && y < position.y + size.height,
  );
  const factor = monitor?.scaleFactor ?? menuScale;
  const items = menuItems(request.mode);
  let side: FanSide = "left";
  if (monitor) {
    const { position, size } = monitor.workArea;
    const right = position.x + size.width;
    const reach = Math.min(FAN_REACH * factor, size.width / 2);
    const vertical = Math.min(FAN_HEIGHT * factor, size.height / 2);
    if (x - position.x < reach && right - x > x - position.x) side = "right";
    const backMargin = Math.min((items.length >= FULL_RING_MIN ? RING_REACH : FAN_BACK_REACH) * factor, size.width / 2);
    const leftMargin = side === "left" ? reach : backMargin;
    const rightMargin = side === "right" ? reach : backMargin;
    x = Math.min(Math.max(x, position.x + leftMargin), right - rightMargin);
    y = Math.min(Math.max(y, position.y + vertical), position.y + size.height - vertical);
  }
  if (!(await source.isVisible()) || version !== openVersion) return;

  resetAll();
  mode = request.mode;
  l1Side = side;
  showHub();
  buildLevel1(items);
  const physicalSize = size.toLogical(menuScale).toPhysical(factor);
  await win.setPosition(new PhysicalPosition(
    Math.round(x - physicalSize.width / 2),
    Math.round(y - physicalSize.height / 2),
  ));
  if (!(await source.isVisible()) || version !== openVersion) return;
  await win.show();
  if (version !== openVersion) return;
  opened = true;
  bloomOpen();
  await win.setFocus();
}

// —— 绽放展示 ——
// 纯动画：不含任何异步查询与 DOM 重建，头像与扇面在同一帧起跑，节奏完全同步。
function bloomOpen(): void {
  const radial = radialEl();
  radial.classList.remove("is-instant"); // 恢复过渡（此刻所有节点都在初始态，不会跳变）
  void radial.offsetWidth; // 采样初始态，确保下面的加类被判为状态变化而重放过渡
  radial.classList.add("is-open"); // 中心头像绽放
  layerEl()
    .querySelectorAll<SVGGElement>(".node--l1")
    .forEach((n) => n.classList.add("is-shown")); // 扇面逐项绽放（各自带 stagger 延迟）
  if (mode === "main") void emitCountdownQuery();
}

// —— 点击某项：有子菜单则展开/收起二级，否则执行动作 ——
async function onItemClick(item: RadialItem, node: SVGGElement, keyboard: boolean): Promise<void> {
  if (item.children && item.children.length) {
    if (node.classList.contains("node--l2")) {
      const parent = layerEl().querySelector<SVGGElement>(".node--l1.is-active");
      if (!parent) return;
      level2Page = item;
      renderLevel2([
        ...item.children,
        { id: "level2-back", label: "返回", icon: ICONS.back, action: backLevel2 },
      ], Number(parent.dataset.mid), keyboard);
    } else if (expandedId === item.id) collapseLevel2();
    else expand(item, Number(node.dataset.mid), keyboard);
    return;
  }
  await item.action?.();
}

/** 点击后把当前扇区图标临时替换成勾选，给用户一个清晰的完成反馈。 */
function showClickIcon(node: SVGGElement): void {
  const svg = node.querySelector<SVGSVGElement>(".node-glyph svg");
  if (!svg) return;
  if (!node.dataset.originalIcon) node.dataset.originalIcon = svg.innerHTML;
  svg.innerHTML = ICONS.check;
  window.setTimeout(() => {
    const original = node.dataset.originalIcon;
    if (!original || !node.isConnected) return;
    svg.innerHTML = original;
    delete node.dataset.originalIcon;
  }, 650);
}

// —— 展开父项的二级扇环（落在对应一级扇面之外，以父项角度为中心的相邻扇形）——
function expand(item: RadialItem, parentMid: number, keyboard: boolean): void {
  collapseLevel2(true);
  expandedId = item.id;
  const layer = layerEl();
  layer.querySelectorAll<SVGGElement>(".node--l1").forEach((g) => {
    const isParent = g.dataset.id === item.id;
    g.classList.toggle("is-dim", !isParent); // 其余一级项淡出
    g.classList.toggle("is-active", isParent); // 高亮当前父项
    if (isParent) g.setAttribute("aria-expanded", "true");
  });
  renderLevel2(item.children ?? [], parentMid, keyboard);
}

function renderLevel2(kids: RadialItem[], parentMid: number, keyboard: boolean, focusId?: string): void {
  const layer = layerEl();
  layer.querySelectorAll(".node--l2").forEach(node => node.remove());
  indexItems(kids);
  const m = kids.length;
  const span = m === 3 ? L2_THREE_ITEM_SPAN : L2_SPAN;
  const step = span + L2_GAP;
  const total = m * step - L2_GAP; // 二级扇形总跨度
  const start = parentMid - total / 2; // 以父项角度为中心（不平分整环）
  const [ox, oy] = polarPt((L1_IN + L1_OUT) / 2, parentMid); // 绽放原点=父项质心
  let html = "";
  kids.forEach((kid, j) => {
    const d1 = start + j * step;
    html += nodeMarkup(kid, 2, d1, d1 + span, j * STAGGER, ox, oy);
  });
  layer.insertAdjacentHTML("beforeend", html);
  syncLabelHits(layer); // 二级标签同样需要命中层
  const l2 = Array.from(layer.querySelectorAll<SVGGElement>(".node--l2"));
  layer.getBoundingClientRect(); // 强制回流，使 is-shown 过渡从初始态重放
  requestAnimationFrame(() => {
    if (!expandedId || !l2[0]?.isConnected) return;
    l2.forEach((n) => n.classList.add("is-shown"));
    if (keyboard) {
      const focus = l2.find(node => node.dataset.id === focusId) ?? l2.find(node => !node.hasAttribute("aria-disabled"));
      focus?.focus();
    }
  });
}

function backLevel2(): void {
  const parent = layerEl().querySelector<SVGGElement>(".node--l1.is-active");
  const item = expandedId ? itemById.get(expandedId) : undefined;
  if (!parent || !item?.children || !level2Page) {
    collapseLevel2();
    return;
  }
  const focusId = level2Page.id;
  level2Page = null;
  renderLevel2(item.children, Number(parent.dataset.mid), true, focusId);
}

// —— 收起二级环 ——
function collapseLevel2(immediate = false): void {
  const layer = layerEl();
  const parent = layer.querySelector<SVGGElement>(".node--l1.is-active");
  const l2 = Array.from(layer.querySelectorAll<SVGGElement>(".node--l2"));
  parent?.setAttribute("aria-expanded", "false");
  if (!immediate && l2.some((node) => node === document.activeElement)) parent?.focus();
  layer.querySelectorAll(".node--l1").forEach((node) => node.classList.remove("is-dim", "is-active"));
  expandedId = null;
  level2Page = null;
  if (immediate) {
    l2.forEach((n) => n.remove());
    return;
  }
  l2.forEach((n) => n.classList.remove("is-shown")); // 先收回父项方向再移除
  window.setTimeout(() => l2.forEach((n) => n.remove()), 200);
}

// —— 关闭菜单 ——
async function closeMenu(): Promise<void> {
  openVersion++;
  hasFocused = false;
  opened = false;
  resetAll();
  await win.hide();
}

// —— 动作 ——
async function switchMode(target: MenuOpenPayload["mode"]): Promise<void> {
  await closeMenu();
  await invoke("set_mode_visible", { mode: target, visible: true });
  if (target === "yierbubu") await emitTo(target, "pet-show");
}
async function openSettings(): Promise<void> {
  const activeMode = mode;
  await closeMenu();
  await emitTo("settings", `${activeMode}-open-settings`);
}

async function hideMode(): Promise<void> {
  const activeMode = mode;
  await closeMenu();
  await invoke("set_mode_visible", { mode: activeMode, visible: false });
}

async function resetPosition(): Promise<void> {
  await closeMenu();
  await invoke("reset_mode_position");
}

async function toggleDesktopOption(key: keyof DesktopOptions): Promise<void> {
  const value = !desktop[key];
  await closeMenu();
  await setDesktopOptions({ [key]: value });
}

async function startPetExit(): Promise<void> {
  await closeMenu();
  await emitTo("yierbubu", "pet-exit");
}

async function persistMenuConfig(next: AppConfig): Promise<void> {
  try {
    await saveConfig(next);
    current = next;
    await emitConfigChanged(next);
    await render();
  } catch (error) {
    console.error("快捷菜单保存失败:", error);
  }
}

async function toggleQuietMode(): Promise<void> {
  const version = openVersion;
  const next: AppConfig = {
    ...current,
    appMode: current.appMode === "doNotDisturb" ? "companion" : "doNotDisturb",
    quietUntil: null,
  };
  await persistMenuConfig(next);
  void emitSpeak({
    text: next.appMode === "doNotDisturb" ? "好哒，我先安静一会儿。" : "我回来陪你啦～",
    durationMs: 2400,
    source: next.appMode === "doNotDisturb" ? "rest" : undefined,
  });
  window.setTimeout(() => {
    if (version === openVersion) void closeMenu();
  }, 180);
}

/** 切换下班倒计时面板（面板的显隐与定位由主窗口统一管理，本窗口只发请求） */
function toggleCountdown(): void {
  void emitCountdownToggle();
}

let classicAvatar = "";
function showHub(): void {
  const avatar = el<HTMLImageElement>("hub-avatar");
  const glyph = el("hub-glyph");
  const keyboard = mode === "keyboard";
  avatar.hidden = keyboard;
  glyph.hidden = !keyboard;
  if (keyboard) return;
  avatar.src = mode === "main"
    ? classicAvatar
    : avatarUrl(loadPreferences().character === "布布" ? "bubu" : "yier");
}

async function render(): Promise<void> {
  const character = current.activeCharacter;
  classicAvatar = await getAvatarSrc(character, current.avatarIds[character]);
  if (mode === "main") showHub();
  applyModeActive();
}
async function main(): Promise<void> {
  document.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("selectstart", (e) => e.preventDefault());
  document.addEventListener("dragstart", (e) => e.preventDefault());

  current = await loadConfig();
  await watchDesktopOptions((options) => { desktop = options; });
  setHiddenBuiltins(current.hiddenBuiltins);
  el("hub-glyph").innerHTML = iconSvg(ICONS.keyboard);
  await render();

  // 点击中心头像：有二级则收起，否则关闭菜单
  el("hub").addEventListener("click", (e) => {
    e.stopPropagation();
    if (expandedId) backLevel2();
    else void closeMenu();
  });
  const activateNode = (node: SVGGElement, keyboard = false) => {
    const item = itemById.get(node.dataset.id ?? "");
    if (!opened || !item || item.current || node.classList.contains("is-pressed")) return;
    if (!item.children) {
      node.classList.add("is-pressed");
      showClickIcon(node);
      window.setTimeout(() => node.classList.remove("is-pressed"), 220);
    }
    void onItemClick(item, node, keyboard).catch((error) => {
      console.error("执行菜单操作失败:", error);
    });
  };
  radialEl().addEventListener("click", (event) => {
    const node = (event.target as Element).closest<SVGGElement>(".node");
    if (node) activateNode(node);
    else void closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (!opened) return;
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      if (event.key === "Escape" && expandedId) backLevel2();
      else void closeMenu();
      return;
    }
    const nodes = Array.from(layerEl().querySelectorAll<SVGGElement>(expandedId ? ".node--l2" : ".node--l1"));
    const index = nodes.findIndex((node) => node === document.activeElement);
    let next: number;
    switch (event.key) {
      case "Home": next = 0; break;
      case "End": next = nodes.length - 1; break;
      case "ArrowDown":
      case "ArrowRight": next = (index + 1) % nodes.length; break;
      case "ArrowUp":
      case "ArrowLeft": next = index <= 0 ? nodes.length - 1 : index - 1; break;
      case "Enter":
      case " ":
        if (index >= 0) {
          event.preventDefault();
          activateNode(nodes[index], true);
        }
        return;
      default: return;
    }
    event.preventDefault();
    nodes[next]?.focus();
  });

  // 配置变更后同步中心头像，并按需更新快捷菜单
  await onConfigChanged(async (next) => {
    const menuChanged = JSON.stringify(next.rightClickMenu) !== JSON.stringify(current.rightClickMenu);
    current = next;
    setHiddenBuiltins(current.hiddenBuiltins); // 同步内置隐藏，避免头像解析到已隐藏造型
    await render();
    if (menuChanged && mode === "main") {
      collapseLevel2(true);
      buildLevel1();
      if (opened) bloomOpen();
    }
    applyModeActive();
  });
  // 自定义素材增删后刷新缓存并重绘
  await onAssetsChanged(async () => {
    await refreshCustomAssets();
    await render();
  });
  // 下班倒计时面板状态（主窗口广播）：更新菜单项高亮
  await onCountdownState((state) => {
    countdownOn = state.open;
    applyCountdownActive();
  });

  await win.onFocusChanged(({ payload: focused }) => {
    if (focused) hasFocused = true;
    else if (hasFocused) void closeMenu();
  });
  await win.listen<MenuOpenPayload>(EVENTS.menuOpen, ({ payload }) => {
    void showMenu(payload).catch((error) => console.error("打开菜单失败:", error));
  });
}

main().catch((e) => console.error("menu 初始化失败:", e));
