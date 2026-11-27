import React, { useEffect, useState } from 'react';
import type { PerfMonitorMode, PerfTelemetry } from '../game/types';

interface PerformanceOverlayProps {
  mode: PerfMonitorMode;
  getTelemetry: () => PerfTelemetry | null;
}

const QUALITY_LABELS: Record<PerfTelemetry['effectiveQuality'], string> = {
  ultra: '最高品質',
  high: '高品質',
  medium: '中品質',
  low: '低品質',
  very_low: '最低品質',
};

export const PerformanceOverlay: React.FC<PerformanceOverlayProps> = ({
  mode,
  getTelemetry,
}) => {
  const [data, setData] = useState<PerfTelemetry | null>(null);

  useEffect(() => {
    if (mode === 'off') {
      setData(null);
      return;
    }
    const read = () => {
      const next = getTelemetry();
      if (next) setData(next);
    };
    read();
    // Rate-limited independent polling (400ms) so monitoring never hurts game FPS
    const id = window.setInterval(read, 400);
    return () => window.clearInterval(id);
  }, [mode, getTelemetry]);

  if (mode === 'off' || !data) return null;

  const fpsColor =
    data.fps >= 55 ? 'text-emerald-300' : data.fps >= 35 ? 'text-amber-300' : 'text-rose-400';

  if (mode === 'simple') {
    const spd = data.horizontalSpeed ?? 0;
    const movErr = data.movementError ?? 0;
    const stopOk = data.isStoppingAccurate ?? movErr === 0;
    return (
      <div className="pointer-events-none fixed right-3 top-3 z-[85] border border-white/15 bg-[#0b121c]/82 px-3 py-1.5 font-mono text-[11px] tabular-nums text-white/90 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <span>
            FPS <strong className={fpsColor}>{data.fps}</strong>
          </span>
          <span className="text-white/55">AVG {data.avgFps}</span>
          <span className="text-white/55">{data.frameTimeMs.toFixed(1)}ms</span>
          <span className="text-white/75">
            SPD {spd.toFixed(2)}m/s
          </span>
          <span className={stopOk ? 'text-emerald-300 font-bold' : 'text-amber-300'}>
            ERR {movErr.toFixed(3)} {stopOk ? 'STOP' : 'MOVE'}
          </span>
          <span className="text-cyan-300">
            {data.autoQualityEnabled
              ? `オート（現在：${QUALITY_LABELS[data.effectiveQuality]} / ${data.avgFps} FPS）`
              : QUALITY_LABELS[data.effectiveQuality]}
          </span>
        </div>
      </div>
    );
  }

  const spd = data.horizontalSpeed ?? 0;
  const maxSpd = data.maxMoveSpeed ?? 5.4;
  const movErr = data.movementError ?? 0;
  const fireErr = data.firingError ?? 0;
  const stopOk = data.isStoppingAccurate ?? movErr === 0;

  return (
    <div className="pointer-events-none fixed right-3 top-3 z-[85] w-[268px] border border-white/15 bg-[#0b121c]/88 p-3 font-mono text-[11px] tabular-nums text-white/90 shadow-lg backdrop-blur-sm">
      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
        <span className="text-[10px] font-bold tracking-[0.2em] text-cyan-300">
          PERF TELEMETRY
        </span>
        <span className="text-[10px] text-white/75">
          {data.autoQualityEnabled
            ? `オート（${QUALITY_LABELS[data.effectiveQuality]} / ${data.avgFps}FPS）`
            : QUALITY_LABELS[data.effectiveQuality]}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
        <div className="flex justify-between">
          <span className="text-white/55">FPS</span>
          <span className={`font-bold ${fpsColor}`}>{data.fps}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">AVG FPS</span>
          <span>{data.avgFps}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">1% LOW</span>
          <span>{data.onePercentLowFps}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">FRAME</span>
          <span>{data.frameTimeMs.toFixed(1)}ms</span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">JITTER</span>
          <span>±{data.frameTimeJitterMs.toFixed(1)}ms</span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">WEBGL</span>
          <span className={data.webglStatus === 'active' ? 'text-emerald-300' : 'text-amber-300'}>
            {data.webglStatus.toUpperCase()}
          </span>
        </div>
      </div>

      <div className="my-2 border-t border-white/10 pt-2">
        <div className="mb-1 flex items-center justify-between text-[10px]">
          <span className="font-bold tracking-wider text-cyan-300">STOPPING DEBUG</span>
          <span className={stopOk ? 'font-bold text-emerald-300' : 'font-bold text-amber-300'}>
            {stopOk ? 'STOP OK (0 ERR)' : 'MOVING'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          <div className="flex justify-between">
            <span className="text-white/55">H-SPD</span>
            <span>
              {spd.toFixed(2)}/{maxSpd.toFixed(1)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">MOV ERR</span>
            <span className={movErr === 0 ? 'text-emerald-300 font-bold' : 'text-amber-300'}>
              {movErr.toFixed(4)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">FIRE ERR</span>
            <span>{fireErr.toFixed(4)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">RATIO</span>
            <span>{Math.round((spd / Math.max(0.01, maxSpd)) * 100)}%</span>
          </div>
        </div>
      </div>

      <div className="my-2 border-t border-white/10 pt-2">
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          <div className="flex justify-between">
            <span className="text-white/55">DRAWS</span>
            <span>{data.drawCalls}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">TRIS</span>
            <span>{data.triangles.toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">GEOS</span>
            <span>{data.geometries}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">TEX</span>
            <span>{data.textures}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">CACHE</span>
            <span>{data.cachedAssets}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">LOADS</span>
            <span>{data.activeLoads}</span>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 pt-2 text-[10px] space-y-1">
        <div className="flex justify-between">
          <span className="text-white/55">JS HEAP</span>
          <span>
            {data.jsHeapUsedMb !== null
              ? `${data.jsHeapUsedMb} / ${data.jsHeapLimitMb ?? '-'} MB`
              : '取得不可'}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">GPU / VRAM / TEMP</span>
          <span className="text-white/45">取得不可</span>
        </div>
        {data.networkPingMs !== null && (
          <div className="flex justify-between">
            <span className="text-white/55">NET</span>
            <span>
              {data.networkPingMs}ms ({Math.round((data.bytesRecvPerSec ?? 0) / 1024)}KB/s)
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
