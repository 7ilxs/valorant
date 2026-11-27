import React, { useEffect, useRef, useState } from 'react';
import lobbyBg from '../assets/images/rp_lobby_hangar_bg_1795661927846.jpg';
import { audioEngine } from '../game/audio';
import { OnlineBackendMode } from '../game/netTypes';
import { loadProgressionState } from '../game/progressionStore';
import { preloadValorantApiAssets } from '../game/valorantApi';
import { RpLoadingSpinner, RpProgressBar } from './ui/RpUi';
import { ValorantMark } from './ValorantArt';

interface BootSplashOverlayProps {
  onlineBackendMode?: OnlineBackendMode;
  onComplete: () => void;
}

const APP_VERSION = '2.0.0';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms)),
  ]);
}

export const BootSplashOverlay: React.FC<BootSplashOverlayProps> = ({
  onlineBackendMode = 'guest_offline',
  onComplete,
}) => {
  const [progress, setProgress] = useState(12);
  const [stepLabel, setStepLabel] = useState('クライアント環境を初期化中...');
  const [initReady, setInitReady] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const finishBoot = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => onCompleteRef.current(), 240);
  };

  useEffect(() => {
    let cancelled = false;
    let autoExitTimer: number | null = null;

    const runRealBoot = async () => {
      // Step 1: Load local progression profile & verify storage
      setProgress(22);
      setStepLabel('プレイヤープロファイル・戦績データを読込中...');
      try {
        loadProgressionState();
      } catch {
        // fallback handled inside loadProgressionState
      }

      // Step 2: Fonts & Local Audio Bank preload (real promises with bounded timeout)
      setProgress(48);
      setStepLabel('フォントおよびオーディオバンクを準備中...');
      const fontReady =
        typeof document !== 'undefined' && 'fonts' in document
          ? withTimeout(document.fonts.ready, 1500)
          : Promise.resolve(null);
      const audioReady = withTimeout(audioEngine.initLocalAudioBank(), 1800);
      await Promise.all([fontReady, audioReady]);
      if (cancelled) return;

      // Step 3: Agent / Weapon metadata & icons preload (bounded so offline never hangs)
      setProgress(78);
      setStepLabel('エージェント・武器アセットを同期中...');
      await withTimeout(preloadValorantApiAssets(), 2600);
      if (cancelled) return;

      setProgress(100);
      setStepLabel('起動準備完了');
      setInitReady(true);

      // Prompt transition once real initialization completes (no bloated artificial wait)
      autoExitTimer = window.setTimeout(() => {
        if (!cancelled) finishBoot();
      }, 280);
    };

    void runRealBoot();

    return () => {
      cancelled = true;
      if (autoExitTimer !== null) window.clearTimeout(autoExitTimer);
    };
  }, []);

  useEffect(() => {
    if (!initReady) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        finishBoot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [initReady]);

  const connectionText =
    onlineBackendMode === 'supabase'
      ? 'オンライン接続済 (Supabase Realtime)'
      : onlineBackendMode === 'local_ws'
      ? 'ローカルサーバー接続済'
      : 'オフライン / ゲストモード';

  return (
    <div
      onClick={() => {
        if (initReady) finishBoot();
      }}
      className={`fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-[#080e16] text-[#ece8e1] transition-opacity duration-250 select-none ${
        initReady ? 'cursor-pointer' : 'cursor-default'
      } ${fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      {/* Original RADIANT POINT Hangar Backdrop */}
      <img
        src={lobbyBg}
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-30"
      />
      <div
        className="pointer-events-none absolute inset-0 rp-tactical-grid"
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(16, 30, 44, 0.42) 0%, rgba(8, 14, 22, 0.92) 68%, rgba(6, 10, 16, 0.99) 100%)',
        }}
      />

      {/* Architectural Corner Framing */}
      <div className="pointer-events-none absolute inset-6 border border-white/10 sm:inset-8">
        <div className="absolute -left-px -top-px h-5 w-5 border-l-2 border-t-2 border-[#ff4655]" />
        <div className="absolute -right-px -top-px h-5 w-5 border-r-2 border-t-2 border-[#18e6b8]" />
        <div className="absolute -bottom-px -left-px h-5 w-5 border-b-2 border-l-2 border-[#18e6b8]" />
        <div className="absolute -bottom-px -right-px h-5 w-5 border-b-2 border-r-2 border-[#ff4655]" />
      </div>

      {/* Top Meta Bar: Version & Connection Status */}
      <div className="relative z-10 flex items-center justify-between px-10 pt-10 text-[11px] font-medium text-[#9fb2c5] sm:px-14 sm:pt-12">
        <div className="font-mono tabular-nums tracking-wider">
          BUILD {APP_VERSION}
        </div>
        <div className="flex items-center gap-2 font-medium text-[#cbd5e1]">
          <span
            className={`inline-block h-2 w-2 ${
              onlineBackendMode === 'supabase'
                ? 'bg-[#18e6b8]'
                : onlineBackendMode === 'local_ws'
                ? 'bg-sky-400'
                : 'bg-slate-400'
            }`}
            aria-hidden="true"
          />
          <span>{connectionText}</span>
        </div>
      </div>

      {/* Center Brand Emblem & Real Initialization Progress */}
      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center border border-[#ff4655]/55 bg-[#101c28]/88 shadow-[0_0_44px_rgba(255,70,85,0.26)]">
          <ValorantMark className="h-11 w-11 text-[#ff4655]" />
        </div>

        <h1 className="mt-6 font-valorant text-6xl font-bold tracking-[0.18em] text-[#ece8e1] sm:text-7xl">
          RADIANT POINT
        </h1>
        <p className="mt-1.5 text-xs font-medium tracking-[0.24em] text-[#9fb2c5]">
          5V5 TACTICAL SHOOTER
        </p>

        <div className="mt-8 w-full max-w-sm">
          <RpProgressBar
            value={progress}
            label={stepLabel}
            showPercent
            tone="gradient"
            heightClass="h-1.5"
          />
          <div className="mt-3 flex min-h-[20px] items-center justify-center">
            {!initReady ? (
              <RpLoadingSpinner size="sm" label="リソース検証中" />
            ) : (
              <span className="font-mono text-[11px] tracking-wider text-[#18e6b8]">
                クリックまたはキー入力で続行
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Quiet Copyright / Platform Info */}
      <div className="relative z-10 flex items-center justify-between px-10 pb-10 text-[11px] text-[#7f93a8] sm:px-14 sm:pb-12">
        <span>RADIANT POINT CLIENT</span>
        <span className="font-mono tabular-nums">30 AGENTS · 13 MAPS · 19 WEAPONS</span>
      </div>
    </div>
  );
};
