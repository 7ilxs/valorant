import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { AGENTS_DATA } from '../src/game/agentsData';
import { ABILITY_SPECS } from '../src/game/abilityCatalog';
import { buildAbilityWallModel, buildDeployableModel } from '../src/game/abilityModels';
import { CUSTOM_ABILITY_CONFIG, CustomAbilityManager } from '../src/game/customAbilities';

const KATAKANA_ONLY_RE = /^[ァ-ヶー・]+$/;

test('Yuri (oishi), Ube (ube), and Shinpei (ito) have strictly Katakana skill names and full Valorant economy metadata', () => {
  const customAgentIds = ['oishi', 'ube', 'ito'] as const;
  for (const agentId of customAgentIds) {
    const agent = AGENTS_DATA[agentId];
    assert.ok(agent, `Agent ${agentId} should exist`);
    assert.equal(agent.abilities.length, 4, `${agentId} should have 4 abilities`);

    for (const ab of agent.abilities) {
      assert.match(
        ab.nameJa,
        KATAKANA_ONLY_RE,
        `${agentId} ${ab.key} (${ab.id}) nameJa "${ab.nameJa}" must be Katakana only`
      );
      assert.ok(ABILITY_SPECS[ab.id], `ABILITY_SPECS should contain ${ab.id}`);
      if (ab.key === 'E') {
        assert.equal(ab.isSignature, true, `${agentId} E should be a signature ability`);
        assert.equal(ab.initialCharges, 1, `${agentId} E should start with 1 free charge`);
      } else if (ab.key === 'X') {
        assert.equal(ab.ultCost, agent.ultPoints, `${agentId} X ultCost should match agent ultPoints`);
      } else {
        assert.equal(typeof ab.creditCost, 'number', `${agentId} ${ab.key} should define creditCost`);
        assert.ok((ab.creditCost ?? 0) > 0, `${agentId} ${ab.key} creditCost should be positive`);
      }
    }
  }
});

test('All reworked custom 3D deployable, projectile, sonar, and wall models build composite meshes cleanly', () => {
  const deployableKinds = [
    'custom_bug_trap',
    'custom_system_recovery',
    'custom_happy_campus',
    'custom_tailwind_cheer',
    'custom_voice_sonar',
    'custom_live_broadcast',
    'custom_tpose_dome',
    'custom_solution_pitch',
    'custom_intimidating_smile',
  ] as const;

  for (const kind of deployableKinds) {
    const g = buildDeployableModel(kind, 0x38bdf8, 0x818cf8);
    let meshCount = 0;
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshCount++;
    });
    assert.ok(meshCount >= 3, `${kind} should be a composite multi-mesh model (got ${meshCount})`);
  }

  for (const wallKind of ['custom_firewall', 'custom_wide_block'] as const) {
    const g = buildAbilityWallModel(wallKind, 8, 3.2, 0.4, 0x22d3ee, 0x6366f1);
    let meshCount = 0;
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshCount++;
    });
    assert.ok(meshCount >= 6, `${wallKind} should be a detailed multi-part wall (got ${meshCount})`);
  }
});

test('Reworked CustomAbilityManager mechanics: Bug Trap EMP/destructibility, Firewall one-way block, Overdrive, T-Pose, Tailwind, Broadcast', () => {
  const scene = new THREE.Scene();
  const mgr = new CustomAbilityManager(scene);

  // 1. Destructible Bug Trap can be destroyed by enemy bullets
  mgr.spawnBugTrap(new THREE.Vector3(0, 0, -5), 'defenders');
  const trapShot1 = mgr.checkBulletAgainstBarriers(
    new THREE.Vector3(0, 0.16, 0),
    new THREE.Vector3(0, 0, -1),
    15,
    'attackers',
    40
  );
  assert.equal(trapShot1.blocked, true);
  assert.equal(trapShot1.destroyed, false);
  const trapShot2 = mgr.checkBulletAgainstBarriers(
    new THREE.Vector3(0, 0.16, 0),
    new THREE.Vector3(0, 0, -1),
    15,
    'attackers',
    40
  );
  assert.equal(trapShot2.blocked, true);
  assert.equal(trapShot2.destroyed, true);

  // 2. Bug Trap triggers EMP damage + slow + recon + vulnerable on enemy approach
  mgr.spawnBugTrap(new THREE.Vector3(10, 0, 0), 'defenders');
  const enemyActor = {
    id: 'bot_1',
    team: 'attackers' as const,
    alive: true,
    pos: new THREE.Vector3(11, 0, 0),
    hp: 100,
    maxHp: 100,
    reconTimer: 0,
    blindTimer: 0,
    slowTimer: 0,
    vulnerableTimer: 0,
  };
  let empDamage = 0;
  mgr.update(0.05, [enemyActor], new THREE.Vector3(50, 0, 50), 'defenders', {
    onBugTrapAlert: () => {},
    onSolutionFlash: () => {},
    onSonarPulse: () => {},
    onSmileImpact: () => {},
    onDamageActor: (_a, dmg) => {
      empDamage += dmg;
    },
  });
  assert.equal(empDamage, CUSTOM_ABILITY_CONFIG.oishi.bugTrap.damage);
  assert.ok(enemyActor.reconTimer >= 2.9);
  assert.ok((enemyActor.slowTimer ?? 0) >= 2.9);
  assert.ok((enemyActor.vulnerableTimer ?? 0) >= 2.9);

  // 3. Firewall lets ally bullets through, blocks enemy bullets
  mgr.spawnWall('firewall', new THREE.Vector3(0, 0, -8), 0, 'defenders');
  const allyShot = mgr.checkBulletAgainstBarriers(
    new THREE.Vector3(0, 1.4, 0),
    new THREE.Vector3(0, 0, -1),
    20,
    'defenders',
    40
  );
  assert.equal(allyShot.blocked, false);
  const enemyShot = mgr.checkBulletAgainstBarriers(
    new THREE.Vector3(0, 1.4, 0),
    new THREE.Vector3(0, 0, -1),
    20,
    'attackers',
    40
  );
  assert.equal(enemyShot.blocked, true);

  // 4. System Overdrive buffs allies & slows enemies
  mgr.spawnHappyCampus(new THREE.Vector3(20, 0, 20), 'defenders');
  const allyOverdrive = mgr.getEntityModifiers(new THREE.Vector3(22, 0, 20), 'defenders', true);
  assert.equal(allyOverdrive.debuffImmune, true);
  assert.ok(allyOverdrive.moveSpeedMult > 1.2);
  assert.ok(allyOverdrive.fireRateMult < 0.8);
  const enemyOverdrive = mgr.getEntityModifiers(new THREE.Vector3(22, 0, 20), 'attackers', false);
  assert.ok(enemyOverdrive.moveSpeedMult < 0.85);

  // 5. Absolute T-Pose disarms & slows enemies, buffs allies
  mgr.spawnAbsoluteTpose(new THREE.Vector3(-20, 0, -20), 'attackers');
  const enemyInDome = mgr.getEntityModifiers(new THREE.Vector3(-19, 0, -20), 'defenders', false);
  assert.equal(enemyInDome.disarmedToMelee, true);
  assert.ok(enemyInDome.moveSpeedMult < 0.9);
  const allyInDome = mgr.getEntityModifiers(new THREE.Vector3(-19, 0, -20), 'attackers', true);
  assert.equal(allyInDome.disarmedToMelee, false);
  assert.ok(allyInDome.moveSpeedMult > 1.15);
  assert.ok(allyInDome.fireRateMult < 0.9);

  // 6. Tailwind Boost enhances speed, fire rate, and reload inside tunnel
  mgr.spawnTailwindCheer(new THREE.Vector3(0, 0, 30), new THREE.Vector3(0, 0, -1), 'attackers');
  const tailwindMods = mgr.getEntityModifiers(new THREE.Vector3(0, 0, 24), 'attackers', true);
  assert.ok(tailwindMods.moveSpeedMult >= 1.35);
  assert.ok(tailwindMods.fireRateMult < 0.9);
  assert.ok(tailwindMods.reloadMult < 0.85);

  // 7. Live Broadcast jams minimap, masks audio, applies 1.45x vulnerable
  mgr.spawnLiveBroadcast(new THREE.Vector3(-30, 0, 30), 'attackers');
  const broadcastEnemy = mgr.getEntityModifiers(new THREE.Vector3(-28, 0, 30), 'defenders', false);
  assert.equal(broadcastEnemy.minimapJammed, true);
  assert.equal(broadcastEnemy.audioMasked, true);
  assert.equal(broadcastEnemy.incomingDamageMult, CUSTOM_ABILITY_CONFIG.ito.liveBroadcast.vulnerableMult);

  mgr.dispose();
});

test('Ube, Yuri, and Shinpei icons have clean alpha transparency in previously opaque background pockets', async () => {
  const { default: sharp } = await import('sharp');
  const checkTransparent = async (file: string, coords: Array<[number, number]>) => {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [x, y] of coords) {
      const alpha = data[(y * info.width + x) * 4 + 3];
      assert.equal(alpha, 0, `${file} pixel (${x},${y}) should be fully transparent (got alpha=${alpha})`);
    }
  };
  await checkTransparent('public/images/agents/ube_icon.png', [
    [180, 180],
    [191, 191],
    [169, 90],
  ]);
  await checkTransparent('public/images/agents/oishi_icon.png', [
    [158, 125],
    [171, 104],
    [24, 107],
  ]);
  await checkTransparent('public/images/agents/ito_icon.png', [
    [183, 84],
    [185, 100],
  ]);
});

test('computeMeshDequantTransform restores exact pre-quantization bounds for ube.glb and ito.glb frontal projection', async () => {
  const [{ NodeIO }, { ALL_EXTENSIONS }, { MeshoptDecoder }, { CUSTOM_GLB_AGENTS, computeMeshDequantTransform }] =
    await Promise.all([
      import('@gltf-transform/core'),
      import('@gltf-transform/extensions'),
      import('meshoptimizer'),
      import('../src/game/assetManager'),
    ]);
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

  for (const id of ['ube', 'ito'] as const) {
    const spec = CUSTOM_GLB_AGENTS[id];
    assert.ok(spec?.projCalib, `${id} should define projCalib`);
    const doc = await io.read(`public/models/agents/${id}.glb`);
    const node = doc.getRoot().listNodes()[0];
    const dummy = new THREE.Object3D();
    dummy.position.fromArray(node.getTranslation());
    dummy.quaternion.fromArray(node.getRotation());
    dummy.scale.fromArray(node.getScale());

    const dequant = computeMeshDequantTransform(dummy);
    const posAttr = node.getMesh()!.listPrimitives()[0].getAttribute('POSITION')!;
    let minZ = Infinity;
    const v = [0, 0, 0];
    for (let i = 0; i < posAttr.getCount(); i++) {
      posAttr.getElement(i, v);
      const oz = v[2] * dequant.scale.z + dequant.offset.z;
      if (oz < minZ) minZ = oz;
    }
    assert.ok(
      Math.abs(minZ - spec.projCalib.zmin) < 0.002,
      `${id} dequantized minZ (${minZ.toFixed(5)}) must match projCalib.zmin (${spec.projCalib.zmin})`
    );
  }
});

