import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AimTrajectorySegment, AimTrajectorySummary, FlickClassification } from '../game/types';

interface AimTrajectoryCanvasProps {
  summary?: AimTrajectorySummary;
  compact?: boolean;
}

const CLASSIFICATION_META: Record<
  FlickClassification,
  { labelJa: string; color: string; bgClass: string; textClass: string }
> = {
  optimal: {
    labelJa: '適正フリック',
    color: '#18e6b8',
    bgClass: 'border-[#18e6b8]/50 bg-[#18e6b8]/15',
    textClass: 'text-[#18e6b8]',
  },
  overflick: {
    labelJa: 'オーバーフリック (通り過ぎ)',
    color: '#ff4655',
    bgClass: 'border-[#ff4655]/50 bg-[#ff4655]/15',
    textClass: 'text-[#ff7b86]',
  },
  shortflick: {
    labelJa: 'ショートフリック (手前止まり)',
    color: '#fbbf24',
    bgClass: 'border-amber-400/50 bg-amber-500/15',
    textClass: 'text-amber-300',
  },
};

export const AimTrajectoryCanvas: React.FC<AimTrajectoryCanvasProps> = ({
  summary,
  compact = false,
}) => {
  const segments = summary?.segments ?? [];
  const [selectedMode, setSelectedMode] = useState<'latest' | 'all' | number>('latest');
  const [playing, setPlaying] = useState(true);
  const [speedMult, setSpeedMult] = useState<0.5 | 1>(0.5);
  const [progress, setProgress] = useState(1);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeSegment: AimTrajectorySegment | null = useMemo(() => {
    if (segments.length === 0 || selectedMode === 'all') return null;
    if (selectedMode === 'latest') return segments[segments.length - 1];
    return segments.find((s) => s.id === selectedMode) ?? segments[segments.length - 1];
  }, [segments, selectedMode]);

  useEffect(() => {
    if (activeSegment) {
      setProgress(0);
      setPlaying(true);
    } else {
      setProgress(1);
    }
  }, [activeSegment?.id, selectedMode]);

  useEffect(() => {
    if (!playing || !activeSegment) return;
    let rafId = 0;
    let lastTs = performance.now();
    const replayDurationMs = Math.max(450, Math.min(2600, activeSegment.durationMs / speedMult));

    const step = (now: number) => {
      const dt = Math.min(60, now - lastTs);
      lastTs = now;
      setProgress((prev) => {
        const next = prev + dt / replayDurationMs;
        if (next >= 1) {
          setPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, activeSegment, speedMult]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || (compact ? 310 : 560);
    const height = canvas.clientHeight || (compact ? 165 : 200);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#070d15';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    const gridStep = compact ? 24 : 28;
    for (let x = gridStep; x < width; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = gridStep; y < height; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    if (segments.length === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BOTを撃破するとクロスヘア軌道が記録・再生されます', width / 2, height / 2);
      return;
    }

    const segmentsToDraw = selectedMode === 'all' ? segments : activeSegment ? [activeSegment] : [];
    if (segmentsToDraw.length === 0) return;

    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    for (const seg of segmentsToDraw) {
      minX = Math.min(minX, seg.targetDxDeg);
      maxX = Math.max(maxX, seg.targetDxDeg);
      minY = Math.min(minY, seg.targetDyDeg);
      maxY = Math.max(maxY, seg.targetDyDeg);
      for (const p of seg.samples) {
        minX = Math.min(minX, p.dxDeg);
        maxX = Math.max(maxX, p.dxDeg);
        minY = Math.min(minY, p.dyDeg);
        maxY = Math.max(maxY, p.dyDeg);
      }
    }

    const padPx = compact ? 24 : 32;
    const spanX = Math.max(4, maxX - minX);
    const spanY = Math.max(2.6, maxY - minY);
    const scale = Math.min((width - padPx * 2) / spanX, (height - padPx * 2) / spanY);
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const toX = (dxDeg: number) => width / 2 + (dxDeg - midX) * scale;
    const toY = (dyDeg: number) => height / 2 - (dyDeg - midY) * scale;

    const ox = toX(0);
    const oy = toY(0);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, height);
    ctx.moveTo(0, oy);
    ctx.lineTo(width, oy);
    ctx.stroke();
    ctx.setLineDash([]);

    segmentsToDraw.forEach((seg, segIdx) => {
      const meta = CLASSIFICATION_META[seg.classification];
      const isAllMode = selectedMode === 'all';
      const alpha = isAllMode ? 0.45 + (segIdx / Math.max(1, segmentsToDraw.length)) * 0.45 : 1.0;

      const tx = toX(seg.targetDxDeg);
      const ty = toY(seg.targetDyDeg);

      ctx.save();
      ctx.strokeStyle = isAllMode ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = alpha;
      const targetRadius = compact ? 7 : 9;
      ctx.fillStyle = seg.headshot ? 'rgba(255, 70, 85, 0.22)' : 'rgba(251, 191, 36, 0.18)';
      ctx.strokeStyle = seg.headshot ? '#ff4655' : '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(tx, ty, targetRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const samples = seg.samples;
      if (samples.length < 2) return;
      const maxT = Math.max(1, samples[samples.length - 1].tMs);
      const cutoffT = isAllMode ? maxT : maxT * progress;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = isAllMode ? 1.6 : 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let cursorX = ox;
      let cursorY = oy;

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        if (s.tMs <= cutoffT) {
          const px = toX(s.dxDeg);
          const py = toY(s.dyDeg);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
          cursorX = px;
          cursorY = py;
        } else if (i > 0) {
          const prev = samples[i - 1];
          const dt = Math.max(1, s.tMs - prev.tMs);
          const frac = Math.max(0, Math.min(1, (cutoffT - prev.tMs) / dt));
          const ix = prev.dxDeg + (s.dxDeg - prev.dxDeg) * frac;
          const iy = prev.dyDeg + (s.dyDeg - prev.dyDeg) * frac;
          cursorX = toX(ix);
          cursorY = toY(iy);
          ctx.lineTo(cursorX, cursorY);
          break;
        }
      }
      ctx.stroke();

      if (!isAllMode) {
        for (const s of samples) {
          if (s.tMs > cutoffT) break;
          if (s.isShot && !s.isHit) {
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(toX(s.dxDeg), toY(s.dyDeg), 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (!isAllMode && progress >= 0.85) {
        if (seg.classification === 'overflick' && seg.peakOvershootPoint) {
          const px = toX(seg.peakOvershootPoint.dxDeg);
          const py = toY(seg.peakOvershootPoint.dyDeg);
          ctx.strokeStyle = '#ff4655';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#ff8b95';
          ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`OVER +${seg.overshootDeg.toFixed(1)}°`, px + 8, py - 4);
        } else if (seg.classification === 'shortflick' && seg.shortStopPoint) {
          const px = toX(seg.shortStopPoint.dxDeg);
          const py = toY(seg.shortStopPoint.dyDeg);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(px, py, 5.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#fde68a';
          ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`SHORT -${seg.undershootDeg.toFixed(1)}°`, px + 8, py - 4);
        }
      }

      if (!isAllMode) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cursorX, cursorY, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    });

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(ox, oy, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('START', ox + 6, oy + 3);

    if (activeSegment && selectedMode !== 'all') {
      const tx = toX(activeSegment.targetDxDeg);
      const ty = toY(activeSegment.targetDyDeg);
      ctx.fillStyle = activeSegment.headshot ? '#ff7b86' : '#fde68a';
      ctx.fillText(activeSegment.headshot ? 'TARGET (HS)' : 'TARGET', tx + 11, ty + 3);
    }
  }, [segments, activeSegment, selectedMode, progress, compact]);

  const activeMeta = activeSegment ? CLASSIFICATION_META[activeSegment.classification] : null;

  return (
    <div className="space-y-2 border border-white/12 bg-[#0a121b] p-2.5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-mono text-[10px] font-bold tracking-[0.18em] text-cyan-300">
            AIM TRAJECTORY REPLAY ({segments.length} KILLS)
          </div>
          {activeSegment && activeMeta && (
            <div className={`mt-0.5 font-mono text-[10px] font-bold ${activeMeta.textClass}`}>
              #{activeSegment.id} · {activeMeta.labelJa} · 効率 {activeSegment.efficiencyPct}% ·{' '}
              {activeSegment.durationMs}ms
              {activeSegment.overshootDeg > 0
                ? ` · 通り過ぎ +${activeSegment.overshootDeg.toFixed(1)}°`
                : activeSegment.undershootDeg > 0
                  ? ` · 手前止まり -${activeSegment.undershootDeg.toFixed(1)}°`
                  : ''}
            </div>
          )}
        </div>

        {summary && segments.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            <span className="border border-[#18e6b8]/40 bg-[#18e6b8]/12 px-1.5 py-0.5 text-[#18e6b8]">
              適正 {summary.optimalCount}
            </span>
            <span className="border border-[#ff4655]/40 bg-[#ff4655]/12 px-1.5 py-0.5 text-[#ff8b95]">
              オーバー {summary.overflickCount}
            </span>
            <span className="border border-amber-400/40 bg-amber-500/12 px-1.5 py-0.5 text-amber-300">
              ショート {summary.shortflickCount}
            </span>
            <span className="border border-white/15 bg-white/5 px-1.5 py-0.5 text-white/80">
              効率 {summary.avgEfficiencyPct}%
            </span>
          </div>
        )}
      </div>

      <canvas
        ref={canvasRef}
        className={`block w-full border border-white/12 ${compact ? 'h-[165px]' : 'h-[195px]'}`}
      />

      {segments.length > 0 && (
        <div className="space-y-1.5">
          {selectedMode !== 'all' && activeSegment && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (progress >= 0.99) setProgress(0);
                  setPlaying((p) => !p);
                }}
                className="cursor-pointer border border-[#18e6b8]/60 bg-[#18e6b8]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18e6b8] hover:bg-[#18e6b8]/25"
              >
                {playing ? '一時停止' : progress >= 0.99 ? '再生' : '再開'}
              </button>
              <button
                type="button"
                onClick={() => setSpeedMult((s) => (s === 0.5 ? 1 : 0.5))}
                className="cursor-pointer border border-white/15 bg-black/35 px-2 py-0.5 font-mono text-[10px] font-bold text-white/80 hover:bg-white/10"
              >
                {speedMult}x
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(progress * 100)}
                onChange={(e) => {
                  setPlaying(false);
                  setProgress(Number(e.target.value) / 100);
                }}
                className="flex-1 accent-[#18e6b8]"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedMode('all')}
              className={`cursor-pointer border px-2 py-0.5 font-mono text-[10px] font-bold ${
                selectedMode === 'all'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/12 bg-black/35 text-white/65 hover:text-white'
              }`}
            >
              全軌跡
            </button>
            {segments.map((seg) => {
              const isSelected =
                selectedMode === seg.id ||
                (selectedMode === 'latest' && seg.id === segments[segments.length - 1].id);
              const meta = CLASSIFICATION_META[seg.classification];
              return (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setSelectedMode(seg.id)}
                  className={`flex cursor-pointer items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    isSelected
                      ? `${meta.bgClass} ${meta.textClass}`
                      : 'border-white/10 bg-black/30 text-white/60 hover:text-white'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  #{seg.id}
                  {seg.headshot ? '★' : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
