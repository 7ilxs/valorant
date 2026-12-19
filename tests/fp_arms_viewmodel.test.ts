import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildWeaponViewModel } from '../src/game/models';

describe('VALORANT-style 1P Arms, Lowered Gun Seat, and Zero-Cutoff Knife Stance', () => {
  it('assigns distinct rifle, pistol, and knife 1P arm archetypes with both hands present on knife', () => {
    const rifleVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const pistolVm = buildWeaponViewModel('classic', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const knifeVm = buildWeaponViewModel('knife', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);

    assert.equal(rifleVm.group.userData.fpArmArchetype, 'rifle');
    assert.equal(pistolVm.group.userData.fpArmArchetype, 'pistol');
    assert.equal(knifeVm.group.userData.fpArmArchetype, 'knife');

    assert.ok(rifleVm.leftArmGroup, 'Rifle must have left handguard-cradling support arm');
    assert.ok(pistolVm.leftArmGroup, 'Pistol must have left two-handed support arm');
    assert.ok(knifeVm.leftArmGroup, 'Knife must have left open guard arm matching VALORANT stance');
  });

  it('extends rear forearm sleeves far behind camera near plane so knife swings never expose arm cutoffs', () => {
    const knifeVm = buildWeaponViewModel('knife', 'sage', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const rifleVm = buildWeaponViewModel('phantom', 'sova', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const pistolVm = buildWeaponViewModel('ghost', 'reyna', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);

    // At restPos.z = -0.42 and max forward knife thrust of -0.15m,
    // sleeve rear local Z >= +0.52 guarantees rearZ stays safely behind camera (worldZ >= -0.05 -> behind near=0.08)!
    for (const [label, vm] of [
      ['knife', knifeVm],
      ['rifle', rifleVm],
      ['pistol', pistolVm],
    ] as const) {
      const rightRearZ = vm.group.userData.rightSleeveRearZ as number;
      const leftRearZ = vm.group.userData.leftSleeveRearZ as number;
      assert.ok(
        rightRearZ >= 0.55,
        `${label} right sleeve rearZ (${rightRearZ.toFixed(3)}) must extend >= 0.55m behind grip`
      );
      assert.ok(
        leftRearZ >= 0.28,
        `${label} left sleeve rearZ (${leftRearZ.toFixed(3)}) must extend deep behind hand`
      );
    }

    // Specifically verify knife world rear sleeve stays behind camera even at peak heavy thrust (-0.147m Z)
    const knifeRightRearWorldZ = knifeVm.restPos[2] - 0.147 + (knifeVm.group.userData.rightSleeveRearZ as number);
    assert.ok(
      knifeRightRearWorldZ > -0.04,
      `Knife right sleeve rear must remain behind camera near plane at peak thrust (got z=${knifeRightRearWorldZ.toFixed(3)})`
    );
  });

  it('seats guns lower relative to hands so weapons sit snugly in the palms without floating', () => {
    const rifleVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);
    const pistolVm = buildWeaponViewModel('classic', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_arms', false);

    rifleVm.group.updateMatrixWorld(true);
    pistolVm.group.updateMatrixWorld(true);

    const rifleGunBox = new THREE.Box3().setFromObject(rifleVm.weaponBodyGroup);
    const rifleLeftBox = new THREE.Box3().setFromObject(rifleVm.leftArmGroup!);
    // Rifle receiver/handguard should vertically overlap or seat snugly into the left support hand
    assert.ok(
      rifleGunBox.min.y < rifleLeftBox.max.y,
      `Rifle weapon body minY (${rifleGunBox.min.y.toFixed(3)}) must seat into left hand maxY (${rifleLeftBox.max.y.toFixed(3)})`
    );

    const pistolGunBox = new THREE.Box3().setFromObject(pistolVm.weaponBodyGroup);
    const pistolRightBox = new THREE.Box3().setFromObject(pistolVm.rightArmGroup);
    assert.ok(
      pistolGunBox.min.y < pistolRightBox.max.y,
      `Pistol weapon body minY (${pistolGunBox.min.y.toFixed(3)}) must seat into right hand maxY (${pistolRightBox.max.y.toFixed(3)})`
    );
  });

  it('mounts actual active character 3D .vmesh arms with seamless rear sleeve extensions and low sightline poses matching reference images', async () => {
    const fs = await import('node:fs');
    const { parseVmeshBuffer } = await import('../src/game/vmeshLoader');

    const loadAgent = (slug: string) => {
      const b = fs.readFileSync(`public/models/agents/${slug}.vmesh`);
      return parseVmeshBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), true, slug)!;
    };
    const loadWeapon = (slug: string) => {
      const b = fs.readFileSync(`public/models/weapons/${slug}.vmesh`);
      return parseVmeshBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), false)!.fullGeometry;
    };

    const jettVmesh = loadAgent('jett');
    assert.ok(jettVmesh.rightArmGeometry && jettVmesh.leftArmGeometry, 'Jett real 3D arms must extract');
    assert.ok(
      (jettVmesh.rightArmGeometry.userData.sleeveRearZ as number) >= 0.78,
      'Real 3D right arm sleeve must seamlessly extend >= 0.78m behind grip'
    );
    assert.ok(
      (jettVmesh.leftArmGeometry.userData.sleeveRearZ as number) >= 0.78,
      'Real 3D left arm sleeve must seamlessly extend >= 0.78m behind grip'
    );

    const aspect = 16 / 9;
    const vFovDeg = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(70) / 2) / aspect));
    const cam = new THREE.PerspectiveCamera(vFovDeg, aspect, 0.02, 16);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();

    const measureTopSy = (vm: ReturnType<typeof buildWeaponViewModel>, wGeo: THREE.BufferGeometry, meshPos: number[], meshRot: number[], meshScale: number[]) => {
      vm.group.position.set(...vm.restPos);
      vm.group.rotation.set(...vm.restRot);
      const m = new THREE.Mesh(wGeo);
      m.position.set(meshPos[0], meshPos[1], meshPos[2]);
      m.rotation.set(meshRot[0], meshRot[1], meshRot[2]);
      m.scale.set(meshScale[0], meshScale[1], meshScale[2]);
      vm.weaponBodyGroup.add(m);
      vm.group.updateMatrixWorld(true);
      const pos = wGeo.getAttribute('position');
      const v = new THREE.Vector3();
      let minSy = 999;
      for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 800))) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (v.z < -0.02) {
          const p = v.clone().project(cam);
          const sy = (-p.y * 0.5 + 0.5) * 100;
          if (sy < minSy) minSy = sy;
        }
      }
      return minSy;
    };

    // Mount real 3D Jett arms on Vandal (Image 1), Classic (Image 2), and Knife (Image 3)
    const vandalVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_real', false);
    assert.equal(vandalVm.mountAgentArmVmesh?.(jettVmesh), true);
    assert.equal(vandalVm.hasRealAgentArms, true);
    assert.ok(vandalVm.rightArmGroup.getObjectByName('extractedAgentRightArm'));
    assert.ok(vandalVm.leftArmGroup?.getObjectByName('extractedAgentLeftArm'));
    const vandalTopSy = measureTopSy(vandalVm, loadWeapon('vandal'), [0, -0.036, -0.315], [0, 0, 0], [1, 1, 1]);
    assert.ok(vandalTopSy >= 54, `Vandal top must sit strictly below crosshair (got ${vandalTopSy.toFixed(1)}% from top)`);

    const classicVm = buildWeaponViewModel('classic', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_real', false);
    assert.equal(classicVm.mountAgentArmVmesh?.(jettVmesh), true);
    const classicTopSy = measureTopSy(classicVm, loadWeapon('classic'), [0, -0.044, -0.175], [0, 0, 0], [1.02, 1.02, 1.02]);
    assert.ok(classicTopSy >= 58, `Classic top must sit well below crosshair (got ${classicTopSy.toFixed(1)}% from top)`);

    const knifeVm = buildWeaponViewModel('knife', 'jett', undefined, undefined, undefined, 'standard', 'test_fp_real', false);
    assert.equal(knifeVm.mountAgentArmVmesh?.(jettVmesh), true);
    assert.ok(
      (knifeVm.group.userData.rightSleeveRearZ as number) >= 0.65,
      'Mounted real 3D knife right arm sleeve must extend far behind camera'
    );
    const knifeTopSy = measureTopSy(knifeVm, loadWeapon('knife'), [-0.046, -0.022, -0.128], [-0.30, 0.42, 1.18], [1.18, 1.18, 1.18]);
    assert.ok(knifeTopSy >= 62, `Knife blade must sit well below crosshair (got ${knifeTopSy.toFixed(1)}% from top)`);

    // Verify mounted arms use decoupled YXZ orientation with downward-angled elbows and authentic palm/knuckle rolls
    const knifeArmR = knifeVm.rightArmGroup.getObjectByName('extractedAgentRightArm') as THREE.Mesh;
    const knifeArmL = knifeVm.leftArmGroup?.getObjectByName('extractedAgentLeftArm') as THREE.Mesh;
    assert.equal(knifeArmR.rotation.order, 'YXZ');
    assert.equal(knifeArmL.rotation.order, 'YXZ');
    assert.ok(knifeArmR.rotation.x > 0 && knifeArmL.rotation.x > 0, 'Knife forearms must angle downward toward bottom screen corners');
    assert.ok(knifeArmR.rotation.z > 1.2, 'Knife right hand must roll knuckles upward over handle');
    assert.ok(knifeArmL.rotation.z < -1.1, 'Knife left guard hand must orient back-of-hand upward-left with thumb on inner-right');

    const vandalArmL = vandalVm.leftArmGroup?.getObjectByName('extractedAgentLeftArm') as THREE.Mesh;
    assert.equal(vandalArmL.rotation.order, 'YXZ');
    assert.ok(vandalArmL.rotation.x > 0 && vandalArmL.rotation.z > 0.6, 'Rifle left hand must cradle underside of handguard palm-up');

    // Verify rear sleeve extensions have smooth anatomical cross-sections with zero stretched protruding spikes
    for (const slug of ['jett', 'clove', 'sage']) {
      const agent = loadAgent(slug);
      for (const geo of [agent.rightArmGeometry, agent.leftArmGeometry]) {
        assert.ok(geo, `${slug} arm geometry must exist`);
        const pos = geo.getAttribute('position');
        let sumX = 0, sumY = 0, cnt = 0;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getZ(i) > 0.45) {
            sumX += pos.getX(i);
            sumY += pos.getY(i);
            cnt++;
          }
        }
        assert.ok(cnt >= 24, `${slug} must contain extended sleeve vertices`);
        const cx = sumX / cnt;
        const cy = sumY / cnt;
        let maxR = 0;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getZ(i) > 0.45) {
            const r = Math.hypot(pos.getX(i) - cx, pos.getY(i) - cy);
            if (r > maxR) maxR = r;
          }
        }
        assert.ok(maxR <= 0.085, `${slug} rear sleeve extension must stay smooth without stretched spikes (got maxR=${maxR.toFixed(3)})`);
      }
    }
  });

  it('suppresses automatic gun firing while holding LMB to steer/charge/control abilities until button release', async () => {
    const fs = await import('node:fs');
    const engineSrc = fs.readFileSync('src/game/engine.ts', 'utf8');
    assert.ok(
      engineSrc.includes('private suppressPrimaryFireUntilMouseUp = false;'),
      'GameEngine must track suppressPrimaryFireUntilMouseUp state'
    );
    assert.ok(
      engineSrc.includes('private hasActiveHoldFireAbilityControl(): boolean'),
      'GameEngine must detect active hold-to-steer/charge/channel ability controls'
    );
    assert.ok(
      engineSrc.includes('!this.suppressPrimaryFireUntilMouseUp') &&
        engineSrc.includes('!this.hasActiveHoldFireAbilityControl()'),
      'updatePlayerCombat auto-fire loop must block gun firing during hold-LMB skill control'
    );
  });

  it('centers ADS optic reticles and .vmesh sights onto screen crosshair (50%, 50%) in right- and left-hand viewmodels', async () => {
    const fs = await import('node:fs');
    const { parseVmeshBuffer } = await import('../src/game/vmeshLoader');
    const { buildChamberSkillViewModel } = await import('../src/game/systems/chamberWeaponModels');

    const aspect = 16 / 9;
    const vFovDeg = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(60) / 2) / aspect));
    const cam = new THREE.PerspectiveCamera(vFovDeg, aspect, 0.02, 16);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();

    const handRoot = new THREE.Group();
    cam.add(handRoot);

    const adsWeapons = ['vandal', 'phantom', 'bulldog', 'guardian', 'stinger', 'spectre', 'ares', 'odin'] as const;
    for (const wId of adsWeapons) {
      const slug = wId === 'ares' ? 'odin' : wId;
      const b = fs.readFileSync(`public/models/weapons/${slug}.vmesh`);
      const parsed = parseVmeshBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), false, wId)!;

      const vm = buildWeaponViewModel(wId, 'jett', undefined, undefined, undefined, 'standard', 'test_ads_align', false);
      vm.mountWeaponVmesh?.(parsed.fullGeometry);
      handRoot.add(vm.group);

      for (const handSign of [1, -1] as const) {
        handRoot.scale.set(handSign, 1, 1);
        vm.group.position.set(...vm.adsPos);
        vm.group.rotation.set(...vm.adsRot);
        cam.updateMatrixWorld(true);

        const opticObj = vm.weaponBodyGroup.getObjectByName('opticReticleGroup');
        assert.ok(opticObj, `${wId} must contain opticReticleGroup`);
        const worldPos = new THREE.Vector3();
        opticObj.getWorldPosition(worldPos);
        const ndc = worldPos.clone().project(cam);
        assert.ok(
          Math.abs(ndc.x) < 1e-4 && Math.abs(ndc.y) < 1e-4,
          `${wId} (handSign=${handSign}) ADS reticle must project to crosshair center (0,0), got (${ndc.x.toFixed(5)}, ${ndc.y.toFixed(5)})`
        );
      }

      handRoot.remove(vm.group);
    }

    // Also verify Chamber Headhunter holographic sight alignment
    const hhVm = buildChamberSkillViewModel('headhunter');
    handRoot.add(hhVm.group);
    handRoot.scale.set(1, 1, 1);
    hhVm.group.position.set(...hhVm.adsPos);
    hhVm.group.rotation.set(...hhVm.adsRot);
    cam.updateMatrixWorld(true);
    const hhSight = hhVm.weaponBodyGroup.getObjectByName('chamber_headhunter_ads_sight');
    assert.ok(hhSight, 'Headhunter must include unfolding 3D ADS sight');
    const hhPos = new THREE.Vector3();
    hhSight.getWorldPosition(hhPos);
    hhPos.y += 0.024; // reticleGroup offset inside chamber_headhunter_ads_sight
    const hhNdc = hhPos.clone().project(cam);
    assert.ok(
      Math.abs(hhNdc.x) < 1e-4 && Math.abs(hhNdc.y) < 1e-4,
      `Headhunter ADS reticle must project to crosshair center (0,0), got (${hhNdc.x.toFixed(5)}, ${hhNdc.y.toFixed(5)})`
    );
  });
});


