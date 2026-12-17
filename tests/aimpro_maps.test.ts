import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
  BOT_MODEL_STYLE_OPTIONS,
  AUDIO_SOURCE_MODE_OPTIONS,
  resolveEnemyHighlightHex,
} from '../src/game/constants.ts';
import { getWeaponMuzzleFlashProfile } from '../src/game/ballisticEffects.ts';
import {
  getAgentFlashPalette,
  getFlashOverlayStyle,
  shouldFlipAgentIconTowardCenter,
} from '../src/components/ValorantArt.tsx';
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
import { MAP_IDS, pickRandomMapId } from '../src/game/mapsData.ts';
import { DRIVE_GLB_MAP_IDS } from '../src/game/driveMapArena.ts';
import { SupabaseMatchmaker } from '../src/game/supabaseOnline.ts';
import { PeerMatchTransport } from '../src/game/peerMatchTransport.ts';
import {
  CROUCH_TRANSITION_SEC,
  CharacterAnimationController,
  attachAimProCharacterShaderToMaterial,
  attachEnemyHighlightShaderToMaterial,
  createEnemyHighlightUniforms,
  ensureCharacterArmWeights,
  measureModelArmBindProfile,
} from '../src/game/characterAnimator.ts';
import {
  cloneOptionalAgentGlbScene,
  extractAgentGlbArmParts,
  getCachedOptionalAgentGlbSync,
  getWeaponGlbPrioritySlugs,
  normalizeAgentGlbScene,
  normalizeWeaponGlbScene,
  parseVmeshBuffer,
  registerOptionalAgentGlbAsset,
  registerWeaponGlbAsset,
  WEAPON_TARGET_LENGTH_M,
} from '../src/game/vmeshLoader.ts';
import { DeathMarkerManager } from '../src/game/deathMarkers.ts';
import { CUSTOM_GLB_AGENTS } from '../src/game/assetManager.ts';
import { AimProSpring2D } from '../src/game/aimProPhysics.ts';
import { PRACTICE_SUBMODE_PRESETS, PracticeRangeController } from '../src/game/practiceRange.ts';
import { sanitizeGameSettings } from '../src/game/settingsSanitizer.ts';
import {
  AIMPRO_HEAD_LEVEL_HEIGHT_M,
  AIMPRO_VISUAL_GUIDE_UNIFORMS,
  buildTacticalVisualGuides3D,
  getValorantLightingSpec,
  setAimProVisualGuides,
} from '../src/game/mapVisualUpgrade.ts';
import {
  DriveMapPhysics,
  getDriveGlbLightingConfig,
  sanitizeDriveMapMaterial,
} from '../src/game/driveMapArena.ts';
import {
  attachVmeshSkinContrastShader,
  buildAgentModel,
  buildWeaponViewModel,
  updateWeaponViewModelSkinAnimation,
} from '../src/game/models.ts';
import {
  getWeaponSkinId,
  getWeaponSkinMuzzleFlashColors,
  getWeaponSkinTracerColor,
  setWeaponSkinId,
  unlockSkin,
  WEAPON_SKIN_THEMES,
} from '../src/game/weaponSkinsData.ts';

describe('AimPro Maps Catalog & Gameplay Parity Constants', () => {
  it('registers all 7 AimPro 3D maps and maps every AimPro internal codename cleanly', () => {
    assert.equal(AIMPRO_MAPS.length, 7);

    const expectedCodenamePairs: Array<[string, string]> = [
      ['ascent', 'ascent'],
      ['bonsai', 'split'],
      ['duality', 'bind'],
      ['triad', 'haven'],
      ['jam', 'lotus'],
      ['juliett', 'sunset'],
      ['infinity', 'abyss'],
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

  it('includes all 11 bundled full-3D maps in MAP_IDS, DRIVE_GLB_MAP_IDS, and PLAYABLE_3D_GLB_MAP_IDS without simplified maps', () => {
    assert.equal(MAP_IDS.length, 11);
    assert.equal(PLAYABLE_3D_GLB_MAP_IDS.size, 11);
    assert.equal(DRIVE_GLB_MAP_IDS.size, 11);
    assert.equal(MAP_IDS.includes('corrode' as any), false);
    assert.equal(MAP_IDS.includes('summit' as any), false);
    for (const id of MAP_IDS) {
      assert.ok(PLAYABLE_3D_GLB_MAP_IDS.has(id), `${id} missing from PLAYABLE_3D_GLB_MAP_IDS`);
      assert.ok(DRIVE_GLB_MAP_IDS.has(id), `${id} missing from DRIVE_GLB_MAP_IDS`);
    }
  });

  it('matches AimPro melee equip timing and character crouch transition timing', () => {
    assert.equal(WEAPONS.knife.equipTime, 0.6);
    assert.equal(CROUCH_TRANSITION_SEC, 0.15);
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
      assert.ok(spec.hemiIntensity >= 0.94 && spec.hemiIntensity <= 1.06, `${mapId} hemiIntensity=${spec.hemiIntensity}`);
      assert.ok(spec.sunIntensity >= 1.50 && spec.sunIntensity <= 1.76, `${mapId} sunIntensity=${spec.sunIntensity}`);
      assert.ok(spec.fogDensity >= 0.0017 && spec.fogDensity <= 0.0030, `${mapId} fogDensity=${spec.fogDensity}`);
      assert.ok(spec.exposure >= 1.04 && spec.exposure <= 1.12, `${mapId} exposure=${spec.exposure}`);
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

  it('assigns distinct per-agent flash screen colors for Phoenix, Skye, Yoru, Vyse, Breach, and Hush', () => {
    const expected: Array<[Parameters<typeof getAgentFlashPalette>[0], string]> = [
      ['phoenix', 'red'],
      ['skye', 'green'],
      ['yoru', 'blue'],
      ['vyse', 'purple'],
      ['breach', 'orange'],
      ['hush', 'pink'],
    ];

    const backgrounds = new Set<string>();
    const rayColors = new Set<string>();

    for (const [agentId, colorName] of expected) {
      const palette = getAgentFlashPalette(agentId);
      const style = getFlashOverlayStyle(1.0, 'full', agentId);
      assert.equal(palette.colorName, colorName);
      assert.equal(style.palette.colorName, colorName);
      assert.ok(style.rayOpacity > 0.9);
      backgrounds.add(style.background);
      rayColors.add(palette.rayPrimary);
    }

    assert.equal(backgrounds.size, expected.length);
    assert.equal(rayColors.size, expected.length);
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

describe('Fix A: Drive GLB Map Lighting, Matte Materials & Multi-Level Visual Guides', () => {
  it('provides bright, crisp, glare-free AimPro lighting configs for GLB arenas', () => {
    for (const id of ['ascent', 'bind', 'split', 'haven']) {
      const cfg = getDriveGlbLightingConfig(id);
      assert.ok(cfg.hemiIntensity >= 1.32 && cfg.hemiIntensity <= 1.46, `${id} hemiIntensity=${cfg.hemiIntensity}`);
      assert.ok(cfg.sunIntensity >= 1.32 && cfg.sunIntensity <= 1.50, `${id} sunIntensity=${cfg.sunIntensity}`);
      assert.ok(cfg.environmentIntensity >= 0.28 && cfg.environmentIntensity <= 0.38, `${id} env=${cfg.environmentIntensity}`);
      assert.ok(cfg.exposure >= 1.12 && cfg.exposure <= 1.20, `${id} exposure=${cfg.exposure}`);
      assert.ok(cfg.fogDensity >= 0.0011 && cfg.fogDensity <= 0.0020, `${id} fogDensity=${cfg.fogDensity}`);
      assert.ok(cfg.shadowRadius >= 3.4);
    }
  });

  it('clamps architectural GLB wall/floor materials to matte roughness 0.75-0.92 and suppresses plastic glare', () => {
    const wallMat = new THREE.MeshStandardMaterial({
      name: 'Venetian_Stucco_Wall_MI',
      color: 0xd8cbb8,
      roughness: 0.42,
      metalness: 0.35,
      aoMapIntensity: 1.0,
    });
    sanitizeDriveMapMaterial(wallMat, 'wall_mesh', 4, undefined, false, undefined, 'ascent');
    assert.ok(wallMat.roughness >= 0.75 && wallMat.roughness <= 0.92, `wall roughness=${wallMat.roughness}`);
    assert.ok(wallMat.metalness <= 0.03, `wall metalness=${wallMat.metalness}`);
    assert.ok(wallMat.envMapIntensity <= 0.25, `wall envMapIntensity=${wallMat.envMapIntensity}`);
    assert.ok(wallMat.aoMapIntensity <= 0.25, `wall aoMapIntensity=${wallMat.aoMapIntensity}`);
    assert.equal(wallMat.userData.__driveGlbAimProAttached, true);
    wallMat.dispose();

    const floorMat = new THREE.MeshStandardMaterial({
      name: 'Courtyard_Stone_Floor_MI',
      color: 0xc2b59c,
      roughness: 0.5,
      metalness: 0.2,
    });
    sanitizeDriveMapMaterial(floorMat, 'floor_mesh', 4, undefined, true, undefined, 'bind');
    assert.ok(floorMat.roughness >= 0.75 && floorMat.roughness <= 0.92);
    assert.ok(floorMat.metalness <= 0.03);
    assert.equal(floorMat.userData.__driveGlbAimProAttached, true);
    floorMat.dispose();
  });

  it('builds non-collidable multi-level 3D head-level ribbons and height-conforming ground grid from DriveMapPhysics', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xccbbaa });

    const lowerFloor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.4, 10), mat);
    lowerFloor.position.set(0, -0.2, 0);
    root.add(lowerFloor);

    const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.4, 4), mat);
    upperFloor.position.set(0, 3.3, -3);
    root.add(upperFloor);

    const tallWall = new THREE.Mesh(new THREE.BoxGeometry(10, 6.5, 0.4), mat);
    tallWall.position.set(0, 3.25, -4.8);
    root.add(tallWall);

    const physics = new DriveMapPhysics(
      root,
      { minX: -6, maxX: 6, minZ: -6, maxZ: 6, floorY: 0 },
      'ascent'
    );
    const guides = physics.buildTacticalVisualGuides3D();

    assert.equal(guides.group.userData.__isCollidable, false);
    assert.equal(guides.headLineGroup.visible, false);
    assert.equal(guides.groundGridGroup.visible, false);
    assert.ok(guides.headLineGroup.children.length > 0, 'head-level wall ribbon mesh should be generated');
    assert.ok(guides.groundGridGroup.children.length >= 2, 'ground grid lines/strips should be generated');

    guides.setVisibility(true, true);
    assert.equal(guides.headLineGroup.visible, true);
    assert.equal(guides.groundGridGroup.visible, true);

    guides.dispose();
    lowerFloor.geometry.dispose();
    upperFloor.geometry.dispose();
    tallWall.geometry.dispose();
    mat.dispose();
  });
});

describe('Fix B: Restored Real .vmesh 1P Weapon Viewmodels & Multi-Part Fallback Toggle', () => {
  it('defaults useLegacyWeaponVmesh to true and sanitizes boolean toggle cleanly', () => {
    assert.equal(DEFAULT_SETTINGS.useLegacyWeaponVmesh, true);
    assert.equal(sanitizeGameSettings({}).useLegacyWeaponVmesh, true);
    assert.equal(sanitizeGameSettings({ useLegacyWeaponVmesh: false }).useLegacyWeaponVmesh, false);
    assert.equal(
      sanitizeGameSettings({ useLegacyWeaponVmesh: 'yes' as unknown as boolean }).useLegacyWeaponVmesh,
      true
    );
  });

  it('builds real-.vmesh-ready viewmodels by default and multi-part procedural fallback when useLegacyVmesh is false', () => {
    for (const wId of ['vandal', 'phantom', 'sheriff', 'operator', 'classic'] as const) {
      const defaultVm = buildWeaponViewModel(wId, 'jett');
      assert.ok(defaultVm.skinCacheKey, `${wId} should expose skinCacheKey for chroma/skin cache invalidation`);

      const vm = buildWeaponViewModel(wId, 'jett', undefined, undefined, undefined, undefined, 'match', false);
      assert.equal(vm.hasRealVmesh, false);
      const visibleBodyMeshes = vm.weaponBodyGroup.children.filter(
        (c) => c.userData.isProceduralWeaponFallback && c.visible
      );
      const realMagParts = vm.magazineGroup.children.filter(
        (c) => c.userData.isProceduralMagPart && c.visible && !c.userData.isReloadMag
      );
      const realBoltParts = vm.boltGroup.children.filter(
        (c) => c.userData.isProceduralBoltPart && c.visible
      );
      assert.ok(visibleBodyMeshes.length >= 4, `${wId} should have detailed body parts`);
      assert.ok(realMagParts.length >= 1, `${wId} magazineGroup should contain real visible magazine`);
      assert.ok(realBoltParts.length >= 1, `${wId} boltGroup should contain real visible bolt/slide`);
    }

    const knifeVm = buildWeaponViewModel('knife', 'jett', undefined, undefined, undefined, undefined, 'match', false);
    assert.equal(knifeVm.hasRealVmesh, false);
    const knifeParts = knifeVm.weaponBodyGroup.children.filter(
      (c) => c.userData.isProceduralWeaponFallback && c.visible
    );
    assert.ok(knifeParts.length >= 5, 'knife should have multi-part handle, bolster, blade & glowing edge');
  });
});

describe('Fix C: Restored Agent .vmesh/.glb Default Models & Opt-In Training Bot Rig', () => {
  it('defaults botModelStyle to agent and sanitizes setting options cleanly', () => {
    assert.equal(BOT_MODEL_STYLE_OPTIONS.length, 2);
    assert.equal(BOT_MODEL_STYLE_OPTIONS[0]?.id, 'agent');
    assert.equal(DEFAULT_SETTINGS.botModelStyle, 'agent');
    assert.equal(sanitizeGameSettings({}).botModelStyle, 'agent');
    assert.equal(sanitizeGameSettings({ botModelStyle: 'agent' }).botModelStyle, 'agent');
    assert.equal(sanitizeGameSettings({ botModelStyle: 'training_bot' }).botModelStyle, 'training_bot');
    assert.equal(
      sanitizeGameSettings({ botModelStyle: 'unknown_style' as any }).botModelStyle,
      'agent'
    );
  });

  it('uses authentic agent model by default and builds Training Bot rig only when explicitly opted in', () => {
    const defaultAgent = buildAgentModel('defenders', 'yoru');
    assert.equal(defaultAgent.root.userData.isTrainingBot, undefined);
    assert.equal(defaultAgent.root.getObjectByName('trainingBotRig'), undefined);

    const bot = buildAgentModel('defenders', 'phoenix', undefined, {
      useTrainingBot: true,
      initialWeaponId: 'vandal',
      enemyHighlightConfig: {
        enabled: true,
        colorHex: '#ff2a55',
        width: 1.4,
        intensity: 1.5,
        widenAtDistance: true,
      },
    });
    assert.equal(bot.root.userData.isTrainingBot, true);
    assert.ok(bot.root.getObjectByName('trainingBotRig'));
    assert.ok(bot.root.getObjectByName('trainingBotHips'));
    assert.ok(bot.root.getObjectByName('trainingBotTorso'));
    assert.ok(bot.root.getObjectByName('trainingBotHead'));
    assert.equal(bot.headMesh.userData.hitZone, 'head');
    assert.equal(bot.torsoMesh.userData.hitZone, 'body');
    assert.equal(bot.leftLeg.userData.hitZone, 'limb');
    assert.equal(bot.rightLeg.userData.hitZone, 'limb');

    // Verify Enemy Edge Glow shader is attached to Training Bot armor materials & updates cleanly
    let edgeGlowMatCount = 0;
    bot.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !Array.isArray(obj.material) && obj.material?.userData?.__rpEnemyHighlightAttached) {
        edgeGlowMatCount++;
      }
    });
    assert.ok(edgeGlowMatCount >= 3, 'Training Bot armor/plates should carry Enemy Edge Glow shader');

    bot.setTeamPerspective?.(false, '#facc15', {
      enabled: true,
      colorHex: '#facc15',
      width: 1.8,
      intensity: 1.7,
      widenAtDistance: true,
    });
    bot.triggerHitFlash?.(0.95);
    bot.updateHitFlash?.(0.016);

    // Standing vs Crouch world Y sync check
    bot.updateLocomotion?.({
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
    bot.root.updateMatrixWorld(true);
    const standHeadPos = new THREE.Vector3();
    bot.headMesh.getWorldPosition(standHeadPos);

    for (let i = 0; i < 16; i++) {
      bot.updateLocomotion?.({
        walkPhase: 0,
        speedRatio: 0,
        localMoveX: 0,
        localMoveZ: -1,
        idleTime: i * 0.03,
        dt: 0.03,
        isCrouching: true,
        isAiming: true,
        weaponCategory: 'rifle',
      });
    }
    bot.root.updateMatrixWorld(true);
    const crouchHeadPos = new THREE.Vector3();
    bot.headMesh.getWorldPosition(crouchHeadPos);
    assert.ok(
      standHeadPos.y - crouchHeadPos.y > 0.35,
      `Training Bot head mesh should drop cleanly with crouch (stand=${standHeadPos.y}, crouch=${crouchHeadPos.y})`
    );

    // Custom GLB agent (oishi) must never be replaced by Training Bot even when useTrainingBot is true
    const customGlb = buildAgentModel('defenders', 'oishi', undefined, {
      useTrainingBot: true,
    });
    assert.notEqual(customGlb.root.userData.isTrainingBot, true);
  });

  it('produces counter-strafe snap, gait bob, hit flinch & articulated death collapse + supports future SkinnedMesh GLB clips', () => {
    const ctrl = new CharacterAnimationController();

    // Lateral sprint strafe -> counter-strafe reversal -> upright snap
    const strafeRes = ctrl.update({
      walkPhase: 1.1,
      speedRatio: 1.0,
      localMoveX: 1.0,
      localMoveZ: 0,
      idleTime: 1.0,
      dt: 0.08,
      isRunning: true,
      weaponCategory: 'rifle',
    });
    assert.ok(Math.abs(strafeRes.spineLeanRoll) > 0.05);

    const counterRes = ctrl.update({
      walkPhase: 1.2,
      speedRatio: 0.12,
      localMoveX: -0.9,
      localMoveZ: 0,
      idleTime: 1.1,
      dt: 0.05,
      isCounterStrafe: true,
      weaponCategory: 'rifle',
    });
    assert.ok(counterRes.counterStrafeSnap > 0.5);

    // Hit flinch response
    const flinchRes = ctrl.update({
      walkPhase: 1.2,
      speedRatio: 0,
      localMoveX: 0,
      localMoveZ: -1,
      idleTime: 1.2,
      dt: 0.04,
      damagePulse: 0.9,
      damageDir: -1,
      weaponCategory: 'rifle',
    });
    assert.equal(flinchRes.state, 'damage');
    assert.ok(flinchRes.smoothDamageWeight > 0.35);

    // Articulated death collapse progression & respawn reset
    let deathRes = flinchRes;
    for (let i = 0; i < 12; i++) {
      deathRes = ctrl.update({
        walkPhase: 1.2,
        speedRatio: 0,
        localMoveX: 0,
        localMoveZ: -1,
        idleTime: 1.3 + i * 0.04,
        dt: 0.04,
        isDead: true,
        deathDir: 1,
        weaponCategory: 'rifle',
      });
    }
    assert.equal(deathRes.state, 'death');
    assert.ok(deathRes.deathProgress > 0.85);
    assert.ok(deathRes.hipDropY > 0.25);
    assert.ok(deathRes.kneeAngleL < -0.5);

    const respawnRes = ctrl.update({
      walkPhase: 0,
      speedRatio: 0,
      localMoveX: 0,
      localMoveZ: -1,
      idleTime: 2.0,
      dt: 0.016,
      isDead: false,
      weaponCategory: 'rifle',
    });
    assert.equal(respawnRes.state, 'idle');
    assert.equal(respawnRes.deathProgress, 0);
    ctrl.dispose();

    // Rigged SkinnedMesh + AnimationClip extension hook verification
    const riggedCtrl = new CharacterAnimationController();
    const root = new THREE.Group();
    const visual = new THREE.Group();
    const hipsBone = new THREE.Bone();
    hipsBone.name = 'mixamorigHips';
    const spineBone = new THREE.Bone();
    spineBone.name = 'mixamorigSpine';
    hipsBone.add(spineBone);
    const skeleton = new THREE.Skeleton([hipsBone, spineBone]);
    const geom = new THREE.BoxGeometry(0.4, 1.6, 0.3);
    const vCount = geom.attributes.position.count;
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(vCount * 4), 4));
    const weights = new Float32Array(vCount * 4);
    for (let i = 0; i < vCount; i++) weights[i * 4] = 1;
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    const skinned = new THREE.SkinnedMesh(geom, new THREE.MeshStandardMaterial());
    skinned.add(hipsBone);
    skinned.bind(skeleton);
    visual.add(skinned);
    root.add(visual);

    const makeClip = (name: string) =>
      new THREE.AnimationClip(name, 1.0, [
        new THREE.VectorKeyframeTrack('.position', [0, 0.5, 1.0], [0, 0, 0, 0, 0.05, 0, 0, 0, 0]),
      ]);
    const clips = [makeClip('Idle'), makeClip('Walk'), makeClip('Run'), makeClip('Fire'), makeClip('Death')];
    const mode = riggedCtrl.bindModel(root, visual, clips);

    assert.equal(mode, 'embedded-clips');
    assert.equal(riggedCtrl.hasSkinnedMesh(), true);
    assert.ok(riggedCtrl.getMixer() !== null);
    assert.ok(riggedCtrl.getAvailableClipStates().includes('idle'));
    assert.ok(riggedCtrl.getAvailableClipStates().includes('walk'));
    assert.ok(riggedCtrl.getAvailableClipStates().includes('run'));
    assert.ok(riggedCtrl.getAvailableClipStates().includes('action'));
    assert.ok(riggedCtrl.getAvailableClipStates().includes('death'));

    const deathClipRes = riggedCtrl.update({
      walkPhase: 0,
      speedRatio: 0,
      localMoveX: 0,
      localMoveZ: -1,
      idleTime: 0,
      dt: 0.1,
      isDead: true,
      weaponCategory: 'rifle',
    });
    assert.equal(deathClipRes.state, 'death');

    riggedCtrl.dispose();
    geom.dispose();
    (skinned.material as THREE.Material).dispose();
  });
});

describe('Fix D: Audio DSP Mode, 35-55ms Muzzle Flash Profiles & Drive GLB Surface Normal Decals', () => {
  it('defaults audioSourceMode to processed_wav and sanitizes mode options cleanly', () => {
    assert.equal(AUDIO_SOURCE_MODE_OPTIONS.length, 2);
    assert.equal(DEFAULT_SETTINGS.audioSourceMode, 'processed_wav');
    assert.equal(sanitizeGameSettings({}).audioSourceMode, 'processed_wav');
    assert.equal(sanitizeGameSettings({ audioSourceMode: 'synth_aimpro' }).audioSourceMode, 'synth_aimpro');
    assert.equal(sanitizeGameSettings({ audioSourceMode: 'processed_wav' }).audioSourceMode, 'processed_wav');
    assert.equal(
      sanitizeGameSettings({ audioSourceMode: 'invalid_mode' as any }).audioSourceMode,
      'processed_wav'
    );
  });

  it('switches audioEngine audioSourceMode between processed_wav and synth_aimpro safely', () => {
    const prevMode = audioEngine.getAudioSourceMode();
    try {
      audioEngine.setChannelSettings({ audioSourceMode: 'synth_aimpro' });
      assert.equal(audioEngine.getAudioSourceMode(), 'synth_aimpro');
      assert.doesNotThrow(() => {
        audioEngine.playGunshot('vandal', 0, 0, false);
        audioEngine.playHitmarker(true);
        audioEngine.playKillChime(3, true, false);
      });

      audioEngine.setChannelSettings({ audioSourceMode: 'processed_wav' });
      assert.equal(audioEngine.getAudioSourceMode(), 'processed_wav');
      assert.doesNotThrow(() => {
        audioEngine.playGunshot('phantom', 4, 0.3, false, { x: 2, y: 1.5, z: -3 });
        audioEngine.playHitmarker(false);
        audioEngine.playKillChime(5, true, true);
      });
    } finally {
      audioEngine.setChannelSettings({ audioSourceMode: prevMode });
    }
  });

  it('configures 35-55ms firearm muzzle flashes with distinct silenced vs rifle/sniper profiles', () => {
    for (const wId of ['vandal', 'phantom', 'ghost', 'sheriff', 'operator', 'classic', 'spectre'] as const) {
      const prof = getWeaponMuzzleFlashProfile(wId);
      assert.ok(
        prof.durationSec >= 0.035 && prof.durationSec <= 0.055,
        `${wId} muzzle flash duration (${prof.durationSec}s) should be within 35-55ms`
      );
    }
    const phantomProf = getWeaponMuzzleFlashProfile('phantom');
    const vandalProf = getWeaponMuzzleFlashProfile('vandal');
    const opProf = getWeaponMuzzleFlashProfile('operator');
    assert.equal(phantomProf.silenced, true);
    assert.ok(phantomProf.lightIntensity < vandalProf.lightIntensity);
    assert.ok(opProf.lightIntensity > vandalProf.lightIntensity);
  });

  it('returns accurate outward triangle surface normals from DriveMapPhysics.raycast for anti-Z-fighting decals', () => {
    const root = new THREE.Group();
    // Create a 45-degree slanted wall slab centered at (0, 2, -6)
    const wallGeo = new THREE.BoxGeometry(8, 5, 0.6);
    const wallMat = new THREE.MeshStandardMaterial();
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.name = 'test_slanted_wall';
    wallMesh.userData.__isCollidable = true;
    wallMesh.position.set(0, 2.5, -6);
    wallMesh.rotation.y = Math.PI / 4; // 45 degrees angled
    root.add(wallMesh);
    root.updateMatrixWorld(true);

    const physics = new DriveMapPhysics(
      root,
      { minX: -20, maxX: 20, minZ: -20, maxZ: 20, floorY: 0 },
      'ascent'
    );
    const origin = new THREE.Vector3(0, 1.6, 0);
    const dir = new THREE.Vector3(0, 0, -1).normalize();
    const hit = physics.raycast(origin, dir, 25);
    assert.ok(hit, 'Raycast should hit slanted Drive wall');
    assert.ok(hit.normal, 'Hit should include surface normal');

    // Expected normal of a 45-degree Y-rotated Z-facing plane pointing back toward +Z/+X
    const expectedNormal = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2);
    const dot = hit.normal.clone().normalize().dot(expectedNormal);
    assert.ok(
      dot > 0.98,
      `Raycast hit normal (${hit.normal.toArray().map((n) => n.toFixed(3)).join(',')}) should match slanted wall face normal`
    );

    wallGeo.dispose();
    wallMat.dispose();
  });
});

describe('Fix 1: Skin-Specific 3D Silhouettes, Animated Cores & Tracer/Muzzle Color Sync', () => {
  it('builds distinct 3D geometry silhouettes for all 9 skin themes across rifles, sidearms, snipers, and knife', () => {
    assert.equal(WEAPON_SKIN_THEMES.length, 9);

    const standardVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'standard');
    assert.equal(standardVm.skinId, 'standard');
    assert.equal(standardVm.skinPattern, 'standard');
    const stdCount = standardVm.weaponBodyGroup.children.length;

    const expectedPrefixByPattern: Record<string, string> = {
      luxury_gold: 'skinDecor_prime_',
      fantasy_fire: 'skinDecor_elderflame_',
      kuronami: 'skinDecor_kuronami_',
      reaver: 'skinDecor_reaver_',
      iceland: 'skinDecor_iceland_',
      araxys: 'skinDecor_araxys_',
      blastx: 'skinDecor_blastx_',
      recon_camo: 'skinDecor_recon_',
    };

    for (const skin of WEAPON_SKIN_THEMES) {
      if (skin.pattern === 'standard') continue;
      const prefix = expectedPrefixByPattern[skin.pattern];
      assert.ok(prefix, `Missing prefix mapping for pattern ${skin.pattern}`);

      for (const wId of ['vandal', 'ghost', 'operator', 'knife'] as const) {
        const vm = buildWeaponViewModel(wId, 'jett', undefined, undefined, undefined, skin.id);
        assert.equal(vm.skinId, skin.id);
        assert.equal(vm.skinPattern, skin.pattern);

        const skinDecorNames: string[] = [];
        vm.group.traverse((obj) => {
          if (obj.name.startsWith(prefix)) {
            skinDecorNames.push(obj.name);
          }
        });
        assert.ok(
          skinDecorNames.length >= 3,
          `${skin.id} (${wId}) should generate >= 3 dedicated 3D skin parts (got ${skinDecorNames.length})`
        );

        if (wId === 'vandal') {
          assert.ok(
            vm.weaponBodyGroup.children.length > stdCount,
            `${skin.id} rifle should add distinct silhouette parts beyond standard`
          );
          if (skin.pattern === 'recon_camo') {
            assert.ok(skinDecorNames.includes('skinDecor_recon_peqLaser'));
            assert.ok(skinDecorNames.includes('skinDecor_recon_foregrip'));
          }
          if (skin.pattern === 'luxury_gold') {
            assert.ok(skinDecorNames.includes('skinDecor_prime_crystalCore'));
          }
          if (skin.pattern === 'reaver') {
            assert.ok(skinDecorNames.includes('skinDecor_reaver_gothicBladeL'));
          }
          if (skin.pattern === 'blastx') {
            assert.ok(skinDecorNames.includes('skinDecor_blastx_energyOrb'));
          }
        }

        // Animated floating cores / rings / hover plates advance cleanly without errors
        assert.doesNotThrow(() => {
          updateWeaponViewModelSkinAnimation(vm, 1.25, 0.6);
        });
      }
    }
  });

  it('resolves skin-matched tracer and muzzle flash colors for custom skins while keeping standard default', () => {
    const stdTracer = getWeaponSkinTracerColor('vandal', 'standard');
    assert.equal(stdTracer.isCustomSkin, false);
    assert.equal(getWeaponSkinMuzzleFlashColors('vandal', 'standard'), null);

    for (const skin of WEAPON_SKIN_THEMES) {
      if (skin.pattern === 'standard') continue;
      const tracer = getWeaponSkinTracerColor('vandal', skin.id);
      const flash = getWeaponSkinMuzzleFlashColors('vandal', skin.id);
      assert.equal(tracer.isCustomSkin, true);
      assert.notEqual(tracer.hex, 0);
      assert.ok(flash !== null);
      assert.notEqual(flash.flashColorHex, 0);
      assert.notEqual(flash.lightColorHex, 0);
    }
  });
});

describe('Fix 2: DriveMapPhysics Underside Rejection, Seam Bridging, 0.65m Step-Up & Sunk Recovery', () => {
  it('prioritizes upward floors over underside faces, bridges narrow polygon seams, and recovers sunk capsules safely', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial();

    // Thick floor slab at y = [-0.45, 0.0] with a narrow 0.14m seam gap at z in [-0.07, +0.07]
    const slabNorth = new THREE.Mesh(new THREE.BoxGeometry(10, 0.45, 4.93), mat);
    slabNorth.position.set(0, -0.225, -2.535);
    const slabSouth = new THREE.Mesh(new THREE.BoxGeometry(10, 0.45, 4.93), mat);
    slabSouth.position.set(0, -0.225, 2.535);

    // Lower sub-deck basement at y = -3.0 under the seam
    const basement = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 10), mat);
    basement.position.set(0, -3.15, 0);

    // A 0.60m step block at x = 3.0..4.5, z = 1.5..3.0
    const stepBlock = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 1.5), mat);
    stepBlock.position.set(3.75, 0.3, 2.25);

    // A second-floor bridge at z = -4.0, y = [2.4, 2.7] over a valid ground tunnel floor at y = 0
    const highBridge = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 2), mat);
    highBridge.position.set(-2.5, 2.55, -4.0);

    // A 1.20m tall cover wall at x = -4.5..-3.5, z = 1.5..3.0
    const tallWall = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 1.5), mat);
    tallWall.position.set(-4.0, 0.6, 2.25);

    root.add(slabNorth, slabSouth, basement, stepBlock, highBridge, tallWall);
    root.updateMatrixWorld(true);

    const physics = new DriveMapPhysics(
      root,
      { minX: -12, maxX: 12, minZ: -12, maxZ: 12, floorY: 0 },
      'ascent'
    );

    // 1. Stepping onto the 0.14m seam at (0, 0) must stay at y ~= 0.0 (NOT drop to -3.0 basement or slab bottom -0.45)
    const seamY = physics.getGroundHeight(0, 0, 0.05, 0.66);
    assert.ok(seamY !== null && Math.abs(seamY) < 0.05, `Expected floor near y=0 across seam, got ${seamY}`);

    // 2. Capsule slide advances smoothly onto the 0.60m step without getting wedged, and getGroundHeight resolves y = 0.60
    const pos = new THREE.Vector3(2.55, 0.0, 2.25);
    const slideRes = physics.resolveCapsuleSlide(pos, 0.75, 0, 0.35, 1.75, 0.66);
    assert.equal(slideRes.hitWall, false);
    const stepTopY = physics.getGroundHeight(pos.x, pos.z, pos.y, 0.66);
    assert.ok(
      pos.x > 2.95 && stepTopY !== null && Math.abs(stepTopY - 0.6) < 0.05,
      `Expected capsule to step onto 0.60m block, got pos.x=${pos.x.toFixed(2)}, stepTopY=${stepTopY}`
    );

    // 2b. Tall 1.20m wall must block horizontal capsule movement
    const wallPos = new THREE.Vector3(-2.8, 0.0, 2.25);
    const wallRes = physics.resolveCapsuleSlide(wallPos, -1.2, 0, 0.35, 1.75, 0.66);
    assert.equal(wallRes.hitWall, true);
    assert.ok(wallPos.x >= -3.16, `Expected 1.20m wall to block capsule, got wallPos.x=${wallPos.x.toFixed(2)}`);

    // 3. Player sunk under slab thickness (footY = -0.75 at x=0, z=2.0) recovers upward onto y = 0.0
    const recoveredY = physics.recoverSunkSurfaceY(0, 2.0, -0.75, 1.75);
    assert.ok(
      recoveredY !== null && Math.abs(recoveredY - 0.0) < 0.06,
      `Expected sunk player recovery to y=0.0, got ${recoveredY}`
    );

    // 4. Player standing validly under highBridge at (-2.5, 0.0, -4.0) must NOT falsely teleport up onto bridge
    const tunnelCheck = physics.recoverSunkSurfaceY(-2.5, -4.0, 0.0, 1.75);
    assert.equal(tunnelCheck, null);

    slabNorth.geometry.dispose();
    slabSouth.geometry.dispose();
    basement.geometry.dispose();
    stepBlock.geometry.dispose();
    highBridge.geometry.dispose();
    tallWall.geometry.dispose();
    mat.dispose();
  });
});

describe('Part 1: AimPro GLB Visual Guides, Character Tonal Shaders, Crisp Edge Glow & Rigged GLB Cache', () => {
  it('builds un-fogged, un-tonemapped cyan head-level ribbons and ground grid overlays for GLB maps', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xbcb09e });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.4, 10), mat);
    floor.position.set(0, -0.2, 0);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 4.5, 0.4), mat);
    wall.position.set(0, 2.25, -4.8);
    root.add(floor, wall);
    root.updateMatrixWorld(true);

    const physics = new DriveMapPhysics(
      root,
      { minX: -6, maxX: 6, minZ: -6, maxZ: 6, floorY: 0 },
      'ascent'
    );
    const guides = physics.buildTacticalVisualGuides3D();

    let ribbonMatCount = 0;
    guides.headLineGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) {
        ribbonMatCount++;
        assert.equal(obj.material.fog, false);
        assert.equal(obj.material.toneMapped, false);
      }
    });
    assert.ok(ribbonMatCount >= 1);

    let gridMatCount = 0;
    guides.groundGridGroup.traverse((obj) => {
      if ((obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) && !Array.isArray(obj.material)) {
        gridMatCount++;
        assert.equal(obj.material.fog, false);
        assert.equal(obj.material.toneMapped, false);
      }
    });
    assert.ok(gridMatCount >= 2);

    guides.dispose();
    floor.geometry.dispose();
    wall.geometry.dispose();
    mat.dispose();
  });

  it('attaches aimpro_char_v2 tonal separation and tight rp_enemy_hl_v3 edge glow shaders cleanly', () => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x6f7582, roughness: 0.7 });
    const hlUniforms = createEnemyHighlightUniforms(true, '#ff2a55', {
      width: 1.25,
      intensity: 1.35,
      widenAtDistance: true,
    });

    attachEnemyHighlightShaderToMaterial(mat, hlUniforms);
    attachAimProCharacterShaderToMaterial(mat, 0.62);

    assert.equal(mat.userData.__rpEnemyHighlightAttached, true);
    assert.equal(mat.userData.__rpAimProCharShader, true);

    const cacheKey = mat.customProgramCacheKey();
    assert.ok(cacheKey.includes('rp_enemy_hl_v3'), `Expected rp_enemy_hl_v3 in ${cacheKey}`);
    assert.ok(cacheKey.includes('aimpro_char_v2_0.62'), `Expected aimpro_char_v2_0.62 in ${cacheKey}`);

    // Idempotent re-attach should not duplicate key tags
    attachEnemyHighlightShaderToMaterial(mat, hlUniforms);
    attachAimProCharacterShaderToMaterial(mat, 0.62);
    assert.equal(mat.customProgramCacheKey(), cacheKey);

    mat.dispose();
  });

  it('delivers snappy 0.15s crouch, emphasized gait bob/strafe lean, and fast 0.26s death collapse', () => {
    const ctrl = new CharacterAnimationController();

    // Snappy crouch reaches >80% within ~0.18s
    let crouchRes = ctrl.update({
      walkPhase: 0,
      speedRatio: 0,
      localMoveX: 0,
      localMoveZ: -1,
      idleTime: 0,
      dt: 0.06,
      isCrouching: true,
      weaponCategory: 'rifle',
    });
    for (let i = 0; i < 2; i++) {
      crouchRes = ctrl.update({
        walkPhase: 0,
        speedRatio: 0,
        localMoveX: 0,
        localMoveZ: -1,
        idleTime: (i + 1) * 0.06,
        dt: 0.06,
        isCrouching: true,
        weaponCategory: 'rifle',
      });
    }
    assert.ok(
      crouchRes.smoothCrouchWeight > 0.78,
      `Expected snappy 0.15s crouch weight > 0.78 after 0.18s, got ${crouchRes.smoothCrouchWeight}`
    );

    // Uncrouch and sprint laterally -> noticeable gait bob & strafe lean
    for (let i = 0; i < 10; i++) {
      ctrl.update({
        walkPhase: i * 0.4,
        speedRatio: 1.0,
        localMoveX: 1.0,
        localMoveZ: 0,
        idleTime: 0.5 + i * 0.03,
        dt: 0.03,
        isCrouching: false,
        isRunning: true,
        weaponCategory: 'rifle',
      });
    }
    const sprintRes = ctrl.update({
      walkPhase: 0, // cos(0)=1 -> peak upward bob
      speedRatio: 1.0,
      localMoveX: 1.0,
      localMoveZ: 0,
      idleTime: 0.9,
      dt: 0.03,
      isCrouching: false,
      isRunning: true,
      weaponCategory: 'rifle',
    });
    assert.ok(sprintRes.hipBobY > 0.025, `Expected noticeable gait bob > 0.025, got ${sprintRes.hipBobY}`);
    assert.ok(Math.abs(sprintRes.spineLeanRoll) > 0.08, `Expected crisp strafe lean, got ${sprintRes.spineLeanRoll}`);

    // Fast death collapse completes within ~0.28s
    let deathRes = sprintRes;
    for (let i = 0; i < 7; i++) {
      deathRes = ctrl.update({
        walkPhase: 0,
        speedRatio: 0,
        localMoveX: 0,
        localMoveZ: -1,
        idleTime: 1.0 + i * 0.04,
        dt: 0.04,
        isDead: true,
        deathDir: 1,
        weaponCategory: 'rifle',
      });
    }
    assert.equal(deathRes.state, 'death');
    assert.ok(deathRes.deathProgress > 0.92, `Expected fast death collapse > 0.92 in 0.28s, got ${deathRes.deathProgress}`);
    ctrl.dispose();
  });

  it('caches and clones optional rigged agent GLBs safely with SkinnedMesh + AnimationClips', () => {
    const root = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    const skeleton = new THREE.Skeleton([hips]);
    const geo = new THREE.BoxGeometry(0.4, 1.7, 0.3);
    const vCount = geo.attributes.position.count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(vCount * 4), 4));
    const weights = new Float32Array(vCount * 4);
    for (let i = 0; i < vCount; i++) weights[i * 4] = 1;
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    const mat = new THREE.MeshStandardMaterial({ color: 0x8899aa });
    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.add(hips);
    skinned.bind(skeleton);
    root.add(skinned);

    const idleClip = new THREE.AnimationClip('Idle', 1.0, [
      new THREE.VectorKeyframeTrack('.position', [0, 0.5, 1.0], [0, 0, 0, 0, 0.04, 0, 0, 0, 0]),
    ]);

    try {
      registerOptionalAgentGlbAsset('jett', {
        scene: root,
        animations: [idleClip],
        hasSkinnedMesh: true,
      });

      const cached = getCachedOptionalAgentGlbSync('jett');
      assert.ok(cached !== null);
      assert.equal(cached.hasSkinnedMesh, true);
      assert.equal(cached.animations.length, 1);

      const cloned = cloneOptionalAgentGlbScene(cached);
      assert.notEqual(cloned, cached.scene);
      let clonedSkinned: THREE.SkinnedMesh | null = null;
      cloned.traverse((obj) => {
        if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
          clonedSkinned = obj as THREE.SkinnedMesh;
        }
      });
      assert.ok(clonedSkinned !== null);
      assert.notEqual(clonedSkinned, skinned);
    } finally {
      registerOptionalAgentGlbAsset('jett', null);
      assert.equal(getCachedOptionalAgentGlbSync('jett'), null);
      geo.dispose();
      mat.dispose();
    }
  });
});

describe('AimPro Part 2: Weapon Skins, Gloves/GLB Priority, Audio Balance & Practice Ready', () => {
  it('assigns unique shader cache keys across all weapon skin themes for UV-less vmesh contrast', () => {
    const cacheKeys = new Set<string>();
    const mats: THREE.MeshStandardMaterial[] = [];

    try {
      for (const theme of WEAPON_SKIN_THEMES) {
        const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
        mats.push(mat);
        attachVmeshSkinContrastShader(mat, theme, 'vandal');
        assert.equal(mat.userData.__rpVmeshSkinAttached, true);
        const key = mat.customProgramCacheKey();
        assert.ok(key.includes(theme.id), `Cache key ${key} should include skin id ${theme.id}`);
        assert.ok(!cacheKeys.has(key), `Duplicate cache key detected: ${key}`);
        cacheKeys.add(key);

        // Idempotent re-attach preserves single hook
        attachVmeshSkinContrastShader(mat, theme, 'vandal');
        assert.equal(mat.customProgramCacheKey(), key);
      }
      assert.equal(cacheKeys.size, WEAPON_SKIN_THEMES.length);
    } finally {
      for (const m of mats) m.dispose();
    }
  });

  it('builds sculpted tapered forearms/black tactical gloves and prioritizes custom weapon GLB over legacy vmesh', () => {
    const vm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'reaver', 'test_p2', true);
    assert.ok(Array.isArray(vm.restPos) && vm.restPos.length === 3);
    assert.ok(Array.isArray(vm.adsPos) && vm.adsPos.length === 3);
    assert.ok(
      vm.restPos[0] > 0.12 && vm.restPos[1] < -0.04 && vm.restPos[1] > -0.14,
      'Expected elevated 70 deg Model FOV right-hand framing with visible character arms'
    );

    let handPartCount = 0;
    let latheArmCount = 0;
    let rawBoxHandParts = 0;
    vm.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry instanceof THREE.LatheGeometry) {
          latheArmCount++;
        }
        if (obj.userData?.isHandPart) {
          handPartCount++;
          if (obj.geometry instanceof THREE.BoxGeometry) {
            rawBoxHandParts++;
          }
        }
      }
    });
    assert.ok(latheArmCount >= 2, `Expected sculpted LatheGeometry forearms, got ${latheArmCount}`);
    assert.ok(handPartCount >= 10, `Expected articulated hand/glove parts, got ${handPartCount}`);
    assert.equal(rawBoxHandParts, 0, 'Expected zero boxy BoxGeometry primitives on hand/glove parts');

    const glbRoot = new THREE.Group();
    const glbGeo = new THREE.BoxGeometry(0.12, 0.22, 0.72);
    const glbMat = new THREE.MeshStandardMaterial({ color: 0x99aabb });
    glbRoot.add(new THREE.Mesh(glbGeo, glbMat));
    try {
      registerWeaponGlbAsset('vandal', {
        scene: glbRoot,
        boundingBox: new THREE.Box3().setFromObject(glbRoot),
      });
      const glbVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'prime', 'test_p2', true);
      assert.equal(glbVm.hasRealGlb, true, 'Weapon GLB must take automatic priority even when useLegacyVmesh is true');
    } finally {
      registerWeaponGlbAsset('vandal', null);
      glbGeo.dispose();
      glbMat.dispose();
    }
  });

  it('executes weapon fire, headshot hitmarker, and kill chime cleanly across processed_wav and synth_aimpro modes', () => {
    const prevMode = audioEngine.getAudioSourceMode();
    try {
      for (const mode of ['processed_wav', 'synth_aimpro'] as const) {
        audioEngine.setChannelSettings({ audioSourceMode: mode });
        assert.doesNotThrow(() => {
          audioEngine.playGunshot('vandal', 0, 0, false);
          audioEngine.playHitmarker(true);
          audioEngine.playHitmarker(false);
          audioEngine.playKillChime(2, true, false);
          audioEngine.playKillChime(5, true, true);
        });
      }
    } finally {
      audioEngine.setChannelSettings({ audioSourceMode: prevMode });
    }
  });

  it('preserves all 9 Practice submodes with instant zero-wait stats initialization', () => {
    const submodes = Object.keys(PRACTICE_SUBMODE_PRESETS);
    assert.equal(submodes.length, 9);
    for (const id of ['aim', 'moving', 'random', 'tracking', 'flick', 'recoil', 'headshot', 'timed', 'free']) {
      assert.ok(submodes.includes(id), `Missing practice submode preset: ${id}`);
    }

    const ctrl = new PracticeRangeController();
    ctrl.start({ subMode: 'aim' });
    assert.equal(ctrl.isActive(), true);
    const stats = ctrl.getStats();
    assert.equal(stats.score, 0);
    assert.equal(stats.shotsFired, 0);
    assert.equal(stats.kills, 0);
  });
});

describe('Full .glb Character & Weapon Replacement Pipeline (SkeletonUtils, AnimationMixer, Hitboxes & Auto-Normalization)', () => {
  const buildRiggedCharacterGlbScene = (scaleFactor = 100) => {
    const scene = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'mixamorig:Hips';
    hips.position.set(0, 0.9 * scaleFactor, 0);

    const spine = new THREE.Bone();
    spine.name = 'mixamorig:Spine';
    spine.position.set(0, 0.22 * scaleFactor, 0);
    hips.add(spine);

    const chest = new THREE.Bone();
    chest.name = 'mixamorig:Spine2';
    chest.position.set(0, 0.20 * scaleFactor, 0);
    spine.add(chest);

    const head = new THREE.Bone();
    head.name = 'mixamorig:Head';
    head.position.set(0, 0.26 * scaleFactor, 0);
    chest.add(head);

    const leftArm = new THREE.Bone();
    leftArm.name = 'mixamorig:LeftArm';
    leftArm.position.set(-0.20 * scaleFactor, 0.14 * scaleFactor, 0);
    chest.add(leftArm);

    const leftForeArm = new THREE.Bone();
    leftForeArm.name = 'mixamorig:LeftForeArm';
    leftForeArm.position.set(-0.24 * scaleFactor, 0, 0);
    leftArm.add(leftForeArm);

    const leftHand = new THREE.Bone();
    leftHand.name = 'mixamorig:LeftHand';
    leftHand.position.set(-0.22 * scaleFactor, 0, 0);
    leftForeArm.add(leftHand);

    const rightArm = new THREE.Bone();
    rightArm.name = 'mixamorig:RightArm';
    rightArm.position.set(0.20 * scaleFactor, 0.14 * scaleFactor, 0);
    chest.add(rightArm);

    const rightForeArm = new THREE.Bone();
    rightForeArm.name = 'mixamorig:RightForeArm';
    rightForeArm.position.set(0.24 * scaleFactor, 0, 0);
    rightArm.add(rightForeArm);

    const rightHand = new THREE.Bone();
    rightHand.name = 'mixamorig:RightHand';
    rightHand.position.set(0.16 * scaleFactor, -0.05 * scaleFactor, -0.24 * scaleFactor);
    rightForeArm.add(rightHand);

    const leftUpLeg = new THREE.Bone();
    leftUpLeg.name = 'mixamorig:LeftUpLeg';
    leftUpLeg.position.set(-0.11 * scaleFactor, -0.05 * scaleFactor, 0);
    hips.add(leftUpLeg);

    const leftLeg = new THREE.Bone();
    leftLeg.name = 'mixamorig:LeftLeg';
    leftLeg.position.set(0, -0.42 * scaleFactor, 0);
    leftUpLeg.add(leftLeg);

    const rightUpLeg = new THREE.Bone();
    rightUpLeg.name = 'mixamorig:RightUpLeg';
    rightUpLeg.position.set(0.11 * scaleFactor, -0.05 * scaleFactor, 0);
    hips.add(rightUpLeg);

    const rightLeg = new THREE.Bone();
    rightLeg.name = 'mixamorig:RightLeg';
    rightLeg.position.set(0, -0.42 * scaleFactor, 0);
    rightUpLeg.add(rightLeg);

    const bones = [
      hips,
      spine,
      chest,
      head,
      leftArm,
      leftForeArm,
      leftHand,
      rightArm,
      rightForeArm,
      rightHand,
      leftUpLeg,
      leftLeg,
      rightUpLeg,
      rightLeg,
    ];
    const skeleton = new THREE.Skeleton(bones);

    const bodyGeo = new THREE.BoxGeometry(0.45 * scaleFactor, 1.75 * scaleFactor, 0.32 * scaleFactor);
    bodyGeo.translate(0, 0.875 * scaleFactor, 0);
    const vCount = bodyGeo.attributes.position.count;
    bodyGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(vCount * 4), 4));
    const weights = new Float32Array(vCount * 4);
    for (let i = 0; i < vCount; i++) weights[i * 4] = 1;
    bodyGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));

    const mapTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const normalTex = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    const emissiveTex = new THREE.DataTexture(new Uint8Array([255, 64, 64, 255]), 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      map: mapTex,
      normalMap: normalTex,
      emissiveMap: emissiveTex,
      roughness: 0.65,
      metalness: 0.2,
    });

    const skinned = new THREE.SkinnedMesh(bodyGeo, mat);
    skinned.name = 'AgentSkinnedBody';
    skinned.add(hips);
    skinned.bind(skeleton);
    scene.add(skinned);

    const makeClip = (name: string, dy = 0) =>
      new THREE.AnimationClip(name, 0.8, [
        new THREE.VectorKeyframeTrack(
          'mixamorig:Hips.position',
          [0, 0.4, 0.8],
          [
            0,
            (0.9 + dy) * scaleFactor,
            0,
            0,
            (0.9 + dy + 0.02) * scaleFactor,
            0,
            0,
            (0.9 + dy) * scaleFactor,
            0,
          ]
        ),
      ]);

    const animations = [
      makeClip('Character_Idle', 0),
      makeClip('Character_Walk', 0),
      makeClip('Character_Run_Sprint', 0),
    ];

    return { scene, animations, bodyGeo, mat, mapTex, normalTex, emissiveTex };
  };

  it('prioritizes character .glb (including training_bot.glb), normalizes height to 1.75m, preserves PBR textures & SkeletonUtils clones, and tracks bone-linked hitZones + RightHand weapon', () => {
    const raw = buildRiggedCharacterGlbScene(100);
    try {
      registerOptionalAgentGlbAsset('jett', {
        scene: raw.scene,
        animations: raw.animations,
      });
      registerOptionalAgentGlbAsset('training_bot', {
        scene: raw.scene.clone(true),
        animations: raw.animations,
      });

      const cachedJett = getCachedOptionalAgentGlbSync('jett');
      assert.ok(cachedJett && cachedJett.boundingBox, 'Expected jett.glb to be registered in sync cache');
      assert.ok(
        Math.abs(cachedJett.boundingBox.min.y - 0) < 0.02,
        `Normalized character feet should sit at y=0, got ${cachedJett.boundingBox.min.y}`
      );
      const height = cachedJett.boundingBox.max.y - cachedJett.boundingBox.min.y;
      assert.ok(
        Math.abs(height - 1.75) < 0.05,
        `Normalized character height should be ~1.75m, got ${height}`
      );

      // Verify PBR texture color spaces and capped anisotropy (<= 4) are preserved
      let verifiedPbr = false;
      cachedJett.scene.traverse((obj) => {
        if (obj instanceof THREE.SkinnedMesh && obj.material instanceof THREE.MeshStandardMaterial) {
          assert.equal(obj.material.map?.colorSpace, THREE.SRGBColorSpace);
          assert.equal(obj.material.emissiveMap?.colorSpace, THREE.SRGBColorSpace);
          assert.equal(obj.material.normalMap?.colorSpace, THREE.NoColorSpace);
          assert.equal(obj.material.map?.anisotropy, 4);
          verifiedPbr = true;
        }
      });
      assert.equal(verifiedPbr, true);

      // Build two instances (Jett enemy + Practice training_bot) and verify independent SkeletonUtils.clone
      const agentA = buildAgentModel('defenders', 'jett');
      const botB = buildAgentModel('defenders', 'jett', undefined, { useTrainingBot: true });

      assert.equal(agentA.hasRiggedGlb?.(), true, 'Jett should mount rigged .glb');
      assert.equal(botB.hasRiggedGlb?.(), true, 'Training Bot should mount training_bot.glb');

      const ctrlA = agentA.getAnimController?.();
      const ctrlB = botB.getAnimController?.();
      assert.ok(ctrlA && ctrlB);
      assert.notEqual(
        ctrlA.getBone('head'),
        ctrlB.getBone('head'),
        'SkeletonUtils.clone must give each character instance independent bones'
      );

      // Verify AnimationMixer embedded clips + hybrid procedural bone supplementation for missing crouch/aimPitch
      agentA.updateLocomotion?.({
        walkPhase: 0.5,
        speedRatio: 0.9,
        localMoveX: 0,
        localMoveZ: -1,
        idleTime: 0,
        dt: 0.05,
        aimPitch: 0.45,
        weaponCategory: 'rifle',
      });
      assert.equal(agentA.getAnimState?.(), 'run');
      const standHeadY = agentA.headMesh.position.y;
      assert.ok(standHeadY > 1.35 && standHeadY < 1.85, `Expected standing head collider Y ~1.58m, got ${standHeadY}`);

      // Raycast against standing head collider
      agentA.root.updateMatrixWorld(true);
      const raycaster = new THREE.Raycaster(
        new THREE.Vector3(0, standHeadY, -2),
        new THREE.Vector3(0, 0, 1)
      );
      const standHits = raycaster.intersectObjects([agentA.headMesh, agentA.torsoMesh, agentA.leftLeg, agentA.rightLeg], true);
      assert.ok(standHits.length > 0, 'Raycast at standing head height must hit collider');
      assert.equal(standHits[0].object.userData.hitZone, 'head');

      // Crouch (no dedicated Crouch clip in raw.animations -> hybrid bone supplement lowers hips & bends knees)
      for (let i = 0; i < 15; i++) {
        agentA.updateLocomotion?.({
          walkPhase: 0,
          speedRatio: 0,
          isCrouching: true,
          localMoveX: 0,
          localMoveZ: -1,
          idleTime: 0.5,
          dt: 0.05,
          aimPitch: -0.35,
          weaponCategory: 'rifle',
        });
      }
      const crouchHeadY = agentA.headMesh.position.y;
      assert.ok(
        crouchHeadY < standHeadY - 0.15,
        `Crouched head collider must follow bone downward (stand=${standHeadY.toFixed(3)}, crouch=${crouchHeadY.toFixed(3)})`
      );

      // Verify RightHand bone tracking for 3P weapon socket
      const rhBone = ctrlA.getRightHandBone();
      assert.ok(rhBone, 'Expected RightHand bone to be auto-detected');
      const expectedRhPos = new THREE.Vector3();
      rhBone.getWorldPosition(expectedRhPos);
      agentA.root.worldToLocal(expectedRhPos);
      assert.ok(
        agentA.rightHandJoint.position.distanceTo(expectedRhPos) < 0.02,
        'RightHandSocket must track detected RightHand bone position'
      );
    } finally {
      registerOptionalAgentGlbAsset('jett', null);
      registerOptionalAgentGlbAsset('training_bot', null);
      raw.bodyGeo.dispose();
      raw.mat.dispose();
      raw.mapTex.dispose();
      raw.normalTex.dispose();
      raw.emissiveTex.dispose();
    }
  });

  it('auto-normalizes arbitrary weapon .glb orientation/scale, resolves <weaponId>_<skinId>.glb priority, plays AnimationMixer clips, and links mag/bolt sub-meshes', () => {
    // 1. Priority order check: <weaponId>_<skinId>.glb -> <weaponId>.glb
    const slugs = getWeaponGlbPrioritySlugs('vandal', 'prime');
    assert.deepEqual(slugs, ['vandal_prime', 'vandal']);

    // 2. Build a raw Blender/Sketchfab-style weapon GLB with barrel along +X and 100x cm scale
    const rawWepScene = new THREE.Group();
    const recGeo = new THREE.BoxGeometry(88, 18, 7); // 88cm along X, 18cm along Y, 7cm along Z
    const recMat = new THREE.MeshStandardMaterial({ color: 0xdddddd });
    const recMesh = new THREE.Mesh(recGeo, recMat);
    recMesh.name = 'Receiver_Main';
    rawWepScene.add(recMesh);

    const magGeo = new THREE.BoxGeometry(10, 22, 5);
    const magMesh = new THREE.Mesh(magGeo, recMat);
    magMesh.name = 'Vandal_Magazine_Submesh';
    magMesh.position.set(10, -14, 0);
    rawWepScene.add(magMesh);

    const boltGeo = new THREE.BoxGeometry(14, 4, 5);
    const boltMesh = new THREE.Mesh(boltGeo, recMat);
    boltMesh.name = 'Bolt_Carrier_Slide';
    boltMesh.position.set(5, 6, 0);
    rawWepScene.add(boltMesh);

    // Build a skin-specific GLB with embedded reload/fire/draw/inspect AnimationClips
    const animatedSkinScene = rawWepScene.clone(true);
    const makeWepClip = (name: string) =>
      new THREE.AnimationClip(name, 0.5, [
        new THREE.VectorKeyframeTrack('.position', [0, 0.25, 0.5], [0, 0, 0, 0, 0, 0.04, 0, 0, 0]),
      ]);
    const skinClips = [
      makeWepClip('Weapon_Draw'),
      makeWepClip('Weapon_Fire'),
      makeWepClip('Weapon_Reload'),
      makeWepClip('Weapon_Inspect'),
    ];

    const prevSkin = getWeaponSkinId('vandal');
    try {
      // Register base vandal.glb (no clips -> tests mag/bolt sub-mesh auto-linking into magazineGroup/boltGroup)
      registerWeaponGlbAsset('vandal', {
        scene: rawWepScene,
        animations: [],
      });

      const baseVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'standard', 'test_glb', true);
      assert.equal(baseVm.hasRealGlb, true);
      assert.equal(baseVm.glbSlug, 'vandal');

      // Check auto-normalized bounding box length along Z (~0.82m for Vandal)
      const normRoot = baseVm.weaponBodyGroup.getObjectByName('realWeaponGlb');
      assert.ok(normRoot, 'Expected mounted realWeaponGlb');
      const box = new THREE.Box3().setFromObject(normRoot);
      const size = box.getSize(new THREE.Vector3());
      assert.ok(
        Math.abs(size.z - WEAPON_TARGET_LENGTH_M.vandal) < 0.12,
        `Normalized Vandal GLB Z-length (${size.z.toFixed(3)}m) should match target ${WEAPON_TARGET_LENGTH_M.vandal}m`
      );
      assert.ok(size.z > size.y && size.y >= size.x, 'Barrel must be aligned along Z and height along Y');

      // Because base vandal.glb has no reload/fire clips, Magazine & Bolt sub-meshes must be auto-linked into magazineGroup & boltGroup
      assert.ok(
        (baseVm.glbLinkedMagNodes?.length ?? 0) >= 1,
        'Expected Vandal_Magazine_Submesh to be auto-reparented into magazineGroup'
      );
      assert.ok(
        (baseVm.glbLinkedBoltNodes?.length ?? 0) >= 1,
        'Expected Bolt_Carrier_Slide to be auto-reparented into boltGroup'
      );

      // Now register vandal_prime.glb with embedded AnimationClips and verify skin priority + AnimationMixer playback
      registerWeaponGlbAsset('vandal_prime', {
        scene: animatedSkinScene,
        animations: skinClips,
      });

      const primeVm = buildWeaponViewModel('vandal', 'jett', undefined, undefined, undefined, 'prime', 'test_glb', true);
      assert.equal(primeVm.hasRealGlb, true);
      assert.equal(primeVm.glbSlug, 'vandal_prime', 'Skin-specific vandal_prime.glb must take priority over vandal.glb');
      assert.equal(primeVm.hasGlbClip?.('draw'), true);
      assert.equal(primeVm.hasGlbClip?.('fire'), true);
      assert.equal(primeVm.hasGlbClip?.('reload'), true);
      assert.equal(primeVm.hasGlbClip?.('inspect'), true);
      assert.equal(primeVm.playGlbClip?.('reload', 2.2), true);
      primeVm.updateGlbMixer?.(0.1);

      // Verify 3rd-person held weapon on character also mounts vandal_prime.glb when Prime skin is equipped
      unlockSkin('prime');
      setWeaponSkinId('vandal', 'prime');
      const actor = buildAgentModel('attackers', 'jett', undefined, { initialWeaponId: 'vandal' });
      const tpGlb = actor.weaponGroup.getObjectByName('tpWeaponGlb_vandal');
      assert.ok(tpGlb, '3rd-person weaponGroup should mount normalized weapon GLB');
      assert.equal(tpGlb.userData.weaponGlbSlug, 'vandal_prime');
    } finally {
      setWeaponSkinId('vandal', prevSkin);
      registerWeaponGlbAsset('vandal', null);
      registerWeaponGlbAsset('vandal_prime', null);
      recGeo.dispose();
      magGeo.dispose();
      boltGeo.dispose();
      recMat.dispose();
    }
  });
});

describe('Ascent Rear Cliff Attacker Spawn & Slope/Crate Anti-Penetration Physics', () => {
  it('places Ascent Attacker spawns on the rear cliff terrace and guards the cliff edge while allowing A-Heaven elevations', () => {
    const meta = JSON.parse(
      fs.readFileSync(path.resolve('public/models/maps/drive_ascent.meta.json'), 'utf8')
    );
    assert.ok(meta.bounds.maxZ >= 74, `Ascent bounds.maxZ (${meta.bounds.maxZ}) must cover rear cliff terrace`);
    assert.ok(Array.isArray(meta.attackerSpawns) && meta.attackerSpawns.length >= 5);
    for (const sp of meta.attackerSpawns) {
      assert.ok(sp.z >= 66 && sp.z <= 73, `Attacker spawn z=${sp.z} should be on the rear cliff terrace`);
      assert.ok(sp.x >= -17 && sp.x <= -8, `Attacker spawn x=${sp.x} should be on the rear cliff terrace`);
    }

    const root = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial());
    floor.rotation.x = -Math.PI / 2;
    floor.userData.__isCollidable = true;
    root.add(floor);
    const phys = new DriveMapPhysics(root, meta.bounds, 'ascent');

    assert.equal(phys.isWithinOfficialMapFootprint(-13.5, 1.5, 71.0, true), true);
    assert.equal(phys.isWithinOfficialMapFootprint(-13.5, 1.5, 75.5, true), false);
    assert.equal(phys.isWithinOfficialMapFootprint(-5.0, 1.5, 72.0, true), false);
    assert.equal(phys.isWithinOfficialMapFootprint(32.0, 5.8, -42.5, true), true);
    assert.equal(phys.isWithinOfficialMapFootprint(56.0, 6.4, -25.0, true), true);
  });

  it('supports inverted-winding crate tops and ramps without dropping through to the floor underneath', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial();

    const floorGeo = new THREE.PlaneGeometry(20, 20);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, mat);
    floorMesh.userData.__isCollidable = true;
    root.add(floorMesh);

    const crateTopGeo = new THREE.PlaneGeometry(2.4, 2.4);
    crateTopGeo.rotateX(Math.PI / 2);
    const crateTopMesh = new THREE.Mesh(crateTopGeo, mat);
    crateTopMesh.position.set(0, 1.25, 0);
    crateTopMesh.userData.__isCollidable = true;
    root.add(crateTopMesh);

    const rampGeo = new THREE.PlaneGeometry(3.0, Math.hypot(4.0, 2.0));
    rampGeo.rotateX(Math.PI / 2 - Math.atan2(2.0, 4.0));
    const rampMesh = new THREE.Mesh(rampGeo, mat);
    rampMesh.position.set(0, 1.0, 6.0);
    rampMesh.userData.__isCollidable = true;
    root.add(rampMesh);

    root.updateMatrixWorld(true);
    const phys = new DriveMapPhysics(
      root,
      { minX: -12, maxX: 12, minZ: -12, maxZ: 12, floorY: 0 },
      'ascent'
    );

    const crateGy = phys.getGroundHeight(0, 0, 1.25, 0.66, 1.2);
    assert.ok(crateGy !== null && Math.abs(crateGy - 1.25) < 0.05, `Expected crate top 1.25m, got ${crateGy}`);

    const landGy = phys.getGroundHeight(0, 0, 1.5, 0.24, 1.1);
    assert.ok(landGy !== null && Math.abs(landGy - 1.25) < 0.05, `Expected swept landing 1.25m, got ${landGy}`);

    const recY = phys.recoverSunkSurfaceY(0, 0, 0.6, 1.75);
    assert.ok(recY !== null && Math.abs(recY - 1.25) < 0.05, `Expected sunk recovery to 1.25m, got ${recY}`);

    let curY = phys.getGroundHeight(0, 4.5, 0.3, 0.66) ?? 0;
    for (let z = 4.6; z <= 7.5; z += 0.2) {
      const nextGy = phys.getGroundHeight(0, z, curY, 0.66, curY);
      assert.ok(nextGy !== null && nextGy >= curY - 0.05, `Ramp dropped at z=${z.toFixed(1)}: ${curY} -> ${nextGy}`);
      curY = nextGy;
    }
    assert.ok(curY > 1.5, `Expected climbing ramp above 1.5m, ended at ${curY}`);

    floorGeo.dispose();
    crateTopGeo.dispose();
    rampGeo.dispose();
    mat.dispose();
  });

  it('blocks airborne capsules from penetrating horizontally through the side wall of a hollow crate', () => {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial();

    const floorGeo = new THREE.PlaneGeometry(20, 20);
    floorGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, mat);
    floor.userData.__isCollidable = true;
    root.add(floor);

    const crateGeo = new THREE.BoxGeometry(2.0, 1.3, 2.0);
    const crate = new THREE.Mesh(crateGeo, mat);
    crate.position.set(0, 0.65, -3.0);
    crate.userData.__isCollidable = true;
    root.add(crate);

    root.updateMatrixWorld(true);
    const phys = new DriveMapPhysics(
      root,
      { minX: -12, maxX: 12, minZ: -12, maxZ: 12, floorY: 0 },
      'ascent'
    );

    const airPos = new THREE.Vector3(0, 0.72, -1.4);
    for (let i = 0; i < 12; i++) {
      phys.resolveCapsuleSlide(airPos, 0, -0.15, 0.35, 1.75, 0.64, false);
    }
    assert.ok(
      airPos.z >= -1.68,
      `Airborne capsule should stop outside crate wall (z >= -1.68), got z=${airPos.z.toFixed(2)}`
    );

    const topPos = new THREE.Vector3(0, 1.34, -1.4);
    for (let i = 0; i < 12; i++) {
      phys.resolveCapsuleSlide(topPos, 0, -0.15, 0.35, 1.75, 0.64, false);
    }
    assert.ok(topPos.z < -2.4, `High jump should clear crate top, got z=${topPos.z.toFixed(2)}`);
    const topSupport = phys.getGroundHeight(topPos.x, topPos.z, topPos.y, 0.24, 1.25);
    assert.ok(
      topSupport !== null && Math.abs(topSupport - 1.3) < 0.05,
      `Expected solid crate top support at 1.30m, got ${topSupport}`
    );

    floorGeo.dispose();
    crateGeo.dispose();
    mat.dispose();
  });
});

describe('3D Selected Character Arm-Only Extraction & First-Person Mounting', () => {
  it('extracts compact, wrist-anchored left & right arm-only geometries with UVs and material groups from real agent .vmesh files', () => {
    for (const agentId of ['viper', 'jett', 'veto'] as const) {
      const filePath = path.resolve(`public/models/agents/${agentId}.vmesh`);
      const buf = fs.readFileSync(filePath);
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const vmesh = parseVmeshBuffer(ab, true);
      assert.ok(vmesh, `${agentId}.vmesh must parse cleanly`);

      const fullVerts = vmesh.fullGeometry.attributes.position.count;
      const rightArm = vmesh.rightArmGeometry;
      const leftArm = vmesh.leftArmGeometry;

      assert.ok(rightArm, `${agentId} rightArmGeometry must be extracted`);
      assert.ok(leftArm, `${agentId} leftArmGeometry must be extracted`);

      for (const [side, geo] of [
        ['right', rightArm],
        ['left', leftArm],
      ] as const) {
        const armVerts = geo.attributes.position.count;
        assert.ok(
          armVerts > 120 && armVerts < fullVerts * 0.45,
          `${agentId} ${side} arm vertex count (${armVerts}) should be a compact subset of full mesh (${fullVerts})`
        );
        assert.ok(geo.attributes.uv, `${agentId} ${side} arm must preserve UV coordinates`);
        assert.ok(geo.groups.length >= 1, `${agentId} ${side} arm must preserve material groups`);
        geo.computeBoundingBox();
        const bb = geo.boundingBox!;
        assert.ok(
          bb.min.z < 0 && bb.max.z > 0.15,
          `${agentId} ${side} arm should be wrist-anchored near origin with forearm extending +Z (z: [${bb.min.z.toFixed(3)}, ${bb.max.z.toFixed(3)}])`
        );
      }

      vmesh.fullGeometry.dispose();
      rightArm.dispose();
      leftArm.dispose();
    }
  });

  it('extracts left and right 3D arm meshes with preserved materials from humanoid .glb scenes', () => {
    const humanoid = new THREE.Group();
    const torsoMat = new THREE.MeshStandardMaterial({ color: 0x334455, name: 'TorsoMat' });
    const armMat = new THREE.MeshStandardMaterial({ color: 0x22cc88, name: 'ArmSleeveMat' });

    const torsoGeo = new THREE.BoxGeometry(0.32, 1.72, 0.22, 4, 12, 4);
    const torso = new THREE.Mesh(torsoGeo, torsoMat);
    torso.position.set(0, 0.86, 0);
    humanoid.add(torso);

    // Right arm in A-pose (character's right is +X when facing -Z)
    const rightArmGeo = new THREE.CylinderGeometry(0.055, 0.042, 0.62, 14, 14);
    const rightArmMesh = new THREE.Mesh(rightArmGeo, armMat);
    rightArmMesh.position.set(0.34, 1.05, -0.02);
    rightArmMesh.rotation.z = 0.48;
    humanoid.add(rightArmMesh);

    // Left arm in A-pose (-X)
    const leftArmGeo = new THREE.CylinderGeometry(0.055, 0.042, 0.62, 14, 14);
    const leftArmMesh = new THREE.Mesh(leftArmGeo, armMat);
    leftArmMesh.position.set(-0.34, 1.05, -0.02);
    leftArmMesh.rotation.z = -0.48;
    humanoid.add(leftArmMesh);

    humanoid.updateMatrixWorld(true);
    const extracted = extractAgentGlbArmParts(humanoid);

    assert.ok(extracted.right, 'Expected extracted right arm part from GLB');
    assert.ok(extracted.left, 'Expected extracted left arm part from GLB');
    assert.ok(extracted.right.geometry.attributes.position.count >= 24);
    assert.ok(extracted.left.geometry.attributes.position.count >= 24);
    assert.equal((extracted.right.material as THREE.MeshStandardMaterial).name, 'ArmSleeveMat');
    assert.equal((extracted.left.material as THREE.MeshStandardMaterial).name, 'ArmSleeveMat');

    extracted.right.geometry.dispose();
    extracted.left.geometry.dispose();
    torsoGeo.dispose();
    rightArmGeo.dispose();
    leftArmGeo.dispose();
    torsoMat.dispose();
    armMat.dispose();
  });

  it('mounts extracted 3D character arms onto buildWeaponViewModel and hides procedural fallback arm geometry', () => {
    const filePath = path.resolve('public/models/agents/viper.vmesh');
    const buf = fs.readFileSync(filePath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const viperVmesh = parseVmeshBuffer(ab, true);
    assert.ok(viperVmesh, 'viper.vmesh must parse cleanly');

    const vm = buildWeaponViewModel('ghost', 'viper', undefined, undefined, undefined, 'standard', 'test_arm', true);
    assert.equal(typeof vm.mountAgentArmVmesh, 'function');

    const mounted = vm.mountAgentArmVmesh!(viperVmesh);
    assert.equal(mounted, true);
    assert.equal(vm.hasRealAgentArms, true);

    const rightExtracted = vm.rightArmGroup.getObjectByName('extractedAgentRightArm');
    assert.ok(rightExtracted, 'extractedAgentRightArm mesh must be mounted in rightArmGroup');
    assert.equal(rightExtracted.userData.isExtractedAgentArm, true);
    assert.equal(rightExtracted.userData.extractedAgentId, 'viper');

    const fallbackParts = vm.rightArmGroup.children.filter((c) => c.userData.isProceduralArmFallback);
    assert.ok(fallbackParts.length >= 1, 'Procedural fallback arm parts should exist before hiding');
    for (const fb of fallbackParts) {
      assert.equal(fb.visible, false, 'Procedural fallback arm part must be hidden once real 3D character arm is mounted');
    }

    viperVmesh.fullGeometry.dispose();
    viperVmesh.rightArmGeometry?.dispose();
    viperVmesh.leftArmGeometry?.dispose();
  });
});

describe('Matchmaking & 11-Map 3D Pool: Random Map Selection, Random Sides, PvP First with Bot Backfill', () => {
  it('picks random maps across all 11 bundled full-3D maps in MAP_IDS without getting stuck on Ascent', () => {
    const seen = new Set<string>();
    let prev: string | null = null;
    for (let i = 0; i < 120; i++) {
      const picked = pickRandomMapId();
      assert.ok(MAP_IDS.includes(picked), `Unexpected map id ${picked}`);
      assert.ok(DRIVE_GLB_MAP_IDS.has(picked), `${picked} must be in DRIVE_GLB_MAP_IDS`);
      if (prev !== null) {
        assert.notEqual(picked, prev, `pickRandomMapId() should avoid immediate repeat (${picked})`);
      }
      prev = picked;
      seen.add(picked);
    }
    assert.ok(seen.size >= 9, `Expected pickRandomMapId() to cover nearly all 11 maps, got ${seen.size}`);
    assert.ok(
      [...seen].some((id) => id !== 'ascent'),
      'pickRandomMapId() must select maps other than ascent'
    );
  });

  it('ships valid GLB 2.0 + metadata under Cloudflare 25 MiB cap for all 11 maps (including 3-site Haven & Lotus)', () => {
    for (const mapId of MAP_IDS) {
      const glbPath = path.resolve(process.cwd(), `public/models/maps/drive_${mapId}.glb`);
      const metaPath = path.resolve(process.cwd(), `public/models/maps/drive_${mapId}.meta.json`);
      assert.ok(fs.existsSync(glbPath), `Missing ${glbPath}`);
      assert.ok(fs.existsSync(metaPath), `Missing ${metaPath}`);
      const stat = fs.statSync(glbPath);
      assert.ok(stat.size > 500_000, `${mapId} GLB unexpectedly tiny (${stat.size})`);
      assert.ok(stat.size < 25 * 1024 * 1024, `${mapId} GLB exceeds Cloudflare 25 MiB cap (${stat.size})`);
      const fd = fs.openSync(glbPath, 'r');
      const hdr = Buffer.alloc(4);
      fs.readSync(fd, hdr, 0, 4, 0);
      fs.closeSync(fd);
      assert.equal(hdr.toString('ascii'), 'glTF', `${mapId} must have valid glTF binary magic`);

      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      const expectedSites = mapId === 'haven' || mapId === 'lotus' ? 3 : 2;
      assert.equal(meta.sites?.length, expectedSites, `${mapId} should have ${expectedSites} sites`);
      assert.ok(meta.attackerSpawns?.length >= 3, `${mapId} missing attacker spawns`);
      assert.ok(meta.defenderSpawns?.length >= 3, `${mapId} missing defender spawns`);
      assert.ok(meta.waypoints?.length >= 10, `${mapId} missing waypoints`);

      if (mapId !== 'ascent') {
        const glbBuf = fs.readFileSync(glbPath);
        const jsonLen = glbBuf.readUInt32LE(12);
        const gltf = JSON.parse(glbBuf.subarray(20, 20 + jsonLen).toString('utf8'));
        assert.ok(
          gltf.extensionsUsed?.includes('KHR_mesh_quantization'),
          `${mapId} GLB must use KHR_mesh_quantization`
        );
        assert.ok(
          (gltf.nodes?.length ?? 0) >= 3500,
          `${mapId} GLB must retain full architectural mesh instances (got ${gltf.nodes?.length})`
        );
        const blendMats = (gltf.materials || []).filter((m: any) => m.alphaMode === 'BLEND');
        assert.equal(blendMats.length, 0, `${mapId} GLB should not export transparent BLEND materials`);

        const mask = meta.officialPlayableMask;
        assert.ok(mask && mask.bitsB64, `${mapId} must include officialPlayableMask`);
        const rawBits = Buffer.from(mask.bitsB64, 'base64');
        const inOfficialMask = (x: number, z: number) => {
          const u = (z + mask.centerTz) * 100.0 * mask.xMul + mask.xAdd;
          const v = (x + mask.centerTx) * 100.0 * mask.yMul + mask.yAdd;
          if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
          const gx = Math.min(mask.width - 1, Math.max(0, Math.floor(u * mask.width)));
          const gz = Math.min(mask.height - 1, Math.max(0, Math.floor(v * mask.height)));
          const bit = gz * mask.width + gx;
          return (rawBits[bit >> 3] & (1 << (bit & 7))) !== 0;
        };
        for (const sp of meta.attackerSpawns) {
          assert.ok(inOfficialMask(sp.x, sp.z), `${mapId} attacker spawn (${sp.x},${sp.z}) must lie inside official VALORANT minimap mask`);
        }
        for (const sp of meta.defenderSpawns) {
          assert.ok(inOfficialMask(sp.x, sp.z), `${mapId} defender spawn (${sp.x},${sp.z}) must lie inside official VALORANT minimap mask`);
        }
        for (const site of meta.sites) {
          assert.ok(inOfficialMask(site.x, site.z), `${mapId} site ${site.id} (${site.x},${site.z}) must lie inside official VALORANT minimap mask`);
        }
      }
    }
  });

  it('uses random 11-map pool in SupabaseMatchmaker, never auto-backfills bots on idle timer, and supports manual bot backfill', async () => {
    const mm = new SupabaseMatchmaker();
    let latestStatus: any = null;
    const matchedResults: any[] = [];

    await mm.startQueue({
      userId: 'user_test_1',
      displayTag: 'TEST#1234',
      peerId: 'valp-test1234',
      mode: 'tactical',
      queueType: 'unrated',
      isCompetitive: false,
      mapPref: 'random',
      botBackfillTimeoutSec: 12,
      onStatus: (st) => {
        latestStatus = st;
      },
      onMatched: (res) => {
        matchedResults.push(res);
      },
    });

    assert.ok(latestStatus, 'Should emit initial matchmaking queue status');
    assert.equal(latestStatus.mapPref, 'random');
    assert.equal(latestStatus.botBackfillInSec, 0, 'Automatic timer-based bot backfill must be disabled');
    assert.equal(matchedResults.length, 0, 'Match must not auto-start with bots without explicit user action');

    mm.forceStartWithBots();
    assert.equal(matchedResults.length, 1, 'Explicit forceStartWithBots should complete match');
    const matchedResult = matchedResults[0];
    assert.ok(MAP_IDS.includes(matchedResult.mapId), `Matched mapId ${matchedResult.mapId} must be in 11-map pool`);
    assert.equal(matchedResult.fillBots, true);
    assert.equal(matchedResult.expectedHumanCount, 1);
    mm.cancel();
  });

  const makeTestPeerCallbacks = (onSnap: (snap: any) => void) => ({
    onWelcome: (_clientId: string, snap: any) => onSnap(snap),
    onSnapshot: (snap: any) => onSnap(snap),
    onTracer: () => {},
    onHitConfirm: () => {},
    onDamaged: () => {},
    onAbilityFx: () => {},
    onChat: () => {},
    onDisconnect: () => {},
  });

  it('evicts auto-bots so matched human players never become spectators and teams stay balanced', () => {
    let latestSnapshot: any = null;
    const transport = new PeerMatchTransport(
      makeTestPeerCallbacks((snap) => {
        latestSnapshot = snap;
      })
    );

    transport.connectAndJoin({
      roomId: 'mm_test_no_spec_4p',
      name: 'Host#0001',
      userId: 'uid_host',
      displayTag: 'Host#0001',
      role: 'player',
      team: 'random',
      agentId: 'jett',
      mode: 'tactical',
      queueType: 'unrated',
      fillBots: true,
      initialMapId: 'ascent',
      preferHost: true,
      autoStartAgentSelect: true,
      expectedHumanCount: 4,
      localOnly: true,
    });

    assert.ok(latestSnapshot, 'Host should emit initial room snapshot');
    assert.equal(latestSnapshot.phase, 'agentSelect');

    for (let i = 2; i <= 4; i++) {
      transport.injectClientMessageForTest(`guest_cid_${i}`, {
        type: 'room:join',
        roomId: 'mm_test_no_spec_4p',
        name: `Guest${i}#000${i}`,
        userId: `uid_guest_${i}`,
        displayTag: `Guest${i}#000${i}`,
        role: 'player',
        team: 'random',
        agentId: 'sova',
        mode: 'tactical',
        queueType: 'unrated',
        fillBots: true,
      });
    }

    const humans = latestSnapshot.players.filter((p: any) => !p.isBot);
    const bots = latestSnapshot.players.filter((p: any) => p.isBot);
    const spectators = latestSnapshot.players.filter((p: any) => p.role === 'spectator');
    assert.equal(humans.length, 4, 'All 4 matched humans must be present');
    assert.equal(spectators.length, 0, 'No matched human may be forced into spectator mode');
    assert.ok(humans.every((p: any) => p.role === 'player'), 'Every matched human must have role="player"');
    const atkHumans = humans.filter((p: any) => p.team === 'attackers').length;
    const defHumans = humans.filter((p: any) => p.team === 'defenders').length;
    assert.equal(atkHumans, 2, 'Matched humans must be balanced (2 Attackers)');
    assert.equal(defHumans, 2, 'Matched humans must be balanced (2 Defenders)');
    assert.equal(humans.length + bots.length, 10, 'Total active slots must remain 10 (4 humans + 6 bots)');

    // Reconnecting guest with same userId and new clientId must reclaim slot without turning into spectator
    transport.injectClientMessageForTest('guest_cid_2_reconnected', {
      type: 'room:join',
      roomId: 'mm_test_no_spec_4p',
      name: 'Guest2#0002',
      userId: 'uid_guest_2',
      displayTag: 'Guest2#0002',
      role: 'player',
      team: 'random',
      agentId: 'sova',
      mode: 'tactical',
      queueType: 'unrated',
      fillBots: true,
    });
    const humansAfterReconnect = latestSnapshot.players.filter((p: any) => !p.isBot);
    assert.equal(humansAfterReconnect.length, 4, 'Reconnect with same userId must replace stale human slot');
    assert.equal(
      latestSnapshot.players.filter((p: any) => p.role === 'spectator').length,
      0,
      'Reconnecting human must not become spectator'
    );

    // Fill remaining 6 human slots (total 10 humans): all 10 must be players, 0 bots, 0 spectators
    for (let i = 5; i <= 10; i++) {
      transport.injectClientMessageForTest(`guest_cid_${i}`, {
        type: 'room:join',
        roomId: 'mm_test_no_spec_4p',
        name: `Guest${i}#000${i}`,
        userId: `uid_guest_${i}`,
        displayTag: `Guest${i}#000${i}`,
        role: 'player',
        team: 'random',
        agentId: 'reyna',
        mode: 'tactical',
        queueType: 'unrated',
        fillBots: true,
      });
    }
    const all10Humans = latestSnapshot.players.filter((p: any) => !p.isBot);
    const remainingBots = latestSnapshot.players.filter((p: any) => p.isBot);
    assert.equal(all10Humans.length, 10, 'All 10 matched humans must fit in the match');
    assert.equal(remainingBots.length, 0, 'All auto-bots must be evicted when 10 humans join');
    assert.equal(
      latestSnapshot.players.filter((p: any) => p.role === 'spectator').length,
      0,
      'Zero spectators in a 10-human match'
    );
    assert.equal(all10Humans.filter((p: any) => p.team === 'attackers').length, 5);
    assert.equal(all10Humans.filter((p: any) => p.team === 'defenders').length, 5);

    transport.disconnect();
  });

  it('holds agentSelect when Host locks in before expected matched guest arrives, then advances once both lock in', () => {
    let latestSnapshot: any = null;
    const transport = new PeerMatchTransport(
      makeTestPeerCallbacks((snap) => {
        latestSnapshot = snap;
      })
    );

    transport.connectAndJoin({
      roomId: 'mm_test_grace_2p',
      name: 'Host#0001',
      userId: 'uid_host_grace',
      displayTag: 'Host#0001',
      role: 'player',
      team: 'random',
      agentId: 'jett',
      mode: 'tactical',
      queueType: 'swiftplay',
      fillBots: false,
      initialMapId: 'ascent',
      preferHost: true,
      autoStartAgentSelect: true,
      expectedHumanCount: 2,
      localOnly: true,
    });

    assert.equal(latestSnapshot.phase, 'agentSelect');

    // Host locks in before Guest #2 joins — must stay in agentSelect during grace period
    transport.send({ type: 'room:selectAgent', agentId: 'jett', lock: true });
    assert.equal(
      latestSnapshot.phase,
      'agentSelect',
      'Agent select must wait for expected matched guests instead of launching Round 1 immediately'
    );

    // Guest #2 arrives and locks in
    transport.injectClientMessageForTest('guest_grace_2', {
      type: 'room:join',
      roomId: 'mm_test_grace_2p',
      name: 'Guest2#0002',
      userId: 'uid_guest_grace_2',
      displayTag: 'Guest2#0002',
      role: 'player',
      team: 'random',
      agentId: 'omen',
      mode: 'tactical',
      queueType: 'swiftplay',
      fillBots: false,
    });
    const guest2 = latestSnapshot.players.find((p: any) => p.userId === 'uid_guest_grace_2');
    assert.ok(guest2, 'Guest #2 must join room');
    assert.equal(guest2.role, 'player', 'Guest #2 must join as player, not spectator');

    transport.injectClientMessageForTest('guest_grace_2', {
      type: 'room:selectAgent',
      agentId: 'omen',
      lock: true,
    });
    assert.equal(
      latestSnapshot.phase,
      'buy',
      'Once all expected matched humans arrive and lock in, match must advance to buy phase'
    );

    transport.disconnect();
  });

  it('mirrors agent icons horizontally so both left and right sides face toward screen center', () => {
    for (const agId of ['jett', 'sova', 'sage', 'phoenix', 'hush', 'miks', 'oishi', 'ube', 'ito'] as const) {
      assert.equal(
        shouldFlipAgentIconTowardCenter(agId, 'left'),
        false,
        `${agId} naturally faces right so left side stays unflipped toward center`
      );
      assert.equal(
        shouldFlipAgentIconTowardCenter(agId, 'right'),
        true,
        `${agId} naturally faces right so right side must flip horizontally toward center`
      );
    }
    // Cypher's official displayicon faces left natively, so left flips and right stays unflipped
    assert.equal(shouldFlipAgentIconTowardCenter('cypher', 'left'), true);
    assert.equal(shouldFlipAgentIconTowardCenter('cypher', 'right'), false);
  });
});

describe('Yuri (oishi) Custom 3D GLB with Baked Front + Back Textures', () => {
  it('ships valid GLB 2.0 under 25 MiB with embedded front/back atlas texture, full UVs, and extractable 1st-person arms', async () => {
    const spec = CUSTOM_GLB_AGENTS.oishi;
    assert.ok(spec, 'CUSTOM_GLB_AGENTS.oishi must be defined');
    assert.equal(spec.projTextureUrl, undefined, 'Stale old-mesh frontal projection must be removed');
    assert.equal(spec.projCalib, undefined, 'Stale old-mesh projCalib must be removed');

    const glbPath = path.resolve(process.cwd(), 'public/models/agents/oishi.glb');
    assert.ok(fs.existsSync(glbPath), 'public/models/agents/oishi.glb must exist');
    const buf = fs.readFileSync(glbPath);
    assert.ok(buf.byteLength > 100_000, 'oishi.glb must contain mesh + texture data');
    assert.ok(buf.byteLength < 25 * 1024 * 1024, 'oishi.glb must remain under Cloudflare Pages 25 MiB limit');
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', 'Must have valid glTF binary magic');

    const [{ NodeIO }, { ALL_EXTENSIONS }, { MeshoptDecoder }] = await Promise.all([
      import('@gltf-transform/core'),
      import('@gltf-transform/extensions'),
      import('meshoptimizer'),
    ]);
    await MeshoptDecoder.ready;
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    const doc = await io.read(glbPath);
    const rootDoc = doc.getRoot();
    const textures = rootDoc.listTextures();
    assert.ok(textures.length >= 1, 'GLB must embed baseColor texture image');
    assert.ok(
      textures[0].getMimeType() === 'image/webp' || textures[0].getMimeType() === 'image/jpeg',
      `Expected embedded WebP or JPEG texture, got ${textures[0].getMimeType()}`
    );

    const meshNode = rootDoc.listNodes().find((n) => n.getMesh() !== null);
    assert.ok(meshNode, 'oishi.glb must contain a mesh node');
    const prim = meshNode.getMesh()!.listPrimitives()[0];
    const uvAcc = prim.getAttribute('TEXCOORD_0');
    const posAcc = prim.getAttribute('POSITION');
    const normAcc = prim.getAttribute('NORMAL');
    const idxAcc = prim.getIndices();
    assert.ok(uvAcc, 'GLB must include TEXCOORD_0 UVs');
    assert.ok(posAcc && normAcc && idxAcc, 'GLB must include POSITION, NORMAL, and indices');

    const worldMat = new THREE.Matrix4().fromArray(meshNode.getWorldMatrix());
    const normalMat = new THREE.Matrix3().getNormalMatrix(worldMat);

    const vCount = posAcc.getCount();
    const uvs = new Float32Array(vCount * 2);
    const pos = new Float32Array(vCount * 3);
    const norms = new Float32Array(vCount * 3);
    const tmpUv: [number, number] = [0, 0];
    const tmpV = new THREE.Vector3();
    const tmpArr: [number, number, number] = [0, 0, 0];
    let frontUvVerts = 0;
    let backUvVerts = 0;
    for (let i = 0; i < vCount; i++) {
      uvAcc.getElement(i, tmpUv);
      uvs[i * 2] = tmpUv[0];
      uvs[i * 2 + 1] = tmpUv[1];
      if (tmpUv[0] < 0.5) frontUvVerts++;
      else backUvVerts++;

      posAcc.getElement(i, tmpArr);
      tmpV.set(tmpArr[0], tmpArr[1], tmpArr[2]).applyMatrix4(worldMat);
      pos[i * 3] = tmpV.x;
      pos[i * 3 + 1] = tmpV.y;
      pos[i * 3 + 2] = tmpV.z;

      normAcc.getElement(i, tmpArr);
      tmpV.set(tmpArr[0], tmpArr[1], tmpArr[2]).applyMatrix3(normalMat).normalize();
      norms[i * 3] = tmpV.x;
      norms[i * 3 + 1] = tmpV.y;
      norms[i * 3 + 2] = tmpV.z;
    }
    assert.ok(frontUvVerts > 3000, `Expected front-side UVs (<0.5), got ${frontUvVerts}`);
    assert.ok(backUvVerts > 3000, `Expected back-side UVs (>=0.5), got ${backUvVerts}`);

    const idxRaw = idxAcc.getArray() as Uint16Array | Uint32Array;
    const idx = idxRaw instanceof Uint32Array ? new Uint32Array(idxRaw) : new Uint16Array(idxRaw);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02 }));
    const group = new THREE.Group();
    group.add(mesh);
    group.rotation.y = Math.PI;
    group.updateMatrixWorld(true);

    const arms = extractAgentGlbArmParts(group);
    assert.ok(arms.left && arms.left.geometry.getAttribute('position').count > 200, 'Left arm must extract cleanly');
    assert.ok(arms.right && arms.right.geometry.getAttribute('position').count > 200, 'Right arm must extract cleanly');
    assert.ok(arms.left.geometry.getAttribute('uv'), 'Left arm must preserve UVs');
    assert.ok(arms.right.geometry.getAttribute('uv'), 'Right arm must preserve UVs');

    // Verify BOTH hands are topologically detached from hips/cargo pants below Y=1.10 (fixes stretched pants)
    const adj: number[][] = Array.from({ length: vCount }, () => []);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      if (pos[a * 3 + 1] > 1.10 || pos[b * 3 + 1] > 1.10 || pos[c * 3 + 1] > 1.10) continue;
      adj[a].push(b, c);
      adj[b].push(a, c);
      adj[c].push(a, b);
    }
    const bfsMinY = (seed: number) => {
      const vis = new Uint8Array(vCount);
      const q = [seed];
      vis[seed] = 1;
      let minY = Infinity;
      while (q.length) {
        const u = q.pop()!;
        if (pos[u * 3 + 1] < minY) minY = pos[u * 3 + 1];
        for (const v of adj[u]) {
          if (!vis[v]) { vis[v] = 1; q.push(v); }
        }
      }
      return minY;
    };
    let seedR = -1;
    let seedL = -1;
    for (let i = 0; i < vCount; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1];
      if (seedR < 0 && y > 0.74 && y < 0.79 && x > 0.31) seedR = i;
      if (seedL < 0 && y > 0.74 && y < 0.79 && x < -0.31) seedL = i;
    }
    assert.ok(seedR >= 0 && seedL >= 0, 'Must locate both hand vertex seeds');
    assert.ok(bfsMinY(seedR) > 0.70, '+X hand must be detached from hip holster/pants');
    assert.ok(bfsMinY(seedL) > 0.70, '-X hand must be detached from hip pouch/pants');

    // Verify measureModelArmBindProfile calibrates torsoEdgeLow & armMinY to protect cargo pants/holsters
    const root = new THREE.Group();
    root.add(group);
    const armProfile = measureModelArmBindProfile(root, group);
    assert.ok(armProfile.torsoEdgeLow >= 0.27, `Expected torsoEdgeLow >= 0.27 for oishi cargo pants, got ${armProfile.torsoEdgeLow}`);
    assert.ok(armProfile.armMinY >= 0.71, `Expected armMinY >= 0.71 for oishi fingertips, got ${armProfile.armMinY}`);

    geo.dispose();
  });

  it('Topological aRpArmWeight eliminates finger, hand, and seam stretching under 2-bone weapon IK across agents', () => {
    const rotateVec = (v: THREE.Vector3, fromDir: THREE.Vector3, toDir: THREE.Vector3): THREE.Vector3 => {
      const c = Math.max(-0.9999, Math.min(0.9999, fromDir.dot(toDir)));
      const axis = new THREE.Vector3().crossVectors(fromDir, toDir);
      const sLen = axis.length();
      if (sLen < 0.0005) return c < 0 ? v.clone().negate() : v.clone();
      axis.divideScalar(sLen);
      const crossAV = new THREE.Vector3().crossVectors(axis, v);
      const dotAV = axis.dot(v);
      return v.clone().multiplyScalar(c).addScaledVector(crossAV, sLen).addScaledVector(axis, dotAV * (1 - c));
    };
    const smoothstep = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    const R_S = new THREE.Vector3(0.178, 1.40, 0.015);
    const R_E = new THREE.Vector3(0.27, 1.18, -0.09);
    const R_H = new THREE.Vector3(0.12, 1.22, -0.27);
    const L_S = new THREE.Vector3(-0.178, 1.40, 0.015);
    const L_E = new THREE.Vector3(-0.22, 1.16, -0.21);
    const L_H = new THREE.Vector3(0.08, 1.24, -0.52);
    const sR = new THREE.Vector3(0.178, 1.40, 0.02);
    const sL = new THREE.Vector3(-0.178, 1.40, 0.02);

    const sampleAgents = ['jett', 'skye', 'raze', 'iso', 'sova', 'killjoy', 'phoenix'];
    for (const slug of sampleAgents) {
      const vmeshPath = path.resolve(process.cwd(), 'public/models/agents', `${slug}.vmesh`);
      const buf = fs.readFileSync(vmeshPath);
      const parsed = parseVmeshBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), false);
      assert.ok(parsed, `${slug}.vmesh must parse cleanly`);
      const root = new THREE.Group();
      const mesh = new THREE.Mesh(parsed.fullGeometry, new THREE.MeshStandardMaterial());
      root.add(mesh);

      const profile = measureModelArmBindProfile(root, mesh);
      assert.equal(profile.hasArmWeights, true, `${slug} must populate topological arm weights`);

      // Verify caching returns the exact same Float32Array on repeated invocation
      const cached = ensureCharacterArmWeights(parsed.fullGeometry, new THREE.Matrix4());
      assert.ok(cached && cached.length === parsed.fullGeometry.getAttribute('position').count);

      const pos = parsed.fullGeometry.getAttribute('position');
      const n = pos.count;
      const posed = new Float32Array(n * 3);
      let armVerts = 0;
      let lowLeaks = 0;

      for (let i = 0; i < n; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const w = cached[i];
        assert.ok(Number.isFinite(w) && w >= 0 && w <= 1, `${slug} weight out of range: ${w}`);
        if (w > 0.5) armVerts++;
        if (y < 0.58 && w > 0.01) lowLeaks++;

        const out = new THREE.Vector3(x, y, z);
        if (w > 0.001) {
          const isR = x >= 0;
          const bindS = isR ? sR : sL;
          const bindDir = isR ? profile.bindDirR : profile.bindDirL;
          const S = isR ? R_S : L_S;
          const E = isR ? R_E : L_E;
          const H = isR ? R_H : L_H;
          const rel = out.clone().sub(bindS);
          const along = Math.max(0, Math.min(profile.bindLen, rel.dot(bindDir)));
          const t = Math.max(0, Math.min(1, along / Math.max(0.25, profile.bindLen)));
          const perp = rel.clone().addScaledVector(bindDir, -along);
          const segPos = t < 0.5 ? S.clone().lerp(E, t * 2) : E.clone().lerp(H, (t - 0.5) * 2);
          const elbowCurve = 1 - Math.abs(t - 0.5) * 2;
          const bez = S.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(E, 2 * (1 - t) * t).addScaledVector(H, t * t);
          segPos.lerp(bez, smoothstep(0.45, 0.95, elbowCurve) * 0.35);
          const curDir = E.clone().sub(S).normalize().lerp(H.clone().sub(E).normalize(), smoothstep(0.28, 0.72, t)).normalize();
          out.lerp(segPos.add(rotateVec(perp, bindDir, curDir)), w);
        }
        posed[i * 3] = out.x;
        posed[i * 3 + 1] = out.y;
        posed[i * 3 + 2] = out.z;
      }

      assert.ok(armVerts > 2000, `${slug} must segment both arms/hands (got ${armVerts})`);
      assert.equal(lowLeaks, 0, `${slug} must not leak arm weights below Y=0.58`);

      const idx = parsed.fullGeometry.getIndex();
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(n / 3);
      let tearsOver10Cm = 0;
      let maxFingerCm = 0;
      const checkEdge = (a: number, b: number) => {
        const ax = pos.getX(a), ay = pos.getY(a), az = pos.getZ(a);
        const bx = pos.getX(b), by = pos.getY(b), bz = pos.getZ(b);
        const d0 = Math.hypot(ax - bx, ay - by, az - bz);
        if (d0 < 1e-4) return;
        const d1 = Math.hypot(posed[a * 3] - posed[b * 3], posed[a * 3 + 1] - posed[b * 3 + 1], posed[a * 3 + 2] - posed[b * 3 + 2]);
        const diffCm = Math.abs(d1 - d0) * 100;
        if (diffCm > 10) tearsOver10Cm++;
        if (Math.min(ay, by) < 0.95 && Math.max(Math.abs(ax), Math.abs(bx)) > 0.20) {
          if (diffCm > maxFingerCm) maxFingerCm = diffCm;
        }
      };
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        checkEdge(i0, i1);
        checkEdge(i1, i2);
        checkEdge(i2, i0);
      }

      assert.equal(tearsOver10Cm, 0, `${slug} must have 0 edge tears > 10cm under rifle IK (got ${tearsOver10Cm})`);
      assert.ok(maxFingerCm < 3.5, `${slug} finger/hand edge stretch must stay < 3.5cm (got ${maxFingerCm.toFixed(2)}cm)`);
      parsed.fullGeometry.dispose();
    }
  });
});


