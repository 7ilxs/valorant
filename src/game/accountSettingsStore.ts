import { DEFAULT_SETTINGS } from './constants';
import { loadSavedKeybinds, saveKeybinds } from './keybinds';
import {
  type AccountSettingsRecord,
  normalizeAccountDisplayTag,
  sanitizeAccountUserId,
  sanitizeGameSettings,
} from './settingsSanitizer';
import { fetchSupabaseAccountSettings, upsertSupabaseAccountSettings } from './supabaseOnline';
import type { GameSettings } from './types';

export type { AccountSettingsRecord } from './settingsSanitizer';
export { sanitizeAccountUserId, sanitizeGameSettings } from './settingsSanitizer';

const ACCOUNT_SETTINGS_PREFIX = 'rp_account_settings_v1:';
const LEGACY_MIGRATION_DONE_KEY = 'rp_account_settings_migrated_v1';
const RESTORED_VMESH_DEFAULTS_KEY = 'rp_restored_vmesh_defaults_v1';
const KNOWN_ACCOUNTS_KEY = 'rp_known_local_accounts_v1';

// Legacy global storage keys (kept mirrored for the active account so internal modules stay synced)
const LEGACY_UI_SETTINGS_KEY = 'rp_ui_settings_v1';
const LEGACY_GRAPHICS_KEY = 'rp_graphics_settings_v2';
const LEGACY_GRAPHICS_V1_KEY = 'rp_graphics_settings_v1';
const LEGACY_WHEEL_KEY = 'rp_mouse_wheel_switch_v1';
const LEGACY_HIGHLIGHT_KEY = 'rp_enemy_highlight_color_v1';

export interface AccountIdentityRef {
  userId: string;
  name?: string;
  tag?: string;
  displayTag?: string;
}

export interface KnownAccountSummary {
  userId: string;
  name: string;
  tag: string;
  displayTag: string;
  lastUsedAt?: number;
}

function hasLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function getStorageKey(userId: string): string {
  const cleanId = sanitizeAccountUserId(userId) || 'guest';
  return `${ACCOUNT_SETTINGS_PREFIX}${cleanId}`;
}

export function resolveIdentityDisplayTag(identity: AccountIdentityRef): string {
  return normalizeAccountDisplayTag(identity.displayTag, identity.name, identity.tag);
}

function readLegacyGlobalSettingsIfPresent(): Partial<GameSettings> | null {
  if (!hasLocalStorage()) return null;
  let foundAny = false;
  let partial: Record<string, unknown> = {};
  try {
    const rawUi = window.localStorage.getItem(LEGACY_UI_SETTINGS_KEY);
    if (rawUi) {
      const parsedUi = JSON.parse(rawUi) as Record<string, unknown>;
      if (parsedUi && typeof parsedUi === 'object' && !Array.isArray(parsedUi)) {
        partial = { ...partial, ...parsedUi };
        foundAny = true;
      }
    }
    const rawGraphics =
      window.localStorage.getItem(LEGACY_GRAPHICS_KEY) ||
      window.localStorage.getItem(LEGACY_GRAPHICS_V1_KEY);
    if (rawGraphics) {
      const parsedGfx = JSON.parse(rawGraphics) as Record<string, unknown>;
      if (parsedGfx && typeof parsedGfx === 'object') {
        if (parsedGfx.graphicsQuality !== undefined) partial.graphicsQuality = parsedGfx.graphicsQuality;
        if (parsedGfx.perfMonitorMode !== undefined) partial.perfMonitorMode = parsedGfx.perfMonitorMode;
        foundAny = true;
      }
    }
    const rawWheel = window.localStorage.getItem(LEGACY_WHEEL_KEY);
    if (rawWheel === '0' || rawWheel === '1') {
      partial.mouseWheelWeaponSwitch = rawWheel !== '0';
      foundAny = true;
    }
    const rawHighlight = window.localStorage.getItem(LEGACY_HIGHLIGHT_KEY);
    if (rawHighlight) {
      partial.enemyHighlightColor = rawHighlight;
      foundAny = true;
    }
    const rawKb = window.localStorage.getItem('val_custom_keybinds_v1');
    if (rawKb) {
      partial.keybinds = loadSavedKeybinds();
      foundAny = true;
    }
  } catch {
    // ignore malformed legacy JSON
  }
  return foundAny ? (partial as Partial<GameSettings>) : null;
}

export function applyActiveAccountSettingsToLocalMirrors(settings: GameSettings): void {
  const sanitized = sanitizeGameSettings(settings);
  if (!hasLocalStorage()) return;
  try {
    if (sanitized.keybinds) {
      saveKeybinds(sanitized.keybinds);
    }
    window.localStorage.setItem(
      LEGACY_WHEEL_KEY,
      sanitized.mouseWheelWeaponSwitch === false ? '0' : '1'
    );
    window.localStorage.setItem(LEGACY_HIGHLIGHT_KEY, sanitized.enemyHighlightColor || 'red');
    window.localStorage.setItem(
      LEGACY_GRAPHICS_KEY,
      JSON.stringify({
        graphicsQuality: sanitized.graphicsQuality ?? 'auto',
        perfMonitorMode: sanitized.perfMonitorMode ?? 'off',
      })
    );
    const { keybinds: _kb, graphicsQuality: _gq, perfMonitorMode: _pm, ...restToSave } = sanitized;
    window.localStorage.setItem(LEGACY_UI_SETTINGS_KEY, JSON.stringify(restToSave));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

function applyOneTimeVmeshRestoreMigration(settings: GameSettings): {
  settings: GameSettings;
  migrated: boolean;
} {
  if (!hasLocalStorage()) return { settings, migrated: false };
  try {
    if (window.localStorage.getItem(RESTORED_VMESH_DEFAULTS_KEY) === '1') {
      return { settings, migrated: false };
    }
    window.localStorage.setItem(RESTORED_VMESH_DEFAULTS_KEY, '1');
    if (settings.botModelStyle === 'training_bot' || settings.useLegacyWeaponVmesh === false) {
      return {
        settings: {
          ...settings,
          botModelStyle: 'agent',
          useLegacyWeaponVmesh: true,
        },
        migrated: true,
      };
    }
  } catch {
    // ignore storage access errors
  }
  return { settings, migrated: false };
}

export function loadLocalAccountSettings(
  identity: AccountIdentityRef,
  options: { allowLegacyMigration?: boolean } = {}
): AccountSettingsRecord | null {
  if (!hasLocalStorage()) return null;
  const cleanId = sanitizeAccountUserId(identity.userId);
  if (!cleanId) return null;
  const storageKey = getStorageKey(cleanId);

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AccountSettingsRecord>;
      const sanitized = sanitizeGameSettings(parsed.settings);
      const { settings: upgraded, migrated } = applyOneTimeVmeshRestoreMigration(sanitized);
      const rec: AccountSettingsRecord = {
        userId: cleanId,
        displayTag:
          normalizeAccountDisplayTag(parsed.displayTag) || resolveIdentityDisplayTag(identity),
        settings: upgraded,
        updatedAt: typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : 0,
      };
      if (migrated) {
        rec.updatedAt = Math.max(rec.updatedAt, Date.now());
        window.localStorage.setItem(storageKey, JSON.stringify(rec));
      }
      return rec;
    }
  } catch {
    // ignore corrupted local record
  }

  if (options.allowLegacyMigration) {
    try {
      const alreadyMigrated = window.localStorage.getItem(LEGACY_MIGRATION_DONE_KEY) === '1';
      if (!alreadyMigrated) {
        window.localStorage.setItem(LEGACY_MIGRATION_DONE_KEY, '1');
        const legacy = readLegacyGlobalSettingsIfPresent();
        if (legacy) {
          const migrated: AccountSettingsRecord = {
            userId: cleanId,
            displayTag: resolveIdentityDisplayTag(identity),
            settings: sanitizeGameSettings(legacy),
            updatedAt: Date.now(),
          };
          saveLocalAccountSettings(identity, migrated.settings, migrated.updatedAt);
          return migrated;
        }
      }
    } catch {
      // ignore storage access errors
    }
  }

  return null;
}

export function loadInitialSettingsForAccount(identity: AccountIdentityRef): GameSettings {
  const existing = loadLocalAccountSettings(identity, { allowLegacyMigration: true });
  const resolved = existing ? existing.settings : sanitizeGameSettings(DEFAULT_SETTINGS);
  applyActiveAccountSettingsToLocalMirrors(resolved);
  return resolved;
}

export function saveLocalAccountSettings(
  identity: AccountIdentityRef,
  settings: GameSettings,
  updatedAt: number = Date.now()
): AccountSettingsRecord | null {
  const cleanId = sanitizeAccountUserId(identity.userId);
  if (!cleanId) return null;
  const record: AccountSettingsRecord = {
    userId: cleanId,
    displayTag: resolveIdentityDisplayTag(identity),
    settings: sanitizeGameSettings(settings),
    updatedAt,
  };
  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(getStorageKey(cleanId), JSON.stringify(record));
      window.localStorage.setItem(LEGACY_MIGRATION_DONE_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
    applyActiveAccountSettingsToLocalMirrors(record.settings);
  }
  return record;
}

export function listKnownLocalAccounts(): KnownAccountSummary[] {
  if (!hasLocalStorage()) return [];
  try {
    const raw = window.localStorage.getItem(KNOWN_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: KnownAccountSummary[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<KnownAccountSummary>;
      const userId = sanitizeAccountUserId(rec.userId);
      const name = String(rec.name ?? '').trim().replace(/#/g, '').slice(0, 16);
      const tag = String(rec.tag ?? '')
        .trim()
        .replace(/^#/, '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 4);
      if (!userId || !name || !tag) continue;
      out.push({
        userId,
        name,
        tag,
        displayTag: `${name}#${tag}`,
        lastUsedAt: typeof rec.lastUsedAt === 'number' ? rec.lastUsedAt : 0,
      });
    }
    return out.sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  } catch {
    return [];
  }
}

export function recordKnownLocalAccount(account: {
  userId: string;
  name: string;
  tag: string;
}): void {
  if (!hasLocalStorage()) return;
  const userId = sanitizeAccountUserId(account.userId);
  const name = account.name.trim().replace(/#/g, '').slice(0, 16);
  const tag = account.tag
    .trim()
    .replace(/^#/, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4);
  if (!userId || !name || !tag) return;

  try {
    const current = listKnownLocalAccounts().filter((a) => a.userId !== userId);
    const updated: KnownAccountSummary[] = [
      { userId, name, tag, displayTag: `${name}#${tag}`, lastUsedAt: Date.now() },
      ...current,
    ].slice(0, 16);
    window.localStorage.setItem(KNOWN_ACCOUNTS_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
}

async function fetchAccountSettingsFromExpressApi(
  identity: AccountIdentityRef
): Promise<AccountSettingsRecord | null> {
  const cleanId = sanitizeAccountUserId(identity.userId);
  if (!cleanId) return null;
  const displayTag = resolveIdentityDisplayTag(identity);
  try {
    const params = new URLSearchParams({ userId: cleanId });
    if (displayTag) params.set('displayTag', displayTag);
    const res = await fetch(`/api/account/settings?${params.toString()}`, {
      cache: 'no-store',
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      found?: boolean;
      record?: Partial<AccountSettingsRecord> | null;
    };
    if (!data.ok || !data.found || !data.record || !data.record.settings) return null;
    return {
      userId: sanitizeAccountUserId(data.record.userId) || cleanId,
      displayTag: normalizeAccountDisplayTag(data.record.displayTag) || displayTag,
      settings: sanitizeGameSettings(data.record.settings),
      updatedAt:
        typeof data.record.updatedAt === 'number' && Number.isFinite(data.record.updatedAt)
          ? data.record.updatedAt
          : 0,
    };
  } catch {
    return null;
  }
}

async function saveAccountSettingsToExpressApi(
  identity: AccountIdentityRef,
  settings: GameSettings
): Promise<AccountSettingsRecord | null> {
  const cleanId = sanitizeAccountUserId(identity.userId);
  if (!cleanId) return null;
  const displayTag = resolveIdentityDisplayTag(identity);
  try {
    const res = await fetch('/api/account/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: cleanId,
        name: identity.name,
        tag: identity.tag,
        displayTag,
        settings: sanitizeGameSettings(settings),
      }),
      keepalive: true,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      record?: Partial<AccountSettingsRecord> | null;
    };
    if (!data.ok || !data.record || !data.record.settings) return null;
    return {
      userId: sanitizeAccountUserId(data.record.userId) || cleanId,
      displayTag: normalizeAccountDisplayTag(data.record.displayTag) || displayTag,
      settings: sanitizeGameSettings(data.record.settings),
      updatedAt:
        typeof data.record.updatedAt === 'number' && Number.isFinite(data.record.updatedAt)
          ? data.record.updatedAt
          : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function fetchAccountSettingsFromDb(
  identity: AccountIdentityRef
): Promise<{ settings: GameSettings; updatedAt: number; fromDb: boolean }> {
  const cleanId = sanitizeAccountUserId(identity.userId);
  const displayTag = resolveIdentityDisplayTag(identity);
  const localRec = loadLocalAccountSettings(identity, { allowLegacyMigration: false });

  if (!cleanId) {
    return {
      settings: localRec?.settings ?? sanitizeGameSettings(DEFAULT_SETTINGS),
      updatedAt: localRec?.updatedAt ?? 0,
      fromDb: false,
    };
  }

  const [expressRec, supabaseRec] = await Promise.all([
    fetchAccountSettingsFromExpressApi(identity),
    fetchSupabaseAccountSettings({ userId: cleanId, displayTag }),
  ]);

  let newestDb: AccountSettingsRecord | null = null;
  if (expressRec && supabaseRec) {
    newestDb = supabaseRec.updatedAt >= expressRec.updatedAt ? supabaseRec : expressRec;
  } else {
    newestDb = expressRec || supabaseRec;
  }

  if (newestDb) {
    if (localRec && localRec.updatedAt > newestDb.updatedAt) {
      // Local has newer offline edits than DB -> push local to DB
      void saveAccountSettingsToDb(identity, localRec.settings);
      return {
        settings: localRec.settings,
        updatedAt: localRec.updatedAt,
        fromDb: false,
      };
    }
    const { settings: dbUpgraded, migrated } = applyOneTimeVmeshRestoreMigration(newestDb.settings);
    if (migrated) {
      const nowTs = Date.now();
      saveLocalAccountSettings(identity, dbUpgraded, nowTs);
      void saveAccountSettingsToDb(identity, dbUpgraded);
      return {
        settings: dbUpgraded,
        updatedAt: nowTs,
        fromDb: true,
      };
    }
    saveLocalAccountSettings(identity, newestDb.settings, newestDb.updatedAt || Date.now());
    return {
      settings: newestDb.settings,
      updatedAt: newestDb.updatedAt,
      fromDb: true,
    };
  }

  // No record in DB yet: seed DB from local settings if available
  const baseline = localRec?.settings ?? sanitizeGameSettings(DEFAULT_SETTINGS);
  const ts = localRec?.updatedAt || Date.now();
  saveLocalAccountSettings(identity, baseline, ts);
  void saveAccountSettingsToDb(identity, baseline);
  return {
    settings: baseline,
    updatedAt: ts,
    fromDb: false,
  };
}

export async function saveAccountSettingsToDb(
  identity: AccountIdentityRef,
  settings: GameSettings
): Promise<AccountSettingsRecord | null> {
  const cleanId = sanitizeAccountUserId(identity.userId);
  if (!cleanId) return null;
  const sanitized = sanitizeGameSettings(settings);
  const now = Date.now();
  const displayTag = resolveIdentityDisplayTag(identity);

  saveLocalAccountSettings(identity, sanitized, now);

  const [expressSaved] = await Promise.all([
    saveAccountSettingsToExpressApi(identity, sanitized),
    upsertSupabaseAccountSettings({
      userId: cleanId,
      displayTag,
      settings: sanitized,
    }),
  ]);

  return (
    expressSaved || {
      userId: cleanId,
      displayTag,
      settings: sanitized,
      updatedAt: now,
    }
  );
}

export async function fetchRegisteredAccountsFromDb(): Promise<KnownAccountSummary[]> {
  const merged = new Map<string, KnownAccountSummary>();
  for (const acc of listKnownLocalAccounts()) {
    merged.set(acc.userId, acc);
  }
  try {
    const res = await fetch('/api/social/profiles', { cache: 'no-store' });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as {
        profiles?: Array<{
          userId?: string;
          name?: string;
          tag?: string;
          displayTag?: string;
        }>;
      };
      for (const p of data.profiles || []) {
        const userId = sanitizeAccountUserId(p.userId);
        const name = String(p.name ?? '').trim().slice(0, 16);
        const tag = String(p.tag ?? '').trim().toUpperCase().slice(0, 4);
        if (!userId || !name || !tag) continue;
        const prev = merged.get(userId);
        merged.set(userId, {
          userId,
          name,
          tag,
          displayTag: p.displayTag || `${name}#${tag}`,
          lastUsedAt: prev?.lastUsedAt || 0,
        });
      }
    }
  } catch {
    // ignore offline/static mode
  }
  return Array.from(merged.values()).sort(
    (a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0) || a.displayTag.localeCompare(b.displayTag)
  );
}
