import React, { useEffect, useState } from 'react';
import lobbyBg from '../assets/images/rp_lobby_hangar_bg_1795661927846.jpg';
import { ValorantMark } from './ValorantArt';

interface BootSplashOverlayProps {
  onComplete: () => void;
}

export const BootSplashOverlay: React.FC<BootSplashOverlayProps> = ({ onComplete }) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFadingOut(true), 1350);
    const doneTimer = window.setTimeout(() => onComplete(), 1680);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        setFadingOut(true);
        window.setTimeout(onComplete, 180);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onComplete]);

  return (
    <div
      onClick={() => {
        setFadingOut(true);
        window.setTimeout(onComplete, 180);
      }}
      className={`fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#080e16] text-[#ece8e1] transition-opacity duration-300 select-none ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <img
        src={lobbyBg}
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28 scale-105"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(16, 30, 44, 0.45) 0%, rgba(8, 14, 22, 0.94) 72%, rgba(6, 10, 16, 0.99) 100%)',
        }}
      />

      {/* Geometric Corner Framing */}
      <div className="pointer-events-none absolute inset-8 border border-white/10">
        <div className="absolute -left-px -top-px h-5 w-5 border-l-2 border-t-2 border-[#ff4655]" />
        <div className="absolute -right-px -top-px h-5 w-5 border-r-2 border-t-2 border-[#18e6b8]" />
        <div className="absolute -bottom-px -left-px h-5 w-5 border-b-2 border-l-2 border-[#18e6b8]" />
        <div className="absolute -bottom-px -right-px h-5 w-5 border-b-2 border-r-2 border-[#ff4655]" />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center px-6">
        <div className="flex h-20 w-20 items-center justify-center border border-[#ff4655]/50 bg-[#121d2b]/80 shadow-[0_0_40px_rgba(255,70,85,0.28)]">
          <ValorantMark className="h-11 w-11 text-[#ff4655]" />
        </div>

        <div className="mt-6 font-mono text-[11px] font-bold tracking-[0.38em] text-[#18e6b8]">
          TACTICAL PROTOCOL INITIATED
        </div>
        <h1 className="mt-1.5 font-valorant text-6xl font-bold tracking-[0.18em] text-[#ece8e1] sm:text-7xl">
          RADIANT POINT
        </h1>
        <div className="mt-1.5 text-xs tracking-[0.26em] text-[#9fb2c5]">
          5V5 COMPETITIVE TACTICAL SHOOTER
        </div>

        {/* Crisp Animated Progress Bar */}
        <div className="mt-8 h-1 w-72 overflow-hidden bg-white/10">
          <div className="rp-boot-bar h-full w-full bg-gradient-to-r from-[#ff4655] via-[#ece8e1] to-[#18e6b8]" />
        </div>

        <div className="mt-4 font-mono text-[10px] tracking-[0.24em] text-white/45">
          CLICK OR PRESS ANY KEY TO CONTINUE
        </div>
      </div>
    </div>
  );
};
