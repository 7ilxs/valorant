export type PreMatchScreenState =
  | 'BOOT'
  | 'HOME'
  | 'LOBBY'
  | 'MATCHMAKING'
  | 'MATCH_FOUND'
  | 'MAP_REVEAL'
  | 'AGENT_SELECT'
  | 'LOADING'
  | 'MATCH_INTRO'
  | 'GAMEPLAY';

export interface ScreenFlowInputs {
  showBootSplash: boolean;
  menuOpen: boolean;
  menuNavTab: string;
  matchmakingActive: boolean;
  matchFoundActive: boolean;
  mapRevealActive?: boolean;
  hasStarted: boolean;
  waitingForRoom: boolean;
  inCustomLobby: boolean;
  inAgentSelect: boolean;
  mapLoadingActive: boolean;
  matchIntroActive: boolean;
  isMatchEnd: boolean;
}

export const SCREEN_STATE_META: Record<
  PreMatchScreenState,
  { labelJa: string; pauseMatchRender: boolean; unlockPointer: boolean }
> = {
  BOOT: { labelJa: '起動中', pauseMatchRender: true, unlockPointer: true },
  HOME: { labelJa: 'ホーム', pauseMatchRender: true, unlockPointer: true },
  LOBBY: { labelJa: 'ロビー', pauseMatchRender: true, unlockPointer: true },
  MATCHMAKING: { labelJa: 'マッチング中', pauseMatchRender: true, unlockPointer: true },
  MATCH_FOUND: { labelJa: '対戦成立', pauseMatchRender: true, unlockPointer: true },
  MAP_REVEAL: { labelJa: 'マップ発表', pauseMatchRender: true, unlockPointer: true },
  AGENT_SELECT: { labelJa: 'エージェント選択', pauseMatchRender: true, unlockPointer: true },
  LOADING: { labelJa: 'マップ読込中', pauseMatchRender: false, unlockPointer: true },
  MATCH_INTRO: { labelJa: 'マッチ開始演出', pauseMatchRender: false, unlockPointer: true },
  GAMEPLAY: { labelJa: '試合中', pauseMatchRender: false, unlockPointer: false },
};

/**
 * Deterministic resolver for the unified pre-match -> gameplay state machine:
 * BOOT -> HOME -> LOBBY -> MATCHMAKING -> MATCH_FOUND -> MAP_REVEAL -> AGENT_SELECT -> LOADING -> MATCH_INTRO -> GAMEPLAY
 * Guarantees a single active primary stage and prevents overlapping screens or skipped Agent Select.
 */
export function resolvePreMatchScreenState(inputs: ScreenFlowInputs): PreMatchScreenState {
  if (inputs.showBootSplash) return 'BOOT';
  if (inputs.matchFoundActive) return 'MATCH_FOUND';
  if (inputs.mapRevealActive) return 'MAP_REVEAL';

  if (inputs.menuOpen) {
    if (inputs.matchmakingActive) return 'MATCHMAKING';
    if (inputs.menuNavTab === 'home') return 'HOME';
    return 'LOBBY';
  }

  if (inputs.inCustomLobby) return 'LOBBY';
  if (inputs.waitingForRoom) return 'LOADING';
  if (inputs.inAgentSelect) return 'AGENT_SELECT';
  if (inputs.hasStarted && inputs.mapLoadingActive) return 'LOADING';
  if (inputs.hasStarted && inputs.matchIntroActive && !inputs.isMatchEnd) return 'MATCH_INTRO';
  if (inputs.hasStarted) return 'GAMEPLAY';

  return inputs.menuNavTab === 'home' ? 'HOME' : 'LOBBY';
}

/**
 * Valid screen transition guard used when orchestrating Match Found & Match Intro lifecycles
 * to prevent duplicate triggers or overlapping transition timers.
 */
export function isPreMatchOccluded(state: PreMatchScreenState, isMatchEnd: boolean): boolean {
  if (isMatchEnd) return true;
  return SCREEN_STATE_META[state].pauseMatchRender;
}

export type ActiveBgmTrack = 'lobby' | 'agent_select' | 'none';

/**
 * Resolves which mutually exclusive BGM track should play for the current screen state:
 * - 'agent_select': Starts as soon as the Map Reveal / loading screen appears and continues seamlessly through Agent Select.
 * - 'lobby': Plays across Home, Lobby, Menu tabs, Matchmaking, Match Found, Post-Match Result screen, room-connecting, and error screens.
 * - 'none': Silent during Boot Splash, post-pick map load, Match Intro, and active Gameplay.
 */
export function resolveActiveBgmTrack(
  state: PreMatchScreenState,
  isMatchEnd: boolean,
  options?: { waitingForRoom?: boolean; hasErrorOverlay?: boolean }
): ActiveBgmTrack {
  if (state === 'MAP_REVEAL' || state === 'AGENT_SELECT') {
    return 'agent_select';
  }

  if (
    isMatchEnd ||
    options?.waitingForRoom ||
    options?.hasErrorOverlay ||
    state === 'HOME' ||
    state === 'LOBBY' ||
    state === 'MATCHMAKING' ||
    state === 'MATCH_FOUND'
  ) {
    return 'lobby';
  }

  return 'none';
}

