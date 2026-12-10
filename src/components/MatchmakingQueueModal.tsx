import React from 'react';
import { MatchmakingStatus, OnlineBackendMode } from '../game/netTypes';
import { RpButton, RpErrorBanner, RpLoadingSpinner, RpProgressBar } from './ui/RpUi';

interface MatchmakingQueueModalProps {
  status: MatchmakingStatus;
  modeLabel: string;
  mapLabel: string;
  backendMode: OnlineBackendMode;
  connectionError?: string | null;
  onCancel: () => void;
  onRetry?: () => void;
  onForceStartWithBots?: () => void;
}

export const MatchmakingQueueModal: React.FC<MatchmakingQueueModalProps> = ({
  status,
  modeLabel,
  mapLabel,
  backendMode,
  connectionError,
  onCancel,
  onRetry,
  onForceStartWithBots,
}) => {
  const mm = String(Math.floor(status.elapsedSec / 60)).padStart(2, '0');
  const ss = String(status.elapsedSec % 60).padStart(2, '0');
  const remainingSlots = Math.max(0, status.neededPlayers - status.foundPlayers);

  return (
    <div
      role="dialog"
      aria-label="マッチング待機中"
      className="fixed inset-x-0 bottom-5 z-40 mx-auto w-[min(92vw,760px)] px-2"
    >
      <div className="rp-screen-enter border border-[#18e6b8]/65 bg-[#09141f]/96 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.72)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <RpLoadingSpinner size="sm" />
              <span className="font-valorant text-3xl font-bold leading-none tracking-wider text-white tabular-nums">
                MATCHMAKING · {mm}:{ss}
              </span>
              <span className="text-xs font-semibold text-[#18e6b8]">
                {modeLabel}
              </span>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span className="text-xs font-medium text-[#cbd5e1]">
                マップ: {mapLabel} · 攻守ランダム
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#9fb2c5]">
              <span>{status.statusText}</span>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span className="font-mono font-bold text-[#ece8e1] tabular-nums">
                対人戦待機プレイヤー: {status.foundPlayers} / {status.neededPlayers} 名
              </span>
              {remainingSlots > 0 && status.botBackfillInSec > 0 ? (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#fbbf24] tabular-nums">
                    自動BOT補充まで {status.botBackfillInSec}秒
                  </span>
                </>
              ) : remainingSlots > 0 ? (
                <>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <span className="text-[11px] font-medium text-[#18e6b8]/90">
                    自動BOT補充なし
                  </span>
                </>
              ) : null}
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span className="text-[11px] text-[#8ea3b8]">
                {backendMode === 'supabase' ? 'オンライン対人戦キュー接続中' : 'P2P対人戦待機中'}
              </span>
            </div>

            <div className="mt-2.5">
              <RpProgressBar
                value={status.foundPlayers}
                max={Math.max(1, status.neededPlayers)}
                tone="mint"
                heightClass="h-1.5"
              />
            </div>
          </div>

          {/* Actions: Explicit BOT Fill (only remaining empty slots) & Cancel */}
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onForceStartWithBots && remainingSlots > 0 && (
              <RpButton variant="mint" size="md" onClick={onForceStartWithBots}>
                BOTで埋める (残り{remainingSlots}枠)
              </RpButton>
            )}
            <RpButton variant="danger" size="md" onClick={onCancel}>
              マッチング中止
            </RpButton>
          </div>
        </div>

        {connectionError && (
          <div className="mt-3">
            <RpErrorBanner
              title="通信エラー"
              message={connectionError}
              onRetry={onRetry}
              retryLabel="再接続して検索"
            />
          </div>
        )}
      </div>
    </div>
  );
};
