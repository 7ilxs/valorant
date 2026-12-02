import React, { useEffect, useState } from 'react';
import {
  fetchRegisteredAccountsFromDb,
  type KnownAccountSummary,
} from '../game/accountSettingsStore';
import { isSupabaseActive } from '../game/supabaseConfig';
import {
  DUPLICATE_USER_TAG_PAIR_ERROR,
  hasDuplicateUserIdTagInList,
  type ProfileSaveResult,
  sanitizePlayerTag,
  type UserIdTagEntry,
} from '../game/socialClient';

interface ProfileSetupModalProps {
  open: boolean;
  initialName: string;
  initialTag: string;
  currentUserId?: string;
  existingUsers?: UserIdTagEntry[];
  allowCancel?: boolean;
  onSave: (name: string, tag: string) => Promise<ProfileSaveResult | void> | ProfileSaveResult | void;
  onSwitchAccount?: (account: { userId: string; name: string; tag: string }) => Promise<void> | void;
  onCreateNewAccount?: () => Promise<void> | void;
  onClose?: () => void;
}

export const ProfileSetupModal: React.FC<ProfileSetupModalProps> = ({
  open,
  initialName,
  initialTag,
  currentUserId = '',
  existingUsers = [],
  allowCancel = false,
  onSave,
  onSwitchAccount,
  onCreateNewAccount,
  onClose,
}) => {
  const [name, setName] = useState(initialName);
  const [tag, setTag] = useState(initialTag);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [registeredAccounts, setRegisteredAccounts] = useState<KnownAccountSummary[]>([]);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setTag(initialTag);
      setError(null);
      setSaving(false);
      let cancelled = false;
      void fetchRegisteredAccountsFromDb().then((list) => {
        if (!cancelled) {
          setRegisteredAccounts(list.filter((acc) => acc.userId !== currentUserId));
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [open, initialName, initialTag, currentUserId]);

  if (!open) return null;

  const supabaseOnline = isSupabaseActive();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanName = name.trim().replace(/#/g, '').slice(0, 16);
    const rawTag = tag
      .trim()
      .replace(/^#/, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 4);

    if (cleanName.length < 2) {
      setError('ユーザーIDは2文字以上で入力してください');
      return;
    }
    if (rawTag.length < 2) {
      setError('タグは2〜4文字の英数字で入力してください');
      return;
    }

    // 送信前チェック: 既存ユーザーと「ユーザーID + タグ」の両方が完全一致する場合のみブロック
    if (hasDuplicateUserIdTagInList(existingUsers, currentUserId, cleanName, rawTag)) {
      setError(DUPLICATE_USER_TAG_PAIR_ERROR);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const result = await onSave(cleanName, rawTag);
      if (result && !result.ok) {
        setError(result.error || DUPLICATE_USER_TAG_PAIR_ERROR);
      }
    } catch {
      setError('プロフィールの保存中にエラーが発生しました。もう一度お試しください。');
    } finally {
      setSaving(false);
    }
  };

  const handleRandomTag = () => {
    const presets = ['JP1', 'JPN', 'VAL', 'ACE'];
    const usePreset = Math.random() < 0.35;
    setTag(
      usePreset
        ? presets[Math.floor(Math.random() * presets.length)]
        : String(Math.floor(1000 + Math.random() * 9000))
    );
    setError(null);
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-[#060b12]/92 p-4">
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
            フレンド検索やパーティー招待、クロスヘア・グラフィック設定はアカウントごとに保存されます。
            （例: <span className="font-mono font-bold text-[#ece8e1]">7ilxs#JP1</span>）
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-12 gap-2.5">
              <div className="col-span-7">
                <label className="mb-1 block text-[11px] font-bold tracking-wider text-[#cbd5e1]">
                  ユーザーID
                </label>
                <input
                  type="text"
                  maxLength={16}
                  autoFocus
                  disabled={saving}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="例: 7ilxs"
                  className="w-full border border-white/20 bg-[#081018] px-3 py-2 text-sm font-bold text-white placeholder-slate-500 focus:border-[#18E6B8] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="col-span-5">
                <label className="mb-1 flex items-center justify-between text-[11px] font-bold tracking-wider text-[#cbd5e1]">
                  <span>タグ (2〜4文字)</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleRandomTag}
                    className="cursor-pointer text-[10px] text-[#18E6B8] hover:underline disabled:opacity-50"
                  >
                    ランダム
                  </button>
                </label>
                <div className="flex items-center border border-white/20 bg-[#081018] focus-within:border-[#18E6B8]">
                  <span className="pl-2.5 font-mono text-sm font-bold text-[#7f93a8]">#</span>
                  <input
                    type="text"
                    maxLength={4}
                    disabled={saving}
                    value={tag}
                    onChange={(e) => {
                      setTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                      if (error) setError(null);
                    }}
                    placeholder="JP1"
                    className="w-full bg-transparent px-1.5 py-2 font-mono text-sm font-bold uppercase text-[#18E6B8] placeholder-slate-500 focus:outline-none disabled:opacity-60"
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
                  <span className="font-bold text-[#18E6B8]">クラウド設定同期対応</span>
                ) : (
                  <span>アカウント別DB保存</span>
                )}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="border border-[#ff4655]/60 bg-[#ff4655]/15 px-3 py-2 text-xs font-semibold text-[#ff8e97]"
              >
                {error}
              </div>
            )}

            <div className="flex gap-2.5 pt-1">
              {allowCancel && onClose && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold text-[#cbd5e1] hover:bg-white/15 disabled:opacity-50"
                >
                  キャンセル
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="flex-1 cursor-pointer bg-[#ff4655] py-2.5 font-valorant text-2xl font-bold leading-none tracking-[0.16em] text-white transition hover:bg-[#e13b49] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? 'CHECKING...' : 'SAVE PROFILE · 開始'}
              </button>
            </div>
          </form>

          {(onSwitchAccount || onCreateNewAccount) && (
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-bold tracking-[0.2em] text-[#9fb2c5]">
                  アカウント切替 / 新規作成
                </span>
                {onCreateNewAccount && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onCreateNewAccount();
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="cursor-pointer border border-[#18E6B8]/40 bg-[#18E6B8]/10 px-2.5 py-1 text-[10px] font-bold text-[#18E6B8] hover:bg-[#18E6B8]/20 disabled:opacity-50"
                  >
                    + 新規アカウント
                  </button>
                )}
              </div>
              {registeredAccounts.length > 0 ? (
                <div className="max-h-32 space-y-1.5 overflow-y-auto pr-1">
                  {registeredAccounts.map((acc) => (
                    <button
                      key={acc.userId}
                      type="button"
                      disabled={saving}
                      onClick={async () => {
                        if (!onSwitchAccount) return;
                        setSaving(true);
                        try {
                          await onSwitchAccount(acc);
                        } finally {
                          setSaving(false);
                        }
                      }}
                      className="flex w-full cursor-pointer items-center justify-between border border-white/10 bg-[#081018] px-3 py-1.5 text-left transition-colors hover:border-[#18E6B8]/60 hover:bg-[#0c1824] disabled:opacity-50"
                    >
                      <span className="font-mono text-xs font-bold text-white">
                        {acc.name}
                        <span className="text-[#18E6B8]">#{acc.tag}</span>
                      </span>
                      <span className="text-[10px] font-bold tracking-wider text-[#9fb2c5]">
                        切替 →
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-[#7f93a8]">
                  他の登録アカウントがありません。「+ 新規アカウント」で別アカウントを作成できます。
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
