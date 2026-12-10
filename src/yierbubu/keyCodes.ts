const codeNames: Record<number, string> = {
  0x08: 'Backspace', 0x09: 'Tab', 0x0d: 'Enter', 0x13: 'Pause', 0x14: 'CapsLock', 0x1b: 'Escape',
  0x20: 'Space', 0x21: 'PageUp', 0x22: 'PageDown', 0x23: 'End', 0x24: 'Home',
  0x25: 'ArrowLeft', 0x26: 'ArrowUp', 0x27: 'ArrowRight', 0x28: 'ArrowDown',
  0x2c: 'PrintScreen', 0x2d: 'Insert', 0x2e: 'Delete',
  0x5b: 'MetaLeft', 0x5c: 'MetaRight', 0x5d: 'ContextMenu',
  0x6a: 'NumpadMultiply', 0x6b: 'NumpadAdd', 0x6d: 'NumpadSubtract', 0x6e: 'NumpadDecimal', 0x6f: 'NumpadDivide',
  0x90: 'NumLock', 0x91: 'ScrollLock',
  0xa0: 'ShiftLeft', 0xa1: 'ShiftRight', 0xa2: 'ControlLeft', 0xa3: 'ControlRight', 0xa4: 'AltLeft', 0xa5: 'AltRight',
  0xad: 'AudioVolumeMute', 0xae: 'AudioVolumeDown', 0xaf: 'AudioVolumeUp', 0xb7: 'LaunchApp2',
  0xba: 'Semicolon', 0xbb: 'Equal', 0xbc: 'Comma', 0xbd: 'Minus', 0xbe: 'Period', 0xbf: 'Slash',
  0xc0: 'Backquote', 0xdb: 'BracketLeft', 0xdc: 'Backslash', 0xdd: 'BracketRight', 0xde: 'Quote',
  0x10d: 'NumpadEnter',
};

export function keyCode(code: number): string | undefined {
  if (code >= 0x41 && code <= 0x5a) return `Key${String.fromCharCode(code)}`;
  if (code >= 0x30 && code <= 0x39) return `Digit${code - 0x30}`;
  if (code >= 0x60 && code <= 0x69) return `Numpad${code - 0x60}`;
  if (code >= 0x70 && code <= 0x7b) return `F${code - 0x6f}`;
  return codeNames[code];
}
