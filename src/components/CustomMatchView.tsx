import React, { useState } from 'react';
import { MAPS_DATA, MAP_IDS } from '../game/mapsData';
import type { BotDifficulty, CustomMatchConfig, MapPreference } from '../game/types';

interface CustomMatchViewProps {
  onStartLocalCustom: (config: CustomMatchConfig) => void;
  onCreateOnlineRoom: (roomId: string, config: CustomMatchConfig, fillBots: boolean) => void;
}

const DEFAULT_CUSTOM_CONFIG: CustomMatchConfig = {
  mapPref: 'ascent',
  mode: 'tactical',
  maxRoundsToWin: 5,
  teamSize: 5,
  botCount: 5,
  botDifficulty: 'normal',
  startCredits: 800,
  unrestrictedBuy: false,
  friendlyFire: false,
  infiniteAmmo: false,
  infiniteAbilities: false,
  roundTimeSec: 95,
  buyTimeSec: 12,
  deathmatchTarget: 20,
};

export const CustomMatchView: React.FC<CustomMatchViewProps> = ({
  onStartLocalCustom,
  onCreateOnlineRoom,
}) => {
  const [cfg, setCfg] = useState<CustomMatchConfig>(DEFAULT_CUSTOM_CONFIG);
  const [roomCode, setRoomCode] = useState(() => `RP-${Math.floor(1000 + Math.random() * 9000)}`);
  const [onlineFillBots, setOnlineFillBots] = useState(true);

  const patch = (p: Partial<CustomMatchConfig>) => setCfg((prev) => ({ ...prev, ...p }));

  return (
    <div className="mx-auto flex h-full w-full max-w-[1360px] flex-col gap-5 overflow-y-auto px-6 py-6 text-white">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="text-[11px] font-bold tracking-[0.28em] text-[#ff4655]">
            CUSTOM MATCH
          </div>
          <h2 className="mt-1 text-3xl font-black tracking-tight">カスタムマッチ設定</h2>
          <p className="mt-1 text-xs text-white/60">
            すべてのルール設定はローカル対戦・オンライン5v5カスタムルーム双方へリアルタイム同期されます。
          </p>
        </div>

        <button
          type="button"
          onClick={() => onStartLocalCustom(cfg)}
          className="bg-[#ff4655] px-7 py-3 text-sm font-black tracking-[0.18em] text-white transition hover:bg-[#ff5c6a]"
        >
          カスタムマッチを開始
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Match Rules */}
        <div className="space-y-4 border border-white/10 bg-[#0d1622]/90 p-5 lg:col-span-8">
          <div className="text-[11px] font-bold tracking-[0.22em] text-cyan-300">
            MATCH RULES
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Map */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-white/75">マップ</label>
              <select
                value={cfg.mapPref}
                onChange={(e) => patch({ mapPref: e.target.value as MapPreference })}
                className="w-full border border-white/15 bg-[#08101a] px-3 py-2 text-sm text-white"
              >
                <option value="random">ランダム</option>
                {MAP_IDS.map((mId) => (
                  <option key={mId} value={mId}>
                    {MAPS_DATA[mId].nameJa} ({MAPS_DATA[mId].codename})
                  </option>
                ))}
              </select>
            </div>

            {/* Mode */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-white/75">ゲームモード</label>
              <div className="grid grid-cols-2 gap-2">
                {(['tactical', 'deathmatch'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => patch({ mode: m })}
                    className={`border px-3 py-2 text-xs font-bold tracking-wider ${
                      cfg.mode === m
                        ? 'border-[#ff4655] bg-[#ff4655]/20 text-white'
                        : 'border-white/15 bg-black/30 text-white/65 hover:bg-white/5'
                    }`}
                  >
                    {m === 'tactical' ? 'TACTICAL (スパイク)' : 'DEATHMATCH'}
                  </button>
                ))}
              </div>
            </div>

            {/* Rounds to win / DM target */}
            {cfg.mode === 'tactical' ? (
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-bold text-white/75">勝利必要ラウンド数</span>
                  <span className="font-mono text-cyan-300">{cfg.maxRoundsToWin} 先取</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={13}
                  value={cfg.maxRoundsToWin}
                  onChange={(e) => patch({ maxRoundsToWin: Number(e.target.value) })}
                  className="w-full accent-[#ff4655]"
                />
              </div>
            ) : (
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-bold text-white/75">デスマッチ目標キル数</span>
                  <span className="font-mono text-cyan-300">{cfg.deathmatchTarget} KILLS</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={40}
                  step={5}
                  value={cfg.deathmatchTarget}
                  onChange={(e) => patch({ deathmatchTarget: Number(e.target.value) })}
                  className="w-full accent-[#ff4655]"
                />
              </div>
            )}

            {/* Team Size */}
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-bold text-white/75">チーム人数上限</span>
                <span className="font-mono text-cyan-300">
                  {cfg.teamSize}v{cfg.teamSize}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                value={cfg.teamSize}
                onChange={(e) => patch({ teamSize: Number(e.target.value) })}
                className="w-full accent-[#ff4655]"
              />
            </div>

            {/* Bot Count */}
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-bold text-white/75">BOT合計数</span>
                <span className="font-mono text-cyan-300">{cfg.botCount} 体</span>
              </div>
              <input
                type="range"
                min={1}
                max={9}
                value={cfg.botCount}
                onChange={(e) => patch({ botCount: Number(e.target.value) })}
                className="w-full accent-[#ff4655]"
              />
            </div>

            {/* Bot Difficulty */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-white/75">BOT難易度</label>
              <div className="grid grid-cols-3 gap-2">
                {(['easy', 'normal', 'hard'] as BotDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => patch({ botDifficulty: d })}
                    className={`border py-1.5 text-xs font-bold uppercase ${
                      cfg.botDifficulty === d
                        ? 'border-cyan-400 bg-cyan-500/20 text-white'
                        : 'border-white/15 bg-black/30 text-white/60 hover:bg-white/5'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Start Credits */}
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-bold text-white/75">初期クレジット</span>
                <span className="font-mono text-cyan-300">¤{cfg.startCredits}</span>
              </div>
              <input
                type="range"
                min={800}
                max={9000}
                step={200}
                value={cfg.startCredits}
                onChange={(e) => patch({ startCredits: Number(e.target.value) })}
                className="w-full accent-[#ff4655]"
              />
            </div>

            {/* Timers */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-white/75">ラウンド時間</span>
                  <span className="font-mono text-cyan-300">{cfg.roundTimeSec}s</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={180}
                  step={5}
                  value={cfg.roundTimeSec}
                  onChange={(e) => patch({ roundTimeSec: Number(e.target.value) })}
                  className="w-full accent-[#ff4655]"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-white/75">購入時間</span>
                  <span className="font-mono text-cyan-300">{cfg.buyTimeSec}s</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={45}
                  step={1}
                  value={cfg.buyTimeSec}
                  onChange={(e) => patch({ buyTimeSec: Number(e.target.value) })}
                  className="w-full accent-[#ff4655]"
                />
              </div>
            </div>
          </div>

          {/* Modifiers */}
          <div className="border-t border-white/10 pt-4">
            <div className="mb-2.5 text-[11px] font-bold tracking-[0.2em] text-white/60">
              CUSTOM MODIFIERS
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[
                { key: 'unrestrictedBuy', label: '購入制限解除 (無料/常時)' },
                { key: 'friendlyFire', label: 'フレンドリーファイア' },
                { key: 'infiniteAmmo', label: '無限弾薬' },
                { key: 'infiniteAbilities', label: '無限アビリティ' },
              ].map((toggle) => {
                const k = toggle.key as keyof CustomMatchConfig;
                const enabled = Boolean(cfg[k]);
                return (
                  <button
                    key={toggle.key}
                    type="button"
                    onClick={() => patch({ [k]: !enabled } as Partial<CustomMatchConfig>)}
                    className={`border px-3 py-2.5 text-left text-xs font-bold transition ${
                      enabled
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-black/30 text-white/60 hover:bg-white/5'
                    }`}
                  >
                    <div className="text-[10px] tracking-widest">
                      {enabled ? 'ON' : 'OFF'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-white">{toggle.label}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Online 5v5 Room Launcher */}
        <div className="flex flex-col justify-between border border-white/10 bg-[#0d1622]/90 p-5 lg:col-span-4">
          <div className="space-y-4">
            <div>
              <div className="text-[11px] font-bold tracking-[0.22em] text-cyan-300">
                ONLINE 5v5 ROOM
              </div>
              <p className="mt-1 text-xs text-white/65">
                左で設定した勝利ラウンド数・クレジット・BOT難易度・カスタムモディファイアをそのままサーバーへ同期し、全参加クライアントへ即時反映します。
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-white/75">ルームID</label>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().slice(0, 16))}
                className="w-full border border-white/15 bg-[#08101a] px-3 py-2 font-mono text-sm tracking-widest text-white"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlineFillBots((v) => !v)}
              className={`flex w-full items-center justify-between border px-3 py-2.5 text-xs font-bold ${
                onlineFillBots
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                  : 'border-white/15 bg-black/30 text-white/65'
              }`}
            >
              <span>空き枠をBOTで補充 (最大5v5)</span>
              <span className="font-mono">{onlineFillBots ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="mt-6 space-y-2 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() =>
                onCreateOnlineRoom(roomCode.trim() || 'RP-CUSTOM', { ...cfg }, onlineFillBots)
              }
              className="w-full border border-cyan-400 bg-cyan-500/20 py-2.5 text-xs font-black tracking-[0.18em] text-cyan-200 transition hover:bg-cyan-500/30"
            >
              オンラインカスタムルームを作成 / 参加
            </button>
            <button
              type="button"
              onClick={() => setCfg(DEFAULT_CUSTOM_CONFIG)}
              className="w-full border border-white/15 bg-white/5 py-2 text-xs font-bold text-white/70 hover:bg-white/10"
            >
              設定をデフォルトに戻す
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
