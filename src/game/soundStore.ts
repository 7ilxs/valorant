/**
 * Local Zero-Latency Audio Storage, Folder Auto-Classifier & Preload Registry
 * - Persists user-imported .mp3 / .wav / .ogg binary buffers + trim (start/duration) permanently in IndexedDB
 * - Supports per-weapon Fire / Reload slots for all 19 authentic VALORANT weapons + Headshot & 1st-5th Kill / ACE
 * - Supports whole-folder bulk import (webkitdirectory + recursive drag-and-drop) with subfolder & filename inference
 * - Discovers local static audio files placed under /public/sounds/ (zero external network fetches)
 */

import type { WeaponCategory, WeaponId } from './types';

export type ReloadableWeaponId = Exclude<WeaponId, 'knife'>;
export type WeaponFireSlotId = `${WeaponId}_fire`;
export type WeaponReloadSlotId = `${ReloadableWeaponId}_reload`;
export type CommonSoundSlotId =
  | 'kill_1'
  | 'kill_2'
  | 'kill_3'
  | 'kill_4'
  | 'kill_5';

export type SoundSlotId = CommonSoundSlotId | WeaponFireSlotId | WeaponReloadSlotId;

export const KILL_SLOT_IDS: CommonSoundSlotId[] = [
  'kill_1',
  'kill_2',
  'kill_3',
  'kill_4',
  'kill_5',
];

export interface WeaponSoundEntry {
  weaponId: WeaponId;
  name: string;
  nameJa: string;
  category: WeaponCategory;
  fireSlotId: WeaponFireSlotId;
  reloadSlotId: WeaponReloadSlotId | null;
}

export interface WeaponSoundCategoryGroup {
  category: WeaponCategory;
  labelJa: string;
  labelEn: string;
  weapons: WeaponSoundEntry[];
}

function makeFirearmEntry(
  weaponId: ReloadableWeaponId,
  name: string,
  nameJa: string,
  category: WeaponCategory
): WeaponSoundEntry {
  return {
    weaponId,
    name,
    nameJa,
    category,
    fireSlotId: `${weaponId}_fire`,
    reloadSlotId: `${weaponId}_reload`,
  };
}

/**
 * Strictly authentic VALORANT arsenal grouped in official Buy Menu order (19 weapons total).
 */
export const VALORANT_WEAPON_SOUND_GROUPS: WeaponSoundCategoryGroup[] = [
  {
    category: 'sidearm',
    labelJa: 'サイドアーム',
    labelEn: 'SIDEARMS',
    weapons: [
      makeFirearmEntry('classic', 'Classic', 'クラシック', 'sidearm'),
      makeFirearmEntry('shorty', 'Shorty', 'ショーティー', 'sidearm'),
      makeFirearmEntry('frenzy', 'Frenzy', 'フレンジー', 'sidearm'),
      makeFirearmEntry('ghost', 'Ghost', 'ゴースト', 'sidearm'),
      makeFirearmEntry('sheriff', 'Sheriff', 'シェリフ', 'sidearm'),
    ],
  },
  {
    category: 'smg',
    labelJa: 'SMG',
    labelEn: 'SMGS',
    weapons: [
      makeFirearmEntry('stinger', 'Stinger', 'スティンガー', 'smg'),
      makeFirearmEntry('spectre', 'Spectre', 'スペクター', 'smg'),
    ],
  },
  {
    category: 'shotgun',
    labelJa: 'ショットガン',
    labelEn: 'SHOTGUNS',
    weapons: [
      makeFirearmEntry('bucky', 'Bucky', 'バッキー', 'shotgun'),
      makeFirearmEntry('judge', 'Judge', 'ジャッジ', 'shotgun'),
    ],
  },
  {
    category: 'rifle',
    labelJa: 'ライフル',
    labelEn: 'RIFLES',
    weapons: [
      makeFirearmEntry('bulldog', 'Bulldog', 'ブルドッグ', 'rifle'),
      makeFirearmEntry('guardian', 'Guardian', 'ガーディアン', 'rifle'),
      makeFirearmEntry('phantom', 'Phantom', 'ファントム', 'rifle'),
      makeFirearmEntry('vandal', 'Vandal', 'ヴァンダル', 'rifle'),
    ],
  },
  {
    category: 'sniper',
    labelJa: 'スナイパー',
    labelEn: 'SNIPER RIFLES',
    weapons: [
      makeFirearmEntry('marshal', 'Marshal', 'マーシャル', 'sniper'),
      makeFirearmEntry('outlaw', 'Outlaw', 'アウトロー', 'sniper'),
      makeFirearmEntry('operator', 'Operator', 'オペレーター', 'sniper'),
    ],
  },
  {
    category: 'heavy',
    labelJa: 'マシンガン',
    labelEn: 'MACHINE GUNS',
    weapons: [
      makeFirearmEntry('ares', 'Ares', 'アレス', 'heavy'),
      makeFirearmEntry('odin', 'Odin', 'オーディン', 'heavy'),
    ],
  },
  {
    category: 'melee',
    labelJa: '近接武器',
    labelEn: 'MELEE',
    weapons: [
      {
        weaponId: 'knife',
        name: 'Melee',
        nameJa: '近接武器 (ナイフ)',
        category: 'melee',
        fireSlotId: 'knife_fire',
        reloadSlotId: null,
      },
    ],
  },
];

export const ALL_WEAPON_SOUND_ENTRIES: WeaponSoundEntry[] = VALORANT_WEAPON_SOUND_GROUPS.flatMap(
  (g) => g.weapons
);

export function getWeaponFireSlotId(weaponId: WeaponId): WeaponFireSlotId {
  return `${weaponId}_fire`;
}

export function getWeaponReloadSlotId(weaponId: WeaponId): WeaponReloadSlotId | null {
  if (weaponId === 'knife') return null;
  return `${weaponId}_reload`;
}

export function parseWeaponSoundSlot(
  slotId: SoundSlotId
): { weaponId: WeaponId; action: 'fire' | 'reload' } | null {
  if (slotId.endsWith('_fire')) {
    return {
      weaponId: slotId.slice(0, -'_fire'.length) as WeaponId,
      action: 'fire',
    };
  }
  if (slotId.endsWith('_reload')) {
    return {
      weaponId: slotId.slice(0, -'_reload'.length) as WeaponId,
      action: 'reload',
    };
  }
  return null;
}

export interface SoundSlotSpec {
  id: SoundSlotId;
  label: string;
  shortLabel: string;
  category: 'weapon' | 'hit' | 'kill';
  weaponId?: WeaponId;
  weaponCategory?: WeaponCategory;
  weaponAction?: 'fire' | 'reload';
  defaultLocalFile: string;
  description: string;
}

export const COMMON_SOUND_SLOT_SPECS: SoundSlotSpec[] = [
  {
    id: 'kill_1',
    label: '1st Kill 効果音',
    shortLabel: '1st Kill',
    category: 'kill',
    defaultLocalFile: 'kill_1.mp3',
    description: '1キル目のキル確定サウンド',
  },
  {
    id: 'kill_2',
    label: '2nd Kill 効果音',
    shortLabel: '2nd Kill',
    category: 'kill',
    defaultLocalFile: 'kill_2.mp3',
    description: '2キル目の上昇キルサウンド',
  },
  {
    id: 'kill_3',
    label: '3rd Kill 効果音',
    shortLabel: '3rd Kill',
    category: 'kill',
    defaultLocalFile: 'kill_3.mp3',
    description: '3キル目の連続キルサウンド',
  },
  {
    id: 'kill_4',
    label: '4th Kill 効果音',
    shortLabel: '4th Kill',
    category: 'kill',
    defaultLocalFile: 'kill_4.mp3',
    description: '4キル目・エース王手のキルサウンド',
  },
  {
    id: 'kill_5',
    label: '5th Kill / ACE 効果音',
    shortLabel: '5th / ACE',
    category: 'kill',
    defaultLocalFile: 'kill_5.mp3',
    description: '5キル達成時のACEフィニッシュサウンド',
  },
];

export const WEAPON_SOUND_SLOT_SPECS: SoundSlotSpec[] = ALL_WEAPON_SOUND_ENTRIES.flatMap((w) => {
  const specs: SoundSlotSpec[] = [
    {
      id: w.fireSlotId,
      label: w.weaponId === 'knife' ? `${w.name} 振り音` : `${w.name} 発砲音`,
      shortLabel: w.weaponId === 'knife' ? `${w.name} 振り` : `${w.name} 発砲`,
      category: 'weapon',
      weaponId: w.weaponId,
      weaponCategory: w.category,
      weaponAction: 'fire',
      defaultLocalFile: `${w.fireSlotId}.mp3`,
      description:
        w.weaponId === 'knife'
          ? '近接武器（ナイフ）の斬撃・振り音'
          : `${w.nameJa} 装備時の発砲音（連射多重再生対応）`,
    },
  ];
  if (w.reloadSlotId) {
    specs.push({
      id: w.reloadSlotId,
      label: `${w.name} リロード音`,
      shortLabel: `${w.name} リロード`,
      category: 'weapon',
      weaponId: w.weaponId,
      weaponCategory: w.category,
      weaponAction: 'reload',
      defaultLocalFile: `${w.reloadSlotId}.mp3`,
      description: `${w.nameJa} 装備時のリロード効果音`,
    });
  }
  return specs;
});

export const SOUND_SLOT_SPECS: SoundSlotSpec[] = [
  ...COMMON_SOUND_SLOT_SPECS,
  ...WEAPON_SOUND_SLOT_SPECS,
];

export const ALL_SOUND_SLOT_IDS: SoundSlotId[] = SOUND_SLOT_SPECS.map((s) => s.id);
const VALID_SOUND_SLOT_SET = new Set<string>(ALL_SOUND_SLOT_IDS);

export function isValidSoundSlotId(id: string): id is SoundSlotId {
  return VALID_SOUND_SLOT_SET.has(id);
}

export interface AudioAssetGuideLink {
  id: string;
  title: string;
  category: string;
  url: string;
  note: string;
}

export const AUDIO_ASSET_GUIDE_LINKS: AudioAssetGuideLink[] = [
  {
    id: 'gdrive-pack',
    title: 'Googleドライブ整理済み音声フォルダ',
    category: 'Google Drive',
    url: 'https://drive.google.com/drive/folders/1ZZhnoEgYBdEtntOTG_5dsPOCyTr4kORu?usp=drive_link',
    note: 'フォルダごとPCへダウンロード＆展開し、「音声フォルダを一括読み込み」で丸ごと取り込みできます',
  },
  {
    id: 'myinstants-kill',
    title: 'キル音・エース音',
    category: 'MyInstants',
    url: 'https://www.myinstants.com/ja/search/?name=valorant+kill',
    note: '1st〜5th Kill / ACE 効果音のMP3ダウンロード向け',
  },
  {
    id: 'audiocom-kills',
    title: 'キル音まとめ (WAV / MP3)',
    category: 'Audio.com',
    url: 'https://audio.com/max-1834139922633035/audio/valorant-kill-sounds',
    note: 'VALORANTキル効果音パックのまとめ音源（自動5分割＋トリミング対応）',
  },
  {
    id: 'quicksounds-valorant',
    title: '銃声・各種効果音',
    category: 'QuickSounds',
    url: 'https://quicksounds.com/library/sounds/valorant',
    note: 'Vandal / Phantom / Operator 等、武器ごとの銃声や各種SEライブラリ',
  },
  {
    id: 'myinstants-gun',
    title: '武器発砲音・リロード音',
    category: 'MyInstants',
    url: 'https://www.myinstants.com/ja/search/?name=valorant+gun',
    note: '武器別発砲音・リロード音の単発MP3取得向け',
  },
];

export interface SoundTrimConfig {
  startSec: number;
  durationSec: number | null; // null = play until end of buffer
}

export interface StoredSoundRecord {
  slotId: SoundSlotId;
  fileName: string;
  mimeType: string;
  arrayBuffer: ArrayBuffer;
  sizeBytes: number;
  updatedAt: number;
  trimStartSec?: number;
  trimDurationSec?: number | null;
}

export type SoundSlotSource = 'indexeddb' | 'local' | 'synth';

export interface SoundSlotRuntimeState {
  slotId: SoundSlotId;
  source: SoundSlotSource;
  fileName: string | null;
  sizeBytes: number;
  durationSec: number | null;
  trimStartSec: number;
  trimDurationSec: number | null;
  decodedReady: boolean;
  updatedAt: number | null;
}

const DB_NAME = 'radiant_point_sound_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'sound_slots';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openSoundDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slotId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function saveSoundSlotToIndexedDb(record: StoredSoundRecord): Promise<boolean> {
  const db = await openSoundDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      // Store an isolated copy so Web Audio decodeAudioData detachment never mutates persisted bytes
      const payload: StoredSoundRecord = {
        ...record,
        arrayBuffer: record.arrayBuffer.slice(0),
        trimStartSec: Math.max(0, record.trimStartSec ?? 0),
        trimDurationSec:
          record.trimDurationSec !== undefined &&
          record.trimDurationSec !== null &&
          record.trimDurationSec > 0
            ? record.trimDurationSec
            : null,
      };
      store.put(payload);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function updateSoundSlotTrimInIndexedDb(
  slotId: SoundSlotId,
  trimStartSec: number,
  trimDurationSec: number | null
): Promise<boolean> {
  const db = await openSoundDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(slotId);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredSoundRecord | undefined;
        if (!existing) {
          resolve(false);
          return;
        }
        const updated: StoredSoundRecord = {
          ...existing,
          trimStartSec: Math.max(0, trimStartSec),
          trimDurationSec: trimDurationSec !== null && trimDurationSec > 0 ? trimDurationSec : null,
          updatedAt: Date.now(),
        };
        store.put(updated);
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadAllSoundSlotsFromIndexedDb(): Promise<StoredSoundRecord[]> {
  const db = await openSoundDb();
  if (!db) return [];
  return new Promise<StoredSoundRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as StoredSoundRecord[]) : [];
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteSoundSlotFromIndexedDb(slotId: SoundSlotId): Promise<boolean> {
  const db = await openSoundDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slotId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function clearAllSoundSlotsFromIndexedDb(): Promise<boolean> {
  const db = await openSoundDb();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export interface DiscoveredLocalSound {
  url: string;
  fileName: string;
  sizeBytes: number;
}

function getSoundBasePrefix(): string {
  const rawBase =
    (typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  return rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
}

function normalizeSoundUrl(entryPath: string, basePrefix: string): string {
  const trimmed = entryPath.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith(`${basePrefix}sounds/`)) return trimmed;
  if (trimmed.startsWith('/sounds/')) return `${basePrefix}${trimmed.slice(1)}`;
  if (trimmed.startsWith('sounds/')) return `${basePrefix}${trimmed}`;
  if (trimmed.startsWith('/')) return `${basePrefix}${trimmed.slice(1)}`;
  return `${basePrefix}sounds/${trimmed}`;
}

async function fetchManifestMap(
  manifestUrl: string,
  basePrefix: string
): Promise<Partial<Record<SoundSlotId, DiscoveredLocalSound>> | null> {
  try {
    const res = await fetch(manifestUrl, { cache: 'no-store' });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('text/html')) return null;
    const json = (await res.json()) as {
      files?: Partial<Record<SoundSlotId, string | DiscoveredLocalSound>>;
    };
    if (!json || !json.files || typeof json.files !== 'object') return null;
    const out: Partial<Record<SoundSlotId, DiscoveredLocalSound>> = {};
    let count = 0;
    for (const slotId of ALL_SOUND_SLOT_IDS) {
      const entry = json.files[slotId];
      if (typeof entry === 'string' && entry.trim()) {
        out[slotId] = {
          url: normalizeSoundUrl(entry, basePrefix),
          fileName: entry.split('/').pop() || entry,
          sizeBytes: 0,
        };
        count++;
      } else if (entry && typeof entry === 'object' && entry.url) {
        out[slotId] = {
          url: normalizeSoundUrl(entry.url, basePrefix),
          fileName: entry.fileName || entry.url.split('/').pop() || `${slotId}.wav`,
          sizeBytes: entry.sizeBytes || 0,
        };
        count++;
      }
    }
    return count > 0 ? out : null;
  } catch {
    return null;
  }
}

/**
 * Discovers pre-bundled production audio files placed under /public/sounds/.
 * Priority:
 * 1) `${BASE_URL}sounds/sounds_manifest.json` (generated by deploy ZIP exporter — works on Cloudflare Pages/Workers)
 * 2) `${BASE_URL}sounds/manifest.json` (compatibility static manifest)
 * 3) `/api/local-sounds` (local dev Express directory listing)
 */
export async function discoverLocalStaticSounds(): Promise<
  Partial<Record<SoundSlotId, DiscoveredLocalSound>>
> {
  if (typeof fetch === 'undefined') return {};
  const basePrefix = getSoundBasePrefix();

  const fromSoundsManifest = await fetchManifestMap(
    `${basePrefix}sounds/sounds_manifest.json`,
    basePrefix
  );
  if (fromSoundsManifest) return fromSoundsManifest;

  const fromLegacyManifest = await fetchManifestMap(
    `${basePrefix}sounds/manifest.json`,
    basePrefix
  );
  if (fromLegacyManifest) return fromLegacyManifest;

  try {
    const res = await fetch('/api/local-sounds', { cache: 'no-store' });
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('text/html')) {
        const json = (await res.json()) as {
          files?: Partial<Record<SoundSlotId, DiscoveredLocalSound>>;
        };
        if (json && json.files && typeof json.files === 'object') {
          const out: Partial<Record<SoundSlotId, DiscoveredLocalSound>> = {};
          for (const slotId of ALL_SOUND_SLOT_IDS) {
            const entry = json.files[slotId];
            if (entry && entry.url) {
              out[slotId] = {
                ...entry,
                url: normalizeSoundUrl(entry.url, basePrefix),
              };
            }
          }
          return out;
        }
      }
    }
  } catch {
    // Ignore when Express backend isn't running (static Cloudflare Pages deploy)
  }
  return {};
}

export interface ImportedAudioCandidate {
  file: File;
  relativePath: string;
}

export type InferredAudioTarget =
  | { kind: 'slot'; slotId: SoundSlotId; priority: number }
  | { kind: 'kill_compilation' }
  | { kind: 'kill_generic' }
  | { kind: 'unknown' };

function normalizeForMatch(text: string): string {
  return text.normalize('NFKC').toLowerCase();
}

const WEAPON_MATCHERS: Array<{ weaponId: WeaponId; pattern: RegExp }> = [
  { weaponId: 'classic', pattern: /(?:^|[^a-z])classic(?:[^a-z]|$)|クラシック/ },
  { weaponId: 'shorty', pattern: /(?:^|[^a-z])shorty(?:[^a-z]|$)|ショーティー|ショーティ/ },
  { weaponId: 'frenzy', pattern: /(?:^|[^a-z])frenzy(?:[^a-z]|$)|フレンジー|フレンジ/ },
  { weaponId: 'ghost', pattern: /(?:^|[^a-z])ghost(?:[^a-z]|$)|ゴースト/ },
  { weaponId: 'sheriff', pattern: /(?:^|[^a-z])sheriff(?:[^a-z]|$)|シェリフ/ },
  { weaponId: 'stinger', pattern: /(?:^|[^a-z])stinger(?:[^a-z]|$)|スティンガー/ },
  { weaponId: 'spectre', pattern: /(?:^|[^a-z])spectre(?:[^a-z]|$)|スペクター/ },
  { weaponId: 'bucky', pattern: /(?:^|[^a-z])bucky(?:[^a-z]|$)|バッキー/ },
  { weaponId: 'judge', pattern: /(?:^|[^a-z])judge(?:[^a-z]|$)|ジャッジ/ },
  { weaponId: 'bulldog', pattern: /(?:^|[^a-z])bulldog(?:[^a-z]|$)|ブルドッグ/ },
  { weaponId: 'guardian', pattern: /(?:^|[^a-z])guardian(?:[^a-z]|$)|ガーディアン/ },
  { weaponId: 'phantom', pattern: /(?:^|[^a-z])phantom(?:[^a-z]|$)|ファントム/ },
  { weaponId: 'vandal', pattern: /(?:^|[^a-z])vandal(?:[^a-z]|$)|ヴァンダル|バンダル/ },
  { weaponId: 'marshal', pattern: /(?:^|[^a-z])marshal(?:[^a-z]|$)|マーシャル/ },
  { weaponId: 'outlaw', pattern: /(?:^|[^a-z])outlaw(?:[^a-z]|$)|アウトロー/ },
  { weaponId: 'operator', pattern: /(?:^|[^a-z])operator(?:[^a-z]|$)|オペレーター/ },
  { weaponId: 'ares', pattern: /(?:^|[^a-z])ares(?:[^a-z]|$)|アレス/ },
  { weaponId: 'odin', pattern: /(?:^|[^a-z])odin(?:[^a-z]|$)|オーディン/ },
  {
    weaponId: 'knife',
    pattern: /(?:^|[^a-z])(melee|knife)(?:[^a-z]|$)|ナイフ|近接/,
  },
];

function detectWeaponId(text: string): WeaponId | null {
  for (const m of WEAPON_MATCHERS) {
    if (m.pattern.test(text)) return m.weaponId;
  }
  return null;
}

const RELOAD_KEYWORD_RE =
  /(reload|mag[\s_-]*(in|out|swap)?|bolt|clip|cylinder|リロード|装填)/;
const FIRE_KEYWORD_RE =
  /(fire|gunshot|gun[\s_-]*shot|shot|shoot|swing|slash|equip|発砲|銃声|振り|斬)/;

/**
 * Classifies an imported audio file using BOTH its filename and parent subfolder names:
 * - Common SFX: Headshot, 1st..5th Kill / ACE, and multi-kill compilations
 * - Per-weapon Fire & Reload: `vandal_fire.mp3`, `phantom_reload.mp3`, `Vandal/reload.wav`,
 *   `武器発砲音・リロード音/sheriff.mp3`, `knife_swing.mp3`, etc.
 */
export function inferAudioTargetFromPath(
  fileName: string,
  relativePath = ''
): InferredAudioTarget {
  const name = normalizeForMatch(fileName);
  const fullPath = normalizeForMatch(relativePath || fileName);
  const dirOnly = fullPath.includes('/') ? fullPath.slice(0, fullPath.lastIndexOf('/')) : '';

  // 1) Multi-kill compilation file (e.g. "Valorant kill sounds 🔥.mp3", "all kill sounds", "kill pack", "まとめ")
  const hasExplicitKillIndex =
    /(ace|エース|5th|fifth|penta|5k|kill[\s_-]*5|5キル|4th|fourth|quad|4k|kill[\s_-]*4|4キル|3rd|third|triple|3k|kill[\s_-]*3|3キル|2nd|second|double|2k|kill[\s_-]*2|2キル|1st|first|single|1k|kill[\s_-]*1|1キル)/.test(
      name
    );
  if (
    !hasExplicitKillIndex &&
    (/(kill[\s_-]*sounds|kills|all[\s_-]*kill|kill[\s_-]*pack|1[\s_-]*[-~〜][\s_-]*5|まとめ|全キル|連続キル)/.test(
      name
    ) ||
      (/kill/.test(name) && /まとめ|pack|sounds/.test(fullPath)))
  ) {
    return { kind: 'kill_compilation' };
  }

  // 3) Specific 1st - 5th Kill / ACE by filename
  if (/(ace|エース|kill[\s_-]*5|5th|fifth|penta|5k|5[\s_-]*kill|5キル)/.test(name)) {
    return { kind: 'slot', slotId: 'kill_5', priority: 100 };
  }
  if (/(kill[\s_-]*4|4th|fourth|quad|4k|4[\s_-]*kill|4キル)/.test(name)) {
    return { kind: 'slot', slotId: 'kill_4', priority: 100 };
  }
  if (/(kill[\s_-]*3|3rd|third|triple|3k|3[\s_-]*kill|3キル)/.test(name)) {
    return { kind: 'slot', slotId: 'kill_3', priority: 100 };
  }
  if (/(kill[\s_-]*2|2nd|second|double|2k|2[\s_-]*kill|2キル)/.test(name)) {
    return { kind: 'slot', slotId: 'kill_2', priority: 100 };
  }
  if (/(kill[\s_-]*1|1st|first|single|1k|1[\s_-]*kill|1キル)/.test(name)) {
    return { kind: 'slot', slotId: 'kill_1', priority: 100 };
  }

  // 4) Per-weapon Fire / Reload matching (filename first, then parent folder name)
  const weaponInName = detectWeaponId(name);
  const weaponInDir = weaponInName ? null : detectWeaponId(dirOnly);
  const matchedWeapon = weaponInName || weaponInDir;

  if (matchedWeapon) {
    const isReloadInName = RELOAD_KEYWORD_RE.test(name);
    const isFireInName = FIRE_KEYWORD_RE.test(name);
    const isReloadOnlyDir =
      RELOAD_KEYWORD_RE.test(dirOnly) && !/(発砲|銃声|fire|gunshot|shot)/.test(dirOnly);

    const isReload =
      matchedWeapon !== 'knife' &&
      (isReloadInName || (!isFireInName && isReloadOnlyDir));

    if (isReload) {
      const reloadSlot = getWeaponReloadSlotId(matchedWeapon);
      if (reloadSlot) {
        const prio = weaponInName ? (isReloadInName ? 120 : 105) : 95;
        return { kind: 'slot', slotId: reloadSlot, priority: prio };
      }
    }

    const fireSlot = getWeaponFireSlotId(matchedWeapon);
    const prio = weaponInName ? (isFireInName ? 120 : 110) : isFireInName ? 95 : 85;
    return { kind: 'slot', slotId: fireSlot, priority: prio };
  }

  // 5) Subfolder-based fallback inference for Kill folders
  if (/(キル|エース|kill|ace)/.test(dirOnly) || /(kill|キル)/.test(name)) {
    const numMatch = name.match(/(?:^|[\s_-])([1-5])(?:[\s_.-]|$)/);
    if (numMatch) {
      return { kind: 'slot', slotId: `kill_${numMatch[1]}` as SoundSlotId, priority: 85 };
    }
    return { kind: 'kill_generic' };
  }

  return { kind: 'unknown' };
}

/**
 * Legacy single-filename helper kept for compatibility.
 */
export function inferSoundSlotFromFileName(
  fileName: string,
  relativePath = ''
): SoundSlotId | null {
  const target = inferAudioTargetFromPath(fileName, relativePath);
  if (target.kind === 'slot') return target.slotId;
  if (target.kind === 'kill_generic') return 'kill_1';
  return null;
}

export function isSupportedAudioFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (
    lower.endsWith('.mp3') ||
    lower.endsWith('.wav') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.m4a') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.flac')
  ) {
    return true;
  }
  return file.type.startsWith('audio/') || file.type === 'application/ogg';
}

interface WebkitFileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (cb: (f: File) => void, err?: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (
      cb: (entries: WebkitFileSystemEntryLike[]) => void,
      err?: (e: unknown) => void
    ) => void;
  };
}

async function readEntryRecursively(
  entry: WebkitFileSystemEntryLike,
  out: ImportedAudioCandidate[]
): Promise<void> {
  if (entry.isFile && entry.file) {
    await new Promise<void>((resolve) => {
      entry.file!(
        (file) => {
          const cleanPath = (entry.fullPath || file.name).replace(/^\/+/, '');
          out.push({ file, relativePath: cleanPath });
          resolve();
        },
        () => resolve()
      );
    });
    return;
  }

  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const readBatch = (): Promise<WebkitFileSystemEntryLike[]> =>
      new Promise((resolve) => {
        reader.readEntries(
          (entries) => resolve(entries || []),
          () => resolve([])
        );
      });

    while (true) {
      const batch = await readBatch();
      if (batch.length === 0) break;
      for (const child of batch) {
        await readEntryRecursively(child, out);
      }
    }
  }
}

/**
 * Extracts files AND recursively traverses dropped folders from a DragEvent DataTransfer.
 */
export async function collectFilesFromDataTransfer(
  dataTransfer: DataTransfer
): Promise<ImportedAudioCandidate[]> {
  const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const entries: WebkitFileSystemEntryLike[] = [];

  for (const item of items) {
    const getEntry = (item as unknown as {
      webkitGetAsEntry?: () => WebkitFileSystemEntryLike | null;
    }).webkitGetAsEntry;
    if (typeof getEntry === 'function') {
      const entry = getEntry.call(item);
      if (entry) entries.push(entry);
    }
  }

  if (entries.length > 0) {
    const out: ImportedAudioCandidate[] = [];
    for (const entry of entries) {
      await readEntryRecursively(entry, out);
    }
    return out;
  }

  const files = dataTransfer.files ? Array.from(dataTransfer.files) : [];
  return files.map((file) => ({
    file,
    relativePath:
      (file as unknown as { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
}

export function collectFilesFromFileList(fileList: FileList | File[]): ImportedAudioCandidate[] {
  return Array.from(fileList).map((file) => ({
    file,
    relativePath:
      (file as unknown as { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
}
