import React, { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_KEYBINDS,
  KEYBIND_ACTION_LABEL_MAP,
  KEYBIND_SECTIONS,
  KeybindActionId,
  KeybindMap,
  findConflictingActions,
  formatKeyCode,
  getAllDuplicateKeyCodes,
  mouseButtonToCode,
  normalizeKeybinds,
  setKeybindCaptureActive,
} from '../game/keybinds';

interface KeybindsEditorProps {
  keybinds?: KeybindMap;
  onChangeKeybinds: (next: KeybindMap) => void;
  compact?: boolean;
}

interface ConflictBanner {
  assignedAction: KeybindActionId;
  code: string;
  conflictingActions: KeybindActionId[];
  mode: 'swapped' | 'cleared';
}

export const KeybindsEditor: React.FC<KeybindsEditorProps> = ({
  keybinds,
  onChangeKeybinds,
  compact = false,
}) => {
  const current = useMemo(() => normalizeKeybinds(keybinds), [keybinds]);
  const [listeningAction, setListeningAction] = useState<KeybindActionId | null>(null);
  const [conflictBanner, setConflictBanner] = useState<ConflictBanner | null>(null);
  const [resetToast, setResetToast] = useState(false);

  const duplicateCodes = useMemo(() => getAllDuplicateKeyCodes(current), [current]);

  useEffect(() => {
    setKeybindCaptureActive(listeningAction !== null);
    return () => {
      setKeybindCaptureActive(false);
    };
  }, [listeningAction]);

  useEffect(() => {
    if (!listeningAction) return;

    const applyNewBinding = (newCode: string) => {
      const prevCode = current[listeningAction];
      const conflicts = findConflictingActions(current, listeningAction, newCode);
      const next: KeybindMap = { ...current, [listeningAction]: newCode };

      if (conflicts.length > 0) {
        // Swap with the first conflicting action if previous binding was non-empty and unique, else clear
        if (conflicts.length === 1 && prevCode && prevCode !== newCode) {
          next[conflicts[0]] = prevCode;
          setConflictBanner({
            assignedAction: listeningAction,
            code: newCode,
            conflictingActions: conflicts,
            mode: 'swapped',
          });
        } else {
          for (const cid of conflicts) {
            next[cid] = '';
          }
          setConflictBanner({
            assignedAction: listeningAction,
            code: newCode,
            conflictingActions: conflicts,
            mode: 'cleared',
          });
        }
      } else {
        setConflictBanner(null);
      }

      onChangeKeybinds(next);
      setListeningAction(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (!e.code) return;
      applyNewBinding(e.code);
    };

    const onMouseDown = (e: MouseEvent) => {
      // Allow clicking the dedicated cancel button without binding LMB to it
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-keybind-cancel="true"]')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const code = mouseButtonToCode(e.button);
      if (code) {
        applyNewBinding(code);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const onAuxClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('auxclick', onAuxClick, true);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('auxclick', onAuxClick, true);
    };
  }, [listeningAction, current, onChangeKeybinds]);

  const handleResetDefaults = () => {
    setListeningAction(null);
    setConflictBanner(null);
    onChangeKeybinds({ ...DEFAULT_KEYBINDS });
    setResetToast(true);
    window.setTimeout(() => setResetToast(false), 2200);
  };

  return (
    <div className="space-y-4">
      {/* Header + Reset Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE8E1]/15 pb-3">
        <div>
          <div className="font-valorant text-lg font-bold tracking-[0.14em] text-[#ECE8E1]">
            KEYBINDS / 操作・キー配置
          </div>
          <p className="text-[11px] text-[#9fb2c5]">
            各アクションのキー枠をクリックし、割り当てたいキーボードキーまたはマウスボタン（左・右・ホイール・Mouse4/5）を押してください。変更は自動保存されます。
          </p>
        </div>
        <div className="flex items-center gap-2">
          {resetToast && (
            <span className="border border-[#00F5D4]/50 bg-[#00F5D4]/15 px-2.5 py-1 text-[11px] font-bold text-[#00F5D4]">
              デフォルトに戻しました
            </span>
          )}
          <button
            type="button"
            onClick={handleResetDefaults}
            className="cursor-pointer border border-[#FF4655]/55 bg-[#FF4655]/12 px-3.5 py-1.5 text-xs font-bold tracking-wider text-[#ffb3ba] transition-colors hover:bg-[#FF4655] hover:text-white"
          >
            キー配置をデフォルトにリセット
          </button>
        </div>
      </div>

      {/* Listening Mode Banner */}
      {listeningAction && (
        <div className="flex items-center justify-between border border-[#00F5D4] bg-[#00F5D4]/12 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2.5 w-2.5 animate-pulse bg-[#00F5D4]" />
            <span className="font-bold text-white">
              「{KEYBIND_ACTION_LABEL_MAP[listeningAction]}」の新しいキーを入力待機中...
            </span>
            <span className="text-[#9fb2c5]">
              (キーボード / 左・右・ホイール・サイドボタン Mouse4/5 対応)
            </span>
          </div>
          <button
            type="button"
            data-keybind-cancel="true"
            onClick={() => setListeningAction(null)}
            className="cursor-pointer border border-white/30 bg-black/40 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
          >
            キャンセル
          </button>
        </div>
      )}

      {/* Conflict Warning Banner */}
      {conflictBanner && (
        <div className="flex items-center justify-between border border-amber-400/70 bg-amber-500/12 px-4 py-2 text-xs text-amber-200">
          <div>
            <span className="mr-2 font-mono text-[10px] font-black tracking-wider text-amber-300">
              KEY CONFLICT
            </span>
            <span>
              <strong className="text-white">{formatKeyCode(conflictBanner.code)}</strong> は「
              {conflictBanner.conflictingActions.map((id) => KEYBIND_ACTION_LABEL_MAP[id]).join(' / ')}
              」と重複していたため、
              {conflictBanner.mode === 'swapped'
                ? '既存のキーと自動的に入れ替えました。'
                : '重複元の割り当てを解除しました（必要に応じて再設定してください）。'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setConflictBanner(null)}
            className="ml-3 cursor-pointer text-[11px] font-bold text-amber-200/80 hover:text-white"
          >
            閉じる
          </button>
        </div>
      )}

      {/* Sections Grid */}
      <div className={compact ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : 'space-y-5'}>
        {KEYBIND_SECTIONS.map((section) => (
          <div
            key={section.id}
            className="border border-white/12 bg-[#0b131c]/85 p-3.5"
          >
            <div className="mb-2.5 flex items-baseline justify-between border-b border-white/10 pb-1.5">
              <span className="text-xs font-bold tracking-wider text-[#ECE8E1]">
                {section.titleJa}
              </span>
              <span className="font-valorant text-[11px] tracking-[0.18em] text-[#00F5D4]/80">
                {section.titleEn}
              </span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {section.actions.map((action) => {
                const boundCode = current[action.id];
                const isListening = listeningAction === action.id;
                const isUnassigned = !boundCode;
                const isDuplicate = Boolean(boundCode && duplicateCodes.has(boundCode));
                const isDefault = boundCode === DEFAULT_KEYBINDS[action.id];

                return (
                  <div
                    key={action.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#ECE8E1]">
                          {action.labelJa}
                        </span>
                        {!isDefault && (
                          <span className="font-mono text-[9px] font-bold text-[#00F5D4]">
                            CUSTOM
                          </span>
                        )}
                        {isDuplicate && (
                          <span className="font-mono text-[9px] font-bold text-amber-300">
                            重複
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] tracking-wider text-white/40">
                        {action.labelEn}
                        {action.hint ? ` · ${action.hint}` : ''}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConflictBanner(null);
                          setListeningAction(isListening ? null : action.id);
                        }}
                        className={`min-w-[144px] cursor-pointer border px-3 py-1.5 text-center font-mono text-xs font-bold tracking-wider transition-all ${
                          isListening
                            ? 'border-[#00F5D4] bg-[#00F5D4]/25 text-white shadow-[0_0_12px_rgba(0,245,212,0.35)]'
                            : isDuplicate
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200 hover:border-amber-300'
                            : isUnassigned
                            ? 'border-[#FF4655]/60 bg-[#FF4655]/12 text-[#ff9aa2] hover:border-[#FF4655]'
                            : 'border-white/20 bg-[#152230] text-[#ECE8E1] hover:border-[#00F5D4]/75 hover:bg-[#1b2d40]'
                        }`}
                      >
                        {isListening ? '入力待機中...' : formatKeyCode(boundCode, false)}
                      </button>

                      {!isDefault && !isListening && (
                        <button
                          type="button"
                          title="この項目をデフォルトに戻す"
                          onClick={() => {
                            const defCode = DEFAULT_KEYBINDS[action.id];
                            const conflicts = findConflictingActions(current, action.id, defCode);
                            const next: KeybindMap = { ...current, [action.id]: defCode };
                            for (const cid of conflicts) {
                              if (current[action.id]) next[cid] = current[action.id];
                              else next[cid] = '';
                            }
                            onChangeKeybinds(next);
                          }}
                          className="cursor-pointer border border-white/15 bg-white/5 px-2 py-1.5 font-mono text-[10px] text-white/60 hover:border-white/40 hover:text-white"
                        >
                          ↺
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
