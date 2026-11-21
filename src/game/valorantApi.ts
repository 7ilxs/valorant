import { useEffect, useState } from 'react';
import { AgentId, WeaponId } from './types';

export interface OfficialWeaponAsset {
  id: WeaponId;
  uuid: string;
  displayName: string;
  displayIcon: string | null;
  killStreamIcon: string | null;
  fireRate?: number;
  magazineSize?: number;
  reloadTimeSeconds?: number;
  equipTimeSeconds?: number;
  wallPenetration?: string;
}

export interface OfficialAgentAsset {
  id: AgentId;
  uuid: string;
  displayName: string;
  displayIcon: string | null;
  killfeedPortrait: string | null;
  bustPortrait: string | null;
}

export interface ValorantApiAssetStore {
  loaded: boolean;
  weapons: Partial<Record<WeaponId, OfficialWeaponAsset>>;
  agents: Partial<Record<AgentId, OfficialAgentAsset>>;
}

// Custom original characters must keep their local custom artwork and never be overwritten
const CUSTOM_AGENT_IDS = new Set<AgentId>(['oishi', 'ube', 'ito', 'hush', 'miks']);

const WEAPON_NAME_MAP: Record<string, WeaponId> = {
  classic: 'classic',
  shorty: 'shorty',
  frenzy: 'frenzy',
  ghost: 'ghost',
  sheriff: 'sheriff',
  stinger: 'stinger',
  spectre: 'spectre',
  bucky: 'bucky',
  judge: 'judge',
  bulldog: 'bulldog',
  guardian: 'guardian',
  phantom: 'phantom',
  vandal: 'vandal',
  marshal: 'marshal',
  outlaw: 'outlaw',
  operator: 'operator',
  ares: 'ares',
  odin: 'odin',
  melee: 'knife',
  'tactical knife': 'knife',
  knife: 'knife',
};

const AGENT_NAME_MAP: Record<string, AgentId> = {
  jett: 'jett',
  sova: 'sova',
  sage: 'sage',
  omen: 'omen',
  phoenix: 'phoenix',
  reyna: 'reyna',
  raze: 'raze',
  breach: 'breach',
  brimstone: 'brimstone',
  cypher: 'cypher',
  viper: 'viper',
  killjoy: 'killjoy',
  skye: 'skye',
  yoru: 'yoru',
  astra: 'astra',
  'kay/o': 'kayo',
  kayo: 'kayo',
  chamber: 'chamber',
  neon: 'neon',
  fade: 'fade',
  harbor: 'harbor',
  gekko: 'gekko',
  deadlock: 'deadlock',
  iso: 'iso',
  clove: 'clove',
  vyse: 'vyse',
  tejo: 'tejo',
  waylay: 'waylay',
  veto: 'veto',
};

const assetStore: ValorantApiAssetStore = {
  loaded: false,
  weapons: {},
  agents: {},
};

let fetchPromise: Promise<ValorantApiAssetStore> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  });
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

export function preloadValorantApiAssets(): Promise<ValorantApiAssetStore> {
  if (fetchPromise) return fetchPromise;

  fetchPromise = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? window.setTimeout(() => controller.abort(), 7000) : null;

    try {
      const [weaponsRes, agentsRes] = await Promise.allSettled([
        fetch('https://valorant-api.com/v1/weapons', { signal: controller?.signal }),
        fetch('https://valorant-api.com/v1/agents?isPlayableCharacter=true', {
          signal: controller?.signal,
        }),
      ]);

      if (weaponsRes.status === 'fulfilled' && weaponsRes.value.ok) {
        const json = (await weaponsRes.value.json()) as {
          data?: Array<{
            uuid?: string;
            displayName?: string;
            displayIcon?: string | null;
            killStreamIcon?: string | null;
            weaponStats?: {
              fireRate?: number;
              magazineSize?: number;
              reloadTimeSeconds?: number;
              equipTimeSeconds?: number;
              wallPenetration?: string;
            } | null;
          }>;
        };

        for (const item of json.data || []) {
          if (!item.displayName) continue;
          const mappedId = WEAPON_NAME_MAP[normalizeName(item.displayName)];
          if (!mappedId) continue;
          assetStore.weapons[mappedId] = {
            id: mappedId,
            uuid: item.uuid || mappedId,
            displayName: item.displayName,
            displayIcon: item.displayIcon || null,
            killStreamIcon: item.killStreamIcon || item.displayIcon || null,
            fireRate: item.weaponStats?.fireRate,
            magazineSize: item.weaponStats?.magazineSize,
            reloadTimeSeconds: item.weaponStats?.reloadTimeSeconds,
            equipTimeSeconds: item.weaponStats?.equipTimeSeconds,
            wallPenetration: item.weaponStats?.wallPenetration,
          };
        }
      }

      if (agentsRes.status === 'fulfilled' && agentsRes.value.ok) {
        const json = (await agentsRes.value.json()) as {
          data?: Array<{
            uuid?: string;
            displayName?: string;
            displayIcon?: string | null;
            killfeedPortrait?: string | null;
            bustPortrait?: string | null;
          }>;
        };

        for (const item of json.data || []) {
          if (!item.displayName) continue;
          const mappedId = AGENT_NAME_MAP[normalizeName(item.displayName)];
          if (!mappedId || CUSTOM_AGENT_IDS.has(mappedId)) continue;
          assetStore.agents[mappedId] = {
            id: mappedId,
            uuid: item.uuid || mappedId,
            displayName: item.displayName,
            displayIcon: item.displayIcon || null,
            killfeedPortrait: item.killfeedPortrait || item.displayIcon || null,
            bustPortrait: item.bustPortrait || item.displayIcon || null,
          };
        }
      }
    } catch {
      // Gracefully fall back to local SVG silhouettes / built-in portraits
    } finally {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      assetStore.loaded = true;
      notifyListeners();
    }

    return assetStore;
  })();

  return fetchPromise;
}

export function getOfficialWeaponIcon(
  weaponId: WeaponId | 'ability' | 'spike',
  variant: 'display' | 'killStream' = 'display'
): string | null {
  if (weaponId === 'ability' || weaponId === 'spike') return null;
  const entry = assetStore.weapons[weaponId];
  if (!entry) return null;
  return variant === 'killStream'
    ? entry.killStreamIcon || entry.displayIcon
    : entry.displayIcon || entry.killStreamIcon;
}

export function getOfficialAgentIcon(
  agentId: AgentId,
  variant: 'display' | 'killfeed' | 'bust' = 'display'
): string | null {
  if (CUSTOM_AGENT_IDS.has(agentId)) return null;
  const entry = assetStore.agents[agentId];
  if (!entry) return null;
  if (variant === 'killfeed') return entry.killfeedPortrait || entry.displayIcon;
  if (variant === 'bust') return entry.bustPortrait || entry.displayIcon;
  return entry.displayIcon;
}

export function useValorantAssets(): ValorantApiAssetStore {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const onUpdate = () => setVersion((v) => v + 1);
    listeners.add(onUpdate);
    if (!assetStore.loaded) {
      void preloadValorantApiAssets();
    }
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  return assetStore;
}
