use serde::Serialize;
#[cfg(windows)]
use std::collections::HashMap;

#[derive(Clone, Serialize)]
pub struct InputEvent { pub kind: &'static str, pub code: u32, pub down: bool, pub x: i32, pub y: i32, pub delta: i32 }

#[cfg(windows)]
struct PressedKey {
    virtual_key: u32,
    up_on_last_check: bool,
}

#[cfg(windows)]
fn missing_key_releases(
    keys: &mut HashMap<u32, PressedKey>,
    is_down: impl Fn(u32) -> bool,
) -> Vec<u32> {
    let mut released = Vec::new();
    keys.retain(|code, key| {
        let up = !is_down(key.virtual_key);
        let was_released = up && key.up_on_last_check;
        key.up_on_last_check = up;
        if was_released { released.push(*code); }
        !was_released
    });
    released
}

#[cfg(windows)]
fn keyboard_code(vk: u32, scan: u32, extended: bool) -> u32 {
    // Num Lock 关闭时，小键盘会报告导航键；用扫描码还原实际按下的键帽。
    match (vk, scan, extended) {
        (0x0d, _, true) => 0x10d,
        (0x2d, 0x52, false) => 0x60,
        (0x23, 0x4f, false) => 0x61,
        (0x28, 0x50, false) => 0x62,
        (0x22, 0x51, false) => 0x63,
        (0x25, 0x4b, false) => 0x64,
        (0x0c, 0x4c, false) => 0x65,
        (0x27, 0x4d, false) => 0x66,
        (0x24, 0x47, false) => 0x67,
        (0x26, 0x48, false) => 0x68,
        (0x21, 0x49, false) => 0x69,
        (0x2e, 0x53, false) => 0x6e,
        _ => vk,
    }
}

#[cfg(windows)]
pub fn start(emit: impl Fn(InputEvent) + Send + Sync + 'static) {
    use std::cell::RefCell;
    use std::sync::OnceLock;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    static EMIT: OnceLock<Box<dyn Fn(InputEvent) + Send + Sync>> = OnceLock::new();
    static LAST_MOVE: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let _ = EMIT.set(Box::new(emit));
    thread_local! {
        static PRESSED_KEYS: RefCell<HashMap<u32, PressedKey>> = RefCell::new(HashMap::new());
    }
    fn emit_key(code: u32, down: bool) {
        if let Some(emit) = EMIT.get() {
            emit(InputEvent { kind: "key", code, down, x: 0, y: 0, delta: 0 });
        }
    }
    unsafe extern "system" fn reconcile_keys(_: HWND, _: u32, _: usize, _: u32) {
        // 键盘钩子先于系统状态更新。离开钩子后只检查已记录的按键，连续两次松开才补发。
        let released = PRESSED_KEYS.with(|keys| {
            missing_key_releases(&mut keys.borrow_mut(), |key| unsafe { GetAsyncKeyState(key as i32) < 0 })
        });
        for code in released { emit_key(code, false); }
    }
    unsafe extern "system" fn keyboard(code: i32, msg: WPARAM, data: LPARAM) -> LRESULT {
        if code == HC_ACTION as i32 && matches!(msg as u32, WM_KEYDOWN | WM_KEYUP | WM_SYSKEYDOWN | WM_SYSKEYUP) {
            let key = &*(data as *const KBDLLHOOKSTRUCT);
            let key_code = keyboard_code(key.vkCode, key.scanCode, key.flags & LLKHF_EXTENDED != 0);
            let down = matches!(msg as u32, WM_KEYDOWN | WM_SYSKEYDOWN);
            PRESSED_KEYS.with(|keys| {
                let mut keys = keys.borrow_mut();
                if down && key_code != 0x13 {
                    keys.insert(key_code, PressedKey { virtual_key: key.vkCode, up_on_last_check: false });
                } else {
                    keys.remove(&key_code);
                }
            });
            emit_key(key_code, down);
        }
        CallNextHookEx(std::ptr::null_mut(), code, msg, data)
    }
    unsafe extern "system" fn mouse(code: i32, msg: WPARAM, data: LPARAM) -> LRESULT {
        if code == HC_ACTION as i32 {
            let m = &*(data as *const MSLLHOOKSTRUCT);
            let (kind, button, down, delta) = match msg as u32 {
                WM_MOUSEMOVE => ("move", 0, false, 0),
                WM_LBUTTONDOWN => ("button", 1, true, 0), WM_LBUTTONUP => ("button", 1, false, 0),
                WM_RBUTTONDOWN => ("button", 2, true, 0), WM_RBUTTONUP => ("button", 2, false, 0),
                WM_MBUTTONDOWN => ("button", 3, true, 0), WM_MBUTTONUP => ("button", 3, false, 0),
                WM_MOUSEWHEEL => ("wheel", 0, false, ((m.mouseData >> 16) as i16) as i32),
                _ => ("", 0, false, 0)
            };
            let now = m.time as u64;
            if kind == "move" && now.wrapping_sub(LAST_MOVE.load(std::sync::atomic::Ordering::Relaxed)) < 16 {
                return CallNextHookEx(std::ptr::null_mut(), code, msg, data);
            }
            if kind == "move" { LAST_MOVE.store(now, std::sync::atomic::Ordering::Relaxed); }
            if !kind.is_empty() { if let Some(f) = EMIT.get() { f(InputEvent { kind, code: button, down, x: m.pt.x, y: m.pt.y, delta }); } }
        }
        CallNextHookEx(std::ptr::null_mut(), code, msg, data)
    }
    std::thread::spawn(|| unsafe {
        let k = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard), std::ptr::null_mut(), 0);
        let m = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse), std::ptr::null_mut(), 0);
        if k.is_null() || m.is_null() { eprintln!("全局输入监听启动失败"); }
        let timer = if k.is_null() { 0 } else { SetTimer(std::ptr::null_mut(), 0, 120, Some(reconcile_keys)) };
        let mut msg = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 { TranslateMessage(&msg); DispatchMessageW(&msg); }
        if timer != 0 { KillTimer(std::ptr::null_mut(), timer); }
        if !k.is_null() { UnhookWindowsHookEx(k); }
        if !m.is_null() { UnhookWindowsHookEx(m); }
    });
}
#[cfg(not(windows))]
pub fn start(_emit: impl Fn(InputEvent) + Send + Sync + 'static) {}

#[cfg(all(windows, test))]
mod tests {
    use super::{missing_key_releases, PressedKey};
    use std::collections::HashMap;

    #[test]
    fn missed_release_clears_only_keys_confirmed_up_twice() {
        let mut keys = HashMap::from([
            (0x41, PressedKey { virtual_key: 0x41, up_on_last_check: false }),
            (0x10d, PressedKey { virtual_key: 0x0d, up_on_last_check: false }),
        ]);
        assert!(missing_key_releases(&mut keys, |vk| vk == 0x41).is_empty());
        assert!(missing_key_releases(&mut keys, |_| true).is_empty());
        assert!(missing_key_releases(&mut keys, |vk| vk == 0x41).is_empty());
        assert_eq!(missing_key_releases(&mut keys, |vk| vk == 0x41), [0x10d]);
        assert_eq!(keys.len(), 1);
        assert!(keys.contains_key(&0x41));
    }
}
