/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BootSplashOverlay } from './components/BootSplashOverlay';
import { HudOverlay } from './components/HudOverlay';
import { AGENT_SELECT_BGM_VIDEO_ID, LobbyBgmPlayer } from './components/LobbyBgmPlayer';
import { MapRevealOverlay } from './components/MapRevealOverlay';
import { MatchFoundOverlay } from './components/MatchFoundOverlay';
import { MenuOverlay } from './components/MenuOverlay';
import { PerformanceOverlay } from './components/PerformanceOverlay';
import { loadProgressionState, SPRAYS_CATALOG } from './game/progressionStore';
import { audioEngine } from './game/audio';
import type { TacticalGameEngine } from './game/engine';

const loadAgentSelectOverlay = () =>
  import('./components/AgentSelectOverlay').then((m) => ({ default: m.AgentSelectOverlay }));
const loadMatchIntroOverlay = () =>
  import('./components/MatchIntroOverlay').then((m) => ({ default: m.MatchIntroOverlay }));

const AgentSelectOverlay = lazy(loadAgentSelectOverlay);
const BuyMenu = lazy(() => import('./components/BuyMenu').then((m) => ({ default: m.BuyMenu })));
const LobbyOverlay = lazy(() =>
  import('./components/LobbyOverlay').then((m) => ({ default: m.LobbyOverlay }))
);
const MatchIntroOverlay = lazy(loadMatchIntroOverlay);
const MatchResultOverlay = lazy(() =>
  import('./components/MatchResultOverlay').then((m) => ({ default: m.MatchResultOverlay }))
);
const ProfileSetupModal = lazy(() =>
  import('./components/ProfileSetupModal').then((m) => ({ default: m.ProfileSetupModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const SocialPanel = lazy(() =>
  import('./components/SocialPanel').then((m) => ({ default: m.SocialPanel }))
);
const SoundManagerModal = lazy(() =>
  import('./components/SoundManagerModal').then((m) => ({ default: m.SoundManagerModal }))
);
const SpectatorOverlay = lazy(() =>
  import('./components/SpectatorOverlay').then((m) => ({ default: m.SpectatorOverlay }))
);
const DevPreviewMode = import.meta.env.DEV
  ? lazy(() => import('./dev/DevPreviewMode').then((m) => ({ default: m.DevPreviewMode })))
  : null;

const OVERLAY_LOADING_FALLBACK = (
  <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0b111a]/96 text-[#ece8e1]">
    <div className="h-7 w-7 animate-spin border-2 border-[#ff4655] border-t-transparent" />
    <div className="mt-3 font-mono text-xs font-bold tracking-[0.22em] text-[#9fb2c5]">
      LOADING SCREEN...
    </div>
  </div>
);
import {
  applyActiveAccountSettingsToLocalMirrors,
  fetchAccountSettingsFromDb,
  loadInitialSettingsForAccount,
  recordKnownLocalAccount,
  sanitizeGameSettings,
  saveAccountSettingsToDb,
  saveLocalAccountSettings,
} from './game/accountSettingsStore';
import {
  isPreMatchOccluded,
  resolveActiveBgmTrack,
  resolvePreMatchScreenState,
} from './game/screenFlow';
import {
  formatKeyCode,
  isKeybindCaptureActive,
  mouseButtonToCode,
  normalizeKeybinds,
} from './game/keybinds';
import { MAP_IDS, MAPS_DATA, pickRandomMapId } from './game/mapsData';
import { PLAYABLE_3D_GLB_MAP_IDS } from './game/aimProMaps';
import { preloadValorantApiAssets } from './game/valorantApi';
import type {
  ChatMessage,
  MatchmakingStatus,
  ParticipantRole,
  RoomInvite,
  RoomSnapshot,
  SocialStateSnapshot,
} from './game/netTypes';
import {
  type ProfileSaveResult,
  TacticalSocialClient,
  type UserIdTagEntry,
  generateFreshAccountUserId,
  getOrCreateLocalSocialIdentity,
  saveLocalPlayerName,
  saveLocalPlayerProfile,
  saveProfileToBackendApi,
  setActiveLocalSocialIdentity,
} from './game/socialClient';
import {
  SupabaseMatchmaker,
  generateRoomCode,
  lookupOnlineCustomRoom,
  registerOnlineCustomRoom,
  unpublishOpenMatchRoom,
  unregisterOnlineCustomRoom,
  updateOnlineCustomRoom,
} from './game/supabaseOnline';
import {
  CustomMatchConfig,
  CustomRoomVisibility,
  GameMode,
  GameSettings,
  HudSnapshot,
  isRankedQueueType,
  isSwiftLengthQueueType,
  MapId,
  MapPreference,
  MatchQueueType,
  PingType,
  PracticeConfig,
  TacticalQueueType,
  TeamPreference,
  WeaponId,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TacticalGameEngine | null>(null);
  const socialClientRef = useRef<TacticalSocialClient | null>(null);
  const matchmakerRef = useRef<SupabaseMatchmaker | null>(null);
  const identityRef = useRef(getOrCreateLocalSocialIdentity());

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [menuOpen, setMenuOpen] = useState(true);
  const [buyMenuOpen, setBuyMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [soundManagerOpen, setSoundManagerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const initialDevPreview = useMemo(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') {
      return { screen: null as string | null, clean: false };
    }
    const params = new URLSearchParams(window.location.search);
    return {
      screen: params.get('devPreview'),
      clean: params.get('devClean') === '1',
    };
  }, []);
  const [devPreviewOpen, setDevPreviewOpen] = useState<boolean>(() =>
    Boolean(import.meta.env.DEV && initialDevPreview.screen)
  );
  const [profileModalOpen, setProfileModalOpen] = useState(
    () => !identityRef.current.profileConfigured && !(import.meta.env.DEV && initialDevPreview.screen)
  );
  const [profileEditMode, setProfileEditMode] = useState(false);
  const [matchmakingStatus, setMatchmakingStatus] = useState<MatchmakingStatus | null>(null);
  const [socialState, setSocialState] = useState<SocialStateSnapshot | null>(null);
  const [socialNotice, setSocialNotice] = useState<{
    message: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [showBootSplash, setShowBootSplash] = useState(
    () => !(import.meta.env.DEV && initialDevPreview.screen)
  );
  const [activeSpray, setActiveSpray] = useState<{
    glyph: string;
    nameJa: string;
    color: string;
  } | null>(null);
  const sprayTimerRef = useRef<number | null>(null);
  const [surrenderConfirmOpen, setSurrenderConfirmOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportTargetName, setReportTargetName] = useState('');
  const [reportReasons, setReportReasons] = useState<string[]>([]);
  const [reportSubmittedMsg, setReportSubmittedMsg] = useState<string | null>(null);
  const [matchFoundActive, setMatchFoundActive] = useState(false);
  const [mapRevealState, setMapRevealState] = useState<{
    mapId: MapId;
    mode: GameMode;
    queueType?: MatchQueueType;
  } | null>(null);
  const [agentSelectStageReady, setAgentSelectStageReady] = useState(false);
  const matchFoundLockRef = useRef(false);
  const matchFoundActionRef = useRef<(() => void) | null>(null);
  const pendingMapRevealMetaRef = useRef<{
    mapId: MapId;
    mode: GameMode;
    queueType?: MatchQueueType;
  } | null>(null);
  const [matchIntroActive, setMatchIntroActive] = useState(false);
  const prevHudPhaseRef = useRef<HudSnapshot['phase'] | null>(null);
  const sawAgentSelectRef = useRef(false);
  const [menuNavTab, setMenuNavTab] = useState<string>('play');
  const [tacticalQueueType, setTacticalQueueType] = useState<TacticalQueueType>('swift_competitive');
  const tacticalRoundsToWin: 5 | 13 = isSwiftLengthQueueType(tacticalQueueType) ? 5 : 13;
  const wasPointerLockedRef = useRef(false);

  const triggerMatchFound = useCallback(
    (
      onComplete: () => void,
      revealMeta?: { mapId: MapId; mode: GameMode; queueType?: MatchQueueType }
    ) => {
      if (matchFoundLockRef.current) return;
      matchFoundLockRef.current = true;
      matchFoundActionRef.current = onComplete;
      pendingMapRevealMetaRef.current = revealMeta ?? null;
      // Preload Agent Select & Match Intro chunks right away so zero Suspense fallback ever flashes
      void loadAgentSelectOverlay();
      void loadMatchIntroOverlay();
      if (revealMeta && typeof Image !== 'undefined') {
        const splash = (MAPS_DATA[revealMeta.mapId] || MAPS_DATA.ascent).splashUrl;
        if (splash) {
          const pre = new Image();
          pre.referrerPolicy = 'no-referrer';
          pre.src = splash;
        }
      }
      setMatchFoundActive(true);
    },
    []
  );

  const handleMatchFoundComplete = useCallback(() => {
    setMatchFoundActive(false);
    const revealMeta = pendingMapRevealMetaRef.current;
    const action = matchFoundActionRef.current;
    matchFoundActionRef.current = null;
    if (revealMeta) {
      // Show Map Reveal on top while immediately launching match, 3D map load, and Agent Select behind it!
      setAgentSelectStageReady(false);
      setMapRevealState(revealMeta);
      engineRef.current?.setMapRevealHold(true);
      action?.();
      return;
    }
    matchFoundLockRef.current = false;
    action?.();
  }, []);

  const handleMapRevealComplete = useCallback(() => {
    pendingMapRevealMetaRef.current = null;
    matchFoundLockRef.current = false;
    engineRef.current?.setMapRevealHold(false);
    setMapRevealState(null);
  }, []);

  const [playCategory, setPlayCategory] = useState<'solo' | 'multiplayer'>('solo');
  const [playerName, setPlayerName] = useState(() => identityRef.current.savedName);
  const [playerTag, setPlayerTag] = useState(() => identityRef.current.tag);
  const [roomId, setRoomId] = useState('VAL-A01');
  const [fillBots, setFillBots] = useState(true);

  const [roomSnapshot, setRoomSnapshot] = useState<RoomSnapshot | null>(null);
  const [myNetId, setMyNetId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [roomConnectionError, setRoomConnectionError] = useState<string | null>(null);
  const roomSnapshotRef = useRef<RoomSnapshot | null>(null);
  const activeHostedRoomCodeRef = useRef<string | null>(null);

  const [selectedMode, setSelectedMode] = useState<GameMode>('tactical');
  const [selectedTeam, setSelectedTeam] = useState<TeamPreference>('random');
  const [selectedMap, setSelectedMap] = useState<MapPreference>('random');
  const [practiceDrawerOpen, setPracticeDrawerOpen] = useState(false);
  const [tacticalMapOpen, setTacticalMapOpen] = useState(false);
  const [pingWheelOpen, setPingWheelOpen] = useState(false);
  const [activeUserId, setActiveUserId] = useState(() => identityRef.current.userId);
  const [settings, setSettings] = useState<GameSettings>(() =>
    loadInitialSettingsForAccount({
      userId: identityRef.current.userId,
      name: identityRef.current.savedName,
      tag: identityRef.current.tag,
    })
  );
  const initialSettingsRef = useRef<GameSettings>(settings);
  const settingsRef = useRef<GameSettings>(settings);
  settingsRef.current = settings;
  const lastLocalSettingsEditAtRef = useRef<number>(0);
  const pendingSettingsSaveTimerRef = useRef<number | null>(null);
  const pendingSettingsIdentityRef = useRef<{
    userId: string;
    name: string;
    tag: string;
  } | null>(null);

  const applyResolvedSettings = useCallback((next: GameSettings) => {
    const clean = sanitizeGameSettings(next);
    settingsRef.current = clean;
    setSettings(clean);
    applyActiveAccountSettingsToLocalMirrors(clean);
    audioEngine.setChannelSettings({
      volume: clean.volume,
      masterMuted: clean.masterMuted,
      weaponVolume: clean.weaponVolume,
      footstepVolume: clean.footstepVolume,
      abilityVolume: clean.abilityVolume,
      uiVolume: clean.uiVolume,
      bgmVolume: clean.bgmVolume,
      killSoundVolume: clean.killSoundVolume,
      announcerVolume: clean.announcerVolume,
      ambientVolume: clean.ambientVolume,
      spatialAudioEnabled: clean.spatialAudioEnabled,
      killSoundPreset: clean.killSoundPreset,
      gunSoundPreset: clean.gunSoundPreset,
      audioSourceMode: clean.audioSourceMode,
    });
    engineRef.current?.updateSettings(clean);
  }, []);

  const flushPendingAccountSettingsSave = useCallback(() => {
    if (pendingSettingsSaveTimerRef.current !== null) {
      window.clearTimeout(pendingSettingsSaveTimerRef.current);
      pendingSettingsSaveTimerRef.current = null;
    }
    const targetIdentity = pendingSettingsIdentityRef.current;
    if (!targetIdentity) return;
    pendingSettingsIdentityRef.current = null;
    void saveAccountSettingsToDb(targetIdentity, settingsRef.current);
  }, []);

  // Hydrate per-account settings (crosshair, graphics, sensitivity, keybinds, audio) from DB
  useEffect(() => {
    let cancelled = false;
    const targetIdentity = {
      userId: activeUserId,
      name: identityRef.current.savedName,
      tag: identityRef.current.tag,
    };
    if (identityRef.current.profileConfigured) {
      recordKnownLocalAccount({
        userId: targetIdentity.userId,
        name: targetIdentity.name,
        tag: targetIdentity.tag,
      });
    }
    const fetchStartedAt = Date.now();
    void fetchAccountSettingsFromDb(targetIdentity).then((res) => {
      if (cancelled) return;
      if (identityRef.current.userId !== targetIdentity.userId) return;
      if (lastLocalSettingsEditAtRef.current >= fetchStartedAt) return;
      applyResolvedSettings(res.settings);
    });
    return () => {
      cancelled = true;
    };
  }, [activeUserId, applyResolvedSettings]);

  // Flush any pending DB settings write when leaving/closing page
  useEffect(() => {
    const onFlush = () => flushPendingAccountSettingsSave();
    window.addEventListener('pagehide', onFlush);
    window.addEventListener('beforeunload', onFlush);
    return () => {
      window.removeEventListener('pagehide', onFlush);
      window.removeEventListener('beforeunload', onFlush);
      flushPendingAccountSettingsSave();
    };
  }, [flushPendingAccountSettingsSave]);

  // Preload official valorant-api.com weapon & agent icons once on startup
  useEffect(() => {
    void preloadValorantApiAssets();
  }, []);

  // Dev-only Ctrl+Shift+D shortcut to toggle UI Preview Mode
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault();
        setDevPreviewOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const engineInitPromiseRef = useRef<Promise<TacticalGameEngine | null> | null>(null);
  const retryEngineInitRef = useRef<(() => Promise<TacticalGameEngine | null>) | null>(null);

  // Mount Three.js WebGL engine once (lazily loaded; paused out when Dev Preview Mode occupies viewport)
  useEffect(() => {
    if (import.meta.env.DEV && devPreviewOpen) return;
    if (!mountRef.current) return;
    let disposed = false;
    let engineInstance: TacticalGameEngine | null = null;
    const onBeforeUnload = () => {
      if (activeHostedRoomCodeRef.current) {
        void unregisterOnlineCustomRoom(activeHostedRoomCodeRef.current);
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    const loadEngineModuleWithRetry = async (maxAttempts = 3) => {
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          return await import('./game/engine');
        } catch (err) {
          lastErr = err;
          if (disposed || attempt === maxAttempts - 1) throw lastErr;
          await new Promise((resolve) => window.setTimeout(resolve, 250 * (attempt + 1)));
        }
      }
      throw lastErr;
    };

    const startEngineInit = (): Promise<TacticalGameEngine | null> => {
      const p = loadEngineModuleWithRetry(3)
        .then(({ TacticalGameEngine }) => {
          if (disposed || !mountRef.current) return null;
          const engine = new TacticalGameEngine(
            mountRef.current,
            (snapshot) => {
              setHud(snapshot);
            },
            (chatMsg) => {
              setChatMessages((prev) => [...prev.slice(-49), chatMsg]);
            },
            (snap, clientId) => {
              roomSnapshotRef.current = snap;
              setRoomSnapshot(snap);
              setMyNetId(clientId);
              setRoomConnectionError(null);
            }
          );
          engine.setMultiplayerErrorCallbacks(
            (message) => {
              setRoomConnectionError(message);
              if (!roomSnapshotRef.current) {
                engine.exitMatchToLobby();
                setPlayCategory('solo');
                setHasStarted(false);
                setMenuOpen(true);
              }
            },
            (reason) => {
              setRoomConnectionError(reason);
              roomSnapshotRef.current = null;
              setRoomSnapshot(null);
              setMyNetId(null);
              setChatMessages([]);
              setPauseMenuOpen(false);
              setBuyMenuOpen(false);
              engine.exitMatchToLobby();
              setPlayCategory('solo');
              setHasStarted(false);
              setMenuOpen(true);
            }
          );
          engineInstance = engine;
          engineRef.current = engine;
          engine.updateSettings(initialSettingsRef.current);
          engine.setPlayerIdentity({
            userId: identityRef.current.userId,
            playerName: identityRef.current.savedName,
            playerTag: `${identityRef.current.savedName}#${identityRef.current.tag}`,
          });
          return engine;
        })
        .catch((err) => {
          console.error('[App] Failed to load TacticalGameEngine:', err);
          if (engineInitPromiseRef.current === p) {
            engineInitPromiseRef.current = null;
          }
          return null;
        });
      engineInitPromiseRef.current = p;
      return p;
    };

    retryEngineInitRef.current = startEngineInit;
    void startEngineInit();

    return () => {
      disposed = true;
      engineInitPromiseRef.current = null;
      retryEngineInitRef.current = null;
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (activeHostedRoomCodeRef.current) {
        void unregisterOnlineCustomRoom(activeHostedRoomCodeRef.current);
        activeHostedRoomCodeRef.current = null;
      }
      engineInstance?.dispose();
      engineRef.current = null;
    };
  }, [devPreviewOpen]);

  const ensureEngine = useCallback(async (): Promise<TacticalGameEngine | null> => {
    if (engineRef.current) return engineRef.current;
    if (engineInitPromiseRef.current) {
      return await engineInitPromiseRef.current;
    }
    if (retryEngineInitRef.current) {
      return await retryEngineInitRef.current();
    }
    return engineRef.current;
  }, []);

  const joinPeerMatchRef = useRef<
    (params: {
      roomCode: string;
      hostPeerId: string;
      mapId: MapId;
      mode: GameMode;
      autoStartAgentSelect: boolean;
      preferHost?: boolean;
      role?: ParticipantRole;
      fillBots?: boolean;
      customConfig?: Partial<CustomMatchConfig>;
    }) => void
  >(() => {});

  // Connect persistent Supabase / Hybrid Friends, Party & Realtime Presence
  useEffect(() => {
    const id = identityRef.current;
    const initialCardId = loadProgressionState().equippedCardId;
    const client = new TacticalSocialClient(
      { userId: id.userId, tag: id.tag, name: id.savedName, cardId: initialCardId },
      {
        onState: (st) => setSocialState(st),
        onNotice: (message, tone) => {
          setSocialNotice({ message, tone });
          window.setTimeout(() => {
            setSocialNotice((cur) => (cur?.message === message ? null : cur));
          }, 4200);
        },
        onInviteReceived: (inv) => {
          const message =
            inv.kind === 'party'
              ? `${inv.fromDisplayTag} からパーティー招待が届きました`
              : `${inv.fromDisplayTag} からルーム ${inv.roomId} への招待が届きました`;
          setSocialNotice({
            message,
            tone: 'info',
          });
          window.setTimeout(() => {
            setSocialNotice((cur) => (cur?.message === message ? null : cur));
          }, 4200);
        },
        onPartyMatchLaunch: (payload) => {
          matchmakerRef.current?.cancel();
          setMatchmakingStatus(null);
          joinPeerMatchRef.current({
            roomCode: payload.roomCode,
            hostPeerId: payload.hostPeerId,
            mapId: payload.mapId,
            mode: payload.mode,
            autoStartAgentSelect: payload.autoStartAgentSelect,
            preferHost: false,
            role: 'player',
            fillBots: false,
          });
        },
      }
    );
    socialClientRef.current = client;
    client.connect();

    const handleProgressionUpdate = () => {
      const nextCardId = loadProgressionState().equippedCardId;
      if (nextCardId) {
        client.updateCardId(nextCardId);
      }
    };
    window.addEventListener('rp-progression-updated', handleProgressionUpdate);

    const mm = new SupabaseMatchmaker();
    matchmakerRef.current = mm;

    return () => {
      window.removeEventListener('rp-progression-updated', handleProgressionUpdate);
      mm.cancel();
      unpublishOpenMatchRoom();
      matchmakerRef.current = null;
      client.dispose();
      socialClientRef.current = null;
    };
  }, []);

  // Sync player name & tag changes with persistent social profile & game engine career identity
  useEffect(() => {
    const clean = playerName.trim().slice(0, 16);
    if (!clean) return;
    saveLocalPlayerName(clean);
    engineRef.current?.setPlayerIdentity({
      userId: socialState?.me?.userId || identityRef.current.userId,
      playerName: clean,
      playerTag: socialState?.me?.displayTag || `${clean}#${playerTag}`,
    });
    const t = window.setTimeout(() => {
      socialClientRef.current?.updateName(clean);
    }, 350);
    return () => window.clearTimeout(t);
  }, [playerName, playerTag, socialState?.me?.userId, socialState?.me?.displayTag]);

  // Sync live online / in_lobby / in_match presence
  useEffect(() => {
    const client = socialClientRef.current;
    if (!client) return;
    if (roomSnapshot) {
      const st = roomSnapshot.phase === 'lobby' ? 'in_lobby' : 'in_match';
      client.updatePresence(st, roomSnapshot.roomId, roomSnapshot.mapId, roomSnapshot.mode);
    } else if (hasStarted && hud && hud.phase !== 'matchEnd') {
      client.updatePresence('in_match', undefined, hud.mapId, hud.mode);
    } else {
      client.updatePresence('online');
    }
  }, [roomSnapshot?.roomId, roomSnapshot?.phase, roomSnapshot?.mapId, roomSnapshot?.mode, hasStarted, hud?.phase, hud?.mapId, hud?.mode]);

  const isMatchEnd = hud?.phase === 'matchEnd';
  const inAgentSelect = Boolean(
    hasStarted && !menuOpen && hud?.phase === 'agentSelect'
  );
  const inLobby = Boolean(
    hasStarted && !menuOpen && roomSnapshot && roomSnapshot.phase === 'lobby' && myNetId
  );

  // Unpublish open matchmade room once Agent Select ends or player returns to lobby
  useEffect(() => {
    if (menuOpen || !hasStarted || (roomSnapshot && roomSnapshot.phase !== 'agentSelect')) {
      unpublishOpenMatchRoom();
    }
  }, [menuOpen, hasStarted, roomSnapshot?.phase]);

  // Keep Supabase custom_rooms directory synced whenever this client is the active Custom Room host
  useEffect(() => {
    if (!roomSnapshot || !myNetId) return;
    if (roomSnapshot.hostId !== myNetId) {
      if (activeHostedRoomCodeRef.current === roomSnapshot.roomId) {
        activeHostedRoomCodeRef.current = null;
      }
      return;
    }
    activeHostedRoomCodeRef.current = roomSnapshot.roomId;
    const vis: CustomRoomVisibility =
      roomSnapshot.visibility || roomSnapshot.customConfig?.roomVisibility || 'open';
    const nextStatus =
      roomSnapshot.phase === 'lobby'
        ? vis === 'open'
          ? 'lobby'
          : 'closed'
        : 'in_match';
    const humanAndBotPlayers = roomSnapshot.players.filter((p) => p.role === 'player').length;
    void updateOnlineCustomRoom({
      roomCode: roomSnapshot.roomId,
      hostUserId: identityRef.current.userId,
      hostDisplayTag: socialState?.me?.displayTag || `${playerName}#${playerTag}`,
      mode: roomSnapshot.mode,
      modePreset: roomSnapshot.customConfig?.modePreset,
      mapPref: roomSnapshot.mapPref,
      mapId: roomSnapshot.mapId,
      fillBots: roomSnapshot.fillBots,
      visibility: vis,
      status: nextStatus,
      playerCount: humanAndBotPlayers,
      maxPlayers: (roomSnapshot.customConfig?.teamSize || 5) * 2,
    });
  }, [
    myNetId,
    playerName,
    playerTag,
    roomSnapshot,
    socialState?.me?.displayTag,
  ]);

  const waitingForRoomNow = Boolean(
    playCategory === 'multiplayer' && hasStarted && !menuOpen && !roomSnapshot
  );

  // For bundled 3D GLB maps, gameplay MUST NEVER show an empty unmounted map void.
  // Keep loading screen active whenever the match is in an active phase without a mounted 3D arena or explicit error.
  const needsDriveMapLoad = Boolean(
    hud &&
      hasStarted &&
      !menuOpen &&
      !inLobby &&
      !inAgentSelect &&
      !waitingForRoomNow &&
      !isMatchEnd &&
      hud.phase !== 'lobby' &&
      hud.phase !== 'agentSelect' &&
      hud.phase !== 'matchEnd' &&
      PLAYABLE_3D_GLB_MAP_IDS.has(hud.mapId) &&
      !hud.driveMapActive &&
      !hud.driveMapError
  );
  const effectiveMapLoading = Boolean(hud?.driveMapLoadingStatus) || needsDriveMapLoad;
  const hasHud = Boolean(hud);
  const hasRoomLoadingHold = Boolean(hud?.roomLoadingHold);

  const screenState = useMemo(
    () =>
      resolvePreMatchScreenState({
        showBootSplash,
        menuOpen,
        menuNavTab,
        matchmakingActive: Boolean(matchmakingStatus?.active),
        matchFoundActive,
        mapRevealActive: Boolean(mapRevealState),
        hasStarted,
        waitingForRoom: waitingForRoomNow,
        inCustomLobby: inLobby,
        inAgentSelect,
        mapLoadingActive: effectiveMapLoading,
        matchIntroActive,
        isMatchEnd: Boolean(isMatchEnd),
      }),
    [
      showBootSplash,
      menuOpen,
      menuNavTab,
      matchmakingStatus?.active,
      matchFoundActive,
      mapRevealState,
      hasStarted,
      waitingForRoomNow,
      inLobby,
      inAgentSelect,
      effectiveMapLoading,
      matchIntroActive,
      isMatchEnd,
    ]
  );

  // Trigger unified 5v5 Match Intro (LOADING -> MATCH_INTRO -> GAMEPLAY) right after Agent Select completes
  useEffect(() => {
    const prev = prevHudPhaseRef.current;
    const curr = hud?.phase ?? null;
    prevHudPhaseRef.current = curr;

    if (curr === 'agentSelect') {
      sawAgentSelectRef.current = true;
    }

    // If match has already entered buy/combat while a stale MapRevealOverlay lingers, dismiss it immediately
    // so it can never suppress MatchIntroOverlay.
    if (
      hasStarted &&
      !menuOpen &&
      !inLobby &&
      !inAgentSelect &&
      (curr === 'buy' || curr === 'combat') &&
      mapRevealState
    ) {
      setMapRevealState(null);
    }

    const leftAgentSelectToMatch =
      (prev === 'agentSelect' || sawAgentSelectRef.current) &&
      (curr === 'buy' || curr === 'combat');

    if (
      hasStarted &&
      !menuOpen &&
      !inLobby &&
      !inAgentSelect &&
      hud?.mode !== 'practice' &&
      (leftAgentSelectToMatch || effectiveMapLoading || hasRoomLoadingHold)
    ) {
      sawAgentSelectRef.current = false;
      setMatchIntroActive(true);
    } else if (!hasStarted || menuOpen || curr === 'agentSelect' || curr === 'matchEnd') {
      if (!hasStarted || menuOpen || curr === 'matchEnd') {
        sawAgentSelectRef.current = false;
      }
      setMatchIntroActive(false);
    }
  }, [
    hud?.phase,
    hud?.mode,
    effectiveMapLoading,
    hasRoomLoadingHold,
    hasStarted,
    menuOpen,
    inLobby,
    inAgentSelect,
    mapRevealState,
  ]);

  // Safety recovery: if an active match is missing its 3D GLB arena, kick off / verify engine map load immediately
  useEffect(() => {
    if (!needsDriveMapLoad) return;
    engineRef.current?.ensureDriveMapLoadedForActiveMatch();
  }, [needsDriveMapLoad, hud?.mapId]);

  // Keep Agent Select countdown frozen while MapRevealOverlay is covering the screen (background preload)
  useEffect(() => {
    const held = Boolean(mapRevealState);
    engineRef.current?.setMapRevealHold(held);
    return () => {
      if (held) engineRef.current?.setMapRevealHold(false);
    };
  }, [mapRevealState, hasStarted, hud?.phase]);

  // Hold Round 1 timers while 3D map loading or MatchIntroOverlay waits for all participants to be ready
  useEffect(() => {
    const introHeld = Boolean(
      hasHud &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !mapRevealState &&
        !waitingForRoomNow &&
        !isMatchEnd &&
        (effectiveMapLoading || hasRoomLoadingHold || matchIntroActive)
    );
    engineRef.current?.setIntroHold(introHeld);
    return () => {
      if (introHeld) {
        engineRef.current?.setIntroHold(false);
      }
    };
  }, [
    hasHud,
    hasStarted,
    menuOpen,
    inLobby,
    inAgentSelect,
    mapRevealState,
    waitingForRoomNow,
    isMatchEnd,
    effectiveMapLoading,
    hasRoomLoadingHold,
    matchIntroActive,
  ]);

  // Pause main match WebGL rendering while full-screen pre-match overlays occlude it
  // (frees GPU & prevents multi-context VRAM pressure with ModelPreview3D)
  useEffect(() => {
    const occluded = isPreMatchOccluded(screenState, Boolean(isMatchEnd));
    engineRef.current?.setRenderPaused(occluded);
  }, [screenState, isMatchEnd]);

  // Release pointer lock and close buy/chat/tactical menus on matchEnd, agentSelect, or pre-match intro loading
  useEffect(() => {
    if (
      isMatchEnd ||
      inAgentSelect ||
      matchIntroActive ||
      effectiveMapLoading ||
      hasRoomLoadingHold
    ) {
      setBuyMenuOpen(false);
      setChatOpen(false);
      setPauseMenuOpen(false);
      setPracticeDrawerOpen(false);
      setTacticalMapOpen(false);
      setPingWheelOpen(false);
      engineRef.current?.unlockPointer();
    }
  }, [
    isMatchEnd,
    inAgentSelect,
    matchIntroActive,
    effectiveMapLoading,
    hasRoomLoadingHold,
  ]);

  // Open Pause Menu ONLY when player explicitly exits pointer lock mid-match (e.g. pressing ESC in browser)
  useEffect(() => {
    const onPointerLockChange = () => {
      const locked = Boolean(document.pointerLockElement);
      const wasLocked = wasPointerLockedRef.current;
      wasPointerLockedRef.current = locked;
      if (locked) {
        setPauseMenuOpen(false);
        return;
      }
      if (
        wasLocked &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !isMatchEnd &&
        !buyMenuOpen &&
        !chatOpen &&
        !settingsOpen &&
        !socialOpen &&
        !soundManagerOpen &&
        !tacticalMapOpen &&
        !pingWheelOpen &&
        !practiceDrawerOpen &&
        !hud?.spectating
      ) {
        setPauseMenuOpen(true);
      }
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);
    return () => document.removeEventListener('pointerlockchange', onPointerLockChange);
  }, [
    hasStarted,
    menuOpen,
    inLobby,
    inAgentSelect,
    isMatchEnd,
    buyMenuOpen,
    chatOpen,
    settingsOpen,
    socialOpen,
    soundManagerOpen,
    tacticalMapOpen,
    pingWheelOpen,
    practiceDrawerOpen,
    hud?.spectating,
  ]);

  const gameplayCanCapturePointer = Boolean(
    hud &&
      hasStarted &&
      !menuOpen &&
      !inLobby &&
      !inAgentSelect &&
      !mapRevealState &&
      !waitingForRoomNow &&
      !hud.webglError &&
      !hud.driveMapError &&
      !isMatchEnd &&
      !effectiveMapLoading &&
      !hud.roomLoadingHold &&
      !matchIntroActive &&
      !buyMenuOpen &&
      !pauseMenuOpen &&
      !settingsOpen &&
      !socialOpen &&
      !soundManagerOpen &&
      !chatOpen &&
      !tacticalMapOpen &&
      !pingWheelOpen &&
      !practiceDrawerOpen &&
      !surrenderConfirmOpen &&
      !reportModalOpen &&
      !hud.spectating
  );

  // Unified Gameplay Input Lock: guarantee FPS keyboard/mouse input never fires while any UI overlay/modal is open
  useEffect(() => {
    const blocked =
      !hasStarted ||
      menuOpen ||
      inLobby ||
      inAgentSelect ||
      Boolean(mapRevealState) ||
      waitingForRoomNow ||
      effectiveMapLoading ||
      hasRoomLoadingHold ||
      matchIntroActive ||
      isMatchEnd ||
      buyMenuOpen ||
      pauseMenuOpen ||
      settingsOpen ||
      socialOpen ||
      soundManagerOpen ||
      chatOpen ||
      tacticalMapOpen ||
      pingWheelOpen ||
      practiceDrawerOpen ||
      surrenderConfirmOpen ||
      reportModalOpen;
    engineRef.current?.setUiInputBlocked(blocked);
  }, [
    hasStarted,
    menuOpen,
    inLobby,
    inAgentSelect,
    mapRevealState,
    waitingForRoomNow,
    effectiveMapLoading,
    hasRoomLoadingHold,
    matchIntroActive,
    isMatchEnd,
    buyMenuOpen,
    pauseMenuOpen,
    settingsOpen,
    socialOpen,
    soundManagerOpen,
    chatOpen,
    tacticalMapOpen,
    pingWheelOpen,
    practiceDrawerOpen,
    surrenderConfirmOpen,
    reportModalOpen,
  ]);

  const isPlantingSpike = Boolean(hud?.actionLabel?.includes('設置'));

  // Global keyboard & mouse shortcuts synchronized with custom keybinds
  useEffect(() => {
    const kb = normalizeKeybinds(settings.keybinds);

    const handleUiActionDown = (code: string, e: Event) => {
      if (isKeybindCaptureActive()) return;

      // Menu / Escape (always allow physical Escape as safety valve for closing modals, plus custom menu key)
      if (code === kb.menu || code === 'Escape') {
        if (soundManagerOpen) {
          e.preventDefault();
          setSoundManagerOpen(false);
          return true;
        }
        if (settingsOpen) {
          e.preventDefault();
          setSettingsOpen(false);
          return true;
        }
        if (socialOpen) {
          e.preventDefault();
          setSocialOpen(false);
          return true;
        }
        if (buyMenuOpen) {
          e.preventDefault();
          setBuyMenuOpen(false);
          return true;
        }
        if (pingWheelOpen || tacticalMapOpen || practiceDrawerOpen) {
          e.preventDefault();
          setPingWheelOpen(false);
          setTacticalMapOpen(false);
          setPracticeDrawerOpen(false);
          return true;
        }
        if (hasStarted && !menuOpen && !inLobby && !inAgentSelect && !chatOpen && !isMatchEnd) {
          e.preventDefault();
          setPauseMenuOpen((prev) => {
            const next = !prev;
            if (next) engineRef.current?.unlockPointer();
            return next;
          });
          return true;
        }
      }

      if (isPlantingSpike) {
        return false;
      }

      if (code === kb.scoreboard) {
        e.preventDefault();
        if (!menuOpen && !buyMenuOpen && !inLobby && !inAgentSelect && !settingsOpen) {
          setShowScoreboard(true);
        }
        return true;
      }

      if (
        code === kb.buyMenu &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !settingsOpen &&
        !hud?.spectating &&
        !isMatchEnd
      ) {
        e.preventDefault();
        setTacticalMapOpen(false);
        setPingWheelOpen(false);
        setPracticeDrawerOpen(false);
        const next = !buyMenuOpen;
        setBuyMenuOpen(next);
        if (next) {
          engineRef.current?.unlockPointer();
        } else {
          engineRef.current?.lockPointer(true);
        }
        return true;
      }

      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isKeybindCaptureActive()) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

      if (handleUiActionDown(e.code, e)) return;
      if (isPlantingSpike) return;

      if (
        e.code === 'F2' &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        hud?.mode === 'practice'
      ) {
        e.preventDefault();
        const next = !practiceDrawerOpen;
        setPracticeDrawerOpen(next);
        if (next) {
          setBuyMenuOpen(false);
          setTacticalMapOpen(false);
          setPingWheelOpen(false);
          engineRef.current?.unlockPointer();
        } else {
          engineRef.current?.lockPointer(true);
        }
        return;
      }

      if (
        kb.fullMap &&
        e.code === kb.fullMap &&
        e.code !== kb.equipSpike &&
        e.code !== kb.dropWeapon &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !buyMenuOpen &&
        !chatOpen &&
        !isMatchEnd
      ) {
        e.preventDefault();
        const next = !tacticalMapOpen;
        setTacticalMapOpen(next);
        if (next) {
          setPingWheelOpen(false);
          engineRef.current?.unlockPointer();
        } else if (!hud?.spectating) {
          engineRef.current?.lockPointer(true);
        }
        return;
      }

      // Ping Wheel moved to KeyV so default [G] Drop Weapon works cleanly without opening Ping Wheel
      if (
        kb.ping &&
        e.code === kb.ping &&
        e.code !== kb.dropWeapon &&
        e.code !== kb.equipSpike &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !buyMenuOpen &&
        !chatOpen &&
        !hud?.spectating &&
        !isMatchEnd
      ) {
        e.preventDefault();
        const next = !pingWheelOpen;
        setPingWheelOpen(next);
        if (next) {
          setTacticalMapOpen(false);
          engineRef.current?.unlockPointer();
        } else {
          engineRef.current?.lockPointer(true);
        }
        return;
      }

      if (
        e.code === 'KeyT' &&
        e.code !== kb.equipSpike &&
        e.code !== kb.dropWeapon &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !buyMenuOpen &&
        !hud?.spectating &&
        !isMatchEnd &&
        !settingsOpen
      ) {
        const prog = loadProgressionState();
        const spray =
          SPRAYS_CATALOG.find((s) => s.id === prog.equippedSprayId) || SPRAYS_CATALOG[0];
        setActiveSpray({ glyph: spray.glyph, nameJa: spray.nameJa, color: spray.color });
        if (sprayTimerRef.current) window.clearTimeout(sprayTimerRef.current);
        sprayTimerRef.current = window.setTimeout(() => setActiveSpray(null), 2600);
        return;
      }

      if (e.code === 'Enter' && hasStarted && !menuOpen && !inLobby && !inAgentSelect && !buyMenuOpen && !hud?.spectating && !isMatchEnd) {
        e.preventDefault();
        engineRef.current?.unlockPointer();
        setChatOpen(true);
        return;
      }

      if (e.code === 'KeyM' && hasStarted && !buyMenuOpen && !inLobby && !inAgentSelect && !settingsOpen) {
        setTacticalMapOpen(false);
        setPingWheelOpen(false);
        setPracticeDrawerOpen(false);
        const next = !menuOpen;
        setMenuOpen(next);
        if (next) engineRef.current?.unlockPointer();
        else if (!hud?.spectating) engineRef.current?.resumeGame();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isKeybindCaptureActive()) return;
      if (e.code === kb.scoreboard) {
        e.preventDefault();
        setShowScoreboard(false);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (isKeybindCaptureActive()) return;
      const code = mouseButtonToCode(e.button);
      if (!code) return;
      // Only handle mouse buttons explicitly bound to UI actions (menu / scoreboard / buyMenu)
      if (code === kb.menu || code === kb.scoreboard || code === kb.buyMenu) {
        handleUiActionDown(code, e);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (isKeybindCaptureActive()) return;
      const code = mouseButtonToCode(e.button);
      if (code && code === kb.scoreboard) {
        setShowScoreboard(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [
    hasStarted,
    menuOpen,
    buyMenuOpen,
    chatOpen,
    hud?.spectating,
    hud?.mode,
    isMatchEnd,
    inLobby,
    inAgentSelect,
    pingWheelOpen,
    tacticalMapOpen,
    practiceDrawerOpen,
    settingsOpen,
    socialOpen,
    soundManagerOpen,
    isPlantingSpike,
    settings.keybinds,
  ]);

  const handleStartPracticeRange = (config?: Partial<PracticeConfig>, _mapId: MapId = 'ascent') => {
    setPlayCategory('solo');
    setRoomSnapshot(null);
    setMyNetId(null);
    setChatMessages([]);
    setMenuOpen(false);
    setBuyMenuOpen(false);
    setChatOpen(false);
    setSocialOpen(false);
    setSoundManagerOpen(false);
    setPracticeDrawerOpen(false);
    setTacticalMapOpen(false);
    setPingWheelOpen(false);
    setHasStarted(true);
    void ensureEngine().then((engine) => {
      engine?.startPracticeRange(config, 'ascent');
    });
  };

  const launchPeerMultiplayer = useCallback(
    (params: {
      roomCode: string;
      hostPeerId?: string;
      mapId?: MapId;
      mapPref?: MapPreference;
      mode?: GameMode;
      queueType?: MatchQueueType;
      isCompetitive?: boolean;
      autoStartAgentSelect?: boolean;
      expectedHumanCount?: number;
      preferHost?: boolean;
      role?: ParticipantRole;
      fillBots?: boolean;
      visibility?: CustomRoomVisibility;
      customConfig?: Partial<CustomMatchConfig>;
    }) => {
      const cleanRoom = (params.roomCode || roomId || 'VAL-A01').trim().toUpperCase() || 'VAL-A01';
      const cleanName = playerName.trim() || 'AGENT';
      const resolvedMode = params.mode ?? selectedMode;
      const resolvedQueueType: MatchQueueType =
        params.queueType ??
        (params.isCompetitive
          ? 'competitive'
          : params.customConfig
            ? 'custom'
            : resolvedMode === 'deathmatch'
              ? 'deathmatch'
              : tacticalQueueType);
      const resolvedIsCompetitive =
        params.isCompetitive ?? isRankedQueueType(resolvedQueueType);
      const resolvedMapPref: MapPreference =
        params.mapPref ?? params.customConfig?.mapPref ?? params.mapId ?? 'random';
      const resolvedInitialMapId: MapId | undefined =
        params.mapId && MAP_IDS.includes(params.mapId)
          ? params.mapId
          : resolvedMapPref !== 'random' && MAP_IDS.includes(resolvedMapPref)
            ? resolvedMapPref
            : undefined;
      const resolvedFillBots = params.fillBots ?? fillBots;

      setRoomConnectionError(null);
      setPlayCategory('multiplayer');
      setRoomId(cleanRoom);
      roomSnapshotRef.current = null;
      setRoomSnapshot(null);
      setMyNetId(null);
      setChatMessages([]);
      setMenuOpen(false);
      setBuyMenuOpen(false);
      setChatOpen(false);
      setSocialOpen(false);
      setSoundManagerOpen(false);
      setPracticeDrawerOpen(false);
      setTacticalMapOpen(false);
      setPingWheelOpen(false);
      setHasStarted(true);

      const resolvedPartyId =
        socialClientRef.current?.getPartyState()?.partyId || socialState?.party?.partyId;
      const displayTag = socialState?.me?.displayTag || `${cleanName}#${playerTag}`;

      void ensureEngine().then((engine) => {
        if (!engine) {
          setRoomConnectionError('ゲームエンジンの初期化に失敗しました。ページを再読み込みしてください。');
          setPlayCategory('solo');
          setHasStarted(false);
          setMenuOpen(true);
          return;
        }
        engine.joinMultiplayerRoom({
          roomId: cleanRoom,
          name: cleanName,
          userId: identityRef.current.userId,
          displayTag,
          role: params.role ?? 'player',
          team: 'random',
          agentId: 'jett',
          mode: resolvedMode,
          queueType: resolvedQueueType,
          isCompetitive: resolvedIsCompetitive,
          fillBots: resolvedFillBots,
          mapPref: resolvedMapPref,
          initialMapId: resolvedInitialMapId,
          visibility: params.visibility ?? params.customConfig?.roomVisibility,
          customConfig: params.customConfig
            ? { ...params.customConfig, mapPref: params.customConfig.mapPref ?? resolvedMapPref }
            : undefined,
          transport: 'peerjs',
          hostPeerId: params.hostPeerId,
          preferHost: params.preferHost,
          autoStartAgentSelect: params.autoStartAgentSelect,
          expectedHumanCount: params.expectedHumanCount,
          partyId: resolvedPartyId,
        });
      });
    },
    [
      ensureEngine,
      fillBots,
      playerName,
      playerTag,
      roomId,
      selectedMode,
      socialState?.me?.displayTag,
      socialState?.party?.partyId,
      tacticalQueueType,
    ]
  );

  useEffect(() => {
    joinPeerMatchRef.current = (params) => {
      if (params.autoStartAgentSelect) {
        triggerMatchFound(() => launchPeerMultiplayer(params), {
          mapId: params.mapId,
          mode: params.mode,
          queueType: params.customConfig?.queueType ?? tacticalQueueType,
        });
      } else {
        launchPeerMultiplayer(params);
      }
    };
  }, [launchPeerMultiplayer, tacticalQueueType, triggerMatchFound]);

  const existingSocialUsers = useMemo<UserIdTagEntry[]>(() => {
    const map = new Map<string, UserIdTagEntry>();
    for (const u of [...(socialState?.onlineUsers || []), ...(socialState?.friends || [])]) {
      if (u.userId) {
        map.set(u.userId, { userId: u.userId, name: u.name, tag: u.tag });
      }
    }
    for (const m of socialState?.party?.members || []) {
      if (m.userId) {
        map.set(m.userId, { userId: m.userId, name: m.name, tag: m.tag });
      }
    }
    return Array.from(map.values());
  }, [socialState]);

  const handleSaveProfile = useCallback(
    async (name: string, tag: string): Promise<ProfileSaveResult> => {
      const cleanName = name.trim().replace(/#/g, '').slice(0, 16) || 'AGENT';
      const cleanTag =
        tag
          .trim()
          .replace(/^#/, '')
          .replace(/[^a-zA-Z0-9]/g, '')
          .toUpperCase()
          .slice(0, 4) || 'JP1';

      const result = socialClientRef.current
        ? await socialClientRef.current.updateProfile(cleanName, cleanTag)
        : await saveProfileToBackendApi(identityRef.current.userId, cleanName, cleanTag);

      if (!result.ok) {
        return result;
      }

      if (!socialClientRef.current) {
        saveLocalPlayerProfile(cleanName, cleanTag);
      }

      setPlayerName(cleanName);
      setPlayerTag(cleanTag);
      identityRef.current.savedName = cleanName;
      identityRef.current.tag = cleanTag;
      identityRef.current.profileConfigured = true;
      recordKnownLocalAccount({
        userId: identityRef.current.userId,
        name: cleanName,
        tag: cleanTag,
      });
      void saveAccountSettingsToDb(
        {
          userId: identityRef.current.userId,
          name: cleanName,
          tag: cleanTag,
        },
        settingsRef.current
      );
      setProfileModalOpen(false);
      setProfileEditMode(false);
      return { ok: true };
    },
    []
  );

  const handleSwitchAccount = useCallback(
    async (account: { userId: string; name: string; tag: string }) => {
      flushPendingAccountSettingsSave();
      const nextIdentity = setActiveLocalSocialIdentity({
        userId: account.userId,
        name: account.name,
        tag: account.tag,
        profileConfigured: true,
      });
      identityRef.current = nextIdentity;
      recordKnownLocalAccount({
        userId: nextIdentity.userId,
        name: nextIdentity.savedName,
        tag: nextIdentity.tag,
      });
      setPlayerName(nextIdentity.savedName);
      setPlayerTag(nextIdentity.tag);
      socialClientRef.current?.switchIdentity({
        userId: nextIdentity.userId,
        name: nextIdentity.savedName,
        tag: nextIdentity.tag,
      });
      engineRef.current?.setPlayerIdentity({
        userId: nextIdentity.userId,
        playerName: nextIdentity.savedName,
        playerTag: `${nextIdentity.savedName}#${nextIdentity.tag}`,
      });

      const localInitial = loadInitialSettingsForAccount({
        userId: nextIdentity.userId,
        name: nextIdentity.savedName,
        tag: nextIdentity.tag,
      });
      applyResolvedSettings(localInitial);
      lastLocalSettingsEditAtRef.current = 0;
      setActiveUserId(nextIdentity.userId);
      setProfileModalOpen(false);
      setProfileEditMode(false);
    },
    [applyResolvedSettings, flushPendingAccountSettingsSave]
  );

  const handleCreateNewAccount = useCallback(async () => {
    flushPendingAccountSettingsSave();
    const freshId = generateFreshAccountUserId();
    const randNum = Math.floor(10 + Math.random() * 89);
    const randTag = String(Math.floor(1000 + Math.random() * 9000));
    const nextIdentity = setActiveLocalSocialIdentity({
      userId: freshId,
      name: `AGENT-${randNum}`,
      tag: randTag,
      profileConfigured: false,
    });
    identityRef.current = nextIdentity;
    setPlayerName(nextIdentity.savedName);
    setPlayerTag(nextIdentity.tag);
    socialClientRef.current?.switchIdentity({
      userId: nextIdentity.userId,
      name: nextIdentity.savedName,
      tag: nextIdentity.tag,
    });
    engineRef.current?.setPlayerIdentity({
      userId: nextIdentity.userId,
      playerName: nextIdentity.savedName,
      playerTag: `${nextIdentity.savedName}#${nextIdentity.tag}`,
    });

    const freshSettings = loadInitialSettingsForAccount({
      userId: nextIdentity.userId,
      name: nextIdentity.savedName,
      tag: nextIdentity.tag,
    });
    applyResolvedSettings(freshSettings);
    lastLocalSettingsEditAtRef.current = 0;
    setActiveUserId(nextIdentity.userId);
    setProfileEditMode(true);
    setProfileModalOpen(true);
  }, [applyResolvedSettings, flushPendingAccountSettingsSave]);

  const handleCreateOnlineCustomRoom = async (
    targetRoomId: string,
    config: CustomMatchConfig,
    bots: boolean,
    visibilityOverride?: CustomRoomVisibility
  ) => {
    setRoomConnectionError(null);
    const cleanRoom = targetRoomId.trim().toUpperCase() || generateRoomCode('VAL');
    const visibility: CustomRoomVisibility =
      visibilityOverride ?? config.roomVisibility ?? 'open';
    const requestedMapPref: MapPreference =
      config.mapPref && config.mapPref !== 'random' && MAP_IDS.includes(config.mapPref)
        ? config.mapPref
        : 'random';
    const resolvedMapId: MapId =
      requestedMapPref !== 'random' ? requestedMapPref : pickRandomMapId();
    setSelectedMap(requestedMapPref);
    setSelectedTeam('random');
    setSelectedMode(config.mode);
    setFillBots(bots);
    setRoomId(cleanRoom);

    const registered = await registerOnlineCustomRoom({
      roomCode: cleanRoom,
      hostUserId: identityRef.current.userId,
      hostDisplayTag: socialState?.me?.displayTag || `${playerName}#${playerTag}`,
      mode: config.mode,
      modePreset: config.modePreset,
      mapPref: requestedMapPref,
      mapId: resolvedMapId,
      fillBots: bots,
      visibility,
      playerCount: 1,
      maxPlayers: (config.teamSize || 5) * 2,
    });

    if (!registered.ok) {
      setRoomConnectionError(
        registered.error || 'カスタムルームの登録に失敗しました。接続状態を確認してください。'
      );
      return;
    }

    activeHostedRoomCodeRef.current = cleanRoom;

    const partyCount = socialState?.party?.members.length || 1;
    if (partyCount > 1) {
      socialClientRef.current?.broadcastPartyLaunch({
        roomCode: cleanRoom,
        hostPeerId: registered.hostPeerId,
        mapId: resolvedMapId,
        mode: config.mode,
        autoStartAgentSelect: false,
      });
    }

    launchPeerMultiplayer({
      roomCode: cleanRoom,
      hostPeerId: registered.hostPeerId,
      mapId: resolvedMapId,
      mapPref: requestedMapPref,
      mode: config.mode,
      fillBots: bots,
      visibility,
      preferHost: true,
      autoStartAgentSelect: false,
      customConfig: {
        ...config,
        mapPref: requestedMapPref,
        roomVisibility: visibility,
        autoBalance: bots,
      },
    });
  };

  const handleStartCustomMatch = (config: CustomMatchConfig) => {
    void handleCreateOnlineCustomRoom(
      roomId || generateRoomCode('VAL'),
      config,
      Boolean(config.autoBalance),
      config.roomVisibility
    );
  };

  const handleJoinMultiplayer = async (
    role: ParticipantRole,
    targetRoomId?: string,
    overrides?: {
      mode?: GameMode;
      fillBots?: boolean;
      mapPref?: MapPreference;
      customConfig?: Partial<CustomMatchConfig>;
    }
  ) => {
    setRoomConnectionError(null);
    const cleanRoom = (targetRoomId || roomId || '').trim().toUpperCase();
    if (!cleanRoom) {
      setRoomConnectionError('参加するルームコードを入力してください（例: VAL-4829）。');
      return;
    }

    const existing = await lookupOnlineCustomRoom(cleanRoom);
    if (!existing.found) {
      setRoomConnectionError(
        existing.error ||
          `ルーム「${cleanRoom}」が見つかりませんでした。コードを確認してください。`
      );
      return;
    }
    if (existing.status === 'in_match' && role === 'player') {
      setRoomConnectionError(
        `ルーム「${cleanRoom}」は現在試合進行中です。観戦として参加するか、ロビー待機中のルームへ参加してください。`
      );
      return;
    }

    const resolvedMode = existing.mode ?? overrides?.mode ?? selectedMode;
    const resolvedFillBots = existing.fillBots ?? overrides?.fillBots ?? fillBots;

    launchPeerMultiplayer({
      roomCode: cleanRoom,
      hostPeerId: existing.hostPeerId,
      mapId: existing.mapId,
      mapPref: existing.mapPref ?? overrides?.mapPref ?? 'random',
      mode: resolvedMode,
      fillBots: resolvedFillBots,
      visibility: existing.visibility,
      role,
      preferHost: false,
      autoStartAgentSelect: false,
      customConfig: overrides?.customConfig
        ? { ...overrides.customConfig, mapPref: overrides.customConfig.mapPref ?? 'random' }
        : undefined,
    });
  };

  const handleStartOnlineMatchmaking = useCallback(() => {
    if (selectedMode === 'practice') {
      handleStartPracticeRange(undefined, 'ascent');
      return;
    }
    const mm = matchmakerRef.current;
    if (!mm) return;
    setSelectedMap('random');
    setSelectedTeam('random');
    const displayTag = socialState?.me?.displayTag || `${playerName}#${playerTag}`;
    const peerId = socialClientRef.current?.getPeerId() || `valp-${identityRef.current.userId.slice(-8)}`;
    const party = socialClientRef.current?.getPartyState();
    const hasPartyMates = (party?.members.length || 1) > 1;
    const resolvedQueueType: MatchQueueType =
      selectedMode === 'deathmatch' ? 'deathmatch' : tacticalQueueType;
    const resolvedIsCompetitive = isRankedQueueType(resolvedQueueType);

    void mm.startQueue({
      userId: identityRef.current.userId,
      displayTag,
      peerId,
      partyId: party?.partyId,
      mode: selectedMode,
      queueType: resolvedQueueType,
      isCompetitive: resolvedIsCompetitive,
      mapPref: 'random',
      onStatus: (st) => setMatchmakingStatus(st),
      onMatched: (res) => {
        const finalQueueType: MatchQueueType = res.queueType ?? resolvedQueueType;
        const finalIsCompetitive = res.isCompetitive ?? isRankedQueueType(finalQueueType);
        const isLongMatch = finalQueueType === 'competitive' || finalQueueType === 'unrated';
        const rolledMapId: MapId = MAP_IDS.includes(res.mapId) ? res.mapId : pickRandomMapId();
        if (res.isHost && hasPartyMates) {
          socialClientRef.current?.broadcastPartyLaunch({
            roomCode: res.roomCode,
            hostPeerId: res.hostPeerId,
            mapId: rolledMapId,
            mode: res.mode,
            autoStartAgentSelect: res.autoStartAgentSelect,
          });
        }

        triggerMatchFound(
          () => {
            if (res.fallbackToLocalSolo && !hasPartyMates) {
              setPlayCategory('solo');
              setRoomSnapshot(null);
              setMyNetId(null);
              setChatMessages([]);
              setMenuOpen(false);
              setBuyMenuOpen(false);
              setChatOpen(false);
              setSocialOpen(false);
              setSoundManagerOpen(false);
              setHasStarted(true);
              void ensureEngine().then((engine) => {
                engine?.startSoloMatch(
                  res.mode,
                  'jett',
                  'random',
                  rolledMapId,
                  {
                    queueType: finalQueueType,
                    maxRoundsToWin: res.mode === 'deathmatch' ? 1 : isLongMatch ? 13 : 5,
                    overtimeWinByTwo: finalQueueType === 'competitive',
                    roundTimeSec: isLongMatch ? 100 : 85,
                    buyTimeSec: isLongMatch ? 25 : 12,
                  }
                );
              });
              return;
            }

            launchPeerMultiplayer({
              roomCode: res.roomCode,
              hostPeerId: res.hostPeerId,
              mapId: rolledMapId,
              mode: res.mode,
              queueType: finalQueueType,
              isCompetitive: finalIsCompetitive,
              fillBots: res.fillBots,
              preferHost: res.isHost,
              autoStartAgentSelect: res.autoStartAgentSelect,
              expectedHumanCount: res.expectedHumanCount,
            });
          },
          {
            mapId: rolledMapId,
            mode: res.mode,
            queueType: finalQueueType,
          }
        );
      },
    });
  }, [
    ensureEngine,
    launchPeerMultiplayer,
    playerName,
    playerTag,
    selectedMode,
    socialState?.me?.displayTag,
    tacticalQueueType,
    triggerMatchFound,
  ]);

  const handleLaunchSolo = (_overrideMap?: MapPreference) => {
    setSelectedMap('random');
    setSelectedTeam('random');
    if (selectedMode === 'practice') {
      handleStartPracticeRange(undefined, 'ascent');
      return;
    }
    handleStartOnlineMatchmaking();
  };

  const handleCancelMatchmaking = useCallback(() => {
    matchmakerRef.current?.cancel();
    setMatchmakingStatus(null);
  }, []);

  const handleForceStartMatchmakingWithBots = useCallback(() => {
    matchmakerRef.current?.forceStartWithBots();
  }, []);

  const handleQuickMatch = async () => {
    handleStartOnlineMatchmaking();
  };

  const handleInviteFriendToParty = useCallback(
    (targetUserId: string) => {
      socialClientRef.current?.inviteFriendToParty(targetUserId, selectedMode, pickRandomMapId());
    },
    [selectedMode]
  );

  const handleInviteFriend = async (targetUserId: string) => {
    let targetRoomId = roomSnapshot?.roomId || null;
    const targetMode = roomSnapshot?.mode || selectedMode;
    const targetMapId: MapId =
      roomSnapshot?.mapId && MAP_IDS.includes(roomSnapshot.mapId)
        ? roomSnapshot.mapId
        : pickRandomMapId();

    if (!targetRoomId) {
      targetRoomId = generateRoomCode('VAL');
      const registered = await registerOnlineCustomRoom({
        roomCode: targetRoomId,
        hostUserId: identityRef.current.userId,
        hostDisplayTag: socialState?.me?.displayTag || `${playerName}#${playerTag}`,
        mode: targetMode,
        mapPref: 'random',
        mapId: targetMapId,
        fillBots,
      });
      launchPeerMultiplayer({
        roomCode: targetRoomId,
        hostPeerId: registered.hostPeerId,
        mapId: targetMapId,
        mode: targetMode,
        fillBots,
        preferHost: true,
        autoStartAgentSelect: false,
      });
      socialClientRef.current?.inviteFriend(
        targetUserId,
        targetRoomId,
        targetMode,
        targetMapId,
        registered.hostPeerId
      );
      return;
    }

    socialClientRef.current?.inviteFriend(targetUserId, targetRoomId, targetMode, targetMapId);
  };

  const handleAcceptInvite = (invite: RoomInvite) => {
    if (invite.kind === 'party') {
      socialClientRef.current?.acceptPartyInvite(invite);
      return;
    }
    socialClientRef.current?.dismissInvite(invite.id);
    setSelectedMode(invite.mode);
    setSelectedMap(invite.mapId);
    launchPeerMultiplayer({
      roomCode: invite.roomId,
      hostPeerId: invite.hostPeerId,
      mapId: invite.mapId,
      mode: invite.mode,
      fillBots: true,
      preferHost: false,
      autoStartAgentSelect: false,
    });
  };

  const handleReturnToLobby = useCallback(() => {
    matchmakerRef.current?.cancel();
    unpublishOpenMatchRoom();
    if (activeHostedRoomCodeRef.current) {
      void unregisterOnlineCustomRoom(activeHostedRoomCodeRef.current);
      activeHostedRoomCodeRef.current = null;
    }
    matchFoundLockRef.current = false;
    matchFoundActionRef.current = null;
    pendingMapRevealMetaRef.current = null;
    setMatchFoundActive(false);
    setMapRevealState(null);
    setAgentSelectStageReady(false);
    engineRef.current?.setMapRevealHold(false);
    setMatchIntroActive(false);
    setMatchmakingStatus(null);
    engineRef.current?.exitMatchToLobby();
    roomSnapshotRef.current = null;
    setRoomSnapshot(null);
    setMyNetId(null);
    setChatMessages([]);
    setBuyMenuOpen(false);
    setChatOpen(false);
    setPauseMenuOpen(false);
    setSettingsOpen(false);
    setPracticeDrawerOpen(false);
    setTacticalMapOpen(false);
    setPingWheelOpen(false);
    setShowScoreboard(false);
    setPlayCategory('solo');
    setHasStarted(false);
    setMenuOpen(true);
  }, []);

  const handleLeaveRoom = handleReturnToLobby;

  const handleResume = () => {
    setMenuOpen(false);
    if (!hud?.spectating && hud?.phase !== 'agentSelect') {
      engineRef.current?.resumeGame();
    }
  };

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    const now = Date.now();
    lastLocalSettingsEditAtRef.current = now;
    const currentIdentity = {
      userId: identityRef.current.userId,
      name: identityRef.current.savedName,
      tag: identityRef.current.tag,
    };

    setSettings((prev) => {
      const nextKeybinds = partial.keybinds
        ? normalizeKeybinds(partial.keybinds)
        : prev.keybinds;
      const merged: GameSettings = {
        ...prev,
        ...partial,
        keybinds: nextKeybinds,
        crosshair: partial.crosshair
          ? { ...prev.crosshair, ...partial.crosshair }
          : prev.crosshair,
      };
      const next = sanitizeGameSettings(merged, prev);
      settingsRef.current = next;

      saveLocalAccountSettings(currentIdentity, next, now);
      audioEngine.setChannelSettings({
        volume: next.volume,
        masterMuted: next.masterMuted,
        weaponVolume: next.weaponVolume,
        footstepVolume: next.footstepVolume,
        abilityVolume: next.abilityVolume,
        uiVolume: next.uiVolume,
        bgmVolume: next.bgmVolume,
        killSoundVolume: next.killSoundVolume,
        announcerVolume: next.announcerVolume,
        ambientVolume: next.ambientVolume,
        spatialAudioEnabled: next.spatialAudioEnabled,
        killSoundPreset: next.killSoundPreset,
        gunSoundPreset: next.gunSoundPreset,
        audioSourceMode: next.audioSourceMode,
      });
      engineRef.current?.updateSettings(next);

      pendingSettingsIdentityRef.current = currentIdentity;
      if (pendingSettingsSaveTimerRef.current !== null) {
        window.clearTimeout(pendingSettingsSaveTimerRef.current);
      }
      pendingSettingsSaveTimerRef.current = window.setTimeout(() => {
        pendingSettingsSaveTimerRef.current = null;
        const target = pendingSettingsIdentityRef.current;
        pendingSettingsIdentityRef.current = null;
        if (target) {
          void saveAccountSettingsToDb(target, settingsRef.current);
        }
      }, 300);

      return next;
    });
  }, []);

  const getPerfTelemetry = useCallback(() => {
    return engineRef.current?.getPerfTelemetry() ?? null;
  }, []);

  const handlePlacePing = useCallback((type: PingType, worldPos?: { x: number; z: number }) => {
    engineRef.current?.placeTacticalPing(type, worldPos);
  }, []);

  const handleClearPings = useCallback(() => {
    engineRef.current?.clearMyPings();
  }, []);

  const handleBuyWeapon = useCallback((id: WeaponId) => {
    return engineRef.current?.buyWeapon(id) ?? { ok: false };
  }, []);

  const handleBuyShield = useCallback((tier: 'light' | 'heavy') => {
    return engineRef.current?.buyShield(tier) ?? { ok: false };
  }, []);

  const handleRefundWeapon = useCallback((id: WeaponId) => {
    return engineRef.current?.refundWeapon(id) ?? { ok: false };
  }, []);

  const handleRefundShield = useCallback(() => {
    return engineRef.current?.refundShield() ?? { ok: false };
  }, []);

  const handleBuyAbility = useCallback((key: 'C' | 'Q' | 'E' | 'X') => {
    return engineRef.current?.buyAbilityCharge(key) ?? { ok: false };
  }, []);

  const handleRefundAbility = useCallback((key: 'C' | 'Q' | 'E' | 'X') => {
    return engineRef.current?.refundAbilityCharge(key) ?? { ok: false };
  }, []);

  const handleRequestWeapon = useCallback((id: WeaponId) => {
    return engineRef.current?.requestWeapon(id) ?? { ok: false };
  }, []);

  const handleCancelWeaponRequest = useCallback(() => {
    engineRef.current?.cancelWeaponRequest();
  }, []);

  const handleBuyWeaponForAlly = useCallback((requesterId: string) => {
    return engineRef.current?.buyWeaponForAlly(requesterId) ?? { ok: false };
  }, []);

  const handleReinitializeWebGL = useCallback(() => {
    engineRef.current?.reinitializeRenderer();
  }, []);

  const onlineFriends = useMemo(
    () => (socialState?.friends || []).filter((f) => f.status !== 'offline'),
    [socialState?.friends]
  );

  const waitingForRoom = Boolean(
    playCategory === 'multiplayer' && hasStarted && !menuOpen && !roomSnapshot
  );

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#0b111a]"
      data-reduced-motion={settings.reducedMotion ? 'true' : undefined}
      data-high-contrast={settings.highContrastHud ? 'true' : undefined}
    >
      {/* Isolated WebGL Viewport Container (must never be inside a suspending boundary) */}
      <div
        ref={mountRef}
        className="fixed inset-0 z-0"
        onMouseDown={() => {
          if (gameplayCanCapturePointer && !document.pointerLockElement) {
            engineRef.current?.lockPointer(true);
          }
        }}
      />

      {/* WebGL Error Fallback & State-Preserving Recovery */}
      {hud?.webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b111a]/95 p-6">
          <div className="max-w-md border border-[#ff4655] bg-slate-900 p-6 text-center shadow-2xl">
            <h2 className="font-display text-xl font-bold text-[#ff4655]">
              3Dレンダリングを初期化できません
            </h2>
            <p className="mt-2 text-sm text-slate-300">{hud.webglError}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleReinitializeWebGL}
                className="cursor-pointer bg-[#ff4655] px-4 py-2 text-xs font-bold tracking-wider text-white hover:bg-[#ff5d6b]"
              >
                3Dレンダリングを再初期化
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="cursor-pointer border border-white/25 bg-slate-800 px-4 py-2 text-xs font-bold tracking-wider text-slate-200 hover:bg-slate-700"
              >
                ページを再読み込み
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Connecting State */}
      {waitingForRoom && !hud?.webglError && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(8, 12, 20, 0.85)' }}
        >
          <div className="border border-slate-700 bg-[#0b111a] px-8 py-5 text-center">
            <div className="font-display text-lg font-bold tracking-wider text-white">
              ROOM {roomId} に接続中...
            </div>
            <button
              onClick={handleLeaveRoom}
              className="mt-4 cursor-pointer border border-slate-600 bg-slate-800 px-4 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              キャンセル
            </button>
          </div>
        </div>
      )}

      {/* Custom Lobby Overlay */}
      {inLobby && roomSnapshot && myNetId && !hud?.webglError && (
        <Suspense fallback={OVERLAY_LOADING_FALLBACK}>
          <LobbyOverlay
            snapshot={roomSnapshot}
            myClientId={myNetId}
            chatMessages={chatMessages}
            onlineFriends={onlineFriends}
            socialUnreadCount={
              (socialState?.incomingRequests.length || 0) +
              (socialState?.pendingInvites.length || 0)
            }
            roomError={roomConnectionError}
            onClearRoomError={() => setRoomConnectionError(null)}
            onInviteFriend={(uid) => void handleInviteFriend(uid)}
            onOpenSocial={() => setSocialOpen(true)}
            onSwitchRole={(role, team, agentId, slotIndex) =>
              engineRef.current?.switchMultiplayerRole(role, team, agentId, slotIndex)
            }
            onToggleReady={() => engineRef.current?.toggleLobbyReady()}
            onAddBot={(team, slotIndex) => engineRef.current?.addLobbyBot(team, slotIndex)}
            onRemoveBot={(botId) => engineRef.current?.removeLobbyBot(botId)}
            onKickPlayer={(targetId) => engineRef.current?.kickLobbyPlayer(targetId)}
            onTransferHost={(targetId) => engineRef.current?.transferRoomHost(targetId)}
            onUpdateConfig={(mode, bots, mapPref, customConfig, visibility) => {
              const resolvedPref: MapPreference = mapPref ?? customConfig?.mapPref ?? 'random';
              engineRef.current?.updateRoomConfig(
                mode,
                bots,
                resolvedPref,
                customConfig ? { ...customConfig, mapPref: resolvedPref } : undefined,
                visibility
              );
            }}
            onStartMatch={() => engineRef.current?.startMultiplayerMatch()}
            onSendChat={(text) => engineRef.current?.sendChat(text, 'all')}
            onLeave={handleLeaveRoom}
          />
        </Suspense>
      )}

      {/* Valorant-Style Agent Select Phase (mounts silently beneath MapRevealOverlay during background preload) */}
      {inAgentSelect && hud && !inLobby && !waitingForRoom && !hud.webglError && (
        <Suspense fallback={mapRevealState ? null : OVERLAY_LOADING_FALLBACK}>
          <AgentSelectOverlay
            hud={hud}
            chatMessages={chatMessages}
            isOccluded={Boolean(mapRevealState)}
            onStageReady={() => setAgentSelectStageReady(true)}
            onSelectAgent={(agentId, lock) => {
              if (lock && !hud.isMultiplayer && hud.mode !== 'practice') {
                setMapRevealState(null);
                setMatchIntroActive(true);
              }
              engineRef.current?.selectAgent(agentId, lock);
              if (lock) {
                setPauseMenuOpen(false);
                setBuyMenuOpen(false);
                setSettingsOpen(false);
                setSocialOpen(false);
              }
            }}
            onSendChat={(text, channel) => engineRef.current?.sendChat(text, channel)}
            onOpenMenu={handleReturnToLobby}
          />
        </Suspense>
      )}

      {/* Full-Bleed Map Loading & 5v5 Match Intro VS Screen (LOADING -> MATCH_INTRO -> GAMEPLAY) */}
      {hud &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !mapRevealState &&
        !waitingForRoom &&
        !hud.webglError &&
        !isMatchEnd &&
        (effectiveMapLoading || Boolean(hud.roomLoadingHold) || matchIntroActive) && (
          <Suspense fallback={OVERLAY_LOADING_FALLBACK}>
            <MatchIntroOverlay
              hud={hud}
              isLoadingMap={effectiveMapLoading}
              onLocalReady={() => {
                engineRef.current?.reportMatchLoadReady();
              }}
              onDismiss={() => {
                setMatchIntroActive(false);
                engineRef.current?.setIntroHold(false);
                engineRef.current?.setUiInputBlocked(false);
                if (!hud.spectating) {
                  engineRef.current?.lockPointer(false);
                }
              }}
              onCancelToLobby={handleReturnToLobby}
            />
          </Suspense>
        )}

      {/* Detailed 3D Map Load Error Overlay (never silently drops into fake box map) */}
      {hud &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !waitingForRoom &&
        !hud.webglError &&
        hud.driveMapError && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090f18]/94 p-6">
            <div className="w-full max-w-lg border border-[#ff4655] bg-[#101823] p-6 shadow-2xl">
              <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#ff4655] uppercase">
                3D MAP LOAD ERROR
              </div>
              <h2 className="mt-1 font-valorant text-2xl font-bold text-white">
                3Dマップモデルの読み込みに失敗しました
              </h2>
              <div className="mt-3 space-y-1.5 border border-white/10 bg-[#090f17] p-3 font-mono text-[11px] text-slate-300">
                <div className="break-all">
                  <span className="text-slate-500">URL: </span>
                  <span className="text-[#65e8cb]">{hud.driveMapError.url}</span>
                </div>
                <div>
                  <span className="text-slate-500">STATUS: </span>
                  <span className="text-amber-300">
                    {hud.driveMapError.status !== null ? `HTTP ${hud.driveMapError.status}` : 'DECODE / NETWORK'}
                  </span>
                </div>
                <div className="break-words">
                  <span className="text-slate-500">DETAIL: </span>
                  <span className="text-[#ff8a93]">{hud.driveMapError.detail}</span>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleReturnToLobby}
                  className="cursor-pointer border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-white/20"
                >
                  ロビーへ戻る
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.retryDriveMapLoad()}
                  className="cursor-pointer bg-[#ff4655] px-5 py-2 text-xs font-bold tracking-wider text-white hover:bg-[#ff5d6b]"
                >
                  再読み込みを試す
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Active HUD Overlay */}
      {hud &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !waitingForRoom &&
        !hud.webglError && (
          <HudOverlay
            hud={hud}
            crosshair={settings.crosshair}
            keybinds={settings.keybinds}
            showScoreboard={showScoreboard}
            chatMessages={chatMessages}
            chatOpen={chatOpen}
            onOpenChat={() => {
              engineRef.current?.unlockPointer();
              setChatOpen(true);
            }}
            onCloseChat={() => {
              setChatOpen(false);
              if (!hud.spectating) engineRef.current?.lockPointer(true);
            }}
            onSendChat={(text, channel) => engineRef.current?.sendChat(text, channel)}
            onRequestLock={() => engineRef.current?.lockPointer(true)}
            showPointerLockPrompt={Boolean(gameplayCanCapturePointer && !hud.pointerLocked)}
            onOpenBuyMenu={() => {
              if (!hud.spectating) {
                engineRef.current?.unlockPointer();
                setBuyMenuOpen(true);
              }
            }}
            onOpenMenu={handleReturnToLobby}
            onOpenSettings={() => {
              engineRef.current?.unlockPointer();
              setSettingsOpen(true);
            }}
            practiceDrawerOpen={practiceDrawerOpen}
            onTogglePracticeDrawer={() => {
              setPracticeDrawerOpen((prev) => {
                const next = !prev;
                if (next) engineRef.current?.unlockPointer();
                else engineRef.current?.lockPointer(true);
                return next;
              });
            }}
            onUpdatePracticeConfig={(p) => engineRef.current?.updatePracticeConfig(p)}
            onResetPractice={() => engineRef.current?.resetPracticeSession()}
            onSelectPracticeWeapon={(w) => engineRef.current?.selectPracticeWeapon(w)}
            onClearPracticeDecals={() => engineRef.current?.clearPracticeDecals()}
            tacticalMapOpen={tacticalMapOpen}
            onToggleTacticalMap={() => {
              setTacticalMapOpen((prev) => {
                const next = !prev;
                if (next) engineRef.current?.unlockPointer();
                else if (!hud.spectating) engineRef.current?.lockPointer(true);
                return next;
              });
            }}
            pingWheelOpen={pingWheelOpen}
            onClosePingWheel={() => {
              setPingWheelOpen(false);
              if (!hud.spectating) engineRef.current?.lockPointer(true);
            }}
            onPlacePing={handlePlacePing}
            onClearPings={handleClearPings}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            activeSpray={activeSpray}
          />
        )}

      {/* Spectator Broadcast Console Overlay */}
      {hud &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !waitingForRoom &&
        hud.spectating &&
        !hud.webglError && (
          <Suspense fallback={null}>
            <SpectatorOverlay
              hud={hud}
              chatMessages={chatMessages}
              onSelectTarget={(id) => engineRef.current?.selectSpectateTarget(id)}
              onCycleTarget={(delta) => engineRef.current?.cycleSpectateTarget(delta)}
              onSetCameraMode={(mode) => engineRef.current?.setSpectateCameraMode(mode)}
              onToggleXray={() => engineRef.current?.toggleSpectateXray()}
              onRequestLock={() => engineRef.current?.lockPointer(true)}
              onSendChat={(text) => engineRef.current?.sendChat(text, 'all')}
              onOpenMenu={handleReturnToLobby}
              onEnterReplay={(roundNumber) => engineRef.current?.enterReplay(roundNumber)}
              onExitReplay={() => engineRef.current?.exitReplay()}
              onSetReplayPlaying={(playing) => engineRef.current?.setReplayPlaying(playing)}
              onSetReplaySpeed={(speed) => engineRef.current?.setReplaySpeed(speed)}
              onSeekReplay={(timeSec) => engineRef.current?.seekReplay(timeSec)}
            />
          </Suspense>
        )}

      {/* Buy Menu (Players only) */}
      {hud &&
        buyMenuOpen &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !hud.spectating &&
        !isMatchEnd && (
          <Suspense fallback={null}>
            <BuyMenu
              hud={hud}
              onBuyWeapon={handleBuyWeapon}
              onBuyShield={handleBuyShield}
              onBuyAbility={handleBuyAbility}
              onRefundWeapon={handleRefundWeapon}
              onRefundShield={handleRefundShield}
              onRefundAbility={handleRefundAbility}
              onRequestWeapon={handleRequestWeapon}
              onCancelWeaponRequest={handleCancelWeaponRequest}
              onBuyWeaponForAlly={handleBuyWeaponForAlly}
              onSkipBuy={() => engineRef.current?.skipBuyPhase()}
              onSendChat={(text, channel) => engineRef.current?.sendChat(text, channel)}
              onClose={() => {
                setBuyMenuOpen(false);
                engineRef.current?.lockPointer(true);
              }}
            />
          </Suspense>
        )}

      {/* In-Match ESC Pause Menu (Shown ONLY when ESC pressed / pointer unlocked mid-match) */}
      {pauseMenuOpen &&
        hasStarted &&
        !menuOpen &&
        !inLobby &&
        !inAgentSelect &&
        !isMatchEnd &&
        !settingsOpen &&
        !socialOpen &&
        !soundManagerOpen &&
        !buyMenuOpen && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center p-4"
            style={{
              backgroundColor: 'rgba(8, 13, 21, 0.78)',
            }}
          >
            <div className="w-full max-w-[360px] border border-white/15 bg-[#101924]/92 p-6 shadow-2xl">
              <div className="mb-5 border-b border-white/12 pb-3 text-center">
                <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#18E6B8] uppercase">
                  MATCH PAUSED
                </div>
                <div className="mt-1 font-valorant text-3xl font-bold tracking-[0.12em] text-[#ECE8E1]">
                  ポーズメニュー
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPauseMenuOpen(false);
                    engineRef.current?.resumeGame();
                  }}
                  className="w-full cursor-pointer bg-[#FF4655] hover:bg-[#ff5967] py-2.5 font-display text-sm font-bold tracking-[0.14em] text-white uppercase transition-colors"
                >
                  ゲームに戻る (FPS操作)
                </button>

                {!hud?.spectating && (
                  <button
                    type="button"
                    onClick={() => {
                      setPauseMenuOpen(false);
                      setBuyMenuOpen(true);
                    }}
                    className="w-full cursor-pointer border border-white/18 bg-white/[0.06] hover:border-[#18E6B8] hover:text-[#18E6B8] py-2 font-display text-xs font-bold tracking-[0.14em] text-[#ECE8E1] uppercase transition-colors"
                  >
                    購入メニュー [{formatKeyCode(normalizeKeybinds(settings.keybinds).buyMenu, true)}]
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(true);
                  }}
                  className="w-full cursor-pointer border border-white/18 bg-white/[0.06] hover:border-[#18E6B8] hover:text-[#18E6B8] py-2 font-display text-xs font-bold tracking-[0.14em] text-[#ECE8E1] uppercase transition-colors"
                >
                  設定 (感度・キー配置・クロスヘア・オーディオ)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSocialOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 border border-white/18 bg-white/[0.06] hover:border-[#18E6B8] hover:text-[#18E6B8] py-2 font-display text-xs font-bold tracking-[0.14em] text-[#ECE8E1] uppercase transition-colors"
                >
                  <span>フレンド ({onlineFriends.length} オンライン)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSoundManagerOpen(true);
                  }}
                  className="w-full cursor-pointer border border-white/18 bg-white/[0.06] hover:border-[#18E6B8] hover:text-[#18E6B8] py-2 font-display text-xs font-bold tracking-[0.14em] text-[#ECE8E1] uppercase transition-colors"
                >
                  サウンドマネージャー
                </button>

                {/* Authentic VALORANT Custom Game Cheats Panel (Only when allowCheats is ON) */}
                {hud?.customConfig?.allowCheats && (
                  <div className="mt-2 border border-[#65e8cb]/40 bg-[#0b1822]/90 p-3">
                    <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
                      <span className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#65e8cb]">
                        CUSTOM CHEATS · チート機能
                      </span>
                      <span className="font-mono text-[10px] text-emerald-300">ENABLED</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => engineRef.current?.applyCustomCheat('toggleInvulnerable')}
                        className={`cursor-pointer border px-2 py-1.5 text-left transition ${
                          hud.customConfig.invulnerable ||
                          roomSnapshot?.players.find((p) => p.id === myNetId)?.invulnerable
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/15 bg-white/5 text-white/80 hover:border-[#65e8cb]'
                        }`}
                      >
                        無敵:{' '}
                        {hud.customConfig.invulnerable ||
                        roomSnapshot?.players.find((p) => p.id === myNetId)?.invulnerable
                          ? 'ON'
                          : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => engineRef.current?.applyCustomCheat('toggleInfiniteAmmo')}
                        className={`cursor-pointer border px-2 py-1.5 text-left transition ${
                          hud.customConfig.infiniteAmmo
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/15 bg-white/5 text-white/80 hover:border-[#65e8cb]'
                        }`}
                      >
                        無限弾薬: {hud.customConfig.infiniteAmmo ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => engineRef.current?.applyCustomCheat('toggleInfiniteCredits')}
                        className={`cursor-pointer border px-2 py-1.5 text-left transition ${
                          hud.customConfig.infiniteCredits
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/15 bg-white/5 text-white/80 hover:border-[#65e8cb]'
                        }`}
                      >
                        無限クレジット: {hud.customConfig.infiniteCredits ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          engineRef.current?.applyCustomCheat('toggleInfiniteAbilities')
                        }
                        className={`cursor-pointer border px-2 py-1.5 text-left transition ${
                          hud.customConfig.infiniteAbilities
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/15 bg-white/5 text-white/80 hover:border-[#65e8cb]'
                        }`}
                      >
                        クールダウンなし: {hud.customConfig.infiniteAbilities ? 'ON' : 'OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => engineRef.current?.applyCustomCheat('skipBuy')}
                        className="cursor-pointer border border-white/15 bg-white/5 px-2 py-1.5 text-center text-white/85 hover:border-[#65e8cb] hover:text-[#65e8cb]"
                      >
                        購入フェーズ終了
                      </button>
                      <button
                        type="button"
                        onClick={() => engineRef.current?.applyCustomCheat('respawn')}
                        className="cursor-pointer border border-white/15 bg-white/5 px-2 py-1.5 text-center text-white/85 hover:border-[#65e8cb] hover:text-[#65e8cb]"
                      >
                        即時リスポーン
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          engineRef.current?.applyCustomCheat('endRound', {
                            winnerTeam: 'attackers',
                          })
                        }
                        className="cursor-pointer border border-[#4fd1c5]/45 bg-[#4fd1c5]/12 px-2 py-1.5 text-center text-[#4fd1c5] hover:bg-[#4fd1c5]/25"
                      >
                        ラウンド終了 (攻撃勝)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          engineRef.current?.applyCustomCheat('endRound', {
                            winnerTeam: 'defenders',
                          })
                        }
                        className="cursor-pointer border border-[#ff4655]/45 bg-[#ff4655]/12 px-2 py-1.5 text-center text-[#ff8b94] hover:bg-[#ff4655]/25"
                      >
                        ラウンド終了 (防衛勝)
                      </button>
                    </div>
                  </div>
                )}

                <div className="my-1.5 h-px bg-white/10" />

                <div className="grid grid-cols-2 gap-2">
                  {hud?.mode === 'tactical' && (
                    <button
                      type="button"
                      onClick={() => setSurrenderConfirmOpen(true)}
                      className="cursor-pointer border border-amber-400/45 bg-amber-400/10 py-2 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-400/20"
                    >
                      降参投票 (/ff)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const firstOther = hud?.scoreboard.find((p) => !p.isPlayer)?.name || '';
                      setReportTargetName(firstOther);
                      setReportReasons([]);
                      setReportSubmittedMsg(null);
                      setReportModalOpen(true);
                    }}
                    className={`cursor-pointer border border-white/20 bg-white/5 py-2 text-xs font-bold text-[#cbd5e1] transition-colors hover:border-[#ff4655] hover:text-[#ff8a93] ${
                      hud?.mode !== 'tactical' ? 'col-span-2' : ''
                    }`}
                  >
                    プレイヤー通報
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleReturnToLobby}
                  className="w-full cursor-pointer border border-[#FF4655]/45 bg-[#2a1218]/75 hover:bg-[#FF4655] py-2 font-display text-xs font-bold tracking-[0.14em] text-[#ffb3ba] hover:text-white uppercase transition-colors"
                >
                  ロビーへ戻る
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Surrender Vote Confirmation Modal */}
      {surrenderConfirmOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 10, 16, 0.84)' }}
        >
          <div className="w-full max-w-md border border-amber-400/50 bg-[#101925] p-6 text-[#ece8e1] shadow-2xl rp-screen-enter">
            <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-amber-300">
              SURRENDER VOTE · 降参確認
            </div>
            <h3 className="mt-1 font-valorant text-3xl font-bold tracking-wider text-white">
              このマッチを降参しますか？
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#9fb2c5]">
              降参を確定すると現在の試合を終了し、メインロビーへ戻ります。進行中のラウンドは中断されます。
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSurrenderConfirmOpen(false)}
                className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-[#ece8e1] hover:bg-white/10"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={() => {
                  setSurrenderConfirmOpen(false);
                  handleReturnToLobby();
                }}
                className="cursor-pointer bg-[#ff4655] px-5 py-2 text-xs font-black tracking-wider text-white hover:bg-[#ff5f6d]"
              >
                降参してロビーへ戻る
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Player Report Modal */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 10, 16, 0.84)' }}
        >
          <div className="w-full max-w-md border border-white/20 bg-[#101925] p-6 text-[#ece8e1] shadow-2xl rp-screen-enter">
            <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#ff4655]">
              PLAYER REPORT · プレイヤー通報
            </div>
            <h3 className="mt-1 font-valorant text-3xl font-bold tracking-wider text-white">
              問題行為を報告
            </h3>

            {reportSubmittedMsg ? (
              <div className="mt-4 space-y-4">
                <div className="border border-[#18e6b8]/45 bg-[#18e6b8]/12 p-3 text-xs font-bold text-[#18e6b8]">
                  {reportSubmittedMsg}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="cursor-pointer bg-[#18e6b8] px-5 py-2 text-xs font-black text-[#09121a]"
                  >
                    閉じる
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-xs">
                <div>
                  <div className="mb-1 text-[10px] font-bold text-[#9fb2c5]">対象プレイヤー</div>
                  <select
                    value={reportTargetName}
                    onChange={(e) => setReportTargetName(e.target.value)}
                    className="w-full border border-white/20 bg-[#09111a] px-3 py-2 text-xs text-white focus:border-[#18e6b8] focus:outline-none"
                  >
                    {(hud?.scoreboard || [])
                      .filter((p) => !p.isPlayer)
                      .map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name} ({p.team === 'attackers' ? 'ATK' : 'DEF'})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <div className="mb-1.5 text-[10px] font-bold text-[#9fb2c5]">通報理由 (複数選択可)</div>
                  <div className="space-y-1.5">
                    {[
                      '不適切なチャット・暴言',
                      '放置 (AFK) / 試合放棄',
                      '不正行為 / チートの疑い',
                      '利敵行為・妨害プレイ',
                    ].map((reason) => {
                      const checked = reportReasons.includes(reason);
                      return (
                        <label
                          key={reason}
                          className="flex cursor-pointer items-center gap-2 border border-white/10 bg-[#09111a] px-3 py-2"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setReportReasons((prev) =>
                                checked ? prev.filter((r) => r !== reason) : [...prev, reason]
                              )
                            }
                            className="h-3.5 w-3.5 accent-[#ff4655]"
                          />
                          <span>{reason}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(false)}
                    className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2 font-bold text-[#ece8e1]"
                  >
                    キャンセル
                  </button>
                  <button
                    type="button"
                    disabled={!reportTargetName || reportReasons.length === 0}
                    onClick={() => {
                      setReportSubmittedMsg(
                        `「${reportTargetName}」の通報を受理しました（ローカルログに記録）。`
                      );
                    }}
                    className="cursor-pointer bg-[#ff4655] px-5 py-2 font-black text-white disabled:opacity-45"
                  >
                    通報を送信
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mid-Match Connection Error / Disconnect Recovery Dialog */}
      {roomConnectionError && hasStarted && !menuOpen && (
        <div
          className="fixed inset-0 z-[72] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 10, 16, 0.86)' }}
        >
          <div className="w-full max-w-md border border-[#ff4655] bg-[#101823] p-6 text-[#ece8e1] shadow-2xl rp-screen-enter">
            <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#ff4655]">
              CONNECTION NOTICE · 通信状態
            </div>
            <h3 className="mt-1 font-valorant text-3xl font-bold tracking-wider text-white">
              ルーム接続エラー
            </h3>
            <p className="mt-2 border border-white/10 bg-[#09111a] p-3 text-xs text-[#ffb3ba]">
              {roomConnectionError}
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRoomConnectionError(null)}
                className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-[#ece8e1] hover:bg-white/10"
              >
                閉じる
              </button>
              <button
                type="button"
                onClick={() => {
                  setRoomConnectionError(null);
                  handleReturnToLobby();
                }}
                className="cursor-pointer bg-[#ff4655] px-5 py-2 text-xs font-black tracking-wider text-white hover:bg-[#ff5f6d]"
              >
                ロビーへ戻る
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Match Result / MVP / Timeline / RR Progression Screen */}
      {isMatchEnd && hud && !menuOpen && !hud.webglError && (
        <Suspense fallback={OVERLAY_LOADING_FALLBACK}>
          <MatchResultOverlay
            hud={hud}
            onPlayAgain={() => {
              if (hud.mode === 'practice') {
                handleStartPracticeRange(hud.practiceConfig, 'ascent');
              } else {
                handleReturnToLobby();
                handleStartOnlineMatchmaking();
              }
            }}
            onReturnToLobby={handleReturnToLobby}
          />
        </Suspense>
      )}

      {/* Pre-Game / Pause Menu */}
      {menuOpen && !hud?.webglError && (
        <MenuOverlay
          isMatchEnd={Boolean(isMatchEnd)}
          hasStarted={hasStarted}
          playCategory={playCategory}
          playerName={playerName}
          myDisplayTag={
            socialState?.me?.displayTag || `${playerName}#${playerTag}`
          }
          myUserId={identityRef.current.userId}
          partyMembers={socialState?.party?.members || []}
          socialFriends={socialState?.friends || []}
          socialOnlineUsers={socialState?.onlineUsers || []}
          matchmakingStatus={matchmakingStatus}
          onlineBackendMode={socialState?.backendMode || 'guest_offline'}
          socialOnlineCount={onlineFriends.length}
          socialUnreadCount={
            (socialState?.incomingRequests.length || 0) +
            (socialState?.pendingInvites.length || 0)
          }
          roomId={roomId}
          fillBots={fillBots}
          selectedMode={selectedMode}
          tacticalRoundsToWin={tacticalRoundsToWin}
          tacticalQueueType={tacticalQueueType}
          selectedTeam="random"
          selectedMap="random"
          settings={settings}
          hud={hud}
          onSelectPlayCategory={setPlayCategory}
          onChangePlayerName={setPlayerName}
          onChangeRoomId={setRoomId}
          onChangeFillBots={setFillBots}
          onSelectMode={setSelectedMode}
          onSelectTacticalQueueType={(q) => {
            setTacticalQueueType(q);
            setSelectedTeam('random');
          }}
          onSelectTacticalRoundsToWin={(r) => setTacticalQueueType(r === 13 ? 'unrated' : 'swiftplay')}
          onSelectTeam={() => setSelectedTeam('random')}
          onSelectMap={() => setSelectedMap('random')}
          onUpdateSettings={handleUpdateSettings}
          onLaunchSolo={handleLaunchSolo}
          onStartPracticeRange={handleStartPracticeRange}
          onStartCustomMatch={handleStartCustomMatch}
          onCreateOnlineCustomRoom={(rId, cfg, fb, vis) =>
            handleCreateOnlineCustomRoom(rId, cfg, fb, vis)
          }
          onQuickMatch={handleQuickMatch}
          onStartOnlineMatchmaking={handleStartOnlineMatchmaking}
          onCancelMatchmaking={handleCancelMatchmaking}
          onForceStartMatchmakingWithBots={handleForceStartMatchmakingWithBots}
          onLeaveParty={() => socialClientRef.current?.leaveParty()}
          onEditProfile={() => {
            setProfileEditMode(true);
            setProfileModalOpen(true);
          }}
          onJoinMultiplayer={(role, targetId) => handleJoinMultiplayer(role, targetId)}
          customRoomError={roomConnectionError}
          onClearCustomRoomError={() => setRoomConnectionError(null)}
          onOpenSocial={() => setSocialOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenSoundManager={() => setSoundManagerOpen(true)}
          onLeaveRoom={handleLeaveRoom}
          onResume={handleResume}
          onNavTabChange={setMenuNavTab}
        />
      )}

      {/* FPS / GPU Load Performance Monitor Overlay (OFF / SIMPLE / DETAILED) */}
      <PerformanceOverlay
        mode={settings.perfMonitorMode ?? 'off'}
        getTelemetry={getPerfTelemetry}
      />

      {/* Global Social / Friends Drawer & Real-Time Party/Room Invite Notifications */}
      {socialOpen && (
        <Suspense fallback={null}>
          <SocialPanel
            open={socialOpen}
            onClose={() => {
              setSocialOpen(false);
            }}
            socialState={socialState}
            notice={socialNotice}
            activeRoomId={roomSnapshot?.roomId || null}
            onSendFriendRequest={(q) => socialClientRef.current?.sendFriendRequest(q)}
            onRespondFriendRequest={(id, acc) =>
              socialClientRef.current?.respondFriendRequest(id, acc)
            }
            onRemoveFriend={(uid) => socialClientRef.current?.removeFriend(uid)}
            onInviteFriendToParty={handleInviteFriendToParty}
            onInviteFriend={(uid) => void handleInviteFriend(uid)}
            onJoinFriendRoom={(rId) => void handleJoinMultiplayer('player', rId)}
            onAcceptInvite={handleAcceptInvite}
            onDismissInvite={(invId) => socialClientRef.current?.dismissInvite(invId)}
            onLeaveParty={() => socialClientRef.current?.leaveParty()}
            onToggleAway={(away) => socialClientRef.current?.setManualAway(away)}
            onEditProfile={() => {
              setProfileEditMode(true);
              setProfileModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* First-Launch / Editable VALORANT Player Name & 4-Char Tag Setup Modal */}
      {profileModalOpen && (
        <Suspense fallback={null}>
          <ProfileSetupModal
            open={profileModalOpen}
            initialName={playerName}
            initialTag={playerTag}
            currentUserId={identityRef.current.userId}
            existingUsers={existingSocialUsers}
            allowCancel={profileEditMode}
            onSave={handleSaveProfile}
            onSwitchAccount={handleSwitchAccount}
            onCreateNewAccount={handleCreateNewAccount}
            onClose={() => {
              setProfileModalOpen(false);
              setProfileEditMode(false);
            }}
          />
        </Suspense>
      )}

      {/* Authentic VALORANT Esc Tabbed Settings Modal (General / Crosshair / Audio) */}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            settings={settings}
            accountDisplayTag={`${playerName}#${playerTag}`}
            effectiveGraphicsQuality={hud?.effectiveGraphicsQuality}
            currentFps={hud?.fps}
            onUpdateSettings={handleUpdateSettings}
            onOpenSoundManager={() => setSoundManagerOpen(true)}
            onOpenMainMenu={handleReturnToLobby}
            onClose={() => {
              flushPendingAccountSettingsSave();
              setSettingsOpen(false);
              if (!hud?.spectating && hasStarted && !menuOpen && !pauseMenuOpen) {
                engineRef.current?.lockPointer(true);
              }
            }}
          />
        </Suspense>
      )}

      {/* Match Found 5 -> 0 Countdown Screen before entering Character Select */}
      {matchFoundActive && (
        <MatchFoundOverlay
          modeLabel={
            selectedMode === 'deathmatch'
              ? 'DEATHMATCH'
              : selectedMode === 'practice'
                ? 'PRACTICE RANGE'
                : tacticalQueueType === 'competitive'
                  ? 'COMPETITIVE · RANKED (FIRST TO 13)'
                  : tacticalQueueType === 'swift_competitive'
                    ? 'SWIFT COMPETITIVE · RANKED (FIRST TO 5)'
                    : tacticalQueueType === 'unrated'
                      ? 'UNRATED · FIRST TO 13'
                      : 'SWIFTPLAY · FIRST TO 5'
          }
          mapLabel={
            selectedMap === 'random'
              ? `RANDOM MAP (全${MAP_IDS.length}マップ)`
              : `${(MAPS_DATA[selectedMap] || MAPS_DATA.ascent).codename} (${(MAPS_DATA[selectedMap] || MAPS_DATA.ascent).nameJa})`
          }
          onComplete={handleMatchFoundComplete}
        />
      )}

      {/* 4-Second Per-Map Splash Reveal Screen shown right after Match Found countdown while Agent Select preloads seamlessly underneath */}
      {mapRevealState && (
        <MapRevealOverlay
          mapId={mapRevealState.mapId}
          mode={mapRevealState.mode}
          queueType={mapRevealState.queueType}
          isBackgroundReady={
            Boolean(hud?.webglError) ||
            (inAgentSelect && agentSelectStageReady) ||
            (hasStarted && !inAgentSelect && !waitingForRoom && hud !== null && hud.phase !== 'lobby')
          }
          onComplete={handleMapRevealComplete}
        />
      )}

      {/* Zero-Latency Local Web Audio + IndexedDB Sound Manager & Soundboard */}
      {soundManagerOpen && (
        <Suspense fallback={null}>
          <SoundManagerModal
            open={soundManagerOpen}
            onClose={() => setSoundManagerOpen(false)}
            volume={settings.volume}
            onChangeVolume={(volume) => handleUpdateSettings({ volume })}
          />
        </Suspense>
      )}

      {/* Skippable RADIANT POINT Brand Boot Splash Screen */}
      {showBootSplash && !(import.meta.env.DEV && devPreviewOpen) && (
        <BootSplashOverlay
          onlineBackendMode={socialState?.backendMode || 'guest_offline'}
          onComplete={() => setShowBootSplash(false)}
        />
      )}

      {/* Developer-Only UI Preview Mode (import.meta.env.DEV only; completely stripped from vite build) */}
      {import.meta.env.DEV && !devPreviewOpen && menuOpen && !showBootSplash && (
        <button
          type="button"
          data-testid="open-dev-preview-btn"
          onClick={() => setDevPreviewOpen(true)}
          className="fixed bottom-3 left-3 z-[85] cursor-pointer border border-[#18e6b8]/55 bg-[#0b141e]/95 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-[#18e6b8] shadow-lg hover:bg-[#18e6b8] hover:text-[#071018]"
          title="開発者専用 UI プレビューモードを開く (Ctrl+Shift+D)"
        >
          DEV UI PREVIEW
        </button>
      )}

      {import.meta.env.DEV && devPreviewOpen && DevPreviewMode && (
        <Suspense fallback={null}>
          <DevPreviewMode
            initialScreen={initialDevPreview.screen || undefined}
            cleanMode={initialDevPreview.clean}
            onExit={() => setDevPreviewOpen(false)}
          />
        </Suspense>
      )}

      {/* Lobby & Agent Select YouTube BGM Players (mutually exclusive via resolveActiveBgmTrack) */}
      {(() => {
        const activeBgmTrack = resolveActiveBgmTrack(screenState, Boolean(isMatchEnd), {
          waitingForRoom,
          hasErrorOverlay: Boolean(hud?.webglError || hud?.driveMapError),
        });
        const bgmVol = (settings.volume ?? 0.7) * (settings.bgmVolume ?? 0.55);
        return (
          <>
            <LobbyBgmPlayer active={activeBgmTrack === 'lobby'} volume={bgmVol} />
            <LobbyBgmPlayer
              active={activeBgmTrack === 'agent_select'}
              volume={bgmVol}
              videoId={AGENT_SELECT_BGM_VIDEO_ID}
              restartOnActivate
            />
          </>
        );
      })()}
    </div>
  );
}
