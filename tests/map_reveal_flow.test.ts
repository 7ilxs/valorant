import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAP_REVEAL_DURATION_MS,
  resolveModeLabelJa,
} from '../src/components/MapRevealOverlay.tsx';
import { MAP_IDS, MAPS_DATA } from '../src/game/mapsData.ts';
import {
  SCREEN_STATE_META,
  ScreenFlowInputs,
  isPreMatchOccluded,
  resolvePreMatchScreenState,
} from '../src/game/screenFlow.ts';

function baseFlowInputs(overrides: Partial<ScreenFlowInputs> = {}): ScreenFlowInputs {
  return {
    showBootSplash: false,
    menuOpen: false,
    menuNavTab: 'home',
    matchmakingActive: false,
    matchFoundActive: false,
    mapRevealActive: false,
    hasStarted: false,
    waitingForRoom: false,
    inCustomLobby: false,
    inAgentSelect: false,
    mapLoadingActive: false,
    matchIntroActive: false,
    isMatchEnd: false,
    ...overrides,
  };
}

describe('Map Reveal Post-Countdown Transition Flow', () => {
  it('uses an exact 4-second display duration before entering Agent Select', () => {
    assert.equal(MAP_REVEAL_DURATION_MS, 4000);
  });

  it('orders MATCH_FOUND -> MAP_REVEAL -> AGENT_SELECT with proper occlusion metadata', () => {
    assert.equal(
      resolvePreMatchScreenState(
        baseFlowInputs({ matchFoundActive: true, mapRevealActive: true, menuOpen: true })
      ),
      'MATCH_FOUND'
    );
    assert.equal(
      resolvePreMatchScreenState(
        baseFlowInputs({ mapRevealActive: true, menuOpen: true, inAgentSelect: true })
      ),
      'MAP_REVEAL'
    );
    assert.equal(
      resolvePreMatchScreenState(baseFlowInputs({ inAgentSelect: true })),
      'AGENT_SELECT'
    );

    assert.equal(SCREEN_STATE_META.MAP_REVEAL.pauseMatchRender, true);
    assert.equal(SCREEN_STATE_META.MAP_REVEAL.unlockPointer, true);
    assert.equal(isPreMatchOccluded('MAP_REVEAL', false), true);
  });

  it('maps every game mode and queue type to its Japanese display label', () => {
    assert.equal(resolveModeLabelJa('tactical', 'unrated'), 'アンレート');
    assert.equal(resolveModeLabelJa('tactical', 'competitive'), 'コンペティティブ');
    assert.equal(resolveModeLabelJa('tactical', 'swiftplay'), 'スイフトプレイ');
    assert.equal(resolveModeLabelJa('tactical', 'custom'), 'カスタムゲーム');
    assert.equal(resolveModeLabelJa('deathmatch', 'deathmatch'), 'デスマッチ');
    assert.equal(resolveModeLabelJa('practice'), '射撃場');
  });

  it('provides Japanese name, splash background URL, and coordinates for every playable map', () => {
    const allMaps = Object.values(MAPS_DATA);
    assert.ok(MAP_IDS.length > 0 && allMaps.length >= MAP_IDS.length);
    for (const def of allMaps) {
      assert.ok(def, 'Map definition must exist');
      assert.ok(
        def.nameJa.trim().length > 0,
        `Map ${def.id} must have a non-empty Japanese name`
      );
      assert.match(
        def.nameJa,
        /[\u3040-\u30ff\u4e00-\u9faf]/,
        `Map ${def.id} nameJa should contain Japanese characters (got "${def.nameJa}")`
      );
      assert.ok(
        def.splashUrl.startsWith('https://') || def.splashUrl.startsWith('/'),
        `Map ${def.id} must have a valid splashUrl`
      );
      assert.ok(
        def.coordinates.trim().length > 0,
        `Map ${def.id} must have coordinate metadata`
      );
    }
  });
});
