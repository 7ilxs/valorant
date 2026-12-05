import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AIMPRO_MAPS,
  AIMPRO_MAP_ID_SET,
  PLAYABLE_3D_GLB_MAP_IDS,
  getAimProMapEntry,
  resolveAimProMapId,
} from '../src/game/aimProMaps.ts';
import { WEAPONS } from '../src/game/constants.ts';
import { MAP_IDS } from '../src/game/mapsData.ts';
import { CROUCH_TRANSITION_SEC } from '../src/game/characterAnimator.ts';

describe('AimPro Maps Catalog & Gameplay Parity Constants', () => {
  it('registers all 9 AimPro maps and maps every AimPro internal codename cleanly', () => {
    assert.equal(AIMPRO_MAPS.length, 9);

    const expectedCodenamePairs: Array<[string, string]> = [
      ['ascent', 'ascent'],
      ['bonsai', 'split'],
      ['duality', 'bind'],
      ['triad', 'haven'],
      ['jam', 'lotus'],
      ['juliett', 'sunset'],
      ['infinity', 'abyss'],
      ['rook', 'corrode'],
      ['plummet', 'summit'],
    ];

    for (const [codename, expectedMapId] of expectedCodenamePairs) {
      assert.equal(resolveAimProMapId(codename), expectedMapId);
      assert.equal(resolveAimProMapId(expectedMapId), expectedMapId);
      assert.ok(AIMPRO_MAP_ID_SET.has(expectedMapId as any), `${expectedMapId} missing from AIMPRO_MAP_ID_SET`);
      assert.ok(MAP_IDS.includes(expectedMapId as any), `${expectedMapId} missing from MAP_IDS`);
      assert.ok(
        PLAYABLE_3D_GLB_MAP_IDS.has(expectedMapId),
        `${expectedMapId} missing from PLAYABLE_3D_GLB_MAP_IDS`
      );
      const entry = getAimProMapEntry(codename);
      assert.ok(entry, `missing AimProMapEntry for ${codename}`);
      assert.equal(entry.mapId, expectedMapId);
    }
  });

  it('includes all 13 tactical 3D maps in PLAYABLE_3D_GLB_MAP_IDS', () => {
    assert.equal(PLAYABLE_3D_GLB_MAP_IDS.size, 13);
    for (const id of ['icebox', 'breeze', 'fracture', 'pearl']) {
      assert.ok(PLAYABLE_3D_GLB_MAP_IDS.has(id), `${id} missing from PLAYABLE_3D_GLB_MAP_IDS`);
    }
  });

  it('matches AimPro melee equip timing and character crouch transition timing', () => {
    assert.equal(WEAPONS.knife.equipTime, 0.6);
    assert.equal(CROUCH_TRANSITION_SEC, 0.275);
  });
});
