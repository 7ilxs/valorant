import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { PLAYABLE_3D_GLB_MAP_IDS } from '../src/game/aimProMaps.ts';
import { MAP_IDS } from '../src/game/mapsData.ts';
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
    menuNavTab: 'play',
    matchmakingActive: false,
    matchFoundActive: false,
    mapRevealActive: false,
    hasStarted: true,
    waitingForRoom: false,
    inCustomLobby: false,
    inAgentSelect: false,
    mapLoadingActive: false,
    matchIntroActive: false,
    isMatchEnd: false,
    ...overrides,
  };
}

describe('Post-pick loading & anti-freeze stability guards', () => {
  it('ensures every playable map in MAP_IDS is backed by bundled 3D GLB + meta files', () => {
    const mapsDir = path.resolve(process.cwd(), 'public/models/maps');
    for (const mapId of MAP_IDS) {
      assert.ok(
        PLAYABLE_3D_GLB_MAP_IDS.has(mapId),
        `Map ${mapId} must be listed in PLAYABLE_3D_GLB_MAP_IDS`
      );
      const glbPath = path.join(mapsDir, `drive_${mapId}.glb`);
      const metaPath = path.join(mapsDir, `drive_${mapId}.meta.json`);
      assert.ok(fs.existsSync(glbPath), `Missing bundled GLB for ${mapId}: ${glbPath}`);
      assert.ok(fs.existsSync(metaPath), `Missing bundled meta JSON for ${mapId}: ${metaPath}`);
      assert.ok(fs.statSync(glbPath).size > 1024, `Bundled GLB for ${mapId} appears empty`);
    }
  });

  it('keeps state machine in LOADING whenever mapLoadingActive is true after Agent Select', () => {
    assert.equal(
      resolvePreMatchScreenState(
        baseFlowInputs({
          inAgentSelect: false,
          mapLoadingActive: true,
          matchIntroActive: false,
        })
      ),
      'LOADING'
    );
    assert.equal(
      resolvePreMatchScreenState(
        baseFlowInputs({
          inAgentSelect: false,
          mapLoadingActive: false,
          matchIntroActive: true,
        })
      ),
      'MATCH_INTRO'
    );
    assert.equal(SCREEN_STATE_META.LOADING.pauseMatchRender, false);
    assert.equal(SCREEN_STATE_META.MATCH_INTRO.pauseMatchRender, false);
    assert.equal(isPreMatchOccluded('LOADING', false), false);
    assert.equal(isPreMatchOccluded('MATCH_INTRO', false), false);
  });

  it('retains critical anti-freeze & anti-void guards across engine, App, MatchIntroOverlay, and driveMapArena', () => {
    const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
    assert.ok(engineSrc.includes('ensureDriveMapLoadedForActiveMatch()'), 'engine must expose ensureDriveMapLoadedForActiveMatch()');
    assert.ok(engineSrc.includes('syncCameraToPlayerPose()'), 'engine must sync camera to player pose');
    assert.ok(engineSrc.includes('Frame tick recovered from exception'), 'engine tick() must catch frame exceptions');
    assert.ok(engineSrc.includes('polls < 60'), 'software GL fence poll must have bounded max iterations');

    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.ok(appSrc.includes('const needsDriveMapLoad = Boolean('), 'App must guard active matches missing a mounted 3D arena');
    assert.ok(appSrc.includes('sawAgentSelectRef'), 'App must robustly track Agent Select exit transitions');
    assert.ok(appSrc.includes('ensureDriveMapLoadedForActiveMatch'), 'App must trigger map load recovery when arena is missing');

    const introSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/MatchIntroOverlay.tsx'),
      'utf8'
    );
    assert.ok(introSrc.includes('hardSafetyTimer'), 'MatchIntroOverlay must enforce an overall prewarm timeout');
    assert.ok(introSrc.includes('blockingAgents'), 'MatchIntroOverlay must skip blocking on heavy external agent GLBs');
    assert.ok(introSrc.includes('retryTimer = window.setInterval'), 'MatchIntroOverlay must retry multiplayer ready signals while held');

    const arenaSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/game/driveMapArena.ts'),
      'utf8'
    );
    assert.ok(arenaSrc.includes('fetchWithTimeout'), 'driveMapArena must apply fetch timeouts');
    assert.ok(arenaSrc.includes('resetStallTimer'), 'driveMapArena must detect stalled binary streams');
    assert.ok(arenaSrc.includes('isRetryableMapFetchError'), 'driveMapArena must retry transient network errors');
  });
});
