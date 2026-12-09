import React, { useEffect, useState } from 'react';
import { MAP_IDS, MAPS_DATA } from '../game/mapsData';
import type { ParticipantRole } from '../game/netTypes';
import {
  fetchOnlineCustomRooms,
  generateRoomCode,
  OnlineCustomRoomListing,
  subscribeOnlineCustomRooms,
} from '../game/supabaseOnline';
import type {
  BotDifficulty,
  CustomMatchConfig,
  CustomModePreset,
  CustomRoomVisibility,
  MapPreference,
} from '../game/types';

interface CustomMatchViewProps {
  onStartLocalCustom: (config: CustomMatchConfig) => void;
  onCreateOnlineRoom: (
    roomId: string,
    config: CustomMatchConfig,
    fillBots: boolean,
    visibility: CustomRoomVisibility
  ) => Promise<void> | void;
  onJoinOnlineRoom?: (roomId: string, role: ParticipantRole) => Promise<void> | void;
  onLaunchPracticeRange?: () => void;
  customRoomError?: string | null;
  onClearError?: () => void;
}

const DEFAULT_CUSTOM_CONFIG: CustomMatchConfig = {
  mapPref: 'random',
  mode: 'tactical',
  modePreset: 'standard',
  maxRoundsToWin: 13,
  teamSize: 5,
  botCount: 9,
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
  autoBalance: false,
  roomVisibility: 'open',
  roundTimeSec: 100,
  buyTimeSec: 15,
  deathmatchTarget: 40,
};

const MODE_PRESETS: Array<{
  id: CustomModePreset;
  label: string;
  sub: string;
}> = [
  { id: 'standard', label: 'スタンダード', sub: '13勝先取 · 12R攻守交代' },
  { id: 'swiftplay', label: 'スイフトプレイ', sub: '5勝先取 · 4R攻守交代' },
  { id: 'deathmatch', label: 'デスマッチ', sub: '個人戦 · 40キル先取' },
];

export const CustomMatchView: React.FC<CustomMatchViewProps> = ({
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onLaunchPracticeRange,
  customRoomError,
  onClearError,
}) => {
  const [cfg, setCfg] = useState<CustomMatchConfig>(DEFAULT_CUSTOM_CONFIG);
  const [visibility, setVisibility] = useState<CustomRoomVisibility>('open');
  const [roomCode, setRoomCode] = useState(() => generateRoomCode('VAL'));
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [busyAction, setBusyAction] = useState<'create' | 'join' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [openRooms, setOpenRooms] = useState<OnlineCustomRoomListing[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);

  const patch = (p: Partial<CustomMatchConfig>) =>
    setCfg((prev) => ({ ...prev, ...p }));

  const activeError = customRoomError || localError;

  const clearErrors = () => {
    setLocalError(null);
    onClearError?.();
  };

  useEffect(() => {
    setLoadingRooms(true);
    const unsub = subscribeOnlineCustomRooms(
      (rooms) => {
        setOpenRooms(rooms);
        setLoadingRooms(false);
      },
      (errMsg) => {
        setLocalError(errMsg);
        setLoadingRooms(false);
      }
    );
    return () => unsub();
  }, []);

  const handleSelectModePreset = (preset: CustomModePreset) => {
    if (preset === 'standard') {
      patch({
        mode: 'tactical',
        modePreset: 'standard',
        maxRoundsToWin: 13,
        roundTimeSec: 100,
        buyTimeSec: 15,
      });
    } else if (preset === 'swiftplay') {
      patch({
        mode: 'tactical',
        modePreset: 'swiftplay',
        maxRoundsToWin: 5,
        roundTimeSec: 95,
        buyTimeSec: 12,
      });
    } else {
      patch({
        mode: 'deathmatch',
        modePreset: 'deathmatch',
        maxRoundsToWin: 1,
        deathmatchTarget: 40,
      });
    }
  };

  const handleRefreshRooms = async () => {
    setLoadingRooms(true);
    try {
      const list = await fetchOnlineCustomRooms();
      setOpenRooms(list);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : '公開カスタムルーム一覧の更新に失敗しました。'
      );
    } finally {
      setLoadingRooms(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCreateRoom = async () => {
    clearErrors();
    const cleanCode = roomCode.trim().toUpperCase() || generateRoomCode('VAL');
    setRoomCode(cleanCode);
    setBusyAction('create');
    try {
      const finalCfg: CustomMatchConfig = {
        ...cfg,
        roomVisibility: visibility,
        autoBalance: Boolean(cfg.autoBalance),
      };
      await onCreateOnlineRoom(cleanCode, finalCfg, Boolean(cfg.autoBalance), visibility);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'カスタムルームの作成に失敗しました。'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinRoom = async (code: string, role: ParticipantRole) => {
    clearErrors();
    const clean = code.trim().toUpperCase();
    if (!clean) {
      setLocalError('参加するルームコードを入力してください（例: VAL-4829）。');
      return;
    }
    if (!onJoinOnlineRoom) return;
    setBusyAction('join');
    try {
      await onJoinOnlineRoom(clean, role);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'カスタムルームへの参加に失敗しました。'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const previewMap =
    cfg.mapPref !== 'random' && MAPS_DATA[cfg.mapPref] ? MAPS_DATA[cfg.mapPref] : null;
  const activePreset: CustomModePreset =
    cfg.modePreset ||
    (cfg.mode === 'deathmatch'
      ? 'deathmatch'
      : cfg.maxRoundsToWin >= 13
      ? 'standard'
      : 'swiftplay');

  return (
    <div className="mx-auto flex h-full w-full max-w-[1400px] flex-col gap-4 overflow-y-auto px-6 py-5 text-[#ece8e1]">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-3.5">
        <div>
          <div className="font-mono text-[10px] font-bold tracking-[0.28em] text-[#ff4655]">
            CUSTOM GAME · SUPABASE REALTIME SYNC
          </div>
          <h2 className="mt-1 font-valorant text-4xl font-bold leading-none tracking-wider text-white">
            カスタムゲーム
          </h2>
          <p className="mt-1 text-xs text-[#9fb2c5]">
            オープン公開・クローズド招待ルームの作成、5v5＋観戦スロット移動、チート機能・オーバータイム設定を全参加者へリアルタイム同期します。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onLaunchPracticeRange && (
            <button
              type="button"
              onClick={onLaunchPracticeRange}
              className="cursor-pointer border border-[#65e8cb]/50 bg-[#65e8cb]/12 px-4 py-2.5 text-xs font-bold tracking-wider text-[#65e8cb] transition hover:bg-[#65e8cb]/22 whitespace-nowrap"
            >
              射撃場 (プラクティス)
            </button>
          )}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleCreateRoom()}
            className="cursor-pointer bg-[#ff4655] px-7 py-2.5 font-valorant text-2xl font-bold leading-none tracking-[0.14em] text-white transition hover:bg-[#ff5c6a] disabled:opacity-50 whitespace-nowrap"
          >
            {busyAction === 'create' ? '作成中...' : 'カスタムロビーを作成 (対人戦)'}
          </button>
        </div>
      </div>

      {/* Explicit Error Alert Banner */}
      {activeError && (
        <div className="flex items-center justify-between gap-3 border border-[#ff4655] bg-[#2a1117]/95 px-4 py-2.5 text-xs text-[#ffd0d4]">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[10px] font-bold tracking-widest text-[#ff4655]">
              ERROR
            </span>
            <span className="font-semibold">{activeError}</span>
          </div>
          <button
            type="button"
            onClick={clearErrors}
            className="cursor-pointer border border-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white/80 hover:bg-white/10"
          >
            閉じる
          </button>
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT: Room Creation & Authentic VALORANT Custom Settings */}
        <div className="space-y-4 border border-white/12 bg-[#0d1622]/92 p-5 lg:col-span-7">
          {/* Room Code + Open/Closed Visibility */}
          <div className="grid grid-cols-1 gap-3 border-b border-white/10 pb-4 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <div className="mb-1.5 text-[11px] font-bold tracking-wider text-[#9fb2c5]">
                ルーム公開設定
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVisibility('open');
                    patch({ roomVisibility: 'open' });
                  }}
                  className={`cursor-pointer border px-3 py-2 text-left transition ${
                    visibility === 'open'
                      ? 'border-[#65e8cb] bg-[#65e8cb]/15 text-white'
                      : 'border-white/15 bg-[#08101a] text-[#9fb2c5] hover:bg-white/5'
                  }`}
                >
                  <div className="text-xs font-bold">オープン</div>
                  <div className="text-[10px] text-white/60">公開一覧に表示</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVisibility('closed');
                    patch({ roomVisibility: 'closed' });
                  }}
                  className={`cursor-pointer border px-3 py-2 text-left transition ${
                    visibility === 'closed'
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/15 bg-[#08101a] text-[#9fb2c5] hover:bg-white/5'
                  }`}
                >
                  <div className="text-xs font-bold">クローズド</div>
                  <div className="text-[10px] text-white/60">コード・招待限定</div>
                </button>
              </div>
            </div>

            <div className="sm:col-span-6">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold tracking-wider text-[#9fb2c5]">
                <span>ルームコード</span>
                <button
                  type="button"
                  onClick={() => setRoomCode(generateRoomCode('VAL'))}
                  className="cursor-pointer text-[10px] text-[#65e8cb] hover:underline"
                >
                  再生成
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(
                      e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9-]/g, '')
                        .slice(0, 14)
                    )
                  }
                  className="w-full border border-white/18 bg-[#08101a] px-3 py-2 font-mono text-sm font-bold tracking-widest text-white focus:border-[#65e8cb] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="cursor-pointer border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 whitespace-nowrap"
                >
                  {copiedCode ? 'コピー済' : 'コピー'}
                </button>
              </div>
            </div>
          </div>

          {/* Mode Selection */}
          <div>
            <div className="mb-2 text-[11px] font-bold tracking-[0.2em] text-[#65e8cb]">
              MODE · ゲームモード
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {MODE_PRESETS.map((m) => {
                const selected = activePreset === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectModePreset(m.id)}
                    className={`cursor-pointer border px-3 py-2.5 text-left transition ${
                      selected
                        ? 'border-[#ff4655] bg-[#ff4655]/18 text-white'
                        : 'border-white/12 bg-[#08101a] text-[#9fb2c5] hover:bg-white/5'
                    }`}
                  >
                    <div className="text-xs font-black tracking-wider text-white">{m.label}</div>
                    <div className="mt-0.5 text-[10px] text-white/65">{m.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Map Selection + Preview */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label
                htmlFor="custom-map-select"
                className="mb-1.5 block text-[11px] font-bold tracking-[0.2em] text-[#65e8cb]"
              >
                MAP · マップ選択（全{MAP_IDS.length}マップ対応）
              </label>
              <select
                id="custom-map-select"
                value={cfg.mapPref}
                onChange={(e) => patch({ mapPref: e.target.value as MapPreference })}
                className="w-full cursor-pointer border border-[#65e8cb]/55 bg-[#08101a] px-3 py-2 text-sm font-bold text-white focus:border-[#ff4655] focus:outline-none"
              >
                <option value="random" className="bg-[#08101a] text-white">
                  ランダム選出（全{MAP_IDS.length}マップ）
                </option>
                {MAP_IDS.map((id) => {
                  const m = MAPS_DATA[id];
                  return (
                    <option key={id} value={id} className="bg-[#08101a] text-white">
                      {m.codename} ({m.nameJa}) — {m.sites.length}サイト
                    </option>
                  );
                })}
              </select>

              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-[#9fb2c5]">
                    <span>{cfg.mode === 'deathmatch' ? '目標キル' : '勝利先取'}</span>
                    <span className="font-mono font-bold text-[#65e8cb]">
                      {cfg.mode === 'deathmatch'
                        ? `${cfg.deathmatchTarget}K`
                        : `${cfg.maxRoundsToWin}R`}
                    </span>
                  </div>
                  {cfg.mode === 'deathmatch' ? (
                    <input
                      type="range"
                      min={10}
                      max={50}
                      step={5}
                      value={cfg.deathmatchTarget}
                      onChange={(e) => patch({ deathmatchTarget: Number(e.target.value) })}
                      className="w-full accent-[#ff4655]"
                    />
                  ) : (
                    <input
                      type="range"
                      min={1}
                      max={13}
                      value={cfg.maxRoundsToWin}
                      onChange={(e) => patch({ maxRoundsToWin: Number(e.target.value) })}
                      className="w-full accent-[#ff4655]"
                    />
                  )}
                </div>

                <div>
                  <div className="mb-1 text-[11px] text-[#9fb2c5]">BOT難易度</div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['easy', 'normal', 'hard', 'radiant'] as BotDifficulty[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => patch({ botDifficulty: d })}
                        className={`cursor-pointer border py-1 text-[10px] font-bold uppercase ${
                          cfg.botDifficulty === d
                            ? 'border-[#65e8cb] bg-[#65e8cb]/20 text-white'
                            : 'border-white/15 bg-[#08101a] text-[#7f93a8]'
                        }`}
                      >
                        {d === 'radiant' ? 'RAD' : d.slice(0, 4)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden border border-white/15 bg-[#08101a] p-3.5 sm:col-span-6">
              {previewMap ? (
                <img
                  src={previewMap.splashUrl}
                  alt={previewMap.codename}
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                />
              ) : (
                <div
                  className="pointer-events-none absolute inset-0 opacity-30"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(24,230,184,0.22) 0%, rgba(15,25,35,0.92) 55%, rgba(255,70,85,0.22) 100%)',
                  }}
                />
              )}
              <div className="relative z-10 flex h-full flex-col justify-between">
                <div>
                  <div className="font-mono text-[10px] font-bold tracking-widest text-[#65e8cb]">
                    {previewMap ? previewMap.coordinates : `RANDOM POOL · ${MAP_IDS.length} MAPS`}
                  </div>
                  <div className="mt-0.5 font-valorant text-3xl font-bold leading-none text-white">
                    {previewMap
                      ? `${previewMap.codename} (${previewMap.nameJa})`
                      : 'RANDOM MAP'}
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[#d7e1ec]">
                  {previewMap
                    ? previewMap.tacticalDescription
                    : `試合開始時に全${MAP_IDS.length}種類の3Dマップからランダムに選出されます。`}
                </p>
              </div>
            </div>
          </div>

          {/* Authentic VALORANT Custom Options (ON / OFF) */}
          <div className="border-t border-white/10 pt-3.5">
            <div className="mb-2.5 text-[11px] font-bold tracking-[0.2em] text-[#65e8cb]">
              CUSTOM OPTIONS · カスタムオプション
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {/* Allow Cheats */}
              <button
                type="button"
                onClick={() => patch({ allowCheats: !cfg.allowCheats })}
                className={`cursor-pointer border px-3 py-2.5 text-left transition ${
                  cfg.allowCheats
                    ? 'border-[#65e8cb] bg-[#65e8cb]/15 text-white'
                    : 'border-white/12 bg-[#08101a] text-[#9fb2c5] hover:bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-white">チート許可</span>
                  <span
                    className={`font-mono text-[11px] ${
                      cfg.allowCheats ? 'text-[#65e8cb]' : 'text-white/45'
                    }`}
                  >
                    {cfg.allowCheats ? 'ON' : 'OFF'}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-white/60">
                  試合中ESCメニューで無敵・無限弾薬・強制終了を解放
                </div>
              </button>

              {/* Overtime Win by Two */}
              <button
                type="button"
                onClick={() => patch({ overtimeWinByTwo: !cfg.overtimeWinByTwo })}
                className={`cursor-pointer border px-3 py-2.5 text-left transition ${
                  cfg.overtimeWinByTwo
                    ? 'border-[#65e8cb] bg-[#65e8cb]/15 text-white'
                    : 'border-amber-400/50 bg-amber-500/10 text-amber-100'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-white">オーバータイム</span>
                  <span className="font-mono text-[11px] text-[#65e8cb]">
                    {cfg.overtimeWinByTwo ? '2本差決着' : 'サドンデス'}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-white/60">
                  {cfg.overtimeWinByTwo
                    ? '同点時は2本差がつくまで攻守交代して延長'
                    : '最終ラウンド1本勝負（サドンデス）'}
                </div>
              </button>

              {/* Auto Balance / Bot Fill */}
              <button
                type="button"
                onClick={() => patch({ autoBalance: !cfg.autoBalance })}
                className={`cursor-pointer border px-3 py-2.5 text-left transition ${
                  cfg.autoBalance
                    ? 'border-[#65e8cb] bg-[#65e8cb]/15 text-white'
                    : 'border-white/12 bg-[#08101a] text-[#9fb2c5] hover:bg-white/5'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-white">オートバランス</span>
                  <span
                    className={`font-mono text-[11px] ${
                      cfg.autoBalance ? 'text-[#65e8cb]' : 'text-white/45'
                    }`}
                  >
                    {cfg.autoBalance ? 'ON' : 'OFF'}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-white/60">
                  {cfg.autoBalance
                    ? '試合開始時に空き枠へAIボットを自動補充'
                    : '手動配置したプレイヤー・BOTのみで対戦'}
                </div>
              </button>
            </div>

            {/* Extra Tactical Modifiers */}
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { key: 'unrestrictedBuy', label: '購入制限解除' },
                  { key: 'friendlyFire', label: 'FF (味方誤射)' },
                  { key: 'infiniteAmmo', label: '無限弾薬' },
                  { key: 'infiniteAbilities', label: '無限アビリティ' },
                ] as const
              ).map((mod) => {
                const enabled = Boolean(cfg[mod.key]);
                return (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => patch({ [mod.key]: !enabled })}
                    className={`flex cursor-pointer items-center justify-between border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      enabled
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-[#08101a] text-[#9fb2c5] hover:bg-white/5'
                    }`}
                  >
                    <span>{mod.label}</span>
                    <span className="font-mono text-[10px]">{enabled ? 'ON' : 'OFF'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT: Join by Room Code + Real-Time Public Open Rooms Browser */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          {/* Direct Room Code Join */}
          <div className="border border-white/12 bg-[#0d1622]/92 p-5">
            <div className="text-[11px] font-bold tracking-[0.22em] text-[#65e8cb]">
              JOIN BY CODE · ルームコードで参加
            </div>
            <p className="mt-1 text-xs text-[#9fb2c5]">
              ホストから共有されたルームコード（例: VAL-4829）を入力して、オープン・クローズド問わず同じロビーへ合流できます。
            </p>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => {
                  clearErrors();
                  setJoinCodeInput(
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9-]/g, '')
                      .slice(0, 14)
                  );
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && joinCodeInput.trim()) {
                    void handleJoinRoom(joinCodeInput, 'player');
                  }
                }}
                placeholder="例: VAL-4829"
                className="w-full border border-white/20 bg-[#08101a] px-3 py-2 font-mono text-sm font-bold tracking-widest text-white placeholder-white/30 focus:border-[#65e8cb] focus:outline-none"
              />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleJoinRoom(joinCodeInput, 'player')}
                className="cursor-pointer bg-[#65e8cb] py-2 text-xs font-black tracking-wider text-[#0f1923] transition hover:bg-[#84f3da] disabled:opacity-50"
              >
                {busyAction === 'join' ? '接続中...' : 'プレイヤー参加'}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleJoinRoom(joinCodeInput, 'spectator')}
                className="cursor-pointer border border-amber-400/50 bg-amber-500/15 py-2 text-xs font-bold tracking-wider text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
              >
                観戦として参加
              </button>
            </div>
          </div>

          {/* Live Public Open Custom Rooms Directory */}
          <div className="flex flex-1 flex-col border border-white/12 bg-[#0d1622]/92 p-5">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <div className="text-[11px] font-bold tracking-[0.22em] text-[#65e8cb]">
                  OPEN CUSTOM ROOMS ({openRooms.length})
                </div>
                <div className="text-[11px] text-[#9fb2c5]">
                  公開カスタムロビー一覧（リアルタイム同期）
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshRooms()}
                className="cursor-pointer border border-white/18 bg-white/8 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/15"
              >
                {loadingRooms ? '更新中...' : '更新'}
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto" style={{ maxHeight: 320 }}>
              {openRooms.length === 0 ? (
                <div className="flex h-36 flex-col items-center justify-center border border-dashed border-white/12 bg-[#08101a]/70 p-4 text-center text-xs text-[#7f93a8]">
                  <div>現在公開中のカスタムロビーはありません</div>
                  <div className="mt-1 text-[11px] text-white/45">
                    左の「カスタムロビーを作成」からオープンルームを作成するとここに即座に表示されます。
                  </div>
                </div>
              ) : (
                openRooms.map((room) => {
                  const mInfo = MAPS_DATA[room.mapId] || MAPS_DATA.ascent;
                  const modeLabel =
                    room.mode === 'deathmatch'
                      ? 'デスマッチ'
                      : room.modePreset === 'standard'
                      ? 'スタンダード'
                      : 'カスタム';
                  return (
                    <div
                      key={room.roomCode}
                      className="flex items-center justify-between gap-3 border border-white/12 bg-[#08101a] px-3.5 py-2.5 transition hover:border-[#65e8cb]/50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-black tracking-wider text-white">
                            {room.roomCode}
                          </span>
                          <span className="text-[11px] font-bold text-[#65e8cb]">
                            {mInfo.codename} ({mInfo.nameJa})
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#9fb2c5]">
                          HOST: {room.hostDisplayTag} · {modeLabel}
                          {typeof room.playerCount === 'number'
                            ? ` · ${room.playerCount}/${room.maxPlayers ?? 10}`
                            : ''}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleJoinRoom(room.roomCode, 'player')}
                          className="cursor-pointer bg-[#65e8cb] px-3 py-1.5 text-[11px] font-black text-[#0f1923] hover:bg-[#84f3da] disabled:opacity-50"
                        >
                          参加
                        </button>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleJoinRoom(room.roomCode, 'spectator')}
                          className="cursor-pointer border border-amber-400/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                        >
                          観戦
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
