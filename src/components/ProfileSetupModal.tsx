import React, { useState } from 'react';
import { isSupabaseActive } from '../game/supabaseConfig';
import { sanitizePlayerTag } from '../game/socialClient';

interface ProfileSetupModalProps {
  open: boolean;
  initialName: string;
  initialTag: string;
  allowCancel?: boolean;
  onSave: (name: string, tag: string) => void;
  onClose?: () => void;
}

export const ProfileSetupModal: React.FC<ProfileSetupModalProps> = ({
  open,
  initialName,
  initialTag,
  allowCancel = false,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState(initialName);
  const [tag, setTag] = useState(initialTag);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const supabaseOnline = isSupabaseActive();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 16);
    const cleanTag = sanitizePlayerTag(tag);
    if (cleanName.length < 2) {
      setError('プレイヤー名は2文字以上で入力してください');
      return;
    }
    setError(null);
    onSave(cleanName, cleanTag);
  };

  const handleRandomTag = () => {
    const presets = ['JP1', 'JPN', 'VAL', 'ACE'];
    const usePreset = Math.random() < 0.35;
    setTag(
      usePreset
        ? presets[Math.floor(Math.random() * presets.length)]
        : String(Math.floor(1000 + Math.random() * 9000))
    );
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-[#060b12]/88 p-4 backdrop-blur-md">
      <div className="w-full max-w-md border border-white/20 bg-[#0f1923] shadow-2xl">
        {/* Top Accent Strip */}
        <div className="h-1 w-full bg-[#ff4655]" />

        <div className="p-6">
          <div className="text-[10px] font-bold tracking-[0.28em] text-[#18E6B8]">
            PLAYER ACCOUNT · RIOT ID SETUP
          </div>
          <h2 className="mt-1 font-valorant text-4xl font-bold leading-none tracking-wider text-[#ece8e1]">
            プレイヤーID設定
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#9fb2c5]">
            フレンド検索やパーティー招待、オンラインマッチで使用するプレイヤー名とタグ（例:{' '}
            <span className="font-mono font-bold text-[#ece8e1]">7ilxs#JP1</span>
            ）を設定してください。
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-7">
                <label className="mb-1 block text-[11px] font-bold tracking-wider text-[#cbd5e1]">
                  プレイヤー名
                </label>
                <input
                  type="text"
                  maxLength={16}
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例: 7ilxs"
                  className="w-full border border-white/20 bg-[#081018] px-3 py-2 text-sm font-bold text-white placeholder-slate-500 focus:border-[#18E6B8] focus:outline-none"
                />
              </div>

              <div className="col-span-5">
                <label className="mb-1 flex items-center justify-between text-[11px] font-bold tracking-wider text-[#cbd5e1]">
                  <span>タグ (最大4文字)</span>
                  <button
                    type="button"
                    onClick={handleRandomTag}
                    className="cursor-pointer text-[10px] text-[#18E6B8] hover:underline"
                  >
                    ランダム
                  </button>
                </label>
                <div className="flex items-center border border-white/20 bg-[#081018] focus-within:border-[#18E6B8]">
                  <span className="pl-2.5 font-mono text-sm font-bold text-[#7f93a8]">#</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={tag}
                    onChange={(e) => setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="JP1"
                    className="w-full bg-transparent px-1.5 py-2 font-mono text-sm font-bold uppercase text-[#18E6B8] placeholder-slate-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Live Preview */}
            <div className="flex items-center justify-between border border-white/10 bg-[#091119] px-3.5 py-2.5">
              <div>
                <div className="text-[10px] tracking-widest text-[#7f93a8]">DISPLAY ID</div>
                <div className="font-mono text-base font-bold tracking-wide text-white">
                  {name.trim() || 'AGENT'}
                  <span className="text-[#18E6B8]">#{sanitizePlayerTag(tag)}</span>
                </div>
              </div>
              <div className="text-right text-[10px] text-[#9fb2c5]">
                {supabaseOnline ? (
                  <span className="font-bold text-[#18E6B8]">Supabase クラウド同期</span>
                ) : (
                  <span>ローカルゲストモード（PeerJS対応）</span>
                )}
              </div>
            </div>

            {error && (
              <div className="border border-[#ff4655]/50 bg-[#ff4655]/15 px-3 py-2 text-xs font-semibold text-[#ff8e97]">
                {error}
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              {allowCancel && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold text-[#cbd5e1] hover:bg-white/15"
                >
                  キャンセル
                </button>
              )}
              <button
                type="submit"
                className="flex-1 cursor-pointer bg-[#ff4655] py-2.5 font-valorant text-2xl font-bold leading-none tracking-[0.16em] text-white transition hover:bg-[#e13b49]"
              >
                SAVE PROFILE · 開始
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
