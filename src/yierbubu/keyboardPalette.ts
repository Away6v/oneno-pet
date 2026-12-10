import type { LayoutId } from '../keyboard/keyboard-layout';

type CompactKeyColor = 'base' | 'primary' | 'secondary' | 'arrow';
export type KeyColor = CompactKeyColor | 'function' | 'navigation' | 'numpad' | 'media';

interface KeycapColor {
  released: string;
  pressed: string;
}

export interface KeyboardPalette {
  ink: string;
  frame: string;
  deck: string;
  side: string;
  compact: Record<CompactKeyColor, KeycapColor> & Partial<Record<KeyColor, KeycapColor>>;
  extended: Record<KeyColor, KeycapColor>;
}

const compactHighlights = {
  secondary: { released: '#b7dfdf', pressed: '#87cacb' },
  arrow: { released: '#d4c6ed', pressed: '#b9a5da' },
};

export const palettes: Record<'一二' | '布布', KeyboardPalette> = {
  一二: {
    ink: '#58342c', frame: '#edc584', deck: '#f7e7da', side: '#e7d7ca',
    compact: {
      base: { released: '#fffdf6', pressed: '#e0d1c4' },
      primary: { released: '#efb1c0', pressed: '#de93a6' },
      ...compactHighlights,
    },
    extended: {
      base: { released: '#fff8f0', pressed: '#e7cfc7' },
      primary: { released: '#eea6b9', pressed: '#df94a9' },
      secondary: { released: '#f2cad8', pressed: '#ddaabd' },
      arrow: { released: '#c7afe9', pressed: '#b99dde' },
      function: { released: '#f8e3ec', pressed: '#e2becf' },
      navigation: { released: '#dfd1f3', pressed: '#c4adde' },
      numpad: { released: '#f6e5e9', pressed: '#e4c8d5' },
      media: { released: '#e4b7d2', pressed: '#d29bbd' },
    },
  },
  布布: {
    ink: '#343434', frame: '#929292', deck: '#cccccc', side: '#ababab',
    compact: {
      base: { released: '#eeeeee', pressed: '#cccccc' },
      primary: { released: '#feca8c', pressed: '#e3ad70' },
      ...compactHighlights,
    },
    extended: {
      base: { released: '#fff5e4', pressed: '#e7d1b1' },
      primary: { released: '#f5bd7e', pressed: '#dd9b56' },
      secondary: { released: '#c6d8bf', pressed: '#a1b997' },
      arrow: { released: '#a8c7a3', pressed: '#86ab83' },
      function: { released: '#e5eee0', pressed: '#c4d2bc' },
      navigation: { released: '#d7e4cc', pressed: '#b5c8a9' },
      numpad: { released: '#f1e2c5', pressed: '#d4c0a0' },
      media: { released: '#ebce97', pressed: '#cbaa6e' },
    },
  },
};

const primaryKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']);
const secondaryKeys = new Set([
  'Escape', 'Backspace', 'Tab', 'CapsLock', 'Enter', 'NumpadEnter', 'ShiftLeft', 'ShiftRight',
  'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'Fn',
]);
const extendedColors: Partial<Record<string, KeyColor>> = {
  Escape: 'primary', Enter: 'primary', NumpadEnter: 'primary',
  ContextMenu: 'secondary', NumLock: 'secondary',
  Insert: 'navigation', Home: 'navigation', PageUp: 'navigation',
  Delete: 'navigation', End: 'navigation', PageDown: 'navigation',
  PrintScreen: 'media', ScrollLock: 'media', Pause: 'media',
  AudioVolumeMute: 'media', AudioVolumeDown: 'media', AudioVolumeUp: 'media', LaunchApp2: 'media',
  NumpadDecimal: 'numpad',
};

export function keyColor(code: string, layout: LayoutId): KeyColor {
  if (layout !== '68') {
    // 功能键四个一组，数字区的数字本身用浅色，运算键和回车用更明显的颜色。
    if (/^F\d+$/.test(code)) return /^F[5-8]$/.test(code) ? 'function' : 'secondary';
    const color = extendedColors[code];
    if (color) return color;
    if (code.startsWith('Numpad')) return /^Numpad\d$/.test(code) ? 'numpad' : 'secondary';
  }
  if (code.startsWith('Arrow')) return 'arrow';
  if (primaryKeys.has(code)) return 'primary';
  return secondaryKeys.has(code) ? 'secondary' : 'base';
}
