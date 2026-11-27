export type KeybindActionId =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'crouch'
  | 'walk'
  | 'fire'
  | 'ads'
  | 'reload'
  | 'dropWeapon'
  | 'equipPrimary'
  | 'equipSecondary'
  | 'equipMelee'
  | 'equipSpike'
  | 'ability1'
  | 'ability2'
  | 'signatureAbility'
  | 'ultimate'
  | 'buyMenu'
  | 'scoreboard'
  | 'menu';

export type KeybindMap = Record<KeybindActionId, string>;

export const DEFAULT_KEYBINDS: KeybindMap = {
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'Space',
  crouch: 'ControlLeft',
  walk: 'ShiftLeft',
  fire: 'Mouse0',
  ads: 'Mouse2',
  reload: 'KeyR',
  dropWeapon: 'KeyG',
  equipPrimary: 'Digit1',
  equipSecondary: 'Digit2',
  equipMelee: 'Digit3',
  equipSpike: 'Digit4',
  ability1: 'KeyC',
  ability2: 'KeyQ',
  signatureAbility: 'KeyE',
  ultimate: 'KeyX',
  buyMenu: 'KeyB',
  scoreboard: 'Tab',
  menu: 'Escape',
};

export interface KeybindActionMeta {
  id: KeybindActionId;
  labelJa: string;
  labelEn: string;
  hint?: string;
}

export interface KeybindSectionMeta {
  id: 'movement' | 'action' | 'combat' | 'ability' | 'ui';
  titleJa: string;
  titleEn: string;
  actions: KeybindActionMeta[];
}

export const KEYBIND_SECTIONS: KeybindSectionMeta[] = [
  {
    id: 'movement',
    titleJa: '移動',
    titleEn: 'MOVEMENT',
    actions: [
      { id: 'moveForward', labelJa: '前進', labelEn: 'MOVE FORWARD' },
      { id: 'moveBackward', labelJa: '後退', labelEn: 'MOVE BACKWARD' },
      { id: 'moveLeft', labelJa: '左移動', labelEn: 'STRAFE LEFT' },
      { id: 'moveRight', labelJa: '右移動', labelEn: 'STRAFE RIGHT' },
    ],
  },
  {
    id: 'action',
    titleJa: 'アクション',
    titleEn: 'ACTIONS',
    actions: [
      { id: 'jump', labelJa: 'ジャンプ', labelEn: 'JUMP' },
      { id: 'crouch', labelJa: 'しゃがみ', labelEn: 'CROUCH' },
      { id: 'walk', labelJa: '歩き / スニーク', labelEn: 'WALK / SILENT' },
    ],
  },
  {
    id: 'combat',
    titleJa: '武器・戦闘',
    titleEn: 'EQUIPMENT & COMBAT',
    actions: [
      { id: 'fire', labelJa: '射撃', labelEn: 'FIRE' },
      { id: 'ads', labelJa: 'ADS / ズーム・オルト射撃', labelEn: 'ALT FIRE / ZOOM' },
      { id: 'reload', labelJa: 'リロード', labelEn: 'RELOAD' },
      { id: 'dropWeapon', labelJa: '武器ドロップ', labelEn: 'DROP WEAPON' },
      { id: 'equipPrimary', labelJa: 'メイン武器', labelEn: 'EQUIP PRIMARY' },
      { id: 'equipSecondary', labelJa: 'サブ武器', labelEn: 'EQUIP SIDEARM' },
      { id: 'equipMelee', labelJa: '近接 / ナイフ', labelEn: 'EQUIP MELEE' },
      {
        id: 'equipSpike',
        labelJa: 'スパイク装備 / 設置・解除',
        labelEn: 'EQUIP / PLANT / DEFUSE SPIKE',
        hint: '長押しで設置・解除',
      },
    ],
  },
  {
    id: 'ability',
    titleJa: 'アビリティ',
    titleEn: 'ABILITIES',
    actions: [
      { id: 'ability1', labelJa: 'アビリティ 1 (C枠)', labelEn: 'ABILITY 1' },
      { id: 'ability2', labelJa: 'アビリティ 2 (Q枠)', labelEn: 'ABILITY 2' },
      { id: 'signatureAbility', labelJa: 'シグネチャーアビリティ (E枠)', labelEn: 'SIGNATURE ABILITY' },
      { id: 'ultimate', labelJa: 'アルティメット (X枠)', labelEn: 'ULTIMATE' },
    ],
  },
  {
    id: 'ui',
    titleJa: 'UI・その他',
    titleEn: 'INTERFACE & MENU',
    actions: [
      { id: 'buyMenu', labelJa: '購入メニュー / バイメニュー', labelEn: 'BUY MENU' },
      { id: 'scoreboard', labelJa: 'スコアボード表示', labelEn: 'SCOREBOARD' },
      { id: 'menu', labelJa: '設定 / ポーズメニュー', labelEn: 'SETTINGS / MENU' },
    ],
  },
];

export const KEYBIND_ACTION_LABEL_MAP: Record<KeybindActionId, string> = KEYBIND_SECTIONS.reduce(
  (acc, sec) => {
    for (const act of sec.actions) {
      acc[act.id] = act.labelJa;
    }
    return acc;
  },
  {} as Record<KeybindActionId, string>
);

const STORAGE_KEY = 'val_custom_keybinds_v1';

let keybindCaptureActive = false;

export function setKeybindCaptureActive(active: boolean): void {
  keybindCaptureActive = active;
}

export function isKeybindCaptureActive(): boolean {
  return keybindCaptureActive;
}

export function mouseButtonToCode(button: number): string | null {
  if (button === 0) return 'Mouse0';
  if (button === 1) return 'Mouse1';
  if (button === 2) return 'Mouse2';
  if (button === 3) return 'Mouse3';
  if (button === 4) return 'Mouse4';
  return null;
}

export function normalizeKeybinds(partial?: Partial<KeybindMap> | null): KeybindMap {
  const result: KeybindMap = { ...DEFAULT_KEYBINDS };
  if (!partial) return result;
  (Object.keys(DEFAULT_KEYBINDS) as KeybindActionId[]).forEach((k) => {
    const val = partial[k];
    if (typeof val === 'string') {
      result[k] = val;
    }
  });
  return result;
}

export function loadSavedKeybinds(): KeybindMap {
  if (typeof window === 'undefined') return { ...DEFAULT_KEYBINDS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYBINDS };
    const parsed = JSON.parse(raw) as Partial<KeybindMap>;
    return normalizeKeybinds(parsed);
  } catch {
    return { ...DEFAULT_KEYBINDS };
  }
}

export function saveKeybinds(map: KeybindMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeKeybinds(map)));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function findConflictingActions(
  map: KeybindMap,
  targetAction: KeybindActionId,
  newCode: string
): KeybindActionId[] {
  if (!newCode) return [];
  const conflicts: KeybindActionId[] = [];
  (Object.keys(map) as KeybindActionId[]).forEach((id) => {
    if (id !== targetAction && map[id] === newCode) {
      conflicts.push(id);
    }
  });
  return conflicts;
}

export function getAllDuplicateKeyCodes(map: KeybindMap): Set<string> {
  const counts = new Map<string, number>();
  (Object.keys(map) as KeybindActionId[]).forEach((id) => {
    const code = map[id];
    if (!code) return;
    counts.set(code, (counts.get(code) || 0) + 1);
  });
  const dupes = new Set<string>();
  counts.forEach((cnt, code) => {
    if (cnt > 1) dupes.add(code);
  });
  return dupes;
}

/**
 * Formats a KeyboardEvent.code or Mouse0..Mouse4 string into a readable label.
 * compact = true is used for HUD keycaps ([W], [LMB], [M4]); compact = false for Settings buttons.
 */
export function formatKeyCode(code: string | undefined | null, compact = false): string {
  if (!code) return compact ? '—' : '未割当';

  switch (code) {
    case 'Mouse0':
      return compact ? 'LMB' : '左クリック (LMB)';
    case 'Mouse1':
      return compact ? 'MMB' : 'ホイール (MMB)';
    case 'Mouse2':
      return compact ? 'RMB' : '右クリック (RMB)';
    case 'Mouse3':
      return compact ? 'M4' : 'サイド4 (Mouse4)';
    case 'Mouse4':
      return compact ? 'M5' : 'サイド5 (Mouse5)';
    case 'Space':
      return compact ? 'SPACE' : 'Space';
    case 'ControlLeft':
      return compact ? 'L-CTRL' : 'Left Ctrl';
    case 'ControlRight':
      return compact ? 'R-CTRL' : 'Right Ctrl';
    case 'ShiftLeft':
      return compact ? 'L-SHIFT' : 'Left Shift';
    case 'ShiftRight':
      return compact ? 'R-SHIFT' : 'Right Shift';
    case 'AltLeft':
      return compact ? 'L-ALT' : 'Left Alt';
    case 'AltRight':
      return compact ? 'R-ALT' : 'Right Alt';
    case 'Tab':
      return 'TAB';
    case 'Escape':
      return 'ESC';
    case 'CapsLock':
      return 'CAPS';
    case 'Enter':
      return 'ENTER';
    case 'Backspace':
      return 'BS';
    case 'Backquote':
      return '`';
    case 'Minus':
      return '-';
    case 'Equal':
      return '=';
    case 'BracketLeft':
      return '[';
    case 'BracketRight':
      return ']';
    case 'Backslash':
      return '\\';
    case 'Semicolon':
      return ';';
    case 'Quote':
      return "'";
    case 'Comma':
      return ',';
    case 'Period':
      return '.';
    case 'Slash':
      return '/';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    default:
      break;
  }

  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3);
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith('Numpad')) {
    return `NUM ${code.slice(6)}`;
  }
  return code.toUpperCase();
}
