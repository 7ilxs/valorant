import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../game/audio';

interface MatchFoundOverlayProps {
  modeLabel?: string;
  mapLabel?: string;
  onComplete: () => void;
}

/**
 * Full-screen RADIANT POINT "対戦が見つかりました" (Match Found) 5 -> 0 countdown overlay
 * displayed once all required players / BOT fills are confirmed and immediately before Agent Select.
 * Guards strictly against duplicate callbacks or overlapping timers.
 */
export const MatchFoundOverlay: React.FC<MatchFoundOverlayProps> = ({
  modeLabel,
  mapLabel,
  onComplete,
}) => {
  const [count, setCount] = useState<number>(5);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    completedRef.current = false;
    setCount(5);
    audioEngine.playMatchFoundChime();

    let current = 5;
    let finishTimer: number | null = null;
    const interval = window.setInterval(() => {
      current -= 1;
      if (current >= 0) {
        setCount(current);
        audioEngine.playUiClick(current > 0);
      }
      if (current <= 0) {
        window.clearInterval(interval);
        finishTimer = window.setTimeout(() => {
          if (!completedRef.current) {
            completedRef.current = true;
            onCompleteRef.current();
          }
        }, 380);
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
      if (finishTimer !== null) {
        window.clearTimeout(finishTimer);
      }
    };
  }, []);

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-label="対戦が見つかりました"
      className="fixed inset-0 z-[75] flex flex-col items-center justify-center overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(ellipse 68% 42% at 50% 45%, rgba(255, 70, 85, 0.16) 0%, rgba(11, 18, 28, 0.9) 54%, rgba(7, 11, 18, 0.96) 100%)',
      }}
    >
      {/* Subtle wide horizontal crimson ambient glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-[43%] h-[180px] w-[720px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(255, 70, 85, 0.24) 0%, rgba(255, 70, 85, 0.06) 48%, transparent 74%)',
        }}
      />

      {/* Main Centered Block */}
      <div className="rp-screen-enter relative z-10 flex flex-col items-center px-6">
        {(modeLabel || mapLabel) && (
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[#cbd5e1]">
            {modeLabel && <span>{modeLabel}</span>}
            {modeLabel && mapLabel && <span aria-hidden="true">·</span>}
            {mapLabel && <span className="text-[#18e6b8]">{mapLabel}</span>}
          </div>
        )}

        <h1
          className="text-center font-black tracking-[0.06em] text-[#ff4655]"
          style={{
            fontSize: 'clamp(2.25rem, 5.4vw, 4.75rem)',
            textShadow: '0 0 28px rgba(255, 70, 85, 0.45), 0 4px 18px rgba(0, 0, 0, 0.6)',
            fontFamily:
              '"Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", system-ui, sans-serif',
          }}
        >
          対戦が見つかりました
        </h1>

        <p className="mt-1.5 text-xs font-medium tracking-wider text-[#9fb2c5]">
          カウントダウン終了後にマップを発表し、エージェント選択へ移動します
        </p>

        {/* Countdown Digit & Geometric Red V-Chevron Emblem */}
        <div className="relative mt-4 flex flex-col items-center">
          <div
            key={count}
            className="rp-count-pop font-valorant font-bold leading-none text-white tabular-nums"
            style={{
              fontSize: 'clamp(4.6rem, 8.6vw, 7.2rem)',
              textShadow: '0 4px 22px rgba(0, 0, 0, 0.65), 0 0 14px rgba(255, 255, 255, 0.2)',
            }}
          >
            {count}
          </div>

          <svg
            viewBox="0 0 320 155"
            className="pointer-events-none -mt-12 h-[155px] w-[320px]"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M72 22 L104 56 L104 72 L160 128 L216 72 L216 56 L248 22"
              stroke="#ff4655"
              strokeWidth="1.2"
              strokeOpacity="0.82"
            />
            <path
              d="M54 50 L82 50 L102 70 M266 50 L238 50 L218 70"
              stroke="#ff4655"
              strokeWidth="1"
              strokeOpacity="0.62"
            />
            <path
              d="M108 82 L160 134 L212 82"
              stroke="#ff4655"
              strokeWidth="1.35"
              strokeOpacity="0.9"
            />
            <path
              d="M126 108 L160 142 L194 108"
              stroke="#ff4655"
              strokeWidth="1.1"
              strokeOpacity="0.68"
            />
            <polygon points="154,104 166,104 160,113" fill="#ff4655" fillOpacity="0.92" />
            <polygon points="160,145 163,149 160,153 157,149" fill="#ff4655" fillOpacity="0.85" />
          </svg>
        </div>
      </div>
    </div>
  );
};
