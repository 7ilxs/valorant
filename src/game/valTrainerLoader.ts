import * as THREE from 'three';

export interface ValTrainerBoxDef {
  min: [number, number, number];
  max: [number, number, number];
  surf: 'floor' | 'wall' | 'trim' | 'cover' | 'elevated';
}

export interface ValTrainerEnemySpot {
  name: string;
  feet: [number, number, number];
  stance: 'stand' | 'crouch';
}

export interface ValTrainerSmokeSpot {
  name: string;
  center: [number, number, number];
}

export interface ValTrainerPalette {
  floor: string;
  wall: string;
  trim: string;
  cover: string;
  elevated: string;
  sky: string;
}

export interface ValTrainerMapData {
  key: string;
  map: string;
  name: string;
  drill: string;
  sourceFile: string;
  rawUrl: string;
  mirrored: boolean;
  startFeet: [number, number, number];
  startYaw: number;
  choke: [number, number, number];
  palette: ValTrainerPalette;
  boxes: ValTrainerBoxDef[];
  enemies: ValTrainerEnemySpot[];
  smokes: ValTrainerSmokeSpot[];
}

export interface ValTrainerMapCatalogEntry {
  key: string;
  map: string;
  labelJa: string;
  siteRoute: string;
  repoFile: string;
  rawUrl: string;
}

export const VALTRAINER_REPO_URL = 'https://github.com/idoraz1/ValTrainer';
export const VALTRAINER_RAW_BASE =
  'https://raw.githubusercontent.com/idoraz1/ValTrainer/main/ValTrainerGodot/src/Maps/';

export const VALTRAINER_MAP_CATALOG: ValTrainerMapCatalogEntry[] = [
  {
    key: 'haven',
    map: 'Haven',
    labelJa: 'ヘイヴン',
    siteRoute: 'C Long → C Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Haven.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Haven.cs`,
  },
  {
    key: 'split',
    map: 'Split',
    labelJa: 'スプリット',
    siteRoute: 'A Main → A Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Split.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Split.cs`,
  },
  {
    key: 'ascent',
    map: 'Ascent',
    labelJa: 'アセント',
    siteRoute: 'A Main → A Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Ascent.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Ascent.cs`,
  },
  {
    key: 'bind',
    map: 'Bind',
    labelJa: 'バインド',
    siteRoute: 'Hookah → B Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Bind.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Bind.cs`,
  },
  {
    key: 'breeze',
    map: 'Breeze',
    labelJa: 'ブリーズ',
    siteRoute: 'A Main → A Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Breeze.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Breeze.cs`,
  },
  {
    key: 'icebox',
    map: 'Icebox',
    labelJa: 'アイスボックス',
    siteRoute: 'B Main → B Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Icebox.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Icebox.cs`,
  },
  {
    key: 'lotus',
    map: 'Lotus',
    labelJa: 'ロータス',
    siteRoute: 'A Main → A Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Lotus.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Lotus.cs`,
  },
  {
    key: 'sunset',
    map: 'Sunset',
    labelJa: 'サンセット',
    siteRoute: 'A Main → A Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Sunset.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Sunset.cs`,
  },
  {
    key: 'abyss',
    map: 'Abyss',
    labelJa: 'アビス',
    siteRoute: 'B Main → B Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Abyss.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Abyss.cs`,
  },
  {
    key: 'corrode',
    map: 'Corrode',
    labelJa: 'コロード',
    siteRoute: 'B Main → B Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Corrode.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Corrode.cs`,
  },
  {
    key: 'summit',
    map: 'Summit',
    labelJa: 'サミット',
    siteRoute: 'B Main → B Site',
    repoFile: 'ValTrainerGodot/src/Maps/MapSpots.Summit.cs',
    rawUrl: `${VALTRAINER_RAW_BASE}MapSpots.Summit.cs`,
  },
];

let cachedLocalBundle: Map<string, ValTrainerMapData> | null = null;

/**
 * Parses a ValTrainer C# MapSpots.<Map>.cs source file directly in the browser.
 * Allows live loading from raw.githubusercontent.com with zero build step.
 */
export function parseValTrainerCsSource(
  entry: ValTrainerMapCatalogEntry,
  sourceText: string
): ValTrainerMapData {
  const isMirrored = /\}\s*\.Mirrored\(\s*\)/m.test(sourceText);

  const strProp = (key: string): string => {
    const m = sourceText.match(new RegExp(`${key}\\s*=\\s*"([^"]*)"`));
    return m ? m[1] : '';
  };
  const numProp = (key: string, fallback = 0): number => {
    const m = sourceText.match(new RegExp(`${key}\\s*=\\s*([-\\d.]+)f?`));
    return m ? parseFloat(m[1]) : fallback;
  };
  const vecProp = (key: string): [number, number, number] => {
    const m = sourceText.match(
      new RegExp(
        `${key}\\s*=\\s*V\\(\\s*([-\\d.]+)f?\\s*,\\s*([-\\d.]+)f?\\s*,\\s*([-\\d.]+)f?\\s*\\)`
      )
    );
    return m ? [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])] : [0, 0, 0];
  };

  const palMatch = sourceText.match(/Palette\s*=\s*new\s+MapPalette\(([\s\S]*?)\)\s*,/);
  const cols: Array<[number, number, number]> = [];
  if (palMatch) {
    const re = /C\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g;
    let cm: RegExpExecArray | null;
    while ((cm = re.exec(palMatch[1])) !== null) {
      cols.push([parseInt(cm[1], 10), parseInt(cm[2], 10), parseInt(cm[3], 10)]);
    }
  }
  const toHex = (rgb: [number, number, number] | undefined, def: string) =>
    rgb
      ? `#${rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`
      : def;

  const palette: ValTrainerPalette = {
    floor: toHex(cols[0], '#847e72'),
    wall: toHex(cols[1], '#e4dcca'),
    trim: toHex(cols[2], '#74422e'),
    cover: toHex(cols[3], '#b0aea4'),
    elevated: toHex(cols[4], '#928e86'),
    sky: toHex(cols[5], '#a0bcd4'),
  };

  const boxes: ValTrainerBoxDef[] = [];
  const boxRe =
    /B\(\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?(?:\s*,\s*Surf\.(\w+))?\s*\)/g;
  let bm: RegExpExecArray | null;
  while ((bm = boxRe.exec(sourceText)) !== null) {
    let x0 = parseFloat(bm[1]);
    const y0 = parseFloat(bm[2]);
    const z0 = parseFloat(bm[3]);
    let x1 = parseFloat(bm[4]);
    const y1 = parseFloat(bm[5]);
    const z1 = parseFloat(bm[6]);
    const rawSurf = (bm[7] || 'Wall').toLowerCase();
    const surf: ValTrainerBoxDef['surf'] =
      rawSurf === 'floor' ||
      rawSurf === 'wall' ||
      rawSurf === 'trim' ||
      rawSurf === 'cover' ||
      rawSurf === 'elevated'
        ? rawSurf
        : 'wall';
    if (isMirrored) {
      const nx0 = -x1;
      const nx1 = -x0;
      x0 = nx0;
      x1 = nx1;
    }
    boxes.push({
      min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)],
      max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)],
      surf,
    });
  }

  const enemies: ValTrainerEnemySpot[] = [];
  const enemyRe =
    /E\(\s*"([^"]+)"\s*,\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?(?:\s*,\s*Stance\.(\w+))?\s*\)/g;
  let em: RegExpExecArray | null;
  while ((em = enemyRe.exec(sourceText)) !== null) {
    let x = parseFloat(em[2]);
    const y = parseFloat(em[3]);
    const z = parseFloat(em[4]);
    if (isMirrored) x = -x;
    enemies.push({
      name: em[1],
      feet: [x, y, z],
      stance: (em[5] || 'Stand').toLowerCase() === 'crouch' ? 'crouch' : 'stand',
    });
  }

  const smokes: ValTrainerSmokeSpot[] = [];
  const smokeRe =
    /new\s+SmokeSpot\(\s*"([^"]+)"\s*,\s*V\(\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?\s*,\s*([-\d.]+)f?\s*\)\s*\)/g;
  let sm: RegExpExecArray | null;
  while ((sm = smokeRe.exec(sourceText)) !== null) {
    let x = parseFloat(sm[2]);
    const y = parseFloat(sm[3]);
    const z = parseFloat(sm[4]);
    if (isMirrored) x = -x;
    smokes.push({ name: sm[1], center: [x, y, z] });
  }

  let startFeet = vecProp('StartFeet');
  let startYaw = numProp('StartYaw', 0);
  let choke = vecProp('Choke');
  if (isMirrored) {
    startFeet = [-startFeet[0], startFeet[1], startFeet[2]];
    startYaw = -startYaw;
    choke = [-choke[0], choke[1], choke[2]];
  }

  return {
    key: strProp('Key') || entry.key,
    map: strProp('Map') || entry.map,
    name: strProp('Name') || entry.siteRoute,
    drill: strProp('Drill'),
    sourceFile: entry.repoFile,
    rawUrl: entry.rawUrl,
    mirrored: isMirrored,
    startFeet,
    startYaw,
    choke,
    palette,
    boxes,
    enemies,
    smokes,
  };
}

/**
 * Loads a ValTrainer map either live from raw.githubusercontent.com or from the local cached bundle.
 * If live GitHub fetch fails (CORS / offline / 404), surfaces the error clearly or falls back cleanly.
 */
export async function loadValTrainerMapData(
  mapKey: string,
  sourceMode: 'auto' | 'github' | 'local' = 'auto'
): Promise<{
  data: ValTrainerMapData;
  loadedFrom: 'github' | 'local';
  warning?: string;
}> {
  const entry =
    VALTRAINER_MAP_CATALOG.find((m) => m.key === mapKey) || VALTRAINER_MAP_CATALOG[0];

  const loadLocal = async (): Promise<ValTrainerMapData | null> => {
    if (!cachedLocalBundle) {
      const res = await fetch('/models/valtrainer/maps.json');
      if (!res.ok) return null;
      const json = (await res.json()) as { maps: ValTrainerMapData[] };
      cachedLocalBundle = new Map(json.maps.map((m) => [m.key, m]));
    }
    return cachedLocalBundle.get(entry.key) ?? null;
  };

  if (sourceMode === 'local') {
    const local = await loadLocal();
    if (local) return { data: local, loadedFrom: 'local' };
    throw new Error(`ローカルキャッシュ (/models/valtrainer/maps.json) に ${entry.map} が見つかりません`);
  }

  // Try live raw.githubusercontent.com fetch first when requested or in auto mode
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5500);
    const res = await fetch(entry.rawUrl, { mode: 'cors', signal: controller.signal });
    window.clearTimeout(timeoutId);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} (${res.statusText || 'Not Found'})`);
    }
    const text = await res.text();
    const parsed = parseValTrainerCsSource(entry, text);
    if (parsed.boxes.length === 0) {
      throw new Error('マップジオメトリ (Boxes) の解析結果が空でした');
    }
    return { data: parsed, loadedFrom: 'github' };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'CORS制限またはネットワークエラー';
    if (sourceMode === 'github') {
      throw new Error(
        `GitHub (${entry.rawUrl}) からの直接取得に失敗しました: ${reason}。ローカルの .glb / .obj / .fbx ファイルをドラッグ＆ドロップするか、ローカルキャッシュ切替を使用してください。`
      );
    }
    const local = await loadLocal();
    if (local) {
      return {
        data: local,
        loadedFrom: 'local',
        warning: `GitHub直接取得をスキップ (${reason}) → プロジェクト内キャッシュから ${entry.map} を読み込みました`,
      };
    }
    throw new Error(`マップ読み込みエラー: ${reason}`);
  }
}

// =============================================================================
// Procedural Surface Textures for Authentic VALORANT Architectural Look
// =============================================================================

function createArchitecturalSurfaceTexture(
  kind: ValTrainerBoxDef['surf'],
  baseHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const baseCol = new THREE.Color(baseHex);
  const r = Math.round(baseCol.r * 255);
  const g = Math.round(baseCol.g * 255);
  const b = Math.round(baseCol.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle architectural surface grain
  for (let i = 0; i < 900; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139 + Math.floor(i / 4)) % 256;
    const delta = ((i % 7) - 3) * 5;
    ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + delta))},${Math.max(
      0,
      Math.min(255, g + delta)
    )},${Math.max(0, Math.min(255, b + delta))},0.35)`;
    ctx.fillRect(x, y, 4, 4);
  }

  if (kind === 'floor') {
    // Tactile paving tiles / flagstones
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 2;
    for (let p = 0; p <= 256; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(256, p);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(3, 3, 250, 250);
  } else if (kind === 'wall') {
    // Architectural plaster / stonework courses + lower wainscoting band
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 200, 256, 56);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 2;
    for (let y = 32; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.moveTo(0, 198);
    ctx.lineTo(256, 198);
    ctx.stroke();
  } else if (kind === 'cover') {
    // Radianite crate panels with diagonal reinforcement & dark border
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 240);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 212, 212);
    // Subtle Radianite teal/gold accent stripe
    ctx.fillStyle = 'rgba(34,211,238,0.28)';
    ctx.fillRect(28, 118, 200, 20);
    ctx.strokeStyle = 'rgba(15,23,42,0.32)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(24, 24);
    ctx.lineTo(232, 232);
    ctx.moveTo(232, 24);
    ctx.lineTo(24, 232);
    ctx.stroke();
  } else if (kind === 'elevated') {
    // Raised platform concrete/slate grip deck
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    for (let p = 0; p <= 256; p += 32) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 256);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, 0, 256, 14);
  } else if (kind === 'trim') {
    // Timber / stone lintel / beam grain
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 2;
    for (let y = 16; y < 256; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export interface BuiltValTrainerScene {
  root: THREE.Group;
  tacticalOverlayGroup: THREE.Group;
  bounds: THREE.Box3;
  center: THREE.Vector3;
  size: THREE.Vector3;
  startPosition: THREE.Vector3;
  startYawRad: number;
  skyColor: THREE.Color;
  meshCount: number;
  triangleCount: number;
  dispose: () => void;
}

/**
 * Builds a complete, true-scale 3D Three.js map group from ValTrainer MapData,
 * complete with per-surface PBR materials, architectural trim edges, tactical callouts,
 * and bounding-box metadata for automatic camera & clip-plane calibration.
 */
export function buildValTrainerMapGroup(
  mapData: ValTrainerMapData,
  anisotropy = 8,
  includeTacticalOverlay = true
): BuiltValTrainerScene {
  const root = new THREE.Group();
  root.name = `valtrainer_map_${mapData.key}`;

  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const surfKeys: ValTrainerBoxDef['surf'][] = ['floor', 'wall', 'trim', 'cover', 'elevated'];
  const baseMatMap = new Map<ValTrainerBoxDef['surf'], THREE.MeshStandardMaterial>();
  const baseTexMap = new Map<ValTrainerBoxDef['surf'], THREE.CanvasTexture>();

  for (const sk of surfKeys) {
    const tex = createArchitecturalSurfaceTexture(sk, mapData.palette[sk], anisotropy);
    textures.push(tex);
    baseTexMap.set(sk, tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: sk === 'cover' ? 0.56 : sk === 'trim' ? 0.68 : sk === 'floor' ? 0.84 : 0.78,
      metalness: sk === 'cover' ? 0.24 : sk === 'trim' ? 0.14 : 0.04,
      envMapIntensity: 0.45,
    });
    materials.push(mat);
    baseMatMap.set(sk, mat);
  }

  let meshCount = 0;
  let triangleCount = 0;

  for (const b of mapData.boxes) {
    const w = Math.max(0.05, b.max[0] - b.min[0]);
    const h = Math.max(0.05, b.max[1] - b.min[1]);
    const d = Math.max(0.05, b.max[2] - b.min[2]);
    const cx = (b.min[0] + b.max[0]) * 0.5;
    const cy = (b.min[1] + b.max[1]) * 0.5;
    const cz = (b.min[2] + b.max[2]) * 0.5;

    // Subdivide boxes larger than 8m so every triangle stays well under DriveMapPhysics's 32-cell span guard
    const segX = Math.max(1, Math.min(20, Math.ceil(w / 8)));
    const segY = Math.max(1, Math.min(8, Math.ceil(h / 8)));
    const segZ = Math.max(1, Math.min(20, Math.ceil(d / 8)));
    const geo = new THREE.BoxGeometry(w, h, d, segX, segY, segZ);
    // World-scale UVs so wall bricks & floor flagstones never stretch across long walls
    const uvAttr = geo.attributes.uv;
    const normAttr = geo.attributes.normal;
    const tileMeters = b.surf === 'cover' ? 1.5 : 3.2;
    for (let i = 0; i < uvAttr.count; i++) {
      const nx = Math.abs(normAttr.getX(i));
      const ny = Math.abs(normAttr.getY(i));
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      if (ny > 0.5) {
        uvAttr.setXY(i, u * (w / tileMeters), v * (d / tileMeters));
      } else if (nx > 0.5) {
        uvAttr.setXY(i, u * (d / tileMeters), v * (h / tileMeters));
      } else {
        uvAttr.setXY(i, u * (w / tileMeters), v * (h / tileMeters));
      }
    }
    uvAttr.needsUpdate = true;
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, baseMatMap.get(b.surf)!);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = b.surf !== 'floor';
    mesh.receiveShadow = true;
    mesh.userData.surf = b.surf;
    root.add(mesh);
    meshCount++;
    triangleCount += geo.index ? Math.floor(geo.index.count / 3) : 12;
  }

  // Tactical Callout Overlay (only shown when explicitly requested; omitted in live FPS matches)
  const tacticalOverlayGroup = new THREE.Group();
  tacticalOverlayGroup.name = 'valtrainer_tactical_overlay';

  if (includeTacticalOverlay) {
    const enemyGeo = new THREE.CapsuleGeometry(0.28, 1.12, 6, 12);
    const enemyMat = new THREE.MeshStandardMaterial({
      color: 0xff4655,
      emissive: 0x991b1b,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.15,
    });
    const smokeGeo = new THREE.SphereGeometry(2.15, 20, 14);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      roughness: 0.9,
      depthWrite: false,
    });
    const spawnRingGeo = new THREE.RingGeometry(0.7, 1.05, 28);
    spawnRingGeo.rotateX(-Math.PI / 2);
    const spawnMat = new THREE.MeshBasicMaterial({
      color: 0x65e8cb,
      side: THREE.DoubleSide,
    });
    geometries.push(enemyGeo, smokeGeo, spawnRingGeo);
    materials.push(enemyMat, smokeMat, spawnMat);

    for (const e of mapData.enemies) {
      const hOffset = e.stance === 'crouch' ? 0.62 : 0.86;
      const m = new THREE.Mesh(enemyGeo, enemyMat);
      m.position.set(e.feet[0], e.feet[1] + hOffset, e.feet[2]);
      if (e.stance === 'crouch') m.scale.y = 0.72;
      m.castShadow = true;
      tacticalOverlayGroup.add(m);
    }

    for (const s of mapData.smokes) {
      const sm = new THREE.Mesh(smokeGeo, smokeMat);
      sm.position.set(s.center[0], s.center[1] + 1.85, s.center[2]);
      tacticalOverlayGroup.add(sm);
    }

    const spawnRing = new THREE.Mesh(spawnRingGeo, spawnMat);
    spawnRing.position.set(mapData.startFeet[0], mapData.startFeet[1] + 0.04, mapData.startFeet[2]);
    tacticalOverlayGroup.add(spawnRing);

    root.add(tacticalOverlayGroup);
  }

  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  bounds.getCenter(center);
  bounds.getSize(size);

  return {
    root,
    tacticalOverlayGroup,
    bounds,
    center,
    size,
    startPosition: new THREE.Vector3(
      mapData.startFeet[0],
      mapData.startFeet[1] + 1.65,
      mapData.startFeet[2]
    ),
    startYawRad: THREE.MathUtils.degToRad(mapData.startYaw),
    skyColor: new THREE.Color(mapData.palette.sky || '#a0bcd4'),
    meshCount,
    triangleCount,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/**
 * Loads a user-dropped local 3D map file (.glb, .gltf, .obj, .fbx),
 * automatically normalizes its scale so it spans ~60m (walkable VALORANT arena scale)
 * and grounds its bottom center at y = 0 so it never clips or disappears off-screen.
 */
export async function loadDroppedLocalMapFile(file: File): Promise<BuiltValTrainerScene> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const buffer = await file.arrayBuffer();
  let rawObject: THREE.Object3D;

  if (ext === 'glb' || ext === 'gltf') {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(buffer, '');
    rawObject = gltf.scene;
  } else if (ext === 'obj') {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    const loader = new OBJLoader();
    const text = new TextDecoder('utf-8').decode(buffer);
    rawObject = loader.parse(text);
  } else if (ext === 'fbx') {
    const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
    const loader = new FBXLoader();
    rawObject = loader.parse(buffer, '');
  } else {
    throw new Error(`未対応のファイル形式 (.${ext}) です。.glb / .gltf / .obj / .fbx に対応しています。`);
  }

  const root = new THREE.Group();
  root.name = `dropped_map_${file.name}`;
  root.add(rawObject);
  root.updateMatrixWorld(true);

  // Measure raw bounds and auto-scale to comfortable ~55m playable arena if tiny or gigantic
  const rawBox = new THREE.Box3().setFromObject(rawObject);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);
  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);

  if (maxDim < 8 || maxDim > 220) {
    const targetSpan = 58;
    const scaleFactor = targetSpan / maxDim;
    rawObject.scale.multiplyScalar(scaleFactor);
    rawObject.updateMatrixWorld(true);
  }

  const normBox = new THREE.Box3().setFromObject(rawObject);
  const normCenter = new THREE.Vector3();
  const normSize = new THREE.Vector3();
  normBox.getCenter(normCenter);
  normBox.getSize(normSize);

  // Center XZ at origin and ground min.y at 0
  rawObject.position.x -= normCenter.x;
  rawObject.position.z -= normCenter.z;
  rawObject.position.y -= normBox.min.y;
  rawObject.updateMatrixWorld(true);

  let meshCount = 0;
  let triangleCount = 0;
  const fallbackMat = new THREE.MeshStandardMaterial({
    color: 0xd8d4ca,
    roughness: 0.78,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });

  rawObject.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      meshCount++;
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.geometry) {
        if (!child.geometry.attributes.normal) {
          child.geometry.computeVertexNormals();
        }
        triangleCount += child.geometry.index
          ? Math.floor(child.geometry.index.count / 3)
          : Math.floor((child.geometry.attributes.position?.count || 0) / 3);
      }
      if (!child.material) {
        child.material = fallbackMat;
      } else {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            m.side = THREE.DoubleSide;
            if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
          }
        }
      }
    }
  });

  const finalBounds = new THREE.Box3().setFromObject(root);
  const finalCenter = new THREE.Vector3();
  const finalSize = new THREE.Vector3();
  finalBounds.getCenter(finalCenter);
  finalBounds.getSize(finalSize);

  const tacticalOverlayGroup = new THREE.Group();
  root.add(tacticalOverlayGroup);

  return {
    root,
    tacticalOverlayGroup,
    bounds: finalBounds,
    center: finalCenter,
    size: finalSize,
    startPosition: new THREE.Vector3(finalCenter.x, Math.max(1.65, finalBounds.min.y + 1.65), finalBounds.max.z * 0.45),
    startYawRad: 0,
    skyColor: new THREE.Color('#7fa3c4'),
    meshCount,
    triangleCount,
    dispose: () => {
      fallbackMat.dispose();
      rawObject.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && m !== fallbackMat) m.dispose();
          }
        }
      });
    },
  };
}
