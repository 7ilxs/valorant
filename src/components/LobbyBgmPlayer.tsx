import React, { useEffect, useRef } from 'react';

export const LOBBY_BGM_YOUTUBE_URL =
  'https://www.youtube.com/watch?v=ZwvzFDFlzkg&list=RDZwvzFDFlzkg&start_radio=1';
export const LOBBY_BGM_VIDEO_ID = 'ZwvzFDFlzkg';

export const AGENT_SELECT_BGM_YOUTUBE_URL =
  'https://www.youtube.com/watch?v=4Vi9woaCJBg&list=RD4Vi9woaCJBg&start_radio=1';
export const AGENT_SELECT_BGM_VIDEO_ID = '4Vi9woaCJBg';

interface YtPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YtPlayerOptions {
  height?: string | number;
  width?: string | number;
  videoId: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: { target: YtPlayerInstance }) => void;
    onStateChange?: (event: { target: YtPlayerInstance; data: number }) => void;
    onError?: (event: { data: number }) => void;
  };
}

interface YtNamespace {
  Player: new (element: HTMLElement, options: YtPlayerOptions) => YtPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YtNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YtNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YtNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YtNamespace>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const finish = () => {
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      }
    };

    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // ignore previous callback errors
      }
      finish();
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API'));
      };
      document.head.appendChild(script);
    } else {
      // Poll briefly in case the script finished loading before callback registration
      const checkInterval = window.setInterval(() => {
        if (window.YT && typeof window.YT.Player === 'function') {
          window.clearInterval(checkInterval);
          finish();
        }
      }, 150);
      window.setTimeout(() => window.clearInterval(checkInterval), 10000);
    }
  });

  return ytApiPromise;
}

interface LobbyBgmPlayerProps {
  active: boolean;
  volume: number; // Effective BGM volume in [0, 1]
  videoId?: string;
  restartOnActivate?: boolean;
}

/**
 * Invisible YouTube IFrame API audio player for Lobby / Menu / Agent Select BGM.
 * Respects Master & BGM volume sliders, loops cleanly, pauses immediately when inactive,
 * and automatically resumes on first user interaction if browser autoplay policy initially blocks sound.
 */
export const LobbyBgmPlayer: React.FC<LobbyBgmPlayerProps> = ({
  active,
  volume,
  videoId = LOBBY_BGM_VIDEO_ID,
  restartOnActivate = false,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YtPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const activeRef = useRef(active);
  const prevActiveRef = useRef(active);
  const volumeRef = useRef(volume);
  const needsUnlockPlayRef = useRef(false);

  activeRef.current = active;
  volumeRef.current = volume;

  const syncPlayback = (fromUserGesture = false, seekToStart = false) => {
    const player = playerRef.current;
    if (!player || !readyRef.current) return;

    const volPct = Math.round(Math.max(0, Math.min(1, volumeRef.current)) * 100);
    try {
      if (!activeRef.current || volPct <= 0) {
        needsUnlockPlayRef.current = false;
        player.setVolume(0);
        player.mute();
        player.pauseVideo();
        return;
      }

      if (seekToStart) {
        player.seekTo(0, true);
      }
      player.unMute();
      player.setVolume(volPct);
      const state = player.getPlayerState();
      // YT.PlayerState: PLAYING = 1, BUFFERING = 3
      if (seekToStart || (state !== 1 && state !== 3)) {
        player.playVideo();
      }
      if (!fromUserGesture) {
        // Check shortly after whether browser autoplay policy kept playback paused/unstarted
        window.setTimeout(() => {
          const cur = playerRef.current;
          if (!cur || !readyRef.current || !activeRef.current) return;
          try {
            const st = cur.getPlayerState();
            if (st !== 1 && st !== 3) {
              needsUnlockPlayRef.current = true;
            } else {
              needsUnlockPlayRef.current = false;
            }
          } catch {
            // ignore
          }
        }, 450);
      } else {
        needsUnlockPlayRef.current = false;
      }
    } catch {
      // ignore transient YouTube iframe postMessage errors
    }
  };

  useEffect(() => {
    let disposed = false;

    const mountEl = document.createElement('div');
    if (hostRef.current) {
      hostRef.current.innerHTML = '';
      hostRef.current.appendChild(mountEl);
    }

    loadYouTubeIframeApi()
      .then((YT) => {
        if (disposed || !mountEl.isConnected) return;
        const player = new YT.Player(mountEl, {
          width: 200,
          height: 200,
          videoId,
          playerVars: {
            autoplay: activeRef.current ? 1 : 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            loop: 1,
            playlist: videoId,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (disposed) {
                try {
                  ev.target.destroy();
                } catch {
                  // ignore
                }
                return;
              }
              playerRef.current = ev.target;
              readyRef.current = true;
              const iframe = hostRef.current?.querySelector('iframe');
              if (iframe) {
                iframe.setAttribute('allow', 'autoplay; encrypted-media');
                iframe.setAttribute('tabindex', '-1');
                iframe.setAttribute('aria-hidden', 'true');
              }
              syncPlayback(false);
            },
            onStateChange: (ev) => {
              if (disposed) return;
              // 0 = ENDED -> seamlessly loop while active
              if (ev.data === 0 && activeRef.current && volumeRef.current > 0) {
                try {
                  ev.target.seekTo(0, true);
                  ev.target.playVideo();
                } catch {
                  // ignore
                }
              } else if (ev.data === 1) {
                needsUnlockPlayRef.current = false;
                if (!activeRef.current || volumeRef.current <= 0) {
                  try {
                    ev.target.setVolume(0);
                    ev.target.mute();
                    ev.target.pauseVideo();
                  } catch {
                    // ignore
                  }
                }
              }
            },
          },
        });
        playerRef.current = player;
      })
      .catch(() => {
        // Offline or blocked YouTube script — fail silently without disturbing lobby UI
      });

    return () => {
      disposed = true;
      readyRef.current = false;
      const p = playerRef.current;
      playerRef.current = null;
      if (p) {
        try {
          p.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, [videoId]);

  useEffect(() => {
    const justActivated = active && !prevActiveRef.current;
    prevActiveRef.current = active;
    syncPlayback(false, Boolean(restartOnActivate && justActivated));
  }, [active, volume, restartOnActivate]);

  // Resume playback seamlessly on first user gesture if browser autoplay policy blocked initial start
  useEffect(() => {
    const handleUserGesture = () => {
      if (!activeRef.current || volumeRef.current <= 0) return;
      if (!readyRef.current || !playerRef.current) return;
      try {
        const st = playerRef.current.getPlayerState();
        if (needsUnlockPlayRef.current || (st !== 1 && st !== 3)) {
          syncPlayback(true);
        }
      } catch {
        // ignore
      }
    };

    window.addEventListener('pointerdown', handleUserGesture, { passive: true, capture: true });
    window.addEventListener('keydown', handleUserGesture, { passive: true, capture: true });
    window.addEventListener('touchstart', handleUserGesture, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handleUserGesture, true);
      window.removeEventListener('keydown', handleUserGesture, true);
      window.removeEventListener('touchstart', handleUserGesture, true);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none fixed -left-[9999px] -top-[9999px] h-[200px] w-[200px] opacity-0"
    />
  );
};
