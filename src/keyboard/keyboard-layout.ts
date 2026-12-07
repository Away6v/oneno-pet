interface Key {
  id: string;
  label: string;
  code?: number;
  accent?: 'orange' | 'mod';
}

interface KeySpec extends Key {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface KeyboardLayout {
  keys: readonly KeySpec[];
  columns: number;
  rows: number;
}

export const layoutIds = ['68', '87', '98', '104', '108'] as const;
export type LayoutId = typeof layoutIds[number];
export const defaultLayout: LayoutId = '68';
export const keyUnit = 0.15;

function key(id: string, label: string, code?: number, accent?: Key['accent']): Key {
  return { id, label, code, accent };
}

function modifier(id: string, label: string, code?: number) {
  return key(id, label, code, 'mod');
}

function letters(text: string): Key[] {
  return Array.from(text, letter => key(letter.toLowerCase(), letter, letter.charCodeAt(0),
    'WASD'.includes(letter) ? 'orange' : undefined));
}

type RowItem = Key | [Key, number];

function row(y: number, items: RowItem[], x = 0): KeySpec[] {
  return items.map(item => {
    const [spec, width] = Array.isArray(item) ? item : [item, 1];
    const result = { ...spec, x, y, width, height: 1 };
    x += width;
    return result;
  });
}

const escape = modifier('esc', 'Esc', 0x1b);
const grave = key('grave', '`', 0xc0);
const backspace = modifier('backspace', '⌫', 0x08);
const enter = key('enter', '↵', 0x0d, 'orange');
const leftShift = modifier('lshift', '⇧', 0xa0);
const rightShift = modifier('rshift', '⇧', 0xa1);
const leftControl = modifier('lctrl', 'Ctrl', 0xa2);
const rightControl = modifier('rctrl', 'Ctrl', 0xa3);
const leftAlt = modifier('lalt', 'Alt', 0xa4);
const rightAlt = modifier('ralt', 'Alt', 0xa5);
const fn = modifier('fn', 'Fn');
const leftWin = modifier('lwin', 'Win', 0x5b);
const rightWin = modifier('rwin', 'Win', 0x5c);
const menu = modifier('menu', 'Menu', 0x5d);
const space = key('space', '', 0x20);
const insert = modifier('insert', 'Ins', 0x2d);
const del = modifier('delete', 'Del', 0x2e);
const home = modifier('home', 'Home', 0x24);
const end = modifier('end', 'End', 0x23);
const pageUp = modifier('pageup', 'PgUp', 0x21);
const pageDown = modifier('pagedown', 'PgDn', 0x22);
const up = modifier('up', '↑', 0x26);
const arrows = [
  modifier('left', '←', 0x25), modifier('down', '↓', 0x28), modifier('right', '→', 0x27),
];

const digits = Array.from('1234567890', digit => key(digit, digit, digit.charCodeAt(0)));
const minus = key('minus', '-', 0xbd);
const equal = key('equal', '=', 0xbb);
const alphaQ: RowItem[] = [
  [modifier('tab', '↹', 0x09), 1.5], ...letters('QWERTYUIOP'),
  key('bracketleft', '[', 0xdb), key('bracketright', ']', 0xdd), [modifier('backslash', '\\', 0xdc), 1.5],
];
const alphaA: RowItem[] = [
  [modifier('caps', '⇪', 0x14), 1.75], ...letters('ASDFGHJKL'),
  key('semicolon', ';', 0xba), key('quote', "'", 0xde), [enter, 2.25],
];
const alphaZ: RowItem[] = [
  [leftShift, 2.25], ...letters('ZXCVBNM'), key('comma', ',', 0xbc), key('period', '.', 0xbe), key('slash', '/', 0xbf),
];
const leftBottom: RowItem[] = [[leftControl, 1.25], [leftWin, 1.25], [leftAlt, 1.25], [space, 6.25]];

function functionKeys() {
  const items = Array.from({ length: 12 }, (_, index) => modifier(`f${index + 1}`, `F${index + 1}`, 0x70 + index));
  return [
    ...row(0, [escape]),
    ...row(0, items.slice(0, 4), 2), ...row(0, items.slice(4, 8), 6.5), ...row(0, items.slice(8), 11),
  ];
}

function numpad(x: number, zeroWidth: number) {
  function numDigit(n: number) { return key(`num${n}`, String(n), 0x60 + n); }
  return [
    ...row(1.25, [modifier('numlock', 'Num', 0x90), key('numdivide', '/', 0x6f),
      key('nummultiply', '*', 0x6a), key('numsubtract', '-', 0x6d)], x),
    ...row(2.25, [numDigit(7), numDigit(8), numDigit(9)], x),
    ...row(3.25, [numDigit(4), numDigit(5), numDigit(6)], x),
    ...row(4.25, [numDigit(1), numDigit(2), numDigit(3)], x),
    ...row(5.25, [[numDigit(0), zeroWidth], key('numdecimal', '.', 0x6e)], x + 2 - zeroWidth),
    { ...key('numadd', '+', 0x6b), x: x + 3, y: 2.25, width: 1, height: 2 },
    { ...modifier('numenter', '↵', 0x10d), x: x + 3, y: 4.25, width: 1, height: 2 },
  ];
}

const compact68 = [
  ...row(0, [escape, ...digits, minus, equal, [backspace, 2], del]),
  ...row(1, [...alphaQ, pageUp]),
  ...row(2, [...alphaA, pageDown]),
  ...row(3, [...alphaZ, [rightShift, 1.75], up, end]),
  ...row(4, [...leftBottom, rightAlt, fn, rightControl, ...arrows]),
];

const tkl87 = [
  ...functionKeys(),
  ...row(0, [modifier('print', 'Prt', 0x2c), modifier('scroll', 'Scr', 0x91), modifier('pause', 'Pau', 0x13)], 15.5),
  ...row(1.25, [grave, ...digits, minus, equal, [backspace, 2]]),
  ...row(2.25, alphaQ),
  ...row(3.25, alphaA),
  ...row(4.25, [...alphaZ, [rightShift, 2.75]]),
  ...row(5.25, [...leftBottom, [rightAlt, 1.25], [rightWin, 1.25], [menu, 1.25], [rightControl, 1.25]]),
  ...row(1.25, [insert, home, pageUp], 15.5),
  ...row(2.25, [del, end, pageDown], 15.5),
  ...row(4.25, [up], 16.5),
  ...row(5.25, arrows, 15.5),
];

const compact98 = [
  ...functionKeys(),
  ...row(0, [del, home, pageUp, pageDown], 16.25),
  ...row(1.25, [grave, ...digits, minus, equal, [backspace, 2]]),
  ...row(2.25, alphaQ),
  ...row(3.25, alphaA),
  ...row(4.25, [...alphaZ, [rightShift, 1.75], up]),
  ...row(5.25, [...leftBottom, rightAlt, fn, rightControl, ...arrows]),
  ...numpad(16.25, 1),
];

const full104 = [...tkl87, ...numpad(19, 2)];
const full108 = [
  ...full104,
  ...row(0, [modifier('mute', 'Mute', 0xad), modifier('voldown', 'Vol−', 0xae),
    modifier('volup', 'Vol+', 0xaf), modifier('calculator', 'Calc', 0xb7)], 19),
];

function layout(keys: KeySpec[]): KeyboardLayout {
  return {
    keys,
    columns: Math.max(...keys.map(({ x, width }) => x + width)),
    rows: Math.max(...keys.map(({ y, height }) => y + height)),
  };
}

export const layouts: Readonly<Record<LayoutId, KeyboardLayout>> = {
  '68': layout(compact68),
  '87': layout(tkl87),
  '98': layout(compact98),
  '104': layout(full104),
  '108': layout(full108),
};

export function getKeyboardSize(layout: KeyboardLayout) {
  return { width: layout.columns * keyUnit + 0.14, depth: layout.rows * keyUnit + 0.14 };
}
