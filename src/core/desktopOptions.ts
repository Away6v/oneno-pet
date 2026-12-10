import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "../styles/desktop-area.css";

export interface DesktopOptions {
  locked: boolean;
  clickThrough: boolean;
  alwaysOnTop: boolean;
  showArea: boolean;
}

export function getDesktopOptions(): Promise<DesktopOptions> {
  return invoke("get_desktop_options");
}

export function setDesktopOptions(patch: Partial<DesktopOptions>): Promise<DesktopOptions> {
  return invoke("set_desktop_options", { patch });
}

/** 先订阅再读取，避免初始查询覆盖刚收到的设置更新。 */
export async function watchDesktopOptions(apply: (options: DesktopOptions) => void): Promise<void> {
  let changed = false;
  await listen<DesktopOptions>("oneno-desktop-options-changed", ({ payload }) => {
    changed = true;
    apply(payload);
  });
  const options = await getDesktopOptions();
  if (!changed) apply(options);
}

export function watchPetDesktopOptions(setLocked: (locked: boolean) => void): Promise<void> {
  return watchDesktopOptions(({ locked, showArea }) => {
    setLocked(locked);
    document.documentElement.classList.toggle("show-desktop-area", showArea);
  });
}
