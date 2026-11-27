import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../game/audio';

interface MatchFoundOverlayProps {
  onComplete: () => void;
}

/**
 * Full-screen VALORANT-inspired "対戦が見つかりました" (Match Found) 5 -> 0 countdown overlay
 * displayed after all players are ready / bot-filled and right before entering Agent Select.
 */
export const MatchFoundOverlay: React.FC<MatchFoundOverlayProps> = ({ onComplete }) => {
  const [count, setCount] = useState<number>(5);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    completedRef.current = false;
    setCount(5);
    audioEngine.playUiClick(true);

    let current = 5;
    let finishTimer: number | null = null;
    const interval = window.setInterval(() => {
      current -= 1;
      if (current >= 0) {
        setCount(current);
        audioEngine.playUiClick(true);
      }
      if (current <= 0) {
        window.clearInterval(interval);
        finishTimer = window.setTimeout(() => {
          if (!completedRef.current) {
            completedRef.current = true;
            onCompleteRef.current();
          }
        }, 420);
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
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center select-none overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse 68% 42% at 50% 45%, rgba(255, 70, 85, 0.14) 0%, rgba(12, 18, 28, 0.88) 54%, rgba(8, 12, 20, 0.94) 100%)',
        backdropFilter: 'blur(2px)',
      }}
    >
      {/* Subtle wide horizontal crimson ambient glow behind the Japanese title */}
      <div
        className="pointer-events-none absolute left-1/2 top-[43%] h-[180px] w-[720px] max-w-[92vw] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(255, 70, 85, 0.22) 0%, rgba(255, 70, 85, 0.06) 48%, transparent 74%)',
        }}
      />

      {/* Main Centered Block */}
      <div className="relative z-10 flex flex-col items-center">
        <h1
          className="text-center font-black tracking-[0.06em] text-[#ff4655]"
          style={{
            fontSize: 'clamp(2.4rem, 5.6vw, 4.75rem)',
            textShadow: '0 0 28px rgba(255, 70, 85, 0.45), 0 4px 18px rgba(0, 0, 0, 0.6)',
            fontFamily:
              '"Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", system-ui, sans-serif',
          }}
        >
          対戦が見つかりました
        </h1>

        {/* Countdown Digit & Geometric Red V-Chevron Emblem */}
        <div className="relative mt-5 flex flex-col items-center">
          <div
            key={count}
            className="font-valorant font-bold leading-none text-white tabular-nums"
            style={{
              fontSize: 'clamp(4.8rem, 8.8vw, 7.2rem)',
              textShadow: '0 4px 22px rgba(0, 0, 0, 0.65), 0 0 14px rgba(255, 255, 255, 0.2)',
            }}
          >
            {count}
          </div>

          {/* VALORANT-style thin crimson geometric V-chevron line ornament beneath the countdown */}
          <svg
            viewBox="0 0 320 155"
            className="-mt-12 h-[155px] w-[320px] pointer-events-none"
            fill="none"
            aria-hidden="true"
          >
            {/* Outer V-lines framing the digit */}
            <path
              d="M72 22 L104 56 L104 72 L160 128 L216 72 L216 56 L248 22"
              stroke="#ff4655"
              strokeWidth="1.2"
              strokeOpacity="0.82"
            />
            {/* Secondary wing horizontal ticks */}
            <path
              d="M54 50 L82 50 L102 70 M266 50 L238 50 L218 70"
              stroke="#ff4655"
              strokeWidth="1"
              strokeOpacity="0.62"
            />
            {/* Inner sharp V-chevron */}
            <path
              d="M108 82 L160 134 L212 82"
              stroke="#ff4655"
              strokeWidth="1.35"
              strokeOpacity="0.9"
            />
            {/* Lower double chevron tip */}
            <path
              d="M126 108 L160 142 L194 108"
              stroke="#ff4655"
              strokeWidth="1.1"
              strokeOpacity="0.68"
            />
            {/* Center crimson inverted triangle emblem */}
            <polygon points="154,104 166,104 160,113" fill="#ff4655" fillOpacity="0.92" />
            {/* Tiny accent diamond at the bottom apex */}
            <polygon points="160,145 163,149 160,153 157,149" fill="#ff4655" fillOpacity="0.85" />
          </svg>
        </div>
      </div>
    </div>
  );
};
