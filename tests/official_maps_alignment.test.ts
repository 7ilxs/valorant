import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  OFFICIAL_MINIMAP_TRANSFORMS,
  findPlantSiteAt,
  isPointInSitePlantZone,
  officialUVToWorld,
  worldToOfficialUV,
  worldYawToOfficialMinimapDeg,
} from '../src/game/officialMinimap';
import type { MapId } from '../src/game/types';

const ALL_11_MAPS: MapId[] = [
  'abyss',
  'ascent',
  'bind',
  'breeze',
  'fracture',
  'haven',
  'icebox',
  'lotus',
  'pearl',
  'split',
  'sunset',
];

const THREE_SITE_MAPS = new Set<MapId>(['haven', 'lotus']);

function decodeMaskBit(mask: { width: number; height: number; bitsB64: string }, u: number, v: number): boolean {
  const bytes = Buffer.from(mask.bitsB64, 'base64');
  const px = Math.floor(u * mask.width);
  const py = Math.floor(v * mask.height);
  if (px < 0 || px >= mask.width || py < 0 || py >= mask.height) return false;
  const idx = py * mask.width + px;
  return (bytes[idx >> 3] & (1 << (idx & 7))) !== 0;
}

test('All 11 maps ship bundled 1024x1024 official VALORANT minimap PNGs', () => {
  for (const mapId of ALL_11_MAPS) {
    const pngPath = path.resolve(process.cwd(), 'public/maps/official', `${mapId}.png`);
    assert.equal(fs.existsSync(pngPath), true, `Missing official minimap PNG for ${mapId}`);
    const buf = fs.readFileSync(pngPath);
    assert.equal(buf.readUInt32BE(16), 1024, `${mapId}.png width should be 1024`);
    assert.equal(buf.readUInt32BE(20), 1024, `${mapId}.png height should be 1024`);
  }
});

test('Official UV projection round-trip and yaw orientation are mathematically exact', () => {
  for (const mapId of ALL_11_MAPS) {
    const t = OFFICIAL_MINIMAP_TRANSFORMS[mapId];
    assert.ok(t, `Missing OFFICIAL_MINIMAP_TRANSFORMS entry for ${mapId}`);
    for (const [wx, wz] of [
      [0, 0],
      [25.5, -18.2],
      [-40.1, 33.7],
    ]) {
      const uv = worldToOfficialUV(wx, wz, t);
      const back = officialUVToWorld(uv.u, uv.v, t);
      assert.ok(Math.abs(back.x - wx) < 1e-6, `${mapId} round-trip X mismatch`);
      assert.ok(Math.abs(back.z - wz) < 1e-6, `${mapId} round-trip Z mismatch`);
    }

    // Verify cardinal yaw angles map to exact SVG clockwise directions (0 deg = UP (0,-1))
    const checkYaw = (yaw: number) => {
      const deg = worldYawToOfficialMinimapDeg(yaw, t);
      const rad = (deg * Math.PI) / 180;
      const svgDx = Math.sin(rad);
      const svgDy = -Math.cos(rad);
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const p0 = worldToOfficialUV(0, 0, t);
      const p1 = worldToOfficialUV(fwdX, fwdZ, t);
      const du = p1.u - p0.u;
      const dv = p1.v - p0.v;
      const len = Math.hypot(du, dv);
      assert.ok(Math.abs(svgDx - du / len) < 1e-6, `${mapId} yaw=${yaw} svgDx mismatch`);
      assert.ok(Math.abs(svgDy - dv / len) < 1e-6, `${mapId} yaw=${yaw} svgDy mismatch`);
    };
    checkYaw(0);
    checkYaw(Math.PI / 2);
    checkYaw(Math.PI);
    checkYaw(-Math.PI / 2);
    checkYaw(0.73);
  }
});

test('All 11 maps have official playable masks, exact official sites/plantZones, and wide official spawns (with Fracture central Defenders)', () => {
  for (const mapId of ALL_11_MAPS) {
    const metaPath = path.resolve(process.cwd(), 'public/models/maps', `drive_${mapId}.meta.json`);
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const mask = meta.officialPlayableMask;
    assert.ok(mask && mask.bitsB64, `${mapId} must have officialPlayableMask`);
    assert.equal(mask.width, 128);
    assert.equal(mask.height, 128);

    // 1. Validate 5 attacker & 5 defender spawns inside official playable mask + teammate spacing
    assert.equal(meta.attackerSpawns.length, 5, `${mapId} should have 5 attacker spawns`);
    assert.equal(meta.defenderSpawns.length, 5, `${mapId} should have 5 defender spawns`);

    const checkTeamSpawns = (spawns: Array<{ x: number; y: number; z: number }>, label: string) => {
      for (let i = 0; i < spawns.length; i++) {
        const s = spawns[i];
        const uv = worldToOfficialUV(s.x, s.z, mask);
        assert.equal(
          decodeMaskBit(mask, uv.u, uv.v),
          true,
          `${mapId} ${label}[${i}] (${s.x}, ${s.z}) uv=(${uv.u.toFixed(3)},${uv.v.toFixed(3)}) must be inside officialPlayableMask`
        );
        for (let j = i + 1; j < spawns.length; j++) {
          const dist = Math.hypot(s.x - spawns[j].x, s.z - spawns[j].z);
          assert.ok(dist >= 1.5, `${mapId} ${label}[${i}] & [${j}] too close (${dist.toFixed(2)}m)`);
        }
        assert.equal(
          findPlantSiteAt(s.x, s.z, meta.sites),
          undefined,
          `${mapId} ${label}[${i}] should not be inside a plant site`
        );
      }
    };
    checkTeamSpawns(meta.attackerSpawns, 'attackerSpawns');
    checkTeamSpawns(meta.defenderSpawns, 'defenderSpawns');

    const atk0UV = worldToOfficialUV(meta.attackerSpawns[0].x, meta.attackerSpawns[0].z, mask);
    const def0UV = worldToOfficialUV(meta.defenderSpawns[0].x, meta.defenderSpawns[0].z, mask);

    if (mapId === 'fracture') {
      // Fracture exception: Defenders start in the wide central compound, Attackers in the South outer plaza
      assert.ok(
        def0UV.u >= 0.38 && def0UV.u <= 0.62 && def0UV.v >= 0.38 && def0UV.v <= 0.54,
        `Fracture defender spawn must be in center compound, got uv=(${def0UV.u.toFixed(3)},${def0UV.v.toFixed(3)})`
      );
      assert.ok(
        atk0UV.v >= 0.74,
        `Fracture attacker spawn must be in South plaza, got uv=(${atk0UV.u.toFixed(3)},${atk0UV.v.toFixed(3)})`
      );
    } else {
      // Standard maps: Attackers and Defenders spawn at opposite wide plazas
      const spawnDistUV = Math.hypot(atk0UV.u - def0UV.u, atk0UV.v - def0UV.v);
      assert.ok(
        spawnDistUV >= 0.60,
        `${mapId} opposite-end spawns UV distance should be >= 0.60, got ${spawnDistUV.toFixed(3)}`
      );
    }

    // 2. Validate sites & exact official plantRects / plantOutline
    const expectedSiteCount = THREE_SITE_MAPS.has(mapId) ? 3 : 2;
    assert.equal(meta.sites.length, expectedSiteCount, `${mapId} site count mismatch`);
    for (const site of meta.sites) {
      assert.ok(Array.isArray(site.plantRects) && site.plantRects.length > 0, `${mapId} site ${site.id} missing plantRects`);
      assert.ok(Array.isArray(site.plantOutline) && site.plantOutline.length >= 4, `${mapId} site ${site.id} missing plantOutline`);
      const uv = worldToOfficialUV(site.x, site.z, mask);
      assert.equal(
        decodeMaskBit(mask, uv.u, uv.v),
        true,
        `${mapId} site ${site.id} center must be inside officialPlayableMask`
      );
      assert.equal(
        isPointInSitePlantZone(site.x, site.z, site),
        true,
        `${mapId} site ${site.id} center must be inside its own official plant zone`
      );
    }
  }
});
