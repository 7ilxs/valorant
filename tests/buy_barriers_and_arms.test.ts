import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

import {
  buildOfficialBuyBarriersGroup,
  compileOfficialBuyBarriers,
  isPointInsideTeamBuyTerritory,
  OFFICIAL_BUY_BARRIERS,
  officialUvToWorldXZ,
  resolveBuyBarrierCollision,
} from '../src/game/buyBarriers';
import {
  AbilityHolsterState,
  isWeaponHolsteredForAbility,
  resolveFirstPersonAbilityViewMode,
} from '../src/game/systems/abilityHolster';
import {
  buildValorantFirstPersonArms,
  FirstPersonArmArchetype,
} from '../src/game/systems/firstPersonArmModel';
import {
  buildAbilityHandsViewModel,
  buildAgentFirstPersonArmMaterials,
  isCustomSculptedFpArmAgent,
  updateAbilityHandsViewModelAnimation,
} from '../src/game/models';
import type { MapId } from '../src/game/types';

const ALL_OFFICIAL_MAPS: MapId[] = [
  'ascent',
  'bind',
  'haven',
  'split',
  'icebox',
  'breeze',
  'fracture',
  'pearl',
  'lotus',
  'sunset',
  'abyss',
];

function makeIdleHolsterState(overrides: Partial<AbilityHolsterState> = {}): AbilityHolsterState {
  return {
    chamberWeaponEquipped: null,
    jettKnivesEquipped: false,
    jettKnivesRemaining: 0,
    controlledDroneActive: false,
    cypherSpycamViewing: false,
    astraAstralForm: false,
    controllerMapActive: false,
    tejoMapActive: false,
    armedAbilityId: null,
    initiatorChargeActive: false,
    skyeRegrowthActive: false,
    smoke3dPlacementActive: false,
    omenShadowActive: false,
    reynaDismissTimer: 0,
    yoruDriftTimer: 0,
    cloveGhostTimer: 0,
    neonHighGearActive: false,
    neonOverdriveTimer: 0,
    sovaFuryTimer: 0,
    razeRocketEquipped: false,
    razeRocketTimer: 0,
    ...overrides,
  };
}

test('Ability weapon holstering hides guns for non-gun abilities but preserves Chamber & Jett weapons', () => {
  assert.equal(resolveFirstPersonAbilityViewMode(makeIdleHolsterState()), 'normal_weapon');
  assert.equal(isWeaponHolsteredForAbility(makeIdleHolsterState()), false);

  // Chamber Q (Headhunter) and X (Tour de Force) keep dedicated weapon equipped
  const chamberQ = makeIdleHolsterState({
    chamberWeaponEquipped: 'headhunter',
    armedAbilityId: 'chamber_q',
  });
  assert.equal(resolveFirstPersonAbilityViewMode(chamberQ), 'chamber_weapon');
  assert.equal(isWeaponHolsteredForAbility(chamberQ), false);

  const chamberX = makeIdleHolsterState({
    chamberWeaponEquipped: 'tour_de_force',
    armedAbilityId: 'chamber_x',
  });
  assert.equal(resolveFirstPersonAbilityViewMode(chamberX), 'chamber_weapon');
  assert.equal(isWeaponHolsteredForAbility(chamberX), false);

  // Jett X (Blade Storm) keeps kunai viewmodel equipped
  const jettX = makeIdleHolsterState({
    jettKnivesEquipped: true,
    jettKnivesRemaining: 5,
  });
  assert.equal(resolveFirstPersonAbilityViewMode(jettX), 'jett_knives');
  assert.equal(isWeaponHolsteredForAbility(jettX), false);

  // Non-gun armed abilities must holster the gun and switch to ability hands
  for (const abilityId of ['sage_c', 'sova_e', 'omen_q', 'brimstone_q', 'ube_e', 'ito_q', 'oishi_c']) {
    const armed = makeIdleHolsterState({ armedAbilityId: abilityId });
    assert.equal(resolveFirstPersonAbilityViewMode(armed), 'ability_hands', `expected ability_hands for ${abilityId}`);
    assert.equal(isWeaponHolsteredForAbility(armed), true);
  }

  // Channeling / placement modes holster gun into ability_hands
  assert.equal(
    resolveFirstPersonAbilityViewMode(makeIdleHolsterState({ smoke3dPlacementActive: true })),
    'ability_hands'
  );
  assert.equal(
    resolveFirstPersonAbilityViewMode(makeIdleHolsterState({ initiatorChargeActive: true })),
    'ability_hands'
  );
  assert.equal(
    resolveFirstPersonAbilityViewMode(makeIdleHolsterState({ neonHighGearActive: true })),
    'ability_hands'
  );
  assert.equal(
    resolveFirstPersonAbilityViewMode(makeIdleHolsterState({ sovaFuryTimer: 2.5 })),
    'ability_hands'
  );

  // Remote overlays hide viewmodel completely
  for (const overlay of [
    { controlledDroneActive: true },
    { cypherSpycamViewing: true },
    { astraAstralForm: true },
    { controllerMapActive: true },
    { tejoMapActive: true },
  ] as Array<Partial<AbilityHolsterState>>) {
    const state = makeIdleHolsterState(overlay);
    assert.equal(resolveFirstPersonAbilityViewMode(state), 'hidden_overlay');
    assert.equal(isWeaponHolsteredForAbility(state), true);
  }
});

test('Custom agents Ube, Shinpei (ito), and Yuri (oishi) have portrait-matched 1P arm models', () => {
  assert.equal(isCustomSculptedFpArmAgent('ube'), true);
  assert.equal(isCustomSculptedFpArmAgent('ito'), true);
  assert.equal(isCustomSculptedFpArmAgent('oishi'), true);
  assert.equal(isCustomSculptedFpArmAgent('jett'), false);
  assert.equal(isCustomSculptedFpArmAgent('chamber'), false);

  const ubeMats = buildAgentFirstPersonArmMaterials('ube');
  assert.equal(ubeMats.cuffStyle, 'dress_shirt');
  assert.equal(ubeMats.bareHands, true);
  assert.equal(ubeMats.suppressGauntletPlate, true);
  assert.equal(ubeMats.watchStyle, 'none');

  const itoMats = buildAgentFirstPersonArmMaterials('ito');
  assert.equal(itoMats.cuffStyle, 'rolled_shirt');
  assert.equal(itoMats.bareHands, true);
  assert.equal(itoMats.suppressGauntletPlate, true);
  assert.equal(itoMats.watchStyle, 'sport_black');
  assert.equal(itoMats.leftRingFingerRing, true);

  const oishiMats = buildAgentFirstPersonArmMaterials('oishi');
  assert.equal(oishiMats.cuffStyle, 'short_sleeve_bare');
  assert.equal(oishiMats.bareHands, false);
  assert.equal(oishiMats.fingerlessGloves, true);
  assert.equal(oishiMats.suppressGauntletPlate, true);
  assert.equal(oishiMats.watchStyle, 'smartwatch_cyan');

  const archetypes: FirstPersonArmArchetype[] = ['rifle', 'pistol', 'knife', 'ability'];
  for (const agentId of ['ube', 'ito', 'oishi'] as const) {
    const mats = buildAgentFirstPersonArmMaterials(agentId);
    for (const arch of archetypes) {
      const rig = buildValorantFirstPersonArms({
        archetype: arch,
        rightGripPos: [0.16, -0.05, 0.02],
        leftSupportPos: [-0.14, -0.05, -0.04],
        materials: mats,
      });
      assert.ok(rig.leftArmGroup, `${agentId} ${arch} left arm group should exist`);
      assert.ok(rig.leftArmGroup.children.length > 0, `${agentId} ${arch} left arm should have geometry`);
      assert.ok(rig.rightArmGroup.children.length > 0, `${agentId} ${arch} right arm should have geometry`);
      if (agentId === 'ito') {
        assert.ok(
          rig.leftArmGroup.getObjectByName('fp_watch_sport_black'),
          `ito ${arch} should wear black sports watch`
        );
      }
      if (agentId === 'oishi') {
        assert.ok(
          rig.leftArmGroup.getObjectByName('fp_watch_smartwatch_cyan'),
          `oishi ${arch} should wear cyan smartwatch`
        );
      }
    }

    const abilityVm = buildAbilityHandsViewModel(agentId);
    assert.ok(abilityVm.leftArmGroup && abilityVm.leftArmGroup.children.length > 0);
    assert.ok(abilityVm.rightArmGroup && abilityVm.rightArmGroup.children.length > 0);
    updateAbilityHandsViewModelAnimation(abilityVm, 0.016, 1.25, true);
    updateAbilityHandsViewModelAnimation(abilityVm, 0.016, 1.5, false);
  }
});

test('All 11 official maps have accurate VALORANT Buy-Phase barriers: Defenders reach all Sites, Attackers reach front entries with zero overlap', () => {
  for (const mapId of ALL_OFFICIAL_MAPS) {
    assert.ok(OFFICIAL_BUY_BARRIERS[mapId], `OFFICIAL_BUY_BARRIERS missing for ${mapId}`);

    const metaPath = path.join(process.cwd(), 'public', 'models', 'maps', `drive_${mapId}.meta.json`);
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

    const compiled = compileOfficialBuyBarriers(
      mapId,
      meta.officialPlayableMask,
      {
        attackers: meta.attackerSpawns,
        defenders: meta.defenderSpawns,
      },
      () => meta.bounds?.floorY ?? 0,
      meta.bounds?.floorY ?? 0
    );

    assert.ok(compiled, `compileOfficialBuyBarriers failed for ${mapId}`);
    assert.ok(compiled.defenderReachableGrid, `defenderReachableGrid missing for ${mapId}`);
    assert.ok(compiled.attackerReachableGrid, `attackerReachableGrid missing for ${mapId}`);

    // 1. Zero overlap between Defender and Attacker Buy-Phase territories
    let overlap = 0;
    for (let i = 0; i < compiled.defenderReachableGrid.length; i++) {
      if (compiled.defenderReachableGrid[i] && compiled.attackerReachableGrid[i]) {
        overlap++;
      }
    }
    assert.equal(overlap, 0, `${mapId}: Buy-Phase territories must have zero overlap`);

    // 2. Defenders can enter EVERY Spike Site (A, B, and C on Haven/Lotus) during Buy Phase;
    //    Attackers cannot reach any Spike Site during Buy Phase.
    for (const site of meta.sites) {
      assert.equal(
        isPointInsideTeamBuyTerritory(compiled, 'defenders', site.x, site.z),
        true,
        `${mapId}: Defenders must be able to enter Site ${site.id} during Buy Phase`
      );
      assert.equal(
        isPointInsideTeamBuyTerritory(compiled, 'attackers', site.x, site.z),
        false,
        `${mapId}: Attackers must NOT reach Site ${site.id} during Buy Phase`
      );
    }

    // 3. Attackers are NOT confined to a 14.5m spawn circle — they can advance to the front entry chokes
    const attOrigin = meta.attackerSpawns[0];
    let maxAttReachDist = 0;
    const { width, height } = meta.officialPlayableMask;
    for (let gy = 0; gy < height; gy++) {
      for (let gx = 0; gx < width; gx++) {
        if (!compiled.attackerReachableGrid[gy * width + gx]) continue;
        const w = officialUvToWorldXZ(meta.officialPlayableMask, (gx + 0.5) / width, (gy + 0.5) / height);
        const d = Math.hypot(w.x - attOrigin.x, w.z - attOrigin.z);
        if (d > maxAttReachDist) maxAttReachDist = d;
      }
    }
    assert.ok(
      maxAttReachDist > 18,
      `${mapId}: Attackers should be able to advance >18m toward entry chokes (got ${maxAttReachDist.toFixed(1)}m)`
    );

    // 4. 3D visual barrier group builds dedicated defender & attacker sub-groups
    const group = buildOfficialBuyBarriersGroup(compiled);
    const defGroup = group.children.find((c) => c.userData?.barrierTeam === 'defenders');
    const attGroup = group.children.find((c) => c.userData?.barrierTeam === 'attackers');
    assert.ok(defGroup && defGroup.children.length > 0, `${mapId}: defender visual barriers missing`);
    assert.ok(attGroup && attGroup.children.length > 0, `${mapId}: attacker visual barriers missing`);

    // 5. Collision & anti-tunneling check against a Defender barrier segment
    const seg = compiled.defenders[0];
    const midX = (seg.x1 + seg.x2) * 0.5;
    const midZ = (seg.z1 + seg.z2) * 0.5;
    const sx = seg.x2 - seg.x1;
    const sz = seg.z2 - seg.z1;
    const len = Math.hypot(sx, sz);
    const nx = -sz / len;
    const nz = sx / len;
    const prevX = midX + nx * 1.5;
    const prevZ = midZ + nz * 1.5;
    const pos = new THREE.Vector3(midX - nx * 1.5, 0, midZ - nz * 1.5);
    const vel = new THREE.Vector3(-nx * 5, 0, -nz * 5);
    const hit = resolveBuyBarrierCollision(pos, prevX, prevZ, 0.36, 'defenders', compiled, vel);
    assert.equal(hit, true, `${mapId}: crossing barrier segment must trigger collision`);
    // Player must stay on the prev side of the barrier plane
    const sideAfter = (pos.x - midX) * nx + (pos.z - midZ) * nz;
    assert.ok(sideAfter > 0.3, `${mapId}: anti-tunneling must keep player on prev side (sideAfter=${sideAfter.toFixed(3)})`);
  }
});
