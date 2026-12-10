import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS_DATA } from '../src/game/agentsData';
import { getAbilitySpec } from '../src/game/abilityCatalog';
import {
  CONTROLLER_ABILITY_CONTROLS,
  CONTROLLER_AGENT_IDS,
  CONTROLLER_CONSTANTS,
  getControllerControlConfig,
  isControllerAgent,
  stepSmokePlacementDistance,
  stepViperFuel,
} from '../src/game/controllerAbilities';

describe('Patch 13.11 Controller Roster & Ability Specifications (7 Agents)', () => {
  it('identifies all 7 Controller agents accurately', () => {
    assert.equal(CONTROLLER_AGENT_IDS.length, 7);
    assert.deepEqual(CONTROLLER_AGENT_IDS, [
      'brimstone',
      'omen',
      'viper',
      'astra',
      'harbor',
      'clove',
      'miks',
    ]);
    for (const id of CONTROLLER_AGENT_IDS) {
      assert.equal(isControllerAgent(id), true);
      assert.equal(AGENTS_DATA[id].role, 'Controller');
    }
    assert.equal(isControllerAgent('jett'), false);
    assert.equal(isControllerAgent('sova'), false);
  });

  it('defines exact Patch 13.11 costs, charges, cooldowns, ult points, and post-death flags for all 7 Controllers', () => {
    const checkAbil = (
      agentId: keyof typeof AGENTS_DATA,
      key: 'C' | 'Q' | 'E' | 'X',
      expected: {
        nameJa?: string;
        creditCost?: number;
        initialCharges?: number;
        maxCharges?: number;
        cooldownSec?: number;
        ultCost?: number;
        usableWhenDead?: boolean;
      }
    ) => {
      const ab = AGENTS_DATA[agentId].abilities.find((a) => a.key === key);
      assert.ok(ab, `${agentId} missing ${key}`);
      if (expected.nameJa !== undefined)
        assert.equal(ab.nameJa, expected.nameJa, `${agentId}.${key} nameJa`);
      if (expected.creditCost !== undefined)
        assert.equal(ab.creditCost ?? 0, expected.creditCost, `${agentId}.${key} creditCost`);
      if (expected.initialCharges !== undefined)
        assert.equal(ab.initialCharges, expected.initialCharges, `${agentId}.${key} initialCharges`);
      if (expected.maxCharges !== undefined)
        assert.equal(ab.maxCharges, expected.maxCharges, `${agentId}.${key} maxCharges`);
      if (expected.cooldownSec !== undefined)
        assert.equal(ab.cooldown, expected.cooldownSec, `${agentId}.${key} cooldown`);
      if (expected.ultCost !== undefined)
        assert.equal(ab.ultCost, expected.ultCost, `${agentId}.${key} ultCost`);
      if (expected.usableWhenDead !== undefined)
        assert.equal(Boolean(ab.usableWhenDead), expected.usableWhenDead, `${agentId}.${key} usableWhenDead`);
    };

    // Brimstone
    checkAbil('brimstone', 'C', { nameJa: 'スティムビーコン', creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('brimstone', 'Q', { nameJa: 'インセンディアリー', creditCost: 250, initialCharges: 0, maxCharges: 1 });
    checkAbil('brimstone', 'E', { nameJa: 'スカイスモーク', creditCost: 150, initialCharges: 1, maxCharges: 3 });
    checkAbil('brimstone', 'X', { nameJa: 'オービタルストライク', ultCost: 8 });

    // Omen
    checkAbil('omen', 'C', { nameJa: 'シュラウドステップ', creditCost: 100, initialCharges: 0, maxCharges: 2 });
    checkAbil('omen', 'Q', { nameJa: 'パラノイア', creditCost: 250, initialCharges: 0, maxCharges: 1 });
    checkAbil('omen', 'E', { nameJa: 'ダークカヴァー', creditCost: 150, initialCharges: 1, maxCharges: 2, cooldownSec: 40 });
    checkAbil('omen', 'X', { nameJa: 'フロム・ザ・シャドウズ', ultCost: 7 });

    // Viper
    checkAbil('viper', 'C', { nameJa: 'スネークバイト', creditCost: 300, initialCharges: 0, maxCharges: 1 });
    checkAbil('viper', 'Q', { nameJa: 'ポイズンクラウド', creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('viper', 'E', { nameJa: 'トキシックスクリーン', creditCost: 0, initialCharges: 1, maxCharges: 1 });
    checkAbil('viper', 'X', { nameJa: 'ヴァイパーズピット', ultCost: 9 });

    // Astra (shared star pool: 1 free star on E, max 4 shared stars)
    checkAbil('astra', 'C', { nameJa: 'グラビティウェル', creditCost: 150, initialCharges: 0, maxCharges: 2 });
    checkAbil('astra', 'Q', { nameJa: 'ノヴァパルス', creditCost: 150, initialCharges: 0, maxCharges: 2 });
    checkAbil('astra', 'E', { nameJa: 'ネビュラ', creditCost: 150, initialCharges: 1, maxCharges: 4 });
    checkAbil('astra', 'X', { nameJa: 'コズミックディバイド', ultCost: 7 });

    // Harbor (Rework)
    checkAbil('harbor', 'C', { nameJa: 'ストームサージ', creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('harbor', 'Q', { nameJa: 'ハイタイド', creditCost: 300, initialCharges: 0, maxCharges: 1 });
    checkAbil('harbor', 'E', { nameJa: 'コーヴ', creditCost: 0, initialCharges: 1, maxCharges: 1, cooldownSec: 40 });
    checkAbil('harbor', 'X', { nameJa: 'レコニング', ultCost: 7 });

    // Clove
    checkAbil('clove', 'C', { nameJa: 'ピック・ミー・アップ', creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('clove', 'Q', { nameJa: 'メドル', creditCost: 250, initialCharges: 0, maxCharges: 1 });
    checkAbil('clove', 'E', { nameJa: 'ルース', creditCost: 150, initialCharges: 1, maxCharges: 2, cooldownSec: 40, usableWhenDead: true });
    checkAbil('clove', 'X', { nameJa: 'ノット・デッド・イェット', ultCost: 8, usableWhenDead: true });

    // Miks
    checkAbil('miks', 'C', { nameJa: 'M-パルス', creditCost: 250, initialCharges: 0, maxCharges: 2 });
    checkAbil('miks', 'Q', { nameJa: 'ハーモナイズ', creditCost: 200, initialCharges: 0, maxCharges: 1 });
    checkAbil('miks', 'E', { nameJa: 'ウェーブフォーム', creditCost: 100, initialCharges: 1, maxCharges: 2, cooldownSec: 40 });
    checkAbil('miks', 'X', { nameJa: 'ベースクエイク', ultCost: 8 });
  });

  it('registers control configs for all 28 Controller abilities with exact activation modes', () => {
    assert.equal(Object.keys(CONTROLLER_ABILITY_CONTROLS).length, 28);

    // Tactical map modes: Brimstone E/X, Omen X, Clove E, Miks E
    assert.equal(getControllerControlConfig('brimstone_e')?.mode, 'equip_map');
    assert.equal(getControllerControlConfig('brimstone_x')?.mode, 'equip_map');
    assert.equal(getControllerControlConfig('omen_x')?.mode, 'equip_map');
    assert.equal(getControllerControlConfig('clove_e')?.mode, 'equip_map');
    assert.equal(getControllerControlConfig('miks_e')?.mode, 'equip_map');

    // 3D spatial smoke placement modes: Omen E, Harbor E
    assert.equal(getControllerControlConfig('omen_e')?.mode, 'equip_3d_smoke');
    assert.equal(getControllerControlConfig('harbor_e')?.mode, 'equip_3d_smoke');

    // Toggle gas emitter modes: Viper Q/E
    assert.equal(getControllerControlConfig('viper_q')?.mode, 'equip_toggle');
    assert.equal(getControllerControlConfig('viper_e')?.mode, 'equip_toggle');

    // Ground/elevation marker modes: Omen C, Viper X
    assert.equal(getControllerControlConfig('omen_c')?.mode, 'equip_marker');
    assert.equal(getControllerControlConfig('viper_x')?.mode, 'equip_marker');

    // Astra star remote & Astral Form modes
    assert.equal(getControllerControlConfig('astra_c')?.mode, 'star_remote');
    assert.equal(getControllerControlConfig('astra_q')?.mode, 'star_remote');
    assert.equal(getControllerControlConfig('astra_e')?.mode, 'star_remote');
    assert.equal(getControllerControlConfig('astra_x')?.mode, 'astral_form');

    // Clove instant kill-window C and post-death X
    assert.equal(getControllerControlConfig('clove_c')?.mode, 'instant_kill_window');
    assert.equal(getControllerControlConfig('clove_x')?.mode, 'dead_instant');
  });

  it('simulates Viper shared toxin fuel (15s solo drain, 10s dual drain, 5/s regen) and 3D smoke distance helpers', () => {
    // Solo active drains 100 fuel in 15.0s
    assert.ok(Math.abs(stepViperFuel(100, true, false, 15.0) - 0) < 1e-6);
    assert.ok(Math.abs(stepViperFuel(100, false, true, 15.0) - 0) < 1e-6);
    // Dual active drains 100 fuel in 10.0s
    assert.ok(Math.abs(stepViperFuel(100, true, true, 10.0) - 0) < 1e-6);
    // Regen when both off
    assert.ok(Math.abs(stepViperFuel(50, false, false, 2.0) - 60) < 1e-6);

    // Omen E / Harbor E 3D smoke distance adjustment
    const movedFar = stepSmokePlacementDistance(18, true, false, 4, 78, 1.0);
    assert.ok(movedFar > 18);
    assert.equal(stepSmokePlacementDistance(70, true, false, 4, 78, 1.0), 78);
    assert.equal(stepSmokePlacementDistance(10, false, true, 4, 78, 1.0), 4);
  });

  it('verifies Patch 13.11 Controller gameplay parameters and smoke visuals', () => {
    // Brimstone
    assert.equal(CONTROLLER_CONSTANTS.brimstone.stimDurationSec, 12.0);
    assert.equal(CONTROLLER_CONSTANTS.brimstone.mollyDurationSec, 8.0);
    assert.equal(CONTROLLER_CONSTANTS.brimstone.skySmokeMaxTargets, 3);
    assert.equal(CONTROLLER_CONSTANTS.brimstone.skySmokeDurationSec, 19.25);
    assert.equal(CONTROLLER_CONSTANTS.brimstone.orbitalWarnSec, 2.0);
    assert.equal(getAbilitySpec('brimstone_e', 'smoke').color, 0x475569);
    assert.equal(getAbilitySpec('brimstone_e', 'smoke').secondaryColor, 0x1e293b);

    // Omen
    assert.equal(CONTROLLER_CONSTANTS.omen.shroudCastSec, 1.0);
    assert.equal(CONTROLLER_CONSTANTS.omen.paranoiaNearsightSec, 2.0);
    assert.equal(CONTROLLER_CONSTANTS.omen.darkCoverDurationSec, 15.0);
    assert.equal(CONTROLLER_CONSTANTS.omen.shadowChannelSec, 4.0);
    assert.equal(CONTROLLER_CONSTANTS.omen.shadowHp, 100);

    // Viper
    assert.equal(CONTROLLER_CONSTANTS.viper.snakeBiteDurationSec, 6.5);
    assert.equal(CONTROLLER_CONSTANTS.viper.pitOutGraceSec, 15.0);

    // Astra
    assert.equal(CONTROLLER_CONSTANTS.astra.maxStars, 4);
    assert.equal(CONTROLLER_CONSTANTS.astra.starArmSec, 1.4);
    assert.equal(CONTROLLER_CONSTANTS.astra.starFakeSmokeSec, 2.0);
    assert.equal(CONTROLLER_CONSTANTS.astra.gravityPullSec, 2.75);
    assert.equal(CONTROLLER_CONSTANTS.astra.gravityVulnerableSec, 5.0);
    assert.equal(CONTROLLER_CONSTANTS.astra.novaChargeSec, 1.25);
    assert.equal(CONTROLLER_CONSTANTS.astra.novaStunSec, 2.5);
    assert.equal(CONTROLLER_CONSTANTS.astra.nebulaDurationSec, 14.25);
    assert.equal(CONTROLLER_CONSTANTS.astra.divideWarmupSec, 1.5);
    assert.equal(CONTROLLER_CONSTANTS.astra.divideDurationSec, 21.0);

    // Harbor
    assert.equal(CONTROLLER_CONSTANTS.harbor.stormSurgeDelaySec, 0.6);
    assert.equal(CONTROLLER_CONSTANTS.harbor.highTideDurationSec, 15.0);
    assert.equal(CONTROLLER_CONSTANTS.harbor.coveDurationSec, 15.0);
    assert.equal(CONTROLLER_CONSTANTS.harbor.coveShieldHp, 500);

    // Clove
    assert.equal(CONTROLLER_CONSTANTS.clove.pickMeUpDurationSec, 9.0);
    assert.equal(CONTROLLER_CONSTANTS.clove.pickMeUpOverheal, 50);
    assert.equal(CONTROLLER_CONSTANTS.clove.meddleRadius, 4.0);
    assert.equal(CONTROLLER_CONSTANTS.clove.meddleDecaySec, 5.0);
    assert.equal(CONTROLLER_CONSTANTS.clove.ruseMapRange, 50.0);
    assert.equal(CONTROLLER_CONSTANTS.clove.ruseAliveDurationSec, 13.5);
    assert.equal(CONTROLLER_CONSTANTS.clove.ruseDeadDurationSec, 6.0);
    assert.equal(CONTROLLER_CONSTANTS.clove.notDeadYetGhostSec, 2.0);
    assert.equal(CONTROLLER_CONSTANTS.clove.notDeadYetTimerSec, 10.0);

    // Miks
    assert.equal(CONTROLLER_CONSTANTS.miks.pulseMaxPulses, 3);
    assert.equal(CONTROLLER_CONSTANTS.miks.pulseHealInstant, 20);
    assert.equal(CONTROLLER_CONSTANTS.miks.pulseHp, 60);
    assert.equal(CONTROLLER_CONSTANTS.miks.harmonizeDurationSec, 8.0);
    assert.equal(CONTROLLER_CONSTANTS.miks.waveformMapRange, 50.0);
    assert.equal(CONTROLLER_CONSTANTS.miks.waveformDurationSec, 15.0);
    assert.equal(CONTROLLER_CONSTANTS.miks.bassQuakeDeafenSec, 5.0);
    assert.equal(CONTROLLER_CONSTANTS.miks.bassQuakeSlowSec, 4.0);
  });
});
