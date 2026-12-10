import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { layoutIds } from "./keyboard-layout";
import { loadKeyboardPreferences, resetKeyboardPreferences, updateKeyboardPreferences } from "./preferences";
import { syncRange } from "../settings/range";

export async function setupKeyboardControls(): Promise<void> {
  const input = (id: string) => document.getElementById(id) as HTMLInputElement;
  const select = document.getElementById("keyboard-layout") as HTMLSelectElement;
  select.innerHTML = layoutIds.map(id => `<option value="${id}">${id} 键</option>`).join("");
  const angle = input("keyboard-angle");
  const size = input("keyboard-size");
  const opacity = input("keyboard-opacity");
  const response = input("keyboard-input");
  const projection = input("keyboard-projection");
  const direction = document.getElementById("keyboard-direction") as HTMLSelectElement;
  const send = (kind: string, value: string | number | boolean) => emitTo("keyboard", "settings-change", { kind, value });
  const output = (id: string, value: string) => { (document.getElementById(id) as HTMLOutputElement).value = value; };
  const refresh = async () => {
    const prefs = loadKeyboardPreferences();
    select.value = prefs.keyboardLayout;
    response.checked = prefs.inputEnabled;
    projection.checked = prefs.keyProjection;
    direction.value = prefs.devicesFacePet ? "reverse" : "normal";
    syncRange(angle, localStorage.getItem("keyboard.viewAngle") ?? "0");
    syncRange(size, localStorage.getItem("keyboard.petSize") ?? "100");
    syncRange(opacity, localStorage.getItem("keyboard.petOpacity") ?? "100");
    output("keyboard-angle-value", `${angle.value}°`);
    output("keyboard-size-value", `${size.value}%`);
    output("keyboard-opacity-value", `${opacity.value}%`);
  };
  select.onchange = () => {
    const keyboardLayout = layoutIds.find(id => id === select.value);
    if (keyboardLayout) void updateKeyboardPreferences({ keyboardLayout });
  };
  response.onchange = () => { void updateKeyboardPreferences({ inputEnabled: response.checked }); };
  projection.onchange = () => { void updateKeyboardPreferences({ keyProjection: projection.checked }); };
  direction.onchange = () => { void updateKeyboardPreferences({ devicesFacePet: direction.value === "reverse" }); };
  angle.oninput = () => { localStorage.setItem("keyboard.viewAngle", angle.value); output("keyboard-angle-value", `${angle.value}°`); void send("angle", Number(angle.value)); };
  size.oninput = () => { localStorage.setItem("keyboard.petSize", size.value); output("keyboard-size-value", `${size.value}%`); void send("size", Number(size.value)); };
  size.onchange = () => { void send("size-commit", Number(size.value)); };
  opacity.oninput = () => { localStorage.setItem("keyboard.petOpacity", opacity.value); output("keyboard-opacity-value", `${opacity.value}%`); void send("opacity", Number(opacity.value)); };
  window.addEventListener("keyboard-settings-refresh", () => { void refresh(); });
  const settingsWindow = getCurrentWindow();
  await settingsWindow.onFocusChanged(({ payload }) => { if (payload) void refresh(); });
  await refresh();
}

// 恢复设置时同时重置键鼠窗口及其控制项。
export async function resetKeyboardControls(): Promise<void> {
  const keys = ["keyboard.viewAngle", "keyboard.petSize", "keyboard.petOpacity"];
  for (const key of keys) localStorage.removeItem(key);
  await resetKeyboardPreferences();
  const target = await WebviewWindow.getByLabel("keyboard");
  if (target) {
    for (const [kind, value] of [["angle", 0], ["size", 100], ["size-commit", 100], ["opacity", 100]] as const) {
      await emitTo("keyboard", "settings-change", { kind, value });
    }
    await invoke("set_mode_visible", { mode: "keyboard", visible: false });
  }
  window.dispatchEvent(new Event("keyboard-settings-refresh"));
}
