import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import {
  AIMPRO_MAPS,
  AIMPRO_MAP_ID_SET,
  PLAYABLE_3D_GLB_MAP_IDS,
  getAimProMapEntry,
  resolveAimProMapId,
} from '../src/game/aimProMaps.ts';
import {
  WEAPONS,
  DEFAULT_SETTINGS,
  BULLET_IMPACT_STYLE_OPTIONS,
  HIT_EFFECT_MODE_OPTIONS,
  FLASH_SCREEN_MODE_OPTIONS,
  GUN_SOUND_PRESET_OPTIONS,
  KILL_SOUND_PRESET_OPTIONS,
  resolveEnemyHighlightHex,
} from '../src/game/constants.ts';
import { getWeaponMuzzleFlashProfile } from '../src/game/ballisticEffects.ts';
import { getFlashOverlayStyle } from '../src/components/ValorantArt.tsx';
import {
  decodeValorantCrosshairCode,
  encodeValorantCrosshairCode,
  parseAnyCrosshairCode,
  PRO_CROSSHAIR_PRESETS,
} from '../src/game/crosshairCodec.ts';
import { computeSensitivityTelemetry } from '../src/game/sensitivityCalc.ts';
import {
  AimTrajectoryRecorder,
  analyzeFlickTrajectory,
  MAX_TRAJECTORY_SEGMENTS,
} from '../src/game/aimTrajectory.ts';
import {
  audioEngine,
  shouldEmitActorFootstep,
  SPRINT_FOOTSTEP_SPEED_THRESHOLD,
} from '../src/game/audio.ts';
import { MAP_IDS } from '../src/game/mapsData.ts';
import {
  CROUCH_TRANSITION_SEC,
  CharacterAnimationController,
} from '../src/game/characterAnimator.ts';
import { DeathMarkerManager } from '../src/game/deathMarkers.ts';
import { AimProSpring2D } from '../src/game/aimProPhysics.ts';
import { PracticeRangeController } from '../src/game/practiceRange.ts';
import { sanitizeGameSettings } from '../src/game/settingsSanitizer.ts';
import {
  AIMPRO_HEAD_LEVEL_HEIGHT_M,
  AIMPRO_VISUAL_GUIDE_UNIFORMS,
  buildTacticalVisualGuides3D,
  getValorantLightingSpec,
  setAimProVisualGuides,
} from '../src/game/mapVisualUpgrade.ts';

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

describe('Phase 1: Map Lighting Balance & Tactical Visual Guides', () => {
  it('sanitizes headLevelGuideLines and groundGridOverlay in GameSettings cleanly', () => {
    assert.equal(DEFAULT_SETTINGS.headLevelGuideLines, false);
    assert.equal(DEFAULT_SETTINGS.groundGridOverlay, false);

    const enabled = sanitizeGameSettings({
      headLevelGuideLines: true,
      groundGridOverlay: true,
    });
    assert.equal(enabled.headLevelGuideLines, true);
    assert.equal(enabled.groundGridOverlay, true);

    const fallback = sanitizeGameSettings({
      headLevelGuideLines: 'invalid' as any,
      groundGridOverlay: 123 as any,
    });
    assert.equal(fallback.headLevelGuideLines, false);
    assert.equal(fallback.groundGridOverlay, false);
  });

  it('updates shared shader uniforms and builds disposable non-collidable 3D visual guides', () => {
    setAimProVisualGuides({ headLevelGuideLines: true, groundGridOverlay: true, floorY: 1.25 });
    assert.equal(AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpHeadLineEnabled.value, 1.0);
    assert.equal(AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpGroundGridEnabled.value, 1.0);
    assert.equal(AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpFloorY.value, 1.25);
    assert.equal(AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpHeadLineOffset.value, AIMPRO_HEAD_LEVEL_HEIGHT_M);

    const guides = buildTacticalVisualGuides3D(
      [
        { minX: -5, maxX: 5, minY: 0, maxY: 4.2, minZ: -10, maxZ: -9, surf: 'wall' },
        { minX: 2, maxX: 4, minY: 0, maxY: 2.0, minZ: -4, maxZ: -2, surf: 'cover' },
      ],
      { minX: -12, maxX: 12, minZ: -12, maxZ: 12, floorY: 0 }
    );
    assert.equal(guides.group.userData.__isCollidable, false);
    assert.equal(guides.headLineGroup.visible, false);
    assert.equal(guides.groundGridGroup.visible, false);
    assert.ok(guides.headLineGroup.children.length > 0);
    assert.ok(guides.groundGridGroup.children.length >= 2);

    guides.setVisibility(true, true);
    assert.equal(guides.headLineGroup.visible, true);
    assert.equal(guides.groundGridGroup.visible, true);
    guides.dispose();

    setAimProVisualGuides({ headLevelGuideLines: false, groundGridOverlay: false, floorY: 0 });
    assert.equal(AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpHeadLineEnabled.value, 0.0);
    assert.equal(AIMPRO_VISUAL_GUIDE_UNIFORMS.uRpGroundGridEnabled.value, 0.0);
  });

  it('provides enemy-contrast balanced lighting and distance fog for all 13 maps', () => {
    for (const mapId of MAP_IDS) {
      const spec = getValorantLightingSpec(mapId);
      assert.ok(spec.hemiIntensity >= 0.78 && spec.hemiIntensity <= 0.92, `${mapId} hemiIntensity`);
      assert.ok(spec.sunIntensity >= 1.6 && spec.sunIntensity <= 2.05, `${mapId} sunIntensity`);
      assert.ok(spec.fogDensity >= 0.0034 && spec.fogDensity <= 0.0055, `${mapId} fogDensity`);
      assert.ok(spec.exposure >= 0.98 && spec.exposure <= 1.08, `${mapId} exposure`);
    }
  });
});

describe('Phase 2: Enemy Edge Glow, Animation HitZone Sync, Practice Bot Behaviors & Death Markers', () => {
  it('sanitizes granular Enemy Edge Glow and hit/death feedback settings cleanly', () => {
    const clean = sanitizeGameSettings({
      enemyHighlightEnabled: false,
      enemyHighlightColor: 'custom',
      enemyHighlightCustomHex: '#00ffaa',
      enemyHighlightWidth: 99,
      enemyHighlightIntensity: -5,
      enemyHighlightWidenAtDistance: false,
      hitFlashEnabled: false,
      deathMarkerEnabled: false,
    });
    assert.equal(clean.enemyHighlightEnabled, false);
    assert.equal(clean.enemyHighlightColor, 'custom');
    assert.equal(clean.enemyHighlightCustomHex, '#00FFAA');
    assert.equal(clean.enemyHighlightWidth, 2.2);
    assert.equal(clean.enemyHighlightIntensity, 0.2);
    assert.equal(clean.enemyHighlightWidenAtDistance, false);
    assert.equal(clean.hitFlashEnabled, false);
    assert.equal(clean.deathMarkerEnabled, false);

    assert.equal(resolveEnemyHighlightHex('magenta'), '#ff2ae6');
    assert.equal(resolveEnemyHighlightHex('custom', '#12ab34'), '#12AB34');
    assert.equal(resolveEnemyHighlightHex('custom', 'not-hex'), '#FF2A55');
  });

  it('supports Strafe Shooting, Corner Peek, and Random Crouch in PracticeRangeController', () => {
    const ctrl = new PracticeRangeController();
    assert.equal(ctrl.getConfig().randomCrouch, false);

    const cfg1 = ctrl.updateConfig({ botMotion: 'strafe_shoot', randomCrouch: true });
    assert.equal(cfg1.botMotion, 'strafe_shoot');
    assert.equal(cfg1.randomCrouch, true);
    assert.ok(cfg1.botSpeed >= 2.8);

    const cfg2 = ctrl.updateConfig({ botMotion: 'corner_peek' });
    assert.equal(cfg2.botMotion, 'corner_peek');
    ctrl.registerTargetSpawn('practice_0', 4, -12);
    const slot = ctrl.getSlot('practice_0');
    assert.ok(slot);
    assert.equal(slot.behaviorPhase, 'corner_hide');
    assert.equal(slot.cornerCoverX, 4);
    assert.equal(slot.cornerCoverZ, -12);
    assert.ok(slot.crouchTimer > 0);
  });

  it('computes ADS head tilt and accurate crouched head/torso local sync in CharacterAnimationController', () => {
    const ctrl = new CharacterAnimationController();

    const standRes = ctrl.update({
      walkPhase: 0,
      speedRatio: 0,
      localMoveX: 0,
      localMoveZ: -1,
      idleTime: 0,
      dt: 0.2,
      isCrouching: false,
      isAiming: true,
      weaponCategory: 'rifle',
    });
    const standHeadY = standRes.headCenterLocal.y;
    assert.ok(standRes.smoothAdsWeight > 0.5);
    assert.ok(standRes.headTiltZ < -0.02);
    assert.ok(standHeadY > 1.5);

    // Advance crouch smoothly to full crouch
    let crouchRes = standRes;
    for (let i = 0; i < 20; i++) {
      crouchRes = ctrl.update({
        walkPhase: 0,
        speedRatio: 0,
        localMoveX: 0,
        localMoveZ: -1,
        idleTime: i * 0.05,
        dt: 0.05,
        isCrouching: true,
        isAiming: true,
        weaponCategory: 'rifle',
      });
    }
    const crouchHeadY = crouchRes.headCenterLocal.y;
    assert.ok(crouchRes.smoothCrouchWeight > 0.9);
    assert.ok(
      standHeadY - crouchHeadY > 0.35,
      `Crouched head hitZone center must drop cleanly with crouch posture (stand=${standHeadY}, crouch=${crouchHeadY})`
    );
    ctrl.dispose();
  });

  it('spawns ground dog-tag & light pillar after 2.0s and cleans up cleanly on respawn/reset/dispose', () => {
    const scene = new THREE.Scene();
    const mgr = new DeathMarkerManager(scene, true);

    mgr.scheduleMarker('bot_1', { x: 3, y: 0, z: -5 }, '#ff2ae6', 2.0);
    assert.equal(mgr.getPendingCount(), 1);
    assert.equal(mgr.getActiveCount(), 0);

    // Advance 1.5s across 15 realistic 100ms frames — still pending
    for (let i = 0; i < 15; i++) mgr.update(0.1);
    assert.equal(mgr.getPendingCount(), 1);
    assert.equal(mgr.getActiveCount(), 0);

    // Advance another 0.6s (2.1s total) — marker spawns!
    for (let i = 0; i < 6; i++) mgr.update(0.1);
    assert.equal(mgr.getPendingCount(), 0);
    assert.equal(mgr.getActiveCount(), 1);
    assert.equal(scene.children.length, 1);

    // Respawn cleans up the actor's marker
    mgr.removeForActor('bot_1');
    assert.equal(mgr.getActiveCount(), 0);
    assert.equal(scene.children.length, 0);

    // Round reset / disable cleans everything
    mgr.scheduleMarker('bot_2', { x: -2, y: 0, z: 4 }, '#facc15', 0.1);
    for (let i = 0; i < 3; i++) mgr.update(0.05);
    assert.equal(mgr.getActiveCount(), 1);
    mgr.setEnabled(false);
    assert.equal(mgr.getActiveCount(), 0);
    assert.equal(scene.children.length, 0);

    mgr.dispose();
  });
});

describe('Phase 3: First-Person ViewModel Settings, Weapon Motion Spring & Practice No Recoil', () => {
  it('sanitizes viewModelFov (60..85, default 70), viewModelHand (right/left), and viewModelVisible', () => {
    assert.equal(DEFAULT_SETTINGS.viewModelFov, 70);
    assert.equal(DEFAULT_SETTINGS.viewModelHand, 'right');
    assert.equal(DEFAULT_SETTINGS.viewModelVisible, true);

    const lowClamp = sanitizeGameSettings({
      viewModelFov: 35,
      viewModelHand: 'left',
      viewModelVisible: false,
    });
    assert.equal(lowClamp.viewModelFov, 60);
    assert.equal(lowClamp.viewModelHand, 'left');
    assert.equal(lowClamp.viewModelVisible, false);

    const highClamp = sanitizeGameSettings({
      viewModelFov: 120,
      viewModelHand: 'invalid' as any,
      viewModelVisible: 'nope' as any,
    });
    assert.equal(highClamp.viewModelFov, 85);
    assert.equal(highClamp.viewModelHand, 'right');
    assert.equal(highClamp.viewModelVisible, true);

    const midRounded = sanitizeGameSettings({
      viewModelFov: 74.6,
      viewModelHand: 'left',
      viewModelVisible: true,
    });
    assert.equal(midRounded.viewModelFov, 75);
    assert.equal(midRounded.viewModelHand, 'left');
    assert.equal(midRounded.viewModelVisible, true);
  });

  it('supports Practice-only noRecoil toggle in PracticeRangeController', () => {
    const ctrl = new PracticeRangeController();
    assert.equal(ctrl.getConfig().noRecoil, false);

    const enabled = ctrl.updateConfig({ noRecoil: true });
    assert.equal(enabled.noRecoil, true);

    const switched = ctrl.updateConfig({ subMode: 'flick' });
    assert.equal(switched.subMode, 'flick');
    assert.equal(switched.noRecoil, true);

    const disabled = ctrl.updateConfig({ noRecoil: false });
    assert.equal(disabled.noRecoil, false);
  });

  it('smoothly responds and settles AimProSpring2D weapon sway without divergence', () => {
    const spring = new AimProSpring2D(180, 22, 12);
    spring.addTarget(8, -5);
    spring.step(0.016);
    assert.ok(Math.abs(spring.yaw) > 0.01);
    assert.ok(Math.abs(spring.pitch) > 0.01);

    for (let i = 0; i < 120; i++) {
      spring.step(0.016);
    }
    assert.ok(Math.abs(spring.yaw) < 0.05, `Expected yaw sway to settle, got ${spring.yaw}`);
    assert.ok(Math.abs(spring.pitch) < 0.05, `Expected pitch sway to settle, got ${spring.pitch}`);
  });
  it('sanitizes Phase 4 audio spatial & synth preset settings with strict validation', () => {
    assert.equal(DEFAULT_SETTINGS.spatialAudioEnabled, true);
    assert.equal(DEFAULT_SETTINGS.killSoundPreset, 'classic');
    assert.equal(DEFAULT_SETTINGS.gunSoundPreset, 'default');
    assert.equal(KILL_SOUND_PRESET_OPTIONS.length, 4);
    assert.equal(GUN_SOUND_PRESET_OPTIONS.length, 5);

    const valid = sanitizeGameSettings({
      spatialAudioEnabled: false,
      killSoundPreset: 'crisp_chime',
      gunSoundPreset: 'suppressed',
    });
    assert.equal(valid.spatialAudioEnabled, false);
    assert.equal(valid.killSoundPreset, 'crisp_chime');
    assert.equal(valid.gunSoundPreset, 'suppressed');

    const invalid = sanitizeGameSettings({
      spatialAudioEnabled: 'yes' as any,
      killSoundPreset: 'nonexistent' as any,
      gunSoundPreset: 'laser_cannon' as any,
    });
    assert.equal(invalid.spatialAudioEnabled, true);
    assert.equal(invalid.killSoundPreset, 'classic');
    assert.equal(invalid.gunSoundPreset, 'default');
  });

  it('enforces strict sprint-only footstep rules across standing, walking, crouching, airborne, and stop-to-shoot', () => {
    // Sprinting on ground -> audible
    assert.equal(
      shouldEmitActorFootstep({
        isMoving: true,
        isCrouching: false,
        isWalking: false,
        moveSpeed: 5.4,
      }),
      true
    );

    // Silent walk (Shift-walk) -> silent
    assert.equal(
      shouldEmitActorFootstep({
        isMoving: true,
        isCrouching: false,
        isWalking: true,
        moveSpeed: 2.8,
      }),
      false
    );

    // Even if isWalking flag is false, movement at or below threshold stays silent
    assert.equal(
      shouldEmitActorFootstep({
        isMoving: true,
        isCrouching: false,
        isWalking: false,
        moveSpeed: SPRINT_FOOTSTEP_SPEED_THRESHOLD,
      }),
      false
    );

    // Crouch-walk -> silent even if speed is high
    assert.equal(
      shouldEmitActorFootstep({
        isMoving: true,
        isCrouching: true,
        isWalking: false,
        moveSpeed: 4.5,
      }),
      false
    );

    // Counter-strafe stop-and-shoot or stationary -> silent
    assert.equal(
      shouldEmitActorFootstep({
        isMoving: true,
        isCrouching: false,
        isWalking: false,
        moveSpeed: 4.2,
        isStoppingForShot: true,
      }),
      false
    );
    assert.equal(
      shouldEmitActorFootstep({
        isMoving: false,
        isCrouching: false,
        isWalking: false,
        moveSpeed: 0,
      }),
      false
    );

    // Airborne -> silent
    assert.equal(
      shouldEmitActorFootstep({
        isMoving: true,
        isCrouching: false,
        isWalking: false,
        moveSpeed: 5.4,
        isAirborne: true,
      }),
      false
    );
  });

  it('handles audioEngine preset switching and 3D listener updates safely without Web Audio DOM', () => {
    audioEngine.setChannelSettings({
      spatialAudioEnabled: true,
      killSoundPreset: 'electronic',
      gunSoundPreset: 'heavy',
    });
    assert.equal(audioEngine.getKillSoundPreset(), 'electronic');
    assert.equal(audioEngine.getGunSoundPreset(), 'heavy');

    assert.doesNotThrow(() => {
      audioEngine.updateListener({ x: 1, y: 1.6, z: -2 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
      audioEngine.updateListener({ x: NaN, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
      audioEngine.playGunshot('vandal', 12, 0.4, false, { x: 6, y: 1.4, z: -10 });
      audioEngine.playFootstep('concrete', 8, -0.5, true, { x: -4, y: 0.1, z: -6 });
      audioEngine.playReload('phantom', 6, 0.2, { x: 2, y: 1.3, z: -5 });
      audioEngine.playImpactSurface('metal', 10, -0.2, { x: -2, y: 1.5, z: -9 });
      audioEngine.playHitmarker(true);
      audioEngine.playHitmarker(false);
      audioEngine.playKillChime(5, true, true);
    });

    // Restore default preset state after test
    audioEngine.setChannelSettings({
      killSoundPreset: 'classic',
      gunSoundPreset: 'default',
    });
  });
});

describe('Phase 5: VFX, Hit Feedback, Tracers, Impacts & Flash Comfort Mode', () => {
  it('exposes Phase 5 defaults and sanitizes/clamps all Phase 5 settings cleanly', () => {
    assert.equal(BULLET_IMPACT_STYLE_OPTIONS.length, 3);
    assert.equal(HIT_EFFECT_MODE_OPTIONS.length, 3);
    assert.equal(FLASH_SCREEN_MODE_OPTIONS.length, 3);

    assert.equal(DEFAULT_SETTINGS.weaponTracersEnabled, true);
    assert.equal(DEFAULT_SETTINGS.bulletImpactStyle, 'default');
    assert.equal(DEFAULT_SETTINGS.bulletImpactScale, 1.0);
    assert.equal(DEFAULT_SETTINGS.bulletImpactDuration, 12);
    assert.equal(DEFAULT_SETTINGS.hitEffectMode, 'blood');
    assert.equal(DEFAULT_SETTINGS.killIconEnabled, true);
    assert.equal(DEFAULT_SETTINGS.flashScreenMode, 'full');

    const valid = sanitizeGameSettings({
      weaponTracersEnabled: false,
      bulletImpactStyle: 'vibrant',
      bulletImpactScale: 1.75,
      bulletImpactDuration: 24,
      hitEffectMode: 'no_blood',
      killIconEnabled: false,
      flashScreenMode: 'gray',
    });
    assert.equal(valid.weaponTracersEnabled, false);
    assert.equal(valid.bulletImpactStyle, 'vibrant');
    assert.equal(valid.bulletImpactScale, 1.75);
    assert.equal(valid.bulletImpactDuration, 24);
    assert.equal(valid.hitEffectMode, 'no_blood');
    assert.equal(valid.killIconEnabled, false);
    assert.equal(valid.flashScreenMode, 'gray');

    // Out-of-range values clamp & invalid enum values fall back safely
    const clamped = sanitizeGameSettings({
      bulletImpactStyle: 'neon_laser' as any,
      bulletImpactScale: 9.5,
      bulletImpactDuration: 120,
      hitEffectMode: 'confetti' as any,
      flashScreenMode: 'strobe' as any,
    });
    assert.equal(clamped.bulletImpactStyle, 'default');
    assert.equal(clamped.bulletImpactScale, 2.0);
    assert.equal(clamped.bulletImpactDuration, 30);
    assert.equal(clamped.hitEffectMode, 'blood');
    assert.equal(clamped.flashScreenMode, 'full');

    const lowClamped = sanitizeGameSettings({
      bulletImpactScale: 0.05,
      bulletImpactDuration: 0.2,
    });
    assert.equal(lowClamped.bulletImpactScale, 0.5);
    assert.equal(lowClamped.bulletImpactDuration, 2);
  });

  it('differentiates muzzle flash intensity and scale by weapon class (silenced < rifle < sniper)', () => {
    const knife = getWeaponMuzzleFlashProfile('knife');
    const phantom = getWeaponMuzzleFlashProfile('phantom');
    const ghost = getWeaponMuzzleFlashProfile('ghost');
    const spectre = getWeaponMuzzleFlashProfile('spectre');
    const vandal = getWeaponMuzzleFlashProfile('vandal');
    const operator = getWeaponMuzzleFlashProfile('operator');

    assert.equal(knife.lightIntensity, 0);
    assert.equal(phantom.silenced, true);
    assert.equal(ghost.silenced, true);
    assert.equal(spectre.silenced, true);
    assert.equal(vandal.silenced, false);
    assert.equal(operator.silenced, false);

    assert.ok(phantom.lightIntensity > 0 && phantom.lightIntensity < vandal.lightIntensity);
    assert.ok(phantom.scale < vandal.scale);
    assert.ok(vandal.lightIntensity < operator.lightIntensity);
    assert.ok(vandal.scale < operator.scale);
    assert.ok(vandal.lightDistance < operator.lightDistance);
  });

  it('produces distinct full, soft, and gray-screen flash overlays for eye comfort', () => {
    const full = getFlashOverlayStyle(1.0, 'full');
    const soft = getFlashOverlayStyle(1.0, 'soft');
    const gray = getFlashOverlayStyle(1.0, 'gray');

    assert.ok(full.opacity > soft.opacity);
    assert.ok(full.background !== soft.background);
    assert.ok(gray.background !== full.background);
    assert.ok(gray.background !== soft.background);
    assert.equal(full.isGrayMode, false);
    assert.equal(soft.isGrayMode, false);
    assert.equal(gray.isGrayMode, true);
    assert.equal(getFlashOverlayStyle(0, 'gray').opacity, 0);
  });
});

describe('Phase 6: VALORANT Crosshair Codec, Sensitivity Calculator & Aim Trajectory Replay', () => {
  it('parses standard VALORANT crosshair codes, ignores unknown keys safely, and round-trips P/A/S profiles', () => {
    const sampleCode = '0;P;c;5;h;0;f;0;0l;4;0o;2;0a;1;0f;0;1b;0';
    const parsed = decodeValorantCrosshairCode(sampleCode);
    assert.ok(parsed);
    assert.equal(parsed.primary.color, '#00FFFF');
    assert.equal(parsed.primary.outlines, false);
    assert.equal(parsed.primary.size, 4);
    assert.equal(parsed.primary.gap, 2);
    assert.equal(parsed.primary.innerOpacity, 1);
    assert.equal(parsed.primary.firingError, false);
    assert.equal(parsed.primary.outerLines, false);

    const withUnknown = decodeValorantCrosshairCode(
      '0;P;c;7;h;1;o;0.8;d;1;z;3;0b;0;1b;0;futureParam;42;fooBar;xyz'
    );
    assert.ok(withUnknown);
    assert.equal(withUnknown.primary.color, '#FF0000');
    assert.equal(withUnknown.primary.centerDot, true);
    assert.equal(withUnknown.primary.centerDotSize, 3);
    assert.equal(withUnknown.primary.size, 0);
    assert.ok(withUnknown.ignoredKeysCount >= 2);

    const encoded = encodeValorantCrosshairCode(PRO_CROSSHAIR_PRESETS[0].config, {
      useSeparateAds: true,
      ads: PRO_CROSSHAIR_PRESETS[2].config,
      useSeparateSniper: true,
      sniper: PRO_CROSSHAIR_PRESETS[7].config,
    });
    assert.ok(encoded.startsWith('0;s;1;P;'));
    const decodedBundle = parseAnyCrosshairCode(encoded);
    assert.ok(decodedBundle);
    assert.equal(decodedBundle.primary.color, '#00FFFF');
    assert.equal(decodedBundle.primary.size, 4);
    assert.equal(decodedBundle.useSeparateAds, true);
    assert.equal(decodedBundle.ads?.gap, 0);
    assert.equal(decodedBundle.useSeparateSniper, true);
    assert.equal(decodedBundle.sniper?.centerDot, true);

    const legacy = parseAnyCrosshairCode('RP-CH1;00F5D4;4;2;2;100;0;2;100;1;1;75;0;2;2;10;35;0;0');
    assert.ok(legacy);
    assert.equal(legacy.format, 'rp-ch1');
    assert.equal(legacy.primary.color, '#00F5D4');
    assert.equal(legacy.primary.size, 4);
    assert.ok(PRO_CROSSHAIR_PRESETS.length >= 8);
  });

  it('computes exact VALORANT 360-degree counts, cm/360, eDPI, and effective ADS/Scope telemetry', () => {
    const t = computeSensitivityTelemetry({
      sensitivity: 0.3,
      dpi: 800,
      adsMultiplier: 0.85,
      scopeMultiplier: 1.1,
    });
    assert.equal(t.eDpi, 240);
    assert.equal(t.countsPer360, Math.round(360 / (0.3 * 0.07)));
    assert.ok(t.cmPer360 > 50 && t.cmPer360 < 58);
    assert.equal(t.effectiveAdsSens, 0.255);
    assert.equal(t.effectiveScopeSens, 0.33);
    assert.ok(t.scope25xCountsPer360 > t.countsPer360);
    assert.ok(t.scope50xCountsPer360 > t.scope25xCountsPer360);

    const s = sanitizeGameSettings({
      mouseDpi: 1600,
      useSeparateSniperCrosshair: true,
    });
    assert.equal(s.mouseDpi, 1600);
    assert.equal(s.useSeparateSniperCrosshair, true);
    assert.equal(sanitizeGameSettings({ mouseDpi: 99999 }).mouseDpi, 6400);
    assert.equal(sanitizeGameSettings({ mouseDpi: 10 }).mouseDpi, 100);
  });

  it('classifies optimal, overflick, and shortflick aim trajectories and bounds segment history', () => {
    const optimal = analyzeFlickTrajectory(
      [
        { tMs: 0, dxDeg: 0, dyDeg: 0, speedDegPerSec: 0 },
        { tMs: 40, dxDeg: 3.5, dyDeg: 0.1, speedDegPerSec: 88 },
        { tMs: 80, dxDeg: 7.4, dyDeg: 0.0, speedDegPerSec: 98 },
        { tMs: 120, dxDeg: 10.0, dyDeg: 0.0, speedDegPerSec: 65, isShot: true, isHit: true },
      ],
      10,
      0
    );
    assert.equal(optimal.classification, 'optimal');
    assert.equal(optimal.overshootDeg, 0);
    assert.ok(optimal.efficiencyPct >= 95);

    const overflick = analyzeFlickTrajectory(
      [
        { tMs: 0, dxDeg: 0, dyDeg: 0, speedDegPerSec: 0 },
        { tMs: 60, dxDeg: 8.5, dyDeg: 0.2, speedDegPerSec: 140 },
        { tMs: 110, dxDeg: 13.2, dyDeg: 0.3, speedDegPerSec: 94 },
        { tMs: 180, dxDeg: 10.0, dyDeg: 0.0, speedDegPerSec: 45, isShot: true, isHit: true },
      ],
      10,
      0
    );
    assert.equal(overflick.classification, 'overflick');
    assert.ok(overflick.overshootDeg >= 3.0);
    assert.ok(overflick.peakOvershootPoint !== null);

    const shortflick = analyzeFlickTrajectory(
      [
        { tMs: 0, dxDeg: 0, dyDeg: 0, speedDegPerSec: 0 },
        { tMs: 50, dxDeg: 6.0, dyDeg: 0.1, speedDegPerSec: 120 },
        { tMs: 110, dxDeg: 7.2, dyDeg: 0.1, speedDegPerSec: 10, isShot: true, isHit: false },
        { tMs: 190, dxDeg: 10.0, dyDeg: 0.0, speedDegPerSec: 35, isShot: true, isHit: true },
      ],
      10,
      0
    );
    assert.equal(shortflick.classification, 'shortflick');
    assert.ok(shortflick.undershootDeg >= 2.5);
    assert.ok(shortflick.shortStopPoint !== null);

    const recorder = new AimTrajectoryRecorder();
    recorder.reset(0, 0, 1000);
    for (let k = 0; k < 20; k++) {
      const baseT = 1000 + k * 400;
      const yawEnd = -((k + 1) * 0.12);
      recorder.recordPose(yawEnd * 0.5, 0, baseT + 60);
      recorder.completeKill(yawEnd, 0, k % 2 === 0, baseT + 140, yawEnd, 0);
    }
    const summary = recorder.getSummary();
    assert.equal(summary.segments.length, MAX_TRAJECTORY_SEGMENTS);
    assert.equal(summary.segments[summary.segments.length - 1].id, 20);
  });
});




