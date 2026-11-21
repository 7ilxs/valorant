import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../game/audio';
import {
  ALL_WEAPON_SOUND_ENTRIES,
  AUDIO_ASSET_GUIDE_LINKS,
  COMMON_SOUND_SLOT_SPECS,
  ImportedAudioCandidate,
  KILL_SLOT_IDS,
  SOUND_SLOT_SPECS,
  SoundSlotId,
  SoundSlotRuntimeState,
  SoundSlotSpec,
  VALORANT_WEAPON_SOUND_GROUPS,
  collectFilesFromDataTransfer,
  collectFilesFromFileList,
  getWeaponFireSlotId,
  getWeaponReloadSlotId,
  isSupportedAudioFile,
} from '../game/soundStore';
import type { WeaponCategory, WeaponId } from '../game/types';
import { OfficialWeaponIcon } from './ValorantArt';

interface SoundManagerModalProps {
  open: boolean;
  onClose: () => void;
  volume: number;
  onChangeVolume: (volume: number) => void;
}

type FilterTab = 'all' | 'common' | WeaponCategory;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSec(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '-';
  return `${sec.toFixed(2)}s`;
}

export const SoundManagerModal: React.FC<SoundManagerModalProps> = ({
  open,
  onClose,
  volume,
  onChangeVolume,
}) => {
  const [slotStates, setSlotStates] = useState<Record<SoundSlotId, SoundSlotRuntimeState>>(() =>
    audioEngine.getSlotStates()
  );
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [testWeaponId, setTestWeaponId] = useState<WeaponId>('vandal');
  const [guideOpen, setGuideOpen] = useState(false);
  const [draggingBatch, setDraggingBatch] = useState(false);
  const [draggingSlotId, setDraggingSlotId] = useState<SoundSlotId | null>(null);
  const [busySlotId, setBusySlotId] = useState<SoundSlotId | 'all' | null>(null);
  const [activeStreakStep, setActiveStreakStep] = useState<number | null>(null);
  const [expandedTrimSlots, setExpandedTrimSlots] = useState<Partial<Record<SoundSlotId, boolean>>>(
    {}
  );
  const [unassignedFiles, setUnassignedFiles] = useState<ImportedAudioCandidate[]>([]);
  const [exportProgress, setExportProgress] = useState<{ msg: string; pct: number } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRefs = useRef<Partial<Record<SoundSlotId, HTMLInputElement | null>>>({});
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);
  const cancelStreakRef = useRef<(() => void) | null>(null);
  const cancelBurstRef = useRef<(() => void) | null>(null);

  const specById = useMemo(() => {
    const map = {} as Record<SoundSlotId, SoundSlotSpec>;
    for (const sp of SOUND_SLOT_SPECS) map[sp.id] = sp;
    return map;
  }, []);

  // Attach webkitdirectory / directory attributes safely onto the folder <input>
  useEffect(() => {
    const el = folderInputRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
    el.setAttribute('mozdirectory', '');
  }, [open]);

  // Sync live audio bank states whenever IndexedDB / local decode completes
  useEffect(() => {
    const sync = () => setSlotStates(audioEngine.getSlotStates());
    sync();
    const unsub = audioEngine.subscribeSlotChanges(sync);
    if (open) {
      audioEngine.unlock();
      void audioEngine.initLocalAudioBank().then(sync);
    }
    return unsub;
  }, [open]);

  // Stop active preview timers and close guide cleanly when modal closes
  useEffect(() => {
    if (!open) {
      cancelStreakRef.current?.();
      cancelStreakRef.current = null;
      cancelBurstRef.current?.();
      cancelBurstRef.current = null;
      setActiveStreakStep(null);
      setGuideOpen(false);
    }
  }, [open]);

  // Close with Escape key (closes Guide sub-modal first if open)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (guideOpen) {
          setGuideOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, guideOpen, onClose]);

  const summary = useMemo(() => {
    let indexeddb = 0;
    let local = 0;
    let synth = 0;
    let commonSaved = 0;
    let weaponSaved = 0;
    for (const spec of SOUND_SLOT_SPECS) {
      const st = slotStates[spec.id];
      if (st?.source === 'indexeddb') {
        indexeddb++;
        if (spec.category === 'weapon') weaponSaved++;
        else commonSaved++;
      } else if (st?.source === 'local') {
        local++;
        if (spec.category === 'weapon') weaponSaved++;
        else commonSaved++;
      } else {
        synth++;
      }
    }
    return {
      indexeddb,
      local,
      synth,
      total: SOUND_SLOT_SPECS.length,
      commonSaved,
      weaponSaved,
    };
  }, [slotStates]);

  const categoryRegisteredCounts = useMemo(() => {
    const counts: Record<WeaponCategory, number> = {
      sidearm: 0,
      smg: 0,
      shotgun: 0,
      rifle: 0,
      sniper: 0,
      heavy: 0,
      melee: 0,
    };
    for (const g of VALORANT_WEAPON_SOUND_GROUPS) {
      let c = 0;
      for (const w of g.weapons) {
        if (slotStates[w.fireSlotId]?.source !== 'synth') c++;
        if (w.reloadSlotId && slotStates[w.reloadSlotId]?.source !== 'synth') c++;
      }
      counts[g.category] = c;
    }
    return counts;
  }, [slotStates]);

  const toggleTrimPanel = useCallback((slotId: SoundSlotId) => {
    setExpandedTrimSlots((prev) => ({ ...prev, [slotId]: !prev[slotId] }));
  }, []);

  const handleSingleSlotImport = useCallback(
    async (slotId: SoundSlotId, file: File) => {
      if (!isSupportedAudioFile(file)) {
        setStatusMessage({
          tone: 'error',
          text: `未対応の形式です (${file.name})。.mp3 / .wav / .ogg 等を選択してください。`,
        });
        return;
      }

      setBusySlotId(slotId);
      const res = await audioEngine.importSoundFile(slotId, file);
      setBusySlotId(null);

      if (res.ok) {
        const spec = specById[slotId];
        const isLong = (res.durationSec ?? 0) >= 3.5;
        if (isLong) {
          setExpandedTrimSlots((prev) => ({ ...prev, [slotId]: true }));
        }
        setStatusMessage({
          tone: 'success',
          text: `${spec?.label || slotId} に「${file.name}」(${formatSec(
            res.durationSec ?? null
          )}) をデコード＆IndexedDBへ永久保存しました。${
            isLong ? '（長尺音源のため切り出し調整パネルを開きました）' : ''
          }`,
        });
        audioEngine.previewSlot(slotId);
      } else {
        setStatusMessage({
          tone: 'error',
          text: res.error || '音声ファイルの読み込みに失敗しました。',
        });
      }
    },
    [specById]
  );

  const handleCompilationImport = useCallback(async (file: File) => {
    if (!isSupportedAudioFile(file)) {
      setStatusMessage({
        tone: 'error',
        text: `未対応の形式です (${file.name})。.mp3 / .wav / .ogg を選択してください。`,
      });
      return;
    }

    setBusySlotId('all');
    const res = await audioEngine.importCompilationToKillSlots(file, KILL_SLOT_IDS);
    setBusySlotId(null);

    if (res.ok && res.assignedSlots.length > 0) {
      setExpandedTrimSlots((prev) => ({
        ...prev,
        kill_1: true,
        kill_2: true,
        kill_3: true,
        kill_4: true,
        kill_5: true,
      }));
      setStatusMessage({
        tone: 'success',
        text: `まとめ音源「${file.name}」の波形を自動解析し、1st〜5th Kill (ACE) へ自動切り出し＆IndexedDBへ永久保存しました。各スロットのスライダーで開始位置・長さを微調整できます。`,
      });
    } else {
      setStatusMessage({
        tone: 'error',
        text: res.error || 'まとめ音源の読み込みに失敗しました。',
      });
    }
  }, []);

  const handleFolderOrBatchCandidates = useCallback(
    async (candidates: ImportedAudioCandidate[]) => {
      if (candidates.length === 0) return;

      setBusySlotId('all');
      const res = await audioEngine.importAudioFolderBatch(candidates);
      setBusySlotId(null);

      setUnassignedFiles(res.unassignedCandidates.slice(0, 40));

      const trimmedIds = res.assignedSlots.filter((s) => s.trimmed).map((s) => s.slotId);
      if (trimmedIds.length > 0) {
        setExpandedTrimSlots((prev) => {
          const next = { ...prev };
          for (const id of trimmedIds) next[id] = true;
          return next;
        });
      }

      if (res.assignedSlots.length > 0) {
        const previewLabels = res.assignedSlots
          .slice(0, 8)
          .map((a) => specById[a.slotId]?.shortLabel || a.slotId)
          .join('・');
        const moreCount =
          res.assignedSlots.length > 8 ? ` ほか${res.assignedSlots.length - 8}件` : '';
        const packNote = res.compilationFileName
          ? `（まとめ音源「${res.compilationFileName}」を自動切り出し）`
          : '';
        const extraNote =
          res.unassignedCandidates.length > 0
            ? ` / 未振り分け ${res.unassignedCandidates.length}件は下のリストから手動割り当て可能`
            : '';
        setStatusMessage({
          tone: 'success',
          text: `${res.assignedSlots.length}スロット (${previewLabels}${moreCount}) を自動判定してIndexedDBへ永久保存しました${packNote}${extraNote}`,
        });
      } else if (res.unassignedCandidates.length > 0) {
        setStatusMessage({
          tone: 'info',
          text: `${res.unassignedCandidates.length}件の音声ファイルを検出しました。ファイル名に武器名やキル指定が含まれなかったため、下のリストからスロットを選んで割り当ててください。`,
        });
      } else {
        setStatusMessage({
          tone: 'error',
          text: 'フォルダ内に対応音声ファイル (.mp3 / .wav / .ogg) が見つかりませんでした。ZIPファイルの場合は先に展開してからフォルダを選択してください。',
        });
      }
    },
    [specById]
  );

  const handleTrimChange = useCallback(
    (slotId: SoundSlotId, startSec: number, durationSec: number | null) => {
      void audioEngine.setSlotTrim(slotId, startSec, durationSec);
    },
    []
  );

  const handleAssignUnassigned = useCallback(
    async (candidate: ImportedAudioCandidate, target: SoundSlotId | 'split_kills') => {
      if (target === 'split_kills') {
        await handleCompilationImport(candidate.file);
      } else {
        await handleSingleSlotImport(target, candidate.file);
      }
    },
    [handleCompilationImport, handleSingleSlotImport]
  );

  const handleRemoveSlot = useCallback(
    async (slotId: SoundSlotId) => {
      setBusySlotId(slotId);
      await audioEngine.removeCustomSound(slotId);
      setBusySlotId(null);
      setExpandedTrimSlots((prev) => ({ ...prev, [slotId]: false }));
      const spec = specById[slotId];
      setStatusMessage({
        tone: 'info',
        text: `${spec?.label || slotId} のIndexedDBデータを削除しました（フォールバック音へ復帰）。`,
      });
    },
    [specById]
  );

  const handleClearAll = useCallback(async () => {
    setBusySlotId('all');
    await audioEngine.clearAllCustomSounds();
    setBusySlotId(null);
    setExpandedTrimSlots({});
    setUnassignedFiles([]);
    setStatusMessage({
      tone: 'info',
      text: 'IndexedDBに保存されたカスタム音声を全てリセットしました。',
    });
  }, []);

  const handleExportDeployZip = useCallback(async () => {
    setBusySlotId('all');
    setExportProgress({ msg: 'エクスポート準備中...', pct: 1 });
    try {
      const result = await audioEngine.exportAllSoundsForDeploy((msg, pct) => {
        setExportProgress({ msg, pct });
      });

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);

      setStatusMessage({
        tone: 'success',
        text: `本番デプロイ用ZIP「${result.fileName}」をダウンロードしました（${result.slotCount}スロット · ${result.sampleRate}Hz モノラルWAV · 合計 ${formatBytes(
          result.totalBytes
        )}）。ZIPを展開して中身の sounds/ フォルダをリポジトリの public/ 配下へ配置してデプロイすると、公開URLの全プレイヤーに初回から実音声が自動反映されます。`,
      });
    } catch (err) {
      setStatusMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'ZIPエクスポートに失敗しました。',
      });
    } finally {
      setBusySlotId(null);
      setExportProgress(null);
    }
  }, []);

  const handleToggleKillStreakTest = () => {
    if (activeStreakStep !== null) {
      cancelStreakRef.current?.();
      cancelStreakRef.current = null;
      setActiveStreakStep(null);
      return;
    }
    cancelStreakRef.current?.();
    cancelStreakRef.current = audioEngine.previewKillStreakSequence((step) => {
      setActiveStreakStep(step);
      if (step === null) {
        cancelStreakRef.current = null;
      }
    });
  };

  const handleBurstPreview = () => {
    cancelBurstRef.current?.();
    cancelBurstRef.current = audioEngine.previewBurstFire(testWeaponId, 3, 100);
  };

  const handleVolumeSliderChange = (rawPercent: number) => {
    const clamped = Math.max(0, Math.min(1, rawPercent / 100));
    audioEngine.setVolume(clamped);
    onChangeVolume(clamped);
  };

  const visibleWeaponGroups = useMemo(() => {
    if (activeFilter === 'common') return [];
    if (activeFilter === 'all') return VALORANT_WEAPON_SOUND_GROUPS;
    return VALORANT_WEAPON_SOUND_GROUPS.filter((g) => g.category === activeFilter);
  }, [activeFilter]);

  const showCommonSection = activeFilter === 'all' || activeFilter === 'common';

  const renderTrimControls = (slotId: SoundSlotId, label: string, st: SoundSlotRuntimeState) => {
    const totalDur = st.durationSec ?? 0;
    const effectiveDur =
      st.trimDurationSec !== null && st.trimDurationSec !== undefined
        ? st.trimDurationSec
        : Math.max(0.05, totalDur - st.trimStartSec);
    const maxStart = Math.max(0, Number((totalDur - 0.1).toFixed(2)));
    const maxDurFromStart = Math.max(0.1, Number((totalDur - st.trimStartSec).toFixed(2)));
    const startPct = totalDur > 0 ? Math.min(100, (st.trimStartSec / totalDur) * 100) : 0;
    const widthPct =
      totalDur > 0 ? Math.min(100 - startPct, Math.max(2, (effectiveDur / totalDur) * 100)) : 100;

    return (
      <div className="border-t border-[#ECE8E1]/10 bg-[#080f17] px-4 py-3 text-[11px]">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-amber-300">
            切り出し設定（Start秒 / 長さ秒 · IndexedDB自動保存）
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => audioEngine.previewSlot(slotId)}
              className="cursor-pointer border border-[#00F5D4]/50 bg-[#00F5D4]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#00F5D4] hover:bg-[#00F5D4]/25 whitespace-nowrap"
            >
              この範囲を試聴 ▶
            </button>
            <button
              type="button"
              onClick={() => handleTrimChange(slotId, 0, null)}
              className="cursor-pointer border border-[#ECE8E1]/15 bg-white/5 px-2 py-0.5 text-[10px] text-[#cbd5e1] hover:text-white whitespace-nowrap"
            >
              全範囲にリセット
            </button>
          </div>
        </div>

        <div className="relative mb-2.5 h-2 w-full overflow-hidden bg-white/10">
          <div
            className="absolute top-0 bottom-0 bg-[#00F5D4]"
            style={{
              left: `${startPct}%`,
              width: `${widthPct}%`,
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 font-bold text-[#9fb2c5]">開始 (Start)</span>
            <button
              type="button"
              onClick={() =>
                handleTrimChange(slotId, Math.max(0, st.trimStartSec - 0.05), st.trimDurationSec)
              }
              className="cursor-pointer border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#ECE8E1] hover:border-[#00F5D4]"
            >
              -0.05
            </button>
            <input
              type="range"
              min={0}
              max={maxStart}
              step={0.02}
              value={Math.min(maxStart, st.trimStartSec)}
              onChange={(e) => {
                const nextStart = parseFloat(e.target.value);
                handleTrimChange(slotId, nextStart, st.trimDurationSec);
              }}
              aria-label={`${label} 再生開始位置`}
              className="flex-1 cursor-pointer accent-[#00F5D4]"
            />
            <button
              type="button"
              onClick={() =>
                handleTrimChange(
                  slotId,
                  Math.min(maxStart, st.trimStartSec + 0.05),
                  st.trimDurationSec
                )
              }
              className="cursor-pointer border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#ECE8E1] hover:border-[#00F5D4]"
            >
              +0.05
            </button>
            <span className="w-14 text-right font-mono-tabular font-bold text-[#00F5D4]">
              {st.trimStartSec.toFixed(2)}s
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 font-bold text-[#9fb2c5]">長さ (Dur)</span>
            <button
              type="button"
              onClick={() =>
                handleTrimChange(slotId, st.trimStartSec, Math.max(0.1, effectiveDur - 0.05))
              }
              className="cursor-pointer border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#ECE8E1] hover:border-amber-400"
            >
              -0.05
            </button>
            <input
              type="range"
              min={0.1}
              max={maxDurFromStart}
              step={0.02}
              value={Math.min(maxDurFromStart, effectiveDur)}
              onChange={(e) => {
                const nextDur = parseFloat(e.target.value);
                const isFull = nextDur >= maxDurFromStart - 0.02;
                handleTrimChange(slotId, st.trimStartSec, isFull ? null : nextDur);
              }}
              aria-label={`${label} 再生長さ`}
              className="flex-1 cursor-pointer accent-amber-400"
            />
            <button
              type="button"
              onClick={() =>
                handleTrimChange(
                  slotId,
                  st.trimStartSec,
                  Math.min(maxDurFromStart, effectiveDur + 0.05)
                )
              }
              className="cursor-pointer border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono-tabular text-[10px] text-[#ECE8E1] hover:border-amber-400"
            >
              +0.05
            </button>
            <span className="w-16 text-right font-mono-tabular font-bold text-amber-300">
              {st.trimDurationSec !== null ? `${st.trimDurationSec.toFixed(2)}s` : '末尾まで'}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderSlotRow = (
    slotId: SoundSlotId,
    title: string,
    subTitle: string,
    description: string,
    accentTag?: { label: string; tone: 'fire' | 'reload' | 'melee' }
  ) => {
    const st = slotStates[slotId];
    const isDragOver = draggingSlotId === slotId;
    const isBusy = busySlotId === slotId || busySlotId === 'all';
    const hasRealAudio = st?.source === 'indexeddb' || st?.source === 'local';
    const totalDur = st?.durationSec ?? 0;
    const isTrimOpen = Boolean(expandedTrimSlots[slotId]) && hasRealAudio && totalDur > 0.1;
    const hasActiveTrim =
      hasRealAudio && (st.trimStartSec > 0.01 || st.trimDurationSec !== null);

    return (
      <div
        key={slotId}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDraggingSlotId(slotId);
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          setDraggingSlotId((cur) => (cur === slotId ? null : cur));
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDraggingSlotId(null);
          const file = e.dataTransfer.files?.[0];
          if (file) {
            void handleSingleSlotImport(slotId, file);
          }
        }}
        className={`transition-colors ${
          isDragOver ? 'bg-[#00F5D4]/15' : 'hover:bg-white/[0.025]'
        }`}
      >
        <div className="grid grid-cols-12 items-center gap-2 px-3.5 py-2 text-xs">
          {/* Slot Title / Tag */}
          <div className="col-span-4 sm:col-span-3">
            <div className="flex items-center gap-1.5">
              {accentTag && (
                <span
                  className={`border px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold tracking-wider ${
                    accentTag.tone === 'fire'
                      ? 'border-[#FF4655]/55 bg-[#FF4655]/15 text-[#ff8d96]'
                      : accentTag.tone === 'reload'
                      ? 'border-[#00F5D4]/55 bg-[#00F5D4]/12 text-[#00F5D4]'
                      : 'border-amber-400/55 bg-amber-400/12 text-amber-300'
                  }`}
                >
                  {accentTag.label}
                </span>
              )}
              <span className="truncate font-bold text-[#ECE8E1]">{title}</span>
            </div>
            <div className="truncate font-mono-tabular text-[10px] text-[#7f93a8]">{subTitle}</div>
          </div>

          {/* Source Status */}
          <div className="col-span-3 sm:col-span-2">
            {st?.source === 'indexeddb' ? (
              <div>
                <span className="font-bold text-[#00F5D4]">IndexedDB保存</span>
                <div className="text-[10px] text-[#00F5D4]/75">実音声アクティブ</div>
              </div>
            ) : st?.source === 'local' ? (
              <div>
                <span className="font-bold text-sky-300">ローカル読込</span>
                <div className="text-[10px] text-sky-300/75">実音声アクティブ</div>
              </div>
            ) : (
              <span className="text-[#8a9cb0]">未登録 (仮音)</span>
            )}
          </div>

          {/* File Info & Trim Summary */}
          <div className="hidden min-w-0 sm:col-span-4 sm:block">
            {st?.fileName ? (
              <>
                <div className="truncate font-mono-tabular text-[11px] text-white">
                  {st.fileName}
                </div>
                <div className="font-mono-tabular text-[10px] text-[#7f93a8]">
                  {st.decodedReady ? 'RAM展開済' : 'デコード待機'} · 全長{' '}
                  {formatSec(st.durationSec)} · {formatBytes(st.sizeBytes)}
                  {hasActiveTrim && (
                    <span className="ml-1.5 font-bold text-amber-300">
                      [切出 {st.trimStartSec.toFixed(2)}s /{' '}
                      {st.trimDurationSec !== null
                        ? `${st.trimDurationSec.toFixed(2)}s`
                        : '末尾まで'}
                      ]
                    </span>
                  )}
                </div>
              </>
            ) : (
              <div className="truncate text-[11px] text-[#7f93a8]">{description}</div>
            )}
          </div>

          {/* Actions */}
          <div className="col-span-5 flex flex-wrap items-center justify-end gap-1 sm:col-span-3">
            <input
              ref={(el) => {
                fileInputRefs.current[slotId] = el;
              }}
              type="file"
              accept=".mp3,.wav,.ogg,.m4a,.webm,audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleSingleSlotImport(slotId, file);
                  e.target.value = '';
                }
              }}
            />

            <button
              type="button"
              onClick={() => audioEngine.previewSlot(slotId)}
              className="cursor-pointer border border-[#ECE8E1]/20 bg-white/5 px-2 py-1 text-[11px] font-bold text-[#ECE8E1] hover:border-[#00F5D4] hover:text-[#00F5D4] whitespace-nowrap"
            >
              試聴
            </button>

            {hasRealAudio && totalDur > 0.1 && (
              <button
                type="button"
                onClick={() => toggleTrimPanel(slotId)}
                className={`cursor-pointer border px-2 py-1 text-[11px] font-bold whitespace-nowrap ${
                  isTrimOpen || hasActiveTrim
                    ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                    : 'border-[#ECE8E1]/20 bg-white/5 text-[#cbd5e1] hover:border-amber-400 hover:text-amber-300'
                }`}
              >
                切り出し
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRefs.current[slotId]?.click()}
              className="cursor-pointer border border-[#00F5D4]/45 bg-[#00F5D4]/12 px-2 py-1 text-[11px] font-bold text-[#00F5D4] hover:bg-[#00F5D4]/25 disabled:opacity-50 whitespace-nowrap"
            >
              {isBusy ? '処理中' : '選択'}
            </button>

            {st?.source === 'indexeddb' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleRemoveSlot(slotId)}
                className="cursor-pointer border border-[#FF4655]/50 bg-[#FF4655]/12 px-2 py-1 text-[11px] font-bold text-[#ff8d96] hover:bg-[#FF4655]/25 disabled:opacity-50 whitespace-nowrap"
              >
                削除
              </button>
            )}
          </div>
        </div>

        {isTrimOpen && st && renderTrimControls(slotId, title, st)}
      </div>
    );
  };

  if (!open) return null;

  const selectedWeaponEntry =
    ALL_WEAPON_SOUND_ENTRIES.find((w) => w.weaponId === testWeaponId) ||
    ALL_WEAPON_SOUND_ENTRIES[0];
  const selectedFireSlotId = getWeaponFireSlotId(testWeaponId);
  const selectedReloadSlotId = getWeaponReloadSlotId(testWeaponId);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#060a10]/85 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="サウンドマネージャー"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden border border-[#ECE8E1]/20 bg-[#0f1923] text-[#ECE8E1] shadow-2xl">
        {/* Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE8E1]/15 bg-[#0a1119] px-5 py-3.5">
          <div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h2 className="font-valorant text-3xl font-bold leading-none tracking-wider text-white">
                サウンドマネージャー
              </h2>
              <span className="font-mono-tabular text-xs text-[#9fb2c5]">
                武器別 <strong className="text-[#00F5D4]">{summary.weaponSaved}</strong>/37 · キル音{' '}
                <strong className="text-amber-300">{summary.commonSaved}</strong>/5 · 実音声{' '}
                <strong className="text-white">{summary.indexeddb + summary.local}</strong>/{summary.total}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#9fb2c5]">
              全19種の実在武器ごとの発砲音・リロード音と1st〜5th Kill音をIndexedDBへ永久保存 · 装備武器に応じて遅延ゼロ自動切替
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busySlotId !== null || summary.indexeddb + summary.local === 0}
              onClick={() => void handleExportDeployZip()}
              className="cursor-pointer border border-amber-400/70 bg-amber-400/18 px-3.5 py-2 text-xs font-bold tracking-wider text-amber-200 transition-colors hover:bg-amber-400/30 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              title="トリミング適用済みの全音声を軽量モノラルWAV + sounds_manifest.json のZIP (10MB以下) にまとめてダウンロードします"
            >
              {exportProgress
                ? `ZIP生成中 ${exportProgress.pct}%`
                : '本番デプロイ用に一括エクスポート (ZIP)'}
            </button>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="cursor-pointer border border-[#00F5D4]/55 bg-[#00F5D4]/12 px-3.5 py-2 text-xs font-bold tracking-wider text-[#00F5D4] transition-colors hover:bg-[#00F5D4]/25 whitespace-nowrap"
            >
              音声素材の取得ガイド
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer border border-[#ECE8E1]/20 bg-white/5 px-3.5 py-2 text-xs font-bold tracking-wider text-[#ECE8E1] transition-colors hover:border-[#FF4655] hover:text-[#FF4655] whitespace-nowrap"
            >
              閉じる (ESC)
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Section 1: Folder Bulk Import + Recursive Drag & Drop */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDraggingBatch(true);
            }}
            onDragLeave={() => setDraggingBatch(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDraggingBatch(false);
              void (async () => {
                const collected = await collectFilesFromDataTransfer(e.dataTransfer);
                await handleFolderOrBatchCandidates(collected);
              })();
            }}
            className={`border border-dashed p-4 transition-colors ${
              draggingBatch
                ? 'border-[#00F5D4] bg-[#00F5D4]/15'
                : 'border-[#00F5D4]/40 bg-[#0b131c]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-valorant text-xl font-bold tracking-wider text-white">
                    音声フォルダ一括インポート（ドラッグ＆ドロップ対応）
                  </h3>
                  <span className="border border-[#00F5D4]/40 bg-[#00F5D4]/10 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#00F5D4]">
                    武器別自動振り分け対応
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#9fb2c5]">
                  フォルダを選択またはドロップすると、ファイル名やサブフォルダ名（例:{' '}
                  <span className="font-mono-tabular text-[#ECE8E1]">
                    vandal_fire.mp3 / phantom_reload.mp3 / sheriff.wav / operator_fire.mp3 / melee.mp3 / kill_1〜5
                  </span>
                  ）から該当する武器スロットおよびキル効果音スロットへ自動で振り分けてIndexedDBへ永久保存します。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      const items = collectFilesFromFileList(e.target.files);
                      void handleFolderOrBatchCandidates(items);
                      e.target.value = '';
                    }
                  }}
                />
                <input
                  ref={batchInputRef}
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a,.webm,audio/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      const items = collectFilesFromFileList(e.target.files);
                      void handleFolderOrBatchCandidates(items);
                      e.target.value = '';
                    }
                  }}
                />
                <input
                  ref={packInputRef}
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a,.webm,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void handleCompilationImport(file);
                      e.target.value = '';
                    }
                  }}
                />

                <button
                  type="button"
                  disabled={busySlotId !== null}
                  onClick={() => folderInputRef.current?.click()}
                  className="cursor-pointer bg-[#00F5D4] px-4 py-2.5 text-xs font-bold tracking-wider text-[#0a1119] transition-colors hover:bg-[#7BF1A8] disabled:opacity-50 whitespace-nowrap"
                >
                  {busySlotId === 'all'
                    ? '解析・保存中...'
                    : '音声フォルダを一括読み込み (Select Folder)'}
                </button>

                <button
                  type="button"
                  disabled={busySlotId !== null}
                  onClick={() => batchInputRef.current?.click()}
                  className="cursor-pointer border border-[#ECE8E1]/25 bg-white/8 px-3 py-2.5 text-xs font-bold text-white transition-colors hover:border-[#00F5D4] hover:text-[#00F5D4] disabled:opacity-50 whitespace-nowrap"
                >
                  複数ファイル選択
                </button>

                <button
                  type="button"
                  disabled={busySlotId !== null}
                  onClick={() => packInputRef.current?.click()}
                  className="cursor-pointer border border-amber-400/50 bg-amber-400/12 px-3 py-2.5 text-xs font-bold text-amber-300 transition-colors hover:bg-amber-400/22 disabled:opacity-50 whitespace-nowrap"
                >
                  まとめ音源を1〜5K自動分割
                </button>
              </div>
            </div>
          </section>

          {/* Export Progress Bar */}
          {exportProgress && (
            <div className="border border-amber-400/50 bg-[#1a160c] px-4 py-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 text-amber-200">
                <span className="font-bold">{exportProgress.msg}</span>
                <span className="font-mono-tabular font-bold">{exportProgress.pct}%</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-white/10">
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(2, exportProgress.pct))}%` }}
                />
              </div>
            </div>
          )}

          {/* Status Feedback Line */}
          {statusMessage && (
            <div
              className={`flex items-center justify-between gap-3 border px-3.5 py-2 text-xs ${
                statusMessage.tone === 'success'
                  ? 'border-[#00F5D4]/45 bg-[#0c2329] text-[#a5f3e1]'
                  : statusMessage.tone === 'error'
                  ? 'border-[#FF4655]/55 bg-[#2a1016] text-[#ffb4bc]'
                  : 'border-[#ECE8E1]/15 bg-[#0b131c] text-[#cbd5e1]'
              }`}
            >
              <span>{statusMessage.text}</span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="cursor-pointer text-[11px] text-white/60 hover:text-white whitespace-nowrap"
              >
                消去
              </button>
            </div>
          )}

          {/* Unassigned Files From Imported Folder (Grouped Manual Assignment) */}
          {unassignedFiles.length > 0 && (
            <section className="border border-amber-400/35 bg-[#121922] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div>
                  <span className="text-xs font-bold text-amber-300">
                    未振り分け音声ファイル ({unassignedFiles.length}件)
                  </span>
                  <span className="ml-2 text-[11px] text-[#9fb2c5]">
                    任意の武器（発砲音・リロード音）やキル音スロットへ直接割り当てできます
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setUnassignedFiles([])}
                  className="cursor-pointer text-[11px] text-[#9fb2c5] hover:text-white whitespace-nowrap"
                >
                  リストを閉じる
                </button>
              </div>
              <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {unassignedFiles.map((item, idx) => (
                  <div
                    key={`${item.relativePath}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 border border-white/8 bg-[#0b131c] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0 flex-1 truncate font-mono-tabular text-[#ECE8E1]">
                      {item.relativePath}
                    </div>
                    <select
                      defaultValue=""
                      disabled={busySlotId !== null}
                      onChange={(e) => {
                        const val = e.target.value as SoundSlotId | 'split_kills' | '';
                        if (!val) return;
                        void handleAssignUnassigned(item, val);
                        e.target.value = '';
                      }}
                      className="cursor-pointer border border-[#00F5D4]/45 bg-[#0a1119] px-2 py-1 text-[11px] text-[#00F5D4]"
                    >
                      <option value="">スロットへ割り当て...</option>
                      <optgroup label="キル効果音 (1st〜5th Kill / ACE)">
                        {COMMON_SOUND_SLOT_SPECS.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.label}
                          </option>
                        ))}
                        <option value="split_kills">★ まとめ音源として1〜5K自動分割</option>
                      </optgroup>
                      {VALORANT_WEAPON_SOUND_GROUPS.map((group) => (
                        <optgroup key={group.category} label={`${group.labelJa} (${group.labelEn})`}>
                          {group.weapons.flatMap((w) => {
                            const opts = [
                              <option key={w.fireSlotId} value={w.fireSlotId}>
                                {w.weaponId === 'knife' ? `${w.name} 振り音` : `${w.name} 発砲音`}
                              </option>,
                            ];
                            if (w.reloadSlotId) {
                              opts.push(
                                <option key={w.reloadSlotId} value={w.reloadSlotId}>
                                  {w.name} リロード音
                                </option>
                              );
                            }
                            return opts;
                          })}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Section 2: Soundboard & Master Volume */}
          <section className="border border-[#ECE8E1]/15 bg-[#0b131c] p-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-valorant text-xl font-bold tracking-wider text-white">
                  テスト再生サウンドボード
                </h3>
                <div className="flex items-center gap-2 border border-[#ECE8E1]/15 bg-[#0a1119] px-2.5 py-1">
                  <span className="text-[11px] font-bold text-[#9fb2c5]">試聴武器</span>
                  <select
                    value={testWeaponId}
                    onChange={(e) => setTestWeaponId(e.target.value as WeaponId)}
                    aria-label="試聴武器を選択"
                    className="cursor-pointer bg-transparent font-mono-tabular text-xs font-bold text-[#00F5D4] outline-none"
                  >
                    {VALORANT_WEAPON_SOUND_GROUPS.map((group) => (
                      <optgroup
                        key={group.category}
                        label={group.labelJa}
                        className="bg-[#0a1119] text-[#ECE8E1]"
                      >
                        {group.weapons.map((w) => (
                          <option
                            key={w.weaponId}
                            value={w.weaponId}
                            className="bg-[#0a1119] text-[#ECE8E1]"
                          >
                            {w.name} ({w.nameJa})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>

              {/* Master Volume Control */}
              <div className="flex min-w-[230px] items-center gap-3 border border-white/10 bg-[#0a1119] px-3 py-1.5">
                <span className="text-xs font-bold text-[#9fb2c5] whitespace-nowrap">音量</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(volume * 100)}
                  onChange={(e) => handleVolumeSliderChange(parseInt(e.target.value, 10))}
                  aria-label="マスター音量"
                  className="w-28 cursor-pointer accent-[#00F5D4] sm:w-36"
                />
                <span className="w-10 text-right font-mono-tabular text-xs font-bold text-[#00F5D4]">
                  {Math.round(volume * 100)}%
                </span>
              </div>
            </div>

            {/* One-Click Soundboard Buttons */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => audioEngine.previewSlot(selectedFireSlotId)}
                className="cursor-pointer border border-white/15 bg-[#121f2c] px-3 py-2 text-left transition-colors hover:border-[#FF4655] hover:bg-[#192938]"
              >
                <div className="text-xs font-bold text-white whitespace-nowrap">
                  {selectedWeaponEntry.name}{' '}
                  {testWeaponId === 'knife' ? '振りテスト' : '発砲テスト'}
                </div>
                <div className="mt-0.5 text-[10px] text-[#9fb2c5]">
                  {slotStates[selectedFireSlotId]?.source === 'synth' ? '未登録(仮音)' : '実音声再生'}
                </div>
              </button>

              <button
                type="button"
                onClick={handleBurstPreview}
                className="cursor-pointer border border-[#FF4655]/45 bg-[#FF4655]/12 px-3 py-2 text-left transition-colors hover:bg-[#FF4655]/25"
              >
                <div className="text-xs font-bold text-[#ff8d96] whitespace-nowrap">
                  {selectedWeaponEntry.name} 3連射
                </div>
                <div className="mt-0.5 text-[10px] text-[#e8b4b9]">多重同時再生確認</div>
              </button>

              <button
                type="button"
                disabled={!selectedReloadSlotId}
                onClick={() => {
                  if (selectedReloadSlotId) audioEngine.previewSlot(selectedReloadSlotId);
                }}
                className="cursor-pointer border border-white/15 bg-[#121f2c] px-3 py-2 text-left transition-colors hover:border-[#00F5D4] hover:bg-[#192938] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <div className="text-xs font-bold text-white whitespace-nowrap">
                  {selectedWeaponEntry.name} リロード
                </div>
                <div className="mt-0.5 text-[10px] text-[#9fb2c5]">
                  {!selectedReloadSlotId
                    ? '近接武器は対象外'
                    : slotStates[selectedReloadSlotId]?.source === 'synth'
                    ? '未登録(仮音)'
                    : '実音声再生'}
                </div>
              </button>

              <button
                type="button"
                onClick={handleToggleKillStreakTest}
                className={`col-span-2 cursor-pointer border px-3 py-2 text-left transition-colors sm:col-span-1 ${
                  activeStreakStep !== null
                    ? 'border-[#FF4655] bg-[#FF4655] text-white'
                    : 'border-[#00F5D4] bg-[#00F5D4]/15 text-[#00F5D4] hover:bg-[#00F5D4]/25'
                }`}
              >
                <div className="text-xs font-bold whitespace-nowrap">
                  {activeStreakStep !== null
                    ? `再生中 ${activeStreakStep}/5 (停止)`
                    : '1〜5キル連続 (ACE)'}
                </div>
                <div
                  className={`mt-0.5 text-[10px] ${
                    activeStreakStep !== null ? 'text-white/90' : 'text-[#9fb2c5]'
                  }`}
                >
                  5段階キル音を順番試聴
                </div>
              </button>
            </div>

            {/* Individual 1st-5th Kill Quick Row */}
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {KILL_SLOT_IDS.map((slotId, idx) => {
                const stepNum = idx + 1;
                const isActive = activeStreakStep === stepNum;
                const state = slotStates[slotId];
                return (
                  <button
                    key={slotId}
                    type="button"
                    onClick={() => audioEngine.previewSlot(slotId)}
                    className={`cursor-pointer border px-2 py-1.5 text-center transition-colors ${
                      isActive
                        ? 'border-[#00F5D4] bg-[#00F5D4] text-[#0a1119]'
                        : 'border-white/10 bg-[#0a1119] text-[#ECE8E1] hover:border-[#00F5D4]/60'
                    }`}
                  >
                    <div className="font-mono-tabular text-[11px] font-bold whitespace-nowrap">
                      {stepNum === 5 ? '5th / ACE' : `${stepNum}K`}
                    </div>
                    <div
                      className={`text-[9px] ${
                        isActive
                          ? 'text-[#0a1119]/80'
                          : state?.source === 'indexeddb'
                          ? 'text-[#00F5D4]'
                          : state?.source === 'local'
                          ? 'text-sky-300'
                          : 'text-[#7f93a8]'
                      }`}
                    >
                      {state?.source === 'indexeddb'
                        ? state.trimDurationSec
                          ? `保存済 (${state.trimStartSec.toFixed(1)}s~)`
                          : '保存済'
                        : state?.source === 'local'
                        ? 'ローカル'
                        : '未登録'}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 3: Category Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#ECE8E1]/15 pb-2.5">
            {(
              [
                { id: 'all', label: `すべて (${summary.total})` },
                { id: 'common', label: `キル音 (${summary.commonSaved}/5)` },
                ...VALORANT_WEAPON_SOUND_GROUPS.map((g) => ({
                  id: g.category as FilterTab,
                  label: `${g.labelJa} (${categoryRegisteredCounts[g.category]}/${
                    g.category === 'melee' ? 1 : g.weapons.length * 2
                  })`,
                })),
              ] as Array<{ id: FilterTab; label: string }>
            ).map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`cursor-pointer border px-2.5 py-1.5 text-[11px] font-bold tracking-wider transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#FF4655] bg-[#FF4655] text-white'
                      : 'border-[#ECE8E1]/15 bg-[#0b131c] text-[#9fb2c5] hover:border-[#ECE8E1]/40 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Section 4A: Kill SFX Slots (1st-5th Kill / ACE) */}
          {showCommonSection && (
            <section className="border border-[#ECE8E1]/15 bg-[#0b131c]">
              <div className="flex items-center justify-between border-b border-white/10 bg-[#0a1119] px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-1 bg-amber-400" />
                  <h3 className="font-valorant text-lg font-bold tracking-wider text-white">
                    キル効果音（1st〜5th Kill / ACE）
                  </h3>
                </div>
                <span className="font-mono-tabular text-[11px] text-[#9fb2c5]">
                  登録済 <strong className="text-amber-300">{summary.commonSaved}</strong> / 5
                </span>
              </div>

              <div className="divide-y divide-white/8">
                {COMMON_SOUND_SLOT_SPECS.map((spec) =>
                  renderSlotRow(
                    spec.id,
                    spec.label,
                    `/sounds/${spec.defaultLocalFile}`,
                    spec.description
                  )
                )}
              </div>
            </section>
          )}

          {/* Section 4B: Authentic VALORANT Per-Weapon Fire & Reload Slots */}
          {visibleWeaponGroups.map((group) => (
            <section key={group.category} className="border border-[#ECE8E1]/15 bg-[#0b131c]">
              <div className="flex items-center justify-between border-b border-white/10 bg-[#0a1119] px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-1 bg-[#FF4655]" />
                  <h3 className="font-valorant text-lg font-bold tracking-wider text-white">
                    {group.labelJa}
                  </h3>
                  <span className="font-valorant text-sm tracking-widest text-[#7f93a8]">
                    {group.labelEn}
                  </span>
                </div>
                <span className="font-mono-tabular text-[11px] text-[#9fb2c5]">
                  登録済{' '}
                  <strong className="text-[#00F5D4]">
                    {categoryRegisteredCounts[group.category]}
                  </strong>{' '}
                  / {group.category === 'melee' ? 1 : group.weapons.length * 2}
                </span>
              </div>

              <div className="divide-y divide-[#ECE8E1]/12">
                {group.weapons.map((weapon) => {
                  const fireSt = slotStates[weapon.fireSlotId];
                  const reloadSt = weapon.reloadSlotId ? slotStates[weapon.reloadSlotId] : null;
                  const weaponHasAny =
                    fireSt?.source !== 'synth' || (reloadSt && reloadSt.source !== 'synth');

                  return (
                    <div key={weapon.weaponId} className="bg-[#0d1721]/60">
                      {/* Weapon Header Strip */}
                      <div className="flex items-center justify-between border-b border-white/6 bg-[#101c28] px-3.5 py-1.5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-7 w-20 items-center justify-center px-1.5 ${
                              weaponHasAny
                                ? 'border border-[#00F5D4]/45 bg-[#00F5D4]/10'
                                : 'bg-[#081018]/80'
                            }`}
                          >
                            <OfficialWeaponIcon
                              weaponId={weapon.weaponId}
                              variant="display"
                              className="h-5 w-full"
                            />
                          </div>
                          <div>
                            <span className="font-valorant text-lg font-bold tracking-wider text-white">
                              {weapon.name.toUpperCase()}
                            </span>
                            <span className="ml-2 text-[11px] text-[#9fb2c5]">
                              {weapon.nameJa}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono-tabular text-[10px] text-[#7f93a8]">
                          {weapon.weaponId === 'knife'
                            ? '近接振り音 (行へD&D可)'
                            : '発砲音・リロード音 個別登録 (行へD&D可)'}
                        </span>
                      </div>

                      {/* Weapon Fire & Reload Sub-Rows */}
                      <div className="divide-y divide-white/6">
                        {renderSlotRow(
                          weapon.fireSlotId,
                          weapon.weaponId === 'knife' ? '振り音 (Melee)' : '発砲音 (Fire)',
                          `/sounds/${weapon.fireSlotId}.mp3`,
                          weapon.weaponId === 'knife'
                            ? 'ナイフ振り音（未登録時は近接フォールバック音）'
                            : `${weapon.nameJa} の発砲音（未登録時は武器種フォールバック音）`,
                          weapon.weaponId === 'knife'
                            ? { label: 'MELEE', tone: 'melee' }
                            : { label: 'FIRE', tone: 'fire' }
                        )}

                        {weapon.reloadSlotId &&
                          renderSlotRow(
                            weapon.reloadSlotId,
                            'リロード音 (Reload)',
                            `/sounds/${weapon.reloadSlotId}.mp3`,
                            `${weapon.nameJa} のリロード音（未登録時は武器種フォールバック音）`,
                            { label: 'RELOAD', tone: 'reload' }
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {/* Footer Bar */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE8E1]/15 bg-[#0a1119] px-5 py-3 text-[11px] text-[#9fb2c5]">
          <span>
            ページを再読み込みしても外部URLへ通信せず、IndexedDB内のローカルデータ＆切り出し設定から自動でAudioBufferへデコードされます
          </span>
          <div className="flex items-center gap-2">
            {summary.indexeddb > 0 && (
              <button
                type="button"
                disabled={busySlotId !== null}
                onClick={() => void handleClearAll()}
                className="cursor-pointer border border-[#FF4655]/50 bg-[#FF4655]/10 px-3 py-1.5 text-[11px] font-bold text-[#ff8d96] hover:bg-[#FF4655]/25 disabled:opacity-50 whitespace-nowrap"
              >
                IndexedDBを全リセット
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer bg-[#00F5D4] px-4 py-1.5 text-xs font-bold tracking-wider text-[#0a1119] hover:bg-[#7BF1A8] whitespace-nowrap"
            >
              完了
            </button>
          </div>
        </footer>

        {/* Sub-Modal: Audio Asset Acquisition Guide */}
        {guideOpen && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-[#060a10]/90 p-4 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setGuideOpen(false);
            }}
          >
            <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden border border-[#00F5D4]/50 bg-[#0f1923] shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/12 bg-[#0a1119] px-5 py-3.5">
                <div>
                  <h3 className="font-valorant text-2xl font-bold leading-none tracking-wider text-white">
                    音声素材の取得ガイド
                  </h3>
                  <p className="mt-1 text-xs text-[#9fb2c5]">
                    GoogleドライブフォルダをPCへダウンロード＆展開し、「音声フォルダを一括読み込み」で取り込むと次回以降通信ゼロで再生されます
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="cursor-pointer border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-bold text-[#ECE8E1] hover:border-[#00F5D4] hover:text-[#00F5D4] whitespace-nowrap"
                >
                  戻る
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                <div className="border border-white/12 bg-[#0b131c]">
                  <div className="border-b border-white/10 bg-[#0a1119] px-4 py-2 text-[11px] font-bold tracking-wider text-[#00F5D4]">
                    音声素材の入手元URL（新しいタブで開きます）
                  </div>
                  <div className="divide-y divide-white/8">
                    {AUDIO_ASSET_GUIDE_LINKS.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.03]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white">{item.title}</span>
                            <span className="font-mono-tabular text-[10px] text-[#7f93a8]">
                              {item.category}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#9fb2c5]">{item.note}</div>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 block truncate font-mono-tabular text-[11px] text-[#00F5D4] underline-offset-2 hover:underline"
                          >
                            {item.url}
                          </a>
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="border border-[#00F5D4]/50 bg-[#00F5D4]/12 px-3 py-1.5 text-xs font-bold text-[#00F5D4] transition-colors hover:bg-[#00F5D4]/25 whitespace-nowrap"
                        >
                          サイトを開く ↗
                        </a>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="border border-white/12 bg-[#0b131c] p-3.5">
                    <div className="text-xs font-bold text-[#00F5D4]">
                      方法1: フォルダ一括インポート（武器別自動判定）
                    </div>
                    <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-[#cbd5e1]">
                      <li>
                        ファイル名に武器名を含めて保存します（例:{' '}
                        <span className="font-mono-tabular text-white">vandal_fire.mp3</span>,{' '}
                        <span className="font-mono-tabular text-white">phantom_reload.mp3</span>,{' '}
                        <span className="font-mono-tabular text-white">sheriff.mp3</span>）。
                      </li>
                      <li>
                        「音声フォルダを一括読み込み」からフォルダを選択（または丸ごとドロップ）します。
                      </li>
                      <li>
                        各武器の発砲・リロードスロット、1st〜5th Killへ自動振り分け＆IndexedDB永久保存されます。
                      </li>
                    </ol>
                  </div>

                  <div className="border border-white/12 bg-[#0b131c] p-3.5">
                    <div className="text-xs font-bold text-sky-300">
                      方法2: まとめ音源の切り出し調整
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-[#cbd5e1]">
                      1本のMP3に複数サウンドが入っている場合は、各スロットの「切り出し」ボタンから
                      <span className="text-amber-300">開始位置 (Start秒)</span> と{' '}
                      <span className="text-amber-300">長さ (Dur秒)</span>{' '}
                      をスライダーで微調整できます。設定もIndexedDBへ永久保存されます。
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end border-t border-white/12 bg-[#0a1119] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="cursor-pointer bg-[#00F5D4] px-4 py-1.5 text-xs font-bold tracking-wider text-[#0a1119] hover:bg-[#7BF1A8] whitespace-nowrap"
                >
                  サウンドマネージャーへ戻る
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
