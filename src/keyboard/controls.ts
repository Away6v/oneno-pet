import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { defaultLayout, layoutIds } from "./keyboard-layout";

export async function setupKeyboardControls(): Promise<void> {
  const input = (id: string) => document.getElementById(id) as HTMLInputElement;
  const select = document.getElementById("keyboard-layout") as HTMLSelectElement;
  select.innerHTML = layoutIds.map(id => `<option value="${id}">${id} 键</option>`).join("");
  const visible = input("keyboard-visible");
  const top = input("keyboard-top");
  const area = input("keyboard-area");
  const through = input("keyboard-through");
  const angle = input("keyboard-angle");
  const size = input("keyboard-size");
  const opacity = input("keyboard-opacity");
  const send = (kind: string, value: string | number | boolean) => emitTo("keyboard", "settings-change", { kind, value });
  const keyboard = () => WebviewWindow.getByLabel("keyboard");
  const output = (id: string, value: string) => { (document.getElementById(id) as HTMLOutputElement).value = value; };
  let visibilityVersion = 0;
  const refresh = async () => {
    const version = visibilityVersion;
    const id = localStorage.getItem("keyboard.keyboardLayout");
    select.value = layoutIds.find(value => value === id) ?? defaultLayout;
    top.checked = localStorage.getItem("keyboard.topmost") !== "false";
    area.checked = localStorage.getItem("keyboard.showArea") === "true";
    through.checked = localStorage.getItem("keyboard.clickThrough") === "true";
    angle.value = localStorage.getItem("keyboard.viewAngle") ?? "0";
    size.value = localStorage.getItem("keyboard.petSize") ?? "100";
    opacity.value = localStorage.getItem("keyboard.petOpacity") ?? "100";
    output("keyboard-angle-value", `${angle.value}°`);
    output("keyboard-size-value", `${size.value}%`);
    output("keyboard-opacity-value", `${opacity.value}%`);
    const window = await keyboard();
    const isVisible = window ? await window.isVisible() : false;
    if (version === visibilityVersion) visible.checked = isVisible;
  };
  select.onchange = () => { localStorage.setItem("keyboard.keyboardLayout", select.value); void send("layout", select.value); };
  top.onchange = () => { localStorage.setItem("keyboard.topmost", String(top.checked)); void send("top", top.checked); };
  area.onchange = () => { localStorage.setItem("keyboard.showArea", String(area.checked)); void send("area", area.checked); };
  through.onchange = async () => {
    through.disabled = true;
    try {
      const window = await keyboard();
      if (!window) { through.checked = !through.checked; return; }
      await window.setIgnoreCursorEvents(through.checked);
      localStorage.setItem("keyboard.clickThrough", String(through.checked));
    } catch {
      through.checked = !through.checked;
    } finally { through.disabled = false; }
  };
  visible.onchange = async () => {
    visible.disabled = true;
    try {
      const window = await keyboard();
      if (!window) { visible.checked = false; return; }
      await invoke("set_mode_visible", { mode: "keyboard", visible: visible.checked });
    } catch { visible.checked = !visible.checked; }
    finally { visible.disabled = false; }
  };
  angle.oninput = () => { localStorage.setItem("keyboard.viewAngle", angle.value); output("keyboard-angle-value", `${angle.value}°`); void send("angle", Number(angle.value)); };
  size.oninput = () => { localStorage.setItem("keyboard.petSize", size.value); output("keyboard-size-value", `${size.value}%`); void send("size", Number(size.value)); };
  size.onchange = () => { void send("size-commit", Number(size.value)); };
  opacity.oninput = () => { localStorage.setItem("keyboard.petOpacity", opacity.value); output("keyboard-opacity-value", `${opacity.value}%`); void send("opacity", Number(opacity.value)); };
  window.addEventListener("keyboard-settings-refresh", () => { void refresh(); });
  const settingsWindow = getCurrentWindow();
  await settingsWindow.listen<boolean>("keyboard-visibility-changed", ({ payload }) => { visibilityVersion++; visible.checked = payload; });
  await settingsWindow.onFocusChanged(({ payload }) => { if (payload) void refresh(); });
  await refresh();
}

// 恢复设置时同时重置键鼠窗口及其控制项。
export async function resetKeyboardControls(): Promise<void> {
  const keys = ["keyboard.keyboardLayout", "keyboard.topmost", "keyboard.showArea", "keyboard.clickThrough", "keyboard.viewAngle", "keyboard.petSize", "keyboard.petOpacity"];
  for (const key of keys) localStorage.removeItem(key);
  const target = await WebviewWindow.getByLabel("keyboard");
  if (target) {
    await target.setIgnoreCursorEvents(false);
    await target.setAlwaysOnTop(true);
    for (const [kind, value] of [["layout", defaultLayout], ["area", false], ["angle", 0], ["size", 100], ["size-commit", 100], ["opacity", 100]] as const) {
      await emitTo("keyboard", "settings-change", { kind, value });
    }
    await invoke("set_mode_visible", { mode: "keyboard", visible: false });
  }
  window.dispatchEvent(new Event("keyboard-settings-refresh"));
}
