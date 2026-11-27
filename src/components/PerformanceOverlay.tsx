import React, { useEffect, useState } from 'react';
import type { PerfMonitorMode, PerfTelemetry } from '../game/types';

interface PerformanceOverlayProps {
  mode: PerfMonitorMode;
  getTelemetry: () => PerfTelemetry | null;
}

const QUALITY_LABELS: Record<PerfTelemetry['effectiveQuality'], string> = {
  ultra: '最高品質 (ULTRA)',
  high: '高品質 (HIGH)',
  medium: '中品質 (MEDIUM)',
  low: '低品質 (LOW)',
  very_low: '最低品質 (COMPETITIVE)',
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
    // Rate-limited independent polling (350ms) so monitoring never hurts game FPS
    const id = window.setInterval(read, 350);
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
      <div className="pointer-events-none fixed right-3 top-3 z-[85] border border-white/15 bg-[#0b121c]/94 px-3 py-1.5 font-mono text-[11px] tabular-nums text-white/90">
        <div className="flex items-center gap-3">
          <span>
            FPS <strong className={fpsColor}>{data.fps}</strong>
          </span>
          <span className="text-white/55">AVG {data.avgFps}</span>
          <span className="text-white/55">1%L {data.onePercentLowFps}</span>
          <span className="text-white/55">{data.frameTimeMs.toFixed(1)}ms</span>
          {data.networkPingMs !== null && (
            <span className="text-white/70">RTT {data.networkPingMs}ms</span>
          )}
          <span className="text-white/75">SPD {spd.toFixed(2)}m/s</span>
          <span className={stopOk ? 'font-bold text-emerald-300' : 'text-amber-300'}>
            {stopOk ? 'STOP' : 'MOVE'}
          </span>
          <span className="text-cyan-300">
            {data.autoQualityEnabled
              ? `AUTO (${QUALITY_LABELS[data.effectiveQuality]})`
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
  const history = data.frameTimeHistoryMs ?? [];

  return (
    <div className="pointer-events-none fixed right-3 top-3 z-[85] w-[290px] border border-white/15 bg-[#0b121c]/94 p-3 font-mono text-[11px] tabular-nums text-white/90 shadow-lg">
      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
        <span className="text-[10px] font-bold tracking-[0.2em] text-cyan-300">
          PERF TELEMETRY [F3]
        </span>
        <span className="text-[10px] text-white/75">
          {data.autoQualityEnabled
            ? `AUTO (${QUALITY_LABELS[data.effectiveQuality]})`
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
          <span className="text-white/55">1% LOW FPS</span>
          <span>{data.onePercentLowFps}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">FRAME TIME</span>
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

      {/* Real-time Frame Time Sparkline Graph */}
      {history.length > 1 && (
        <div className="mt-2 border border-white/10 bg-[#070d14] p-1.5">
          <div className="mb-1 flex items-center justify-between text-[9px] text-white/55">
            <span>FRAME TIME GRAPH (実測 {history.length}F)</span>
            <span>16.7ms (60FPS基準)</span>
          </div>
          <div className="flex h-8 items-end gap-[2px]">
            {history.map((ms, idx) => {
              const heightPct = Math.min(100, Math.max(12, Math.round((ms / 33.3) * 100)));
              const barColor =
                ms <= 18.0 ? 'bg-emerald-400/80' : ms <= 28.0 ? 'bg-amber-400/85' : 'bg-rose-500/90';
              return (
                <div
                  key={idx}
                  className={`flex-1 ${barColor}`}
                  style={{ height: `${heightPct}%` }}
                />
              );
            })}
          </div>
        </div>
      )}

      <div className="my-2 border-t border-white/10 pt-2">
        <div className="mb-1 flex items-center justify-between text-[10px]">
          <span className="font-bold tracking-wider text-cyan-300">MOVEMENT / STOPPING</span>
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
            <span className={movErr === 0 ? 'font-bold text-emerald-300' : 'text-amber-300'}>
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
            <span className="text-white/55">OBJECTS</span>
            <span>{data.renderedObjects ?? data.drawCalls}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">DRAW CALLS</span>
            <span>{data.drawCalls}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">TRIANGLES</span>
            <span>{data.triangles.toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">GEOS / TEX</span>
            <span>
              {data.geometries}/{data.textures}
            </span>
          </div>
        </div>
      </div>

      {/* Network & Memory / Honest Browser Hardware Metrics */}
      <div className="space-y-1 border-t border-white/10 pt-2 text-[10px]">
        <div className="flex justify-between">
          <span className="text-white/55">NET RTT / LOSS</span>
          <span>
            {data.networkPingMs !== null
              ? `${data.networkPingMs}ms / ${data.packetLossPct ?? 0}% (${Math.round((data.bytesRecvPerSec ?? 0) / 1024)}KB/s)`
              : 'LOCAL (0ms / 0%)'}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">JS HEAP MEMORY</span>
          <span>
            {data.jsHeapUsedMb !== null
              ? `${data.jsHeapUsedMb} / ${data.jsHeapLimitMb ?? '-'} MB`
              : '取得不可 (ブラウザAPI非対応)'}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">GPU使用率 / VRAM</span>
          <span className="text-white/45">取得不可 (ブラウザAPI制限)</span>
        </div>
        <div className="flex justify-between">
          <span className="text-white/55">GPU温度 / CPU使用率</span>
          <span className="text-white/45">取得不可 (ブラウザAPI制限)</span>
        </div>
      </div>
    </div>
  );
};
