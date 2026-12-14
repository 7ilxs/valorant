import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AgentSelectOverlay } from '../components/AgentSelectOverlay';
import { BattlePassView } from '../components/BattlePassView';
import { BootSplashOverlay } from '../components/BootSplashOverlay';
import { BuyMenu } from '../components/BuyMenu';
import { CareerView } from '../components/CareerView';
import { CollectionView } from '../components/CollectionView';
import { HomeHubView } from '../components/HomeHubView';
import { HudOverlay } from '../components/HudOverlay';
import { LobbyOverlay } from '../components/LobbyOverlay';
import { MatchFoundOverlay } from '../components/MatchFoundOverlay';
import { MapRevealOverlay } from '../components/MapRevealOverlay';
import { MatchIntroOverlay } from '../components/MatchIntroOverlay';
import { MatchResultOverlay } from '../components/MatchResultOverlay';
import { MatchmakingQueueModal } from '../components/MatchmakingQueueModal';
import { MenuOverlay } from '../components/MenuOverlay';
import { ProfileSetupModal } from '../components/ProfileSetupModal';
import { SettingsModal } from '../components/SettingsModal';
import { SocialPanel } from '../components/SocialPanel';
import { SoundManagerModal } from '../components/SoundManagerModal';
import { SpectatorOverlay } from '../components/SpectatorOverlay';
import { StoreView } from '../components/StoreView';
import type { GameSettings } from '../game/types';
import {
  MOCK_CHAT_MESSAGES,
  MOCK_MATCHMAKING_STATUS,
  MOCK_PRACTICE_STATS,
  MOCK_PROGRESSION,
  MOCK_REWARD_SUMMARY,
  MOCK_SETTINGS,
  MOCK_SOCIAL_STATE,
  createMockHudSnapshot,
  createMockRoomSnapshot,
} from './previewFixtures';

export type PreviewScreenId =
  | 'boot'
  | 'home'
  | 'lobby'
  | 'custom_lobby'
  | 'matchmaking'
  | 'match_found'
  | 'map_reveal'
  | 'agent_select'
  | 'map_loading'
  | 'match_intro_vs'
  | 'hud_combat'
  | 'hud_buy_phase'
  | 'hud_buy_menu'
  | 'hud_scoreboard'
  | 'hud_combat_report'
  | 'hud_tactical_map'
  | 'hud_scope'
  | 'hud_ace_banner'
  | 'hud_round_won'
  | 'hud_round_lost'
  | 'practice_hud'
  | 'practice_drawer'
  | 'spectator_replay'
  | 'result_curtain'
  | 'result_mvp'
  | 'result_summary'
  | 'result_scoreboard'
  | 'result_timeline'
  | 'result_performance'
  | 'result_progression'
  | 'career'
  | 'agents'
  | 'collection'
  | 'store'
  | 'battlepass'
  | 'settings'
  | 'social'
  | 'sound_manager'
  | 'profile_setup'
  | 'pause_menu'
  | 'map_load_error';

interface PreviewScreenDef {
  id: PreviewScreenId;
  group: string;
  label: string;
}

export const PREVIEW_SCREENS: PreviewScreenDef[] = [
  { id: 'boot', group: 'Pre-Match', label: '01. Boot / Splash' },
  { id: 'home', group: 'Pre-Match', label: '02. Home Hub' },
  { id: 'lobby', group: 'Pre-Match', label: '03. Play Lobby (5 Cards)' },
  { id: 'custom_lobby', group: 'Pre-Match', label: '04. Custom Match Lobby' },
  { id: 'matchmaking', group: 'Pre-Match', label: '05. Matchmaking Queue' },
  { id: 'match_found', group: 'Pre-Match', label: '06. Match Found (5->0)' },
  { id: 'map_reveal', group: 'Pre-Match', label: '06b. Map Reveal (4s)' },
  { id: 'agent_select', group: 'Pre-Match', label: '07. Agent Select (3D)' },
  { id: 'map_loading', group: 'Pre-Match', label: '08. Map Loading Screen' },
  { id: 'match_intro_vs', group: 'Pre-Match', label: '09. 5v5 Team Intro (VS)' },
  { id: 'hud_combat', group: 'In-Game HUD', label: '10. Active Combat HUD' },
  { id: 'hud_buy_phase', group: 'In-Game HUD', label: '11. Buy Phase HUD' },
  { id: 'hud_buy_menu', group: 'In-Game HUD', label: '12. Buy Menu (Shop)' },
  { id: 'hud_scoreboard', group: 'In-Game HUD', label: '13. Scoreboard [TAB]' },
  { id: 'hud_combat_report', group: 'In-Game HUD', label: '14. Death / Combat Report' },
  { id: 'hud_tactical_map', group: 'In-Game HUD', label: '15. Tactical Map [N]' },
  { id: 'hud_scope', group: 'In-Game HUD', label: '16. Operator Scope' },
  { id: 'hud_ace_banner', group: 'Kill & Banners', label: '17. 5K ACE + Headshot Banner' },
  { id: 'hud_round_won', group: 'Kill & Banners', label: '18. Round WON / CLUTCH' },
  { id: 'hud_round_lost', group: 'Kill & Banners', label: '19. Round LOST / Spike' },
  { id: 'practice_hud', group: 'Practice & Spec', label: '20. Practice Range HUD' },
  { id: 'practice_drawer', group: 'Practice & Spec', label: '21. Practice F2 Drawer' },
  { id: 'spectator_replay', group: 'Practice & Spec', label: '22. Spectator & Replay' },
  { id: 'result_curtain', group: 'Post-Match', label: '23. VICTORY Curtain' },
  { id: 'result_mvp', group: 'Post-Match', label: '24. MVP (3D Showcase)' },
  { id: 'result_summary', group: 'Post-Match', label: '25. Match Summary' },
  { id: 'result_scoreboard', group: 'Post-Match', label: '26. Final Scoreboard' },
  { id: 'result_timeline', group: 'Post-Match', label: '27. Round Timeline' },
  { id: 'result_performance', group: 'Post-Match', label: '28. Performance Analytics' },
  { id: 'result_progression', group: 'Post-Match', label: '29. Progression & Rank Up' },
  { id: 'career', group: 'Out-Game & Modals', label: '30. Career & History' },
  { id: 'agents', group: 'Out-Game & Modals', label: '31. Agents & Contracts' },
  { id: 'collection', group: 'Out-Game & Modals', label: '32. Collection / Arsenal' },
  { id: 'store', group: 'Out-Game & Modals', label: '33. Store & Night Market' },
  { id: 'battlepass', group: 'Out-Game & Modals', label: '34. Battle Pass & Quests' },
  { id: 'settings', group: 'Out-Game & Modals', label: '35. Settings (8 Tabs)' },
  { id: 'social', group: 'Out-Game & Modals', label: '36. Social / Friends Drawer' },
  { id: 'sound_manager', group: 'Out-Game & Modals', label: '37. Sound Manager' },
  { id: 'profile_setup', group: 'Out-Game & Modals', label: '38. Profile ID Setup' },
  { id: 'pause_menu', group: 'Out-Game & Modals', label: '39. ESC Pause & Cheats' },
  { id: 'map_load_error', group: 'Out-Game & Modals', label: '40. 3D Map Load Error' },
];

type ViewportPreset = 'native' | '1920x1080' | '1440x900' | '1280x720' | '1024x768';

const VIEWPORT_DIMS: Record<ViewportPreset, { w: number; h: number } | null> = {
  native: null,
  '1920x1080': { w: 1920, h: 1080 },
  '1440x900': { w: 1440, h: 900 },
  '1280x720': { w: 1280, h: 720 },
  '1024x768': { w: 1024, h: 768 },
};

interface DevPreviewModeProps {
  initialScreen?: string;
  cleanMode?: boolean;
  onExit: () => void;
}

interface CapturedErrorEntry {
  time: string;
  source: string;
  message: string;
}

export const DevPreviewMode: React.FC<DevPreviewModeProps> = ({
  initialScreen = 'home',
  cleanMode,
  onExit,
}) => {
  const resolvedInitial = PREVIEW_SCREENS.some((s) => s.id === initialScreen)
    ? (initialScreen as PreviewScreenId)
    : 'home';
  const [screenId, setScreenId] = useState<PreviewScreenId>(resolvedInitial);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => {
    if (typeof cleanMode === 'boolean') return !cleanMode;
    if (typeof window === 'undefined') return true;
    return !new URLSearchParams(window.location.search).has('devClean');
  });
  const [viewportPreset, setViewportPreset] = useState<ViewportPreset>('native');
  const [animNonce, setAnimNonce] = useState<number>(1);
  const [settings, setSettings] = useState<GameSettings>(MOCK_SETTINGS);
  const [fps, setFps] = useState<{ fps: number; frameMs: number }>({ fps: 0, frameMs: 0 });
  const [errors, setErrors] = useState<CapturedErrorEntry[]>([]);
  const [statuses, setStatuses] = useState<Record<string, 'pass' | 'issue'>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [selectedAgent, setSelectedAgent] = useState<'jett' | 'reyna' | 'sova'>('jett');
  const [agentLocked, setAgentLocked] = useState<boolean>(false);
  const mockRoom = useMemo(() => createMockRoomSnapshot(), []);

  useEffect(() => {
    const syncHash = () => {
      const id = window.location.hash.replace(/^#/, '');
      if (PREVIEW_SCREENS.some((s) => s.id === id)) {
        setScreenId(id as PreviewScreenId);
        setAnimNonce((n) => n + 1);
      }
    };
    window.addEventListener('hashchange', syncHash);
    (window as unknown as { __rpSetPreviewScreen?: (id: string, showDrawer?: boolean) => void }).__rpSetPreviewScreen = (
      id: string,
      showDrawer?: boolean
    ) => {
      if (PREVIEW_SCREENS.some((s) => s.id === id)) {
        setScreenId(id as PreviewScreenId);
        setAnimNonce((n) => n + 1);
      }
      if (typeof showDrawer === 'boolean') setDrawerOpen(showDrawer);
    };
    return () => {
      window.removeEventListener('hashchange', syncHash);
      delete (window as unknown as { __rpSetPreviewScreen?: unknown }).__rpSetPreviewScreen;
    };
  }, []);

  // Measure live UI loop FPS in preview mode
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let accum = 0;
    let frames = 0;
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      accum += dt;
      frames += 1;
      if (accum >= 400) {
        const avgMs = accum / Math.max(1, frames);
        setFps({ fps: Math.round(1000 / Math.max(0.1, avgMs)), frameMs: Number(avgMs.toFixed(1)) });
        accum = 0;
        frames = 0;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Capture runtime JS errors & console.error inside preview session
  useEffect(() => {
    const pushErr = (source: string, message: string) => {
      setErrors((prev) => [
        ...prev.slice(-49),
        { time: new Date().toLocaleTimeString(), source, message: String(message).slice(0, 320) },
      ]);
    };
    const onErr = (ev: ErrorEvent) => pushErr('window.error', ev.message || 'Unknown Error');
    const onRej = (ev: PromiseRejectionEvent) =>
      pushErr('unhandledrejection', ev.reason instanceof Error ? ev.reason.message : String(ev.reason));
    const origConsoleErr = console.error;
    console.error = (...args: unknown[]) => {
      pushErr('console.error', args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
      origConsoleErr.apply(console, args);
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      console.error = origConsoleErr;
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
    };
  }, []);

  const noop = useCallback(() => {}, []);
  const asyncNoop = useCallback(async () => {}, []);

  const previewHud = useMemo(() => {
    if (screenId === 'agent_select') {
      return createMockHudSnapshot(
        { phase: 'agentSelect', phaseTimer: 54, playerAgent: selectedAgent, playerAgentLocked: agentLocked },
        animNonce
      );
    }
    if (screenId === 'map_loading') {
      return createMockHudSnapshot(
        { phase: 'buy', driveMapLoadingStatus: 'Ascent 3D地形メッシュをストリーミング読込中...', driveMapLoadingProgress: 0.64 },
        animNonce
      );
    }
    if (screenId === 'hud_buy_phase' || screenId === 'hud_buy_menu') {
      return createMockHudSnapshot({ phase: 'buy', phaseTimer: 22, spikeState: 'carried' }, animNonce);
    }
    if (screenId === 'hud_combat_report') {
      return createMockHudSnapshot({ playerAlive: false, hp: 0, shield: 0, spectating: true }, animNonce);
    }
    if (screenId === 'hud_scope') {
      return createMockHudSnapshot({ isScoped: true, currentWeapon: 'operator', ammoInMag: 4, ammoReserve: 10 }, animNonce);
    }
    if (screenId === 'hud_ace_banner') {
      return createMockHudSnapshot(
        {
          killStreakBanner: {
            eventId: animNonce * 100 + 5,
            count: 5,
            headshot: true,
            timestamp: Date.now(),
            isFinalKill: true,
            victimName: 'Valkyrie',
            weaponId: 'vandal',
          },
          damageIndicators: [{ id: animNonce, angleDeg: -45, amount: 39, timestamp: Date.now() }],
        },
        animNonce
      );
    }
    if (screenId === 'hud_round_won') {
      return createMockHudSnapshot(
        {
          phase: 'roundEnd',
          phaseTimer: 4,
          roundBanner: {
            eventId: animNonce * 200 + 1,
            title: 'ROUND WON',
            subtitle: '攻撃側勝利 · クラッチ 1v2',
            badge: 'CLUTCH',
            tone: 'attackers',
          },
        },
        animNonce
      );
    }
    if (screenId === 'hud_round_lost') {
      return createMockHudSnapshot(
        {
          phase: 'roundEnd',
          phaseTimer: 4,
          roundBanner: {
            eventId: animNonce * 200 + 2,
            title: 'ROUND LOST',
            subtitle: '防衛側によりスパイク解除',
            badge: 'MATCH POINT',
            tone: 'defenders',
          },
        },
        animNonce
      );
    }
    if (screenId === 'practice_hud' || screenId === 'practice_drawer') {
      return createMockHudSnapshot(
        {
          mode: 'practice',
          phase: 'combat',
          mapId: 'ascent',
          practiceStats: { ...MOCK_PRACTICE_STATS },
          practiceConfig: {
            subMode: 'headshot',
            difficulty: 'hard',
            botCount: 5,
            botHp: 150,
            botArmor: 50,
            botSpeed: 3.2,
            botMotion: 'strafe',
            infiniteAmmo: true,
            infiniteAbilities: true,
            godMode: false,
            durationSec: 60,
            targetDistance: 'medium',
            headshotOnly: true,
          },
        },
        animNonce
      );
    }
    if (screenId === 'spectator_replay') {
      return createMockHudSnapshot(
        {
          spectating: true,
          myRole: 'spectator',
          replayState: {
            available: true,
            active: true,
            playing: true,
            speed: 1,
            roundNumber: 4,
            availableRounds: [1, 2, 3, 4],
            currentSec: 21.5,
            durationSec: 49.0,
            events: [
              { id: 'e1', t: 12, kind: 'kill', label: '7ilxs HS キルジョイ', team: 'attackers' },
              { id: 'e2', t: 28, kind: 'kill', label: '7ilxs HS Nero', team: 'attackers' },
              { id: 'e3', t: 49, kind: 'roundEnd', label: 'ACE WIN', team: 'attackers' },
            ],
          },
        },
        animNonce
      );
    }
    if (screenId.startsWith('result_')) {
      return createMockHudSnapshot({ phase: 'matchEnd', attackersScore: 13, defendersScore: 8 }, animNonce);
    }
    return createMockHudSnapshot({}, animNonce);
  }, [screenId, animNonce, selectedAgent, agentLocked]);

  const exportReportJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      app: 'ONORANT',
      mode: 'DEV_UI_PREVIEW_ONLY',
      currentScreen: screenId,
      viewportPreset,
      measuredPreviewFps: fps,
      totalScreens: PREVIEW_SCREENS.length,
      statuses,
      notes,
      capturedErrors: errors,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `onorant_ui_preview_${screenId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderMenuShell = (initialNavTab: 'play' | 'agents' | 'collection' | 'store' | 'battlepass' | 'career') => (
    <MenuOverlay
      key={`${initialNavTab}_${animNonce}`}
      isMatchEnd={false}
      hasStarted={false}
      playCategory="solo"
      playerName="7ilxs"
      myDisplayTag="7ilxs#JP1"
      myUserId="p_you"
      partyMembers={MOCK_SOCIAL_STATE.party?.members}
      matchmakingStatus={null}
      onlineBackendMode="local_ws"
      socialOnlineCount={2}
      socialUnreadCount={2}
      roomId="VAL-QA1"
      fillBots={true}
      selectedMode="tactical"
      tacticalRoundsToWin={13}
      selectedTeam="attackers"
      selectedMap="ascent"
      settings={settings}
      hud={null}
      initialNavTab={initialNavTab}
      onSelectPlayCategory={noop}
      onChangePlayerName={noop}
      onChangeRoomId={noop}
      onChangeFillBots={noop}
      onSelectMode={noop}
      onSelectTacticalRoundsToWin={noop}
      onSelectTeam={noop}
      onSelectMap={noop}
      onUpdateSettings={(p) => setSettings((s) => ({ ...s, ...p }))}
      onLaunchSolo={noop}
      onStartPracticeRange={noop}
      onStartCustomMatch={noop}
      onCreateOnlineCustomRoom={asyncNoop}
      onQuickMatch={asyncNoop}
      onJoinMultiplayer={asyncNoop}
      onOpenSocial={() => setScreenId('social')}
      onOpenSoundManager={() => setScreenId('sound_manager')}
      onLeaveRoom={noop}
      onResume={noop}
    />
  );

  const renderStage = () => {
    switch (screenId) {
      case 'boot':
        return <BootSplashOverlay key={animNonce} onlineBackendMode="local_ws" onComplete={noop} />;
      case 'home':
        return (
          <div className="flex h-full w-full flex-col bg-[#0b111a]">
            <HomeHubView
              key={animNonce}
              playerName="7ilxs"
              myDisplayTag="7ilxs#JP1"
              progression={MOCK_PROGRESSION}
              selectedMode="tactical"
              selectedMap="ascent"
              partyMembers={MOCK_SOCIAL_STATE.party?.members || []}
              socialOnlineCount={2}
              onlineBackendMode="local_ws"
              onNavigate={(tab) => {
                if (tab === 'settings') setScreenId('settings');
                else if (tab === 'play') setScreenId('lobby');
                else if (tab === 'agents' || tab === 'collection' || tab === 'store' || tab === 'battlepass' || tab === 'career') {
                  setScreenId(tab);
                }
              }}
              onOpenSocial={() => setScreenId('social')}
              onEditProfile={() => setScreenId('profile_setup')}
            />
          </div>
        );
      case 'lobby':
        return renderMenuShell('play');
      case 'agents':
        return renderMenuShell('agents');
      case 'collection':
        return (
          <div className="flex h-full w-full flex-col bg-[#0d1620]">
            <CollectionView previewAgentId="jett" />
          </div>
        );
      case 'store':
        return (
          <div className="flex h-full w-full flex-col bg-[#0d1620]">
            <StoreView />
          </div>
        );
      case 'battlepass':
        return (
          <div className="flex h-full w-full flex-col bg-[#0d1620]">
            <BattlePassView />
          </div>
        );
      case 'career':
        return (
          <div className="flex h-full w-full flex-col bg-[#0d1620]">
            <CareerView />
          </div>
        );
      case 'custom_lobby':
        return (
          <LobbyOverlay
            snapshot={mockRoom}
            myClientId="p_you"
            chatMessages={MOCK_CHAT_MESSAGES}
            onlineFriends={MOCK_SOCIAL_STATE.friends.filter((f) => f.status !== 'offline')}
            socialUnreadCount={2}
            onInviteFriend={noop}
            onOpenSocial={() => setScreenId('social')}
            onSwitchRole={noop}
            onToggleReady={noop}
            onAddBot={noop}
            onRemoveBot={noop}
            onKickPlayer={noop}
            onTransferHost={noop}
            onUpdateConfig={noop}
            onStartMatch={noop}
            onSendChat={noop}
            onLeave={() => setScreenId('home')}
          />
        );
      case 'matchmaking':
        return (
          <div className="relative h-full w-full bg-[#0b111a]">
            {renderMenuShell('play')}
            <MatchmakingQueueModal
              status={MOCK_MATCHMAKING_STATUS}
              modeLabel="UNRATED · FIRST TO 13"
              mapLabel="ASCENT (アセント)"
              backendMode="supabase"
              onCancel={() => setScreenId('lobby')}
              onForceStartWithBots={() => setScreenId('match_found')}
            />
          </div>
        );
      case 'match_found':
        return (
          <MatchFoundOverlay
            key={animNonce}
            modeLabel="UNRATED · FIRST TO 13"
            mapLabel="ASCENT (アセント)"
            onComplete={() => setScreenId('map_reveal')}
          />
        );
      case 'map_reveal':
        return (
          <MapRevealOverlay
            key={animNonce}
            mapId={previewHud.mapId}
            mode="tactical"
            queueType="unrated"
            onComplete={() => setScreenId('agent_select')}
          />
        );
      case 'agent_select':
        return (
          <AgentSelectOverlay
            hud={previewHud}
            chatMessages={MOCK_CHAT_MESSAGES}
            onSelectAgent={(ag, lock) => {
              setSelectedAgent(ag as 'jett' | 'reyna' | 'sova');
              if (lock) setAgentLocked(true);
            }}
            onSendChat={noop}
            onOpenMenu={() => setScreenId('home')}
          />
        );
      case 'map_loading':
      case 'match_intro_vs':
        return (
          <MatchIntroOverlay
            key={animNonce}
            hud={previewHud}
            isLoadingMap={screenId === 'map_loading'}
            onDismiss={() => setScreenId('hud_combat')}
            onCancelToLobby={() => setScreenId('home')}
          />
        );
      case 'hud_combat':
      case 'hud_buy_phase':
      case 'hud_buy_menu':
      case 'hud_scoreboard':
      case 'hud_combat_report':
      case 'hud_tactical_map':
      case 'hud_scope':
      case 'hud_ace_banner':
      case 'hud_round_won':
      case 'hud_round_lost':
      case 'practice_hud':
      case 'practice_drawer':
        return (
          <div className="relative h-full w-full bg-gradient-to-b from-[#293b4d] via-[#1c2836] to-[#0f1722]">
            <HudOverlay
              key={animNonce}
              hud={previewHud}
              crosshair={settings.crosshair}
              keybinds={settings.keybinds}
              showScoreboard={screenId === 'hud_scoreboard'}
              chatMessages={MOCK_CHAT_MESSAGES}
              chatOpen={false}
              onOpenChat={noop}
              onCloseChat={noop}
              onSendChat={noop}
              onRequestLock={noop}
              onOpenBuyMenu={() => setScreenId('hud_buy_menu')}
              onOpenMenu={() => setScreenId('home')}
              onOpenSettings={() => setScreenId('settings')}
              practiceDrawerOpen={screenId === 'practice_drawer'}
              onTogglePracticeDrawer={() =>
                setScreenId((s) => (s === 'practice_drawer' ? 'practice_hud' : 'practice_drawer'))
              }
              onUpdatePracticeConfig={noop}
              onResetPractice={noop}
              onSelectPracticeWeapon={noop}
              onClearPracticeDecals={noop}
              tacticalMapOpen={screenId === 'hud_tactical_map'}
              onToggleTacticalMap={() =>
                setScreenId((s) => (s === 'hud_tactical_map' ? 'hud_combat' : 'hud_tactical_map'))
              }
              pingWheelOpen={false}
              onClosePingWheel={noop}
              onPlacePing={noop}
              onClearPings={noop}
              settings={settings}
              activeSpray={null}
            />
            {screenId === 'hud_buy_menu' && (
              <BuyMenu
                hud={previewHud}
                onBuyWeapon={() => ({ ok: true })}
                onBuyShield={() => ({ ok: true })}
                onBuyAbility={() => ({ ok: true })}
                onRefundWeapon={() => ({ ok: true })}
                onRefundShield={() => ({ ok: true })}
                onRefundAbility={() => ({ ok: true })}
                onRequestWeapon={() => ({ ok: true })}
                onCancelWeaponRequest={() => ({ ok: true })}
                onBuyWeaponForAlly={() => ({ ok: true })}
                onSkipBuy={noop}
                onSendChat={noop}
                onClose={() => setScreenId('hud_combat')}
              />
            )}
          </div>
        );
      case 'spectator_replay':
        return (
          <div className="relative h-full w-full bg-gradient-to-b from-[#1f2e3d] to-[#0d1520]">
            <SpectatorOverlay
              hud={previewHud}
              chatMessages={MOCK_CHAT_MESSAGES}
              onSelectTarget={noop}
              onCycleTarget={noop}
              onSetCameraMode={noop}
              onToggleXray={noop}
              onRequestLock={noop}
              onSendChat={noop}
              onOpenMenu={() => setScreenId('home')}
              onEnterReplay={noop}
              onExitReplay={noop}
              onSetReplayPlaying={noop}
              onSetReplaySpeed={noop}
              onSeekReplay={noop}
            />
          </div>
        );
      case 'result_curtain':
      case 'result_mvp':
      case 'result_summary':
      case 'result_scoreboard':
      case 'result_timeline':
      case 'result_performance':
      case 'result_progression': {
        const tabMap = {
          result_curtain: 'mvp',
          result_mvp: 'mvp',
          result_summary: 'summary',
          result_scoreboard: 'scoreboard',
          result_timeline: 'timeline',
          result_performance: 'performance',
          result_progression: 'progression',
        } as const;
        return (
          <MatchResultOverlay
            hud={previewHud}
            previewMode={true}
            initialTab={tabMap[screenId]}
            previewReward={MOCK_REWARD_SUMMARY}
            previewTrigger={screenId === 'result_curtain' ? animNonce + 1 : 0}
            onReturnToLobby={() => setScreenId('home')}
            onPlayAgain={() => setScreenId('lobby')}
          />
        );
      }
      case 'settings':
        return (
          <SettingsModal
            open={true}
            settings={settings}
            effectiveGraphicsQuality="high"
            currentFps={fps.fps}
            onUpdateSettings={(p) => setSettings((s) => ({ ...s, ...p }))}
            onOpenSoundManager={() => setScreenId('sound_manager')}
            onOpenMainMenu={() => setScreenId('home')}
            onClose={() => setScreenId('home')}
          />
        );
      case 'social':
        return (
          <div className="relative h-full w-full bg-[#0b111a]">
            <SocialPanel
              open={true}
              onClose={() => setScreenId('home')}
              socialState={MOCK_SOCIAL_STATE}
              notice={{ message: '開発者プレビュー: ソケット通信なしのモック状態です', tone: 'info' }}
              activeRoomId="VAL-QA1"
              onSendFriendRequest={noop}
              onRespondFriendRequest={noop}
              onRemoveFriend={noop}
              onInviteFriendToParty={noop}
              onInviteFriend={noop}
              onJoinFriendRoom={noop}
              onAcceptInvite={noop}
              onDismissInvite={noop}
              onLeaveParty={noop}
              onToggleAway={noop}
              onEditProfile={() => setScreenId('profile_setup')}
            />
          </div>
        );
      case 'sound_manager':
        return (
          <SoundManagerModal
            open={true}
            onClose={() => setScreenId('home')}
            volume={settings.volume}
            onChangeVolume={(v) => setSettings((s) => ({ ...s, volume: v }))}
          />
        );
      case 'profile_setup':
        return (
          <ProfileSetupModal
            open={true}
            initialName="7ilxs"
            initialTag="JP1"
            currentUserId="p_you"
            existingUsers={[]}
            allowCancel={true}
            onSave={async () => ({ ok: true, saved: { userId: 'p_you', name: '7ilxs', tag: 'JP1', displayTag: '7ilxs#JP1' } })}
            onClose={() => setScreenId('home')}
          />
        );
      case 'pause_menu':
        return (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080d15]/88 p-4">
            <div className="w-full max-w-[360px] border border-white/15 bg-[#101924] p-6 shadow-2xl">
              <div className="mb-4 border-b border-white/12 pb-3 text-center">
                <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#18E6B8]">
                  MATCH PAUSED
                </div>
                <div className="mt-1 font-valorant text-3xl font-bold tracking-[0.12em] text-[#ECE8E1]">
                  ポーズメニュー
                </div>
              </div>
              <div className="flex flex-col gap-2 text-xs font-bold">
                <button type="button" onClick={() => setScreenId('hud_combat')} className="bg-[#FF4655] py-2.5 text-white">
                  ゲームに戻る (FPS操作)
                </button>
                <button type="button" onClick={() => setScreenId('hud_buy_menu')} className="border border-white/18 bg-white/5 py-2 text-[#ECE8E1]">
                  購入メニュー [B]
                </button>
                <button type="button" onClick={() => setScreenId('settings')} className="border border-white/18 bg-white/5 py-2 text-[#ECE8E1]">
                  設定
                </button>
                <button type="button" onClick={() => setScreenId('home')} className="border border-[#FF4655]/45 bg-[#2a1218] py-2 text-[#ffb3ba]">
                  ロビーへ戻る
                </button>
              </div>
            </div>
          </div>
        );
      case 'map_load_error':
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090f18]/94 p-6">
            <div className="w-full max-w-lg border border-[#ff4655] bg-[#101823] p-6 shadow-2xl">
              <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#ff4655] uppercase">
                3D MAP LOAD ERROR
              </div>
              <h2 className="mt-1 font-valorant text-2xl font-bold text-white">
                3Dマップモデルの読み込みに失敗しました
              </h2>
              <div className="mt-3 space-y-1.5 border border-white/10 bg-[#090f17] p-3 font-mono text-[11px] text-slate-300">
                <div>URL: <span className="text-[#65e8cb]">/api/drive-maps/ascent.glb</span></div>
                <div>STATUS: <span className="text-amber-300">HTTP 503</span></div>
                <div>DETAIL: <span className="text-[#ff8a93]">PREVIEW MOCK ERROR FOR QA TESTING</span></div>
              </div>
              <div className="mt-5 flex justify-end gap-3">
                <button type="button" onClick={() => setScreenId('home')} className="border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-200">
                  ロビーへ戻る
                </button>
                <button type="button" onClick={() => setAnimNonce((n) => n + 1)} className="bg-[#ff4655] px-5 py-2 text-xs font-bold text-white">
                  再読み込みを試す
                </button>
              </div>
            </div>
          </div>
        );
    }
  };

  const dims = VIEWPORT_DIMS[viewportPreset];
  const groups = useMemo(() => {
    const map = new Map<string, PreviewScreenDef[]>();
    for (const s of PREVIEW_SCREENS) {
      const list = map.get(s.group) || [];
      list.push(s);
      map.set(s.group, list);
    }
    return Array.from(map.entries());
  }, []);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-[#05080d] text-[#ece8e1]">
      {/* Target Viewport Stage */}
      <div
        className="relative overflow-hidden bg-[#0b111a] shadow-2xl"
        style={
          dims
            ? { width: `min(100vw, ${dims.w}px)`, height: `min(100vh, ${dims.h}px)`, border: '1px solid rgba(24,230,184,0.45)' }
            : { width: '100vw', height: '100vh' }
        }
      >
        {renderStage()}
      </div>

      {/* Collapsible Floating Dev UI Preview Controls */}
      {!drawerOpen ? (
        !cleanMode ? (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="fixed bottom-3 left-3 z-[260] cursor-pointer border border-[#18e6b8]/70 bg-[#08121a]/95 px-3 py-1.5 font-mono text-[11px] font-bold tracking-wider text-[#18e6b8] shadow-xl hover:bg-[#102430]"
          >
            DEV UI PREVIEW · {screenId} · {fps.fps} FPS
          </button>
        ) : null
      ) : (
        <aside className="fixed bottom-3 left-3 top-3 z-[260] flex w-80 flex-col border border-[#18e6b8]/55 bg-[#081018]/96 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/12 px-3 py-2.5">
            <div>
              <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-[#18e6b8]">
                DEV ONLY · UI PREVIEW MODE
              </div>
              <div className="text-[10px] text-[#9fb2c5]">本番データ非汚染 · 実表示QAツール</div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="cursor-pointer border border-white/20 px-2 py-0.5 text-[10px] text-white/80 hover:bg-white/10"
              >
                最小化
              </button>
              <button
                type="button"
                onClick={onExit}
                className="cursor-pointer bg-[#ff4655] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#ff5e6c]"
              >
                終了
              </button>
            </div>
          </div>

          {/* Live Metrics & Actions */}
          <div className="space-y-2 border-b border-white/12 p-2.5 text-[11px]">
            <div className="flex items-center justify-between font-mono">
              <span>UI LOOP FPS: <strong className="text-[#18e6b8]">{fps.fps}</strong> ({fps.frameMs}ms)</span>
              <span>ERR: <strong className={errors.length > 0 ? 'text-[#ff4655]' : 'text-emerald-300'}>{errors.length}</strong></span>
            </div>
            <div className="flex flex-wrap gap-1">
              {(['native', '1920x1080', '1440x900', '1280x720', '1024x768'] as ViewportPreset[]).map((vp) => (
                <button
                  key={vp}
                  type="button"
                  onClick={() => setViewportPreset(vp)}
                  className={`cursor-pointer border px-1.5 py-0.5 font-mono text-[10px] ${
                    viewportPreset === vp ? 'border-[#18e6b8] bg-[#18e6b8]/20 text-[#18e6b8]' : 'border-white/15 text-white/70'
                  }`}
                >
                  {vp}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setAnimNonce((n) => n + 1)}
                className="flex-1 cursor-pointer border border-amber-400/50 bg-amber-400/15 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-400/25"
              >
                ▶ 演出再再生
              </button>
              <button
                type="button"
                onClick={exportReportJson}
                className="flex-1 cursor-pointer border border-[#18e6b8]/60 bg-[#18e6b8]/15 py-1 text-[10px] font-bold text-[#18e6b8] hover:bg-[#18e6b8]/25"
              >
                JSON検証出力
              </button>
            </div>
          </div>

          {/* Per-screen QA status & note */}
          <div className="border-b border-white/12 bg-[#0b1520] p-2.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-bold text-white">{screenId}</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setStatuses((s) => ({ ...s, [screenId]: 'pass' }))}
                  className={`cursor-pointer px-1.5 py-0.5 text-[10px] font-bold ${statuses[screenId] === 'pass' ? 'bg-emerald-500 text-black' : 'bg-white/10 text-emerald-300'}`}
                >
                  PASS
                </button>
                <button
                  type="button"
                  onClick={() => setStatuses((s) => ({ ...s, [screenId]: 'issue' }))}
                  className={`cursor-pointer px-1.5 py-0.5 text-[10px] font-bold ${statuses[screenId] === 'issue' ? 'bg-[#ff4655] text-white' : 'bg-white/10 text-[#ff8b94]'}`}
                >
                  ISSUE
                </button>
              </div>
            </div>
            <input
              type="text"
              placeholder="確認メモを入力..."
              value={notes[screenId] || ''}
              onChange={(e) => setNotes((n) => ({ ...n, [screenId]: e.target.value }))}
              className="mt-1.5 w-full border border-white/15 bg-[#070d14] px-2 py-1 text-[11px] text-white focus:border-[#18e6b8] focus:outline-none"
            />
          </div>

          {/* All 40 Preview Targets */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5">
            {groups.map(([group, items]) => (
              <div key={group}>
                <div className="mb-1 font-mono text-[10px] font-bold tracking-wider text-[#8ea3b8]">
                  {group}
                </div>
                <div className="space-y-1">
                  {items.map((item) => {
                    const active = item.id === screenId;
                    const st = statuses[item.id];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setScreenId(item.id);
                          setAnimNonce((n) => n + 1);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between border px-2 py-1 text-left text-[11px] ${
                          active
                            ? 'border-[#18e6b8] bg-[#18e6b8]/18 font-bold text-white'
                            : 'border-white/10 bg-white/[0.03] text-[#cbd5e1] hover:border-white/30'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {st && (
                          <span className={`ml-1 font-mono text-[9px] font-bold ${st === 'pass' ? 'text-emerald-300' : 'text-[#ff4655]'}`}>
                            {st.toUpperCase()}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Captured Runtime Error Log */}
          {errors.length > 0 && (
            <div className="max-h-28 overflow-y-auto border-t border-[#ff4655]/50 bg-[#1a0b10] p-2 font-mono text-[10px] text-[#ffb3ba]">
              {errors.slice(-5).map((e, i) => (
                <div key={i} className="truncate">
                  [{e.time}] {e.source}: {e.message}
                </div>
              ))}
            </div>
          )}
        </aside>
      )}
    </div>
  );
};
