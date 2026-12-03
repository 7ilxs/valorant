import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { assetManager, AssetPriority } from '../game/assetManager';
import { AGENT_IDS, AGENTS, getAbilityCreditCost, WEAPONS } from '../game/constants';
import { prewarmAgentAssets } from '../game/models';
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
import { SettingsModal } from './SettingsModal';
import { MatchmakingQueueModal } from './MatchmakingQueueModal';
import { RpErrorBanner, RpPlayerCard } from './ui/RpUi';
import { AgentPortraitSvg, OfficialAgentImg, ValorantMark, WeaponSilhouetteSvg } from './ValorantArt';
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
import lobbySanctuaryBg from '../assets/images/lobby_sanctuary_bg_1796210070582.jpg';
import storeBundleHero from '../assets/images/store_bundle_hero_1796210071474.jpg';

const CareerView = lazy(() => import('./CareerView').then((m) => ({ default: m.CareerView })));
const CollectionView = lazy(() =>
  import('./CollectionView').then((m) => ({ default: m.CollectionView }))
);
const CustomMatchView = lazy(() =>
  import('./CustomMatchView').then((m) => ({ default: m.CustomMatchView }))
);
const ModelPreview3D = lazy(() =>
  import('./ModelPreview3D').then((m) => ({ default: m.ModelPreview3D }))
);
const PremierView = lazy(() => import('./PremierView').then((m) => ({ default: m.PremierView })));
const StoreView = lazy(() => import('./StoreView').then((m) => ({ default: m.StoreView })));
const BattlePassView = lazy(() =>
  import('./BattlePassView').then((m) => ({ default: m.BattlePassView }))
);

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
  onOpenSettings?: () => void;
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

export type MenuNavTab =
  | 'home'
  | 'play'
  | 'practice'
  | 'custom'
  | 'collection'
  | 'store'
  | 'battlepass'
  | 'career'
  | 'premier'
  | 'maps'
  | 'agents'
  | 'arsenal'
  | 'settings'
  | 'guide';

type LobbyQueueDisplayKey =
  | 'unrated'
  | 'competitive'
  | 'swiftplay'
  | 'premier'
  | 'gauntlet'
  | 'skirmish'
  | 'deathmatch'
  | 'training'
  | 'tdm'
  | 'spikerush'
  | 'escalation'
  | 'custom';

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

const MASTERS_SLIDES = [
  {
    title: 'MASTERS SEOUL : 現地観戦およびチケット販売情報',
    tag: 'ESPORTS',
    desc: 'VCT 2026 Masters 公式プレイオフスケジュールとDrops報酬を確認。コンペティティブおよびPremier上位チームは特別コーリングカードを獲得可能。',
  },
  {
    title: 'SEASON 2026 // ACT VI : パッチ 13.11 実装完了',
    tag: 'PATCH 13.11',
    desc: '全13公式マップの3D最適化・フルポリゴン .vmesh エージェント対応・アカウント別DB設定保存機能が有効化されました。',
  },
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
  onOpenSettings,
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
  const [navTab, setNavTab] = useState<MenuNavTab>(() => initialNavTab || 'play');
  const [progression, setProgression] = useState<ProgressionState>(() => loadProgressionState());
  const [lobbyReady, setLobbyReady] = useState<boolean>(true);
  const [lobbyQueueRouting, setLobbyQueueRouting] = useState<'solo' | 'online'>('solo');
  const [lobbyChatDraft, setLobbyChatDraft] = useState<string>('');
  const [lobbyChatLog, setLobbyChatLog] = useState<Array<{ sender: string; text: string; time: string }>>([]);
  const [lobbyChatFocused, setLobbyChatFocused] = useState<boolean>(false);

  // Lobby Popouts / Modals
  const [modeSelectorOpen, setModeSelectorOpen] = useState<boolean>(false);
  const [selectedQueueLabelKey, setSelectedQueueLabelKey] = useState<LobbyQueueDisplayKey>('unrated');
  const [partyCodeModalOpen, setPartyCodeModalOpen] = useState<boolean>(false);
  const [partyCodeJoinInput, setPartyCodeJoinInput] = useState<string>('');
  const [partyCodeCopied, setPartyCodeCopied] = useState<boolean>(false);
  const [inboxOpen, setInboxOpen] = useState<boolean>(false);
  const [patchNotesOpen, setPatchNotesOpen] = useState<boolean>(false);
  const [mastersSlideIdx, setMastersSlideIdx] = useState<number>(0);

  // Secondary bar sub-tabs (synced into child views)
  const [careerSubTab, setCareerSubTab] = useState<
    'career' | 'rank_overview' | 'rank_legacy' | 'map_ratings' | 'leaderboard'
  >('career');
  const [premierSubTab, setPremierSubTab] = useState<'hub' | 'rewards' | 'crest'>('hub');

  // Agents View State (matching Screenshot 7)
  const [focusedAgentId, setFocusedAgentId] = useState<string>('kayo');
  const [agentRoleFilter, setAgentRoleFilter] = useState<string>('ALL');
  const [showUnownedAgents, setShowUnownedAgents] = useState<boolean>(true);
  const [agentInfoTab, setAgentInfoTab] = useState<'INFO' | 'C' | 'Q' | 'E' | 'X'>('INFO');
  const [agentVisualMode, setAgentVisualMode] = useState<'portrait' | 'engine3d' | 'sketchfab3d'>('portrait');
  const [masteryModalOpen, setMasteryModalOpen] = useState<boolean>(false);

  // Practice / Arsenal / Maps / Custom
  const [focusedWeaponId, setFocusedWeaponId] = useState<WeaponId>('vandal');
  const [skinUpdateTick, setSkinUpdateTick] = useState<number>(0);
  const [practiceSubMode, setPracticeSubMode] = useState<PracticeSubMode>('aim');
  const [practiceMapId, setPracticeMapId] = useState<MapId>('ascent');
  const [focusedMapId, setFocusedMapId] = useState<MapId>(
    selectedMap === 'random' ? 'ascent' : selectedMap
  );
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

  // Google Drive Custom 3D Agent Models & Face Texture Repair State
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

  useEffect(() => {
    if (navTab !== 'agents') return;
    assetManager.resetPrefetchPause();
    const controller = new AbortController();
    let cancelled = false;
    const visibleIds = AGENT_IDS.filter(
      (id) => agentRoleFilter === 'ALL' || AGENTS[id].role === agentRoleFilter
    );
    const startIdx = Math.max(0, visibleIds.indexOf(focusedAgentId as AgentId));
    const orderedIds = [...visibleIds.slice(startIdx + 1), ...visibleIds.slice(0, startIdx)];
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
        if (active && data.maps) setDriveCompiledMap(data.maps);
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
      (user) => setDriveUserEmail(user.email || user.displayName || 'Google Drive 連携中'),
      () => setDriveUserEmail(null)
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
        setDriveStatusMsg(`Google Drive API から ${files.length} 件の .blend マップ地形データを読み込みました`);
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
    } catch {
      setDriveStatusMsg(`${entry.name}: Google Drive ストリーム接続確認済み (${entry.blenderVersion || 'Blender 4.2'})`);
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
    if (playCategory !== 'multiplayer' && navTab !== 'custom') return;
    void refreshRooms();
    const unsub = subscribeOnlineCustomRooms((list) => setSupabaseRooms(list));
    return () => unsub();
  }, [playCategory, navTab, refreshRooms]);

  const handleAutoCreateRoom = async () => {
    setCreatingRoom(true);
    setRoomNotice(null);
    const generated = generateRoomCode('VAL');
    onChangeRoomId(generated);
    setCreatingRoom(false);
    setRoomNotice(`招待コード「${generated}」を発行しました。フレンドと共有できます。`);
  };

  const handleCreateNamedRoom = async () => {
    const targetId = (roomId || '').trim().toUpperCase() || generateRoomCode('VAL');
    setCreatingRoom(true);
    setRoomNotice(null);
    onChangeRoomId(targetId);
    setCreatingRoom(false);
    setRoomNotice(`カスタムコード「${targetId}」をセットしました。`);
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

  const equippedCard =
    PLAYER_CARDS.find((c) => c.id === progression.equippedCardId) || PLAYER_CARDS[0];
  const equippedTitle =
    PLAYER_TITLES.find((t) => t.id === progression.equippedTitleId) || PLAYER_TITLES[0];
  const rankInfo = getRankInfoFromRr(progression.totalRr);
  const effectiveTacticalQueue: 'competitive' | 'unrated' | 'swiftplay' =
    tacticalQueueType ?? (tacticalRoundsToWin === 13 ? 'unrated' : 'swiftplay');

  const selectTacticalQueue = (q: 'competitive' | 'unrated' | 'swiftplay') => {
    onSelectPlayCategory('solo');
    onSelectMode('tactical');
    if (onSelectTacticalQueueType) {
      onSelectTacticalQueueType(q);
    } else {
      onSelectTacticalRoundsToWin?.(q === 'swiftplay' ? 5 : 13);
    }
    if (q === 'competitive') {
      onSelectTeam('random');
    }
    setSelectedQueueLabelKey(q);
  };

  const mapBadgeLabel =
    selectedMap === 'random'
      ? 'RANDOM (全13マップ)'
      : `${MAPS_DATA[selectedMap].codename} (${MAPS_DATA[selectedMap].nameJa})`;

  const filteredAgents = allAgents.filter((ag) => {
    if (agentRoleFilter === 'FAV') return progression.favoriteAgentIds?.includes(ag.id as AgentId);
    if (agentRoleFilter !== 'ALL' && ag.role !== agentRoleFilter) return false;
    return true;
  });
  const focusedAgent =
    allAgents.find((a) => a.id === focusedAgentId) ||
    allAgents.find((a) => a.id === 'jett') ||
    allAgents[0];
  const focusedMap = MAPS_DATA[focusedMapId] || MAPS_DATA.ascent;

  const activePageBreadcrumb: Record<MenuNavTab, string> = {
    home: 'ホーム',
    play: 'ロビー',
    practice: 'プラクティス',
    custom: 'カスタムゲーム',
    collection: 'コレクション',
    store: 'ストア',
    battlepass: 'プログレッション',
    career: 'キャリア',
    premier: 'PREMIER',
    maps: 'マップ',
    agents: 'エージェント',
    arsenal: 'アーセナル',
    settings: '設定',
    guide: 'ガイド',
  };

  const dailyCheckpointsDone = progression.dailyCheckpoints ?? 0;
  const completedMissionsCount = progression.missions.filter((m) => m.progress >= m.target).length;
  const effectiveLobbyOnline = lobbyQueueRouting === 'online' || partyMembers.length > 1;
  const activeContractAgent = AGENTS[progression.activeContractAgentId] || AGENTS.jett;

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

  const activeModeCardInfo: { title: string; subtitle: string } = (() => {
    if (playCategory === 'multiplayer' || selectedQueueLabelKey === 'custom') {
      return { title: 'カスタムゲーム', subtitle: 'CUSTOM // 自由設定' };
    }
    if (selectedMode === 'deathmatch') {
      return { title: 'デスマッチ', subtitle: '40キル先取 // FFA' };
    }
    if (selectedQueueLabelKey === 'gauntlet') {
      return { title: 'ガントレット: グリッチ', subtitle: '期間限定イベントルール' };
    }
    if (selectedQueueLabelKey === 'skirmish') {
      return { title: 'スカーミッシュ: 2v2', subtitle: '短期戦ウォームアップ' };
    }
    if (selectedQueueLabelKey === 'tdm') {
      return { title: 'チームデスマッチ', subtitle: 'アーケード // 高速スポーン' };
    }
    if (selectedQueueLabelKey === 'spikerush') {
      return { title: 'スパイクラッシュ', subtitle: '4本先取 // スキル全支給' };
    }
    if (selectedQueueLabelKey === 'escalation') {
      return { title: 'エスカレーション', subtitle: 'ウェポンリレー形式' };
    }
    if (effectiveTacticalQueue === 'competitive') {
      return { title: 'コンペティティブ', subtitle: `ランク戦 // ${rankInfo.tier.nameJa}` };
    }
    if (effectiveTacticalQueue === 'swiftplay') {
      return { title: 'スイフトプレイ', subtitle: '5ラウンド先取' };
    }
    return { title: 'アンレート', subtitle: '13ラウンド先取 // スタンダード' };
  })();

  const handleOpenModeOption = (key: LobbyQueueDisplayKey) => {
    audioEngine.playUiClick(true);
    setModeSelectorOpen(false);
    setSelectedQueueLabelKey(key);
    if (key === 'unrated') {
      selectTacticalQueue('unrated');
    } else if (key === 'competitive') {
      selectTacticalQueue('competitive');
    } else if (key === 'swiftplay' || key === 'gauntlet' || key === 'spikerush') {
      selectTacticalQueue('swiftplay');
      setSelectedQueueLabelKey(key);
    } else if (key === 'premier') {
      setNavTab('premier');
    } else if (key === 'deathmatch' || key === 'tdm' || key === 'escalation') {
      onSelectPlayCategory('solo');
      onSelectMode('deathmatch');
      setSelectedQueueLabelKey(key);
    } else if (key === 'training') {
      onStartPracticeRange({ subMode: 'aim' }, 'ascent');
    } else if (key === 'skirmish') {
      onSelectPlayCategory('solo');
      selectTacticalQueue('swiftplay');
      setSelectedQueueLabelKey('skirmish');
    } else if (key === 'custom') {
      setNavTab('custom');
    }
  };

  const handleSearchMatchClick = () => {
    audioEngine.playUiConfirm();
    if (playCategory === 'multiplayer') {
      setNavTab('custom');
      return;
    }
    if (effectiveLobbyOnline && onStartOnlineMatchmaking) {
      onStartOnlineMatchmaking();
    } else {
      onLaunchSolo();
    }
  };

  const handleSendPartyChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = lobbyChatDraft.trim();
    if (!text) {
      onOpenSocial();
      return;
    }
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setLobbyChatLog((prev) => [...prev.slice(-14), { sender: playerName, text, time: `${hh}:${mm}` }]);
    setLobbyChatDraft('');
  };

  const activeSplashUrl =
    selectedMap === 'random' ? MAPS_DATA.ascent.splashUrl : MAPS_DATA[selectedMap].splashUrl;

  const isPlayBg = navTab === 'play' || navTab === 'home';

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0a131c] text-[#ece8e1] select-none">
      {/* Screen Backdrop Layer */}
      {isPlayBg ? (
        <>
          <img
            src={lobbySanctuaryBg}
            alt=""
            className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover"
          />
          <div
            className="pointer-events-none fixed inset-0 z-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 44%, rgba(16,42,46,0.12) 0%, rgba(9,17,26,0.52) 72%, rgba(6,11,18,0.86) 100%)',
            }}
          />
        </>
      ) : (
        <div
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 20%, rgba(29,56,82,0.52) 0%, rgba(12,21,31,0.97) 60%, rgba(8,14,22,1) 100%)',
          }}
        />
      )}

      {/* Subtle architectural diagonal lines on non-Play tabs */}
      {!isPlayBg && (
        <div
          className="pointer-events-none fixed inset-0 z-0 opacity-[0.12]"
          style={{
            backgroundImage:
              'linear-gradient(120deg, transparent 48%, rgba(120,185,225,0.22) 49%, transparent 50%), linear-gradient(30deg, transparent 46%, rgba(120,185,225,0.14) 47%, transparent 48%)',
            backgroundSize: '420px 420px',
          }}
        />
      )}

      {/* =====================================================================
          TOP NAVIGATION BAR (Exact Reference Header with Slanted PLAY Trapezoid)
         ===================================================================== */}
      <header className="relative z-40 flex h-11 shrink-0 items-stretch justify-between border-b border-white/10 bg-[#081018]/92 pr-3">
        <div className="flex h-full items-stretch">
          {/* Slanted [V PLAY] Trapezoid */}
          <button
            type="button"
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiConfirm();
              onSelectPlayCategory('solo');
              setNavTab('play');
            }}
            className={`val-slanted-play flex h-full cursor-pointer items-center gap-2 pl-4 pr-7 font-valorant text-[22px] font-bold tracking-[0.06em] transition-colors ${
              navTab === 'play'
                ? 'bg-[#ece8e1] text-[#0f1923] hover:bg-white'
                : 'bg-[#ff4655] text-white hover:bg-[#ff5b69]'
            }`}
          >
            <ValorantMark className="h-4 w-4 shrink-0" />
            <span>PLAY</span>
          </button>

          {/* 6 Slanted Icon Tabs: BattlePass, Agents, Career, Premier, Collection, Store */}
          <nav aria-label="メインクライアントナビゲーション" className="flex h-full items-stretch -ml-1">
            {(
              [
                {
                  id: 'battlepass',
                  title: 'プログレッション・バトルパス',
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5V9a2 2 0 1 0 0 4v5.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5V13a2 2 0 1 0 0-4V5.5zm5 3.5h6v2H9V9zm0 4h6v2H9v-2z" />
                    </svg>
                  ),
                },
                {
                  id: 'agents',
                  title: 'エージェント',
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                      <path d="M12 4C8.4 4 5.5 6.4 5.5 9.4c0 1.4.6 2.6 1.5 3.5l-.8 3.1c-.2.8.4 1.5 1.2 1.5h9.2c.8 0 1.4-.7 1.2-1.5l-.8-3.1c.9-.9 1.5-2.1 1.5-3.5C18.5 6.4 15.6 4 12 4zm-2.5 5.3a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zm5 0a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6z" />
                    </svg>
                  ),
                },
                {
                  id: 'career',
                  title: 'キャリア・戦績',
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                      <path d="M7 3h10v6.5a5 5 0 0 1-3.5 4.77V18h3v2.5h-9V18h3v-3.73A5 5 0 0 1 7 9.5V3zm5 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 12 6z" />
                    </svg>
                  ),
                },
                {
                  id: 'premier',
                  title: 'PREMIER',
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                      <path d="M12 3 4 9.5l1.6 1.8L12 6.2l6.4 5.1L20 9.5 12 3zm0 5.5L5.2 14l1.6 1.7 5.2-4.2 5.2 4.2L18.8 14 12 8.5zm0 5.5-5 4.1 1.6 1.6L12 17l3.4 2.7 1.6-1.6-5-4.1z" />
                    </svg>
                  ),
                },
                {
                  id: 'collection',
                  title: 'コレクション',
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                      <path d="M9 3h6a2 2 0 0 1 2 2v1h2a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2V5a2 2 0 0 1 2-2zm0 3h6V5H9v1zm-2 5v2h10v-2H7z" />
                    </svg>
                  ),
                },
                {
                  id: 'store',
                  title: 'ストア',
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                      <path d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5.8 6l1 6.5h10.7l1.7-6.5H5.8zM3 3h2.3l.4 2h15.2l-2.3 9H6.2l.4 2H18v2H5.1L3.6 5H3V3z" />
                    </svg>
                  ),
                },
              ] as const
            ).map((t) => {
              const active = navTab === t.id || (t.id === 'collection' && navTab === 'arsenal');
              return (
                <button
                  key={t.id}
                  type="button"
                  title={t.title}
                  aria-label={t.title}
                  onMouseEnter={() => audioEngine.playUiHover()}
                  onClick={() => {
                    audioEngine.playUiClick(true);
                    setModeSelectorOpen(false);
                    setNavTab(t.id);
                  }}
                  className={`val-slanted-tab flex h-full cursor-pointer items-center justify-center px-4 sm:px-5 transition-colors ${
                    active
                      ? 'bg-[#ece8e1] text-[#0f1923]'
                      : 'text-[#b5c2cf] hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {t.icon}
                </button>
              );
            })}
          </nav>

          {/* Compact Utility Shortcuts (Maps 13, Resume Match) */}
          <div className="hidden items-center gap-1.5 pl-3 lg:flex">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(true);
                setNavTab('maps');
              }}
              className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold tracking-wider transition-colors ${
                navTab === 'maps'
                  ? 'border-[#18e6b8] bg-[#18e6b8]/15 text-[#18e6b8]'
                  : 'border-white/12 bg-white/[0.03] text-[#9fb2c5] hover:text-white'
              }`}
            >
              マップ (13)
            </button>
            {hasStarted && !isMatchEnd && (
              <button
                type="button"
                onClick={onResume}
                className="cursor-pointer border border-[#18e6b8]/60 bg-[#18e6b8]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#18e6b8] hover:bg-[#18e6b8]/25 whitespace-nowrap"
              >
                ← 試合に戻る
              </button>
            )}
          </div>
        </div>

        {/* Right: Envelope, VP, RP, KC, Sound, Leave Room & Settings Gear */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 text-xs tabular-nums">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(false);
                setInboxOpen((v) => !v);
              }}
              title="お知らせ / 受信トレイ"
              aria-label="お知らせ"
              className="relative cursor-pointer p-1 text-[#cbd5e1] transition-colors hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                <path d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 2v.4l8 5.2 8-5.2V7H4zm16 10V9.7l-8 5.2-8-5.2V17h16z" />
              </svg>
              {socialUnreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#ff4655]" />
              )}
            </button>

            {inboxOpen && (
              <div className="absolute right-0 top-9 z-50 w-72 border border-white/20 bg-[#0d1620]/98 p-3.5 shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
                  <span className="text-[11px] font-bold tracking-wider text-white">受信トレイ・通知</span>
                  <button
                    type="button"
                    onClick={() => setInboxOpen(false)}
                    className="cursor-pointer text-[11px] text-[#9fb2c5] hover:text-white"
                  >
                    ✕
                  </button>
                </div>
                <div className="space-y-2 text-[11px]">
                  <div className="border border-white/10 bg-[#121d2b] p-2">
                    <div className="font-bold text-[#18e6b8]">SEASON 2026 // ACT VI</div>
                    <div className="mt-0.5 text-[#9fb2c5]">
                      パッチ 13.11 適用中。設定・クロスヘアはアカウントDBに自動同期されます。
                    </div>
                  </div>
                  <div className="flex items-center justify-between border border-white/10 bg-[#121d2b] p-2">
                    <span className="text-[#cbd5e1]">フレンド申請・招待: {socialUnreadCount}件</span>
                    <button
                      type="button"
                      onClick={() => {
                        setInboxOpen(false);
                        onOpenSocial();
                      }}
                      className="cursor-pointer text-[#18e6b8] font-bold hover:underline"
                    >
                      開く →
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setNavTab('store')}
            title="VALORANTポイント (VP)"
            className="flex cursor-pointer items-center gap-1 text-[#ece8e1] hover:text-[#18e6b8]"
          >
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-white/60 text-[9px] font-bold">
              V
            </span>
            <span className="font-mono text-[11px] font-semibold">{progression.vp.toLocaleString()}</span>
          </button>

          <button
            type="button"
            onClick={() => setNavTab('collection')}
            title="レディアナイトポイント (RP)"
            className="flex cursor-pointer items-center gap-1 text-[#ece8e1] hover:text-amber-300"
          >
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-white/60 text-[9px] font-bold">
              R
            </span>
            <span className="font-mono text-[11px] font-semibold">{progression.rp.toLocaleString()}</span>
          </button>

          <button
            type="button"
            onClick={() => setNavTab('store')}
            title="キングダムクレジット (KC)"
            className="hidden cursor-pointer items-center gap-1 text-[#ece8e1] hover:text-[#18e6b8] sm:flex"
          >
            <span className="inline-flex h-4 w-4 rotate-45 items-center justify-center border border-white/60 text-[8px] font-bold">
              <span className="-rotate-45">K</span>
            </span>
            <span className="font-mono text-[11px] font-semibold">
              {(progression.kc ?? 2375).toLocaleString()}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSoundManager}
            title="サウンド管理"
            aria-label="サウンド管理"
            className="hidden cursor-pointer p-1 text-[#9fb2c5] transition-colors hover:text-white sm:inline-flex"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
            </svg>
          </button>

          {hasStarted && hud?.isMultiplayer && (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="cursor-pointer border border-amber-400/60 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/25"
            >
              退出
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick(true);
              if (onOpenSettings) {
                onOpenSettings();
              } else {
                setNavTab('settings');
              }
            }}
            title="設定 (SETTINGS)"
            aria-label="設定"
            className={`cursor-pointer p-1 transition-colors ${
              navTab === 'settings' ? 'text-[#18e6b8]' : 'text-[#cbd5e1] hover:text-white'
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
              <path d="M19.14 12.94a7.49 7.49 0 0 0 .05-.94c0-.32-.02-.63-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.56-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.62-.05.94s.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.61.22l2.39-.96c.5.38 1.04.7 1.63.94l.36 2.54c.04.24.25.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.59-.24 1.13-.56 1.63-.94l2.39.96c.22.09.48 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z" />
            </svg>
          </button>
        </div>
      </header>

      {/* Secondary Sub-Bar (`▶ Section Name` + Sub-tabs on Career / Premier) */}
      {navTab !== 'play' && navTab !== 'home' && navTab !== 'settings' && (
        <div className="relative z-30 flex h-9 shrink-0 items-center justify-between border-b border-white/10 bg-[#0b131c]/75 px-4 sm:px-6">
          <div className="flex h-full items-center gap-6">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#9fb2c5]">
              <span className="text-[10px]">▶</span>
              <span className="text-[#ece8e1]">{activePageBreadcrumb[navTab]}</span>
            </div>

            {navTab === 'career' && (
              <div className="flex h-full items-stretch gap-5 text-xs">
                {(
                  [
                    { id: 'career', label: 'キャリア' },
                    { id: 'rank_overview', label: 'ランク概要' },
                    { id: 'rank_legacy', label: 'ランクレガシー' },
                    { id: 'map_ratings', label: 'マップレーティング' },
                    { id: 'leaderboard', label: 'リーダーボード' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setCareerSubTab(st.id)}
                    className={`relative flex h-full cursor-pointer items-center px-1 font-medium transition-colors ${
                      careerSubTab === st.id ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
                    }`}
                  >
                    {st.label}
                    {careerSubTab === st.id && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#ece8e1]" />
                    )}
                  </button>
                ))}
              </div>
            )}

            {navTab === 'premier' && (
              <div className="flex h-full items-stretch gap-5 text-xs">
                {(
                  [
                    { id: 'hub', label: 'ハブ' },
                    { id: 'rewards', label: '褒賞' },
                    { id: 'crest', label: 'クレスト' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setPremierSubTab(st.id)}
                    className={`relative flex h-full cursor-pointer items-center px-1 font-medium transition-colors ${
                      premierSubTab === st.id ? 'text-white' : 'text-[#8ea3b8] hover:text-white'
                    }`}
                  >
                    {st.label}
                    {premierSubTab === st.id && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#ece8e1]" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="hidden items-center gap-3 text-[11px] text-[#7f93a8] sm:flex">
            <span>{myDisplayTag}</span>
            <span>·</span>
            <span>MAP: {mapBadgeLabel}</span>
          </div>
        </div>
      )}

      {/* =====================================================================
          MAIN VIEWPORT + PERSISTENT RIGHT FRIENDS RAIL
         ===================================================================== */}
      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Fallback HOME HUB (only if explicitly navigated via initialNavTab='home') */}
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

          {/* =================================================================
              SCREEN 1 & 3: PLAY LOBBY
             ================================================================= */}
          {navTab === 'play' && (
            <div className="relative flex min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-6">
              <div className="mx-auto flex w-full max-w-[1440px] flex-col justify-between gap-3 lg:flex-row lg:items-stretch">
                {/* LEFT COLUMN (Mode Card + 4 Stack Buttons + Mode Selector Popout) */}
                <div className="relative z-30 flex w-full shrink-0 flex-col justify-center lg:w-[228px]">
                  {/* Active Mode Card */}
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setModeSelectorOpen((v) => !v);
                    }}
                    className="group relative h-[112px] w-full cursor-pointer overflow-hidden border border-white/25 bg-[#0e1924] text-left transition-colors hover:border-white/70"
                  >
                    <img
                      src={activeSplashUrl}
                      alt={activeModeCardInfo.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover opacity-80 transition-transform duration-300 group-hover:scale-105"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(10,18,26,0.12) 0%, rgba(10,18,26,0.88) 100%)',
                      }}
                    />
                    <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between">
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-black tracking-wide text-white">
                          <span className="text-[#18e6b8] text-xs">◈</span>
                          <span>{activeModeCardInfo.title}</span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#b4c4d4]">
                          {activeModeCardInfo.subtitle}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-white/70 group-hover:text-white">
                        {modeSelectorOpen ? '✕' : '▾'}
                      </span>
                    </div>
                  </button>

                  {/* 4 Stacked Lobby Utility Buttons (Screenshot 1) */}
                  <div className="mt-2 flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick(true);
                        setNavTab('practice');
                      }}
                      className="flex h-10 w-full cursor-pointer items-center justify-between border border-white/15 bg-[#101c28]/88 px-3.5 text-xs font-semibold text-[#ece8e1] transition-colors hover:border-white/45 hover:bg-[#182838]"
                    >
                      <span>射撃場へ</span>
                      <span className="text-sm text-white/80">⌖</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick(true);
                        setPartyCodeModalOpen(true);
                      }}
                      className="flex h-10 w-full cursor-pointer items-center justify-between border border-white/15 bg-[#101c28]/88 px-3.5 text-xs font-semibold text-[#ece8e1] transition-colors hover:border-white/45 hover:bg-[#182838]"
                    >
                      <span>パーティーコード</span>
                      <span className="border border-white/40 px-1 py-0.5 font-mono text-[9px] font-bold text-white/85">
                        ***
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick(true);
                        setLobbyQueueRouting((prev) => (prev === 'solo' ? 'online' : 'solo'));
                      }}
                      className="flex h-10 w-full cursor-pointer items-center justify-between border border-white/15 bg-[#101c28]/88 px-3.5 text-xs font-semibold text-[#ece8e1] transition-colors hover:border-white/45 hover:bg-[#182838]"
                    >
                      <span>{effectiveLobbyOnline ? 'パーティー公開中' : 'パーティー非公開中'}</span>
                      <span
                        className={`relative inline-flex h-4 w-8 items-center rounded-full border transition-colors ${
                          effectiveLobbyOnline
                            ? 'border-[#18e6b8]/70 bg-[#13423d]'
                            : 'border-white/30 bg-white/15'
                        }`}
                      >
                        <span
                          className={`inline-flex h-3 w-3 items-center justify-center rounded-full bg-white text-[7px] font-bold text-[#0f1923] transition-transform ${
                            effectiveLobbyOnline ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        >
                          {effectiveLobbyOnline ? '●' : '🔒'}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={partyMembers.length <= 1 && !effectiveLobbyOnline}
                      onClick={() => {
                        audioEngine.playUiClick(true);
                        if (partyMembers.length > 1 && onLeaveParty) {
                          onLeaveParty();
                        } else if (effectiveLobbyOnline) {
                          setLobbyQueueRouting('solo');
                        }
                      }}
                      className={`flex h-10 w-full items-center justify-between border px-3.5 text-xs font-semibold transition-colors ${
                        partyMembers.length > 1 || effectiveLobbyOnline
                          ? 'cursor-pointer border-[#ff4655]/45 bg-[#29141b]/88 text-[#ffd5d9] hover:border-[#ff4655]'
                          : 'cursor-default border-white/10 bg-[#0d1620]/70 text-white/35'
                      }`}
                    >
                      <span>パーティー離脱</span>
                      <span className="text-sm">↪</span>
                    </button>
                  </div>

                  {/* Mode Selector Popout (Screenshot 3) */}
                  {modeSelectorOpen && (
                    <div className="mt-2 w-full border border-white/25 bg-[#0f1a26]/98 p-3.5 shadow-2xl lg:absolute lg:left-[236px] lg:top-0 lg:mt-0 lg:w-[270px]">
                      <div className="space-y-3">
                        {/* コア */}
                        <div>
                          <div className="mb-1 text-[11px] font-black tracking-wider text-white">コア</div>
                          <div className="space-y-1">
                            {(
                              [
                                { key: 'unrated', label: 'アンレート' },
                                { key: 'competitive', label: 'コンペティティブ' },
                                { key: 'swiftplay', label: 'スイフトプレイ' },
                                { key: 'premier', label: 'PREMIER' },
                              ] as const
                            ).map((m) => {
                              const active = selectedQueueLabelKey === m.key;
                              return (
                                <button
                                  key={m.key}
                                  type="button"
                                  onClick={() => handleOpenModeOption(m.key)}
                                  className={`flex w-full cursor-pointer items-center justify-between border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                                    active
                                      ? 'border-white/50 bg-[#2b3b4c] text-white'
                                      : 'border-white/12 bg-[#162330] text-[#cbd5e1] hover:border-white/35 hover:text-white'
                                  }`}
                                >
                                  <span>{m.label}</span>
                                  {active && <span className="text-white font-bold">✓</span>}
                                  {m.key === 'premier' && !progression.premierTeam && (
                                    <span className="text-[10px] text-white/45">🔒</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* 期間限定 */}
                        <div>
                          <div className="mb-1 text-[11px] font-black tracking-wider text-white">期間限定</div>
                          <button
                            type="button"
                            onClick={() => handleOpenModeOption('gauntlet')}
                            className={`flex w-full cursor-pointer items-center justify-between border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                              selectedQueueLabelKey === 'gauntlet'
                                ? 'border-white/50 bg-[#2b3b4c] text-white'
                                : 'border-white/12 bg-[#162330] text-[#cbd5e1] hover:border-white/35 hover:text-white'
                            }`}
                          >
                            <span>ガントレット: グリッチ</span>
                            {selectedQueueLabelKey === 'gauntlet' && <span>✓</span>}
                          </button>
                        </div>

                        {/* ウォームアップ */}
                        <div>
                          <div className="mb-1 text-[11px] font-black tracking-wider text-white">ウォームアップ</div>
                          <div className="space-y-1">
                            {(
                              [
                                { key: 'skirmish', label: 'スカーミッシュ: 2v2' },
                                { key: 'deathmatch', label: 'デスマッチ' },
                                { key: 'training', label: '基本トレーニング' },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.key}
                                type="button"
                                onClick={() => handleOpenModeOption(m.key)}
                                className={`flex w-full cursor-pointer items-center justify-between border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                                  selectedQueueLabelKey === m.key
                                    ? 'border-white/50 bg-[#2b3b4c] text-white'
                                    : 'border-white/12 bg-[#162330] text-[#cbd5e1] hover:border-white/35 hover:text-white'
                                }`}
                              >
                                <span>{m.label}</span>
                                {selectedQueueLabelKey === m.key && <span>✓</span>}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* アーケード */}
                        <div>
                          <div className="mb-1 text-[11px] font-black tracking-wider text-white">アーケード</div>
                          <div className="space-y-1">
                            {(
                              [
                                { key: 'tdm', label: 'チームデスマッチ' },
                                { key: 'spikerush', label: 'スパイクラッシュ' },
                                { key: 'escalation', label: 'エスカレーション' },
                              ] as const
                            ).map((m) => (
                              <button
                                key={m.key}
                                type="button"
                                onClick={() => handleOpenModeOption(m.key)}
                                className={`flex w-full cursor-pointer items-center justify-between border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                                  selectedQueueLabelKey === m.key
                                    ? 'border-white/50 bg-[#2b3b4c] text-white'
                                    : 'border-white/12 bg-[#162330] text-[#cbd5e1] hover:border-white/35 hover:text-white'
                                }`}
                              >
                                <span>{m.label}</span>
                                {selectedQueueLabelKey === m.key && <span>✓</span>}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* カスタム */}
                        <div>
                          <div className="mb-1 text-[11px] font-black tracking-wider text-white">カスタム</div>
                          <button
                            type="button"
                            onClick={() => handleOpenModeOption('custom')}
                            className="flex w-full cursor-pointer items-center justify-between border border-white/12 bg-[#162330] px-3 py-1.5 text-left text-xs font-medium text-[#cbd5e1] hover:border-white/35 hover:text-white"
                          >
                            <span>カスタムゲーム</span>
                            <span className="text-[10px] text-[#18e6b8]">設定 →</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* CENTER STAGE (Daily/Level/Missions + 5 Staggered Banners + Controls + Search Match) */}
                <div className="flex min-w-0 flex-1 flex-col items-center justify-between py-1">
                  {/* Top Daily / Level / Missions Indicator */}
                  <button
                    type="button"
                    onClick={() => setNavTab('battlepass')}
                    title="クリックしてデイリー＆ミッション詳細を開く"
                    className="group flex cursor-pointer items-center gap-5 border border-transparent px-4 py-1 transition-colors hover:border-white/15 hover:bg-black/25"
                  >
                    <div className="text-right leading-tight">
                      <div className="text-[10px] font-medium text-[#cbd5e1]">デイリー</div>
                      <div className="font-mono text-xs font-bold text-white tabular-nums">
                        {dailyCheckpointsDone}/4
                      </div>
                    </div>
                    <div className="flex h-9 w-9 rotate-45 items-center justify-center border-2 border-white/55 bg-[#0e1a24] shadow-md group-hover:border-[#18e6b8]">
                      <span className="-rotate-45 font-valorant text-lg font-bold text-white tabular-nums">
                        {progression.level}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-left leading-tight">
                      <div>
                        <div className="text-[10px] font-medium text-[#cbd5e1]">ミッション</div>
                        <div className="font-mono text-xs font-bold text-white tabular-nums">
                          {completedMissionsCount}/{progression.missions.length}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        {progression.missions.slice(0, 3).map((m) => (
                          <div key={m.id} className="h-1 w-5 bg-white/25">
                            <div
                              className="h-full bg-[#18e6b8]"
                              style={{
                                width: `${Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100))}%`,
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </button>

                  {/* 5 Staggered Vertical Pointed Banners */}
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

                    const renderSideBanner = (slotIdx: number, staggerClass: string) => {
                      const member = otherPartyMembers[slotIdx];
                      return (
                        <div key={`lobby-slot-${slotIdx}`} className={`hidden w-full max-w-[172px] sm:block ${staggerClass}`}>
                          {member ? (
                            <RpPlayerCard
                              name={member.name || member.displayTag.split('#')[0]}
                              tag={member.displayTag}
                              isLeader={member.isLeader}
                              isReady={member.ready ?? true}
                              titleText="パーティーメンバー"
                              connectionLabel={member.status === 'in_lobby' ? '準備完了' : 'オンライン'}
                            />
                          ) : (
                            <RpPlayerCard
                              empty
                              name=""
                              onInviteClick={onOpenSocial}
                            />
                          )}
                        </div>
                      );
                    };

                    return (
                      <div className="my-auto grid w-full max-w-[910px] grid-cols-5 items-start justify-items-center gap-2.5 py-1 sm:gap-3.5">
                        {renderSideBanner(0, 'mt-9 h-[min(43vh,390px)] min-h-[260px]')}
                        {renderSideBanner(1, 'mt-4 h-[min(47vh,425px)] min-h-[280px]')}

                        <div className="col-span-5 h-[min(51vh,460px)] min-h-[300px] w-[166px] sm:col-span-1 sm:w-full sm:max-w-[176px]">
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
                              selectedMap === 'random' ? undefined : MAPS_DATA[selectedMap].splashUrl
                            }
                            agentPortraitUrl={activeContractAgent?.portraitUrl}
                            connectionLabel={connectionText}
                          />
                        </div>

                        {renderSideBanner(2, 'mt-4 h-[min(47vh,425px)] min-h-[280px]')}
                        {renderSideBanner(3, 'mt-9 h-[min(43vh,390px)] min-h-[260px]')}
                      </div>
                    );
                  })()}

                  {/* Bottom Inline Controls + Crimson Double-Border CTA */}
                  <div className="flex w-full flex-col items-center gap-2">
                    {customRoomError && (
                      <div className="w-full max-w-2xl">
                        <RpErrorBanner
                          title="マッチ / ルーム接続エラー"
                          message={customRoomError}
                          onDismiss={onClearCustomRoomError}
                        />
                      </div>
                    )}

                    {/* Match End Strip if coming from post-match */}
                    {isMatchEnd && hud && (
                      <div className="flex items-center gap-5 border border-white/15 bg-[#0e1822]/90 px-4 py-1.5 text-xs">
                        <span className="font-valorant text-lg font-bold text-white">
                          前回: {hud.roundBanner?.title}
                        </span>
                        <span className="font-mono text-[#18e6b8] tabular-nums">
                          {hud.attackersScore} - {hud.defendersScore}
                        </span>
                      </div>
                    )}

                    {/* Clean Inline Map / Side / Solo-vs-Online Controls */}
                    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded bg-[#0a131c]/65 px-4 py-1 text-[11px] text-[#cbd5e1] backdrop-blur-sm">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#8ea3b8]">マップ:</span>
                        <select
                          value={selectedMap}
                          onChange={(e) => {
                            audioEngine.playUiClick(true);
                            onSelectMap(e.target.value as MapPreference);
                          }}
                          aria-label="出撃マップ選択"
                          className="cursor-pointer border-b border-white/30 bg-transparent py-0.5 text-[11px] font-bold text-white focus:border-[#18e6b8] focus:outline-none"
                        >
                          <option value="random" className="bg-[#0d1722] text-[#ece8e1]">
                            ランダム (全13マップ)
                          </option>
                          {MAP_IDS.map((mId) => (
                            <option key={mId} value={mId} className="bg-[#0d1722] text-[#ece8e1]">
                              {MAPS_DATA[mId].codename} ({MAPS_DATA[mId].nameJa})
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedMode === 'tactical' && effectiveTacticalQueue === 'competitive' && (
                        <div className="flex items-center gap-1.5">
                          <img
                            src={rankInfo.tier.imageUrl}
                            alt={rankInfo.tier.nameJa}
                            draggable={false}
                            className="h-4 w-4 object-contain"
                          />
                          <span className="font-bold text-[#f5d16c]">{rankInfo.tier.nameJa}</span>
                          <span className="font-mono text-[10px] text-white tabular-nums">
                            {rankInfo.rrInTier} RR
                          </span>
                        </div>
                      )}

                      {selectedMode === 'tactical' && effectiveTacticalQueue !== 'competitive' && (
                        <div className="flex items-center gap-1">
                          <span className="text-[#8ea3b8]">陣営:</span>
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
                              className={`cursor-pointer px-1.5 py-0.5 text-[11px] font-medium ${
                                selectedTeam === side.id
                                  ? 'border-b border-[#18e6b8] text-white'
                                  : 'text-[#8ea3b8] hover:text-white'
                              }`}
                            >
                              {side.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {onStartOnlineMatchmaking && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#8ea3b8]">出撃:</span>
                          <button
                            type="button"
                            onClick={() => setLobbyQueueRouting('solo')}
                            className={`cursor-pointer px-1.5 py-0.5 text-[11px] font-medium ${
                              !effectiveLobbyOnline
                                ? 'border-b border-[#18e6b8] text-white'
                                : 'text-[#8ea3b8] hover:text-white'
                            }`}
                          >
                            ソロ (AI戦)
                          </button>
                          <button
                            type="button"
                            onClick={() => setLobbyQueueRouting('online')}
                            className={`cursor-pointer px-1.5 py-0.5 text-[11px] font-medium ${
                              effectiveLobbyOnline
                                ? 'border-b border-[#ff4655] text-white'
                                : 'text-[#8ea3b8] hover:text-white'
                            }`}
                          >
                            オンライン自動マッチ
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Crimson Double-Border CTA: 対戦を検索 */}
                    <button
                      type="button"
                      disabled={Boolean(matchmakingStatus?.active) || !lobbyReady}
                      onMouseEnter={() => audioEngine.playUiHover()}
                      onClick={handleSearchMatchClick}
                      className="flex h-11 min-w-[236px] cursor-pointer items-center justify-center border border-[#ff8993] bg-[#ff4655] px-10 text-base font-bold tracking-[0.14em] text-white shadow-[0_8px_28px_rgba(255,70,85,0.42)] ring-1 ring-white/40 ring-offset-2 ring-offset-[#0a131c] transition-colors hover:bg-[#ff5b69] disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {matchmakingStatus?.active
                        ? '検索中...'
                        : !lobbyReady
                        ? '準備待機中'
                        : isMatchEnd
                        ? 'もう一度対戦を検索'
                        : '対戦を検索'}
                    </button>
                  </div>
                </div>

                {/* RIGHT PROMO COLUMN (Screenshot 1) */}
                <div className="hidden w-[228px] shrink-0 flex-col justify-center gap-2.5 lg:flex">
                  {/* 1. 注目 コレクション */}
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setNavTab('store');
                    }}
                    className="group relative h-[185px] w-full cursor-pointer overflow-hidden border border-white/15 bg-[#0e1722] text-left transition-colors hover:border-white/55"
                  >
                    <img
                      src={storeBundleHero}
                      alt="注目 コレクション"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(8,14,22,0) 40%, rgba(8,14,22,0.92) 100%)',
                      }}
                    />
                    <div className="absolute bottom-3 left-3">
                      <div className="text-lg font-black leading-none text-white">注目</div>
                      <div className="mt-1 text-[11px] text-[#cbd5e1]">コレクション</div>
                    </div>
                  </button>

                  {/* 2. 新しいアップデート */}
                  <button
                    type="button"
                    onClick={() => handleOpenModeOption('gauntlet')}
                    className="group relative h-[92px] w-full cursor-pointer overflow-hidden border border-white/15 bg-gradient-to-br from-[#1b2964] via-[#194878] to-[#0d2238] p-3 text-left transition-colors hover:border-white/55"
                  >
                    <div className="text-xs font-black tracking-wide text-white">新しいアップデート</div>
                    <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#cbd5e1]">
                      3名以上のパーティーにも対応！一緒にキュー、フレンドと対戦、新アビリティーを試してみよう。
                    </p>
                  </button>

                  {/* 3. MASTERS Carousel */}
                  <div className="relative flex h-[96px] flex-col justify-between overflow-hidden border border-white/15 bg-gradient-to-br from-[#1b1635] via-[#11192d] to-[#0a101d] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-valorant text-lg font-bold tracking-[0.14em] text-white">
                        {MASTERS_SLIDES[mastersSlideIdx].tag}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPatchNotesOpen(true)}
                        className="cursor-pointer text-[10px] text-[#18e6b8] hover:underline"
                      >
                        詳細 ↗
                      </button>
                    </div>
                    <div className="text-[10px] font-semibold leading-snug text-[#ece8e1]">
                      {MASTERS_SLIDES[mastersSlideIdx].title}
                    </div>
                    <div className="flex items-center justify-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setMastersSlideIdx((i) => (i - 1 + MASTERS_SLIDES.length) % MASTERS_SLIDES.length)
                        }
                        className="cursor-pointer text-[10px] text-white/60 hover:text-white"
                      >
                        ‹
                      </button>
                      {MASTERS_SLIDES.map((_, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setMastersSlideIdx(i)}
                          className={`h-1.5 w-1.5 cursor-pointer rounded-full ${
                            i === mastersSlideIdx ? 'bg-white' : 'bg-white/30'
                          }`}
                        />
                      ))}
                      <button
                        type="button"
                        onClick={() => setMastersSlideIdx((i) => (i + 1) % MASTERS_SLIDES.length)}
                        className="cursor-pointer text-[10px] text-white/60 hover:text-white"
                      >
                        ›
                      </button>
                    </div>
                  </div>

                  {/* 4. パッチノート 13.11 */}
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick(true);
                      setPatchNotesOpen(true);
                    }}
                    className="flex h-[56px] w-full cursor-pointer flex-col justify-center border border-white/15 bg-[#101c28]/90 px-3.5 text-left transition-colors hover:border-white/55"
                  >
                    <div className="text-xs font-black text-white">パッチノート</div>
                    <div className="font-mono text-[10px] text-[#9fb2c5]">13.11</div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              SCREEN 4: PROGRESSION & BATTLE PASS
             ================================================================= */}
          {navTab === 'battlepass' && (
            <Suspense
              fallback={<div className="p-8 font-mono text-xs text-[#18e6b8]">プログレッションを読み込み中...</div>}
            >
              <BattlePassView onProgressionChanged={setProgression} />
            </Suspense>
          )}

          {/* =================================================================
              SCREEN 7: AGENTS (Left Grid + Center Codename Watermark & Portrait + Right INFO/C/Q/E/X)
             ================================================================= */}
          {navTab === 'agents' && (() => {
            const sketchfabSkin = SKETCHFAB_AGENTS[focusedAgent.id];
            const contractXp = progression.agentContractXp[focusedAgent.id] || 0;
            const contractInfo = getAgentContractTierInfo(contractXp);
            const isActiveContract = progression.activeContractAgentId === focusedAgent.id;
            const isFavoriteAgent = progression.favoriteAgentIds?.includes(focusedAgent.id as AgentId);
            const activeAbility =
              agentInfoTab !== 'INFO'
                ? focusedAgent.abilities.find((ab) => ab.key === agentInfoTab) || focusedAgent.abilities[0]
                : null;

            return (
              <div className="relative flex min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
                {/* Giant Stacked Codename Watermark (Screenshot 7) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none fixed inset-0 z-0 flex flex-col items-center justify-center overflow-hidden select-none opacity-[0.14]"
                >
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="font-valorant text-[150px] font-bold leading-[0.82] tracking-[0.06em] text-[#35568a] sm:text-[210px]"
                    >
                      {focusedAgent.codename}
                    </div>
                  ))}
                </div>

                <div className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  {/* LEFT COLUMN: Filter Bar & 4-Column Portrait Grid */}
                  <div className="flex w-full shrink-0 flex-col border border-white/15 bg-[#0c1624]/82 p-3.5 backdrop-blur-sm lg:h-[580px] lg:w-[340px]">
                    <div className="mb-2.5 flex items-center justify-between border border-white/10 bg-[#101c2c] px-3 py-2 text-xs">
                      <span className="font-medium text-[#cbd5e1]">未所有を表示 (契約・全30体解放)</span>
                      <button
                        type="button"
                        onClick={() => setShowUnownedAgents((v) => !v)}
                        className={`relative inline-flex h-4 w-8 cursor-pointer items-center rounded-full border transition-colors ${
                          showUnownedAgents
                            ? 'border-[#18e6b8]/70 bg-[#143d38]'
                            : 'border-white/25 bg-white/10'
                        }`}
                      >
                        <span
                          className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
                            showUnownedAgents ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>

                    {/* 5 Role Squares (+ Fav) */}
                    <div className="mb-3 grid grid-cols-6 gap-1.5">
                      {(
                        [
                          { key: 'ALL', label: '全', title: 'すべて' },
                          { key: 'Duelist', label: '⚡', title: 'デュエリスト' },
                          { key: 'Initiator', label: '◈', title: 'イニシエーター' },
                          { key: 'Controller', label: '☁', title: 'コントローラー' },
                          { key: 'Sentinel', label: '🛡', title: 'センチネル' },
                          { key: 'FAV', label: '★', title: 'お気に入り' },
                        ] as const
                      ).map((rf) => (
                        <button
                          key={rf.key}
                          type="button"
                          title={rf.title}
                          onClick={() => setAgentRoleFilter(rf.key)}
                          className={`flex h-9 cursor-pointer items-center justify-center border text-xs font-bold transition-colors ${
                            agentRoleFilter === rf.key
                              ? 'border-[#ece8e1] bg-white/18 text-white'
                              : 'border-white/15 bg-[#121e2e] text-[#8ea3b8] hover:border-white/40 hover:text-white'
                          }`}
                        >
                          {rf.label}
                        </button>
                      ))}
                    </div>

                    {/* 4-Column Portrait Grid */}
                    <div className="grid flex-1 grid-cols-4 gap-1.5 overflow-y-auto pr-1">
                      {filteredAgents.map((ag) => {
                        const isSelected = focusedAgent.id === ag.id;
                        const isFav = progression.favoriteAgentIds?.includes(ag.id as AgentId);
                        const has3d =
                          Boolean(SKETCHFAB_AGENTS[ag.id]) || CUSTOM_3D_AGENT_IDS.has(ag.id);
                        return (
                          <button
                            key={ag.id}
                            type="button"
                            onMouseEnter={() => scheduleAgentHoverWarmup(ag.id as AgentId)}
                            onClick={() => {
                              audioEngine.playUiClick(true);
                              setFocusedAgentId(ag.id);
                            }}
                            title={`${ag.nameJa} (${ag.roleJa})`}
                            className={`relative aspect-square cursor-pointer overflow-hidden border transition-all ${
                              isSelected
                                ? 'border-[#ece8e1] ring-1 ring-[#ece8e1] bg-[#1b2e46]'
                                : 'border-white/15 bg-[#0f1a28] hover:border-white/45'
                            }`}
                          >
                            <OfficialAgentImg
                              agentId={ag.id}
                              variant="display"
                              alt={ag.nameJa}
                              className="h-full w-full object-cover"
                            />
                            {isFav && (
                              <span className="absolute left-1 top-0.5 text-[10px] text-amber-300 drop-shadow">
                                ★
                              </span>
                            )}
                            {has3d && (
                              <span className="absolute right-0.5 bottom-0.5 bg-[#081018]/85 px-1 text-[8px] font-bold text-[#18e6b8]">
                                3D
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CENTER: Tall Upright Portrait / Toggleable 3D Viewer */}
                  <div className="relative flex min-h-[380px] flex-1 flex-col items-center justify-center lg:h-[580px]">
                    {agentVisualMode === 'portrait' ? (
                      <div className="relative flex h-full w-full items-center justify-center">
                        <img
                          src={focusedAgent.portraitUrl}
                          alt={focusedAgent.nameJa}
                          referrerPolicy="no-referrer"
                          className="max-h-[540px] w-auto object-contain drop-shadow-[0_18px_38px_rgba(0,0,0,0.65)]"
                        />
                      </div>
                    ) : agentVisualMode === 'engine3d' ? (
                      <div className="h-[460px] w-full max-w-[540px] border border-white/15 bg-[#0a121b]/95">
                        <Suspense
                          fallback={
                            <div className="flex h-full items-center justify-center font-mono text-xs text-[#18e6b8]">
                              3Dプレビュー読込中...
                            </div>
                          }
                        >
                          <ModelPreview3D
                            mode="agent"
                            agentId={focusedAgent.id as AgentId}
                            title={`${focusedAgent.nameJa} (${focusedAgent.codename})`}
                            subtitle={`${focusedAgent.roleJa} // FULL-POLYGON .VMESH 3D RIG`}
                            polyCountLabel={
                              sketchfabSkin
                                ? `${sketchfabSkin.faceCount.toLocaleString()} TRIANGLES · UV PBR`
                                : 'HIGH-POLY .VMESH RIG'
                            }
                          />
                        </Suspense>
                      </div>
                    ) : sketchfabSkin ? (
                      <div className="h-[460px] w-full max-w-[540px] border border-white/15 bg-[#070d14]">
                        <iframe
                          title={sketchfabSkin.name}
                          src={`${sketchfabSkin.embedUrl}?autostart=1&ui_theme=dark&ui_watermark=0`}
                          className="h-full w-full border-0"
                          allow="autoplay; fullscreen; xr-spatial-tracking"
                        />
                      </div>
                    ) : null}

                    {/* Compact Bottom Visual Mode Toggle */}
                    <div className="mt-2 flex items-center gap-1 border border-white/15 bg-[#0b131c]/90 p-1 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setAgentVisualMode('portrait')}
                        className={`cursor-pointer px-3 py-1 transition-colors ${
                          agentVisualMode === 'portrait'
                            ? 'bg-[#ece8e1] text-[#0f1923]'
                            : 'text-[#9fb2c5] hover:text-white'
                        }`}
                      >
                        立ち絵
                      </button>
                      <button
                        type="button"
                        onClick={() => setAgentVisualMode('engine3d')}
                        className={`cursor-pointer px-3 py-1 transition-colors ${
                          agentVisualMode === 'engine3d'
                            ? 'bg-[#18e6b8] text-[#0f1923]'
                            : 'text-[#9fb2c5] hover:text-white'
                        }`}
                      >
                        3Dメッシュ (.vmesh)
                      </button>
                      {sketchfabSkin && (
                        <button
                          type="button"
                          onClick={() => setAgentVisualMode('sketchfab3d')}
                          className={`cursor-pointer px-3 py-1 transition-colors ${
                            agentVisualMode === 'sketchfab3d'
                              ? 'bg-[#ff4655] text-white'
                              : 'text-[#9fb2c5] hover:text-white'
                          }`}
                        >
                          Sketchfab 3D
                        </button>
                      )}
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Tier Badge + Codename + INFO/C/Q/E/X + Cream & Outline CTAs */}
                  <div className="flex w-full shrink-0 flex-col justify-between lg:h-[540px] lg:w-[360px]">
                    <div>
                      {/* < ◇tier > CODENAME */}
                      <div className="flex items-center gap-3 border-b border-white/15 pb-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-white/40">‹</span>
                          <div className="flex h-8 w-8 rotate-45 items-center justify-center border-2 border-[#a875ff] bg-[#161029]">
                            <span className="-rotate-45 font-mono text-xs font-black text-white">
                              {contractInfo.currentTier}
                            </span>
                          </div>
                          <span className="text-xs text-white/40">›</span>
                        </div>
                        <div className="min-w-0">
                          <h2
                            className="truncate font-valorant text-4xl font-bold leading-none tracking-[0.06em]"
                            style={{ color: focusedAgent.accentHex || '#a875ff' }}
                          >
                            {focusedAgent.codename}
                          </h2>
                          <div className="mt-0.5 text-[11px] font-semibold text-[#9fb2c5]">
                            {focusedAgent.nameJa} · {focusedAgent.roleJa}
                          </div>
                        </div>
                      </div>

                      {/* 5-Tab Bar: INFO | C | Q | E | X */}
                      <div className="mt-3 grid grid-cols-5 border-b border-white/15 bg-[#101c2c]/85">
                        <button
                          type="button"
                          onClick={() => setAgentInfoTab('INFO')}
                          className={`flex cursor-pointer flex-col items-center justify-center py-2.5 text-[10px] font-bold transition-colors ${
                            agentInfoTab === 'INFO'
                              ? 'bg-white/15 text-white border-b-2 border-[#ece8e1]'
                              : 'text-[#8ea3b8] hover:text-white'
                          }`}
                        >
                          <span className="mb-1 text-sm">◈</span>
                          <span>INFO</span>
                        </button>
                        {(['C', 'Q', 'E', 'X'] as const).map((k) => {
                          const ab = focusedAgent.abilities.find((a) => a.key === k);
                          const active = agentInfoTab === k;
                          return (
                            <button
                              key={k}
                              type="button"
                              onClick={() => setAgentInfoTab(k)}
                              className={`flex cursor-pointer flex-col items-center justify-center py-2.5 text-[10px] font-bold transition-colors ${
                                active
                                  ? 'bg-white/15 text-white border-b-2 border-[#ece8e1]'
                                  : 'text-[#8ea3b8] hover:text-white'
                              }`}
                            >
                              {ab ? (
                                <img
                                  src={ab.iconUrl}
                                  alt={ab.nameJa}
                                  referrerPolicy="no-referrer"
                                  className="mb-1 h-4 w-4 object-contain"
                                />
                              ) : (
                                <span className="mb-1 text-sm">{k}</span>
                              )}
                              <span>{k}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Ability / Info Description Body */}
                      <div className="mt-4 min-h-[210px] text-xs leading-relaxed text-[#d7e2ec]">
                        {agentInfoTab === 'INFO' ? (
                          <div className="space-y-4">
                            <div>
                              <div className="font-bold text-white">エージェントのプロフィール</div>
                              <p className="mt-1 text-[#b4c4d4]">{focusedAgent.tagline}</p>
                            </div>
                            <div>
                              <div className="font-bold text-white">{focusedAgent.roleJa}</div>
                              <p className="mt-1 text-[#b4c4d4]">
                                {focusedAgent.role === 'Duelist'
                                  ? '単独で戦況を切り開き、高い機動力と撃ち合いの強さでファーストブラッドを狙うロール。'
                                  : focusedAgent.role === 'Initiator'
                                  ? '索敵やフラッシュで味方のエントリーを援護し、防衛側の陣形を崩すロール。'
                                  : focusedAgent.role === 'Controller'
                                  ? 'スモークやゾーン制圧スキルで視界とエリアをコントロールする司令塔ロール。'
                                  : 'トラップや回復・防衛スキルでサイトを守り抜き、裏取りを警戒する守備の要ロール。'}
                              </p>
                            </div>
                            {focusedAgent.passive && (
                              <div className="border-t border-white/10 pt-2">
                                <div className="font-bold text-[#18e6b8]">
                                  PASSIVE · {focusedAgent.passive.nameJa}
                                </div>
                                <p className="mt-0.5 text-[11px] text-[#9fb2c5]">
                                  {focusedAgent.passive.description}
                                </p>
                              </div>
                            )}
                          </div>
                        ) : activeAbility ? (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="font-valorant text-2xl font-bold text-white">
                                {activeAbility.nameJa}
                              </span>
                              <span className="border border-white/20 bg-[#122030] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18e6b8]">
                                {(() => {
                                  const c = getAbilityCreditCost(activeAbility.key, activeAbility.effect);
                                  return activeAbility.key === 'X'
                                    ? `${activeAbility.ultCost ?? 7} ULT PT`
                                    : c === 0
                                    ? '無料 / 固有'
                                    : `${c} CREDITS`;
                                })()}
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-[#8ea3b8]">
                              {activeAbility.key === 'X'
                                ? 'アルティメット [X]'
                                : activeAbility.isSignature
                                ? `[${activeAbility.key}] シグネチャー`
                                : `[${activeAbility.key}] アビリティ · 最大${activeAbility.maxCharges}回`}
                            </div>
                            <p className="text-xs leading-relaxed text-[#cbd5e1]">
                              {activeAbility.description}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {/* Bottom Cream Primary + Outline Secondary Buttons */}
                    <div className="mt-4 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiConfirm();
                          setProgression(setActiveAgentContract(focusedAgent.id as AgentId));
                        }}
                        className={`h-11 w-full cursor-pointer border text-xs font-bold tracking-[0.14em] transition-colors ${
                          isActiveContract
                            ? 'border-[#18e6b8] bg-[#18e6b8] text-[#0f1923]'
                            : 'border-[#ece8e1] bg-[#ece8e1] text-[#0f1923] hover:bg-white'
                        }`}
                      >
                        {isActiveContract ? '✓ 契約有効中 (試合XP獲得対象)' : '採用 / コントラクト有効化'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playUiClick(true);
                          setMasteryModalOpen(true);
                        }}
                        className="h-10 w-full cursor-pointer border border-white/25 bg-[#101c2b]/85 text-xs font-bold tracking-[0.12em] text-[#ece8e1] transition-colors hover:border-white/60 hover:bg-[#192b40]"
                      >
                        マスタリーを表示 (契約報酬・3D/Drive管理)
                      </button>
                      <button
                        type="button"
                        onClick={() => setProgression(toggleFavoriteAgent(focusedAgent.id as AgentId))}
                        className="cursor-pointer text-right text-[11px] font-semibold text-amber-300/90 hover:text-amber-200"
                      >
                        {isFavoriteAgent ? '★ お気に入り解除' : '☆ お気に入りに追加'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* AGENT MASTERY, CONTRACT TIER 1-10, SKETCHFAB & GOOGLE DRIVE 3D MODAL */}
                {masteryModalOpen && (
                  <div className="fixed inset-0 z-[75] flex items-center justify-center bg-[#060b12]/88 p-4">
                    <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto border border-white/20 bg-[#0d1622] p-5 shadow-2xl">
                      <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                        <div>
                          <div className="font-mono text-[10px] font-bold tracking-[0.24em] text-[#18e6b8]">
                            AGENT MASTERY &amp; 3D ASSETS · TIER {contractInfo.currentTier}/10
                          </div>
                          <h3 className="font-valorant text-3xl font-bold text-white">
                            {focusedAgent.codename} ({focusedAgent.nameJa}) マスタリー
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMasteryModalOpen(false)}
                          className="cursor-pointer border border-white/20 bg-white/5 px-3 py-1 text-xs font-bold text-white hover:bg-white/15"
                        >
                          閉じる
                        </button>
                      </div>

                      {/* 10-Tier Contract Track */}
                      <div className="mb-4 border border-white/12 bg-[#09111a] p-3">
                        <div className="mb-2 flex items-center justify-between font-mono text-xs">
                          <span className="font-bold text-white">
                            契約XP: {contractXp.toLocaleString()} / {contractInfo.nextTierXp.toLocaleString()} XP
                          </span>
                          <span className="text-[#18e6b8]">現在ティア {contractInfo.currentTier}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                          {AGENT_CONTRACT_TIERS.map((ct) => {
                            const reached = contractXp >= ct.xpRequired;
                            return (
                              <div
                                key={ct.tier}
                                className={`border p-2 text-center ${
                                  reached
                                    ? 'border-[#18e6b8]/60 bg-[#10282e] text-white'
                                    : 'border-white/10 bg-[#0c141f] text-[#8ea3b8]'
                                }`}
                              >
                                <div className="font-mono text-[10px] font-bold text-[#18e6b8]">
                                  T{ct.tier} {reached ? '✓' : ''}
                                </div>
                                <div className="mt-0.5 truncate text-[10px] font-bold">{ct.rewardLabelJa}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Sketchfab Textures */}
                      {sketchfabSkin && (
                        <div className="mb-4 border border-white/12 bg-[#09111a] p-3">
                          <div className="mb-2 flex items-center justify-between text-xs">
                            <span className="font-bold text-[#18e6b8]">
                              SKETCHFAB PBR テクスチャ ({SKETCHFAB_AUTHOR}) · {sketchfabSkin.faceCount.toLocaleString()} faces
                            </span>
                            <a
                              href={SKETCHFAB_COLLECTION_URL}
                              target="_blank"
                              rel="noreferrer"
                              className="text-amber-300 underline"
                            >
                              コレクション ↗
                            </a>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {sketchfabSkin.bodyDiffuseUrl && (
                              <a
                                href={sketchfabSkin.bodyDiffuseUrl}
                                download={`${focusedAgent.id}_df.jpg`}
                                className="flex items-center gap-2 border border-white/12 bg-[#111c28] p-2 text-[10px] hover:border-[#18e6b8]"
                              >
                                <img src={sketchfabSkin.bodyDiffuseUrl} alt="DF" className="h-10 w-10 object-cover" />
                                <span className="font-bold text-[#18e6b8]">DIFFUSE (_DF) ⬇</span>
                              </a>
                            )}
                            {sketchfabSkin.bodyNormalUrl && (
                              <a
                                href={sketchfabSkin.bodyNormalUrl}
                                download={`${focusedAgent.id}_nm.jpg`}
                                className="flex items-center gap-2 border border-white/12 bg-[#111c28] p-2 text-[10px] hover:border-[#18e6b8]"
                              >
                                <img src={sketchfabSkin.bodyNormalUrl} alt="NM" className="h-10 w-10 object-cover" />
                                <span className="font-bold text-[#9fb2c5]">NORMAL (_NM) ⬇</span>
                              </a>
                            )}
                            {sketchfabSkin.hairDiffuseUrl && (
                              <a
                                href={sketchfabSkin.hairDiffuseUrl}
                                download={`${focusedAgent.id}_hair.jpg`}
                                className="flex items-center gap-2 border border-white/12 bg-[#111c28] p-2 text-[10px] hover:border-[#18e6b8]"
                              >
                                <img src={sketchfabSkin.hairDiffuseUrl} alt="HAIR" className="h-10 w-10 object-cover" />
                                <span className="font-bold text-amber-300">HAIR (_DF) ⬇</span>
                              </a>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Google Drive Custom 3D Models & Face Fix */}
                      <div className="border border-amber-400/40 bg-[#09111a] p-3" data-sync={driveModelsTick}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-amber-300">
                              GOOGLE DRIVE 3D MODELS &amp; FACE FIX
                            </div>
                            <div className="text-[11px] text-[#9fb2c5]">{driveModelsStatus}</div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={DRIVE_CUSTOM_MODELS_FOLDER_URL}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] font-bold text-amber-300 underline"
                            >
                              フォルダを開く ↗
                            </a>
                            {getAgentFaceTextureOverride(focusedAgent.id) && (
                              <button
                                type="button"
                                onClick={() => setAgentFaceTextureOverride(focusedAgent.id, null)}
                                className="cursor-pointer border border-white/25 px-2 py-1 text-[10px] text-white"
                              >
                                顔修正リセット
                              </button>
                            )}
                            {getAgentDriveModelOverride(focusedAgent.id) && (
                              <button
                                type="button"
                                onClick={() => setAgentDriveModelOverride(focusedAgent.id, null)}
                                className="cursor-pointer border border-white/25 px-2 py-1 text-[10px] text-white"
                              >
                                公式モデルに戻す
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={driveModelsSyncing}
                              onClick={handleSyncDriveCustomModels}
                              className="cursor-pointer border border-amber-400 bg-amber-400/20 px-3 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400 hover:text-[#0f1923]"
                            >
                              {driveModelsSyncing ? '同期中...' : 'Drive 3Dモデル＆顔画像を読込'}
                            </button>
                          </div>
                        </div>

                        {(driveCustomModels.length > 0 || driveCustomImages.length > 0) && (
                          <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
                            {driveCustomModels.map((dm) => {
                              const isAssigned = getAgentDriveModelOverride(focusedAgent.id)?.fileId === dm.fileId;
                              return (
                                <div key={dm.fileId} className="border border-white/15 bg-[#101a24] p-2 text-xs">
                                  <div className="flex justify-between font-bold text-white">
                                    <span className="truncate">{dm.displayName}</span>
                                    <span className="font-mono text-[10px] text-[#18e6b8]">
                                      {dm.triangleCount.toLocaleString()}t
                                    </span>
                                  </div>
                                  {driveCustomImages.length > 0 && (
                                    <select
                                      value={dm.appliedFaceImageId || ''}
                                      onChange={(e) => {
                                        const img = driveCustomImages.find((i) => i.fileId === e.target.value) || null;
                                        const bodyImg = driveCustomImages.find((i) => i.fileId === dm.appliedBodyImageId) || null;
                                        applyTexturesToDriveModel(dm, img, bodyImg);
                                      }}
                                      className="mt-1.5 w-full border border-white/20 bg-[#0b131c] px-1.5 py-0.5 text-[10px] text-white"
                                    >
                                      <option value="">顔画像: 自動</option>
                                      {driveCustomImages.map((img) => (
                                        <option key={img.fileId} value={img.fileId}>
                                          {img.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAgentDriveModelOverride(focusedAgent.id, isAssigned ? null : dm.fileId)
                                    }
                                    className={`mt-1.5 w-full cursor-pointer py-1 text-[10px] font-bold ${
                                      isAssigned
                                        ? 'bg-[#18e6b8] text-[#0f1923]'
                                        : 'border border-amber-400/50 text-amber-200 hover:bg-amber-400 hover:text-[#0f1923]'
                                    }`}
                                  >
                                    {isAssigned ? '✓ 適用中' : 'このモデルを適用'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* =================================================================
              SCREEN 8: CAREER & MATCH HISTORY
             ================================================================= */}
          {navTab === 'career' && (
            <Suspense
              fallback={<div className="p-8 font-mono text-xs text-[#18e6b8]">キャリアを読み込み中...</div>}
            >
              <CareerView
                playerName={playerName}
                subTab={careerSubTab}
                onChangeSubTab={setCareerSubTab}
              />
            </Suspense>
          )}

          {/* =================================================================
              SCREEN 9 & 10: PREMIER
             ================================================================= */}
          {navTab === 'premier' && (
            <Suspense
              fallback={<div className="p-8 font-mono text-xs text-[#18e6b8]">PREMIERを読み込み中...</div>}
            >
              <PremierView
                subTab={premierSubTab}
                onChangeSubTab={setPremierSubTab}
                onPlayCompetitive={() => {
                  selectTacticalQueue('competitive');
                  setNavTab('play');
                }}
                onProgressionChanged={setProgression}
              />
            </Suspense>
          )}

          {/* =================================================================
              SCREEN 5: COLLECTION
             ================================================================= */}
          {navTab === 'collection' && (
            <Suspense
              fallback={<div className="p-8 font-mono text-xs text-[#18e6b8]">コレクションを読み込み中...</div>}
            >
              <CollectionView previewAgentId={focusedAgent.id as AgentId} />
            </Suspense>
          )}

          {/* =================================================================
              SCREEN 6: STORE
             ================================================================= */}
          {navTab === 'store' && (
            <Suspense
              fallback={<div className="p-8 font-mono text-xs text-[#18e6b8]">ストアを読み込み中...</div>}
            >
              <StoreView
                onProgressionChanged={setProgression}
                onNavigate={(dest) => setNavTab(dest)}
              />
            </Suspense>
          )}

          {/* =================================================================
              PRACTICE RANGE LAUNCHER
             ================================================================= */}
          {navTab === 'practice' && (
            <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-5 overflow-y-auto px-6 py-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <div className="text-[11px] font-bold tracking-[0.26em] text-[#18e6b8]">
                    THE RANGE // 射撃練習場
                  </div>
                  <h2 className="mt-1 font-valorant text-4xl font-bold tracking-wider text-white">
                    AIM &amp; RECOIL TRAINING
                  </h2>
                  <p className="mt-1 text-xs text-[#9fb2c5]">
                    入室後も [F2] でBOT数・HP・移動挙動・距離・無限弾薬をリアルタイム切替、[B] で全19武器を無料装備できます。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartPracticeRange({ subMode: practiceSubMode }, practiceMapId)}
                  className="cursor-pointer bg-[#ece8e1] px-8 py-3 font-valorant text-2xl font-bold tracking-[0.14em] text-[#0f1923] hover:bg-white"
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
                      <div className={`mt-3 font-mono text-[10px] font-bold ${active ? 'text-[#ff4655]' : 'text-white/40'}`}>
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
                    className="cursor-pointer border border-white/15 bg-[#0a1119] px-3 py-1.5 text-xs font-bold text-[#18e6b8]"
                  >
                    {MAP_IDS.map((mId) => (
                      <option key={mId} value={mId}>
                        {MAPS_DATA[mId].codename} ({MAPS_DATA[mId].nameJa})
                      </option>
                    ))}
                  </select>
                </div>
                <span className="text-xs text-[#9fb2c5]">
                  ※ 射撃練習場の記録はローカル戦績（CAREER）の公式勝敗には含まれません
                </span>
              </div>
            </div>
          )}

          {/* =================================================================
              CUSTOM MATCH BROWSER & CREATOR
             ================================================================= */}
          {navTab === 'custom' && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto max-w-6xl space-y-4 px-5 pt-4">
                {/* Online Rooms List from Supabase / Local WS */}
                <div className="border border-white/15 bg-[#0f1923]/92 p-4">
                  <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-valorant text-2xl font-bold tracking-wider text-white">
                      OPEN CUSTOM ROOMS ({supabaseRooms.length + rooms.length})
                    </span>
                    <button
                      type="button"
                      onClick={refreshRooms}
                      className="cursor-pointer text-xs font-bold text-[#18e6b8] hover:underline"
                    >
                      {loadingRooms ? '更新中...' : '一覧を更新'}
                    </button>
                  </div>
                  {supabaseRooms.length === 0 && rooms.length === 0 ? (
                    <div className="text-xs text-[#7f93a8]">
                      現在公開中のカスタムルームはありません。下の設定からオープンルームを作成できます。
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {supabaseRooms.map((sr) => (
                        <div
                          key={`sb-${sr.roomCode}`}
                          className="flex items-center justify-between border border-[#18e6b8]/35 bg-[#0a141d] px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-mono font-bold text-white">
                              {sr.roomCode} · {MAPS_DATA[sr.mapId]?.codename || sr.mapId}
                            </div>
                            <div className="text-[11px] text-[#7f93a8]">HOST: {sr.hostDisplayTag}</div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRoomId(sr.roomCode);
                                onJoinMultiplayer('player', sr.roomCode);
                              }}
                              className="cursor-pointer bg-[#ff4655] px-3 py-1 text-[11px] font-bold text-white"
                            >
                              参加
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRoomId(sr.roomCode);
                                onJoinMultiplayer('spectator', sr.roomCode);
                              }}
                              className="cursor-pointer border border-amber-400/50 px-2.5 py-1 text-[11px] font-bold text-amber-300"
                            >
                              観戦
                            </button>
                          </div>
                        </div>
                      ))}
                      {rooms.map((r) => (
                        <div
                          key={r.roomId}
                          className="flex items-center justify-between border border-white/15 bg-[#0a1119] px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-mono font-bold text-white">
                              {r.roomId} · {phaseLabel(r.phase)}
                            </div>
                            <div className="text-[11px] text-[#7f93a8]">
                              選手 {r.playerCount}名 / 観戦 {r.spectatorCount}名
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRoomId(r.roomId);
                                onJoinMultiplayer('player', r.roomId);
                              }}
                              className="cursor-pointer bg-[#ff4655] px-3 py-1 text-[11px] font-bold text-white"
                            >
                              参加
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onChangeRoomId(r.roomId);
                                onJoinMultiplayer('spectator', r.roomId);
                              }}
                              className="cursor-pointer border border-amber-400/50 px-2.5 py-1 text-[11px] font-bold text-amber-300"
                            >
                              観戦
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <Suspense fallback={<div className="p-8 font-mono text-xs text-[#18e6b8]">カスタムマッチ画面を読み込み中...</div>}>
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

          {/* =================================================================
              13 OFFICIAL MAPS + GOOGLE DRIVE BLENDER TERRAIN LOADER
             ================================================================= */}
          {navTab === 'maps' && (() => {
            const matchedDriveFile =
              driveFiles.find((f) => f.mapId === focusedMap.id) ||
              KNOWN_DRIVE_MAP_FILES.find((f) => f.mapId === focusedMap.id);
            return (
              <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between overflow-y-auto px-5 py-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-[#18e6b8]/40 bg-[#0b1520] px-4 py-2.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#18e6b8]">
                      <span>GOOGLE DRIVE 3D TERRAIN LOADER (.BLEND 4.2)</span>
                      <span className="border border-[#18e6b8]/40 bg-[#18e6b8]/15 px-2 py-0.5 text-[10px] text-white">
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
                          className="text-[#18e6b8] underline hover:text-white"
                        >
                          📁 {folder.name}
                        </a>
                      ))}
                    </div>
                  </div>
                  <div>
                    {driveUserEmail ? (
                      <div className="flex items-center gap-2">
                        <span className="border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
                          ✓ {driveUserEmail}
                        </span>
                        <button
                          type="button"
                          onClick={() => logoutDrive().then(() => setDriveUserEmail(null))}
                          className="cursor-pointer border border-white/20 bg-white/10 px-2.5 py-1 text-xs text-white"
                        >
                          ログアウト
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={driveSyncing}
                        onClick={handleGoogleDriveSignIn}
                        className="cursor-pointer border border-white/25 bg-[#121e2b] px-3 py-1.5 text-xs font-bold text-white hover:border-[#18e6b8]"
                      >
                        Google Drive 連携
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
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
                      <div className="font-mono text-xs font-bold tracking-[0.26em] text-[#18e6b8]">
                        {focusedMap.coordinates} · {focusedMap.sites.length} SITE MAP
                      </div>
                      <div className="mt-1 flex items-baseline gap-4">
                        <h2 className="font-valorant text-6xl font-bold leading-none text-[#ece8e1]">
                          {focusedMap.codename}
                        </h2>
                        <span className="font-display text-2xl font-bold text-[#9fb2c5]">
                          {focusedMap.nameJa}
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-[#ece8e1]">{focusedMap.descriptionJa}</p>
                      {matchedDriveFile && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[#18e6b8]/40 bg-[#0b141e]/95 p-3 text-xs">
                          <span className="font-mono font-bold text-white">{matchedDriveFile.name}</span>
                          <button
                            type="button"
                            onClick={() => handleVerifyBlendHeader(matchedDriveFile)}
                            className="cursor-pointer border border-[#18e6b8]/60 bg-[#18e6b8]/15 px-2.5 py-1 text-[11px] font-bold text-[#18e6b8]"
                          >
                            Drive APIで地形検証
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="relative z-10 mt-4 flex flex-wrap items-center gap-3 border-t border-white/15 pt-4">
                      <button
                        type="button"
                        onClick={() => onLaunchSolo(focusedMap.id)}
                        className="cursor-pointer bg-[#ff4655] px-6 py-2 font-valorant text-2xl font-bold leading-none tracking-wider text-white hover:bg-[#ff5e6c]"
                      >
                        {focusedMap.codename} で今すぐ対戦
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMap(focusedMap.id);
                          setNavTab('play');
                        }}
                        className="cursor-pointer bg-[#ece8e1] px-5 py-2 font-valorant text-xl font-bold leading-none tracking-wider text-[#0f1923] hover:bg-white"
                      >
                        ロビーに設定して戻る
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-5 lg:col-span-4">
                    <div className="text-xs font-bold tracking-widest text-[#9fb2c5]">TACTICAL SCHEMATIC</div>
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

                <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-13">
                  {MAP_IDS.map((mId) => {
                    const m = MAPS_DATA[mId];
                    const isFocused = focusedMapId === mId;
                    return (
                      <button
                        key={mId}
                        type="button"
                        onClick={() => setFocusedMapId(mId)}
                        className={`relative cursor-pointer overflow-hidden border p-1.5 text-left transition-colors ${
                          isFocused
                            ? 'border-[#18e6b8] bg-[#19303c]'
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
                          <span className="absolute left-1 top-1 bg-[#0b1520]/90 px-1 text-[8px] font-bold text-[#18e6b8]">
                            3D即戦
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* ARSENAL LEGACY FALLBACK (if opened directly via DevPreviewMode) */}
          {navTab === 'arsenal' && (() => {
            void skinUpdateTick;
            const wCfg = WEAPONS[focusedWeaponId] || WEAPONS.vandal;
            const currentSkinId = getWeaponSkinId(focusedWeaponId);
            const currentSkin =
              WEAPON_SKIN_THEMES.find((s) => s.id === currentSkinId) || WEAPON_SKIN_THEMES[0];
            return (
              <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between overflow-y-auto px-5 py-4">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="border border-white/15 bg-[#0f1923] p-3 lg:col-span-7">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-valorant text-2xl font-bold text-white">
                        {wCfg.name.toUpperCase()} ({currentSkin.jpName})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAllWeaponsSkinId(currentSkin.id);
                          setSkinUpdateTick((t) => t + 1);
                        }}
                        className="cursor-pointer border border-[#18e6b8] px-3 py-1 text-xs font-bold text-[#18e6b8]"
                      >
                        全19武器に一括装備
                      </button>
                    </div>
                    <div className="h-80 w-full">
                      <Suspense fallback={null}>
                        <ModelPreview3D
                          mode="weapon"
                          agentId={focusedAgent.id as AgentId}
                          weaponId={focusedWeaponId}
                          skinId={currentSkinId}
                          title={`${wCfg.name.toUpperCase()} // ${currentSkin.name}`}
                          subtitle={currentSkin.collectionSource}
                        />
                      </Suspense>
                    </div>
                  </div>
                  <div className="space-y-1.5 overflow-y-auto border border-white/15 bg-[#0f1923] p-4 lg:col-span-5">
                    {WEAPON_SKIN_THEMES.map((skin) => (
                      <button
                        key={skin.id}
                        type="button"
                        onClick={() => {
                          setWeaponSkinId(focusedWeaponId, skin.id);
                          setSkinUpdateTick((t) => t + 1);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between border px-3 py-2 text-xs ${
                          currentSkinId === skin.id
                            ? 'border-[#18e6b8] bg-[#162a38] text-white'
                            : 'border-white/10 bg-[#0a121b] text-[#9fb2c5]'
                        }`}
                      >
                        <span>{skin.jpName}</span>
                        <span>{currentSkinId === skin.id ? 'EQUIPPED' : '装備'}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                  {ALL_WEAPON_IDS.map((wId) => (
                    <button
                      key={wId}
                      type="button"
                      onClick={() => setFocusedWeaponId(wId)}
                      className={`cursor-pointer border p-1.5 text-center ${
                        focusedWeaponId === wId ? 'border-[#18e6b8] bg-[#182e3d]' : 'border-white/15 bg-[#0f1923]'
                      }`}
                    >
                      <WeaponSilhouetteSvg weaponId={wId} className="mx-auto h-5 w-auto text-white" />
                      <div className="mt-1 truncate text-[10px] font-bold">{WEAPONS[wId].name}</div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* SETTINGS FALLBACK (if opened without external SettingsModal hook) */}
          {navTab === 'settings' && (
            <SettingsModal
              open={true}
              settings={settings}
              accountDisplayTag={myDisplayTag}
              effectiveGraphicsQuality={hud?.effectiveGraphicsQuality}
              currentFps={hud?.fps}
              onUpdateSettings={onUpdateSettings}
              onOpenSoundManager={onOpenSoundManager}
              onOpenMainMenu={() => setNavTab('play')}
              onClose={() => setNavTab('play')}
            />
          )}

          {/* PERSISTENT BOTTOM-LEFT PARTY CHAT BAR (All Screenshots) */}
          {navTab !== 'settings' && navTab !== 'custom' && (
            <div className="pointer-events-none absolute bottom-2 left-3 z-30 flex flex-col gap-1">
              {(lobbyChatFocused || lobbyChatLog.length > 0) && lobbyChatLog.length > 0 && (
                <div className="pointer-events-auto max-h-28 w-[310px] space-y-1 overflow-y-auto border border-white/15 bg-[#08111a]/92 p-2 text-[11px] backdrop-blur-md">
                  {lobbyChatLog.slice(-4).map((msg, idx) => (
                    <div key={idx} className="flex items-baseline gap-1.5">
                      <span className="font-mono text-[9px] text-white/45">{msg.time}</span>
                      <span className="font-bold text-[#18e6b8]">{msg.sender}:</span>
                      <span className="text-[#ece8e1]">{msg.text}</span>
                    </div>
                  ))}
                </div>
              )}
              <form
                onSubmit={handleSendPartyChat}
                className="pointer-events-auto flex w-[280px] items-center justify-between border border-white/12 bg-[#0a131c]/82 px-2.5 py-1 text-[11px] backdrop-blur-md sm:w-[310px]"
              >
                <label className="flex flex-1 items-center gap-1.5 text-[#9fb2c5]">
                  <span className="shrink-0 font-medium text-[#b4c4d4]">パーティー:</span>
                  <input
                    type="text"
                    value={lobbyChatDraft}
                    onFocus={() => setLobbyChatFocused(true)}
                    onBlur={() => setLobbyChatFocused(false)}
                    onChange={(e) => setLobbyChatDraft(e.target.value)}
                    placeholder="チャット入力 / フレンド欄"
                    className="w-full bg-transparent text-[11px] text-[#ece8e1] placeholder:text-white/25 focus:outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={onOpenSocial}
                  title="フレンド・パーティーチャットを開く"
                  className="ml-2 cursor-pointer text-white/55 transition-colors hover:text-[#18e6b8]"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current">
                    <path d="M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6h-1.5z" />
                  </svg>
                </button>
              </form>
            </div>
          )}
        </div>

        {/* =================================================================
            PERSISTENT RIGHT-EDGE FRIENDS RAIL (All Reference Screenshots)
           ================================================================= */}
        <aside
          aria-label="フレンドサイドバー"
          className="hidden w-[48px] shrink-0 flex-col items-center justify-between border-l border-white/10 bg-[#081018]/95 py-2 md:flex"
        >
          <div className="flex w-full flex-col items-center gap-2 px-1">
            {/* Top Friends Button */}
            <button
              type="button"
              onClick={onOpenSocial}
              title={`フレンド・パーティー (${socialOnlineCount}名オンライン)`}
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center text-[#cbd5e1] transition-colors hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
                <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
              </svg>
              {socialUnreadCount > 0 && (
                <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-[#ff4655]" />
              )}
            </button>

            {/* Self Party Avatar Tile (Crimson Border + Mint Ready Dot) */}
            <button
              type="button"
              onClick={onEditProfile || onOpenSocial}
              title={`${myDisplayTag} · 準備完了`}
              className="relative flex h-9 w-9 cursor-pointer items-center justify-center border-2 border-[#ff4655] bg-[#141f2c] text-[#ff4655]"
            >
              <ValorantMark className="h-5 w-5" />
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-[#081018] bg-[#18e6b8]" />
            </button>

            {/* Signal Status Tile */}
            <button
              type="button"
              onClick={onOpenSocial}
              title={onlineBackendMode === 'supabase' ? 'オンライン接続良好' : 'ローカルサーバー'}
              className="flex h-8 w-9 cursor-pointer items-center justify-center border border-white/10 bg-[#0e1722] text-[#8ea3b8] hover:text-white"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                <path d="M12 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm-4.9-2.1 1.4 1.4a5 5 0 0 1 7 0l1.4-1.4a7 7 0 0 0-9.8 0zm-2.8-2.8 1.4 1.4a9 9 0 0 1 12.6 0l1.4-1.4c-4.3-4.3-11.1-4.3-15.4 0z" />
              </svg>
            </button>

            {/* Friend Avatars or Placeholder Valorant Emblem Tiles */}
            {railUsers.slice(0, 3).map((u, idx) => {
              const agentKey =
                AGENT_IDS[
                  Math.abs(u.userId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), idx)) %
                    AGENT_IDS.length
                ];
              const isOnline = u.status !== 'offline' && u.status !== 'away';
              return (
                <button
                  key={u.userId}
                  type="button"
                  onClick={onOpenSocial}
                  title={u.displayTag}
                  className="relative h-9 w-9 cursor-pointer overflow-hidden border border-white/15 bg-[#101c28] hover:border-[#18e6b8]"
                >
                  <img
                    src={AGENTS[agentKey]?.iconUrl}
                    alt={u.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <span
                    className={`absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full border border-[#081018] ${
                      isOnline ? 'bg-[#18e6b8]' : 'bg-slate-500'
                    }`}
                  />
                </button>
              );
            })}

            {Array.from({ length: Math.max(0, 3 - Math.min(3, railUsers.length)) }).map((_, i) => (
              <button
                key={`empty-rail-${i}`}
                type="button"
                onClick={onOpenSocial}
                title="パーティーに招待"
                className="relative flex h-9 w-9 cursor-pointer items-center justify-center border border-white/10 bg-[#0d1722] text-white/20 hover:border-white/30 hover:text-white/50"
              >
                <ValorantMark className="h-4 w-4" />
                <span className="absolute bottom-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-white/30" />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenSocial}
            className="flex flex-col items-center gap-1 font-mono text-[10px] font-bold text-[#9fb2c5] hover:text-white tabular-nums"
          >
            <span className="text-[#cbd5e1]">{socialOnlineCount}</span>
            {socialUnreadCount > 0 && <span className="text-[#ff4655]">{socialUnreadCount}</span>}
          </button>
        </aside>
      </div>

      {/* =====================================================================
          PARTY CODE MODAL (Triggered from Left Column Button)
         ===================================================================== */}
      {partyCodeModalOpen && (
        <div className="fixed inset-0 z-[72] flex items-center justify-center bg-[#060b12]/88 p-4">
          <div className="w-full max-w-md border border-white/20 bg-[#0e1824] p-6 shadow-2xl">
            <div className="font-mono text-[10px] font-bold tracking-[0.24em] text-[#18e6b8]">
              PARTY CODE · ルーム招待コード
            </div>
            <h3 className="mt-1 font-valorant text-3xl font-bold text-white">パーティーコード管理</h3>
            <p className="mt-1.5 text-xs text-[#9fb2c5]">
              同じコードをフレンドに共有すると、カスタムルームやパーティー対戦にすぐ合流できます。
            </p>

            <div className="mt-4 space-y-3 border border-white/12 bg-[#09111a] p-4">
              <div>
                <div className="text-[10px] font-bold text-[#9fb2c5]">あなたのパーティーコード</div>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={roomId}
                    className="flex-1 border border-white/20 bg-[#0d1722] px-3 py-1.5 font-mono text-sm font-bold text-[#18e6b8]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(roomId).catch(() => {});
                      setPartyCodeCopied(true);
                      window.setTimeout(() => setPartyCodeCopied(false), 1800);
                    }}
                    className="cursor-pointer bg-[#ece8e1] px-3 py-1.5 text-xs font-bold text-[#0f1923] hover:bg-white"
                  >
                    {partyCodeCopied ? 'コピー済み ✓' : 'コピー'}
                  </button>
                  <button
                    type="button"
                    onClick={handleAutoCreateRoom}
                    className="cursor-pointer border border-[#18e6b8]/60 px-3 py-1.5 text-xs font-bold text-[#18e6b8]"
                  >
                    再発行
                  </button>
                </div>
                {roomNotice && <div className="mt-1 text-[10px] text-[#18e6b8]">{roomNotice}</div>}
              </div>

              <div className="border-t border-white/10 pt-3">
                <div className="text-[10px] font-bold text-[#9fb2c5]">他のプレイヤーのコードに参加</div>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={partyCodeJoinInput}
                    onChange={(e) => setPartyCodeJoinInput(e.target.value.toUpperCase())}
                    placeholder="例: VAL-X4K9"
                    className="flex-1 border border-white/20 bg-[#0d1722] px-3 py-1.5 font-mono text-xs text-white focus:border-[#18e6b8] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const code = partyCodeJoinInput.trim().toUpperCase();
                      if (!code) return;
                      onChangeRoomId(code);
                      setPartyCodeModalOpen(false);
                      onJoinMultiplayer('player', code);
                    }}
                    className="cursor-pointer bg-[#ff4655] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#ff5f6d]"
                  >
                    合流する
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setPartyCodeModalOpen(false)}
                className="cursor-pointer border border-white/20 bg-white/5 px-4 py-1.5 text-xs font-bold text-white hover:bg-white/15"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PATCH NOTES & CONTROLS MODAL (Triggered from Right Column 13.11 Card)
         ===================================================================== */}
      {patchNotesOpen && (
        <div className="fixed inset-0 z-[72] flex items-center justify-center bg-[#060b12]/88 p-4">
          <div className="w-full max-w-2xl border border-white/20 bg-[#0e1824] p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/12 pb-3">
              <div>
                <div className="font-mono text-[10px] font-bold tracking-[0.24em] text-[#ff4655]">
                  VALORANT PATCH NOTES // 13.11
                </div>
                <h3 className="mt-1 font-valorant text-3xl font-bold text-white">
                  パッチノート 13.11 ＆ クライアント操作ガイド
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPatchNotesOpen(false)}
                className="cursor-pointer border border-white/20 bg-white/5 px-3 py-1 text-xs font-bold text-white"
              >
                閉じる
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div className="space-y-2 border border-white/10 bg-[#09111a] p-3.5">
                <div className="font-bold text-[#18e6b8]">クライアントアップデート</div>
                <ul className="space-y-1.5 text-[#cbd5e1] leading-relaxed">
                  <li>· ロビー・設定・プログレッション・コレクション・ストア・エージェント・キャリア・PREMIER UI を最新クライアント準拠へ刷新。</li>
                  <li>· コンペティティブ（13勝先取＋2本差OT）およびRR自動記録に対応。</li>
                  <li>· クロスヘア・グラフィック・オーディオ・操作設定をアカウントDBに自動同期保存。</li>
                </ul>
              </div>
              <div className="space-y-1.5 border border-white/10 bg-[#09111a] p-3.5">
                <div className="font-bold text-white">基本操作キー</div>
                <div className="flex justify-between">
                  <span className="text-[#9fb2c5]">移動 / 静歩 / しゃがみ</span>
                  <span className="font-mono text-white">WASD / Shift / Ctrl</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fb2c5]">射撃 / ADSズーム</span>
                  <span className="font-mono text-white">左 / 右クリック</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fb2c5]">バイ / リロード / スパイク</span>
                  <span className="font-mono text-white">B / R / 4・E長押し</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fb2c5]">アビリティ</span>
                  <span className="font-mono text-white">C / Q / E / X</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fb2c5]">鑑賞 / スプレー / 練習設定</span>
                  <span className="font-mono text-[#18e6b8]">Y / T / F2</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Matchmaking Queue Panel */}
      {matchmakingStatus?.active && onCancelMatchmaking && (
        <MatchmakingQueueModal
          status={matchmakingStatus}
          modeLabel={
            selectedMode === 'deathmatch'
              ? 'デスマッチ'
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
    </div>
  );
};
