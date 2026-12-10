import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";

const MODES = [
  { window: "main", panel: "pet" },
  { window: "keyboard", panel: "keyboard" },
  { window: "yierbubu", panel: "yierbubu" },
] as const;

/** 模式导航只切换设置页，页头开关负责桌面窗口的互斥显示。 */
export async function setupSettingsNavigation(
  report: (message: string, ok: boolean) => void,
): Promise<void> {
  const settings = getCurrentWindow();
  const nav = document.getElementById("nav")!;
  const items = Array.from(nav.querySelectorAll<HTMLButtonElement>(".nav-item"));
  const panels = Array.from(document.querySelectorAll<HTMLElement>(".panel"));
  const scroller = document.querySelector<HTMLElement>(".panels")!;
  const switches = Array.from(document.querySelectorAll<HTMLInputElement>("[data-mode-visible]"));
  let visibilityVersion = 0;
  let navigationVersion = 0;

  const showPanel = (key: string) => {
    navigationVersion++;
    items.forEach((item) => {
      const selected = item.dataset.panel === key;
      item.classList.toggle("is-active", selected);
      if (selected) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    panels.forEach((panel) => panel.classList.toggle("is-active", panel.dataset.panel === key));
    scroller.scrollTop = 0;
  };

  nav.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>(".nav-item");
    if (button?.dataset.panel) showPanel(button.dataset.panel);
  });

  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-pet-tab]"));
  const selectTab = (selected: HTMLButtonElement) => {
    tabs.forEach((tab) => {
      const active = tab === selected;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")!)!.hidden = !active;
    });
    scroller.scrollTop = 0;
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (event) => {
      let next: number;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      else return;
      event.preventDefault();
      selectTab(tabs[next]);
      tabs[next].focus();
    });
  });

  const updateVisibility = (mode: string, visible: boolean) => {
    const input = switches.find((control) => control.dataset.modeVisible === mode)!;
    input.checked = visible;
    const panel = MODES.find((entry) => entry.window === mode)!.panel;
    const item = items.find((button) => button.dataset.panel === panel)!;
    item.classList.toggle("is-running", visible);
    item.setAttribute("aria-label", `${item.querySelector(".nav-title")!.textContent}，${visible ? "显示中" : "已隐藏"}`);
  };
  const refresh = async (selectCurrent = false) => {
    const version = visibilityVersion;
    const navigation = navigationVersion;
    const states = await Promise.all(MODES.map(async (mode) => {
      const target = await WebviewWindow.getByLabel(mode.window);
      return { ...mode, visible: target ? await target.isVisible() : false };
    }));
    // 窗口事件比查询结果更新时，不用旧查询覆盖新状态。
    if (version !== visibilityVersion) return;
    states.forEach((state) => updateVisibility(state.window, state.visible));
    if (selectCurrent && navigation === navigationVersion) {
      const current = states.find((state) => state.visible);
      if (current) showPanel(current.panel);
    }
  };

  for (const mode of MODES) {
    await settings.listen<boolean>(`${mode.window}-visibility-changed`, ({ payload }) => {
      visibilityVersion++;
      updateVisibility(mode.window, payload);
    });
    await settings.listen(`${mode.window}-open-settings`, async () => {
      showPanel(mode.panel);
      await settings.show();
      await settings.unminimize();
      await settings.setFocus();
      await refresh();
    });
  }

  switches.forEach((input) => {
    input.addEventListener("change", async () => {
      switches.forEach((control) => { control.disabled = true; });
      try {
        const mode = input.dataset.modeVisible!;
        await invoke("set_mode_visible", { mode, visible: input.checked });
        if (mode === "yierbubu" && input.checked) await emitTo(mode, "pet-show");
      } catch {
        report("切换失败，请重试", false);
      } finally {
        try { await refresh(); }
        catch { report("无法读取显示状态，请重试", false); }
        finally { switches.forEach((control) => { control.disabled = false; }); }
      }
    });
  });
  await settings.onFocusChanged(({ payload }) => { if (payload) void refresh(); });
  await refresh(true);
}
