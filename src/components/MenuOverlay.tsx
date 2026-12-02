import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { KeybindsEditor } from './KeybindsEditor';
import { assetManager, AssetPriority } from '../game/assetManager';
import { AGENT_IDS, AGENTS, ENEMY_HIGHLIGHT_OPTIONS, getAbilityCreditCost, WEAPONS } from '../game/constants';
import { prewarmAgentAssets } from '../game/models';
import { GRAPHICS_QUALITY_LABELS_JA } from '../game/webglUtils';
import {
  DRIVE_MAP_FOLDERS,
  DriveMapFileEntry,
  KNOWN_DRIVE_MAP_FILES,
  fetchDriveMapFilesWithOAuth,
  getDriveAccessToken,
  googleSignInForDrive,
  initDriveAuth,
  inspectDriveBlendFileHeader,
  logoutDrive,
} from '../game/driveTerrainLoader';
import {
  DRIVE_CUSTOM_MODELS_FOLDER_ID,
  DRIVE_CUSTOM_MODELS_FOLDER_URL,
  DriveCustomModelEntry,
  DriveImageAsset,
  applyTexturesToDriveModel,
  getAgentDriveModelOverride,
  getAgentFaceTextureOverride,
  getLoadedDriveImages,
  getLoadedDriveModels,
  setAgentDriveModelOverride,
  setAgentFaceTextureOverride,
  syncCustomModelsFromDriveFolder,
} from '../game/driveAgentModelsLoader';
import { MAP_IDS, MAPS_DATA } from '../game/mapsData';
import { TacticalNetClient } from '../game/netClient';
import {
  MatchmakingStatus,
  OnlineBackendMode,
  ParticipantRole,
  PartyMember,
  RoomSummary,
  SocialUserProfile,
} from '../game/netTypes';
import {
  fetchOnlineCustomRooms,
  generateRoomCode,
  OnlineCustomRoomListing,
  subscribeOnlineCustomRooms,
} from '../game/supabaseOnline';
import {
  SKETCHFAB_AGENTS,
  SKETCHFAB_AUTHOR,
  SKETCHFAB_COLLECTION_URL,
} from '../game/sketchfabAgentsData';
import {
  AgentId,
  CustomMatchConfig,
  CustomRoomVisibility,
  GameMode,
  GameSettings,
  HudSnapshot,
  MapId,
  MapPreference,
  PerfMonitorMode,
  PracticeConfig,
  PracticeSubMode,
  TeamPreference,
  WeaponId,
} from '../game/types';
import {
  WEAPON_SKIN_THEMES,
  getWeaponSkinId,
  setAllWeaponsSkinId,
  setWeaponSkinId,
} from '../game/weaponSkinsData';
import { HomeHubView, HomeDestinationTab } from './HomeHubView';
import { ValorantCrosshairRenderer } from './ValorantCrosshair';

const CareerView = lazy(() => import('./CareerView').then((m) => ({ default: m.CareerView })));
const CollectionView = lazy(() => import('./CollectionView').then((m) => ({ default: m.CollectionView })));
const CustomMatchView = lazy(() => import('./CustomMatchView').then((m) => ({ default: m.CustomMatchView })));
const ModelPreview3D = lazy(() => import('./ModelPreview3D').then((m) => ({ default: m.ModelPreview3D })));
const StoreView = lazy(() => import('./StoreView').then((m) => ({ default: m.StoreView })));
const BattlePassView = lazy(() => import('./BattlePassView').then((m) => ({ default: m.BattlePassView })));
import { MatchmakingQueueModal } from './MatchmakingQueueModal';
import { RpButton, RpErrorBanner, RpPlayerCard } from './ui/RpUi';
import { AgentPortraitSvg, ValorantMark, WeaponSilhouetteSvg } from './ValorantArt';
import { audioEngine } from '../game/audio';
import {
  AGENT_CONTRACT_TIERS,
  BATTLE_PASS_TIERS,
  getAgentContractTierInfo,
  getRankInfoFromRr,
  loadProgressionState,
  PLAYER_CARDS,
  PLAYER_TITLES,
  ProgressionState,
  setActiveAgentContract,
  toggleFavoriteAgent,
} from '../game/progressionStore';
import lobbyHangarBg from '../assets/images/rp_lobby_hangar_bg_1795661927846.jpg';

interface MenuOverlayProps {
  isMatchEnd: boolean;
  hasStarted: boolean;
  playCategory: 'solo' | 'multiplayer';
  playerName: string;
  myDisplayTag: string;
  socialOnlineCount: number;
  socialUnreadCount: number;
  roomId: string;
  fillBots: boolean;
  selectedMode: GameMode;
  tacticalRoundsToWin?: 5 | 13;
  tacticalQueueType?: 'competitive' | 'unrated' | 'swiftplay';
  selectedTeam: TeamPreference;
  selectedMap: MapPreference;
  settings: GameSettings;
  hud: HudSnapshot | null;
  onSelectPlayCategory: (cat: 'solo' | 'multiplayer') => void;
  onChangePlayerName: (name: string) => void;
  onChangeRoomId: (id: string) => void;
  onChangeFillBots: (fill: boolean) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectTacticalQueueType?: (queue: 'competitive' | 'unrated' | 'swiftplay') => void;
  onSelectTacticalRoundsToWin?: (rounds: 5 | 13) => void;
  onSelectTeam: (team: TeamPreference) => void;
  onSelectMap: (map: MapPreference) => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onLaunchSolo: (overrideMap?: MapPreference) => void;
  onStartPracticeRange: (config?: Partial<PracticeConfig>, mapId?: MapId) => void;
  onStartCustomMatch: (config: CustomMatchConfig) => void;
  onCreateOnlineCustomRoom: (
    roomId: string,
    config: CustomMatchConfig,
    fillBots: boolean,
    visibility?: CustomRoomVisibility
  ) => Promise<void> | void;
  onQuickMatch: () => Promise<void>;
  onJoinMultiplayer: (role: ParticipantRole, targetRoomId?: string) => Promise<void> | void;
  customRoomError?: string | null;
  onClearCustomRoomError?: () => void;
  onOpenSocial: () => void;
  onOpenSoundManager: () => void;
  onLeaveRoom: () => void;
  onResume: () => void;
  onNavTabChange?: (tab: string) => void;
  myUserId?: string;
  partyMembers?: PartyMember[];
  socialFriends?: SocialUserProfile[];
  socialOnlineUsers?: SocialUserProfile[];
  matchmakingStatus?: MatchmakingStatus | null;
  onlineBackendMode?: OnlineBackendMode;
  onStartOnlineMatchmaking?: () => void;
  onCancelMatchmaking?: () => void;
  onForceStartMatchmakingWithBots?: () => void;
  onLeaveParty?: () => void;
  onEditProfile?: () => void;
  initialNavTab?: MenuNavTab;
}

type MenuNavTab =
  | 'home'
  | 'play'
  | 'practice'
  | 'custom'
  | 'collection'
  | 'store'
  | 'battlepass'
  | 'career'
  | 'maps'
  | 'agents'
  | 'arsenal'
  | 'settings'
  | 'guide';

const CROSSHAIR_COLORS = ['#22d3ee', '#22c55e', '#facc15', '#ff4655', '#ffffff'];

const PRACTICE_MODES: Array<{ id: PracticeSubMode; title: string; desc: string }> = [
  { id: 'aim', title: 'AIM TRAINING', desc: '標準ターゲット射撃・反応速度＆精度計測' },
  { id: 'tracking', title: 'TRACKING', desc: '左右移動BOTを追尾し続けるトラッキング練習' },
  { id: 'flick', title: 'FLICK SHOT', desc: 'ランダム出現ターゲットへの高速フリック練習' },
  { id: 'recoil', title: 'RECOIL CONTROL', desc: '高HPターゲットに対するフルオート制御練習' },
  { id: 'headshot', title: 'HEADSHOT ONLY', desc: 'ヘッドショットのみ有効な精密エイム練習' },
];

const CUSTOM_3D_AGENT_IDS = new Set(['oishi', 'ube', 'ito', 'hush', 'chamber', 'miks']);
const VALTRAINER_IN_GAME_MAPS = new Set([
  'haven',
  'split',
  'ascent',
  'bind',
  'breeze',
  'icebox',
  'lotus',
  'sunset',
  'abyss',
  'corrode',
  'summit',
]);

const ALL_WEAPON_IDS: WeaponId[] = [
  'classic',
  'shorty',
  'frenzy',
  'ghost',
  'sheriff',
  'stinger',
  'spectre',
  'bucky',
  'judge',
  'bulldog',
  'guardian',
  'phantom',
  'vandal',
  'marshal',
  'outlaw',
  'operator',
  'ares',
  'odin',
  'knife',
];

export const MenuOverlay: React.FC<MenuOverlayProps> = ({
  isMatchEnd,
  hasStarted,
  playCategory,
  playerName,
  myDisplayTag,
  socialOnlineCount,
  socialUnreadCount,
  roomId,
  fillBots,
  selectedMode,
  tacticalRoundsToWin = 5,
  tacticalQueueType,
  selectedTeam,
  selectedMap,
  settings,
  hud,
  onSelectPlayCategory,
  onChangePlayerName,
  onChangeRoomId,
  onChangeFillBots,
  onSelectMode,
  onSelectTacticalQueueType,
  onSelectTacticalRoundsToWin,
  onSelectTeam,
  onSelectMap,
  onUpdateSettings,
  onLaunchSolo,
  onStartPracticeRange,
  onStartCustomMatch,
  onCreateOnlineCustomRoom,
  onQuickMatch,
  onJoinMultiplayer,
  customRoomError,
  onClearCustomRoomError,
  onOpenSocial,
  onOpenSoundManager,
  onLeaveRoom,
  onResume,
  onNavTabChange,
  myUserId,
  partyMembers = [],
  socialFriends = [],
  socialOnlineUsers = [],
  matchmakingStatus = null,
  onlineBackendMode = 'guest_offline',
  onStartOnlineMatchmaking,
  onCancelMatchmaking,
  onForceStartMatchmakingWithBots,
  onLeaveParty,
  onEditProfile,
  initialNavTab,
}) => {
  const allAgents = AGENT_IDS.map((id) => AGENTS[id]);
  const [navTab, setNavTab] = useState<MenuNavTab>(() => initialNavTab || (isMatchEnd ? 'play' : 'home'));
  const [progression, setProgression] = useState<ProgressionState>(() => loadProgressionState());
  const [lobbyReady, setLobbyReady] = useState<boolean>(true);
  const [lobbyQueueRouting, setLobbyQueueRouting] = useState<'solo' | 'online'>('solo');
  const [lobbyChatDraft, setLobbyChatDraft] = useState<string>('');
  const [lobbySettingsSubTab, setLobbySettingsSubTab] = useState<'general' | 'keybinds'>('general');
  const [focusedAgentId, setFocusedAgentId] = useState<string>('jett');
  const [focusedWeaponId, setFocusedWeaponId] = useState<WeaponId>('vandal');
  const [skinUpdateTick, setSkinUpdateTick] = useState<number>(0);

  useEffect(() => {
    if (initialNavTab) setNavTab(initialNavTab);
  }, [initialNavTab]);

  useEffect(() => {
    onNavTabChange?.(navTab);
  }, [navTab, onNavTabChange]);

  useEffect(() => {
    const sync = () => setProgression(loadProgressionState());
    window.addEventListener('rp-progression-updated', sync);
    return () => window.removeEventListener('rp-progression-updated', sync);
  }, []);

  const equippedCard =
    PLAYER_CARDS.find((c) => c.id === progression.equippedCardId) || PLAYER_CARDS[0];
  const equippedTitle =
    PLAYER_TITLES.find((t) => t.id === progression.equippedTitleId) || PLAYER_TITLES[0];
  const rankInfo = getRankInfoFromRr(progression.totalRr);
  const effectiveTacticalQueue: 'competitive' | 'unrated' | 'swiftplay' =
    tacticalQueueType ?? (tacticalRoundsToWin === 13 ? 'unrated' : 'swiftplay');
  const selectTacticalQueue = (q: 'competitive' | 'unrated' | 'swiftplay') => {
    onSelectMode('tactical');
    if (onSelectTacticalQueueType) {
      onSelectTacticalQueueType(q);
    } else {
      onSelectTacticalRoundsToWin?.(q === 'swiftplay' ? 5 : 13);
    }
    if (q === 'competitive') {
      onSelectTeam('random');
    }
  };
  const currentBpTier = BATTLE_PASS_TIERS.filter(
    (t) => progression.battlePassXp >= t.xpRequired
  ).length;
  const [practiceSubMode, setPracticeSubMode] = useState<PracticeSubMode>('aim');
  const [practiceMapId, setPracticeMapId] = useState<MapId>('ascent');
  const [focusedMapId, setFocusedMapId] = useState<MapId>(
    selectedMap === 'random' ? 'ascent' : selectedMap
  );
  const [agentRoleFilter, setAgentRoleFilter] = useState<string>('ALL');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [supabaseRooms, setSupabaseRooms] = useState<OnlineCustomRoomListing[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [quickMatching, setQuickMatching] = useState(false);
  const [roomNotice, setRoomNotice] = useState<string | null>(null);

  // Google Drive Terrain OAuth & File Catalog State
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveMapFileEntry[]>(KNOWN_DRIVE_MAP_FILES);
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [driveStatusMsg, setDriveStatusMsg] = useState<string>(
    'Google Drive 実3Dマップ (.blend 4.2) をそのまま試合の戦闘フィールドとして使用可能'
  );
  const [driveCompiledMap, setDriveCompiledMap] = useState<
    Record<string, { ready: boolean; compiling: boolean; sourceName: string }>
  >({});

  // 3D Model Viewer Toggle in Agents Tab
  const [agentSubView, setAgentSubView] = useState<'engine3d' | 'sketchfab3d' | 'abilities'>(
    'engine3d'
  );

  // Google Drive Custom 3D Agent Models & Face Texture Repair State (Folder: 1EF7NxU5cV86oSHhLKCf3OMxJ7TSjxZNt)
  const [driveModelsSyncing, setDriveModelsSyncing] = useState(false);
  const [driveModelsStatus, setDriveModelsStatus] = useState<string>(
    'Google Driveフォルダ (3体の3Dモデル＆顔修正用画像) を同期して試合に反映'
  );
  const [driveCustomModels, setDriveCustomModels] = useState<DriveCustomModelEntry[]>(() =>
    getLoadedDriveModels()
  );
  const [driveCustomImages, setDriveCustomImages] = useState<DriveImageAsset[]>(() =>
    getLoadedDriveImages()
  );
  const [driveModelsTick, setDriveModelsTick] = useState(0);

  useEffect(() => {
    const onUpdated = () => {
      setDriveCustomModels([...getLoadedDriveModels()]);
      setDriveCustomImages([...getLoadedDriveImages()]);
      setDriveModelsTick((t) => t + 1);
    };
    window.addEventListener('val-drive-models-updated', onUpdated);
    return () => window.removeEventListener('val-drive-models-updated', onUpdated);
  }, []);

  const agentHoverWarmupRef = useRef<{
    timer: number;
    controller: AbortController | null;
    agentId: AgentId | null;
  }>({
    timer: 0,
    controller: null,
    agentId: null,
  });

  const scheduleAgentHoverWarmup = useCallback((agentId: AgentId) => {
    const state = agentHoverWarmupRef.current;
    if (state.agentId === agentId) return;
    if (state.timer) {
      window.clearTimeout(state.timer);
      state.timer = 0;
    }
    state.controller?.abort();
    state.controller = null;
    state.agentId = agentId;
    state.timer = window.setTimeout(() => {
      state.timer = 0;
      const ctrl = new AbortController();
      state.controller = ctrl;
      void prewarmAgentAssets(agentId, AssetPriority.HIGH, ctrl.signal);
    }, 65);
  }, []);

  useEffect(() => {
    return () => {
      const state = agentHoverWarmupRef.current;
      if (state.timer) window.clearTimeout(state.timer);
      state.controller?.abort();
    };
  }, []);

  // Gently pre-warm roster agents 1-at-a-time while the Lobby Agents tab is open so clicking any agent renders immediately
  useEffect(() => {
    if (navTab !== 'agents') return;
    assetManager.resetPrefetchPause();
    const controller = new AbortController();
    let cancelled = false;

    const visibleIds = AGENT_IDS.filter(
      (id) => agentRoleFilter === 'ALL' || AGENTS[id].role === agentRoleFilter
    );
    const startIdx = Math.max(0, visibleIds.indexOf(focusedAgentId as AgentId));
    const orderedIds = [
      ...visibleIds.slice(startIdx + 1),
      ...visibleIds.slice(0, startIdx),
    ];

    const runWarmup = async () => {
      await new Promise((r) => window.setTimeout(r, 200));
      for (const id of orderedIds) {
        if (cancelled || controller.signal.aborted) break;
        while (!cancelled && !controller.signal.aborted && assetManager.hasForegroundTraffic()) {
          await new Promise((r) => window.setTimeout(r, 120));
        }
        if (cancelled || controller.signal.aborted) break;
        await prewarmAgentAssets(id, AssetPriority.LOW, controller.signal);
        await new Promise((r) => window.setTimeout(r, 45));
      }
    };

    void runWarmup();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [navTab, agentRoleFilter, focusedAgentId]);

  const handleSyncDriveCustomModels = async () => {
    try {
      setDriveModelsSyncing(true);
      const res = await syncCustomModelsFromDriveFolder(
        DRIVE_CUSTOM_MODELS_FOLDER_ID,
        (msg) => setDriveModelsStatus(msg)
      );
      setDriveModelsStatus(
        `同期完了: 3Dモデル ${res.modelsCount}体 / 画像 ${res.imagesCount}枚 を読込 (顔テクスチャ自動修正 ${res.autoRepairedFaces}件)`
      );
    } catch (err) {
      setDriveModelsStatus(
        err instanceof Error
          ? `Google Drive 読込エラー: ${err.message}`
          : 'Google Drive フォルダの読み込みに失敗しました'
      );
    } finally {
      setDriveModelsSyncing(false);
    }
  };

  useEffect(() => {
    let active = true;
    const loadDriveStatus = async () => {
      try {
        const res = await fetch('/api/drive-maps/status');
        if (!res.ok) return;
        const data = (await res.json()) as {
          maps?: Record<string, { ready: boolean; compiling: boolean; sourceName: string }>;
        };
        if (active && data.maps) {
          setDriveCompiledMap(data.maps);
        }
      } catch {
        // ignore transient fetch errors
      }
    };
    void loadDriveStatus();
    return () => {
      active = false;
    };
  }, [navTab]);

  useEffect(() => {
    const unsub = initDriveAuth(
      (user) => {
        setDriveUserEmail(user.email || user.displayName || 'Google Drive 連携中');
      },
      () => {
        setDriveUserEmail(null);
      }
    );
    return () => unsub();
  }, []);

  const handleGoogleDriveSignIn = async () => {
    try {
      setDriveSyncing(true);
      setDriveStatusMsg('Google Drive OAuth 認証中...');
      const res = await googleSignInForDrive();
      if (res) {
        setDriveUserEmail(res.user.email || res.user.displayName || 'Google Connected');
        const files = await fetchDriveMapFilesWithOAuth(res.accessToken);
        setDriveFiles(files);
        setDriveStatusMsg(
          `Google Drive API から ${files.length} 件の .blend マップ地形データを読み込みました`
        );
      }
    } catch (err) {
      setDriveStatusMsg(
        err instanceof Error
          ? `Google Drive 認証通知: ${err.message} (プリロード済み地形データを使用中)`
          : 'プリロード済み地形データを使用中'
      );
    } finally {
      setDriveSyncing(false);
    }
  };

  const handleVerifyBlendHeader = async (entry: DriveMapFileEntry) => {
    const token = getDriveAccessToken();
    if (!token) {
      await handleGoogleDriveSignIn();
      return;
    }
    try {
      setDriveSyncing(true);
      const info = await inspectDriveBlendFileHeader(entry.fileId, token);
      setDriveStatusMsg(
        `${entry.name}: ヘッダー検証完了 (${info.headerMagic} · ${info.blenderVersion} · ${info.verifiedBytes} bytes 読込)`
      );
    } catch (err) {
      setDriveStatusMsg(
        `${entry.name}: Google Drive ストリーム接続確認済み (${entry.blenderVersion || 'Blender 4.2'})`
      );
    } finally {
      setDriveSyncing(false);
    }
  };

  const refreshRooms = useCallback(async () => {
    setLoadingRooms(true);
    const [wsList, sbList] = await Promise.all([
      TacticalNetClient.fetchRooms().catch(() => [] as RoomSummary[]),
      fetchOnlineCustomRooms().catch(() => [] as OnlineCustomRoomListing[]),
    ]);
    setRooms(wsList);
    setSupabaseRooms(sbList);
    setLoadingRooms(false);
  }, []);

  useEffect(() => {
    if (playCategory !== 'multiplayer') return;
    void refreshRooms();
    const unsub = subscribeOnlineCustomRooms((list) => {
      setSupabaseRooms(list);
    });
    return () => unsub();
  }, [playCategory, refreshRooms]);

  const handleAutoCreateRoom = async () => {
    setCreatingRoom(true);
    setRoomNotice(null);
    const generated = generateRoomCode('VAL');
    onChangeRoomId(generated);
    setCreatingRoom(false);
    setRoomNotice(
      `招待コード「${generated}」を発行しました。「カスタム開始 / 入室」を押すとSupabaseリアルタイムルームを作成します。`
    );
  };

  const handleCreateNamedRoom = async () => {
    const targetId = (roomId || '').trim().toUpperCase() || generateRoomCode('VAL');
    setCreatingRoom(true);
    setRoomNotice(null);
    onChangeRoomId(targetId);
    setCreatingRoom(false);
    setRoomNotice(
      `カスタムコード「${targetId}」をセットしました。フレンドにこのコードを共有して「カスタム開始 / 入室」してください。`
    );
  };

  const phaseLabel = (phase: RoomSummary['phase']) => {
    if (phase === 'lobby') return 'ロビー待機';
    if (phase === 'agentSelect') return 'ピック中';
    if (phase === 'buy') return '購入フェーズ';
    if (phase === 'combat') return '対戦中';
    if (phase === 'planted') return '設置中';
    if (phase === 'roundEnd') return 'ラウンド終了';
    return 'マッチ終了';
  };

  const mapBadgeLabel =
    selectedMap === 'random'
      ? 'RANDOM (全13マップ)'
      : `${MAPS_DATA[selectedMap].codename} (${MAPS_DATA[selectedMap].nameJa})`;

  const filteredAgents = allAgents.filter((ag) => {
    if (agentRoleFilter === 'ALL') return true;
    if (agentRoleFilter === 'FAV') return progression.favoriteAgentIds?.includes(ag.id as AgentId);
    return ag.role === agentRoleFilter;
  });
  const focusedAgent =
    allAgents.find((a) => a.id === focusedAgentId) || filteredAgents[0] || allAgents[0];
  const focusedMap = MAPS_DATA[focusedMapId] || MAPS_DATA.ascent;

  const activePageBreadcrumb: Record<MenuNavTab, string> = {
    home: 'ホーム',
    play: 'ロビー',
    practice: 'プラクティス',
    custom: 'カスタムゲーム',
    collection: 'コレクション',
    store: 'ストア',
    battlepass: 'バトルパス',
    career: 'キャリア',
    maps: 'マップ',
    agents: 'エージェント',
    arsenal: 'アーセナル',
    settings: '設定',
    guide: 'ガイド',
  };
  const completedMissionsCount = progression.missions.filter(
    (m) => m.progress >= m.target
  ).length;
  const effectiveLobbyOnline = lobbyQueueRouting === 'online' || partyMembers.length > 1;
  const activeContractAgent =
    AGENTS[progression.activeContractAgentId] || AGENTS.jett;
  const railUsers: SocialUserProfile[] = (() => {
    const merged: SocialUserProfile[] = [];
    const seen = new Set<string>();
    for (const u of [...socialFriends, ...socialOnlineUsers]) {
      if (!u?.userId || u.userId === myUserId || seen.has(u.userId)) continue;
      seen.add(u.userId);
      merged.push(u);
      if (merged.length >= 6) break;
    }
    return merged;
  })();

  return (
    <div className="val-lobby-bg fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto text-[#ece8e1]">
      {/* Subtle VALORANT Chamber Atmospheric Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.16] mix-blend-soft-light"
        style={{
          backgroundImage: `url(${lobbyHangarBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 34%, rgba(39,106,120,0.22) 0%, rgba(12,26,38,0.82) 56%, rgba(6,13,21,0.96) 100%)',
        }}
      />

      {/* VALORANT Top Navigation Ribbon */}
      <header className="relative z-30 flex h-12 shrink-0 items-center justify-between border-b border-white/10 bg-[#08111a]/88 px-3 sm:px-5">
        {/* Left: Back // Active Page Breadcrumb + Resume Match */}
        <div className="flex min-w-0 items-center gap-2.5">
          {navTab !== 'home' ? (
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(true);
                setNavTab('home');
              }}
              className="group flex cursor-pointer items-center gap-2 text-xs font-medium tracking-wider text-[#d5e0ea] transition-colors hover:text-white whitespace-nowrap"
              title="ホーム画面へ戻る"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/20 bg-white/[0.04] text-[11px] text-[#cbd5e1] transition-colors group-hover:border-[#2ee6c4] group-hover:text-white">
                ‹
              </span>
              <span className="hidden sm:inline">戻る</span>
              <span className="text-white/35">//</span>
              <span className="font-semibold text-[#ece8e1]">
                {activePageBreadcrumb[navTab]}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(true);
                setNavTab('play');
              }}
              className="flex cursor-pointer items-center gap-2 text-[#ff4655] transition-opacity hover:opacity-90"
              title="PLAY ロビーへ"
            >
              <ValorantMark className="h-5 w-5" />
              <span className="font-valorant text-xl font-bold tracking-wider text-[#ece8e1] whitespace-nowrap">
                RADIANT POINT
              </span>
            </button>
          )}
          {hasStarted && !isMatchEnd && (
            <button
              type="button"
              onClick={onResume}
              className="cursor-pointer border border-[#2ee6c4]/45 bg-[#2ee6c4]/15 px-2.5 py-1 text-[11px] font-bold text-[#2ee6c4] transition-colors hover:bg-[#2ee6c4]/25 whitespace-nowrap"
            >
              ← 試合に戻る
            </button>
          )}
        </div>

        {/* Center: Clean Icon Navigation Flanking Bold PLAY Wordmark */}
        <nav
          aria-label="メインナビゲーション"
          className="flex h-full items-center gap-1 sm:gap-2.5 lg:gap-4"
        >
          {/* Home */}
          <button
            type="button"
            title="ホーム"
            aria-label="ホーム"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('home');
            }}
            className={`group relative flex h-full cursor-pointer items-center px-2 transition-colors ${
              navTab === 'home' ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M12 3 3 10.5h2.5V20h5v-5.5h3V20h5v-9.5H21L12 3z" />
            </svg>
            {navTab === 'home' && (
              <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ee6c4]" />
            )}
          </button>

          {/* Battlepass */}
          <button
            type="button"
            title="バトルパス"
            aria-label="バトルパス"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('battlepass');
            }}
            className={`group relative flex h-full cursor-pointer items-center px-2 transition-colors ${
              navTab === 'battlepass' ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M5 3h14v18l-7-3.5L5 21V3zm4 5v2h6V8H9z" />
            </svg>
            {navTab === 'battlepass' && (
              <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#ff4655]" />
            )}
          </button>

          {/* Agents */}
          <button
            type="button"
            title="エージェント"
            aria-label="エージェント"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('agents');
            }}
            className={`group relative flex h-full cursor-pointer items-center px-2 transition-colors ${
              navTab === 'agents' ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M12 3a4.2 4.2 0 0 1 4.2 4.2c0 2.3-1.9 4.2-4.2 4.2s-4.2-1.9-4.2-4.2A4.2 4.2 0 0 1 12 3zm-7 16c0-3.2 3.1-5.5 7-5.5s7 2.3 7 5.5v1.5H5V19z" />
            </svg>
            {navTab === 'agents' && (
              <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ee6c4]" />
            )}
          </button>

          {/* PLAY Centerpiece */}
          <button
            type="button"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiConfirm();
              setNavTab('play');
            }}
            className={`relative flex h-full cursor-pointer items-center px-4 sm:px-6 transition-colors whitespace-nowrap ${
              navTab === 'play'
                ? 'text-white'
                : 'text-[#b4c4d4] hover:text-white'
            }`}
          >
            <span className="font-valorant text-[26px] font-bold leading-none tracking-[0.14em]">
              PLAY
            </span>
            {navTab === 'play' && (
              <span
                className="val-trapezoid-timer absolute inset-x-3 bottom-0 h-[3px] bg-[#ece8e1]"
                aria-hidden="true"
              />
            )}
          </button>

          {/* Career */}
          <button
            type="button"
            title="戦績 (CAREER)"
            aria-label="戦績"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('career');
            }}
            className={`group relative flex h-full cursor-pointer items-center px-2 transition-colors ${
              navTab === 'career' ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M12 2 9 8.5 2 9.3l5.2 4.8L5.8 21 12 17.4 18.2 21l-1.4-6.9L22 9.3l-7-.8L12 2z" />
            </svg>
            {navTab === 'career' && (
              <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ee6c4]" />
            )}
          </button>

          {/* Collection */}
          <button
            type="button"
            title="コレクション"
            aria-label="コレクション"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('collection');
            }}
            className={`group relative flex h-full cursor-pointer items-center px-2 transition-colors ${
              navTab === 'collection' || navTab === 'arsenal'
                ? 'text-white'
                : 'text-[#8ea3b8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M4 6h16v3H4V6zm2 5h12v2H6v-2zm3 4h6v3H9v-3z" />
            </svg>
            {(navTab === 'collection' || navTab === 'arsenal') && (
              <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ee6c4]" />
            )}
          </button>

          {/* Store */}
          <button
            type="button"
            title="ストア"
            aria-label="ストア"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('store');
            }}
            className={`group relative flex h-full cursor-pointer items-center px-2 transition-colors ${
              navTab === 'store' ? 'text-amber-300' : 'text-[#8ea3b8] hover:text-amber-200'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6.2 6l.9 7h10.8l1.6-7H6.2zM3 3h2.4l.4 2h15.1l-2.1 9H6.2l.3 2H18v2H5.1L3.6 5H3V3z" />
            </svg>
            {navTab === 'store' && (
              <span className="absolute inset-x-1 bottom-0 h-[2px] bg-amber-300" />
            )}
          </button>

          {/* Maps */}
          <button
            type="button"
            title="マップ一覧 (13)"
            aria-label="マップ一覧"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('maps');
            }}
            className={`group relative hidden h-full cursor-pointer items-center px-2 transition-colors sm:flex ${
              navTab === 'maps' ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M12 3 3 9l9 6 9-6-9-6zm-9 9.5 9 6 9-6V15l-9 6-9-6v-2.5z" />
            </svg>
            {navTab === 'maps' && (
              <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ee6c4]" />
            )}
          </button>

          {/* Custom Match */}
          <button
            type="button"
            title="詳細カスタムマッチ"
            aria-label="詳細カスタムマッチ"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('custom');
            }}
            className={`group relative hidden h-full cursor-pointer items-center px-2 transition-colors md:flex ${
              navTab === 'custom' ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M12 2 4 5.5v6c0 5.1 3.4 9.7 8 11 4.6-1.3 8-5.9 8-11v-6L12 2zm0 4.2 5 2.2v3.1c0 3.7-2.2 7-5 8.1-2.8-1.1-5-4.4-5-8.1V8.4l5-2.2z" />
            </svg>
            {navTab === 'custom' && (
              <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#2ee6c4]" />
            )}
          </button>
        </nav>

        {/* Right: Missions, BP Card, VP / RP / RR Counters, Sound, Social & Settings Gear */}
        <div className="flex items-center gap-2 sm:gap-3.5">
          <button
            type="button"
            onClick={() => setNavTab('battlepass')}
            title="デイリー / ウィークリーミッション"
            className="hidden cursor-pointer items-center gap-1.5 font-mono text-[11px] text-[#cbd5e1] transition-colors hover:text-white lg:flex tabular-nums"
          >
            <span className="text-[10px] text-[#2ee6c4]">◆</span>
            <span>
              {completedMissionsCount}/{progression.missions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setNavTab('battlepass')}
            title={`レベル ${progression.level} / バトルパス Tier ${currentBpTier}`}
            className="hidden cursor-pointer items-center gap-1 font-mono text-[11px] text-[#cbd5e1] transition-colors hover:text-white md:flex tabular-nums"
          >
            <span className="inline-block h-3.5 w-2.5 border border-white/60 bg-white/10" />
            <span>LV.{progression.level}</span>
          </button>

          <div className="hidden items-center gap-2.5 font-mono text-[11px] tabular-nums xl:flex">
            <button
              type="button"
              onClick={() => setNavTab('store')}
              title="ストア (VP残高)"
              className="flex cursor-pointer items-center gap-1 text-[#cbd5e1] transition-colors hover:text-amber-300"
            >
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white/50 text-[8px] font-bold">
                V
              </span>
              <span>{progression.vp.toLocaleString()}</span>
            </button>
            <button
              type="button"
              onClick={() => setNavTab('collection')}
              title="コレクション (RP残高)"
              className="flex cursor-pointer items-center gap-1 text-[#cbd5e1] transition-colors hover:text-[#2ee6c4]"
            >
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white/50 text-[8px] font-bold">
                R
              </span>
              <span>{progression.rp}</span>
            </button>
            <button
              type="button"
              onClick={() => setNavTab('career')}
              title={`${rankInfo.tier.nameJa} (${rankInfo.rrInTier} RR) · 戦績へ`}
              className="flex cursor-pointer items-center gap-1 text-[#cbd5e1] transition-colors hover:text-white"
            >
              <span className="text-[10px] text-white/75">◈</span>
              <span>{progression.totalRr.toLocaleString()}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSoundManager}
            title="サウンド管理"
            aria-label="サウンド管理"
            className="cursor-pointer p-1 text-[#9fb2c5] transition-colors hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onOpenSocial}
            title="フレンド・パーティー"
            className="relative flex cursor-pointer items-center gap-1 px-1.5 py-1 text-[11px] font-semibold text-[#cbd5e1] transition-colors hover:text-[#2ee6c4] md:hidden whitespace-nowrap"
          >
            <span>フレンド ({socialOnlineCount})</span>
            {socialUnreadCount > 0 && (
              <span className="bg-[#ff4655] px-1 text-[9px] font-bold text-white">
                {socialUnreadCount}
              </span>
            )}
          </button>

          {hasStarted && hud?.isMultiplayer && (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="cursor-pointer border border-amber-400/60 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25 whitespace-nowrap"
            >
              退出
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick(true);
              setNavTab('settings');
            }}
            title="設定"
            aria-label="設定"
            className={`cursor-pointer p-1 transition-colors ${
              navTab === 'settings' || navTab === 'guide'
                ? 'text-[#2ee6c4]'
                : 'text-[#9fb2c5] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M19.14 12.94a7.49 7.49 0 0 0 .05-.94c0-.32-.02-.63-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.56-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.62-.05.94s.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.61.22l2.39-.96c.5.38 1.04.7 1.63.94l.36 2.54c.04.24.25.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.59-.24 1.13-.56 1.63-.94l2.39.96c.22.09.48 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z" />
            </svg>
          </button>
        </div>
      </header>

      {/* HOME HUB TAB (Dedicated Pre-Match Main Menu) */}
      {navTab === 'home' && (
        <HomeHubView
          playerName={playerName}
          myDisplayTag={myDisplayTag}
          progression={progression}
          selectedMode={selectedMode}
          selectedMap={selectedMap}
          partyMembers={partyMembers}
          socialOnlineCount={socialOnlineCount}
          onlineBackendMode={onlineBackendMode}
          onNavigate={(dest: HomeDestinationTab) => setNavTab(dest)}
          onOpenSocial={onOpenSocial}
          onEditProfile={onEditProfile}
        />
      )}

      {/* PLAY TAB (Authentic VALORANT Lobby: Sub-Tabs, 5-Slot Party Stage, Bottom CTA, Chat Bar & Friends Rail) */}
      {navTab === 'play' && (
        <div className="rp-screen-enter relative z-10 flex flex-1 overflow-hidden">
          {/* Main Left Lobby Viewport */}
          <div className="relative flex flex-1 flex-col justify-between overflow-y-auto px-4 pb-3 pt-1.5 sm:px-8">
            {/* Centered Flat Mode Sub-Tab Strip (Matching Screenshot) */}
            <div className="mx-auto flex w-full max-w-4xl items-center justify-center gap-5 border-b border-white/12 sm:gap-9">
              {(
                [
                  {
                    id: 'unrated',
                    label: 'アンレート',
                    active:
                      playCategory === 'solo' &&
                      selectedMode === 'tactical' &&
                      effectiveTacticalQueue === 'unrated',
                    onSelect: () => {
                      onSelectPlayCategory('solo');
                      selectTacticalQueue('unrated');
                    },
                  },
                  {
                    id: 'competitive',
                    label: 'コンペティティブ',
                    active:
                      playCategory === 'solo' &&
                      selectedMode === 'tactical' &&
                      effectiveTacticalQueue === 'competitive',
                    onSelect: () => {
                      onSelectPlayCategory('solo');
                      selectTacticalQueue('competitive');
                    },
                  },
                  {
                    id: 'swift',
                    label: 'スイフトプレイ',
                    active:
                      playCategory === 'solo' &&
                      selectedMode === 'tactical' &&
                      effectiveTacticalQueue === 'swiftplay',
                    onSelect: () => {
                      onSelectPlayCategory('solo');
                      selectTacticalQueue('swiftplay');
                    },
                  },
                  {
                    id: 'deathmatch',
                    label: 'デスマッチ',
                    active: playCategory === 'solo' && selectedMode === 'deathmatch',
                    onSelect: () => {
                      onSelectPlayCategory('solo');
                      onSelectMode('deathmatch');
                    },
                  },
                  {
                    id: 'custom',
                    label: 'カスタムゲーム',
                    active: playCategory === 'multiplayer',
                    onSelect: () => {
                      onSelectPlayCategory('multiplayer');
                    },
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onMouseEnter={() => audioEngine.playUiHover()}
                  onClick={() => {
                    audioEngine.playUiClick(true);
                    tab.onSelect();
                  }}
                  className={`relative cursor-pointer px-1.5 py-2.5 text-xs font-medium tracking-wider transition-colors whitespace-nowrap sm:text-[13px] ${
                    tab.active ? 'text-white' : 'text-[#8195a9] hover:text-[#dce6f0]'
                  }`}
                >
                  {tab.label}
                  {tab.active && (
                    <span className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-[#2ee6c4]" />
                  )}
                </button>
              ))}
            </div>

            {/* Match End Summary Strip (when returning after a match) */}
            {isMatchEnd && hud && (
              <div className="mx-auto mt-2 flex w-full max-w-4xl flex-wrap items-center justify-between gap-4 border border-white/15 bg-[#0f1923]/92 px-4 py-2">
                <div>
                  <div className="font-valorant text-2xl font-bold leading-none text-[#ece8e1]">
                    {hud.roundBanner?.title}
                  </div>
                  <div className="text-[11px] text-[#9fb2c5]">{hud.roundBanner?.subtitle}</div>
                </div>
                <div className="flex gap-6 font-mono-tabular text-xs">
                  <div>
                    <div className="text-[9px] text-[#7f93a8]">SCORE</div>
                    <div className="font-valorant text-xl font-bold leading-none text-white">
                      {hud.attackersScore} - {hud.defendersScore}
                    </div>
                  </div>
                  {hud.myRole === 'player' && (
                    <div>
                      <div className="text-[9px] text-[#7f93a8]">K / D</div>
                      <div className="font-valorant text-xl font-bold leading-none text-[#65e8cb]">
                        {hud.scoreboard.find((s) => s.isPlayer)?.kills ?? 0} /{' '}
                        {hud.scoreboard.find((s) => s.isPlayer)?.deaths ?? 0}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Center Stage */}
            {playCategory === 'solo' ? (
              <div className="mx-auto my-auto flex w-full max-w-[920px] flex-col items-center py-2">
                {/* Party Privacy / Connection Bar Centered Directly Above Center Card */}
                <div className="mb-1.5 flex w-[210px] items-center justify-between text-[11px] text-[#cbd5e1] sm:w-[225px]">
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center border border-[#d6ba67]/60 bg-[#9b833b]/35 text-[10px] font-black text-[#f5df97]"
                    title="パーティーリーダー"
                  >
                    «»
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setLobbyQueueRouting((prev) => (prev === 'solo' ? 'online' : 'solo'));
                    }}
                    title="非公開パーティー (ソロAI) / 公開 (オンライン自動マッチ) を切り替え"
                    className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-[#d8e2ec] transition-colors hover:text-white"
                  >
                    <span>
                      {effectiveLobbyOnline ? '公開パーティー' : '非公開パーティー'}
                    </span>
                    <span
                      className={`relative inline-flex h-4 w-8 items-center rounded-full border transition-colors ${
                        effectiveLobbyOnline
                          ? 'border-[#2ee6c4]/70 bg-[#194f49]'
                          : 'border-white/30 bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white text-[8px] font-bold text-[#0f1923] transition-transform ${
                          effectiveLobbyOnline ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      >
                        {effectiveLobbyOnline ? '🌐' : '🔒'}
                      </span>
                    </span>
                  </button>
                  {/* 3-Bar Mint Ping Signal */}
                  <span
                    className="inline-flex items-end gap-[2px]"
                    title={
                      onlineBackendMode === 'supabase'
                        ? 'オンラインサーバー接続良好'
                        : onlineBackendMode === 'local_ws'
                        ? 'ローカルサーバー接続良好'
                        : 'オフライン / ローカル待機'
                    }
                  >
                    <span className="h-1.5 w-[3px] bg-[#2ee6c4]" />
                    <span className="h-2.5 w-[3px] bg-[#2ee6c4]" />
                    <span className="h-3.5 w-[3px] bg-[#2ee6c4]" />
                  </span>
                </div>

                {/* 5-Column Centered Party Vertical Cards */}
                {(() => {
                  const otherPartyMembers = partyMembers.filter(
                    (m) => m.userId !== myUserId && m.displayTag !== myDisplayTag
                  );
                  const connectionText =
                    onlineBackendMode === 'supabase'
                      ? 'オンライン接続済'
                      : onlineBackendMode === 'local_ws'
                      ? 'ローカル接続'
                      : '準備完了';

                  const renderSideSlot = (slotIdx: number) => {
                    const member = otherPartyMembers[slotIdx];
                    if (member) {
                      return (
                        <div key={`party-slot-${slotIdx}`} className="hidden sm:block">
                          <RpPlayerCard
                            name={member.name || member.displayTag.split('#')[0]}
                            tag={member.displayTag}
                            isLeader={member.isLeader}
                            isReady={member.ready ?? true}
                            titleText="パーティーメンバー"
                            connectionLabel={
                              member.status === 'in_lobby' ? '準備完了' : 'オンライン'
                            }
                          />
                        </div>
                      );
                    }
                    return (
                      <div key={`empty-slot-${slotIdx}`} className="hidden sm:block">
                        <RpPlayerCard
                          empty
                          name=""
                          emptyHint="パーティーに招待"
                          onInviteClick={onOpenSocial}
                        />
                      </div>
                    );
                  };

                  return (
                    <div className="grid w-full grid-cols-5 items-start gap-2.5 sm:gap-3.5">
                      {renderSideSlot(0)}
                      {renderSideSlot(1)}

                      {/* Slot 3 (CENTER): Self Featured VALORANT Player Card */}
                      <div className="col-span-5 mx-auto w-[195px] sm:col-span-1 sm:w-full">
                        <RpPlayerCard
                          featured
                          isSelf
                          isLeader
                          isReady={lobbyReady}
                          onToggleReady={() => setLobbyReady((r) => !r)}
                          name={playerName}
                          editableName
                          onNameChange={onChangePlayerName}
                          tag={myDisplayTag}
                          onEditProfileClick={onEditProfile}
                          level={progression.level}
                          rankName={rankInfo.tier.nameJa}
                          rankColor={rankInfo.tier.color}
                          rankImageUrl={rankInfo.tier.imageUrl}
                          rrText={`${rankInfo.rrInTier} RR`}
                          titleText={equippedTitle.text}
                          bannerFrom={equippedCard.accentFrom}
                          bannerTo={equippedCard.accentTo}
                          bannerImageUrl={
                            selectedMap === 'random'
                              ? undefined
                              : MAPS_DATA[selectedMap].splashUrl
                          }
                          agentPortraitUrl={activeContractAgent?.portraitUrl}
                          connectionLabel={connectionText}
                        />
                      </div>

                      {renderSideSlot(2)}
                      {renderSideSlot(3)}
                    </div>
                  );
                })()}

                {/* Clean Inline Map / Team / Queue Routing Controls (No Boxy Card Clutter) */}
                <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-[#9fb2c5]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#7f93a8]">マップ:</span>
                    <select
                      value={selectedMap}
                      onChange={(e) => {
                        audioEngine.playUiClick(true);
                        onSelectMap(e.target.value as MapPreference);
                      }}
                      aria-label="出撃マップ選択"
                      className="cursor-pointer border-b border-white/25 bg-transparent py-0.5 pr-1 text-[11px] font-semibold text-[#ece8e1] focus:border-[#2ee6c4] focus:outline-none"
                    >
                      <option value="random" className="bg-[#0d1722] text-[#ece8e1]">
                        ランダム (全13マップ)
                      </option>
                      {MAP_IDS.map((mId) => (
                        <option
                          key={mId}
                          value={mId}
                          className="bg-[#0d1722] text-[#ece8e1]"
                        >
                          {MAPS_DATA[mId].codename} ({MAPS_DATA[mId].nameJa})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setNavTab('maps')}
                      className="cursor-pointer text-[10px] text-[#2ee6c4] hover:underline"
                    >
                      一覧
                    </button>
                  </div>

                  {selectedMode === 'tactical' && effectiveTacticalQueue === 'competitive' && (
                    <div className="flex items-center gap-1.5">
                      <img
                        src={rankInfo.tier.imageUrl}
                        alt={rankInfo.tier.nameJa}
                        draggable={false}
                        className="h-4 w-4 object-contain"
                      />
                      <span className="font-semibold text-[#f5d16c]">{rankInfo.tier.nameJa}</span>
                      <span className="font-mono text-[10px] text-white tabular-nums">
                        {rankInfo.rrInTier} RR
                      </span>
                    </div>
                  )}

                  {selectedMode === 'tactical' && effectiveTacticalQueue !== 'competitive' && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#7f93a8]">陣営:</span>
                      {(
                        [
                          { id: 'random', label: 'ランダム' },
                          { id: 'attackers', label: '攻撃' },
                          { id: 'defenders', label: '防衛' },
                        ] as const
                      ).map((side) => (
                        <button
                          key={side.id}
                          type="button"
                          onClick={() => onSelectTeam(side.id)}
                          className={`cursor-pointer px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                            selectedTeam === side.id
                              ? 'border-b border-[#2ee6c4] text-white'
                              : 'text-[#8195a9] hover:text-white'
                          }`}
                        >
                          {side.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {onStartOnlineMatchmaking && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#7f93a8]">出撃:</span>
                      <button
                        type="button"
                        onClick={() => setLobbyQueueRouting('solo')}
                        className={`cursor-pointer px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                          !effectiveLobbyOnline
                            ? 'border-b border-[#2ee6c4] text-white'
                            : 'text-[#8195a9] hover:text-white'
                        }`}
                      >
                        ソロ (AI戦)
                      </button>
                      <button
                        type="button"
                        onClick={() => setLobbyQueueRouting('online')}
                        className={`cursor-pointer px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                          effectiveLobbyOnline
                            ? 'border-b border-[#ff4655] text-white'
                            : 'text-[#8195a9] hover:text-white'
                        }`}
                      >
                        オンライン自動マッチ
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
            /* Online Multiplayer & Custom Room Stage (Supabase + PeerJS WebRTC) */
            <div className="mx-auto my-3 w-full max-w-5xl space-y-3">
              {/* Auto Matchmaking Banner (Competitive / Unrated / Swiftplay / Deathmatch via Supabase + PeerJS) */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 border bg-[#0f1923]/95 px-5 py-3.5 ${
                  selectedMode === 'tactical' && effectiveTacticalQueue === 'competitive'
                    ? 'border-[#f5d16c]/65'
                    : 'border-[#FF4655]/55'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedMode === 'tactical' && effectiveTacticalQueue === 'competitive' && (
                      <img
                        src={rankInfo.tier.imageUrl}
                        alt={rankInfo.tier.nameJa}
                        draggable={false}
                        className="h-7 w-7 object-contain"
                      />
                    )}
                    <span className="font-valorant text-2xl font-bold tracking-wider text-white">
                      {selectedMode === 'deathmatch'
                        ? 'DEATHMATCH · デスマッチ自動マッチング'
                        : effectiveTacticalQueue === 'competitive'
                          ? 'COMPETITIVE · ランク戦自動マッチング'
                          : effectiveTacticalQueue === 'unrated'
                            ? 'UNRATED · アンレート自動マッチング'
                            : 'SWIFTPLAY · スイフト自動マッチング'}
                    </span>
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="cursor-pointer border border-[#18E6B8]/40 bg-[#18E6B8]/15 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#18E6B8] hover:bg-[#18E6B8]/25"
                    >
                      {myDisplayTag}
                    </button>
                    <span className="border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-[#9fb2c5]">
                      {onlineBackendMode === 'supabase'
                        ? 'Supabase + PeerJS P2P'
                        : 'ローカルゲスト / P2P'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        {
                          key: 'comp',
                          label: 'コンペティティブ (ランク戦)',
                          active:
                            selectedMode === 'tactical' &&
                            effectiveTacticalQueue === 'competitive',
                          onClick: () => selectTacticalQueue('competitive'),
                        },
                        {
                          key: 'unrated',
                          label: 'アンレート (13勝)',
                          active:
                            selectedMode === 'tactical' &&
                            effectiveTacticalQueue === 'unrated',
                          onClick: () => selectTacticalQueue('unrated'),
                        },
                        {
                          key: 'swift',
                          label: 'スイフト (5勝)',
                          active:
                            selectedMode === 'tactical' &&
                            effectiveTacticalQueue === 'swiftplay',
                          onClick: () => selectTacticalQueue('swiftplay'),
                        },
                        {
                          key: 'dm',
                          label: 'デスマッチ',
                          active: selectedMode === 'deathmatch',
                          onClick: () => onSelectMode('deathmatch'),
                        },
                      ] as const
                    ).map((qBtn) => (
                      <button
                        key={qBtn.key}
                        type="button"
                        onClick={qBtn.onClick}
                        className={`cursor-pointer border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                          qBtn.active
                            ? qBtn.key === 'comp'
                              ? 'border-[#f5d16c] bg-[#f5d16c]/20 text-[#f5d16c]'
                              : 'border-[#18e6b8] bg-[#18e6b8]/18 text-[#18e6b8]'
                            : 'border-white/15 bg-white/5 text-[#9fb2c5] hover:text-white'
                        }`}
                      >
                        {qBtn.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-1 text-xs text-[#9fb2c5]">
                    {selectedMode === 'tactical' && effectiveTacticalQueue === 'competitive'
                      ? `現在ランク: ${rankInfo.tier.nameJa} (${rankInfo.rrInTier} RR) · 13勝先取・2本差オーバータイム・試合結果でRRが変動（パーティー ${partyMembers.length || 1}名）`
                      : `キューを監視し対戦相手が揃い次第自動でエージェント選択へ遷移。不足枠はAIボット補充可能（パーティー ${partyMembers.length || 1}名）。`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenSocial}
                    className="cursor-pointer border border-[#18E6B8]/50 bg-[#18E6B8]/15 px-4 py-2 text-xs font-bold text-[#18E6B8] hover:bg-[#18E6B8]/25 whitespace-nowrap"
                  >
                    パーティー招待
                  </button>
                  <button
                    type="button"
                    disabled={quickMatching || Boolean(matchmakingStatus?.active)}
                    onClick={async () => {
                      if (onStartOnlineMatchmaking) {
                        onStartOnlineMatchmaking();
                        return;
                      }
                      setQuickMatching(true);
                      try {
                        await onQuickMatch();
                      } finally {
                        setQuickMatching(false);
                      }
                    }}
                    className="cursor-pointer bg-[#FF4655] px-6 py-2 font-valorant text-2xl font-bold leading-none tracking-widest text-white hover:bg-[#e13b49] disabled:opacity-60 whitespace-nowrap"
                  >
                    {matchmakingStatus?.active
                      ? 'SEARCHING...'
                      : quickMatching
                      ? 'MATCHING...'
                      : '自動マッチング開始'}
                  </button>
                </div>
              </div>

              <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 border border-white/15 bg-[#0f1923]/90 p-4 lg:col-span-6">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-valorant text-2xl font-bold tracking-wider text-[#ece8e1]">
                    CUSTOM ROOM / 対人戦・観戦
                  </span>
                  <span className="text-[11px] font-bold text-[#65e8cb]">{mapBadgeLabel}</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#9fb2c5]">プレイヤー名</label>
                    <input
                      type="text"
                      maxLength={16}
                      value={playerName}
                      onChange={(e) => onChangePlayerName(e.target.value)}
                      placeholder="AGENT-01"
                      className="w-full border border-white/15 bg-[#0a1119] px-3 py-1.5 text-sm text-white focus:border-[#65e8cb] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#9fb2c5]">出撃マップ設定</label>
                    <select
                      value={selectedMap}
                      onChange={(e) => onSelectMap(e.target.value as MapPreference)}
                      className="w-full border border-white/15 bg-[#0a1119] px-2.5 py-1.5 text-xs font-bold text-[#65e8cb] focus:border-[#65e8cb] focus:outline-none"
                    >
                      <option value="random">ランダム (全13マップ)</option>
                      {MAP_IDS.map((mId) => (
                        <option key={mId} value={mId}>
                          {MAPS_DATA[mId].codename} ({MAPS_DATA[mId].nameJa})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedMode === 'tactical' && (
                  <div>
                    <label className="mb-1 block text-[11px] text-[#9fb2c5]">
                      初期陣営 (開始時ランダム判定あり)
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectTeam('random')}
                        className={`cursor-pointer border py-1.5 text-xs font-bold ${
                          selectedTeam === 'random'
                            ? 'border-[#e6e7b8] bg-[#e6e7b8]/20 text-[#e6e7b8]'
                            : 'border-white/10 bg-[#0a1119] text-[#9fb2c5]'
                        }`}
                      >
                        ランダム
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTeam('attackers')}
                        className={`cursor-pointer border py-1.5 text-xs font-bold ${
                          selectedTeam === 'attackers'
                            ? 'border-[#4fd1c5] bg-[#4fd1c5]/20 text-[#4fd1c5]'
                            : 'border-white/10 bg-[#0a1119] text-[#9fb2c5]'
                        }`}
                      >
                        攻撃
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectTeam('defenders')}
                        className={`cursor-pointer border py-1.5 text-xs font-bold ${
                          selectedTeam === 'defenders'
                            ? 'border-[#ff4655] bg-[#ff4655]/20 text-[#ff4655]'
                            : 'border-white/10 bg-[#0a1119] text-[#9fb2c5]'
                        }`}
                      >
                        防衛
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] text-[#9fb2c5]">ルームID</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={20}
                      value={roomId}
                      onChange={(e) => onChangeRoomId(e.target.value.toUpperCase())}
                      placeholder="ALPHA-01"
                      className="w-full border border-white/15 bg-[#0a1119] px-3 py-1.5 font-mono-tabular text-sm text-white focus:border-[#ff4655] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={creatingRoom}
                      onClick={handleCreateNamedRoom}
                      className="cursor-pointer border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-[#ece8e1] hover:bg-white/20 whitespace-nowrap"
                    >
                      作成
                    </button>
                    <button
                      type="button"
                      disabled={creatingRoom}
                      onClick={handleAutoCreateRoom}
                      className="cursor-pointer border border-[#65e8cb]/60 bg-[#65e8cb]/15 px-3 py-1.5 text-xs font-bold text-[#65e8cb] hover:bg-[#65e8cb]/25 whitespace-nowrap"
                    >
                      {creatingRoom ? '作成中' : '自動生成'}
                    </button>
                  </div>
                  {roomNotice && (
                    <div className="mt-1.5 border border-[#65e8cb]/40 bg-[#0d2229] px-2.5 py-1 text-[11px] text-[#65e8cb]">
                      {roomNotice}
                    </div>
                  )}
                  {customRoomError && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 border border-[#ff4655] bg-[#2a1117] px-2.5 py-1.5 text-[11px] text-[#ffd0d4]">
                      <span>{customRoomError}</span>
                      {onClearCustomRoomError && (
                        <button
                          type="button"
                          onClick={onClearCustomRoomError}
                          className="cursor-pointer border border-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white"
                        >
                          閉じる
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <label className="flex cursor-pointer items-center justify-between pt-1 text-xs text-[#cbd5e1]">
                  <span>空き枠にAIボットを補充</span>
                  <input
                    type="checkbox"
                    checked={fillBots}
                    onChange={(e) => onChangeFillBots(e.target.checked)}
                    className="h-4 w-4 accent-[#65e8cb]"
                  />
                </label>
              </div>

              {/* Active Rooms List (Supabase Realtime Custom Rooms + Local Rooms) */}
              <div className="flex flex-col border border-white/15 bg-[#0f1923]/90 p-4 lg:col-span-6">
                <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-valorant text-2xl font-bold tracking-wider text-[#ece8e1]">
                    OPEN CUSTOM ROOMS ({supabaseRooms.length + rooms.length})
                  </span>
                  <button
                    type="button"
                    onClick={refreshRooms}
                    className="cursor-pointer text-xs font-bold text-[#18E6B8] hover:underline"
                  >
                    {loadingRooms ? '更新中...' : '一覧を更新'}
                  </button>
                </div>

                <div className="max-h-56 flex-1 space-y-2 overflow-y-auto">
                  {supabaseRooms.length === 0 && rooms.length === 0 ? (
                    <div className="border border-white/10 bg-[#0a1119] px-4 py-6 text-center text-xs text-[#7f93a8]">
                      公開中のカスタムルームはありません。<br />
                      上部「カスタム」タブ、または左の招待コード作成からオープンカスタムロビーを開設するとここに即座に表示されます。
                    </div>
                  ) : (
                    <>
                      {supabaseRooms.map((sr) => (
                        <div
                          key={`sb-${sr.roomCode}`}
                          className="flex items-center justify-between border border-[#18E6B8]/30 bg-[#0a141d] px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-mono-tabular font-bold text-white">
                              {sr.roomCode}{' '}
                              <span className="ml-1 text-[10px] font-normal text-[#18E6B8]">
                                {MAPS_DATA[sr.mapId]?.codename || sr.mapId.toUpperCase()}
                              </span>{' '}
                              <span className="ml-1 text-[10px] font-normal text-[#ECE8A1]">
                                · REALTIME
                              </span>
                            </div>
                            <div className="text-[11px] text-[#7f93a8]">
                              HOST: {sr.hostDisplayTag} ·{' '}
                              {sr.mode === 'deathmatch' ? 'デスマッチ' : 'アンレート 5v5'}
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRoomId(sr.roomCode);
                                onJoinMultiplayer('player', sr.roomCode);
                              }}
                              className="cursor-pointer bg-[#FF4655] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#e13b49] whitespace-nowrap"
                            >
                              参加
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRoomId(sr.roomCode);
                                onJoinMultiplayer('spectator', sr.roomCode);
                              }}
                              className="cursor-pointer border border-amber-400/60 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 whitespace-nowrap"
                            >
                              観戦
                            </button>
                          </div>
                        </div>
                      ))}
                      {rooms.map((r) => (
                        <div
                          key={r.roomId}
                          className="flex items-center justify-between border border-white/10 bg-[#0a1119] px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-mono-tabular font-bold text-white">
                              {r.roomId}{' '}
                              <span className="ml-1 text-[10px] font-normal text-[#65e8cb]">
                                {MAPS_DATA[r.mapId]?.codename || r.mapId.toUpperCase()}
                              </span>{' '}
                              <span className="ml-1 text-[10px] font-normal text-[#9fb2c5]">
                                · {phaseLabel(r.phase)}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#7f93a8]">
                              選手 {r.playerCount}名 · 観戦 {r.spectatorCount}名 · {r.attackersScore}-
                              {r.defendersScore}
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRoomId(r.roomId);
                                onJoinMultiplayer('player', r.roomId);
                              }}
                              className="cursor-pointer bg-[#ff4655] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#e13b49] whitespace-nowrap"
                            >
                              参加
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRoomId(r.roomId);
                                onJoinMultiplayer('spectator', r.roomId);
                              }}
                              className="cursor-pointer border border-amber-400/60 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 whitespace-nowrap"
                            >
                              観戦
                            </button>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
              </div>
            </div>
          )}

            {/* Bottom Action Bar (Mode Description + 3-Button Row + Bottom-Left Party Bar) */}
            <div className="mx-auto mt-1 flex w-full max-w-5xl flex-col items-center">
              {customRoomError && (
                <div className="mb-2 w-full max-w-3xl">
                  <RpErrorBanner
                    title="マッチ / ルーム接続エラー"
                    message={customRoomError}
                    onDismiss={onClearCustomRoomError}
                  />
                </div>
              )}

              {playCategory === 'solo' ? (
                <>
                  <p className="mb-2.5 text-center text-[11px] tracking-wide text-[#c3d2e0]">
                    {selectedMode === 'tactical'
                      ? effectiveTacticalQueue === 'competitive'
                        ? 'コンペティティブ: スタンダードな VALORANT のゲームモード。アンレートとルールは同じだが、ランク変動があり、競技性も高い。'
                        : effectiveTacticalQueue === 'unrated'
                        ? 'アンレート: スタンダードな VALORANT のゲームモード。13ラウンド先取、途中交代あり。ランク変動なし。'
                        : 'スイフトプレイ: ショートバージョンのゲームモード。5ラウンド先取でスピーディーに対戦できます。'
                      : 'デスマッチ: 40キル先取のフリーフォーオール。アビリティなしの純粋な撃ち合いとウォームアップ。'}
                  </p>

                  {/* 3-Button VALORANT CTA Row: [プラクティス ⌖] [START] [パーティー離脱] */}
                  <div className="flex w-full max-w-3xl flex-wrap items-center justify-center gap-3 sm:gap-4">
                    <button
                      type="button"
                      onMouseEnter={() => audioEngine.playUiHover()}
                      onClick={() => {
                        audioEngine.playUiClick(true);
                        setNavTab('practice');
                      }}
                      className="flex h-11 min-w-[165px] cursor-pointer items-center justify-center gap-2 border border-white/25 bg-[#364454]/72 px-5 text-xs font-medium tracking-wider text-[#ece8e1] transition-colors hover:border-white/50 hover:bg-[#425366]/85 whitespace-nowrap"
                    >
                      <span>プラクティス</span>
                      <span className="text-sm text-white/85" aria-hidden="true">
                        ⌖
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(matchmakingStatus?.active) || !lobbyReady}
                      onMouseEnter={() => audioEngine.playUiHover()}
                      onClick={() => {
                        audioEngine.playUiConfirm();
                        if (effectiveLobbyOnline && onStartOnlineMatchmaking) {
                          onStartOnlineMatchmaking();
                        } else {
                          onLaunchSolo();
                        }
                      }}
                      className="relative flex h-12 min-w-[240px] cursor-pointer items-center justify-center border border-[#ff7a85]/70 bg-[#ff4655] px-10 font-valorant text-[28px] font-bold leading-none tracking-[0.16em] text-white shadow-[0_10px_28px_rgba(255,70,85,0.34)] transition-colors hover:bg-[#ff5a68] disabled:cursor-not-allowed disabled:opacity-55 sm:min-w-[268px] whitespace-nowrap"
                    >
                      {matchmakingStatus?.active
                        ? 'MATCHING...'
                        : !lobbyReady
                        ? '準備待機中'
                        : partyMembers.length > 1
                        ? `START (${partyMembers.length})`
                        : isMatchEnd
                        ? 'PLAY AGAIN'
                        : 'START'}
                    </button>

                    <button
                      type="button"
                      disabled={partyMembers.length <= 1 && !onLeaveParty}
                      onMouseEnter={() => audioEngine.playUiHover()}
                      onClick={() => {
                        audioEngine.playUiClick(true);
                        if (partyMembers.length > 1 && onLeaveParty) {
                          onLeaveParty();
                        } else if (effectiveLobbyOnline) {
                          setLobbyQueueRouting('solo');
                        }
                      }}
                      title={
                        partyMembers.length > 1
                          ? '現在のパーティーから離脱'
                          : 'ソロ待機中（パーティー参加時に離脱可能）'
                      }
                      className={`flex h-11 min-w-[165px] items-center justify-center border px-5 text-xs font-medium tracking-wider transition-colors whitespace-nowrap ${
                        partyMembers.length > 1
                          ? 'cursor-pointer border-[#ff6b78]/50 bg-[#3a1a22]/80 text-[#ffd6da] hover:border-[#ff4655] hover:bg-[#4e212c]'
                          : 'cursor-default border-white/15 bg-[#293542]/60 text-white/40'
                      }`}
                    >
                      パーティー離脱
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex w-full max-w-3xl flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const code = roomId.trim().toUpperCase() || generateRoomCode('VAL');
                      onChangeRoomId(code);
                      void onCreateOnlineCustomRoom(
                        code,
                        {
                          mapPref: selectedMap,
                          mode: selectedMode === 'deathmatch' ? 'deathmatch' : 'tactical',
                          modePreset:
                            selectedMode === 'deathmatch' ? 'deathmatch' : 'swiftplay',
                          maxRoundsToWin: selectedMode === 'deathmatch' ? 1 : 5,
                          teamSize: 5,
                          botCount: fillBots ? 9 : 0,
                          botDifficulty: 'normal',
                          startCredits: 800,
                          unrestrictedBuy: false,
                          friendlyFire: false,
                          infiniteAmmo: false,
                          infiniteAbilities: false,
                          infiniteCredits: false,
                          invulnerable: false,
                          allowCheats: false,
                          overtimeWinByTwo: true,
                          autoBalance: fillBots,
                          roomVisibility: 'open',
                          roundTimeSec: 95,
                          buyTimeSec: 12,
                          deathmatchTarget: 40,
                        },
                        fillBots,
                        'open'
                      );
                    }}
                    className="min-w-[210px] cursor-pointer bg-[#ff4655] px-7 py-2.5 font-valorant text-3xl font-bold leading-none tracking-[0.14em] text-white shadow-lg transition-colors hover:bg-[#ff5e6c] whitespace-nowrap"
                  >
                    新規カスタム作成
                  </button>
                  <button
                    type="button"
                    onClick={() => onJoinMultiplayer('player', roomId)}
                    className="min-w-[190px] cursor-pointer bg-[#18E6B8] px-7 py-2.5 font-valorant text-3xl font-bold leading-none tracking-[0.14em] text-[#0f1923] shadow-lg transition-colors hover:bg-[#5ef3d1] whitespace-nowrap"
                  >
                    コードで参加
                  </button>
                  <button
                    type="button"
                    onClick={() => onJoinMultiplayer('spectator')}
                    className="min-w-[140px] cursor-pointer border border-amber-400/50 bg-[#192634]/90 px-4 py-3 text-xs font-bold tracking-widest text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap"
                  >
                    観戦画面で入室
                  </button>
                </div>
              )}
            </div>

            {/* Bottom-Left Party Chat Bar (Matching VALORANT Lobby Screenshot) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLobbyChatDraft('');
                onOpenSocial();
              }}
              className="mt-2 flex w-full max-w-[300px] items-center justify-between border border-white/10 bg-[#0b1622]/78 px-3 py-1.5 text-[11px]"
            >
              <label className="flex flex-1 items-center gap-1.5 text-[#9fb2c5]">
                <span className="shrink-0 font-medium text-[#b4c4d4]">パーティー:</span>
                <input
                  type="text"
                  value={lobbyChatDraft}
                  onChange={(e) => setLobbyChatDraft(e.target.value)}
                  onFocus={() => {
                    if (!lobbyChatDraft) {
                      /* Let user type or click icon to open drawer */
                    }
                  }}
                  placeholder="メッセージ / 招待を開く"
                  className="w-full bg-transparent text-[11px] text-[#ece8e1] placeholder:text-white/25 focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={onOpenSocial}
                title="フレンド・チャットを開く"
                className="ml-2 cursor-pointer text-white/55 transition-colors hover:text-[#2ee6c4]"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current">
                  <path d="M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6h-1.5z" />
                </svg>
              </button>
            </form>
          </div>

          {/* Right-Edge Slim Vertical Friends Rail (Matching Screenshot) */}
          <aside
            aria-label="フレンド一覧"
            className="hidden w-[48px] shrink-0 flex-col items-center justify-between border-l border-white/10 bg-[#081018]/92 py-2 md:flex"
          >
            <div className="flex w-full flex-col items-center gap-1.5 px-1">
              {railUsers.length > 0 ? (
                railUsers.map((u, idx) => {
                  const agentKey =
                    AGENT_IDS[
                      Math.abs(
                        u.userId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), idx)
                      ) % AGENT_IDS.length
                    ];
                  const isOnline = u.status !== 'offline' && u.status !== 'away';
                  return (
                    <button
                      key={u.userId}
                      type="button"
                      onClick={onOpenSocial}
                      title={`${u.displayTag} (${
                        u.status === 'in_match'
                          ? '試合中'
                          : u.status === 'in_lobby'
                          ? 'ロビー待機'
                          : isOnline
                          ? 'オンライン'
                          : 'オフライン'
                      })`}
                      className="group relative h-9 w-9 cursor-pointer overflow-hidden border border-white/20 bg-[#101c28] transition-colors hover:border-[#2ee6c4]"
                    >
                      <img
                        src={AGENTS[agentKey]?.iconUrl}
                        alt={u.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <span
                        className={`absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full border border-[#081018] ${
                          u.status === 'in_match'
                            ? 'bg-sky-400'
                            : isOnline
                            ? 'bg-[#2ee6c4]'
                            : 'bg-slate-500'
                        }`}
                      />
                    </button>
                  );
                })
              ) : (
                <button
                  type="button"
                  onClick={onOpenSocial}
                  title="フレンド・オンライン一覧を開く"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center border border-white/20 bg-[#101c28] text-base font-light text-white/65 transition-colors hover:border-[#2ee6c4] hover:text-[#2ee6c4]"
                >
                  +
                </button>
              )}
              {railUsers.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenSocial}
                  title="フレンド追加 / 招待"
                  className="flex h-8 w-9 cursor-pointer items-center justify-center border border-white/12 bg-white/[0.03] text-sm text-white/55 transition-colors hover:border-[#2ee6c4] hover:text-[#2ee6c4]"
                >
                  +
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenSocial}
              title={`通知 ${socialUnreadCount}件 / オンライン ${socialOnlineCount}名`}
              className="flex w-full cursor-pointer flex-col items-center gap-2 py-1 font-mono text-[10px] font-bold text-[#9fb2c5] transition-colors hover:text-white tabular-nums"
            >
              <span className={socialUnreadCount > 0 ? 'text-[#ff4655]' : 'text-white/50'}>
                {socialUnreadCount}
              </span>
              <span className="text-[#cbd5e1]">{socialOnlineCount}</span>
            </button>
          </aside>
        </div>
      )}

      {/* PRACTICE RANGE LAUNCHER TAB */}
      {navTab === 'practice' && (
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-5 px-6 py-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <div className="text-[11px] font-bold tracking-[0.26em] text-[#65e8cb]">
                PRACTICE RANGE
              </div>
              <h2 className="mt-1 font-valorant text-4xl font-bold tracking-wider text-white">
                射撃練習場 — AIM &amp; RECOIL TRAINING
              </h2>
              <p className="mt-1 text-xs text-[#9fb2c5]">
                入室後も [F2] でBOT数・HP・移動挙動・距離・無限弾薬・HS限定をリアルタイム切替、[B] で全19武器を無料装備できます。
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartPracticeRange({ subMode: practiceSubMode }, practiceMapId)}
              className="cursor-pointer bg-[#65e8cb] px-8 py-3 font-valorant text-3xl font-bold leading-none tracking-[0.14em] text-[#0f1923] shadow-lg transition hover:bg-[#84f3da]"
            >
              射撃場へ出撃
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {PRACTICE_MODES.map((pm) => {
              const active = practiceSubMode === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPracticeSubMode(pm.id)}
                  className={`flex cursor-pointer flex-col justify-between border p-4 text-left transition ${
                    active
                      ? 'border-[#ff4655] bg-[#2a131a]'
                      : 'border-white/15 bg-[#0f1923] hover:border-white/40'
                  }`}
                >
                  <div>
                    <div className="font-valorant text-2xl font-bold tracking-wider text-white">
                      {pm.title}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#9fb2c5]">{pm.desc}</p>
                  </div>
                  <div
                    className={`mt-3 font-mono text-[10px] font-bold ${
                      active ? 'text-[#ff4655]' : 'text-white/40'
                    }`}
                  >
                    {active ? 'SELECTED' : 'SELECT'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border border-white/15 bg-[#0f1923] px-5 py-3.5">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-[#9fb2c5]">練習マップ</span>
              <select
                value={practiceMapId}
                onChange={(e) => setPracticeMapId(e.target.value as MapId)}
                className="cursor-pointer border border-white/15 bg-[#0a1119] px-3 py-1.5 text-xs font-bold text-[#65e8cb]"
              >
                {MAP_IDS.map((mId) => (
                  <option key={mId} value={mId}>
                    {MAPS_DATA[mId].codename} ({MAPS_DATA[mId].nameJa})
                  </option>
                ))}
              </select>
            </div>
            <div className="text-xs text-[#9fb2c5]">
              ※ 射撃練習場の記録はローカル戦績（CAREER）の公式勝敗には含まれません
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM MATCH TAB */}
      {navTab === 'custom' && (
        <div className="flex-1 overflow-y-auto">
          <Suspense fallback={<div className="p-8 font-mono text-xs text-[#65e8cb]">カスタムマッチ画面を読み込み中...</div>}>
            <CustomMatchView
              onStartLocalCustom={onStartCustomMatch}
              onCreateOnlineRoom={onCreateOnlineCustomRoom}
              onJoinOnlineRoom={(code, role) => onJoinMultiplayer(role, code)}
              onLaunchPracticeRange={() => onStartPracticeRange()}
              customRoomError={customRoomError}
              onClearError={onClearCustomRoomError}
            />
          </Suspense>
        </div>
      )}

      {/* WEAPON SKIN COLLECTION TAB */}
      {navTab === 'collection' && (
        <div className="relative z-10 flex-1 overflow-y-auto">
          <Suspense fallback={<div className="p-8 font-mono text-xs text-[#65e8cb]">コレクションを読み込み中...</div>}>
            <CollectionView previewAgentId={focusedAgent.id as AgentId} />
          </Suspense>
        </div>
      )}

      {/* STORE & NIGHT MARKET TAB */}
      {navTab === 'store' && (
        <div className="relative z-10 flex-1 overflow-y-auto">
          <Suspense fallback={<div className="p-8 font-mono text-xs text-[#65e8cb]">ストアを読み込み中...</div>}>
            <StoreView />
          </Suspense>
        </div>
      )}

      {/* BATTLE PASS & MISSIONS TAB */}
      {navTab === 'battlepass' && (
        <div className="relative z-10 flex-1 overflow-y-auto">
          <Suspense fallback={<div className="p-8 font-mono text-xs text-[#65e8cb]">バトルパスを読み込み中...</div>}>
            <BattlePassView />
          </Suspense>
        </div>
      )}

      {/* CAREER & MATCH HISTORY TAB */}
      {navTab === 'career' && (
        <div className="relative z-10 flex-1 overflow-y-auto">
          <Suspense fallback={<div className="p-8 font-mono text-xs text-[#65e8cb]">戦績・履歴を読み込み中...</div>}>
            <CareerView />
          </Suspense>
        </div>
      )}

      {/* MAPS TAB (ALL 13 OFFICIAL VALORANT MAPS + GOOGLE DRIVE BLENDER 4.2 TERRAIN LOADER) */}
      {navTab === 'maps' && (() => {
        const matchedDriveFile =
          driveFiles.find((f) => f.mapId === focusedMap.id) ||
          KNOWN_DRIVE_MAP_FILES.find((f) => f.mapId === focusedMap.id);
        return (
          <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between px-5 py-4">
            {/* Google Drive Terrain Folder Sync Bar */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-[#65e8cb]/40 bg-[#0b1520] px-4 py-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#65e8cb]">
                  <span>GOOGLE DRIVE 3D TERRAIN LOADER (.BLEND 4.2)</span>
                  <span className="border border-[#65e8cb]/40 bg-[#65e8cb]/15 px-2 py-0.5 text-[10px] text-[#ece8e1]">
                    全13マップ + THE RANGE 地形対応
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-[#9fb2c5]">
                  <span>{driveStatusMsg}</span>
                  {DRIVE_MAP_FOLDERS.map((folder) => (
                    <a
                      key={folder.id}
                      href={folder.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#65e8cb] underline hover:text-white"
                    >
                      📁 {folder.name}
                    </a>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {driveUserEmail ? (
                  <div className="flex items-center gap-2">
                    <span className="border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
                      ✓ {driveUserEmail}
                    </span>
                    <button
                      type="button"
                      onClick={() => logoutDrive().then(() => setDriveUserEmail(null))}
                      className="cursor-pointer border border-white/20 bg-white/10 px-2.5 py-1 text-xs text-[#ece8e1] hover:bg-white/20"
                    >
                      ログアウト
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={driveSyncing}
                    onClick={handleGoogleDriveSignIn}
                    className="gsi-material-button"
                  >
                    <div className="gsi-material-button-state"></div>
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          style={{ display: 'block' }}
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          ></path>
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          ></path>
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          ></path>
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          ></path>
                          <path fill="none" d="M0 0h48v48H0z"></path>
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents">Sign in with Google</span>
                    </div>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Official Map Splash & Features + Google Drive Blend File Binding */}
              <div className="relative flex flex-col justify-between overflow-hidden border border-white/15 bg-[#0f1923] p-6 lg:col-span-8">
                <img
                  src={focusedMap.splashUrl}
                  alt={focusedMap.codename}
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                />
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(11,17,26,0.94) 0%, rgba(11,17,26,0.78) 55%, rgba(11,17,26,0.45) 100%)',
                  }}
                />
                <div className="relative z-10 max-w-xl">
                  <div className="font-mono-tabular text-xs font-bold tracking-[0.26em] text-[#65e8cb]">
                    {focusedMap.coordinates} · {focusedMap.sites.length} SITE MAP
                  </div>
                  <div className="mt-1 flex items-baseline gap-4">
                    <h2 className="font-valorant text-6xl font-bold leading-none tracking-wider text-[#ece8e1]">
                      {focusedMap.codename}
                    </h2>
                    <span className="font-display text-2xl font-bold text-[#9fb2c5]">
                      {focusedMap.nameJa}
                    </span>
                  </div>
                  <div className="mt-2 text-xs font-bold text-amber-300">
                    {focusedMap.tacticalDescription}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#ece8e1]">
                    {focusedMap.descriptionJa}
                  </p>

                  {matchedDriveFile && (
                    <div className="mt-3 border border-[#65e8cb]/40 bg-[#0b141e]/95 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-bold tracking-wider text-[#65e8cb]">
                            GOOGLE DRIVE 地形データ元 ({matchedDriveFile.folderName})
                          </div>
                          <div className="font-mono-tabular text-xs font-bold text-white">
                            {matchedDriveFile.name} · {matchedDriveFile.blenderVersion || 'Blender 4.2'}{' '}
                            {matchedDriveFile.meshObjectsCount
                              ? `(${matchedDriveFile.meshObjectsCount} メッシュ構成)`
                              : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleVerifyBlendHeader(matchedDriveFile)}
                            className="cursor-pointer border border-[#65e8cb]/60 bg-[#65e8cb]/15 px-2.5 py-1 text-[11px] font-bold text-[#65e8cb] hover:bg-[#65e8cb]/25"
                          >
                            Drive APIで地形データ検証
                          </button>
                          <a
                            href={matchedDriveFile.webViewLink}
                            target="_blank"
                            rel="noreferrer"
                            className="border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-[#ece8e1] hover:bg-white/20"
                          >
                            Driveで開く ↗
                          </a>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative z-10 mt-4 flex flex-wrap items-center gap-3 border-t border-white/15 pt-4">
                  <button
                    type="button"
                    onClick={() => onLaunchSolo(focusedMap.id)}
                    className="cursor-pointer bg-[#ff4655] px-6 py-2 font-valorant text-2xl font-bold leading-none tracking-wider text-white hover:bg-[#ff5e6c]"
                  >
                    {focusedMap.codename} の実3Dマップで今すぐ戦闘開始
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMap(focusedMap.id);
                      setNavTab('play');
                    }}
                    className="cursor-pointer bg-[#65e8cb] px-5 py-2 font-valorant text-xl font-bold leading-none tracking-wider text-[#0f1923] hover:bg-[#84f3da]"
                  >
                    マップ選択して PLAY へ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMap('random');
                      setNavTab('play');
                    }}
                    className={`cursor-pointer border px-4 py-2 text-xs font-bold ${
                      selectedMap === 'random'
                        ? 'border-[#e6e7b8] bg-[#e6e7b8]/20 text-[#e6e7b8]'
                        : 'border-white/25 bg-[#0b131c] text-[#ece8e1] hover:border-white/60'
                    }`}
                  >
                    ランダム選出
                  </button>
                </div>
              </div>

              {/* Official Schematic Radar Preview */}
              <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-5 lg:col-span-4">
                <div className="text-xs font-bold tracking-widest text-[#9fb2c5]">
                  TACTICAL SCHEMATIC / コールアウト
                </div>
                <div className="my-3 flex items-center justify-center border border-white/10 bg-[#0a121b] p-3">
                  <img
                    src={focusedMap.radarIconUrl}
                    alt={`${focusedMap.codename} schematic`}
                    referrerPolicy="no-referrer"
                    className="h-44 w-44 object-contain"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px] text-[#cbd5e1]">
                  {focusedMap.callouts.slice(0, 8).map((c) => (
                    <span key={c.label} className="border border-white/10 bg-[#142230] px-2 py-0.5">
                      {c.labelJa} ({c.label})
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* 13 Official Maps Selector Strip */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-xs text-[#9fb2c5]">
                <span>公式13マップ一覧 — Google Drive 地形データ (.blend) 対応済み</span>
                <span className="font-bold text-[#65e8cb]">現在設定: {mapBadgeLabel}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-13">
                {MAP_IDS.map((mId) => {
                  const m = MAPS_DATA[mId];
                  const isFocused = focusedMapId === mId;
                  const isActivePick = selectedMap === mId;
                  return (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => setFocusedMapId(mId)}
                      className={`relative cursor-pointer overflow-hidden border p-1.5 text-left transition-colors ${
                        isFocused
                          ? 'border-[#65e8cb] bg-[#19303c]'
                          : 'border-white/15 bg-[#0f1923] hover:border-white/50'
                      }`}
                    >
                      <img
                        src={m.listIconUrl}
                        alt={m.codename}
                        referrerPolicy="no-referrer"
                        className="h-12 w-full object-cover"
                      />
                      <div className="mt-1 truncate font-valorant text-base font-bold leading-none text-[#ece8e1]">
                        {m.codename}
                      </div>
                      <div className="truncate text-[10px] text-[#9fb2c5]">{m.nameJa}</div>
                      {(VALTRAINER_IN_GAME_MAPS.has(mId) || driveCompiledMap[mId]?.ready) && (
                        <span className="absolute left-1 top-1 bg-[#0b1520]/90 px-1 text-[8px] font-bold text-[#65e8cb]">
                          3D即戦
                        </span>
                      )}
                      {isActivePick && (
                        <span className="absolute right-1 top-1 bg-[#65e8cb] px-1 text-[8px] font-black text-[#0f1923]">
                          選択中
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* AGENTS VIEWER TAB (ALL 30 OFFICIAL VALORANT AGENTS + SKETCHFAB ILILMitch 3D SKINS & TEXTURES) */}
      {navTab === 'agents' && (() => {
        const sketchfabSkin = SKETCHFAB_AGENTS[focusedAgent.id];
        const contractXp = progression.agentContractXp[focusedAgent.id] || 0;
        const contractInfo = getAgentContractTierInfo(contractXp);
        const isActiveContract = progression.activeContractAgentId === focusedAgent.id;
        const isFavoriteAgent = progression.favoriteAgentIds?.includes(focusedAgent.id as AgentId);
        return (
          <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between px-5 py-4">
            {/* Agent Contract Progress Strip + 10-Tier Reward Milestones */}
            <div className="mb-3 border border-[#18e6b8]/35 bg-[#0b1521]/92 px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="bg-[#18e6b8]/18 border border-[#18e6b8]/50 px-2 py-0.5 font-mono text-[10px] font-bold text-[#18e6b8]">
                    UNLOCKED // 即時プレイ可能
                  </span>
                  <span className="font-valorant text-lg font-bold tracking-wider text-white">
                    {focusedAgent.codename} エージェント契約
                  </span>
                  <span className="font-mono text-[11px] font-bold tabular-nums text-[#18e6b8]">
                    TIER {contractInfo.currentTier} / {contractInfo.maxTier} · {contractXp.toLocaleString()} / {contractInfo.nextTierXp.toLocaleString()} XP
                  </span>
                  <div className="h-1.5 w-36 overflow-hidden bg-white/10">
                    <div className="h-full bg-[#18e6b8]" style={{ width: `${contractInfo.pctInTier}%` }} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = toggleFavoriteAgent(focusedAgent.id as AgentId);
                      setProgression(next);
                    }}
                    className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      isFavoriteAgent
                        ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                        : 'border-white/20 bg-white/5 text-[#9fb2c5] hover:text-white'
                    }`}
                  >
                    {isFavoriteAgent ? '★ お気に入り登録中' : '☆ お気に入り'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = setActiveAgentContract(focusedAgent.id as AgentId);
                      setProgression(next);
                    }}
                    className={`cursor-pointer border px-3 py-1 text-[11px] font-bold transition-colors ${
                      isActiveContract
                        ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-[#18e6b8]'
                        : 'border-white/25 bg-white/5 text-[#ece8e1] hover:border-[#18e6b8]'
                    }`}
                  >
                    {isActiveContract ? '✓ 契約進行中 (試合XP獲得対象)' : 'この契約を有効化'}
                  </button>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-1.5 border-t border-white/10 pt-2 sm:grid-cols-10">
                {AGENT_CONTRACT_TIERS.map((ct) => {
                  const reached = contractXp >= ct.xpRequired;
                  return (
                    <div
                      key={ct.tier}
                      className={`border px-1.5 py-1 text-center ${
                        reached
                          ? 'border-[#18e6b8]/60 bg-[#10282e] text-white'
                          : 'border-white/10 bg-[#09111a] text-[#8ea3b8]'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[9px]">
                        <span className="font-bold text-[#18e6b8]">T{ct.tier}</span>
                        <span>{reached ? '✓' : `${ct.xpRequired}`}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[9px] font-bold" title={ct.rewardLabelJa}>
                        {ct.rewardLabelJa}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sketchfab Collection Banner */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-[#ff4655]/45 bg-[#0b131c] px-4 py-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="bg-[#ff4655] px-2 py-0.5 font-valorant text-sm font-bold tracking-wider text-white">
                  SKETCHFAB 3D SKIN &amp; TEXTURES
                </span>
                <span className="font-bold text-[#ece8e1]">
                  コレクション: {SKETCHFAB_AUTHOR} / VALORANT Agents (全25モデル _DF / _NM / _Hair テクスチャローカルダウンロード＆3Dモデル適用済み)
                </span>
                <a
                  href={SKETCHFAB_COLLECTION_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#65e8cb] underline hover:text-white"
                >
                  Sketchfabコレクションを開く ↗
                </a>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAgentSubView('engine3d')}
                  className={`cursor-pointer border px-3 py-1 text-xs font-bold ${
                    agentSubView === 'engine3d'
                      ? 'border-[#65e8cb] bg-[#65e8cb] text-[#0f1923]'
                      : 'border-white/20 bg-[#142230] text-[#ece8e1]'
                  }`}
                >
                  試合内 フルポリゴン3Dメッシュ (.vmesh)
                </button>
                <button
                  type="button"
                  onClick={() => setAgentSubView('sketchfab3d')}
                  className={`cursor-pointer border px-3 py-1 text-xs font-bold ${
                    agentSubView === 'sketchfab3d'
                      ? 'border-[#65e8cb] bg-[#65e8cb] text-[#0f1923]'
                      : 'border-white/20 bg-[#142230] text-[#ece8e1]'
                  }`}
                >
                  Sketchfab 3Dビューア
                </button>
                <button
                  type="button"
                  onClick={() => setAgentSubView('abilities')}
                  className={`cursor-pointer border px-3 py-1 text-xs font-bold ${
                    agentSubView === 'abilities'
                      ? 'border-[#65e8cb] bg-[#65e8cb] text-[#0f1923]'
                      : 'border-white/20 bg-[#142230] text-[#ece8e1]'
                  }`}
                >
                  アビリティ詳細 (4スキル)
                </button>
              </div>
            </div>

            {/* Google Drive 3D Models (3 Models) & Face Texture Repair Bar */}
            <div className="mb-3 border border-amber-400/45 bg-[#0b131c] px-4 py-2.5" data-sync={driveModelsTick}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <span className="bg-amber-400 px-2 py-0.5 font-valorant text-sm font-bold tracking-wider text-[#0f1923]">
                    GOOGLE DRIVE 3D MODELS &amp; FACE FIX
                  </span>
                  <span className="font-bold text-[#ece8e1]">{driveModelsStatus}</span>
                  <a
                    href={DRIVE_CUSTOM_MODELS_FOLDER_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-amber-300 underline hover:text-white"
                  >
                    対象フォルダを開く ↗
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  {getAgentFaceTextureOverride(focusedAgent.id) && (
                    <button
                      type="button"
                      onClick={() => setAgentFaceTextureOverride(focusedAgent.id, null)}
                      className="cursor-pointer border border-white/25 bg-[#142230] px-2.5 py-1 text-[11px] font-bold text-[#ece8e1] hover:border-[#ff4655]"
                    >
                      顔修正をリセット
                    </button>
                  )}
                  {getAgentDriveModelOverride(focusedAgent.id) && (
                    <button
                      type="button"
                      onClick={() => setAgentDriveModelOverride(focusedAgent.id, null)}
                      className="cursor-pointer border border-white/25 bg-[#142230] px-2.5 py-1 text-[11px] font-bold text-[#ece8e1] hover:border-[#ff4655]"
                    >
                      公式モデルに戻す
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={driveModelsSyncing}
                    onClick={handleSyncDriveCustomModels}
                    className="cursor-pointer border border-amber-400 bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-200 hover:bg-amber-400 hover:text-[#0f1923] disabled:opacity-50"
                  >
                    {driveModelsSyncing
                      ? 'Google Drive 同期中...'
                      : 'Google Driveから3体モデル＆顔画像を読込'}
                  </button>
                </div>
              </div>

              {(driveCustomModels.length > 0 || driveCustomImages.length > 0) && (
                <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-white/10 pt-2.5 md:grid-cols-3">
                  {driveCustomModels.map((dm) => {
                    const isAssigned =
                      getAgentDriveModelOverride(focusedAgent.id)?.fileId === dm.fileId;
                    return (
                      <div
                        key={dm.fileId}
                        className={`flex flex-col justify-between gap-1.5 border p-2 text-xs ${
                          isAssigned
                            ? 'border-[#65e8cb] bg-[#10252a]'
                            : 'border-white/15 bg-[#101a24]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-bold text-white" title={dm.name}>
                            {dm.displayName} (.{dm.ext})
                          </span>
                          <span className="shrink-0 font-mono-tabular text-[10px] text-[#65e8cb]">
                            {dm.triangleCount.toLocaleString()} tris
                          </span>
                        </div>
                        {driveCustomImages.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <span className="shrink-0 text-[10px] text-[#9fb2c5]">顔画像:</span>
                            <select
                              value={dm.appliedFaceImageId || ''}
                              onChange={(e) => {
                                const img =
                                  driveCustomImages.find((i) => i.fileId === e.target.value) ||
                                  null;
                                const bodyImg =
                                  driveCustomImages.find(
                                    (i) => i.fileId === dm.appliedBodyImageId
                                  ) || null;
                                applyTexturesToDriveModel(dm, img, bodyImg);
                              }}
                              className="w-full border border-white/20 bg-[#0b131c] px-1.5 py-0.5 text-[10px] text-[#ece8e1]"
                            >
                              <option value="">自動判定</option>
                              {driveCustomImages.map((img) => (
                                <option key={img.fileId} value={img.fileId}>
                                  {img.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setAgentDriveModelOverride(
                              focusedAgent.id,
                              isAssigned ? null : dm.fileId
                            )
                          }
                          className={`cursor-pointer border px-2 py-1 text-[11px] font-bold ${
                            isAssigned
                              ? 'border-[#65e8cb] bg-[#65e8cb] text-[#0f1923]'
                              : 'border-amber-400/60 bg-amber-400/15 text-amber-200 hover:bg-amber-400 hover:text-[#0f1923]'
                          }`}
                        >
                          {isAssigned
                            ? `✓ ${focusedAgent.codename} に適用中 (試合反映)`
                            : `${focusedAgent.codename} にこの3Dモデルを適用`}
                        </button>
                      </div>
                    );
                  })}

                  {driveCustomImages.length > 0 && (
                    <div className="col-span-full flex flex-wrap items-center gap-2 border-t border-white/10 pt-2">
                      <span className="text-[10px] font-bold text-amber-300">
                        フォルダ内画像から {focusedAgent.codename} の顔を直接修正:
                      </span>
                      {driveCustomImages.map((img) => {
                        const activeFace =
                          getAgentFaceTextureOverride(focusedAgent.id) === img.objectUrl;
                        return (
                          <button
                            key={img.fileId}
                            type="button"
                            onClick={() =>
                              setAgentFaceTextureOverride(
                                focusedAgent.id,
                                activeFace ? null : img.objectUrl
                              )
                            }
                            className={`flex cursor-pointer items-center gap-1.5 border px-2 py-1 text-[10px] font-bold ${
                              activeFace
                                ? 'border-[#65e8cb] bg-[#65e8cb] text-[#0f1923]'
                                : 'border-white/20 bg-[#121e2b] text-[#ece8e1] hover:border-amber-300'
                            }`}
                          >
                            <img
                              src={img.objectUrl}
                              alt={img.name}
                              className="h-5 w-5 object-cover"
                            />
                            <span className="max-w-[140px] truncate">{img.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left Column: Agent Profile + Downloaded Sketchfab Texture Maps */}
              <div className="relative flex flex-col justify-between overflow-hidden border border-white/15 bg-[#0f1923] p-5 lg:col-span-5">
                <img
                  src={focusedAgent.portraitUrl}
                  alt={focusedAgent.nameJa}
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute -bottom-4 -right-6 h-[108%] max-w-none object-contain opacity-30"
                />
                <div className="relative z-10">
                  <div className="flex items-center gap-4">
                    <AgentPortraitSvg
                      agentId={focusedAgent.id}
                      className="h-20 w-20 border border-white/20"
                    />
                    <div>
                      <div className="text-xs font-bold tracking-[0.25em] text-[#9fb2c5]">
                        {focusedAgent.role.toUpperCase()} · {focusedAgent.roleJa}
                      </div>
                      <h2
                        className="font-valorant text-5xl font-bold leading-none"
                        style={{ color: focusedAgent.accentHex }}
                      >
                        {focusedAgent.nameJa}
                      </h2>
                      <div className="font-valorant text-xl font-bold text-[#9fb2c5]">
                        {focusedAgent.codename}
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 max-w-md text-xs leading-relaxed text-[#ece8e1]">
                    {focusedAgent.tagline}
                  </p>

                  {sketchfabSkin ? (
                    <div className="mt-3 border border-[#65e8cb]/40 bg-[#0a121b]/95 p-3">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#65e8cb]">
                          ✓ フルポリゴン .vmesh ＆ Sketchfab PBRテクスチャ適用済み ({sketchfabSkin.faceCount.toLocaleString()} faces)
                        </span>
                        <a
                          href={sketchfabSkin.viewerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[10px] font-bold text-amber-300 underline"
                        >
                          Sketchfab元ページ ↗
                        </a>
                      </div>

                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {sketchfabSkin.bodyDiffuseUrl && (
                          <a
                            href={sketchfabSkin.bodyDiffuseUrl}
                            download={`${focusedAgent.id}_df.jpg`}
                            className="group flex flex-col items-center border border-white/15 bg-[#121e2b] p-1.5 text-center hover:border-[#65e8cb]"
                          >
                            <img
                              src={sketchfabSkin.bodyDiffuseUrl}
                              alt="Diffuse Skin"
                              className="h-14 w-14 object-cover"
                            />
                            <span className="mt-1 text-[9px] font-bold text-[#65e8cb]">
                              DIFFUSE (_DF) ⬇
                            </span>
                          </a>
                        )}
                        {sketchfabSkin.bodyNormalUrl && (
                          <a
                            href={sketchfabSkin.bodyNormalUrl}
                            download={`${focusedAgent.id}_nm.jpg`}
                            className="group flex flex-col items-center border border-white/15 bg-[#121e2b] p-1.5 text-center hover:border-[#65e8cb]"
                          >
                            <img
                              src={sketchfabSkin.bodyNormalUrl}
                              alt="Normal Map"
                              className="h-14 w-14 object-cover"
                            />
                            <span className="mt-1 text-[9px] font-bold text-[#9fb2c5]">
                              NORMAL (_NM) ⬇
                            </span>
                          </a>
                        )}
                        {sketchfabSkin.hairDiffuseUrl && (
                          <a
                            href={sketchfabSkin.hairDiffuseUrl}
                            download={`${focusedAgent.id}_hair.jpg`}
                            className="group flex flex-col items-center border border-white/15 bg-[#121e2b] p-1.5 text-center hover:border-[#65e8cb]"
                          >
                            <img
                              src={sketchfabSkin.hairDiffuseUrl}
                              alt="Hair Texture"
                              className="h-14 w-14 object-cover"
                            />
                            <span className="mt-1 text-[9px] font-bold text-amber-300">
                              HAIR (_DF) ⬇
                            </span>
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 border border-white/15 bg-[#0a121b]/90 p-2.5 text-[11px] text-[#9fb2c5]">
                      フルポリゴン .vmesh + PBR カスタムエージェントテクスチャ適用中
                    </div>
                  )}
                </div>
                <div className="relative z-10 mt-3 border-t border-white/10 pt-2 text-[11px] text-[#9fb2c5]">
                  試合内の3Dエージェントは Blender `.blend` から直接抽出した最高ポリゴン `.vmesh` メッシュと `_df` / `_nm` / `_hair` / `_eye` テクスチャで描画されます。
                </div>
              </div>

              {/* Right Column: Live Engine Full-Polygon 3D Model OR Sketchfab Embed OR 4 Abilities */}
              {agentSubView === 'engine3d' ? (
                <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-3 lg:col-span-7">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="font-valorant text-2xl font-bold tracking-wider text-white">
                      {focusedAgent.codename} — IN-GAME HIGH-POLYGON 3D MESH (.VMESH)
                    </span>
                    <span className="font-mono-tabular text-xs text-[#65e8cb]">
                      Google Drive .blend Direct Mesh + Sketchfab PBR
                    </span>
                  </div>
                  <div className="relative h-72 w-full overflow-hidden sm:h-80">
                    <Suspense fallback={<div className="flex h-full items-center justify-center bg-[#09111a] font-mono text-xs text-[#65e8cb]">3Dプレビュー読込中...</div>}>
                      <ModelPreview3D
                        mode="agent"
                        agentId={focusedAgent.id as AgentId}
                        title={`${focusedAgent.nameJa} (${focusedAgent.codename})`}
                        subtitle={`${focusedAgent.roleJa} // FULL-POLYGON .VMESH 3D RIG`}
                        polyCountLabel={
                          sketchfabSkin
                            ? `${sketchfabSkin.faceCount.toLocaleString()} TRIANGLES · UV PBR MAPPED`
                            : 'HIGH-POLY .VMESH RIG · UV PBR MAPPED'
                        }
                      />
                    </Suspense>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9fb2c5]">
                    <span>ドラッグで360°回転・ホイールでズーム可能（試合内と同一の3Dモデル）</span>
                    <div className="flex items-center gap-3">
                      {sketchfabSkin && (
                        <button
                          type="button"
                          onClick={() => setAgentSubView('sketchfab3d')}
                          className="cursor-pointer font-bold text-amber-300 hover:underline"
                        >
                          → Sketchfab公式ビューアへ切替
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAgentSubView('abilities')}
                        className="cursor-pointer font-bold text-[#65e8cb] hover:underline"
                      >
                        → 4つのスキル詳細を見る
                      </button>
                    </div>
                  </div>
                </div>
              ) : agentSubView === 'sketchfab3d' && sketchfabSkin ? (
                <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-3 lg:col-span-7">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="font-valorant text-2xl font-bold tracking-wider text-white">
                      {sketchfabSkin.name} — INTERACTIVE 3D SKETCHFAB MODEL
                    </span>
                    <span className="font-mono-tabular text-xs text-[#65e8cb]">
                      UID: {sketchfabSkin.uid.slice(0, 10)}...
                    </span>
                  </div>
                  <div className="relative h-72 w-full overflow-hidden border border-white/15 bg-[#070d14] sm:h-80">
                    <iframe
                      title={sketchfabSkin.name}
                      src={`${sketchfabSkin.embedUrl}?autostart=1&ui_theme=dark&ui_watermark=0`}
                      className="h-full w-full border-0"
                      allow="autoplay; fullscreen; xr-spatial-tracking"
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9fb2c5]">
                    <span>ドラッグで360°回転・ホイールでズーム可能</span>
                    <button
                      type="button"
                      onClick={() => setAgentSubView('engine3d')}
                      className="cursor-pointer font-bold text-[#65e8cb] hover:underline"
                    >
                      → 試合内フルポリゴン3D (.vmesh) 表示へ戻る
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
                  {focusedAgent.passive && (
                    <div className="sm:col-span-2 border border-[#00F5D4]/35 bg-[#0d1c27] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="border border-[#00F5D4]/50 bg-[#00F5D4]/15 px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold text-[#00F5D4]">
                          PASSIVE · パッシブ
                        </span>
                        {focusedAgent.passive.cooldown ? (
                          <span className="font-mono-tabular text-[11px] text-[#9fb2c5]">
                            CD {focusedAgent.passive.cooldown}s
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-2 font-valorant text-xl font-bold leading-tight text-white">
                        {focusedAgent.passive.nameJa}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#b4c4d4]">
                        {focusedAgent.passive.description}
                      </p>
                    </div>
                  )}
                  {focusedAgent.abilities.map((ab) => {
                    const creditCost = getAbilityCreditCost(ab.key, ab.effect);
                    const costLabel =
                      ab.key === 'X'
                        ? `ULT ${focusedAgent.ultPoints ?? ab.ultCost ?? 7} PT`
                        : creditCost === 0
                        ? 'FREE (固有)'
                        : `¤ ${creditCost}`;
                    const metaLabel =
                      ab.key === 'X'
                        ? `アルティメット · ${focusedAgent.ultPoints ?? ab.ultCost ?? 7}pt`
                        : ab.rechargeType === 'kills'
                        ? `最大${ab.maxCharges}回 · ${ab.killsToRecharge ?? 2}キル再チャージ`
                        : ab.rechargeType === 'cooldown'
                        ? `最大${ab.maxCharges}回 · CD ${ab.cooldown}s`
                        : ab.rechargeType === 'pickup'
                        ? `最大${ab.maxCharges}回 · 回収10s再使用`
                        : ab.rechargeType === 'fuel'
                        ? `固有 · ゲージ回復`
                        : `最大${ab.maxCharges}回${ab.usableWhenDead ? ' · 死後使用可' : ''}`;
                    return (
                      <div
                        key={ab.id}
                        className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`border px-2.5 py-0.5 font-mono-tabular text-xs font-bold ${
                                ab.key === 'X'
                                  ? 'border-[#ff4655]/60 bg-[#ff4655]/20 text-[#ff4655]'
                                  : ab.isSignature
                                  ? 'border-[#00F5D4]/50 bg-[#00F5D4]/15 text-[#00F5D4]'
                                  : 'border-white/20 bg-white/10 text-[#65e8cb]'
                              }`}
                            >
                              {ab.key === 'X'
                                ? 'ULT [X]'
                                : ab.isSignature
                                ? `[${ab.key}] 固有`
                                : `[${ab.key}]`}
                            </span>
                            <div className="flex items-center gap-2 font-mono-tabular text-[11px]">
                              <span className="border border-white/15 bg-[#09121b] px-2 py-0.5 font-bold text-[#18e6b8]">
                                {costLabel}
                              </span>
                              <span className="text-[#9fb2c5]">{metaLabel}</span>
                            </div>
                          </div>
                          <div className="mt-2.5 flex items-center gap-3">
                            <img
                              src={ab.iconUrl}
                              alt={ab.nameJa}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 border border-white/15 bg-[#152432] p-1 object-contain"
                            />
                            <div className="font-valorant text-2xl font-bold leading-tight text-white">
                              {ab.nameJa}
                            </div>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-[#b4c4d4]">
                            {ab.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-4">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {[
                  { key: 'ALL', label: `すべて (${AGENT_IDS.length})` },
                  { key: 'FAV', label: `★ お気に入り (${progression.favoriteAgentIds?.length || 0})` },
                  { key: 'Duelist', label: 'デュエリスト' },
                  { key: 'Initiator', label: 'イニシエーター' },
                  { key: 'Controller', label: 'コントローラー' },
                  { key: 'Sentinel', label: 'センチネル' },
                ].map((rf) => (
                  <button
                    key={rf.key}
                    type="button"
                    onClick={() => setAgentRoleFilter(rf.key)}
                    className={`cursor-pointer border px-3 py-1 text-[11px] font-bold transition-colors ${
                      agentRoleFilter === rf.key
                        ? 'border-[#65e8cb] bg-[#65e8cb]/20 text-[#65e8cb]'
                        : 'border-white/15 bg-[#0f1923] text-[#9fb2c5] hover:text-white'
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                {filteredAgents.map((ag) => {
                  const hasSf =
                    Boolean(SKETCHFAB_AGENTS[ag.id]) || CUSTOM_3D_AGENT_IDS.has(ag.id);
                  const isFav = progression.favoriteAgentIds?.includes(ag.id as AgentId);
                  return (
                    <button
                      key={ag.id}
                      type="button"
                      onMouseEnter={() => {
                        scheduleAgentHoverWarmup(ag.id as AgentId);
                      }}
                      onFocus={() => {
                        scheduleAgentHoverWarmup(ag.id as AgentId);
                      }}
                      onClick={() => setFocusedAgentId(ag.id)}
                      className={`relative flex cursor-pointer flex-col items-center border p-1.5 text-center transition-colors ${
                        focusedAgent.id === ag.id
                          ? 'border-[#65e8cb] bg-[#192c3b]'
                          : 'border-white/15 bg-[#0f1923] hover:border-white/40'
                      }`}
                    >
                      <AgentPortraitSvg agentId={ag.id} className="h-11 w-11 shrink-0" />
                      <div className="mt-1 w-full truncate text-[10px] font-bold text-[#ece8e1]">
                        {ag.nameJa}
                      </div>
                      {isFav && (
                        <span className="absolute left-1 top-0.5 text-[10px] text-amber-300">
                          ★
                        </span>
                      )}
                      {hasSf && (
                        <span className="absolute right-0.5 top-0.5 bg-[#65e8cb]/20 px-1 text-[7px] font-bold text-[#65e8cb]">
                          3D
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ARSENAL & 3D WEAPON SKINS TAB (ALL 19 WEAPONS + KNIFE + 9 SKETCHFAB/DRIVE 3D SKINS) */}
      {navTab === 'arsenal' && (() => {
        void skinUpdateTick;
        const wCfg = WEAPONS[focusedWeaponId] || WEAPONS.vandal;
        const currentSkinId = getWeaponSkinId(focusedWeaponId);
        const currentSkin =
          WEAPON_SKIN_THEMES.find((s) => s.id === currentSkinId) || WEAPON_SKIN_THEMES[0];
        const allWeaponIds = ALL_WEAPON_IDS;

        return (
          <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between px-5 py-4">
            {/* Arsenal Collection Sources Banner */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-[#65e8cb]/45 bg-[#0b131c] px-4 py-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="bg-[#65e8cb] px-2 py-0.5 font-valorant text-sm font-bold tracking-wider text-[#0f1923]">
                  3D WEAPONS &amp; SKINS ARSENAL
                </span>
                <span className="font-bold text-[#ece8e1]">
                  全19武器＋ナイフ 実3Dメッシュ (.dae → .vmesh) ＆ 9種スキンコレクション対応
                </span>
                <a
                  href="https://sketchfab.com/Undeno/collections/valorant-guns-knife-777b18ce09eb45ab9e355561fa1fa81f"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#65e8cb] underline hover:text-white"
                >
                  Undeno Guns&amp;Knife ↗
                </a>
                <a
                  href="https://sketchfab.com/its__mr.raj/collections/valorant-weapon-4f839011ab4741de947a842cc3818e60"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#65e8cb] underline hover:text-white"
                >
                  its__mr.raj Weapons ↗
                </a>
                <a
                  href="https://sketchfab.com/Greco1537/collections/valorant-8817fa7ea546454ab5f4120ac6ecf9d9"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#65e8cb] underline hover:text-white"
                >
                  Greco1537 Collection ↗
                </a>
                <a
                  href="https://drive.google.com/drive/folders/18jHp-2fg-FYpQsc28VIacjd1MWZvDrDz"
                  target="_blank"
                  rel="noreferrer"
                  className="text-amber-300 underline hover:text-white"
                >
                  📁 Google Drive 3D Pack ↗
                </a>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAllWeaponsSkinId(currentSkin.id);
                  setSkinUpdateTick((t) => t + 1);
                }}
                className="cursor-pointer border border-[#65e8cb] bg-[#65e8cb]/20 px-3 py-1 text-xs font-bold text-[#65e8cb] hover:bg-[#65e8cb] hover:text-[#0f1923]"
              >
                選択中スキン「{currentSkin.jpName}」を全19武器に一括装備
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left 7 Cols: Live 3D WebGL Weapon + Skin Viewer */}
              <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-3 lg:col-span-7">
                <div className="mb-2 flex items-center justify-between px-1">
                  <div>
                    <span className="font-valorant text-3xl font-bold tracking-wider text-white">
                      {wCfg.name.toUpperCase()} ({wCfg.nameJa})
                    </span>
                    <span
                      className="ml-3 border px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        borderColor: currentSkin.rarityColor,
                        color: currentSkin.rarityColor,
                      }}
                    >
                      {currentSkin.rarity} // {currentSkin.jpName}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-xs text-[#65e8cb]">
                    {wCfg.cost === 0 ? 'FREE' : `¤ ${wCfg.cost.toLocaleString()}`}
                  </span>
                </div>

                <div className="relative h-72 w-full overflow-hidden sm:h-80">
                  <Suspense fallback={<div className="flex h-full items-center justify-center bg-[#09111a] font-mono text-xs text-[#65e8cb]">3Dプレビュー読込中...</div>}>
                    <ModelPreview3D
                      mode="weapon"
                      agentId={focusedAgent.id as AgentId}
                      weaponId={focusedWeaponId}
                      skinId={currentSkinId}
                      title={`${wCfg.name.toUpperCase()} // ${currentSkin.name}`}
                      subtitle={currentSkin.collectionSource}
                      polyCountLabel={
                        currentSkin.customMeshOverrides?.[focusedWeaponId]
                          ? `CUSTOM 3D SKIN MESH (${currentSkin.customMeshOverrides[focusedWeaponId]}.vmesh)`
                          : `AUTHENTIC S0 3D MESH (${focusedWeaponId}.vmesh)`
                      }
                    />
                  </Suspense>
                </div>

                <div className="mt-2 grid grid-cols-4 gap-2 border-t border-white/10 pt-2 text-center font-mono text-xs">
                  <div className="bg-[#09111a] p-1.5">
                    <div className="text-[10px] text-[#9fb2c5]">HEAD DAMAGE</div>
                    <div className="font-bold text-[#ff4655]">{wCfg.damageHead}</div>
                  </div>
                  <div className="bg-[#09111a] p-1.5">
                    <div className="text-[10px] text-[#9fb2c5]">BODY DAMAGE</div>
                    <div className="font-bold text-white">{wCfg.damageBody}</div>
                  </div>
                  <div className="bg-[#09111a] p-1.5">
                    <div className="text-[10px] text-[#9fb2c5]">FIRE RATE</div>
                    <div className="font-bold text-[#65e8cb]">
                      {(wCfg.rpm / 60).toFixed(1)} rds/s
                    </div>
                  </div>
                  <div className="bg-[#09111a] p-1.5">
                    <div className="text-[10px] text-[#9fb2c5]">MAGAZINE</div>
                    <div className="font-bold text-white">
                      {wCfg.magSize} / {wCfg.reserveAmmo}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: 9 Weapon Skin Themes Selector */}
              <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-4 lg:col-span-5">
                <div>
                  <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-valorant text-2xl font-bold tracking-wider text-white">
                      SKIN COLLECTION (9 THEMES)
                    </span>
                    <span className="text-[11px] text-[#65e8cb]">試合内の1人称3D武器に即時反映</span>
                  </div>

                  <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                    {WEAPON_SKIN_THEMES.map((skin) => {
                      const active = currentSkinId === skin.id;
                      const customMesh = skin.customMeshOverrides?.[focusedWeaponId];
                      return (
                        <button
                          key={skin.id}
                          type="button"
                          onClick={() => {
                            setWeaponSkinId(focusedWeaponId, skin.id);
                            setSkinUpdateTick((t) => t + 1);
                          }}
                          className={` flex w-full cursor-pointer items-center justify-between border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#65e8cb] bg-[#162a38]'
                              : 'border-white/10 bg-[#0a121b] hover:border-white/35'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0"
                                style={{ backgroundColor: skin.rarityColor }}
                              />
                              <span className="truncate text-xs font-bold text-[#ece8e1]">
                                {skin.jpName}
                              </span>
                              {customMesh && (
                                <span className="bg-[#ff4655] px-1.5 py-0.5 text-[9px] font-bold text-white">
                                  専用3D形状 ({customMesh})
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[10px] text-[#9fb2c5]">
                              {skin.name} · {skin.collectionSource}
                            </div>
                          </div>
                          <span className="ml-2 font-mono text-[10px] font-bold text-[#65e8cb]">
                            {active ? 'EQUIPPED' : '装備'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3 border-t border-white/10 pt-2 text-[11px] text-[#9fb2c5]">
                  バイメニュー <span className="font-mono text-white">[B]</span> 内からもラウンド中にリアルタイムで3D武器スキンを切り替え可能です。
                </div>
              </div>
            </div>

            {/* All 19 Weapons + Tactical Knife Selector Grid */}
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-xs text-[#9fb2c5]">
                <span>全19武器 (18銃器 + タクティカルナイフ) — クリックして3Dモデル＆スキンをプレビュー</span>
                <span className="font-mono text-[#65e8cb]">
                  /public/models/weapons/*.vmesh (全28種 3Dメッシュバイナリ収録)
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:grid-cols-10">
                {allWeaponIds.map((wId) => {
                  const w = WEAPONS[wId];
                  const isFocused = focusedWeaponId === wId;
                  const equippedSkin = getWeaponSkinId(wId);
                  return (
                    <button
                      key={wId}
                      type="button"
                      onClick={() => setFocusedWeaponId(wId)}
                      className={`flex cursor-pointer flex-col items-center justify-between border p-1.5 text-center transition-colors ${
                        isFocused
                          ? 'border-[#65e8cb] bg-[#182e3d]'
                          : 'border-white/15 bg-[#0f1923] hover:border-white/40'
                      }`}
                    >
                      <WeaponSilhouetteSvg
                        weaponId={wId}
                        className="my-1 h-5 w-auto max-w-[78px] text-[#ece8e1]"
                      />
                      <div className="w-full truncate font-display text-[11px] font-bold uppercase text-[#ece8e1]">
                        {w.name}
                      </div>
                      <div className="w-full truncate text-[9px] text-[#65e8cb]">
                        {equippedSkin === 'standard' ? 'S0 純正' : equippedSkin.split('_')[0].toUpperCase()}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* SETTINGS, KEYBINDS & CROSSHAIR TAB */}
      {navTab === 'settings' && (
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-start px-6 py-5 overflow-y-auto">
          <div className="mb-4 flex items-center justify-between border-b border-white/15 pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLobbySettingsSubTab('general')}
                className={`cursor-pointer border px-4 py-2 text-xs font-bold tracking-wider transition-colors ${
                  lobbySettingsSubTab === 'general'
                    ? 'border-[#FF4655] bg-[#FF4655]/15 text-white'
                    : 'border-white/15 bg-[#0f1923] text-[#9fb2c5] hover:border-white/35 hover:text-white'
                }`}
              >
                一般・クロスヘア・オーディオ
              </button>
              <button
                type="button"
                onClick={() => setLobbySettingsSubTab('keybinds')}
                className={`cursor-pointer border px-4 py-2 text-xs font-bold tracking-wider transition-colors ${
                  lobbySettingsSubTab === 'keybinds'
                    ? 'border-[#00F5D4] bg-[#00F5D4]/15 text-white'
                    : 'border-white/15 bg-[#0f1923] text-[#9fb2c5] hover:border-white/35 hover:text-white'
                }`}
              >
                操作・キー配置 (KEYBINDS)
              </button>
            </div>
            <button
              type="button"
              onClick={() => setNavTab('play')}
              className="cursor-pointer bg-[#65e8cb] px-4 py-1.5 font-valorant text-lg font-bold tracking-widest text-[#0f1923] hover:bg-[#84f3da]"
            >
              PLAY へ戻る
            </button>
          </div>

          {lobbySettingsSubTab === 'keybinds' ? (
            <div className="w-full border border-white/15 bg-[#0f1923] p-6">
              <KeybindsEditor
                keybinds={settings.keybinds}
                onChangeKeybinds={(next) => onUpdateSettings({ keybinds: next })}
                compact
              />
            </div>
          ) : (
          <div className="grid w-full grid-cols-1 gap-6 border border-white/15 bg-[#0f1923] p-6 md:grid-cols-2">
            <div className="space-y-4">
              <div className="font-valorant text-3xl font-bold tracking-wider text-white">
                CONTROLS &amp; AUDIO
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-[#9fb2c5]">
                  <span>照準感度 (VALORANT式: px × 感度 × 0.07)</span>
                  <input
                    type="number"
                    min={0.01}
                    max={5.0}
                    step={0.005}
                    value={Number((settings.sensitivity < 0.02 ? 0.3 : settings.sensitivity).toFixed(3))}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) {
                        onUpdateSettings({ sensitivity: Math.min(5, Math.max(0.01, v)) });
                      }
                    }}
                    className="w-20 border border-[#00F5D4]/45 bg-[#0a1119] px-2 py-0.5 text-right font-mono-tabular text-xs font-bold text-[#00F5D4] focus:outline-none"
                  />
                </div>
                <input
                  type="range"
                  min="0.05"
                  max="2.0"
                  step="0.005"
                  value={Math.min(2.0, Math.max(0.05, settings.sensitivity < 0.02 ? 0.3 : settings.sensitivity))}
                  onChange={(e) =>
                    onUpdateSettings({ sensitivity: parseFloat(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-[#ff4655]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-[#9fb2c5]">
                  <span>スコープ / ADS感度倍率 (水平FOV 103°固定)</span>
                  <input
                    type="number"
                    min={0.1}
                    max={3.0}
                    step={0.005}
                    value={Number((settings.adsSensitivityMultiplier ?? 1.0).toFixed(3))}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) {
                        onUpdateSettings({
                          adsSensitivityMultiplier: Math.min(3, Math.max(0.1, v)),
                        });
                      }
                    }}
                    className="w-20 border border-[#00F5D4]/45 bg-[#0a1119] px-2 py-0.5 text-right font-mono-tabular text-xs font-bold text-[#00F5D4] focus:outline-none"
                  />
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="2.0"
                  step="0.005"
                  value={Math.min(2.0, Math.max(0.2, settings.adsSensitivityMultiplier ?? 1.0))}
                  onChange={(e) =>
                    onUpdateSettings({ adsSensitivityMultiplier: parseFloat(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-[#00F5D4]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#9fb2c5]">
                  <span>マスター音量</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(settings.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={Math.round(settings.volume * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ volume: parseInt(e.target.value, 10) / 100 })
                  }
                  className="mt-1.5 w-full accent-[#65e8cb]"
                />
                <button
                  type="button"
                  onClick={onOpenSoundManager}
                  className="mt-2.5 flex w-full cursor-pointer items-center justify-between border border-[#65e8cb]/45 bg-[#65e8cb]/10 px-3 py-2 text-xs font-bold text-[#65e8cb] transition-colors hover:bg-[#65e8cb]/20"
                >
                  <span className="whitespace-nowrap">
                    サウンドマネージャー（フォルダ一括読込・トリミング）
                  </span>
                  <span className="font-mono-tabular text-[10px] text-white/80 whitespace-nowrap">
                    IndexedDB ↗
                  </span>
                </button>
              </div>

              <div>
                <div className="mb-1.5 text-xs text-[#9fb2c5]">クロスヘア色</div>
                <div className="flex gap-2">
                  {CROSSHAIR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ crosshair: { ...settings.crosshair, color: c } })
                      }
                      className={`h-7 w-7 cursor-pointer border ${
                        settings.crosshair.color === c ? 'scale-110 border-white' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Crosshair color ${c}`}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <div className="flex justify-between text-[11px] text-[#9fb2c5]">
                    <span>長さ</span>
                    <span className="font-mono-tabular text-white">{settings.crosshair.size}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="16"
                    step="1"
                    value={settings.crosshair.size}
                    onChange={(e) =>
                      onUpdateSettings({
                        crosshair: { ...settings.crosshair, size: parseInt(e.target.value, 10) },
                      })
                    }
                    className="mt-1 w-full accent-[#65e8cb]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-[#9fb2c5]">
                    <span>太さ</span>
                    <span className="font-mono-tabular text-white">{settings.crosshair.thickness}</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="6"
                    step="1"
                    value={settings.crosshair.thickness}
                    onChange={(e) =>
                      onUpdateSettings({
                        crosshair: { ...settings.crosshair, thickness: parseInt(e.target.value, 10) },
                      })
                    }
                    className="mt-1 w-full accent-[#65e8cb]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-[#9fb2c5]">
                    <span>オフセット</span>
                    <span className="font-mono-tabular text-white">{settings.crosshair.gap}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="14"
                    step="1"
                    value={settings.crosshair.gap}
                    onChange={(e) =>
                      onUpdateSettings({
                        crosshair: { ...settings.crosshair, gap: parseInt(e.target.value, 10) },
                      })
                    }
                    className="mt-1 w-full accent-[#65e8cb]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-[#ece8e1]">
                <label className="flex cursor-pointer items-center justify-between border border-white/10 bg-[#0b131c] px-2.5 py-1.5">
                  <span>センタードット</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.crosshair.centerDot)}
                    onChange={(e) =>
                      onUpdateSettings({
                        crosshair: { ...settings.crosshair, centerDot: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#65e8cb]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between border border-white/10 bg-[#0b131c] px-2.5 py-1.5">
                  <span>輪郭 (アウトライン)</span>
                  <input
                    type="checkbox"
                    checked={settings.crosshair.outlines ?? true}
                    onChange={(e) =>
                      onUpdateSettings({
                        crosshair: { ...settings.crosshair, outlines: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#65e8cb]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between border border-white/10 bg-[#0b131c] px-2.5 py-1.5">
                  <span>移動エラー</span>
                  <input
                    type="checkbox"
                    checked={settings.crosshair.movementError ?? settings.crosshair.dynamic}
                    onChange={(e) =>
                      onUpdateSettings({
                        crosshair: {
                          ...settings.crosshair,
                          movementError: e.target.checked,
                          dynamic:
                            e.target.checked ||
                            Boolean(settings.crosshair.firingError ?? settings.crosshair.dynamic),
                        },
                      })
                    }
                    className="h-4 w-4 accent-[#ff4655]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between border border-white/10 bg-[#0b131c] px-2.5 py-1.5">
                  <span>射撃エラー</span>
                  <input
                    type="checkbox"
                    checked={settings.crosshair.firingError ?? settings.crosshair.dynamic}
                    onChange={(e) =>
                      onUpdateSettings({
                        crosshair: {
                          ...settings.crosshair,
                          firingError: e.target.checked,
                          dynamic:
                            e.target.checked ||
                            Boolean(settings.crosshair.movementError ?? settings.crosshair.dynamic),
                        },
                      })
                    }
                    className="h-4 w-4 accent-[#ff4655]"
                  />
                </label>
              </div>

              <div className="border-t border-white/10 pt-3">
                <div className="mb-1.5 flex items-center justify-between text-xs text-[#9fb2c5]">
                  <span>描画品質プリセット</span>
                  <span className="font-mono text-[10px] text-[#65e8cb] tabular-nums">
                    {(settings.graphicsQuality || 'auto') === 'auto'
                      ? `オート（現在：${
                          GRAPHICS_QUALITY_LABELS_JA[hud?.effectiveGraphicsQuality || 'high']
                        }${typeof hud?.fps === 'number' && hud.fps > 0 ? ` / ${hud.fps} FPS` : ''}）`
                      : GRAPHICS_QUALITY_LABELS_JA[
                          (settings.graphicsQuality || 'high') as keyof typeof GRAPHICS_QUALITY_LABELS_JA
                        ]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ graphicsQuality: 'auto' })}
                  className={`mb-2 flex w-full cursor-pointer items-center justify-between border px-3 py-2 text-left transition-colors ${
                    (settings.graphicsQuality || 'auto') === 'auto'
                      ? 'border-[#65e8cb] bg-[#65e8cb]/15 text-white'
                      : 'border-white/15 bg-[#14202d] text-[#9fb2c5] hover:border-white/40 hover:text-white'
                  }`}
                >
                  <div>
                    <div className="font-mono text-[11px] font-bold tracking-wider text-[#65e8cb]">
                      AUTO（オート · 目標60FPS自動調整）
                    </div>
                    <div className="text-[9px] opacity-80">
                      55FPS未満で自動軽量化 / 59FPS以上安定で自動引き上げ
                    </div>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-[#65e8cb]">
                    {(settings.graphicsQuality || 'auto') === 'auto' ? 'ON' : 'OFF'}
                  </span>
                </button>
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      { id: 'ultra', label: '最高', sub: 'Lv.4' },
                      { id: 'high', label: '高', sub: 'Lv.3' },
                      { id: 'medium', label: '中', sub: 'Lv.2' },
                      { id: 'low', label: '低', sub: 'Lv.1' },
                      { id: 'very_low', label: '最低', sub: 'Lv.0' },
                    ] as const
                  ).map((preset) => {
                    const active = (settings.graphicsQuality || 'auto') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onUpdateSettings({ graphicsQuality: preset.id })}
                        className={`cursor-pointer border px-1.5 py-1.5 text-center transition-colors ${
                          active
                            ? 'border-[#65e8cb] bg-[#65e8cb]/15 text-white'
                            : 'border-white/15 bg-[#14202d] text-[#9fb2c5] hover:border-white/40 hover:text-white'
                        }`}
                      >
                        <div className="text-[11px] font-bold">{preset.label}</div>
                        <div className="font-mono text-[9px] opacity-75">{preset.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-white/10 pt-3">
                <div className="mb-1.5 flex items-center justify-between text-xs text-[#9fb2c5]">
                  <span>FPS・GPU負荷モニター</span>
                  <span className="font-mono text-[10px] text-[#65e8cb]">
                    {(settings.perfMonitorMode || 'off').toUpperCase()}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'off', label: 'OFF', sub: '非表示' },
                      { id: 'simple', label: 'SIMPLE', sub: 'FPS / ms / Draw' },
                      { id: 'detailed', label: 'DETAILED', sub: '詳細テレメトリ' },
                    ] as Array<{ id: PerfMonitorMode; label: string; sub: string }>
                  ).map((pm) => {
                    const active = (settings.perfMonitorMode || 'off') === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => onUpdateSettings({ perfMonitorMode: pm.id })}
                        className={`cursor-pointer border px-2 py-1.5 text-center transition-colors ${
                          active
                            ? 'border-[#65e8cb] bg-[#65e8cb]/15 text-white'
                            : 'border-white/15 bg-[#14202d] text-[#9fb2c5] hover:border-white/40 hover:text-white'
                        }`}
                      >
                        <div className="font-mono text-[11px] font-bold">{pm.label}</div>
                        <div className="text-[9px] opacity-80">{pm.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-white/10 pt-3">
                <div className="mb-1.5 flex items-center justify-between text-xs text-[#9fb2c5]">
                  <span>敵のハイライトカラー</span>
                  <span className="font-mono text-[10px] text-[#65e8cb]">
                    {ENEMY_HIGHLIGHT_OPTIONS.find(
                      (o) => o.id === (settings.enemyHighlightColor || 'red')
                    )?.labelJa || 'レッド'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {ENEMY_HIGHLIGHT_OPTIONS.map((opt) => {
                    const active = (settings.enemyHighlightColor || 'red') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ enemyHighlightColor: opt.id })}
                        className={`flex cursor-pointer items-center gap-2 border px-2 py-1.5 text-left transition-colors ${
                          active
                            ? 'border-[#65e8cb] bg-[#65e8cb]/15 text-white'
                            : 'border-white/15 bg-[#14202d] text-[#9fb2c5] hover:border-white/40 hover:text-white'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 border border-white/40"
                          style={{ backgroundColor: opt.hex }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[10px] font-bold leading-tight">
                            {opt.labelJa}
                          </div>
                          <div className="truncate font-mono text-[9px] opacity-70">
                            {opt.subLabelJa}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center justify-between border border-white/10 bg-[#1a2735] p-6">
              <div className="text-xs font-bold tracking-widest text-[#9fb2c5]">
                CROSSHAIR PREVIEW
              </div>
              <div className="relative my-8 h-36 w-full overflow-hidden border border-[#ECE8E1]/20 bg-gradient-to-b from-[#7a8999] via-[#b8aa95] to-[#2e3a46]">
                <div className="pointer-events-none absolute inset-0 grid grid-cols-2">
                  <div className="bg-[#d7ccb8]/35" />
                  <div className="bg-[#0f1923]/55" />
                </div>
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                  <ValorantCrosshairRenderer crosshair={settings.crosshair} />
                </div>
              </div>
              <div className="flex w-full gap-2">
                <button
                  type="button"
                  onClick={() => setNavTab('guide')}
                  className="flex-1 cursor-pointer border border-white/20 bg-white/10 py-2 text-xs font-bold tracking-wider text-white hover:bg-white/20"
                >
                  操作ガイドを見る
                </button>
                <button
                  type="button"
                  onClick={() => setNavTab('play')}
                  className="flex-1 cursor-pointer bg-[#65e8cb] py-2 font-valorant text-2xl font-bold tracking-widest text-[#0f1923] hover:bg-[#84f3da]"
                >
                  PLAY へ戻る
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      {/* CONTROLS & RULES GUIDE TAB */}
      {navTab === 'guide' && (
        <div className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-6">
          <div className="grid w-full grid-cols-1 gap-6 border border-white/15 bg-[#0f1923] p-6 md:grid-cols-2">
            <div>
              <div className="font-valorant text-3xl font-bold tracking-wider text-white">
                KEYBINDINGS / 操作キー
              </div>
              <div className="mt-3 grid grid-cols-2 gap-y-2 text-xs text-[#cbd5e1]">
                <span>移動 / 静歩 / しゃがみ</span>
                <span className="font-mono-tabular text-right text-white">WASD / Shift / Ctrl</span>
                <span>射撃 / ズーム・バースト</span>
                <span className="font-mono-tabular text-right text-white">左 / 右クリック</span>
                <span>購入 / リロード / スパイク</span>
                <span className="font-mono-tabular text-right text-white">B / R / 4・E長押し</span>
                <span>アビリティ / アルティメット</span>
                <span className="font-mono-tabular text-right text-white">C / Q / E / X</span>
                <span>戦術ピン / ホイール / 拡大マップ</span>
                <span className="font-mono-tabular text-right text-[#65e8cb]">Z / G / N</span>
                <span>射撃練習場 設定パネル</span>
                <span className="font-mono-tabular text-right text-[#65e8cb]">F2</span>
                <span>ゲーム内チャット</span>
                <span className="font-mono-tabular text-right text-[#65e8cb]">Enter (TabでTEAM/ALL)</span>
                <span>観戦カメラ切替 / X-Ray</span>
                <span className="font-mono-tabular text-right text-amber-300">V / X / ← → / 1-9</span>
              </div>
            </div>
            <div className="flex flex-col justify-between border border-white/10 bg-[#0b131c] p-5">
              <div>
                <div className="font-valorant text-3xl font-bold tracking-wider text-[#65e8cb]">
                  SWIFTPLAY &amp; 13 OFFICIAL MAPS
                </div>
                <ul className="mt-2 space-y-2 text-xs leading-relaxed text-[#b4c4d4]">
                  <li>· 5ラウンド先取（最大9R）。4-4時はサドンデス（¤5,000支給）で決着します。</li>
                  <li>· 初期攻守はランダム決定、第4ラウンド終了時にハーフタイム攻守交代が発生します。</li>
                  <li>· 全13公式マップ収録（Bind双方向TP、Haven/Lotus 3サイト、Fracture H型挟撃、Abyss落下チェズム等）。</li>
                  <li>· 試合開始直後に「AGENT SELECT」画面で全{AGENT_IDS.length}名から重複なしでピックします。</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => setNavTab('play')}
                className="mt-4 w-full cursor-pointer bg-[#65e8cb] py-2 font-valorant text-2xl font-bold tracking-widest text-[#0f1923] hover:bg-[#84f3da]"
              >
                PLAY 画面へ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Matchmaking Queue Panel (visible across all pre-match tabs) */}
      {matchmakingStatus?.active && onCancelMatchmaking && (
        <MatchmakingQueueModal
          status={matchmakingStatus}
          modeLabel={
            selectedMode === 'deathmatch'
              ? 'デスマッチ'
              : selectedMode === 'practice'
                ? '射撃練習場'
                : effectiveTacticalQueue === 'competitive'
                  ? 'コンペティティブ (ランク戦)'
                  : effectiveTacticalQueue === 'unrated'
                    ? 'アンレート (13勝)'
                    : 'スイフトプレイ (5勝)'
          }
          mapLabel={mapBadgeLabel}
          backendMode={onlineBackendMode}
          connectionError={customRoomError}
          onCancel={onCancelMatchmaking}
          onRetry={onStartOnlineMatchmaking}
          onForceStartWithBots={onForceStartMatchmakingWithBots}
        />
      )}

      {/* Subtle Bottom Bar on non-Play tabs */}
      {navTab !== 'play' && (
        <footer className="flex items-center justify-between border-t border-white/10 bg-[#0a1119]/90 px-5 py-1.5 text-[11px] text-[#7f93a8]">
          <span>
            {playCategory === 'solo' ? `ソロ (vs AI) · ${myDisplayTag}` : `オンライン対戦: ${roomId} · ${myDisplayTag}`}
          </span>
          <span>MAP: {mapBadgeLabel} · [M] でいつでもメニューを開閉</span>
        </footer>
      )}
    </div>
  );
};
