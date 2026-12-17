import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  ChatMessage,
  ClientToServerMessage,
  FriendRequest,
  NetPlayerState,
  RoomInvite,
  RoomSnapshot,
  RoomSummary,
  ServerToClientMessage,
  SocialClientMessage,
  SocialServerMessage,
  SocialStateSnapshot,
  SocialStatus,
  SocialUserProfile,
} from './src/game/netTypes.ts';
import type {
  AgentId,
  BotDifficulty,
  CustomMatchConfig,
  GameMode,
  KillFeedEntry,
  MapId,
  MapPreference,
  MatchQueueType,
  PingType,
  RoundPhase,
  SiteId,
  TacticalPing,
  Team,
  WeaponId,
} from './src/game/types.ts';
import type { LeaderboardEntry, MatchHistoryRecord } from './src/game/careerStore.ts';
import {
  type AccountSettingsRecord,
  normalizeAccountDisplayTag,
  sanitizeAccountUserId,
  sanitizeGameSettings,
} from './src/game/settingsSanitizer.ts';
import { MAP_IDS, MAPS_DATA, pickRandomMapId } from './src/game/mapsData.ts';
import { AGENTS_DATA } from './src/game/agentsData.ts';
import {
  SKETCHFAB_AGENTS,
  SKETCHFAB_AUTHOR,
  SKETCHFAB_COLLECTION_URL,
} from './src/game/sketchfabAgentsData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ALL_AGENTS: AgentId[] = [
  'jett', 'sova', 'sage', 'omen', 'phoenix', 'reyna', 'raze', 'breach', 'brimstone', 'cypher',
  'viper', 'killjoy', 'skye', 'yoru', 'astra', 'kayo', 'chamber', 'neon', 'fade', 'harbor',
  'gekko', 'deadlock', 'iso', 'clove', 'vyse', 'tejo', 'waylay', 'veto', 'miks', 'hush',
  'oishi', 'ube', 'ito',
];

interface WeaponStat {
  cost: number;
  slot: 1 | 2 | 3;
  damageHead: number;
  damageBody: number;
  damageLeg: number;
  falloffStart: number;
  falloffMultiplier: number;
  rpm: number;
}

const WEAPON_TABLE: Record<WeaponId, WeaponStat> = {
  classic: { cost: 0, slot: 2, damageHead: 78, damageBody: 26, damageLeg: 22, falloffStart: 30, falloffMultiplier: 0.85, rpm: 405 },
  shorty: { cost: 300, slot: 2, damageHead: 144, damageBody: 72, damageLeg: 60, falloffStart: 7, falloffMultiplier: 0.55, rpm: 200 },
  frenzy: { cost: 450, slot: 2, damageHead: 78, damageBody: 26, damageLeg: 22, falloffStart: 20, falloffMultiplier: 0.81, rpm: 600 },
  ghost: { cost: 500, slot: 2, damageHead: 105, damageBody: 30, damageLeg: 25, falloffStart: 30, falloffMultiplier: 0.83, rpm: 405 },
  sheriff: { cost: 800, slot: 2, damageHead: 159, damageBody: 55, damageLeg: 46, falloffStart: 30, falloffMultiplier: 0.91, rpm: 240 },
  stinger: { cost: 1100, slot: 1, damageHead: 67, damageBody: 27, damageLeg: 22, falloffStart: 15, falloffMultiplier: 0.85, rpm: 960 },
  spectre: { cost: 1600, slot: 1, damageHead: 78, damageBody: 26, damageLeg: 22, falloffStart: 15, falloffMultiplier: 0.84, rpm: 800 },
  bucky: { cost: 850, slot: 1, damageHead: 160, damageBody: 100, damageLeg: 85, falloffStart: 8, falloffMultiplier: 0.65, rpm: 66 },
  judge: { cost: 1850, slot: 1, damageHead: 136, damageBody: 85, damageLeg: 70, falloffStart: 10, falloffMultiplier: 0.6, rpm: 210 },
  bulldog: { cost: 2050, slot: 1, damageHead: 115, damageBody: 35, damageLeg: 29, falloffStart: 999, falloffMultiplier: 1.0, rpm: 600 },
  guardian: { cost: 2250, slot: 1, damageHead: 195, damageBody: 65, damageLeg: 48, falloffStart: 999, falloffMultiplier: 1.0, rpm: 315 },
  phantom: { cost: 2900, slot: 1, damageHead: 156, damageBody: 39, damageLeg: 33, falloffStart: 15, falloffMultiplier: 0.897, rpm: 660 },
  vandal: { cost: 2900, slot: 1, damageHead: 160, damageBody: 40, damageLeg: 34, falloffStart: 999, falloffMultiplier: 1.0, rpm: 585 },
  marshal: { cost: 950, slot: 1, damageHead: 202, damageBody: 101, damageLeg: 85, falloffStart: 999, falloffMultiplier: 1.0, rpm: 90 },
  outlaw: { cost: 2400, slot: 1, damageHead: 238, damageBody: 140, damageLeg: 119, falloffStart: 999, falloffMultiplier: 1.0, rpm: 165 },
  operator: { cost: 4700, slot: 1, damageHead: 255, damageBody: 150, damageLeg: 120, falloffStart: 999, falloffMultiplier: 1.0, rpm: 36 },
  ares: { cost: 1600, slot: 1, damageHead: 72, damageBody: 30, damageLeg: 25, falloffStart: 30, falloffMultiplier: 0.93, rpm: 780 },
  odin: { cost: 3200, slot: 1, damageHead: 95, damageBody: 38, damageLeg: 32, falloffStart: 30, falloffMultiplier: 0.82, rpm: 936 },
  knife: { cost: 0, slot: 3, damageHead: 75, damageBody: 50, damageLeg: 50, falloffStart: 999, falloffMultiplier: 1.0, rpm: 110 },
};

const SHIELD_COST = { light: { shield: 25, cost: 400 }, heavy: { shield: 50, cost: 1000 } };

const ECONOMY = {
  startCredits: 800,
  maxCredits: 9000,
  swiftplayHalfRounds: 4,
  swiftplayRoundGrants: [800, 2400, 3600, 4400],
  swiftplayWinBonus: 600,
  suddenDeathCredits: 5000,
  killReward: 200,
  plantReward: 300,
  halftimeRoundsPlayed: 4,
};

function resolveMapPref(pref?: MapPreference): MapPreference {
  if (!pref || pref === 'random') return 'random';
  return MAP_IDS.includes(pref) ? pref : 'random';
}

function pickMapForPref(pref: MapPreference): MapId {
  return pref === 'random' ? pickRandomMapId() : pref;
}

const DRIVE_MAP_CATALOG: Record<string, { fileId: string; name: string; folderName: string }> = {
  ascent: { fileId: '1n9Z3-kMqzaqETP1lxGvQpfQSBrX5zChB', name: 'Ascent (blender 4.2).blend', folderName: "shade's val maps!" },
  bind: { fileId: '1kAY2m05wdDnU9_3aOgrL_4b-p66AuLnK', name: 'Bind (blender 4.2).blend', folderName: "shade's val maps!" },
  haven: { fileId: '1e1wFXD2iBrYMPFNBwUgDnE9GpPTwt9rJ', name: 'Haven (blender 4.2).blend', folderName: "shade's val maps!" },
  split: { fileId: '1yTkqrAbinK1PyAFNZoyUfjvd5vA0ZMMd', name: 'Split (blender 4.2).blend', folderName: "shade's val maps!" },
  icebox: { fileId: '1TzjOGVTZ0Du9E9-k3d9Vi7BN7qvX6hV1', name: 'Icebox (blender 4.2).blend', folderName: "shade's val maps!" },
  breeze: { fileId: '1QpiCKTIJgzU735HzNH84Io5eYeoPhDdd', name: 'Breeze (blender 4.2).blend', folderName: "shade's val maps!" },
  fracture: { fileId: '1WCTrmYIH9VNpXYGUN4w9U8S_nq_7Cx3I', name: 'Fracture (blender 4.2).blend', folderName: "shade's val maps!" },
  pearl: { fileId: '1L9BPmfJnlOOcduu-rlftTkgUP0r0ENh0', name: 'Pearl (blender 4.2).blend', folderName: "shade's val maps!" },
  lotus: { fileId: '1J_FcYU3iRcvZIGRvxvdM8s7sRm5OAPTN', name: 'Lotus (blender 4.2).blend', folderName: "shade's val maps!" },
  sunset: { fileId: '1O-iEnHY1MfGcDdm32YK3f0kiA0UEybhG', name: 'Sunset (blender 4.2).blend', folderName: "shade's val maps!" },
  abyss: { fileId: '1BW2cxkBUz70ed3AYA2nGITvQlvuaEX8t', name: 'Abyss (blender 4.2).blend', folderName: "shade's val maps!" },
  corrode: { fileId: '1Ex4h4g9bd0sZWdONxBYakzMJ4mQpsJ3J', name: 'Corrode 4.2.blend', folderName: 'new maps by shade' },
  summit: { fileId: '1dLv8TcXGZ1DDbKE6i85b9qoSmRYgwSx3', name: 'Summit 4.2.blend', folderName: 'new maps by shade' },
  range: { fileId: '1K3j5B3wMZf64WjGKFczCRCtJ5hHGok73', name: 'The Range 4.2 .blend', folderName: 'new maps by shade' },
};

interface DriveMapMetaDisk {
  mapId: string;
  sourceName: string;
  attackerSpawns: { x: number; y: number; z: number }[];
  defenderSpawns: { x: number; y: number; z: number }[];
  deathmatchSpawns: { x: number; y: number; z: number }[];
  waypoints: { id?: string; x: number; y?: number; z: number; neighbors?: string[] }[];
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
}

const DRIVE_MAPS_DIR = path.join(__dirname, 'public', 'models', 'maps');
const DRIVE_MAPS_CACHE_DIR = path.join('/tmp', 'val_drive_maps_cache');
const driveMetaCache = new Map<string, DriveMapMetaDisk | null>();
const compilingDriveMaps = new Map<string, Promise<DriveMapMetaDisk>>();
const compilingDriveProgress = new Map<
  string,
  { stage: string; percent: number; detail: string; updatedAt: number }
>();

const AIMPRO_CODENAME_ALIAS: Record<string, string> = {
  ascent: 'ascent',
  bonsai: 'split',
  duality: 'bind',
  triad: 'haven',
  jam: 'lotus',
  juliett: 'sunset',
  infinity: 'abyss',
  rook: 'corrode',
  plummet: 'summit',
  port: 'icebox',
  foxtrot: 'breeze',
  canyon: 'fracture',
  pitt: 'pearl',
};

function resolveCatalogMapId(rawId: string): string {
  const key = String(rawId || '').toLowerCase().trim();
  return AIMPRO_CODENAME_ALIAS[key] || key;
}

function findDriveMapAssetPaths(mapId: string): { metaPath: string; glbPath: string } | null {
  const cleanId = resolveCatalogMapId(mapId);
  if (!/^[a-z0-9_]+$/.test(cleanId)) return null;
  for (const dir of [DRIVE_MAPS_DIR, DRIVE_MAPS_CACHE_DIR]) {
    const metaPath = path.join(dir, `drive_${cleanId}.meta.json`);
    const glbPath = path.join(dir, `drive_${cleanId}.glb`);
    if (fs.existsSync(metaPath) && fs.existsSync(glbPath)) {
      return { metaPath, glbPath };
    }
  }
  return null;
}

function getDriveMapMeta(mapId: string): DriveMapMetaDisk | null {
  const cleanId = resolveCatalogMapId(mapId);
  if (driveMetaCache.has(cleanId)) {
    return driveMetaCache.get(cleanId) ?? null;
  }
  const found = findDriveMapAssetPaths(cleanId);
  if (found) {
    try {
      const parsed = JSON.parse(fs.readFileSync(found.metaPath, 'utf-8')) as DriveMapMetaDisk;
      driveMetaCache.set(cleanId, parsed);
      return parsed;
    } catch {
      driveMetaCache.set(cleanId, null);
      return null;
    }
  }
  return null;
}

interface ServerObstacleBox {
  x: number;
  z: number;
  w: number;
  d: number;
  minY: number;
  maxY: number;
  rotY: number;
}

function getEffectiveMapNav(mapId: MapId) {
  const base = MAPS_DATA[mapId] || MAPS_DATA.ascent;
  const meta = getDriveMapMeta(mapId);
  if (
    meta &&
    meta.attackerSpawns?.length > 0 &&
    meta.defenderSpawns?.length > 0 &&
    meta.waypoints?.length > 0
  ) {
    return {
      attackerSpawns: meta.attackerSpawns,
      defenderSpawns: meta.defenderSpawns,
      deathmatchSpawns:
        meta.deathmatchSpawns && meta.deathmatchSpawns.length > 0
          ? meta.deathmatchSpawns
          : [...meta.attackerSpawns, ...meta.defenderSpawns],
      waypoints: meta.waypoints.map((w, idx) => ({
        id: w.id || `wp_${idx}`,
        x: w.x,
        y: w.y,
        z: w.z,
        neighbors: w.neighbors || [],
      })),
      obstacles: [] as ServerObstacleBox[],
      minX: (meta.bounds?.minX ?? -75) + 1.5,
      maxX: (meta.bounds?.maxX ?? 75) - 1.5,
      minZ: (meta.bounds?.minZ ?? -75) + 1.5,
      maxZ: (meta.bounds?.maxZ ?? 75) - 1.5,
    };
  }
  const obstacles: ServerObstacleBox[] = (base.rects || [])
    .filter((b) => b.kind !== 'elevated')
    .map((b) => ({
      x: b.x,
      z: b.z,
      w: b.w,
      d: b.d,
      minY: 0,
      maxY: b.h ?? (b.kind === 'cover' || b.kind === 'wood' ? 1.85 : 4.8),
      rotY: b.rotY ?? 0,
    }));
  return {
    attackerSpawns: base.attackerSpawns.map((s) => ({ x: s.x, y: 0, z: s.z })),
    defenderSpawns: base.defenderSpawns.map((s) => ({ x: s.x, y: 0, z: s.z })),
    deathmatchSpawns: base.deathmatchSpawns.map((s) => ({ x: s.x, y: 0, z: s.z })),
    waypoints: base.waypoints.map((w) => ({
      id: w.id,
      x: w.x,
      y: 0,
      z: w.z,
      neighbors: w.neighbors || [],
    })),
    obstacles,
    minX: -37,
    maxX: 37,
    minZ: -31,
    maxZ: 31,
  };
}

function resolveServerBotSlide(
  obstacles: ServerObstacleBox[],
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  radius = 0.42
): { x: number; z: number; hitWall: boolean } {
  let nx = Math.max(minX, Math.min(maxX, x + dx));
  let nz = Math.max(minZ, Math.min(maxZ, z + dz));
  let hitWall = false;
  if (obstacles.length === 0) return { x: nx, z: nz, hitWall };

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      if (y + 1.75 <= b.minY || y >= b.maxY - 0.45) continue;
      const hw = b.w * 0.5;
      const hd = b.d * 0.5;
      const cos = b.rotY ? Math.cos(b.rotY) : 1;
      const sin = b.rotY ? Math.sin(b.rotY) : 0;
      const vx = nx - b.x;
      const vz = nz - b.z;
      const lx = vx * cos - vz * sin;
      const lz = vx * sin + vz * cos;
      const cx = Math.max(-hw, Math.min(hw, lx));
      const cz = Math.max(-hd, Math.min(hd, lz));
      const diffX = lx - cx;
      const diffZ = lz - cz;
      const dSq = diffX * diffX + diffZ * diffZ;
      if (dSq >= radius * radius) continue;

      hitWall = true;
      let newLx = lx;
      let newLz = lz;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        const push = radius - d;
        newLx += (diffX / d) * push;
        newLz += (diffZ / d) * push;
      } else {
        const penX = hw - Math.abs(lx);
        const penZ = hd - Math.abs(lz);
        if (penX < penZ) newLx = lx >= 0 ? hw + radius : -hw - radius;
        else newLz = lz >= 0 ? hd + radius : -hd - radius;
      }
      nx = b.x + newLx * cos + newLz * sin;
      nz = b.z - newLx * sin + newLz * cos;
    }
    nx = Math.max(minX, Math.min(maxX, nx));
    nz = Math.max(minZ, Math.min(maxZ, nz));
  }
  return { x: nx, z: nz, hitWall };
}

function hasServerObstacleLos(
  obstacles: ServerObstacleBox[],
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): boolean {
  if (obstacles.length === 0) return true;
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const rdx = dx / dist;
  const rdz = dz / dist;
  const checkY = (ay + by) * 0.5;

  for (let i = 0; i < obstacles.length; i++) {
    const b = obstacles[i];
    if (checkY < b.minY || checkY > b.maxY) continue;
    const cos = b.rotY ? Math.cos(b.rotY) : 1;
    const sin = b.rotY ? Math.sin(b.rotY) : 0;
    const ox = (ax - b.x) * cos - (az - b.z) * sin;
    const oz = (ax - b.x) * sin + (az - b.z) * cos;
    const lx = rdx * cos - rdz * sin;
    const lz = rdx * sin + rdz * cos;
    const hw = b.w * 0.5;
    const hd = b.d * 0.5;
    let tmin = 0;
    let tmax = dist - 0.15;
    if (Math.abs(lx) < 1e-6) {
      if (ox < -hw || ox > hw) continue;
    } else {
      let t1 = (-hw - ox) / lx;
      let t2 = (hw - ox) / lx;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
    }
    if (Math.abs(lz) < 1e-6) {
      if (oz < -hd || oz > hd) continue;
    } else {
      let t1 = (-hd - oz) / lz;
      let t2 = (hd - oz) / lz;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
    }
    if (tmax >= tmin && tmin > 0.05 && tmin < dist - 0.15) return false;
  }
  return true;
}

function runSubprocess(
  cmd: string,
  args: string[],
  timeoutMs = 240_000,
  onStdoutLine?: (line: string) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let stdoutBuf = '';
    child.stdout.on('data', (chunk) => {
      if (!onStdoutLine) return;
      stdoutBuf += String(chunk);
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim()) onStdoutLine(line.trim());
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`${cmd} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (stdoutBuf.trim() && onStdoutLine) onStdoutLine(stdoutBuf.trim());
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}: ${stderr.trim().slice(-300)}`));
    });
  });
}

async function compileDriveMapOnDemand(rawMapId: string): Promise<DriveMapMetaDisk> {
  const mapId = resolveCatalogMapId(rawMapId);
  const existing = getDriveMapMeta(mapId);
  if (existing) return existing;

  const inFlight = compilingDriveMaps.get(mapId);
  if (inFlight) return inFlight;

  const entry = DRIVE_MAP_CATALOG[mapId];
  if (!entry) {
    throw new Error(`Unknown Google Drive mapId: ${mapId}`);
  }

  const job = (async () => {
    fs.mkdirSync(DRIVE_MAPS_CACHE_DIR, { recursive: true });
    const tmpBlend = path.join('/tmp', `drive_${mapId}_${Date.now()}.blend`);
    const outGlb = path.join(DRIVE_MAPS_CACHE_DIR, `drive_${mapId}.glb`);
    const outMeta = path.join(DRIVE_MAPS_CACHE_DIR, `drive_${mapId}.meta.json`);
    const scriptPath = path.join(__dirname, 'scripts', 'compile_drive_map.py');

    const setProgress = (stage: string, percent: number, detail: string) => {
      compilingDriveProgress.set(mapId, { stage, percent, detail, updatedAt: Date.now() });
    };

    try {
      setProgress('downloading', 12, `3Dマップ (${mapId.toUpperCase()}) ソースをダウンロード中...`);
      const dlUrl = `https://drive.usercontent.google.com/download?id=${entry.fileId}&export=download&confirm=t`;
      await runSubprocess('curl', ['-fsSL', '-o', tmpBlend, dlUrl], 180_000);

      setProgress('compiling', 40, `3Dマップ (${mapId.toUpperCase()}) メッシュ解析中...`);
      await runSubprocess(
        'python3',
        [scriptPath, tmpBlend, outGlb, outMeta, mapId],
        240_000,
        (line) => {
          if (line.includes('Candidate mesh')) {
            setProgress('compiling', 54, `3Dマップ (${mapId.toUpperCase()}) 建築ジオメトリ抽出中...`);
          } else if (line.includes('Parsed unique meshes')) {
            setProgress('compiling', 70, `3Dマップ (${mapId.toUpperCase()}) インスタンス構築中...`);
          } else if (line.includes('Converting')) {
            setProgress('textures', 84, `3Dマップ (${mapId.toUpperCase()}) PBRテクスチャ最適化中...`);
          } else if (line.includes('DONE')) {
            setProgress('finalizing', 96, `3Dマップ (${mapId.toUpperCase()}) GLB生成完了`);
          }
        }
      );
      driveMetaCache.delete(mapId);
      const compiled = getDriveMapMeta(mapId);
      if (!compiled) {
        throw new Error('Compiled metadata file missing after build');
      }
      setProgress('ready', 100, `3Dマップ (${mapId.toUpperCase()}) 準備完了`);
      return compiled;
    } finally {
      try {
        if (fs.existsSync(tmpBlend)) fs.unlinkSync(tmpBlend);
      } catch {
        // ignore cleanup error
      }
      compilingDriveMaps.delete(mapId);
      setTimeout(() => compilingDriveProgress.delete(mapId), 15_000);
    }
  })();

  compilingDriveMaps.set(mapId, job);
  return job;
}

interface ClientConnection {
  id: string;
  ws: WebSocket;
  roomId: string | null;
}

type ServerBotRole = 'entry' | 'lurker' | 'anchor' | 'midControl' | 'support';
type ServerBotCombatStyle = 'strafe' | 'crouch' | 'jiggle' | 'push';

interface ServerBotMeta {
  targetWpIdx: number;
  lastWpIdx: number;
  fireCooldown: number;
  respawnTimer: number;
  plantingProgress: number;
  defusingProgress: number;
  role: ServerBotRole;
  combatStyle: ServerBotCombatStyle;
  laneBias: number;
  speedMult: number;
  startDelayTimer: number;
  holdTimer: number;
  scanBaseYaw: number;
  scanPhase: number;
  strafeDir: number;
  strafeTimer: number;
  wpOffsetX: number;
  wpOffsetZ: number;
}

function createServerBotMeta(
  wpCount: number,
  slotIdx: number,
  roleOverride?: ServerBotRole
): ServerBotMeta {
  const roles: ServerBotRole[] = ['entry', 'midControl', 'anchor', 'lurker', 'support'];
  const lanes = [-1, 0, 1, -0.65, 0.65];
  const role = roleOverride ?? roles[slotIdx % roles.length];
  const styles: ServerBotCombatStyle[] = ['strafe', 'crouch', 'jiggle', 'push'];
  const combatStyle =
    role === 'entry'
      ? Math.random() < 0.55
        ? 'push'
        : 'strafe'
      : role === 'anchor'
      ? Math.random() < 0.6
        ? 'crouch'
        : 'strafe'
      : role === 'midControl'
      ? Math.random() < 0.6
        ? 'jiggle'
        : 'strafe'
      : styles[slotIdx % styles.length];

  const speedMult =
    role === 'entry'
      ? 1.04 + Math.random() * 0.08
      : role === 'lurker'
      ? 0.80 + Math.random() * 0.09
      : role === 'anchor'
      ? 0.90 + Math.random() * 0.08
      : 0.94 + Math.random() * 0.09;

  const startDelayTimer =
    role === 'entry'
      ? Math.random() * 0.25
      : role === 'anchor'
      ? 0.1 + Math.random() * 0.35
      : role === 'midControl'
      ? 0.25 + Math.random() * 0.45
      : role === 'support'
      ? 0.55 + Math.random() * 0.85
      : 1.15 + Math.random() * 1.45;

  const safeWpCount = Math.max(1, wpCount);
  const spreadStep = Math.max(1, Math.floor(safeWpCount / 5));
  const initialWpIdx = (slotIdx * spreadStep + Math.floor(Math.random() * spreadStep)) % safeWpCount;

  return {
    targetWpIdx: initialWpIdx,
    lastWpIdx: -1,
    fireCooldown: 0.45 + Math.random() * 0.35,
    respawnTimer: 0,
    plantingProgress: 0,
    defusingProgress: 0,
    role,
    combatStyle,
    laneBias: lanes[slotIdx % lanes.length],
    speedMult,
    startDelayTimer,
    holdTimer: 0,
    scanBaseYaw: 0,
    scanPhase: Math.random() * Math.PI * 2,
    strafeDir: Math.random() < 0.5 ? -1 : 1,
    strafeTimer: 0.5 + Math.random() * 0.9,
    wpOffsetX: (Math.random() - 0.5) * 2.2,
    wpOffsetZ: (Math.random() - 0.5) * 2.2,
  };
}

interface RoomState {
  roomId: string;
  hostId: string;
  mapId: MapId;
  mapPref: MapPreference;
  mode: GameMode;
  queueType?: MatchQueueType;
  isCompetitive?: boolean;
  fillBots: boolean;
  customConfig: CustomMatchConfig;
  phase: RoundPhase | 'lobby';
  roundNumber: number;
  maxRoundsToWin: number;
  attackersScore: number;
  defendersScore: number;
  attackersLossStreak: number;
  defendersLossStreak: number;
  phaseTimer: number;
  spikeState: 'carried' | 'dropped' | 'planted' | 'defused' | 'detonated';
  spikePos: { x: number; y: number; z: number };
  spikeSite: SiteId | null;
  spikeFuseRemaining: number;
  spikeHalfDefused: boolean;
  spikeCarrierId: string | null;
  roundBanner: RoomSnapshot['roundBanner'];
  roundBannerTimer: number;
  players: Map<string, NetPlayerState>;
  botMeta: Map<string, ServerBotMeta>;
  killFeed: KillFeedEntry[];
  killFeedSeq: number;
  pings: TacticalPing[];
  pingSeq: number;
  clients: Set<ClientConnection>;
  createdAt: number;
  hasHadClients: boolean;
}

const VALID_PING_TYPES = new Set<PingType>(['enemy', 'defend', 'attack', 'caution', 'regroup']);

function buildDefaultCustomConfig(
  mode: GameMode,
  mapPref: MapPreference
): CustomMatchConfig {
  return {
    mapPref,
    mode: mode === 'deathmatch' ? 'deathmatch' : 'tactical',
    maxRoundsToWin: 5,
    teamSize: 5,
    botCount: 5,
    botDifficulty: 'normal',
    startCredits: ECONOMY.startCredits,
    unrestrictedBuy: false,
    friendlyFire: false,
    infiniteAmmo: false,
    infiniteAbilities: false,
    roundTimeSec: 95,
    buyTimeSec: 15,
    deathmatchTarget: 20,
  };
}

function sanitizeCustomConfig(
  partial: Partial<CustomMatchConfig> | undefined,
  fallback: CustomMatchConfig
): CustomMatchConfig {
  const clampInt = (v: unknown, min: number, max: number, def: number): number => {
    const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : def;
    return Math.max(min, Math.min(max, n));
  };
  const diff: BotDifficulty =
    partial?.botDifficulty === 'easy' ||
    partial?.botDifficulty === 'normal' ||
    partial?.botDifficulty === 'hard' ||
    partial?.botDifficulty === 'radiant'
      ? partial.botDifficulty
      : fallback.botDifficulty;
  const modeVal: 'tactical' | 'deathmatch' =
    partial?.mode === 'deathmatch'
      ? 'deathmatch'
      : partial?.mode === 'tactical'
      ? 'tactical'
      : fallback.mode;
  const mapPrefVal = partial?.mapPref ? resolveMapPref(partial.mapPref) : fallback.mapPref;

  return {
    mapPref: mapPrefVal,
    mode: modeVal,
    maxRoundsToWin: clampInt(partial?.maxRoundsToWin, 1, 13, fallback.maxRoundsToWin),
    teamSize: clampInt(partial?.teamSize, 1, 5, fallback.teamSize),
    botCount: clampInt(partial?.botCount, 0, 9, fallback.botCount),
    botDifficulty: diff,
    startCredits: clampInt(partial?.startCredits, 800, 9000, fallback.startCredits),
    unrestrictedBuy:
      typeof partial?.unrestrictedBuy === 'boolean'
        ? partial.unrestrictedBuy
        : fallback.unrestrictedBuy,
    friendlyFire:
      typeof partial?.friendlyFire === 'boolean'
        ? partial.friendlyFire
        : fallback.friendlyFire,
    infiniteAmmo:
      typeof partial?.infiniteAmmo === 'boolean'
        ? partial.infiniteAmmo
        : fallback.infiniteAmmo,
    infiniteAbilities:
      typeof partial?.infiniteAbilities === 'boolean'
        ? partial.infiniteAbilities
        : fallback.infiniteAbilities,
    roundTimeSec: clampInt(partial?.roundTimeSec, 30, 180, fallback.roundTimeSec),
    buyTimeSec: clampInt(partial?.buyTimeSec, 5, 45, fallback.buyTimeSec),
    deathmatchTarget: clampInt(partial?.deathmatchTarget, 5, 40, fallback.deathmatchTarget),
    queueType: partial?.queueType ?? fallback.queueType,
    isCompetitive:
      typeof partial?.isCompetitive === 'boolean'
        ? partial.isCompetitive
        : fallback.isCompetitive,
    overtimeWinByTwo:
      typeof partial?.overtimeWinByTwo === 'boolean'
        ? partial.overtimeWinByTwo
        : fallback.overtimeWinByTwo,
  };
}

function getRoomHalftimeRounds(room: RoomState): number {
  if (room.maxRoundsToWin <= 1) return 999;
  return Math.max(1, room.maxRoundsToWin - 1);
}

const rooms = new Map<string, RoomState>();
let clientSeq = 1;
let chatSeq = 1;

function sendMsg(ws: WebSocket, msg: ServerToClientMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: RoomState, msg: ServerToClientMessage, excludeId?: string) {
  const payload = JSON.stringify(msg);
  for (const c of room.clients) {
    if (excludeId && c.id === excludeId) continue;
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function broadcastTeamChat(room: RoomState, senderTeam: Team, msg: ServerToClientMessage) {
  const payload = JSON.stringify(msg);
  for (const c of room.clients) {
    const player = room.players.get(c.id);
    if (!player) continue;
    if ((player.role === 'player' && player.team === senderTeam) || player.role === 'spectator') {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(payload);
      }
    }
  }
}

/**
 * Team-scoped tactical ping sync: players strictly receive ONLY their own team's active pings;
 * spectators receive all active pings. Enemy pings are NEVER leaked to opponents.
 */
function broadcastTeamPings(room: RoomState, onlyTeam?: Team) {
  const now = Date.now();
  room.pings = room.pings.filter((p) => p.expiresAt > now);

  for (const c of room.clients) {
    if (c.ws.readyState !== WebSocket.OPEN) continue;
    const player = room.players.get(c.id);
    if (!player) continue;
    if (onlyTeam && player.role === 'player' && player.team !== onlyTeam) {
      continue;
    }
    const visiblePings =
      player.role === 'spectator'
        ? room.pings
        : room.pings.filter((p) => p.team === player.team);
    sendMsg(c.ws, { type: 'ping:sync', pings: visiblePings });
  }
}

function sendTeamPingsToClient(room: RoomState, client: ClientConnection) {
  const now = Date.now();
  room.pings = room.pings.filter((p) => p.expiresAt > now);
  const player = room.players.get(client.id);
  if (!player) return;
  const visiblePings =
    player.role === 'spectator'
      ? room.pings
      : room.pings.filter((p) => p.team === player.team);
  sendMsg(client.ws, { type: 'ping:sync', pings: visiblePings });
}

function summarizeRoom(r: RoomState): RoomSummary {
  const vals = Array.from(r.players.values());
  return {
    roomId: r.roomId,
    mapId: r.mapId,
    mapPref: r.mapPref,
    mode: r.mode,
    queueType: r.queueType,
    isCompetitive: r.isCompetitive,
    phase: r.phase,
    playerCount: vals.filter((p) => p.role === 'player' && !p.isBot).length,
    spectatorCount: vals.filter((p) => p.role === 'spectator').length,
    fillBots: r.fillBots,
    attackersScore: r.attackersScore,
    defendersScore: r.defendersScore,
    customConfig: { ...r.customConfig },
  };
}

function buildSnapshot(room: RoomState): RoomSnapshot {
  return {
    roomId: room.roomId,
    hostId: room.hostId,
    mapId: room.mapId,
    mapPref: room.mapPref,
    mode: room.mode,
    queueType: room.queueType,
    isCompetitive: room.isCompetitive,
    fillBots: room.fillBots,
    phase: room.phase,
    roundNumber: room.roundNumber,
    maxRoundsToWin: room.maxRoundsToWin,
    attackersScore: room.attackersScore,
    defendersScore: room.defendersScore,
    phaseTimer: Math.max(0, room.phaseTimer),
    spikeState: room.spikeState,
    spikePos: { ...room.spikePos },
    spikeSite: room.spikeSite,
    spikeFuseRemaining: Math.max(0, room.spikeFuseRemaining),
    spikeHalfDefused: room.spikeHalfDefused,
    spikeCarrierId: room.spikeCarrierId,
    roundBanner: room.roundBanner,
    players: Array.from(room.players.values()),
    killFeed: [...room.killFeed],
    customConfig: { ...room.customConfig },
  };
}

function generateUniqueRoomId(): string {
  const prefixes = ['ALPHA', 'BRAVO', 'RADIANT', 'TOKYO', 'OMEGA', 'VANGUARD'];
  for (let i = 0; i < 40; i++) {
    const p = prefixes[Math.floor(Math.random() * prefixes.length)];
    const num = Math.floor(10 + Math.random() * 89);
    const candidate = `${p}-${num}`;
    if (!rooms.has(candidate)) return candidate;
  }
  return `ROOM-${Date.now().toString().slice(-4)}`;
}

function createRoom(
  roomId: string,
  hostId: string,
  mode: GameMode,
  fillBots: boolean,
  mapPref: MapPreference = 'random',
  customConfigPartial?: Partial<CustomMatchConfig>,
  queueType?: MatchQueueType,
  isCompetitive?: boolean
): RoomState {
  const safePref = resolveMapPref(customConfigPartial?.mapPref ?? mapPref);
  const resolvedMode: GameMode =
    customConfigPartial?.mode === 'deathmatch'
      ? 'deathmatch'
      : customConfigPartial?.mode === 'tactical'
      ? 'tactical'
      : mode;
  const resolvedQueue: MatchQueueType =
    queueType ||
    customConfigPartial?.queueType ||
    (isCompetitive || customConfigPartial?.isCompetitive
      ? 'competitive'
      : resolvedMode === 'deathmatch'
      ? 'deathmatch'
      : customConfigPartial
      ? 'custom'
      : 'swiftplay');
  const resolvedComp = Boolean(isCompetitive ?? (resolvedQueue === 'competitive'));
  const baseCfg = buildDefaultCustomConfig(resolvedMode, safePref);
  if (resolvedQueue === 'competitive') {
    baseCfg.maxRoundsToWin = 13;
    baseCfg.overtimeWinByTwo = true;
    baseCfg.roundTimeSec = 100;
    baseCfg.buyTimeSec = 15;
  } else if (resolvedQueue === 'unrated') {
    baseCfg.maxRoundsToWin = 13;
    baseCfg.overtimeWinByTwo = false;
    baseCfg.roundTimeSec = 100;
    baseCfg.buyTimeSec = 15;
  }
  const customConfig = sanitizeCustomConfig(
    {
      ...customConfigPartial,
      mapPref: safePref,
      mode: resolvedMode === 'deathmatch' ? 'deathmatch' : 'tactical',
      queueType: resolvedQueue,
      isCompetitive: resolvedComp,
    },
    baseCfg
  );
  const initialMapId = pickMapForPref(customConfig.mapPref);
  const room: RoomState = {
    roomId,
    hostId,
    mapId: initialMapId,
    mapPref: customConfig.mapPref,
    mode: customConfig.mode,
    queueType: resolvedQueue,
    isCompetitive: resolvedComp,
    fillBots,
    customConfig,
    phase: 'lobby',
    roundNumber: 1,
    maxRoundsToWin: customConfig.maxRoundsToWin,
    attackersScore: 0,
    defendersScore: 0,
    attackersLossStreak: 0,
    defendersLossStreak: 0,
    phaseTimer: 0,
    spikeState: 'carried',
    spikePos: { x: 0, y: 0, z: 28 },
    spikeSite: null,
    spikeFuseRemaining: 40,
    spikeHalfDefused: false,
    spikeCarrierId: null,
    roundBanner: null,
    roundBannerTimer: 0,
    players: new Map(),
    botMeta: new Map(),
    killFeed: [],
    killFeedSeq: 1,
    pings: [],
    pingSeq: 1,
    clients: new Set(),
    createdAt: Date.now(),
    hasHadClients: false,
  };
  rooms.set(roomId, room);
  return room;
}

function pickUnusedAgentForTeam(used: Set<AgentId>, preferred?: AgentId): AgentId {
  if (preferred && !used.has(preferred)) {
    used.add(preferred);
    return preferred;
  }
  for (const ag of ALL_AGENTS) {
    if (!used.has(ag)) {
      used.add(ag);
      return ag;
    }
  }
  return ALL_AGENTS[used.size % ALL_AGENTS.length];
}

function assignUniqueTeamAgents(room: RoomState, lockAll: boolean) {
  const teams: Team[] = ['attackers', 'defenders'];
  for (const team of teams) {
    const teamPlayers = Array.from(room.players.values()).filter(
      (p) => p.role === 'player' && p.team === team
    );
    const used = new Set<AgentId>();

    // First reserve already locked human agents
    for (const p of teamPlayers) {
      if (!p.isBot && p.agentLocked) {
        if (!used.has(p.agentId)) {
          used.add(p.agentId);
        } else {
          p.agentId = pickUnusedAgentForTeam(used);
        }
      }
    }

    // Then handle unlocked human players (keep their hover if free, or reassign on lockAll)
    for (const p of teamPlayers) {
      if (!p.isBot && !p.agentLocked) {
        if (lockAll) {
          p.agentId = pickUnusedAgentForTeam(used, p.agentId);
          p.agentLocked = true;
        } else if (!used.has(p.agentId)) {
          used.add(p.agentId);
        }
      }
    }

    // Finally ensure bots on this team never collide with human picks
    for (const p of teamPlayers) {
      if (p.isBot) {
        p.agentId = pickUnusedAgentForTeam(used, p.agentId);
        p.name = AGENTS_DATA[p.agentId]?.nameJa || p.name;
        if (lockAll) p.agentLocked = true;
      }
    }
  }
}

function syncBotBackfill(room: RoomState) {
  for (const [id, p] of room.players.entries()) {
    if (p.isBot) {
      room.players.delete(id);
      room.botMeta.delete(id);
    }
  }
  if (!room.fillBots) return;

  const mapDef = getEffectiveMapNav(room.mapId);
  const humans = Array.from(room.players.values()).filter((p) => !p.isBot && p.role === 'player');

  if (room.mode === 'deathmatch') {
    const dmTarget = Math.min(9, Math.max(1, room.customConfig.botCount));
    const needed = Math.max(0, dmTarget - Math.max(0, humans.length - 1));
    for (let i = 0; i < needed; i++) {
      const id = `bot_dm_${i}`;
      const sp = mapDef.deathmatchSpawns[(i + 1) % mapDef.deathmatchSpawns.length];
      const botAgent = ALL_AGENTS[i % ALL_AGENTS.length];
      room.players.set(id, {
        id,
        name: AGENTS_DATA[botAgent]?.nameJa || 'エージェント',
        role: 'player',
        team: i % 2 === 0 ? 'defenders' : 'attackers',
        agentId: botAgent,
        agentLocked: false,
        isBot: true,
        alive: true,
        hp: 100,
        maxHp: 100,
        shield: 25,
        credits: 9000,
        kills: 0,
        deaths: 0,
        assists: 0,
        x: sp.x,
        y: sp.y ?? 0,
        z: sp.z,
        yaw: 0,
        pitch: 0,
        crouching: false,
        walkPhase: 0,
        weaponId: i % 2 === 0 ? 'vandal' : 'phantom',
        primaryWeapon: i % 2 === 0 ? 'vandal' : 'phantom',
        secondaryWeapon: 'classic',
        blindTimer: 0,
        reconTimer: 0,
      });
      room.botMeta.set(id, createServerBotMeta(mapDef.waypoints.length, i));
    }
    assignUniqueTeamAgents(room, false);
    return;
  }

  const attCount = humans.filter((p) => p.team === 'attackers').length;
  const defCount = humans.filter((p) => p.team === 'defenders').length;
  const teamCap = Math.max(1, Math.min(5, room.customConfig.teamSize));
  let botBudget = Math.max(0, Math.min(9, room.customConfig.botCount));
  let attNext = attCount;
  let defNext = defCount;

  // Alternate filling Attackers and Defenders evenly up to teamSize and botCount cap
  while (botBudget > 0 && (attNext < teamCap || defNext < teamCap)) {
    const addAtt = attNext < teamCap && (attNext <= defNext || defNext >= teamCap);
    if (addAtt) {
      const i = attNext++;
      botBudget--;
      const id = `bot_att_${i}`;
      const sp = mapDef.attackerSpawns[i % mapDef.attackerSpawns.length];
      const botAgent = ALL_AGENTS[i % ALL_AGENTS.length];
      room.players.set(id, {
        id,
        name: AGENTS_DATA[botAgent]?.nameJa || 'エージェント',
        role: 'player',
        team: 'attackers',
        agentId: botAgent,
        agentLocked: false,
        isBot: true,
        alive: true,
        hp: 100,
        maxHp: 100,
        shield: 0,
        credits: room.customConfig.startCredits,
        kills: 0,
        deaths: 0,
        assists: 0,
        x: sp.x,
        y: sp.y ?? 0,
        z: sp.z,
        yaw: 0,
        pitch: 0,
        crouching: false,
        walkPhase: 0,
        weaponId: 'classic',
        primaryWeapon: null,
        secondaryWeapon: 'classic',
        blindTimer: 0,
        reconTimer: 0,
      });
      room.botMeta.set(id, createServerBotMeta(mapDef.waypoints.length, i));
    } else if (defNext < teamCap) {
      const i = defNext++;
      botBudget--;
      const id = `bot_def_${i}`;
      const sp = mapDef.defenderSpawns[i % mapDef.defenderSpawns.length];
      const botAgent = ALL_AGENTS[(i + 1) % ALL_AGENTS.length];
      room.players.set(id, {
        id,
        name: AGENTS_DATA[botAgent]?.nameJa || 'エージェント',
        role: 'player',
        team: 'defenders',
        agentId: botAgent,
        agentLocked: false,
        isBot: true,
        alive: true,
        hp: 100,
        maxHp: 100,
        shield: 0,
        credits: room.customConfig.startCredits,
        kills: 0,
        deaths: 0,
        assists: 0,
        x: sp.x,
        y: sp.y ?? 0,
        z: sp.z,
        yaw: Math.PI,
        pitch: 0,
        crouching: false,
        walkPhase: 0,
        weaponId: 'classic',
        primaryWeapon: null,
        secondaryWeapon: 'classic',
        blindTimer: 0,
        reconTimer: 0,
      });
      room.botMeta.set(id, createServerBotMeta(mapDef.waypoints.length, i + 2));
    }
  }

  assignUniqueTeamAgents(room, false);
}

function startMatchInRoom(room: RoomState) {
  room.mapId = pickMapForPref(room.mapPref);
  room.roundNumber = 1;
  room.attackersScore = 0;
  room.defendersScore = 0;
  room.attackersLossStreak = 0;
  room.defendersLossStreak = 0;
  room.killFeed = [];
  syncBotBackfill(room);

  // Randomly assign starting Attackers vs Defenders side for Swiftplay matches
  let randomized = false;
  if (room.mode === 'tactical' && Math.random() < 0.5) {
    randomized = true;
    for (const p of room.players.values()) {
      if (p.role === 'player') {
        p.team = p.team === 'attackers' ? 'defenders' : 'attackers';
      }
    }
  }

  for (const p of room.players.values()) {
    if (p.role !== 'player') continue;
    p.kills = 0;
    p.deaths = 0;
    p.assists = 0;
    p.agentLocked = false;
    p.credits = room.mode === 'deathmatch' ? 9000 : room.customConfig.startCredits;
    p.primaryWeapon = room.mode === 'deathmatch' ? 'vandal' : null;
    p.secondaryWeapon = 'classic';
    p.weaponId = p.primaryWeapon || 'classic';
    p.shield = room.mode === 'deathmatch' ? 50 : 0;
  }

  room.maxRoundsToWin = room.customConfig.maxRoundsToWin;
  room.pings = [];
  broadcastTeamPings(room);

  // Enter Valorant-style Agent Select phase first (comfortable 75s pick window)
  room.phase = 'agentSelect';
  room.phaseTimer = 75;
  room.roundBanner = {
    title: 'AGENT SELECT',
    subtitle:
      room.mode === 'tactical'
        ? `${room.maxRoundsToWin}勝先取 · 初期攻守ランダム決定済み${randomized ? ' (反転)' : ''} · 全員ロックイン完了後に開始`
        : `デスマッチ (${room.customConfig.deathmatchTarget}キル先取) · エージェントを選択して「ロックイン」で確定`,
    tone: 'neutral',
  };
  room.roundBannerTimer = 3.5;
  assignUniqueTeamAgents(room, false);
  broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
}

function finalizeAgentSelect(room: RoomState) {
  if (room.phase !== 'agentSelect') return;
  assignUniqueTeamAgents(room, true);
  startRoundInRoom(room);
}

function startRoundInRoom(room: RoomState) {
  let isHalftime = false;
  const halftimeAfter = getRoomHalftimeRounds(room);
  if (room.mode === 'tactical' && room.roundNumber === halftimeAfter + 1) {
    isHalftime = true;
    const prevAttScore = room.attackersScore;
    room.attackersScore = room.defendersScore;
    room.defendersScore = prevAttScore;
    room.attackersLossStreak = 0;
    room.defendersLossStreak = 0;

    for (const p of room.players.values()) {
      if (p.role === 'player') {
        p.team = p.team === 'attackers' ? 'defenders' : 'attackers';
        p.credits = room.customConfig.startCredits;
        p.primaryWeapon = null;
        p.secondaryWeapon = 'classic';
        p.weaponId = 'classic';
        p.shield = 0;
      }
    }
  }

  const isSuddenDeath =
    room.mode === 'tactical' &&
    room.maxRoundsToWin > 1 &&
    room.attackersScore === room.maxRoundsToWin - 1 &&
    room.defendersScore === room.maxRoundsToWin - 1;

  if (isSuddenDeath) {
    for (const p of room.players.values()) {
      if (p.role === 'player') {
        p.credits = Math.min(ECONOMY.maxCredits, Math.max(ECONOMY.suddenDeathCredits, p.credits));
      }
    }
  }

  // Clear previous round tactical pings across all teams
  room.pings = [];
  broadcastTeamPings(room);

  room.phase = room.mode === 'deathmatch' ? 'combat' : 'buy';
  room.phaseTimer =
    room.mode === 'deathmatch'
      ? 300
      : room.queueType === 'custom'
        ? room.customConfig.buyTimeSec
        : room.roundNumber <= 1 || isHalftime
          ? 30
          : 15;
  room.spikeState = 'carried';
  room.spikeSite = null;
  room.spikeFuseRemaining = 40;
  room.spikeHalfDefused = false;
  room.spikeCarrierId = null;

  let attIdx = 0;
  let defIdx = 0;
  let dmIdx = 0;
  const mapDef = getEffectiveMapNav(room.mapId);

  for (const p of room.players.values()) {
    if (p.role !== 'player') continue;
    p.alive = true;
    p.hp = 100;
    p.blindTimer = 0;
    p.reconTimer = 0;

    if (room.mode === 'deathmatch') {
      const sp = mapDef.deathmatchSpawns[dmIdx++ % mapDef.deathmatchSpawns.length];
      p.x = sp.x;
      p.y = sp.y ?? 0;
      p.z = sp.z;
      p.yaw = 0;
    } else if (p.team === 'attackers') {
      const sp = mapDef.attackerSpawns[attIdx++ % mapDef.attackerSpawns.length];
      p.x = sp.x;
      p.y = sp.y ?? 0;
      p.z = sp.z;
      p.yaw = 0;
      if (!p.isBot && !room.spikeCarrierId) {
        room.spikeCarrierId = p.id;
      }
    } else {
      const sp = mapDef.defenderSpawns[defIdx++ % mapDef.defenderSpawns.length];
      p.x = sp.x;
      p.y = sp.y ?? 0;
      p.z = sp.z;
      p.yaw = Math.PI;
    }

    if (p.isBot && room.mode === 'tactical') {
      if (room.roundNumber === 1 || isHalftime) {
        const r = Math.random();
        if (r < 0.45) {
          p.weaponId = 'ghost';
          p.secondaryWeapon = 'ghost';
          p.shield = 0;
          p.credits -= 500;
        } else if (r < 0.72) {
          p.weaponId = 'sheriff';
          p.secondaryWeapon = 'sheriff';
          p.shield = 0;
          p.credits -= 800;
        } else {
          p.weaponId = 'classic';
          p.shield = 25;
          p.credits -= 400;
        }
      } else if (p.credits >= 5700 && Math.random() < 0.22) {
        p.weaponId = 'operator';
        p.primaryWeapon = 'operator';
        p.shield = 50;
        p.credits -= 5700;
      } else if (p.credits >= 4200 && Math.random() < 0.16) {
        p.weaponId = 'odin';
        p.primaryWeapon = 'odin';
        p.shield = 50;
        p.credits -= 4200;
      } else if (p.credits >= 3900) {
        p.weaponId = Math.random() < 0.52 ? 'vandal' : 'phantom';
        p.primaryWeapon = p.weaponId;
        p.shield = 50;
        p.credits -= 3900;
      } else if (p.credits >= 3300) {
        const pool: WeaponId[] = ['vandal', 'phantom', 'guardian', 'outlaw'];
        p.weaponId = pool[Math.floor(Math.random() * pool.length)];
        p.primaryWeapon = p.weaponId;
        p.shield = 25;
        p.credits -= WEAPON_TABLE[p.weaponId].cost + 400;
      } else if (p.credits >= 2000) {
        const pool: WeaponId[] = ['spectre', 'bulldog', 'ares', 'judge', 'marshal'];
        p.weaponId = pool[Math.floor(Math.random() * pool.length)];
        p.primaryWeapon = p.weaponId;
        p.shield = 25;
        p.credits = Math.max(0, p.credits - WEAPON_TABLE[p.weaponId].cost - 400);
      } else {
        p.weaponId = 'classic';
      }
    }
  }

  // Assign distinct shuffled roles, lanes, and starting waypoints to bots each round
  const assignTeamBotRoles = (teamBots: NetPlayerState[]) => {
    const roles: ServerBotRole[] = ['entry', 'midControl', 'anchor', 'lurker', 'support'];
    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = roles[i];
      roles[i] = roles[j];
      roles[j] = tmp;
    }
    const wps = mapDef.waypoints;
    const usedWpIndices = new Set<number>();
    teamBots.forEach((b, idx) => {
      const fresh = createServerBotMeta(wps.length, idx, roles[idx % roles.length]);
      fresh.scanBaseYaw = b.yaw;
      // Pick a distinct nearby-to-mid starting waypoint biased by this bot's lane so bots split right away
      if (wps.length > 0) {
        let sumX = 0;
        for (const w of wps) sumX += w.x;
        const midX = sumX / wps.length;
        const ranked = wps
          .map((w, wIdx) => {
            const dSelf = Math.hypot(w.x - b.x, w.z - b.z);
            const laneCost = Math.abs(w.x - (midX + fresh.laneBias * 14)) * 0.55;
            const crowdCost = usedWpIndices.has(wIdx) ? 18 : 0;
            return { wIdx, score: Math.abs(dSelf - 14) * 0.5 + laneCost + crowdCost + Math.random() * 4 };
          })
          .sort((a, b2) => a.score - b2.score);
        fresh.targetWpIdx = ranked[0].wIdx;
        usedWpIndices.add(ranked[0].wIdx);
      }
      b.crouching = false;
      room.botMeta.set(b.id, fresh);
    });
  };
  const allBots = Array.from(room.players.values()).filter((p) => p.isBot && p.role === 'player');
  if (room.mode === 'deathmatch') {
    assignTeamBotRoles(allBots);
  } else {
    assignTeamBotRoles(allBots.filter((b) => b.team === 'attackers'));
    assignTeamBotRoles(allBots.filter((b) => b.team === 'defenders'));
  }

  if (room.mode === 'tactical' && !room.spikeCarrierId) {
    const firstAtt = Array.from(room.players.values()).find(
      (p) => p.role === 'player' && p.team === 'attackers'
    );
    room.spikeCarrierId = firstAtt ? firstAtt.id : null;
  }

  room.roundBanner =
    room.mode === 'deathmatch'
      ? { title: 'DEATHMATCH', subtitle: '20キル先取で勝利 — [B] 武器変更自由', tone: 'neutral' }
      : isSuddenDeath
      ? {
          title: 'SUDDEN DEATH — 最終決戦',
          subtitle: `4-4 同点！勝利した陣営がマッチ制覇 (¤5,000支給)`,
          tone: 'neutral',
        }
      : isHalftime
      ? {
          title: 'HALF TIME — 攻守交代',
          subtitle: `ROUND ${room.roundNumber} スイフト後半戦 ¤800 — [B] で購入`,
          tone: 'neutral',
        }
      : {
          title: `ROUND ${room.roundNumber}`,
          subtitle: 'スイフト購入フェーズ — [B] で購入 / [F] で即時開始',
          tone: 'neutral',
        };
  room.roundBannerTimer = 3.2;
  broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
}

function pushKillFeed(
  room: RoomState,
  killerName: string,
  killerTeam: Team,
  victimName: string,
  victimTeam: Team,
  weaponId: WeaponId | 'ability' | 'spike',
  headshot: boolean
) {
  room.killFeed.unshift({
    id: room.killFeedSeq++,
    killerName,
    killerTeam,
    victimName,
    victimTeam,
    weaponId,
    headshot,
    timestamp: Date.now(),
  });
  if (room.killFeed.length > 5) room.killFeed.pop();
}

function applyServerDamage(
  room: RoomState,
  attacker: NetPlayerState | null,
  target: NetPlayerState,
  dmg: number,
  headshot: boolean,
  weaponId: WeaponId | 'ability'
) {
  if (!target.alive) return;
  if (room.phase !== 'combat' && room.phase !== 'planted') return;

  let remaining = dmg;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, Math.ceil(dmg * 0.66));
    target.shield -= absorbed;
    remaining -= absorbed;
  }
  target.hp = Math.max(0, target.hp - remaining);

  const killed = target.hp <= 0;

  if (attacker && !attacker.isBot) {
    const attClient = Array.from(room.clients).find((c) => c.id === attacker.id);
    if (attClient) {
      sendMsg(attClient.ws, {
        type: 'combat:hitConfirm',
        targetId: target.id,
        headshot,
        killed,
        dmg,
      });
    }
  }

  if (!target.isBot) {
    const tgtClient = Array.from(room.clients).find((c) => c.id === target.id);
    if (tgtClient) {
      sendMsg(tgtClient.ws, {
        type: 'combat:damaged',
        attackerName: attacker?.name || 'SYSTEM',
        dmg,
        headshot,
      });
    }
  }

  if (killed) {
    target.alive = false;
    target.deaths += 1;
    if (attacker) {
      attacker.kills += 1;
      attacker.credits = Math.min(ECONOMY.maxCredits, attacker.credits + ECONOMY.killReward);
    }

    if (room.spikeCarrierId === target.id && room.spikeState === 'carried') {
      room.spikeState = 'dropped';
      room.spikeCarrierId = null;
      room.spikePos = { x: target.x, y: 0, z: target.z };
    }

    pushKillFeed(
      room,
      attacker?.name || 'ABILITY',
      attacker?.team || 'attackers',
      target.name,
      target.team,
      weaponId,
      headshot
    );

    if (room.mode === 'deathmatch') {
      const dmTarget = room.customConfig.deathmatchTarget || 20;
      if (attacker && attacker.kills >= dmTarget) {
        finishRoomMatch(room, attacker.team, `${attacker.name} が${dmTarget}キルを達成`);
        return;
      }
      if (target.isBot) {
        const meta = room.botMeta.get(target.id);
        if (meta) meta.respawnTimer = 2.0;
      } else {
        setTimeout(() => {
          if (room.phase === 'combat' && room.players.has(target.id)) {
            const dmSpawns = getEffectiveMapNav(room.mapId).deathmatchSpawns;
            const sp = dmSpawns[Math.floor(Math.random() * dmSpawns.length)];
            target.x = sp.x;
            target.y = sp.y ?? 0;
            target.z = sp.z;
            target.hp = 100;
            target.shield = 50;
            target.alive = true;
          }
        }, 1800);
      }
    } else {
      checkRoomRoundEnd(room);
    }
  }
}

function checkRoomRoundEnd(room: RoomState) {
  if (room.mode !== 'tactical') return;
  if (room.phase !== 'combat' && room.phase !== 'planted') return;

  const activePlayers = Array.from(room.players.values()).filter((p) => p.role === 'player');
  const attAlive = activePlayers.filter((p) => p.team === 'attackers' && p.alive).length;
  const defAlive = activePlayers.filter((p) => p.team === 'defenders' && p.alive).length;

  if (defAlive === 0) {
    endRoomRound(room, 'attackers', 'ディフェンダー全滅');
  } else if (attAlive === 0 && room.spikeState !== 'planted') {
    endRoomRound(room, 'defenders', 'アタッカー全滅');
  }
}

function endRoomRound(room: RoomState, winner: Team, reason: string) {
  if (room.phase === 'roundEnd' || room.phase === 'matchEnd') return;
  room.phase = 'roundEnd';
  room.phaseTimer = 4.2;

  if (winner === 'attackers') {
    room.attackersScore += 1;
    room.attackersLossStreak = 0;
    room.defendersLossStreak += 1;
  } else {
    room.defendersScore += 1;
    room.defendersLossStreak = 0;
    room.attackersLossStreak += 1;
  }

  for (const p of room.players.values()) {
    if (p.role !== 'player') continue;
    if (!p.alive) {
      p.primaryWeapon = null;
      p.weaponId = p.secondaryWeapon;
      p.shield = 0;
    }
  }

  if (room.attackersScore >= room.maxRoundsToWin || room.defendersScore >= room.maxRoundsToWin) {
    finishRoomMatch(room, winner, `最終スコア ${room.attackersScore} - ${room.defendersScore}`);
    return;
  }

  const nextRound = room.roundNumber + 1;
  const halftimeAfter = getRoomHalftimeRounds(room);
  const enteringHalftime = nextRound === halftimeAfter + 1;
  const enteringSuddenDeath =
    room.maxRoundsToWin > 1 &&
    room.attackersScore === room.maxRoundsToWin - 1 &&
    room.defendersScore === room.maxRoundsToWin - 1;
  const nextGrant =
    ECONOMY.swiftplayRoundGrants[(nextRound - 1) % ECONOMY.swiftplayHalfRounds] || 2400;

  for (const p of room.players.values()) {
    if (p.role !== 'player') continue;
    if (enteringHalftime) {
      p.credits = room.customConfig.startCredits;
    } else if (enteringSuddenDeath) {
      p.credits = Math.min(ECONOMY.maxCredits, Math.max(ECONOMY.suddenDeathCredits, p.credits));
    } else {
      const won = p.team === winner;
      p.credits = Math.min(
        ECONOMY.maxCredits,
        p.credits + nextGrant + (won ? ECONOMY.swiftplayWinBonus : 0)
      );
    }
  }

  room.roundBanner = {
    title: winner === 'attackers' ? 'ATTACKERS WIN' : 'DEFENDERS WIN',
    subtitle: enteringHalftime
      ? `${reason} — 次ラウンド：ハーフタイム攻守交代`
      : enteringSuddenDeath
      ? `${reason} — 次ラウンド：サドンデス (¤5,000)`
      : reason,
    tone: winner,
  };
  room.roundBannerTimer = 3.8;
}

function finishRoomMatch(room: RoomState, winner: Team, subtitle: string) {
  room.phase = 'matchEnd';
  room.phaseTimer = 999;
  room.roundBanner = {
    title: winner === 'attackers' ? 'ATTACKERS VICTORY' : 'DEFENDERS VICTORY',
    subtitle,
    tone: winner,
  };
  room.roundBannerTimer = 999;
  broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
}

// 20Hz authoritative room simulation loop
setInterval(() => {
  const dt = 0.05;
  const now = Date.now();
  for (const [id, room] of rooms.entries()) {
    if (room.clients.size === 0) {
      if (room.hasHadClients || now - room.createdAt > 300_000) {
        rooms.delete(id);
      }
      continue;
    }

    if (room.roundBannerTimer > 0) {
      room.roundBannerTimer -= dt;
      if (room.roundBannerTimer <= 0) room.roundBanner = null;
    }

    // Prune expired tactical pings and notify affected teams only when something actually expired
    if (room.pings.length > 0) {
      const before = room.pings.length;
      const expiredTeams = new Set<Team>();
      for (const p of room.pings) {
        if (p.expiresAt <= now) expiredTeams.add(p.team);
      }
      if (expiredTeams.size > 0) {
        room.pings = room.pings.filter((p) => p.expiresAt > now);
        if (room.pings.length !== before) {
          for (const tm of expiredTeams) {
            broadcastTeamPings(room, tm);
          }
        }
      }
    }

    if (room.phase === 'agentSelect') {
      const humanPlayers = Array.from(room.players.values()).filter(
        (p) => !p.isBot && p.role === 'player'
      );
      const allHumansLocked =
        humanPlayers.length > 0 && humanPlayers.every((p) => p.agentLocked);

      // Keep Agent Select open until ALL human players lock in OR the full 75s timer expires (solo & multiplayer)
      if (allHumansLocked) {
        const cap = humanPlayers.length <= 1 ? 5 : 3;
        if (room.phaseTimer > cap) room.phaseTimer = cap;
      }
      room.phaseTimer = Math.max(0, room.phaseTimer - dt);
      if (room.phaseTimer <= 0) {
        finalizeAgentSelect(room);
        continue;
      }
    } else if (room.phase === 'buy') {
      room.phaseTimer -= dt;
      if (room.phaseTimer <= 0) {
        room.phase = 'combat';
        room.phaseTimer = room.customConfig.roundTimeSec;
        room.roundBanner = { title: 'ROUND START', subtitle: 'バリア解除 — 交戦開始', tone: 'neutral' };
        room.roundBannerTimer = 1.6;
      }
    } else if (room.phase === 'combat' && room.mode === 'tactical') {
      room.phaseTimer -= dt;
      if (room.phaseTimer <= 0) {
        endRoomRound(room, 'defenders', '制限時間終了 — サイト防衛成功');
      }
    } else if (room.phase === 'planted') {
      room.spikeFuseRemaining -= dt;
      if (room.spikeFuseRemaining <= 0) {
        room.spikeState = 'detonated';
        endRoomRound(room, 'attackers', 'スパイク起爆');
      }
    } else if (room.phase === 'roundEnd') {
      room.phaseTimer -= dt;
      if (room.phaseTimer <= 0) {
        room.roundNumber += 1;
        startRoundInRoom(room);
      }
    }

    if (room.phase === 'combat' || room.phase === 'planted') {
      const mapDef = getEffectiveMapNav(room.mapId);
      const playersList = Array.from(room.players.values());
      const botDiff = room.customConfig.botDifficulty;
      const botHitChance =
        botDiff === 'radiant' ? 0.42 : botDiff === 'hard' ? 0.30 : botDiff === 'easy' ? 0.10 : 0.16;
      const botCdBase =
        botDiff === 'radiant' ? 0.38 : botDiff === 'hard' ? 0.52 : botDiff === 'easy' ? 1.15 : 0.85;
      const botCdJitter =
        botDiff === 'radiant' ? 0.22 : botDiff === 'hard' ? 0.32 : botDiff === 'easy' ? 0.60 : 0.45;
      const botDmgScale =
        botDiff === 'radiant' ? 1.0 : botDiff === 'hard' ? 0.90 : botDiff === 'easy' ? 0.62 : 0.74;

      for (const bot of playersList) {
        if (!bot.isBot || bot.role !== 'player') continue;
        const meta = room.botMeta.get(bot.id);
        if (!meta) continue;

        if (!bot.alive) {
          if (room.mode === 'deathmatch') {
            meta.respawnTimer -= dt;
            if (meta.respawnTimer <= 0) {
              const sp =
                mapDef.deathmatchSpawns[Math.floor(Math.random() * mapDef.deathmatchSpawns.length)];
              bot.x = sp.x;
              bot.y = sp.y ?? 0;
              bot.z = sp.z;
              bot.hp = 100;
              bot.shield = 25;
              bot.alive = true;
            }
          }
          continue;
        }

        if (bot.blindTimer > 0) bot.blindTimer = Math.max(0, bot.blindTimer - dt);
        if (bot.reconTimer > 0) bot.reconTimer = Math.max(0, bot.reconTimer - dt);

        let nearestEnemy: NetPlayerState | null = null;
        let nearestDist = 18;
        for (const other of playersList) {
          if (!other.alive || other.role !== 'player') continue;
          if (room.mode !== 'deathmatch' && other.team === bot.team) continue;
          if (other.id === bot.id) continue;
          const d = Math.hypot(other.x - bot.x, other.z - bot.z);
          if (
            d < nearestDist &&
            hasServerObstacleLos(mapDef.obstacles, bot.x, bot.y + 1.4, bot.z, other.x, other.y + 1.35, other.z)
          ) {
            nearestDist = d;
            nearestEnemy = other;
          }
        }

        if (nearestEnemy && bot.blindTimer <= 0) {
          meta.holdTimer = 0;
          meta.startDelayTimer = 0;
          bot.yaw = Math.atan2(-(nearestEnemy.x - bot.x), -(nearestEnemy.z - bot.z));

          // Distinct combat movement per bot personality
          meta.strafeTimer -= dt;
          if (meta.strafeTimer <= 0) {
            meta.strafeDir *= -1;
            meta.strafeTimer =
              meta.combatStyle === 'jiggle' ? 0.35 + Math.random() * 0.38 : 0.75 + Math.random() * 0.95;
          }
          if (meta.combatStyle === 'crouch') {
            bot.crouching = nearestDist > 4.5;
          } else {
            bot.crouching = false;
            if (meta.fireCooldown > 0.14 && nearestDist > 5.5) {
              const sideSpeed =
                (meta.combatStyle === 'jiggle' ? 2.1 : 1.45) * meta.speedMult * dt;
              const fwdPush = meta.combatStyle === 'push' && nearestDist > 7.5 ? 1.25 * dt : 0;
              const mx = Math.cos(bot.yaw) * meta.strafeDir * sideSpeed + -Math.sin(bot.yaw) * fwdPush;
              const mz = -Math.sin(bot.yaw) * meta.strafeDir * sideSpeed + -Math.cos(bot.yaw) * fwdPush;
              const slid = resolveServerBotSlide(
                mapDef.obstacles,
                mapDef.minX,
                mapDef.maxX,
                mapDef.minZ,
                mapDef.maxZ,
                bot.x,
                bot.y,
                bot.z,
                mx,
                mz
              );
              const moved = Math.hypot(slid.x - bot.x, slid.z - bot.z);
              bot.x = slid.x;
              bot.z = slid.z;
              if (slid.hitWall || moved < Math.hypot(mx, mz) * 0.25) {
                meta.strafeDir *= -1;
              }
              bot.walkPhase += moved * 2.25;
            }
          }

          meta.fireCooldown -= dt;
          if (meta.fireCooldown <= 0) {
            meta.fireCooldown = botCdBase + Math.random() * botCdJitter;
            const willHit = Math.random() < (nearestEnemy.isBot ? botHitChance * 1.4 : botHitChance);
            broadcast(room, {
              type: 'combat:tracer',
              shooterId: bot.id,
              weaponId: bot.weaponId,
              origin: { x: bot.x, y: bot.y + 1.38, z: bot.z },
              endPoint: { x: nearestEnemy.x, y: nearestEnemy.y + 1.35, z: nearestEnemy.z },
              hitTargetId: willHit ? nearestEnemy.id : undefined,
              headshot: false,
            });
            if (willHit) {
              const wStat = WEAPON_TABLE[bot.weaponId];
              const scaledDmg = Math.max(
                8,
                Math.round(wStat.damageBody * (nearestEnemy.isBot ? 0.92 : botDmgScale))
              );
              applyServerDamage(room, bot, nearestEnemy, scaledDmg, false, bot.weaponId);
            }
          }
        } else {
          // Give bots a human reaction buffer when re-acquiring a new target
          if (meta.fireCooldown < 0.55) {
            meta.fireCooldown =
              botDiff === 'radiant'
                ? 0.22
                : botDiff === 'hard'
                ? 0.35
                : botDiff === 'easy'
                ? 0.95
                : 0.65;
          }

          // Staggered round-start departure so bots never move out as one synchronized clump
          if (meta.startDelayTimer > 0 && room.phase !== 'planted') {
            meta.startDelayTimer = Math.max(0, meta.startDelayTimer - dt);
            bot.yaw = meta.scanBaseYaw + Math.sin(now * 0.0018 + meta.scanPhase) * 0.42;
            continue;
          }

          // Tactical angle-holding pause (anchors, lurkers, & supports hold corners and scan)
          if (meta.holdTimer > 0 && room.phase !== 'planted') {
            meta.holdTimer = Math.max(0, meta.holdTimer - dt);
            bot.yaw = meta.scanBaseYaw + Math.sin(now * 0.0014 + meta.scanPhase) * 0.56;
            if (meta.holdTimer <= 0) bot.crouching = false;
            continue;
          }
          bot.crouching = false;

          const wps = mapDef.waypoints;
          const curIdx = ((meta.targetWpIdx % wps.length) + wps.length) % wps.length;
          const wp = wps[curIdx];
          const goalX = Math.max(mapDef.minX, Math.min(mapDef.maxX, wp.x + meta.wpOffsetX));
          const goalZ = Math.max(mapDef.minZ, Math.min(mapDef.maxZ, wp.z + meta.wpOffsetZ));
          const dx = goalX - bot.x;
          const dz = goalZ - bot.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 1.9) {
            meta.lastWpIdx = curIdx;
            // Collect corridor-connected neighbor waypoints (excluding immediately visited node when possible)
            const neighborIndices: number[] = [];
            if (wp.neighbors && wp.neighbors.length > 0) {
              for (const nId of wp.neighbors) {
                const idx = wps.findIndex((candidate) => candidate.id === nId);
                if (idx >= 0) neighborIndices.push(idx);
              }
            }
            let candidates = neighborIndices.filter((idx) => idx !== meta.lastWpIdx);
            if (candidates.length === 0) {
              candidates =
                neighborIndices.length > 0
                  ? neighborIndices
                  : wps
                      .map((c, idx) => ({ idx, d: Math.hypot(c.x - bot.x, c.z - bot.z) }))
                      .filter((item) => item.idx !== curIdx)
                      .sort((a, b) => a.d - b.d)
                      .slice(0, Math.min(5, wps.length))
                      .map((item) => item.idx);
            }

            let sumX = 0;
            for (const w of wps) sumX += w.x;
            const midX = sumX / Math.max(1, wps.length);

            // Score candidates with teammate anti-clumping + lane bias + randomness
            const ranked = candidates
              .map((cIdx) => {
                const cand = wps[cIdx];
                let score = Math.random() * 5.0;
                // Penalize waypoints already claimed by teammates
                for (const other of playersList) {
                  if (other.id === bot.id || !other.alive || !other.isBot) continue;
                  if (room.mode === 'tactical' && other.team !== bot.team) continue;
                  const oMeta = room.botMeta.get(other.id);
                  if (oMeta && oMeta.targetWpIdx === cIdx) score += 15;
                  else if (Math.hypot(other.x - cand.x, other.z - cand.z) < 4.5) score += 8;
                }
                if (room.phase === 'planted') {
                  score += Math.hypot(cand.x - room.spikePos.x, cand.z - room.spikePos.z) * 0.85;
                } else if (meta.role === 'midControl') {
                  score += Math.abs(cand.x - midX) * 0.6;
                } else {
                  score += Math.abs(cand.x - (midX + meta.laneBias * 14)) * 0.45;
                }
                return { cIdx, score };
              })
              .sort((a, b) => a.score - b.score);

            const pickRange = Math.min(ranked.length, 2);
            meta.targetWpIdx =
              ranked.length > 0
                ? ranked[Math.floor(Math.random() * pickRange)].cIdx
                : (curIdx + 1) % wps.length;
            meta.wpOffsetX = (Math.random() - 0.5) * 2.2;
            meta.wpOffsetZ = (Math.random() - 0.5) * 2.2;

            // Role-based angle hold pause on waypoint arrival
            if (room.mode === 'tactical' && room.phase !== 'planted') {
              const holdProb =
                meta.role === 'anchor'
                  ? 0.58
                  : meta.role === 'lurker'
                  ? 0.46
                  : meta.role === 'support'
                  ? 0.32
                  : meta.role === 'midControl'
                  ? 0.24
                  : 0.1;
              if (Math.random() < holdProb) {
                meta.holdTimer =
                  meta.role === 'anchor'
                    ? 2.2 + Math.random() * 2.8
                    : meta.role === 'lurker'
                    ? 1.4 + Math.random() * 1.8
                    : 0.7 + Math.random() * 1.2;
                const nextWp = wps[meta.targetWpIdx];
                meta.scanBaseYaw = nextWp
                  ? Math.atan2(-(nextWp.x - bot.x), -(nextWp.z - bot.z))
                  : bot.yaw;
                bot.crouching =
                  (meta.role === 'anchor' && Math.random() < 0.45) ||
                  (meta.role === 'lurker' && Math.random() < 0.3);
              }
            }
          } else {
            let dirX = dx / dist;
            let dirZ = dz / dist;

            // Personal-space separation from nearby players so bots don't overlap
            let sepX = 0;
            let sepZ = 0;
            for (const other of playersList) {
              if (other.id === bot.id || !other.alive || other.role !== 'player') continue;
              const ox = bot.x - other.x;
              const oz = bot.z - other.z;
              const od = Math.hypot(ox, oz);
              if (od > 0.01 && od < 1.75) {
                const w = ((1.75 - od) / 1.75) * 0.75;
                sepX += (ox / od) * w;
                sepZ += (oz / od) * w;
              }
            }
            if (sepX !== 0 || sepZ !== 0) {
              dirX += sepX;
              dirZ += sepZ;
              const len = Math.hypot(dirX, dirZ);
              if (len > 0.001) {
                dirX /= len;
                dirZ /= len;
              }
            }

            const step = 4.25 * meta.speedMult * dt;
            const slid = resolveServerBotSlide(
              mapDef.obstacles,
              mapDef.minX,
              mapDef.maxX,
              mapDef.minZ,
              mapDef.maxZ,
              bot.x,
              bot.y,
              bot.z,
              dirX * step,
              dirZ * step
            );
            const actualMoved = Math.hypot(slid.x - bot.x, slid.z - bot.z);
            bot.x = slid.x;
            bot.z = slid.z;
            if (typeof wp.y === 'number') {
              bot.y += (wp.y - bot.y) * Math.min(1, dt * 4);
            }
            bot.yaw = Math.atan2(-dirX, -dirZ);
            bot.walkPhase += actualMoved * 2.25;
            if (slid.hitWall && actualMoved < step * 0.2) {
              meta.targetWpIdx = (curIdx + 1) % wps.length;
              meta.wpOffsetX = 0;
              meta.wpOffsetZ = 0;
            }
          }
        }
      }
    }

    broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
  }
}, 50);

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/rooms', (_req, res) => {
    const list: RoomSummary[] = [];
    for (const r of rooms.values()) {
      list.push(summarizeRoom(r));
    }
    res.json({ rooms: list });
  });

  app.get('/api/sketchfab-skins', (_req, res) => {
    res.json({
      collectionUrl: SKETCHFAB_COLLECTION_URL,
      author: SKETCHFAB_AUTHOR,
      count: Object.keys(SKETCHFAB_AGENTS).length,
      skins: SKETCHFAB_AGENTS,
    });
  });

  app.get('/api/local-sounds', (_req, res) => {
    const soundsDir = path.join(__dirname, 'public', 'sounds');
    const found: Record<string, { url: string; fileName: string; sizeBytes: number }> = {};
    const firearmIds = [
      'classic',
      'shorty',
      'frenzy',
      'ghost',
      'sheriff',
      'stinger',
      'spectre',
      'bucky',
      'judge',
      'bulldog',
      'guardian',
      'phantom',
      'vandal',
      'marshal',
      'outlaw',
      'operator',
      'ares',
      'odin',
    ];
    const validSlots = new Set<string>([
      'kill_1',
      'kill_2',
      'kill_3',
      'kill_4',
      'kill_5',
      'knife_fire',
      ...firearmIds.flatMap((id) => [`${id}_fire`, `${id}_reload`]),
    ]);
    try {
      if (fs.existsSync(soundsDir)) {
        const entries = fs.readdirSync(soundsDir);
        for (const entry of entries) {
          const ext = path.extname(entry).toLowerCase();
          if (ext !== '.mp3' && ext !== '.wav' && ext !== '.ogg') continue;
          let base = path.basename(entry, ext).toLowerCase();
          if (base === 'melee_fire' || base === 'melee' || base === 'knife') {
            base = 'knife_fire';
          }
          if (validSlots.has(base) && !found[base]) {
            const stat = fs.statSync(path.join(soundsDir, entry));
            found[base] = {
              url: `/sounds/${encodeURIComponent(entry)}`,
              fileName: entry,
              sizeBytes: stat.size,
            };
          }
        }
      }
    } catch {
      // ignore read errors
    }
    res.json({ files: found });
  });

  app.get('/api/drive-maps', (_req, res) => {
    res.json({
      folders: [
        {
          id: '1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
          name: "shade's val maps!",
          url: 'https://drive.google.com/drive/u/0/folders/1henHDT5PX5HW3PRAJ018UBMTgL0F3-2a',
        },
        {
          id: '1tKJAQv0GI8ZMD34XGbx30SrsfBjHTYVW',
          name: 'new maps by shade',
          url: 'https://drive.google.com/drive/folders/1tKJAQv0GI8ZMD34XGbx30SrsfBjHTYVW',
        },
      ],
      mapsCount: Object.keys(DRIVE_MAP_CATALOG).length,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
    });
  });

  app.get('/api/drive-maps/status', (_req, res) => {
    const status: Record<
      string,
      { ready: boolean; compiling: boolean; sourceName: string; folderName: string; fileId: string }
    > = {};
    for (const [mId, info] of Object.entries(DRIVE_MAP_CATALOG)) {
      const ready = Boolean(getDriveMapMeta(mId));
      status[mId] = {
        ready,
        compiling: compilingDriveMaps.has(mId),
        sourceName: info.name,
        folderName: info.folderName,
        fileId: info.fileId,
      };
    }
    res.json({ maps: status });
  });

  // Serve both pre-bundled public/models/maps and runtime-compiled /tmp/val_drive_maps_cache maps cleanly
  app.get('/models/maps/:filename', (req, res, next) => {
    const filename = String(req.params.filename || '');
    const m = /^drive_([a-z0-9_]+)\.(glb|meta\.json)$/.exec(filename);
    if (!m) {
      next();
      return;
    }
    const cleanId = resolveCatalogMapId(m[1]);
    const ext = m[2];
    const safeName = `drive_${cleanId}.${ext}`;
    for (const dir of [DRIVE_MAPS_DIR, DRIVE_MAPS_CACHE_DIR]) {
      const fullPath = path.join(dir, safeName);
      if (fs.existsSync(fullPath)) {
        res.setHeader(
          'Content-Type',
          ext === 'glb' ? 'model/gltf-binary' : 'application/json; charset=utf-8'
        );
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.sendFile(fullPath);
        return;
      }
    }
    res.status(404).json({ ok: false, error: `Map asset not yet compiled: ${safeName}` });
  });

  app.get('/api/drive-maps/progress/:mapId', (req, res) => {
    const mapId = resolveCatalogMapId(req.params.mapId || '');
    if (!DRIVE_MAP_CATALOG[mapId]) {
      res.status(404).json({ ok: false, error: `Unknown map: ${mapId}` });
      return;
    }
    const ready = Boolean(getDriveMapMeta(mapId));
    const prog = compilingDriveProgress.get(mapId);
    res.json({
      ok: true,
      mapId,
      ready,
      compiling: compilingDriveMaps.has(mapId),
      stage: ready ? 'ready' : prog?.stage ?? 'idle',
      percent: ready ? 100 : prog?.percent ?? 0,
      detail: ready ? `3Dマップ (${mapId.toUpperCase()}) 準備完了` : prog?.detail ?? '',
    });
  });

  app.post('/api/drive-maps/compile/:mapId', async (req, res) => {
    const mapId = resolveCatalogMapId(req.params.mapId || '');
    if (!DRIVE_MAP_CATALOG[mapId]) {
      res.status(404).json({ ok: false, error: `Unknown Google Drive map: ${mapId}` });
      return;
    }
    try {
      const meta = await compileDriveMapOnDemand(mapId);
      res.json({ ok: true, mapId, meta });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to compile Google Drive 3D map',
      });
    }
  });

  app.post('/api/rooms', (req, res) => {
    const body = (req.body || {}) as {
      roomId?: string;
      mode?: GameMode;
      queueType?: MatchQueueType;
      isCompetitive?: boolean;
      fillBots?: boolean;
      mapPref?: MapPreference;
      customConfig?: Partial<CustomMatchConfig>;
    };
    let cleanId = String(body.roomId || '')
      .trim()
      .toUpperCase()
      .slice(0, 16);
    if (!cleanId || cleanId === 'AUTO') {
      cleanId = generateUniqueRoomId();
    }
    let room = rooms.get(cleanId);
    if (!room) {
      room = createRoom(
        cleanId,
        '__pending__',
        body.mode === 'deathmatch' ? 'deathmatch' : 'tactical',
        body.fillBots !== false,
        resolveMapPref(body.mapPref),
        body.customConfig,
        body.queueType,
        body.isCompetitive
      );
    } else if (room.phase === 'lobby' && body.customConfig) {
      room.customConfig = sanitizeCustomConfig(body.customConfig, room.customConfig);
      room.mode = room.customConfig.mode;
      room.queueType = body.queueType ?? room.customConfig.queueType ?? room.queueType;
      room.isCompetitive = Boolean(body.isCompetitive ?? room.customConfig.isCompetitive ?? (room.queueType === 'competitive'));
      room.mapPref = room.customConfig.mapPref;
      room.mapId = pickMapForPref(room.mapPref);
      room.maxRoundsToWin = room.customConfig.maxRoundsToWin;
      if (typeof body.fillBots === 'boolean') room.fillBots = body.fillBots;
    }
    res.json({ room: summarizeRoom(room) });
  });

  // 1-Click Online Quick Matchmaking: join best available public room or auto-create one
  app.post('/api/matchmaking/quick', (req, res) => {
    const body = (req.body || {}) as {
      mode?: GameMode;
      queueType?: MatchQueueType;
      isCompetitive?: boolean;
      fillBots?: boolean;
      mapPref?: MapPreference;
    };
    const targetMode: GameMode = body.mode === 'deathmatch' ? 'deathmatch' : 'tactical';
    const targetQueue: MatchQueueType =
      body.queueType ||
      (body.isCompetitive
        ? 'competitive'
        : targetMode === 'deathmatch'
        ? 'deathmatch'
        : 'swiftplay');
    const targetComp = targetQueue === 'competitive';
    const targetPref = resolveMapPref(body.mapPref);
    const fillBotsVal = body.fillBots !== false;

    const candidates = Array.from(rooms.values()).filter((r) => {
      if (r.mode !== targetMode) return false;
      if ((r.queueType || 'swiftplay') !== targetQueue) return false;
      if (r.phase === 'matchEnd') return false;
      const humans = Array.from(r.players.values()).filter(
        (p) => p.role === 'player' && !p.isBot
      ).length;
      if (humans >= r.customConfig.teamSize * 2) return false;
      if (targetPref !== 'random' && r.mapId !== targetPref) return false;
      // Prefer rooms waiting in lobby or agent select, or active deathmatch
      return r.phase === 'lobby' || r.phase === 'agentSelect' || targetMode === 'deathmatch';
    });

    candidates.sort((a, b) => {
      const aLobby = a.phase === 'lobby' ? 0 : 1;
      const bLobby = b.phase === 'lobby' ? 0 : 1;
      if (aLobby !== bLobby) return aLobby - bLobby;
      const aHumans = Array.from(a.players.values()).filter((p) => !p.isBot && p.role === 'player').length;
      const bHumans = Array.from(b.players.values()).filter((p) => !p.isBot && p.role === 'player').length;
      return bHumans - aHumans;
    });

    if (candidates.length > 0) {
      res.json({ room: summarizeRoom(candidates[0]), matchedExisting: true });
      return;
    }

    const roomId = generateUniqueRoomId();
    const room = createRoom(
      roomId,
      '__pending__',
      targetMode,
      fillBotsVal,
      targetPref,
      undefined,
      targetQueue,
      targetComp
    );
    res.json({ room: summarizeRoom(room), matchedExisting: false });
  });

  // =========================================================================
  // Server-Side Match History & Leaderboard Store (.data/career_matches.json)
  // Reuses MatchHistoryRecord DTO from src/game/careerStore.ts directly.
  // =========================================================================
  const CAREER_DATA_DIR = path.join(__dirname, '.data');
  const CAREER_DATA_FILE = path.join(CAREER_DATA_DIR, 'career_matches.json');
  const MAX_SERVER_CAREER_RECORDS = 500;
  let careerMatches: MatchHistoryRecord[] = [];
  try {
    if (fs.existsSync(CAREER_DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CAREER_DATA_FILE, 'utf-8')) as unknown;
      if (Array.isArray(parsed)) {
        careerMatches = (parsed as MatchHistoryRecord[]).filter(
          (r) => r && typeof r.matchId === 'string' && typeof r.timestamp === 'number'
        );
      }
    }
  } catch (err) {
    console.warn('[career] failed to load persisted matches, starting empty:', err);
  }

  let careerSaveTimer: NodeJS.Timeout | null = null;
  const scheduleCareerSave = () => {
    if (careerSaveTimer) return;
    careerSaveTimer = setTimeout(() => {
      careerSaveTimer = null;
      try {
        if (!fs.existsSync(CAREER_DATA_DIR)) {
          fs.mkdirSync(CAREER_DATA_DIR, { recursive: true });
        }
        fs.writeFileSync(CAREER_DATA_FILE, JSON.stringify(careerMatches, null, 2), 'utf-8');
      } catch (err) {
        console.warn('[career] failed to write career_matches.json:', err);
      }
    }, 250);
  };

  const getCareerPlayerKey = (rec: MatchHistoryRecord): string => {
    return (
      (rec.userId && rec.userId.trim()) ||
      (rec.playerTag && rec.playerTag.trim().toLowerCase()) ||
      (rec.playerName && rec.playerName.trim().toLowerCase()) ||
      'agent'
    );
  };

  app.post('/api/career/matches', (req, res) => {
    const raw = (req.body || {}) as Partial<MatchHistoryRecord>;
    if (!raw || typeof raw.matchId !== 'string' || !raw.matchId.trim()) {
      res.status(400).json({ ok: false, error: 'matchId is required' });
      return;
    }
    if (raw.mode === 'practice') {
      res.status(400).json({ ok: false, error: 'Practice sessions are excluded from official career records' });
      return;
    }
    const cleanNum = (v: unknown, min = 0, max = 1_000_000): number => {
      const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0;
      return Math.max(min, Math.min(max, n));
    };
    const safeAgent: AgentId = ALL_AGENTS.includes(raw.agentId as AgentId)
      ? (raw.agentId as AgentId)
      : 'jett';
    const safeMap: MapId = MAP_IDS.includes(raw.mapId as MapId) ? (raw.mapId as MapId) : 'ascent';
    const safeResult: 'victory' | 'defeat' | 'draw' =
      raw.result === 'victory' || raw.result === 'defeat' || raw.result === 'draw'
        ? raw.result
        : 'draw';

    const allowedQueues = new Set<MatchQueueType>([
      'competitive',
      'unrated',
      'swiftplay',
      'deathmatch',
      'custom',
      'practice',
    ]);
    const safeQueue: MatchQueueType | undefined =
      typeof raw.queueType === 'string' && allowedQueues.has(raw.queueType as MatchQueueType)
        ? (raw.queueType as MatchQueueType)
        : raw.isCompetitive
        ? 'competitive'
        : undefined;

    const record: MatchHistoryRecord = {
      schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 2,
      matchId: raw.matchId.trim().slice(0, 80),
      timestamp: typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp) ? raw.timestamp : Date.now(),
      mapId: safeMap,
      mode: raw.mode === 'deathmatch' ? 'deathmatch' : 'tactical',
      queueType: safeQueue,
      isCompetitive: Boolean(raw.isCompetitive ?? safeQueue === 'competitive'),
      rrDelta: typeof raw.rrDelta === 'number' && Number.isFinite(raw.rrDelta) ? Math.round(raw.rrDelta) : undefined,
      rankAfterRr:
        typeof raw.rankAfterRr === 'number' && Number.isFinite(raw.rankAfterRr)
          ? Math.max(0, Math.round(raw.rankAfterRr))
          : undefined,
      isCustom: Boolean(raw.isCustom),
      isMultiplayer: Boolean(raw.isMultiplayer),
      localOnly: false,
      roomId: typeof raw.roomId === 'string' ? raw.roomId.trim().slice(0, 24) : undefined,
      userId: typeof raw.userId === 'string' ? raw.userId.trim().slice(0, 64) : undefined,
      playerName:
        typeof raw.playerName === 'string' && raw.playerName.trim()
          ? raw.playerName.trim().slice(0, 20)
          : 'AGENT',
      playerTag:
        typeof raw.playerTag === 'string' && raw.playerTag.trim()
          ? raw.playerTag.trim().slice(0, 28)
          : undefined,
      agentId: safeAgent,
      playerTeam: raw.playerTeam === 'defenders' ? 'defenders' : 'attackers',
      result: safeResult,
      kills: cleanNum(raw.kills, 0, 500),
      deaths: cleanNum(raw.deaths, 0, 500),
      assists: cleanNum(raw.assists, 0, 500),
      shotsFired: cleanNum(raw.shotsFired, 0, 100000),
      shotsHit: cleanNum(raw.shotsHit, 0, 100000),
      headshots: cleanNum(raw.headshots, 0, 100000),
      damageDealt: cleanNum(raw.damageDealt, 0, 500000),
      durationSec: cleanNum(raw.durationSec, 1, 86400),
      attackersScore: cleanNum(raw.attackersScore, 0, 50),
      defendersScore: cleanNum(raw.defendersScore, 0, 50),
      acs: typeof raw.acs === 'number' && Number.isFinite(raw.acs) ? cleanNum(raw.acs, 0, 5000) : undefined,
      firstKills: typeof raw.firstKills === 'number' ? cleanNum(raw.firstKills, 0, 200) : undefined,
      firstDeaths: typeof raw.firstDeaths === 'number' ? cleanNum(raw.firstDeaths, 0, 200) : undefined,
      spikePlants: typeof raw.spikePlants === 'number' ? cleanNum(raw.spikePlants, 0, 200) : undefined,
      spikeDefuses: typeof raw.spikeDefuses === 'number' ? cleanNum(raw.spikeDefuses, 0, 200) : undefined,
      isMatchMvp: typeof raw.isMatchMvp === 'boolean' ? raw.isMatchMvp : undefined,
      isTeamMvp: typeof raw.isTeamMvp === 'boolean' ? raw.isTeamMvp : undefined,
      hitZones:
        raw.hitZones && typeof raw.hitZones === 'object'
          ? {
              head: cleanNum(raw.hitZones.head, 0, 100000),
              body: cleanNum(raw.hitZones.body, 0, 100000),
              leg: cleanNum(raw.hitZones.leg, 0, 100000),
            }
          : undefined,
      abilityUsage:
        raw.abilityUsage && typeof raw.abilityUsage === 'object'
          ? { ...raw.abilityUsage }
          : undefined,
      participants: Array.isArray(raw.participants)
        ? raw.participants.slice(0, 16)
        : undefined,
      combatReport: Array.isArray(raw.combatReport)
        ? raw.combatReport.slice(0, 20)
        : undefined,
      weaponKills:
        raw.weaponKills && typeof raw.weaponKills === 'object' ? { ...raw.weaponKills } : {},
      roundResults: Array.isArray(raw.roundResults)
        ? raw.roundResults.slice(0, 60).map((rr) => ({
            round: cleanNum(rr?.round, 1, 99),
            winner: rr?.winner === 'defenders' ? 'defenders' : 'attackers',
            reason: String(rr?.reason || '').slice(0, 120),
            playerSide: rr?.playerSide === 'defenders' ? 'defenders' : rr?.playerSide === 'attackers' ? 'attackers' : undefined,
            attackersScore: typeof rr?.attackersScore === 'number' ? cleanNum(rr.attackersScore, 0, 50) : undefined,
            defendersScore: typeof rr?.defendersScore === 'number' ? cleanNum(rr.defendersScore, 0, 50) : undefined,
            playerKills: typeof rr?.playerKills === 'number' ? cleanNum(rr.playerKills, 0, 10) : undefined,
            playerDeaths: typeof rr?.playerDeaths === 'number' ? cleanNum(rr.playerDeaths, 0, 5) : undefined,
            playerDamage: typeof rr?.playerDamage === 'number' ? cleanNum(rr.playerDamage, 0, 5000) : undefined,
            spikePlanted: typeof rr?.spikePlanted === 'boolean' ? rr.spikePlanted : undefined,
            spikeDefused: typeof rr?.spikeDefused === 'boolean' ? rr.spikeDefused : undefined,
            isAce: typeof rr?.isAce === 'boolean' ? rr.isAce : undefined,
            isClutch: typeof rr?.isClutch === 'boolean' ? rr.isClutch : undefined,
            isFlawless: typeof rr?.isFlawless === 'boolean' ? rr.isFlawless : undefined,
            events: Array.isArray(rr?.events) ? rr.events.slice(0, 30) : undefined,
          }))
        : [],
    };

    const dedupKey = `${record.matchId}::${getCareerPlayerKey(record)}`;
    const exists = careerMatches.some(
      (m) => `${m.matchId}::${getCareerPlayerKey(m)}` === dedupKey
    );
    if (!exists) {
      careerMatches.unshift(record);
      careerMatches.sort((a, b) => b.timestamp - a.timestamp);
      if (careerMatches.length > MAX_SERVER_CAREER_RECORDS) {
        careerMatches = careerMatches.slice(0, MAX_SERVER_CAREER_RECORDS);
      }
      scheduleCareerSave();
    }

    res.json({ ok: true, saved: !exists, total: careerMatches.length });
  });

  app.get('/api/career/matches', (req, res) => {
    const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const limitRaw = Number(req.query.limit || 100);
    const limit = Math.max(1, Math.min(200, Number.isFinite(limitRaw) ? limitRaw : 100));
    const filtered = userId
      ? careerMatches.filter((m) => m.userId === userId)
      : careerMatches;
    res.json({ records: filtered.slice(0, limit), total: filtered.length });
  });

  app.get('/api/career/leaderboard', (_req, res) => {
    const byPlayer = new Map<
      string,
      {
        playerKey: string;
        playerName: string;
        playerTag?: string;
        matches: number;
        wins: number;
        losses: number;
        draws: number;
        kills: number;
        deaths: number;
        assists: number;
        shotsHit: number;
        headshots: number;
        totalDamage: number;
        agentCounts: Map<AgentId, number>;
        lastPlayedAt: number;
      }
    >();

    for (const r of careerMatches) {
      const key = getCareerPlayerKey(r);
      let agg = byPlayer.get(key);
      if (!agg) {
        agg = {
          playerKey: key,
          playerName: r.playerName || 'AGENT',
          playerTag: r.playerTag,
          matches: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          kills: 0,
          deaths: 0,
          assists: 0,
          shotsHit: 0,
          headshots: 0,
          totalDamage: 0,
          agentCounts: new Map(),
          lastPlayedAt: r.timestamp,
        };
        byPlayer.set(key, agg);
      }
      if (r.timestamp >= agg.lastPlayedAt) {
        agg.lastPlayedAt = r.timestamp;
        if (r.playerName) agg.playerName = r.playerName;
        if (r.playerTag) agg.playerTag = r.playerTag;
      }
      agg.matches += 1;
      if (r.result === 'victory') agg.wins += 1;
      else if (r.result === 'defeat') agg.losses += 1;
      else agg.draws += 1;
      agg.kills += r.kills;
      agg.deaths += r.deaths;
      agg.assists += r.assists;
      agg.shotsHit += r.shotsHit;
      agg.headshots += r.headshots;
      agg.totalDamage += r.damageDealt;
      agg.agentCounts.set(r.agentId, (agg.agentCounts.get(r.agentId) || 0) + 1);
    }

    const entries: LeaderboardEntry[] = Array.from(byPlayer.values())
      .map((agg) => {
        let topAgentId: AgentId = 'jett';
        let bestAgentCnt = -1;
        for (const [agId, cnt] of agg.agentCounts.entries()) {
          if (cnt > bestAgentCnt) {
            bestAgentCnt = cnt;
            topAgentId = agId;
          }
        }
        const kdRatio =
          agg.deaths > 0
            ? Math.round((agg.kills / agg.deaths) * 100) / 100
            : Math.round(agg.kills * 100) / 100;
        return {
          rank: 0,
          playerKey: agg.playerKey,
          playerName: agg.playerName,
          playerTag: agg.playerTag,
          matches: agg.matches,
          wins: agg.wins,
          losses: agg.losses,
          draws: agg.draws,
          winRatePct: agg.matches > 0 ? Math.round((agg.wins / agg.matches) * 1000) / 10 : 0,
          kills: agg.kills,
          deaths: agg.deaths,
          assists: agg.assists,
          kdRatio,
          headshotPct:
            agg.shotsHit > 0 ? Math.round((agg.headshots / agg.shotsHit) * 1000) / 10 : 0,
          avgDamage: agg.matches > 0 ? Math.round(agg.totalDamage / agg.matches) : 0,
          topAgentId,
          lastPlayedAt: agg.lastPlayedAt,
        };
      })
      .sort((a, b) => b.wins - a.wins || b.kdRatio - a.kdRatio || b.kills - a.kills)
      .slice(0, 50)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    res.json({ entries, totalMatches: careerMatches.length });
  });

  // =========================================================================
  // Persistent Friends & Real-Time Social Presence Store (.data/social.json)
  // =========================================================================
  interface StoredSocialUser {
    userId: string;
    name: string;
    tag: string;
    cardId?: string;
    friends: string[];
    lastSeen: number;
  }
  interface SocialDiskData {
    users: Record<string, StoredSocialUser>;
    requests: FriendRequest[];
  }
  interface SocialLiveSession {
    userId: string;
    sockets: Set<WebSocket>;
    status: SocialStatus;
    roomId?: string;
    mapId?: MapId;
    mode?: GameMode;
    pendingInvites: RoomInvite[];
  }

  const SOCIAL_DATA_DIR = path.join(__dirname, '.data');
  const SOCIAL_DATA_FILE = path.join(SOCIAL_DATA_DIR, 'social.json');
  const socialStore: SocialDiskData = { users: {}, requests: [] };
  const liveSessions = new Map<string, SocialLiveSession>();
  let socialSeq = 1;

  try {
    if (fs.existsSync(SOCIAL_DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SOCIAL_DATA_FILE, 'utf-8')) as Partial<SocialDiskData>;
      if (parsed.users && typeof parsed.users === 'object') socialStore.users = parsed.users;
      if (Array.isArray(parsed.requests)) socialStore.requests = parsed.requests;
    }
  } catch {
    // start with clean store if disk file is malformed
  }

  let saveSocialTimer: NodeJS.Timeout | null = null;
  function scheduleSaveSocialStore() {
    if (saveSocialTimer) return;
    saveSocialTimer = setTimeout(() => {
      saveSocialTimer = null;
      try {
        fs.mkdirSync(SOCIAL_DATA_DIR, { recursive: true });
        fs.writeFileSync(SOCIAL_DATA_FILE, JSON.stringify(socialStore, null, 2), 'utf-8');
      } catch {
        // ignore disk write error
      }
    }, 350);
  }

  function formatDisplayTag(u: StoredSocialUser): string {
    return `${u.name}#${u.tag}`;
  }

  function toSocialProfile(u: StoredSocialUser): SocialUserProfile {
    const sess = liveSessions.get(u.userId);
    const isOnline = Boolean(sess && sess.sockets.size > 0);
    return {
      userId: u.userId,
      name: u.name,
      tag: u.tag,
      displayTag: formatDisplayTag(u),
      status: isOnline ? sess!.status : 'offline',
      roomId: isOnline ? sess!.roomId : undefined,
      mapId: isOnline ? sess!.mapId : undefined,
      mode: isOnline ? sess!.mode : undefined,
      cardId: u.cardId,
      lastSeen: u.lastSeen,
    };
  }

  function sendSocialMsg(ws: WebSocket, msg: SocialServerMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  function buildSocialSnapshot(userId: string): SocialStateSnapshot | null {
    const meRecord = socialStore.users[userId];
    if (!meRecord) return null;

    const friendProfiles = meRecord.friends
      .map((fid) => socialStore.users[fid])
      .filter((u): u is StoredSocialUser => Boolean(u))
      .map(toSocialProfile)
      .sort((a, b) => {
        const rank = (s: SocialStatus) =>
          s === 'in_lobby' ? 0 : s === 'in_match' ? 1 : s === 'online' ? 2 : 3;
        return rank(a.status) - rank(b.status) || a.displayTag.localeCompare(b.displayTag);
      });

    const onlineUsers = Array.from(liveSessions.values())
      .filter((s) => s.sockets.size > 0 && s.userId !== userId)
      .map((s) => socialStore.users[s.userId])
      .filter((u): u is StoredSocialUser => Boolean(u))
      .map(toSocialProfile);

    const sess = liveSessions.get(userId);
    const now = Date.now();
    if (sess) {
      sess.pendingInvites = sess.pendingInvites.filter((inv) => now - inv.createdAt < 120_000);
    }

    return {
      me: toSocialProfile(meRecord),
      friends: friendProfiles,
      incomingRequests: socialStore.requests.filter((r) => r.toUserId === userId),
      outgoingRequests: socialStore.requests.filter((r) => r.fromUserId === userId),
      onlineUsers,
      pendingInvites: sess ? [...sess.pendingInvites] : [],
    };
  }

  function pushSocialState(userId: string) {
    const sess = liveSessions.get(userId);
    if (!sess || sess.sockets.size === 0) return;
    const snap = buildSocialSnapshot(userId);
    if (!snap) return;
    const payload = JSON.stringify({ type: 'social:state', state: snap } satisfies SocialServerMessage);
    for (const sock of sess.sockets) {
      if (sock.readyState === WebSocket.OPEN) sock.send(payload);
    }
  }

  function broadcastAllOnlineSocialStates() {
    for (const uid of liveSessions.keys()) {
      pushSocialState(uid);
    }
  }

  const DUPLICATE_USER_TAG_PAIR_ERROR =
    'このユーザーIDとタグの組み合わせはすでに登録されています';

  function normalizeSocialUserName(raw: unknown): string {
    return String(raw ?? '')
      .trim()
      .replace(/#/g, '')
      .slice(0, 16);
  }

  function normalizeSocialUserTag(raw: unknown): string {
    return String(raw ?? '')
      .trim()
      .replace(/^#/, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 4);
  }

  /**
   * 判定ルール（アプリ層チェック・DB/SQL変更なし）:
   * - ユーザーIDが同じでタグが違う場合 -> OK（false）
   * - タグが同じでユーザーIDが違う場合 -> OK（false）
   * - ユーザーIDとタグの「両方」が他ユーザーと完全一致する場合のみ -> NG（true）
   */
  function hasDuplicateUserIdTagPair(
    currentUserId: string,
    name: string,
    tag: string
  ): boolean {
    const targetName = normalizeSocialUserName(name).toLowerCase();
    const targetTag = normalizeSocialUserTag(tag);
    if (!targetName || !targetTag) return false;

    return Object.values(socialStore.users).some((u) => {
      if (u.userId === currentUserId) return false;
      const existingName = normalizeSocialUserName(u.name).toLowerCase();
      const existingTag = normalizeSocialUserTag(u.tag);
      return existingName === targetName && existingTag === targetTag;
    });
  }

  app.get('/api/social/profiles', (_req, res) => {
    const profiles = Object.values(socialStore.users).map((u) => ({
      userId: u.userId,
      name: u.name,
      tag: u.tag,
      displayTag: formatDisplayTag(u),
    }));
    res.json({ profiles });
  });

  app.post('/api/social/profile', (req, res) => {
    const body = (req.body || {}) as {
      userId?: unknown;
      name?: unknown;
      tag?: unknown;
    };
    const uid = String(body.userId ?? '').trim().slice(0, 48);
    if (!uid) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_USER_ID',
        message: 'ユーザー識別子が不正です',
      });
      return;
    }

    const cleanName = normalizeSocialUserName(body.name);
    const cleanTag = normalizeSocialUserTag(body.tag);
    if (cleanName.length < 2) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_NAME',
        message: 'ユーザーIDは2文字以上で入力してください',
      });
      return;
    }
    if (cleanTag.length < 2) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_TAG',
        message: 'タグは2〜4文字の英数字で入力してください',
      });
      return;
    }

    // 保存直前に既存データから「ユーザーID + タグ」完全一致ペアをチェック
    if (hasDuplicateUserIdTagPair(uid, cleanName, cleanTag)) {
      res.status(409).json({
        ok: false,
        code: 'DUPLICATE_USER_TAG_PAIR',
        message: DUPLICATE_USER_TAG_PAIR_ERROR,
      });
      return;
    }

    const existing = socialStore.users[uid];
    if (!existing) {
      socialStore.users[uid] = {
        userId: uid,
        name: cleanName,
        tag: cleanTag,
        friends: [],
        lastSeen: Date.now(),
      };
    } else {
      existing.name = cleanName;
      existing.tag = cleanTag;
      existing.lastSeen = Date.now();
    }

    const newDisplay = formatDisplayTag(socialStore.users[uid]);
    for (const r of socialStore.requests) {
      if (r.fromUserId === uid) r.fromDisplayTag = newDisplay;
      if (r.toUserId === uid) r.toDisplayTag = newDisplay;
    }
    if (accountSettingsStore[uid]) {
      accountSettingsStore[uid].displayTag = newDisplay;
      writeAccountSettingsDisk();
    }
    scheduleSaveSocialStore();
    broadcastAllOnlineSocialStates();

    res.json({
      ok: true,
      profile: {
        userId: uid,
        name: cleanName,
        tag: cleanTag,
        displayTag: newDisplay,
      },
    });
  });

  // =========================================================================
  // Persistent Per-Account Settings Store (.data/account_settings.json)
  // Stores crosshair, graphics, sensitivity, keybinds, audio, HUD per userId
  // =========================================================================
  const ACCOUNT_SETTINGS_DIR = path.join(__dirname, '.data');
  const ACCOUNT_SETTINGS_FILE = path.join(ACCOUNT_SETTINGS_DIR, 'account_settings.json');
  const accountSettingsStore: Record<string, AccountSettingsRecord> = Object.create(null);

  try {
    if (fs.existsSync(ACCOUNT_SETTINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ACCOUNT_SETTINGS_FILE, 'utf-8')) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [rawKey, rawVal] of Object.entries(parsed as Record<string, unknown>)) {
          const cleanId = sanitizeAccountUserId(rawKey);
          if (!cleanId || !rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) continue;
          const rec = rawVal as Partial<AccountSettingsRecord>;
          if (!rec.settings || typeof rec.settings !== 'object') continue;
          accountSettingsStore[cleanId] = {
            userId: cleanId,
            displayTag: normalizeAccountDisplayTag(rec.displayTag),
            settings: sanitizeGameSettings(rec.settings),
            updatedAt:
              typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt)
                ? rec.updatedAt
                : Date.now(),
          };
        }
      }
    }
  } catch (err) {
    console.warn('[account-settings] failed to load persisted settings, starting clean:', err);
  }

  function writeAccountSettingsDisk(): void {
    try {
      fs.mkdirSync(ACCOUNT_SETTINGS_DIR, { recursive: true });
      const tmpFile = `${ACCOUNT_SETTINGS_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(accountSettingsStore, null, 2), 'utf-8');
      fs.renameSync(tmpFile, ACCOUNT_SETTINGS_FILE);
    } catch (err) {
      console.warn('[account-settings] failed to write account_settings.json:', err);
    }
  }

  app.get('/api/account/settings', (req, res) => {
    const cleanUserId = sanitizeAccountUserId(req.query.userId);
    const cleanDisplayTag = normalizeAccountDisplayTag(req.query.displayTag);

    if (!cleanUserId && !cleanDisplayTag) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_USER_ID',
        message: '有効なユーザー識別子が必要です',
      });
      return;
    }

    let record: AccountSettingsRecord | null = cleanUserId
      ? accountSettingsStore[cleanUserId] ?? null
      : null;

    if (!record && cleanDisplayTag) {
      const targetLower = cleanDisplayTag.toLowerCase();
      let bestMatch: AccountSettingsRecord | null = null;
      for (const candidate of Object.values(accountSettingsStore)) {
        if (candidate.displayTag && candidate.displayTag.toLowerCase() === targetLower) {
          if (!bestMatch || candidate.updatedAt > bestMatch.updatedAt) {
            bestMatch = candidate;
          }
        }
      }
      record = bestMatch;
    }

    res.json({
      ok: true,
      found: Boolean(record),
      record,
    });
  });

  const handleUpsertAccountSettings = (req: express.Request, res: express.Response) => {
    const body = (req.body || {}) as {
      userId?: unknown;
      name?: unknown;
      tag?: unknown;
      displayTag?: unknown;
      settings?: unknown;
    };
    const cleanUserId = sanitizeAccountUserId(body.userId);
    if (!cleanUserId) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_USER_ID',
        message: '有効なユーザー識別子が必要です',
      });
      return;
    }
    if (!body.settings || typeof body.settings !== 'object' || Array.isArray(body.settings)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_SETTINGS',
        message: '設定データの形式が不正です',
      });
      return;
    }

    const socialUser = socialStore.users[cleanUserId];
    const resolvedDisplayTag =
      normalizeAccountDisplayTag(body.displayTag, body.name, body.tag) ||
      (socialUser ? formatDisplayTag(socialUser) : '') ||
      accountSettingsStore[cleanUserId]?.displayTag ||
      '';

    const record: AccountSettingsRecord = {
      userId: cleanUserId,
      displayTag: resolvedDisplayTag,
      settings: sanitizeGameSettings(body.settings),
      updatedAt: Date.now(),
    };

    accountSettingsStore[cleanUserId] = record;
    writeAccountSettingsDisk();

    res.json({
      ok: true,
      record,
    });
  };

  app.put('/api/account/settings', handleUpsertAccountSettings);
  app.post('/api/account/settings', handleUpsertAccountSettings);

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const socialWss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    const pathname = reqUrl.split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws-social') {
      socialWss.handleUpgrade(request, socket, head, (ws) => {
        socialWss.emit('connection', ws, request);
      });
    }
  });

  socialWss.on('connection', (ws) => {
    let authedUserId: string | null = null;

    ws.on('message', (raw) => {
      let msg: SocialClientMessage;
      try {
        msg = JSON.parse(String(raw)) as SocialClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'social:auth') {
        const uid = String(msg.userId || '').trim().slice(0, 48);
        if (!uid) return;
        const cleanName = normalizeSocialUserName(msg.name) || 'AGENT';
        const parsedTag = normalizeSocialUserTag(msg.tag);
        const cleanTag =
          parsedTag.length >= 2
            ? parsedTag
            : socialStore.users[uid]?.tag || String(Math.floor(1000 + Math.random() * 9000));

        const existing = socialStore.users[uid];
        const duplicatePair = hasDuplicateUserIdTagPair(uid, cleanName, cleanTag);

        if (duplicatePair) {
          sendSocialMsg(ws, {
            type: 'social:notice',
            tone: 'error',
            message: DUPLICATE_USER_TAG_PAIR_ERROR,
          });
          sendSocialMsg(ws, {
            type: 'social:profileResult',
            ok: false,
            message: DUPLICATE_USER_TAG_PAIR_ERROR,
          });
          if (existing) {
            authedUserId = uid;
            let sess = liveSessions.get(uid);
            if (!sess) {
              sess = {
                userId: uid,
                sockets: new Set(),
                status: 'online',
                pendingInvites: [],
              };
              liveSessions.set(uid, sess);
            }
            sess.sockets.add(ws);
            pushSocialState(uid);
          }
          return;
        }

        const cleanCardId =
          typeof msg.cardId === 'string' && msg.cardId.trim()
            ? msg.cardId.trim().slice(0, 64)
            : undefined;

        if (!existing) {
          socialStore.users[uid] = {
            userId: uid,
            name: cleanName,
            tag: cleanTag,
            cardId: cleanCardId,
            friends: [],
            lastSeen: Date.now(),
          };
        } else {
          existing.name = cleanName;
          existing.tag = cleanTag;
          if (cleanCardId) existing.cardId = cleanCardId;
          existing.lastSeen = Date.now();
        }
        // Keep displayTags on pending friend requests synced
        const newDisplay = formatDisplayTag(socialStore.users[uid]);
        for (const r of socialStore.requests) {
          if (r.fromUserId === uid) r.fromDisplayTag = newDisplay;
          if (r.toUserId === uid) r.toDisplayTag = newDisplay;
        }
        scheduleSaveSocialStore();

        authedUserId = uid;
        let sess = liveSessions.get(uid);
        if (!sess) {
          sess = {
            userId: uid,
            sockets: new Set(),
            status: 'online',
            pendingInvites: [],
          };
          liveSessions.set(uid, sess);
        }
        sess.sockets.add(ws);
        sendSocialMsg(ws, { type: 'social:profileResult', ok: true });
        broadcastAllOnlineSocialStates();
        return;
      }

      if (!authedUserId) return;
      const me = socialStore.users[authedUserId];
      if (!me) return;

      if (msg.type === 'social:presence') {
        const sess = liveSessions.get(authedUserId);
        if (!sess) return;
        sess.status = msg.status;
        sess.roomId = msg.roomId;
        sess.mapId = msg.mapId;
        sess.mode = msg.mode;
        if (typeof msg.cardId === 'string' && msg.cardId.trim()) {
          const nextCard = msg.cardId.trim().slice(0, 64);
          if (me.cardId !== nextCard) {
            me.cardId = nextCard;
            scheduleSaveSocialStore();
          }
        }
        me.lastSeen = Date.now();
        broadcastAllOnlineSocialStates();
      } else if (msg.type === 'social:friendRequest') {
        const query = String(msg.targetQuery || '').trim();
        if (!query) return;
        const lower = query.toLowerCase();
        const target = Object.values(socialStore.users).find((u) => {
          if (u.userId === me.userId) return false;
          if (u.userId === query) return true;
          if (formatDisplayTag(u).toLowerCase() === lower) return true;
          if (`#${u.tag}` === lower) return true;
          if (u.name.toLowerCase() === lower) return true;
          return false;
        });

        if (!target) {
          sendSocialMsg(ws, {
            type: 'social:notice',
            message: `プレイヤー「${query}」が見つかりません（名前#タグ で検索してください）`,
            tone: 'error',
          });
          return;
        }
        if (me.friends.includes(target.userId)) {
          sendSocialMsg(ws, {
            type: 'social:notice',
            message: `${formatDisplayTag(target)} は既にフレンドです`,
            tone: 'info',
          });
          return;
        }

        // If target already sent us a request, auto-accept!
        const reverseIdx = socialStore.requests.findIndex(
          (r) => r.fromUserId === target.userId && r.toUserId === me.userId
        );
        if (reverseIdx >= 0) {
          socialStore.requests.splice(reverseIdx, 1);
          if (!me.friends.includes(target.userId)) me.friends.push(target.userId);
          if (!target.friends.includes(me.userId)) target.friends.push(me.userId);
          scheduleSaveSocialStore();
          sendSocialMsg(ws, {
            type: 'social:notice',
            message: `${formatDisplayTag(target)} とフレンドになりました！`,
            tone: 'success',
          });
          pushSocialState(me.userId);
          pushSocialState(target.userId);
          return;
        }

        const dup = socialStore.requests.some(
          (r) => r.fromUserId === me.userId && r.toUserId === target.userId
        );
        if (dup) {
          sendSocialMsg(ws, {
            type: 'social:notice',
            message: `${formatDisplayTag(target)} へは既に申請済みです`,
            tone: 'info',
          });
          return;
        }

        socialStore.requests.push({
          id: `fr_${Date.now()}_${socialSeq++}`,
          fromUserId: me.userId,
          fromDisplayTag: formatDisplayTag(me),
          toUserId: target.userId,
          toDisplayTag: formatDisplayTag(target),
          createdAt: Date.now(),
        });
        scheduleSaveSocialStore();
        sendSocialMsg(ws, {
          type: 'social:notice',
          message: `${formatDisplayTag(target)} にフレンド申請を送りました`,
          tone: 'success',
        });
        pushSocialState(me.userId);
        pushSocialState(target.userId);
      } else if (msg.type === 'social:friendRespond') {
        const idx = socialStore.requests.findIndex(
          (r) => r.id === msg.requestId && r.toUserId === me.userId
        );
        if (idx < 0) return;
        const req = socialStore.requests[idx];
        socialStore.requests.splice(idx, 1);
        const fromUser = socialStore.users[req.fromUserId];
        if (msg.accept && fromUser) {
          if (!me.friends.includes(fromUser.userId)) me.friends.push(fromUser.userId);
          if (!fromUser.friends.includes(me.userId)) fromUser.friends.push(me.userId);
          sendSocialMsg(ws, {
            type: 'social:notice',
            message: `${formatDisplayTag(fromUser)} をフレンドに追加しました`,
            tone: 'success',
          });
        }
        scheduleSaveSocialStore();
        pushSocialState(me.userId);
        if (fromUser) pushSocialState(fromUser.userId);
      } else if (msg.type === 'social:friendRemove') {
        me.friends = me.friends.filter((id) => id !== msg.targetUserId);
        const other = socialStore.users[msg.targetUserId];
        if (other) {
          other.friends = other.friends.filter((id) => id !== me.userId);
        }
        scheduleSaveSocialStore();
        pushSocialState(me.userId);
        if (other) pushSocialState(other.userId);
      } else if (msg.type === 'social:invite') {
        const targetSess = liveSessions.get(msg.targetUserId);
        const targetUser = socialStore.users[msg.targetUserId];
        if (!targetSess || targetSess.sockets.size === 0 || !targetUser) {
          sendSocialMsg(ws, {
            type: 'social:notice',
            message: '相手が現在オフラインのため招待できません',
            tone: 'error',
          });
          return;
        }
        const invite: RoomInvite = {
          id: `inv_${Date.now()}_${socialSeq++}`,
          fromUserId: me.userId,
          fromDisplayTag: formatDisplayTag(me),
          roomId: String(msg.roomId || '').trim().toUpperCase().slice(0, 16),
          mode: msg.mode,
          mapId: msg.mapId,
          createdAt: Date.now(),
        };
        targetSess.pendingInvites = [
          invite,
          ...targetSess.pendingInvites.filter((i) => i.roomId !== invite.roomId),
        ].slice(0, 5);
        for (const sock of targetSess.sockets) {
          sendSocialMsg(sock, { type: 'social:inviteReceived', invite });
        }
        pushSocialState(msg.targetUserId);
        sendSocialMsg(ws, {
          type: 'social:notice',
          message: `${formatDisplayTag(targetUser)} をルーム ${invite.roomId} に招待しました`,
          tone: 'success',
        });
      } else if (msg.type === 'social:dismissInvite') {
        const sess = liveSessions.get(authedUserId);
        if (!sess) return;
        sess.pendingInvites = sess.pendingInvites.filter((i) => i.id !== msg.inviteId);
        pushSocialState(authedUserId);
      }
    });

    ws.on('close', () => {
      if (!authedUserId) return;
      const sess = liveSessions.get(authedUserId);
      if (!sess) return;
      sess.sockets.delete(ws);
      if (sess.sockets.size === 0) {
        sess.status = 'offline';
        sess.roomId = undefined;
        const u = socialStore.users[authedUserId];
        if (u) u.lastSeen = Date.now();
        liveSessions.delete(authedUserId);
        broadcastAllOnlineSocialStates();
      }
    });
  });

  wss.on('connection', (ws) => {
    const client: ClientConnection = {
      id: `p_${clientSeq++}`,
      ws,
      roomId: null,
    };

    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientToServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:join') {
        const cleanRoomId = (msg.roomId || 'ALPHA-01').trim().toUpperCase().slice(0, 16);
        let room = rooms.get(cleanRoomId);
        if (!room) {
          room = createRoom(
            cleanRoomId,
            client.id,
            msg.mode,
            msg.fillBots,
            msg.mapPref || 'random',
            msg.customConfig,
            msg.queueType,
            msg.isCompetitive
          );
        } else if (room.hostId === '__pending__') {
          room.hostId = client.id;
          if (msg.queueType) room.queueType = msg.queueType;
          if (typeof msg.isCompetitive === 'boolean') room.isCompetitive = msg.isCompetitive;
          if (msg.customConfig && room.phase === 'lobby') {
            room.customConfig = sanitizeCustomConfig(msg.customConfig, room.customConfig);
            room.mode = room.customConfig.mode;
            room.mapPref = room.customConfig.mapPref;
            room.mapId = pickMapForPref(room.mapPref);
            room.maxRoundsToWin = room.customConfig.maxRoundsToWin;
          } else if (msg.mapPref && room.phase === 'lobby') {
            room.mapPref = resolveMapPref(msg.mapPref);
            room.customConfig.mapPref = room.mapPref;
            room.mapId = pickMapForPref(room.mapPref);
          }
        }

        if (client.roomId && client.roomId !== cleanRoomId) {
          const prev = rooms.get(client.roomId);
          if (prev) {
            prev.clients.delete(client);
            prev.players.delete(client.id);
          }
        }

        client.roomId = cleanRoomId;
        room.clients.add(client);
        room.hasHadClients = true;

        const isLateJoinPlayer =
          msg.role === 'player' &&
          room.mode === 'tactical' &&
          (room.phase === 'combat' || room.phase === 'planted');

        const resolvedTeam: Team = (() => {
          if (msg.team !== 'random') return msg.team;
          const humansAtt = Array.from(room.players.values()).filter(
            (p) => p.role === 'player' && !p.isBot && p.team === 'attackers'
          ).length;
          const humansDef = Array.from(room.players.values()).filter(
            (p) => p.role === 'player' && !p.isBot && p.team === 'defenders'
          ).length;
          if (humansAtt < humansDef) return 'attackers';
          if (humansDef < humansAtt) return 'defenders';
          return Math.random() < 0.5 ? 'attackers' : 'defenders';
        })();

        const mapDef = getEffectiveMapNav(room.mapId);
        const spawnPos =
          room.mode === 'deathmatch'
            ? mapDef.deathmatchSpawns[0]
            : resolvedTeam === 'attackers'
            ? mapDef.attackerSpawns[1 % mapDef.attackerSpawns.length]
            : mapDef.defenderSpawns[1 % mapDef.defenderSpawns.length];

        // Pick non-duplicate default agent on that team
        const usedOnTeam = new Set<AgentId>();
        for (const existing of room.players.values()) {
          if (existing.role === 'player' && existing.team === resolvedTeam && !existing.isBot) {
            usedOnTeam.add(existing.agentId);
          }
        }
        const safeAgent = usedOnTeam.has(msg.agentId)
          ? pickUnusedAgentForTeam(usedOnTeam)
          : msg.agentId;

        const playerRecord: NetPlayerState = {
          id: client.id,
          name: (msg.name || `AGENT-${client.id}`).trim().slice(0, 14),
          role: msg.role,
          team: resolvedTeam,
          agentId: safeAgent,
          agentLocked: room.phase !== 'lobby' && room.phase !== 'agentSelect',
          isBot: false,
          alive: msg.role === 'player' && !isLateJoinPlayer,
          hp: 100,
          maxHp: 100,
          shield: room.mode === 'deathmatch' ? 50 : 0,
          credits: room.mode === 'deathmatch' ? 9000 : room.customConfig.startCredits,
          kills: 0,
          deaths: 0,
          assists: 0,
          x: spawnPos.x,
          y: spawnPos.y ?? 0,
          z: spawnPos.z,
          yaw: resolvedTeam === 'attackers' ? 0 : Math.PI,
          pitch: 0,
          crouching: false,
          walkPhase: 0,
          weaponId: room.mode === 'deathmatch' ? 'vandal' : 'classic',
          primaryWeapon: room.mode === 'deathmatch' ? 'vandal' : null,
          secondaryWeapon: 'classic',
          blindTimer: 0,
          reconTimer: 0,
        };

        room.players.set(client.id, playerRecord);
        if (room.phase !== 'lobby' && room.fillBots) {
          syncBotBackfill(room);
        }

        sendMsg(ws, {
          type: 'room:welcome',
          clientId: client.id,
          snapshot: buildSnapshot(room),
        });
        sendTeamPingsToClient(room, client);
        broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) }, client.id);
        return;
      }

      if (!client.roomId) return;
      const room = rooms.get(client.roomId);
      if (!room) return;
      const me = room.players.get(client.id);
      if (!me) return;

      if (msg.type === 'room:updateConfig' && room.hostId === client.id && room.phase === 'lobby') {
        if (msg.queueType) {
          room.queueType = msg.queueType;
          room.customConfig.queueType = msg.queueType;
        }
        if (typeof msg.isCompetitive === 'boolean') {
          room.isCompetitive = msg.isCompetitive;
          room.customConfig.isCompetitive = msg.isCompetitive;
        }
        if (msg.customConfig) {
          room.customConfig = sanitizeCustomConfig(msg.customConfig, room.customConfig);
        }
        if (msg.mode) {
          room.mode = msg.mode;
          room.customConfig.mode = msg.mode === 'deathmatch' ? 'deathmatch' : 'tactical';
        } else {
          room.mode = room.customConfig.mode;
        }
        if (typeof msg.fillBots === 'boolean') room.fillBots = msg.fillBots;
        if (msg.mapPref) {
          const resolvedPref = resolveMapPref(msg.mapPref);
          room.mapPref = resolvedPref;
          room.customConfig.mapPref = resolvedPref;
          room.mapId = pickMapForPref(resolvedPref);
        } else if (msg.customConfig?.mapPref) {
          room.mapPref = room.customConfig.mapPref;
          room.mapId = pickMapForPref(room.mapPref);
        }
        room.maxRoundsToWin = room.customConfig.maxRoundsToWin;
        broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
      } else if (msg.type === 'room:switchRole') {
        const prevTeam = me.team;
        me.role = msg.role;
        me.team = msg.team;
        me.agentId = msg.agentId;
        if (room.phase === 'lobby') {
          me.alive = msg.role === 'player';
        } else if (msg.role === 'spectator') {
          me.alive = false;
        }
        if (prevTeam !== me.team) {
          sendTeamPingsToClient(room, client);
        }
        broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
      } else if (msg.type === 'room:selectAgent' && room.phase === 'agentSelect') {
        if (me.role !== 'player') return;
        const takenByTeammate = Array.from(room.players.values()).some(
          (p) =>
            p.id !== me.id &&
            !p.isBot &&
            p.role === 'player' &&
            p.team === me.team &&
            p.agentLocked &&
            p.agentId === msg.agentId
        );
        if (takenByTeammate) {
          sendMsg(ws, {
            type: 'room:error',
            message: 'そのエージェントは既にチームメイトが確定しています',
          });
          return;
        }
        me.agentId = msg.agentId;
        me.agentLocked = Boolean(msg.lock);
        assignUniqueTeamAgents(room, false);

        const humanPlayers = Array.from(room.players.values()).filter(
          (p) => !p.isBot && p.role === 'player'
        );
        const allHumansLocked =
          humanPlayers.length > 0 && humanPlayers.every((p) => p.agentLocked);

        if (allHumansLocked) {
          // 1 player: 5-second countdown; Multiplayer (2+ players): 3-second confirmation after ALL players lock in
          const targetTimer = humanPlayers.length <= 1 ? 5 : 3;
          room.phaseTimer = Math.min(room.phaseTimer, targetTimer);
        }
        broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
      } else if (msg.type === 'room:startMatch' && room.hostId === client.id) {
        startMatchInRoom(room);
      } else if (msg.type === 'room:skipBuy' && room.phase === 'buy') {
        room.phaseTimer = 0.05;
      } else if (msg.type === 'player:move') {
        if (me.role !== 'player' || !me.alive) return;
        me.x = msg.x;
        me.y = msg.y;
        me.z = msg.z;
        me.yaw = msg.yaw;
        me.pitch = msg.pitch;
        me.crouching = msg.crouching;
        me.walkPhase = msg.walkPhase;
        me.weaponId = msg.weaponId;
      } else if (msg.type === 'player:buy') {
        if (me.role !== 'player') return;
        const unrestricted = Boolean(room.customConfig.unrestrictedBuy);
        if (room.mode === 'tactical' && room.phase !== 'buy' && !unrestricted) return;
        if (msg.kind === 'weapon') {
          const wId = msg.itemId as WeaponId;
          const wStat = WEAPON_TABLE[wId];
          if (!wStat) return;
          const cost = room.mode === 'deathmatch' || unrestricted ? 0 : wStat.cost;
          if (me.credits < cost) return;
          me.credits -= cost;
          if (wStat.slot === 1) {
            me.primaryWeapon = wId;
            me.weaponId = wId;
          } else if (wStat.slot === 2) {
            me.secondaryWeapon = wId;
            me.weaponId = wId;
          }
        } else if (msg.kind === 'shield') {
          const tier = msg.itemId === 'heavy' ? SHIELD_COST.heavy : SHIELD_COST.light;
          const cost = room.mode === 'deathmatch' || unrestricted ? 0 : tier.cost;
          if (me.shield >= tier.shield || me.credits < cost) return;
          me.credits -= cost;
          me.shield = tier.shield;
        }
        broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
      } else if (msg.type === 'player:shoot') {
        if (me.role !== 'player' || !me.alive) return;
        const wStat = WEAPON_TABLE[msg.weaponId];
        if (!wStat) return;

        let isHead = false;
        if (msg.hitTargetId) {
          const target = room.players.get(msg.hitTargetId);
          const canHitTeam =
            target &&
            target.id !== me.id &&
            (target.team !== me.team || Boolean(room.customConfig.friendlyFire));
          if (target && target.alive && target.role === 'player' && canHitTeam) {
            isHead = msg.hitZone === 'head';
            let dmg = isHead
              ? wStat.damageHead
              : msg.hitZone === 'limb'
              ? wStat.damageLeg
              : wStat.damageBody;
            if ((msg.distance || 0) > wStat.falloffStart) {
              dmg = Math.round(dmg * wStat.falloffMultiplier);
            }
            if (target.team === me.team) {
              dmg = Math.max(1, Math.round(dmg * 0.5));
            }
            applyServerDamage(room, me, target, dmg, isHead, msg.weaponId);
          }
        }

        broadcast(
          room,
          {
            type: 'combat:tracer',
            shooterId: me.id,
            weaponId: msg.weaponId,
            origin: msg.origin,
            endPoint: msg.endPoint,
            hitTargetId: msg.hitTargetId,
            headshot: isHead,
          },
          client.id
        );
      } else if (msg.type === 'player:ability') {
        if (me.role !== 'player' || !me.alive) return;
        if (msg.effect === 'recon' || msg.abilityId === 'recon_pulse') {
          for (const p of room.players.values()) {
            if (p.alive && p.role === 'player' && p.team !== me.team) {
              const d = Math.hypot(p.x - msg.pos.x, p.z - msg.pos.z);
              if (d < 42) p.reconTimer = 4.5;
            }
          }
        }
        broadcast(
          room,
          {
            type: 'ability:fx',
            casterId: me.id,
            casterTeam: me.team,
            casterName: me.name,
            abilityId: msg.abilityId,
            pos: msg.pos,
            dir: msg.dir,
            yaw: msg.yaw,
          },
          client.id
        );
      } else if (msg.type === 'spike:action') {
        if (me.role !== 'player' || !me.alive || room.mode !== 'tactical') return;
        if (msg.action === 'plant_complete' && room.phase === 'combat' && me.team === 'attackers') {
          room.spikeState = 'planted';
          room.spikeSite = msg.site || 'A';
          room.spikePos = { x: msg.pos.x, y: 0, z: msg.pos.z };
          room.spikeCarrierId = null;
          room.phase = 'planted';
          room.spikeFuseRemaining = 40;
          room.spikeHalfDefused = false;
          me.credits = Math.min(ECONOMY.maxCredits, me.credits + ECONOMY.plantReward);
          room.roundBanner = {
            title: 'SPIKE PLANTED',
            subtitle: `${room.spikeSite}サイトにスパイクが設置された`,
            tone: 'attackers',
          };
          room.roundBannerTimer = 2.6;
          broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
        } else if (
          msg.action === 'defuse_half' &&
          room.phase === 'planted' &&
          me.team === 'defenders'
        ) {
          room.spikeHalfDefused = true;
          broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
        } else if (
          msg.action === 'defuse_complete' &&
          room.phase === 'planted' &&
          me.team === 'defenders'
        ) {
          room.spikeState = 'defused';
          endRoomRound(room, 'defenders', `${me.name} がスパイクを解除`);
          broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
        } else if (
          msg.action === 'pickup' &&
          room.spikeState === 'dropped' &&
          me.team === 'attackers'
        ) {
          room.spikeState = 'carried';
          room.spikeCarrierId = me.id;
        }
      } else if (msg.type === 'chat:send') {
        let cleanText = String(msg.text || '').trim().slice(0, 140);
        if (!cleanText) return;
        let channel: 'all' | 'team' = msg.channel === 'team' ? 'team' : 'all';
        if (cleanText.startsWith('/all ')) {
          channel = 'all';
          cleanText = cleanText.slice(5).trim();
          if (!cleanText) return;
        }
        const chatMsg: ChatMessage = {
          id: `c_${chatSeq++}`,
          senderName: me.name,
          senderRole: me.role,
          senderTeam: me.role === 'player' ? me.team : undefined,
          channel: me.role === 'spectator' ? 'all' : channel,
          text: cleanText,
          timestamp: Date.now(),
        };
        if (chatMsg.channel === 'team' && me.role === 'player') {
          broadcastTeamChat(room, me.team, { type: 'chat:message', message: chatMsg });
        } else {
          broadcast(room, { type: 'chat:message', message: chatMsg });
        }
      } else if (msg.type === 'ping:create') {
        if (me.role !== 'player') return;
        const pingType: PingType = VALID_PING_TYPES.has(msg.pingType) ? msg.pingType : 'caution';
        const clampCoord = (v: unknown) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(-250, Math.min(250, v)) : 0;
        const now = Date.now();
        // Prune expired and enforce max 4 active pings per sender
        room.pings = room.pings.filter((p) => p.expiresAt > now);
        const senderPings = room.pings.filter((p) => p.senderId === me.id);
        if (senderPings.length >= 4) {
          const oldestId = senderPings[0].id;
          room.pings = room.pings.filter((p) => p.id !== oldestId);
        }
        const ping: TacticalPing = {
          id: `sping_${room.pingSeq++}_${now}`,
          type: pingType,
          x: clampCoord(msg.x),
          y: Math.max(-5, Math.min(40, clampCoord(msg.y))),
          z: clampCoord(msg.z),
          senderId: me.id,
          senderName: me.name,
          team: me.team,
          createdAt: now,
          expiresAt: now + 7500,
        };
        room.pings.push(ping);
        broadcastTeamPings(room, me.team);
      } else if (msg.type === 'ping:clear') {
        if (me.role !== 'player') return;
        const before = room.pings.length;
        room.pings = room.pings.filter((p) => p.senderId !== me.id);
        if (room.pings.length !== before) {
          broadcastTeamPings(room, me.team);
        }
      }
    });

    ws.on('close', () => {
      if (!client.roomId) return;
      const room = rooms.get(client.roomId);
      if (!room) return;
      const leavingPlayer = room.players.get(client.id);
      room.clients.delete(client);
      room.players.delete(client.id);

      if (room.clients.size === 0) {
        rooms.delete(client.roomId);
        return;
      }

      if (leavingPlayer && leavingPlayer.role === 'player') {
        const before = room.pings.length;
        room.pings = room.pings.filter((p) => p.senderId !== client.id);
        if (room.pings.length !== before) {
          broadcastTeamPings(room, leavingPlayer.team);
        }
      }

      if (room.hostId === client.id) {
        const nextClient = room.clients.values().next().value;
        if (nextClient) room.hostId = nextClient.id;
      }
      checkRoomRoundEnd(room);
      broadcast(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  let viteInstance: { close: () => Promise<void> } | null = null;
  if (!isProd) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    let viteMiddleware: express.RequestHandler | null = null;
    const viteReady = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            // Keep HMR disabled in middleware mode so Vite never binds a separate port 24678
            // or conflicts with the Express server's custom WebSocket upgrade handlers.
            hmr: false,
            watch: disableHmr
              ? null
              : {
                  ignored: ['**/public/**', '**/dist/**', '**/data/**', '**/.git/**'],
                },
          },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteInstance = vite;
        viteMiddleware = vite.middlewares;
        return vite;
      })
      .catch((err) => {
        console.error('Failed to initialize Vite middleware:', err);
        throw err;
      });

    app.use((req, res, next) => {
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
        return;
      }
      viteReady
        .then(() => {
          if (viteMiddleware) viteMiddleware(req, res, next);
          else next();
        })
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ONORANT server listening on http://0.0.0.0:${PORT}`);
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      wss.close();
      socialWss.close();
    } catch {
      // ignore ws close errors
    }
    const closeVite = viteInstance ? viteInstance.close().catch(() => {}) : Promise.resolve();
    server.close(() => {
      void closeVite.finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 2500).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap();
