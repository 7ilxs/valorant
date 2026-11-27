import React, { useMemo } from 'react';
import { AGENTS } from '../game/constants';
import { MAP_BOUNDS, MAPS_DATA } from '../game/mapsData';
import { globalMapMarkerRegistry } from '../game/systems/mapMarkers';
import { HudSnapshot, PingType, TacticalPing } from '../game/types';

interface MinimapProps {
  hud: HudSnapshot;
  pings?: TacticalPing[];
  jammed?: boolean;
  interactive?: boolean;
  scale?: number;
  sizePx?: number;
  zoom?: number;
  rotate?: boolean;
  keepCentered?: boolean;
  showVisionCones?: boolean;
  showCallouts?: boolean;
  onMapClick?: (worldX: number, worldZ: number) => void;
}

const PING_STYLE: Record<PingType, { color: string; short: string }> = {
  enemy: { color: '#ff4655', short: '!' },
  move: { color: '#38bdf8', short: '→' },
  defend: { color: '#22c55e', short: 'D' },
  attack: { color: '#f97316', short: 'A' },
  caution: { color: '#facc15', short: '▲' },
  regroup: { color: '#a855f7', short: '◎' },
};

const SVG_W = 247;
const SVG_H = 208;

const SITE_PALETTE: Record<'A' | 'B' | 'C', { fill: string; stroke: string; text: string }> = {
  A: {
    fill: 'rgba(255, 70, 85, 0.16)',
    stroke: 'rgba(255, 70, 85, 0.78)',
    text: 'rgba(255, 118, 128, 0.98)',
  },
  B: {
    fill: 'rgba(45, 212, 191, 0.16)',
    stroke: 'rgba(45, 212, 191, 0.78)',
    text: 'rgba(101, 232, 203, 0.98)',
  },
  C: {
    fill: 'rgba(250, 204, 21, 0.16)',
    stroke: 'rgba(250, 204, 21, 0.78)',
    text: 'rgba(253, 224, 71, 0.98)',
  },
};

const MinimapInner: React.FC<MinimapProps> = ({
  hud,
  pings,
  jammed = false,
  interactive = false,
  scale = 1,
  sizePx,
  zoom = 1,
  rotate = false,
  keepCentered = true,
  showVisionCones = true,
  showCallouts = true,
  onMapClick,
}) => {
  const mapDef = MAPS_DATA[hud.mapId] || MAPS_DATA.ascent;
  const realMap = hud.realMinimap ?? null;
  const activeBounds = realMap?.bounds ?? MAP_BOUNDS;
  const mapW = Math.max(10, activeBounds.maxX - activeBounds.minX);
  const mapH = Math.max(10, activeBounds.maxZ - activeBounds.minZ);

  const toSvgX = (x: number) => ((x - activeBounds.minX) / mapW) * SVG_W;
  const toSvgY = (z: number) => ((z - activeBounds.minZ) / mapH) * SVG_H;
  const toSvgW = (w: number) => (w / mapW) * SVG_W;
  const toSvgH = (d: number) => (d / mapH) * SVG_H;

  const ringToSvgPath = (pts: Array<{ x: number; z: number }>) =>
    pts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${toSvgX(pt.x).toFixed(1)} ${toSvgY(pt.z).toFixed(1)}`
      )
      .join(' ') + ' Z';

  const px = toSvgX(hud.playerPos.x);
  const py = toSvgY(hud.playerPos.z);
  const yawDeg = (-hud.playerPos.yaw * 180) / Math.PI;
  const activePings = pings ?? hud.pings ?? [];
  const tacticalMarkers = globalMapMarkerRegistry.getMarkers(hud.mapId);
  const renderW = Math.round(SVG_W * scale);
  const renderH = Math.round(SVG_H * scale);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!interactive || !onMapClick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const nz = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const worldX = activeBounds.minX + nx * mapW;
    const worldZ = activeBounds.minZ + nz * mapH;
    onMapClick(worldX, worldZ);
  };

  const { floorSvgPath, staticMapLayers } = useMemo(() => {
    // When the real 3D GLB/ValTrainer arena is loaded, render its baked top-down architectural radar & true 3D sites!
    if (realMap) {
      const realLayers = (
        <>
          <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="url(#valMapGrid)" />
          <image
            href={realMap.dataUrl}
            x="0"
            y="0"
            width={SVG_W}
            height={SVG_H}
            preserveAspectRatio="none"
            style={{ imageRendering: 'auto' }}
          />
          {realMap.sites.map((site) => {
            const pal = SITE_PALETTE[site.id] || SITE_PALETTE.A;
            const sw = toSvgW(site.radius * 2);
            const sh = toSvgH(site.radius * 2);
            return (
              <g key={site.id}>
                <rect
                  x={toSvgX(site.x) - sw / 2}
                  y={toSvgY(site.z) - sh / 2}
                  width={sw}
                  height={sh}
                  fill={pal.fill}
                  stroke={pal.stroke}
                  strokeWidth="1.1"
                  strokeDasharray="3.5 2"
                />
                <text
                  x={toSvgX(site.x)}
                  y={toSvgY(site.z) + 4.5}
                  textAnchor="middle"
                  fill={pal.text}
                  fontSize="13.5"
                  fontWeight="800"
                  fontFamily="Teko, Chakra Petch, sans-serif"
                >
                  {site.id}
                </text>
              </g>
            );
          })}
        </>
      );
      return { floorSvgPath: null, staticMapLayers: realLayers };
    }

    const floorHolePaths = (mapDef.floorHoles || []).map((hole) => ringToSvgPath(hole));
    const floorPath = mapDef.floorPolygon
      ? [ringToSvgPath(mapDef.floorPolygon), ...floorHolePaths].join(' ')
      : null;

    const layers = (
      <>
        {/* Playable Floor Silhouette (with Interior Building / Courtyard Cutouts) */}
        {floorPath ? (
          <>
            <path
              d={floorPath}
              fill="#182330"
              stroke="#64748b"
              strokeWidth="1.2"
              fillRule="evenodd"
            />
            <rect
              x="0"
              y="0"
              width={SVG_W}
              height={SVG_H}
              fill="url(#valMapGrid)"
              clipPath={`url(#floorClip_${mapDef.id})`}
            />
            {floorHolePaths.map((holePath, hIdx) => (
              <path
                key={`hole_${hIdx}`}
                d={holePath}
                fill="none"
                stroke="#334155"
                strokeWidth="0.9"
              />
            ))}
          </>
        ) : (
          <>
            <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="#182330" />
            <rect x="0" y="0" width={SVG_W} height={SVG_H} fill="url(#valMapGrid)" />
          </>
        )}

        {/* Chasms & Gorges (Void Drop Zones) */}
        {mapDef.chasmZones?.map((cz) => {
          const cx = toSvgX(cz.x - cz.w / 2);
          const cy = toSvgY(cz.z - cz.d / 2);
          const cw = toSvgW(cz.w);
          const cd = toSvgH(cz.d);
          return (
            <g key={cz.id}>
              <rect
                x={cx}
                y={cy}
                width={cw}
                height={cd}
                fill="#05080d"
                stroke="#f97316"
                strokeWidth="0.8"
                strokeDasharray="2 1.5"
              />
              <rect x={cx} y={cy} width={cw} height={cd} fill="url(#abyssHazardPattern)" />
            </g>
          );
        })}

        {/* Elevated Zones (Heaven / Catwalk / Nest) */}
        {mapDef.elevated.map((ez) => (
          <rect
            key={ez.label}
            x={toSvgX(ez.x - ez.w / 2)}
            y={toSvgY(ez.z - ez.d / 2)}
            width={toSvgW(ez.w)}
            height={toSvgH(ez.d)}
            fill="rgba(236, 232, 225, 0.09)"
            stroke="rgba(236, 232, 225, 0.28)"
            strokeWidth="0.7"
          />
        ))}

        {/* Plant Sites (A / B / C) */}
        {mapDef.sites.map((site) => {
          const pal = SITE_PALETTE[site.id];
          return (
            <g key={site.id}>
              <rect
                x={toSvgX(site.x - site.w / 2)}
                y={toSvgY(site.z - site.d / 2)}
                width={toSvgW(site.w)}
                height={toSvgH(site.d)}
                fill={pal.fill}
                stroke={pal.stroke}
                strokeWidth="1.0"
                strokeDasharray="3.5 2"
              />
              <text
                x={toSvgX(site.x)}
                y={toSvgY(site.z) + 5}
                textAnchor="middle"
                fill={pal.text}
                fontSize="14"
                fontWeight="800"
                fontFamily="Teko, Chakra Petch, sans-serif"
              >
                {site.id}
              </text>
            </g>
          );
        })}

        {/* Architectural Solid Cutouts, Walls, Cover, Windows (including angled rotY pieces) */}
        {mapDef.rects.map((r, i) => {
          const rx = toSvgX(r.x - r.w / 2);
          const ry = toSvgY(r.z - r.d / 2);
          const rw = toSvgW(r.w);
          const rd = toSvgH(r.d);
          const cx = toSvgX(r.x);
          const cy = toSvgY(r.z);
          const rotDeg = r.rotY ? (-r.rotY * 180) / Math.PI : 0;
          const rotAttr = rotDeg
            ? `rotate(${rotDeg.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})`
            : undefined;
          if (r.kind === 'window') {
            return (
              <rect
                key={i}
                x={rx}
                y={ry}
                width={rw}
                height={rd}
                transform={rotAttr}
                fill="rgba(56, 189, 248, 0.28)"
                stroke="#38bdf8"
                strokeWidth="0.8"
                strokeDasharray="2 1.5"
              />
            );
          }
          const fill =
            r.kind === 'solid'
              ? '#0a1018'
              : r.kind === 'wood'
                ? '#8a6144'
                : r.kind === 'cover'
                  ? '#435366'
                  : '#7b8c9f';
          const stroke =
            r.kind === 'solid' ? '#1e2c3d' : r.kind === 'wall' ? '#d4dce6' : '#334155';
          return (
            <rect
              key={i}
              x={rx}
              y={ry}
              width={rw}
              height={rd}
              transform={rotAttr}
              fill={fill}
              stroke={stroke}
              strokeWidth={r.kind === 'wall' ? '0.6' : '0.4'}
            />
          );
        })}

        {/* Bind Teleporters & Link Arc */}
        {mapDef.teleporters?.map((tp) => {
          const fx = toSvgX(tp.fromX);
          const fy = toSvgY(tp.fromZ);
          const tx = toSvgX(tp.toX);
          const ty = toSvgY(tp.toZ);
          return (
            <g key={tp.id}>
              <line
                x1={fx}
                y1={fy}
                x2={tx}
                y2={ty}
                stroke="rgba(56, 189, 248, 0.45)"
                strokeWidth="1"
                strokeDasharray="3 2"
              />
              <circle cx={fx} cy={fy} r={4.2} fill="#0b1926" stroke="#38bdf8" strokeWidth="1.3" />
              <text
                x={fx}
                y={fy + 2.2}
                textAnchor="middle"
                fill="#67e8f9"
                fontSize="5.5"
                fontWeight="800"
              >
                TP
              </text>
              <circle
                cx={tx}
                cy={ty}
                r={2.6}
                fill="rgba(56, 189, 248, 0.35)"
                stroke="#38bdf8"
                strokeWidth="0.8"
              />
            </g>
          );
        })}

        {/* Landmark Tree Marker */}
        {mapDef.hasTreeMarker && (
          <circle
            cx={toSvgX(mapDef.hasTreeMarker.x)}
            cy={toSvgY(mapDef.hasTreeMarker.z)}
            r={3.2}
            fill="rgba(34, 197, 94, 0.45)"
            stroke="#22c55e"
            strokeWidth="0.8"
          />
        )}

        {/* Key Callouts */}
        {showCallouts &&
          mapDef.callouts.slice(0, 12).map((lbl) => (
            <text
              key={lbl.label}
              x={toSvgX(lbl.x)}
              y={toSvgY(lbl.z) + 2.5}
              textAnchor="middle"
              fill="rgba(236, 232, 225, 0.56)"
              fontSize="5.8"
              fontWeight="700"
              fontFamily="Chakra Petch, sans-serif"
            >
              {lbl.label}
            </text>
          ))}
      </>
    );

    return { floorSvgPath: floorPath, staticMapLayers: layers };
  }, [mapDef, realMap, activeBounds.minX, activeBounds.minZ, mapW, mapH, showCallouts]);

  // Frameless circular radar for in-game HUD
  if (!interactive) {
    const circleSize = Math.round((sizePx ?? 212) * scale);
    const clampedZoom = Math.max(0.8, Math.min(1.5, zoom));
    const cx = SVG_W / 2;
    const cy = SVG_H / 2;
    const pivotX = keepCentered && hud.playerAlive && hud.myRole === 'player' ? px : cx;
    const pivotY = keepCentered && hud.playerAlive && hud.myRole === 'player' ? py : cy;
    const radarGroupTransform = `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${clampedZoom.toFixed(2)})${
      rotate ? ` rotate(${(-yawDeg).toFixed(1)})` : ''
    } translate(${(-pivotX).toFixed(1)} ${(-pivotY).toFixed(1)})`;

    return (
      <div className="pointer-events-none select-none flex flex-col items-start">
        {/* Floating frameless Map Name + Callout header */}
        <div className="mb-1 flex w-full items-center justify-between gap-2 px-1 val-text-shadow">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#18E6B8]">
            {mapDef.codename}
          </span>
          {showCallouts && (
            <span className="truncate max-w-[140px] font-display text-[11px] font-bold uppercase tracking-[0.08em] text-[#ECE8E1]">
              {jammed ? 'SIGNAL JAMMED' : hud.callout}
            </span>
          )}
        </div>

        {/* Circular Radar Ring (Zero dark square box) */}
        <div
          className="relative overflow-hidden rounded-full"
          style={{
            width: circleSize,
            height: circleSize,
            border: '1px solid rgba(255, 255, 255, 0.24)',
            background:
              'radial-gradient(circle, rgba(16, 26, 36, 0.26) 0%, rgba(12, 20, 29, 0.14) 72%, rgba(12, 20, 29, 0.04) 100%)',
            boxShadow: 'inset 0 0 22px rgba(0, 0, 0, 0.22)',
          }}
        >
          <svg
            width={circleSize}
            height={circleSize}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            preserveAspectRatio="xMidYMid meet"
            className="block h-full w-full"
          >
            <defs>
              <pattern id="valMapGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path
                  d="M 20 0 L 0 0 0 20"
                  fill="none"
                  stroke="rgba(236, 232, 225, 0.04)"
                  strokeWidth="0.6"
                />
              </pattern>
              <pattern
                id="abyssHazardPattern"
                width="6"
                height="6"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(249, 115, 22, 0.35)" strokeWidth="2" />
              </pattern>
              {floorSvgPath && (
                <clipPath id={`floorClip_${mapDef.id}`} clipRule="evenodd">
                  <path d={floorSvgPath} clipRule="evenodd" />
                </clipPath>
              )}
            </defs>

            <g transform={radarGroupTransform}>
              <g opacity="0.82">{staticMapLayers}</g>

            {/* Buy Phase Barrier Lines */}
            {hud.phase === 'buy' &&
              mapDef.barriers.map((b) => (
                <rect
                  key={b.id}
                  x={toSvgX(b.x - b.w / 2)}
                  y={toSvgY(b.z - b.d / 2)}
                  width={Math.max(1.5, toSvgW(b.w))}
                  height={Math.max(1.5, toSvgH(b.d))}
                  fill="rgba(24, 230, 184, 0.55)"
                  stroke="#18E6B8"
                  strokeWidth="0.6"
                />
              ))}

            {/* Active 3D Smoke Spheres */}
            {(hud.minimapSmokes || []).map((smoke) => {
              const sx = toSvgX(smoke.x);
              const sy = toSvgY(smoke.z);
              const sr = Math.max(4.5, toSvgW(smoke.radius));
              const hex = `#${smoke.colorHex.toString(16).padStart(6, '0')}`;
              return (
                <g key={smoke.id} transform={`translate(${sx}, ${sy})`}>
                  <circle r={sr} fill={hex} fillOpacity="0.38" />
                  <circle
                    r={sr}
                    fill="none"
                    stroke={hex}
                    strokeOpacity="0.88"
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                  />
                  <circle r={sr * 0.42} fill="#0b1520" fillOpacity="0.32" />
                </g>
              );
            })}

            {/* Active Ability Zones (Molotov / Slow Fields) */}
            {(hud.minimapAbilityZones || []).map((zone) => {
              const zx = toSvgX(zone.x);
              const zy = toSvgY(zone.z);
              const zr = Math.max(4, toSvgW(zone.radius));
              const color = zone.kind === 'molly' ? '#f97316' : '#38bdf8';
              return (
                <g key={zone.id} transform={`translate(${zx}, ${zy})`}>
                  <circle r={zr} fill={color} fillOpacity="0.24" />
                  <circle
                    r={zr}
                    fill="none"
                    stroke={color}
                    strokeOpacity="0.78"
                    strokeWidth="1"
                    strokeDasharray="2.5 2"
                  />
                </g>
              );
            })}

            {/* Spike Marker */}
            {hud.spikePosition && (
              <g transform={`translate(${toSvgX(hud.spikePosition.x)}, ${toSvgY(hud.spikePosition.z)})`}>
                {hud.spikeState === 'planted' && (
                  <circle r={8} fill="rgba(255, 70, 85, 0.22)" stroke="#FF4655" strokeWidth="1.2" />
                )}
                <polygon
                  points="0,-5.5 5.2,4.2 -5.2,4.2"
                  fill={hud.spikeState === 'planted' ? '#FF4655' : '#F5C84C'}
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              </g>
            )}

            {/* Allies & Rule-Detected Enemies */}
            {hud.minimapEntities
              .filter((e) => e.visible && !e.isPlayer)
              .map((e) => {
                const ex = toSvgX(e.x);
                const ey = toSvgY(e.z);
                const eYaw = (-(e.yaw ?? 0) * 180) / Math.PI;
                const isTeal =
                  hud.myRole === 'spectator'
                    ? e.team === 'attackers'
                    : e.team === hud.playerTeam;
                const isSpecFocused = hud.spectating && hud.spectateTargetId === e.id;
                const agInitial = e.agentId
                  ? (AGENTS[e.agentId]?.codename || e.agentId).slice(0, 2).toUpperCase()
                  : '';
                return (
                  <g key={e.id} transform={`translate(${ex}, ${ey})`}>
                    {isSpecFocused && (
                      <circle r={8.5} fill="none" stroke="#ffffff" strokeWidth="1.5" />
                    )}
                    <g transform={`rotate(${eYaw})`}>
                      <polygon
                        points="0,-8 3.8,-3.2 -3.8,-3.2"
                        fill={isTeal ? '#18E6B8' : '#FF4655'}
                        opacity="0.95"
                      />
                    </g>
                    <circle
                      r={isTeal ? 5.2 : 4.2}
                      fill={isTeal ? '#0d262b' : '#FF4655'}
                      stroke={isTeal ? '#18E6B8' : '#090d14'}
                      strokeWidth="1.2"
                    />
                    {isTeal && agInitial && (
                      <text
                        x="0"
                        y="1.8"
                        textAnchor="middle"
                        fill="#ECE8E1"
                        fontSize="4.6"
                        fontWeight="800"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {agInitial}
                      </text>
                    )}
                  </g>
                );
              })}

            {/* Tactical Pings */}
            {activePings.map((ping) => {
              const pStyle = PING_STYLE[ping.type] || PING_STYLE.move;
              const gx = toSvgX(ping.x);
              const gy = toSvgY(ping.z);
              return (
                <g key={ping.id} transform={`translate(${gx}, ${gy})`}>
                  <circle r={7.2} fill="none" stroke={pStyle.color} strokeWidth="1.1" opacity="0.75" />
                  <polygon
                    points="0,-5 4.8,0 0,5 -4.8,0"
                    fill={pStyle.color}
                    stroke="#090e15"
                    strokeWidth="0.9"
                  />
                </g>
              );
            })}

            {/* Player FOV Cone & Arrow */}
            {hud.playerAlive && hud.myRole === 'player' && (
              <g transform={`translate(${px}, ${py}) rotate(${yawDeg})`}>
                {showVisionCones && (
                  <path
                    d="M 0 0 L -16 -32 A 36 36 0 0 1 16 -32 Z"
                    fill="rgba(255, 255, 255, 0.22)"
                  />
                )}
                <polygon points="0,-7.5 3.8,-2 -3.8,-2" fill="#ffffff" />
                <circle r={4.0} fill="#18E6B8" stroke="#ffffff" strokeWidth="1.4" />
              </g>
            )}
            </g>
          </svg>

          {jammed && (
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-[#090e15]/68"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(0deg, rgba(255,70,85,0.16) 0px, rgba(255,70,85,0.16) 2px, transparent 2px, transparent 5px)',
              }}
            >
              <div className="px-2 py-0.5 text-center font-mono text-[10px] font-bold tracking-widest text-[#FF4655] val-text-shadow">
                JAMMED
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto select-none">
      {/* Interactive Tactical Map Header */}
      <div
        className="flex items-center justify-between border border-b-0 border-white/15 px-2.5 py-1 text-[11px] font-bold tracking-wider"
        style={{ backgroundColor: 'rgba(13, 21, 31, 0.94)' }}
      >
        <span className="truncate text-[#ece8e1]">
          {jammed ? 'SIGNAL JAMMED' : hud.callout}
        </span>
        <span className="font-mono-tabular text-[10px] text-[#18E6B8]">
          {mapDef.codename}
        </span>
      </div>

      {/* Minimap Canvas Frame */}
      <div
        className="relative border border-white/15 p-1 shadow-xl"
        style={{ backgroundColor: 'rgba(10, 16, 24, 0.92)' }}
      >
        <svg
          width={renderW}
          height={renderH}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          onClick={handleSvgClick}
          className="block bg-[#090e15] cursor-crosshair"
        >
          <defs>
            <pattern id="valMapGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path
                d="M 20 0 L 0 0 0 20"
                fill="none"
                stroke="rgba(236, 232, 225, 0.05)"
                strokeWidth="0.6"
              />
            </pattern>
            <pattern
              id="abyssHazardPattern"
              width="6"
              height="6"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(249, 115, 22, 0.38)" strokeWidth="2" />
            </pattern>
            {floorSvgPath && (
              <clipPath id={`floorClip_${mapDef.id}`} clipRule="evenodd">
                <path d={floorSvgPath} clipRule="evenodd" />
              </clipPath>
            )}
          </defs>

          {staticMapLayers}

          {hud.phase === 'buy' &&
            mapDef.barriers.map((b) => (
              <rect
                key={b.id}
                x={toSvgX(b.x - b.w / 2)}
                y={toSvgY(b.z - b.d / 2)}
                width={Math.max(1.5, toSvgW(b.w))}
                height={Math.max(1.5, toSvgH(b.d))}
                fill="rgba(24, 230, 184, 0.48)"
                stroke="#18E6B8"
                strokeWidth="0.6"
              />
            ))}

          {/* Active 3D Smoke Spheres */}
          {(hud.minimapSmokes || []).map((smoke) => {
            const sx = toSvgX(smoke.x);
            const sy = toSvgY(smoke.z);
            const sr = Math.max(4.5, toSvgW(smoke.radius));
            const hex = `#${smoke.colorHex.toString(16).padStart(6, '0')}`;
            return (
              <g key={smoke.id} transform={`translate(${sx}, ${sy})`}>
                <circle r={sr} fill={hex} fillOpacity="0.38" />
                <circle
                  r={sr}
                  fill="none"
                  stroke={hex}
                  strokeOpacity="0.88"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
                <circle r={sr * 0.42} fill="#0b1520" fillOpacity="0.32" />
              </g>
            );
          })}

          {/* Active Ability Zones (Molotov / Slow Fields) */}
          {(hud.minimapAbilityZones || []).map((zone) => {
            const zx = toSvgX(zone.x);
            const zy = toSvgY(zone.z);
            const zr = Math.max(4, toSvgW(zone.radius));
            const color = zone.kind === 'molly' ? '#f97316' : '#38bdf8';
            return (
              <g key={zone.id} transform={`translate(${zx}, ${zy})`}>
                <circle r={zr} fill={color} fillOpacity="0.24" />
                <circle
                  r={zr}
                  fill="none"
                  stroke={color}
                  strokeOpacity="0.78"
                  strokeWidth="1"
                  strokeDasharray="2.5 2"
                />
              </g>
            );
          })}

          {hud.spikePosition && (
            <g transform={`translate(${toSvgX(hud.spikePosition.x)}, ${toSvgY(hud.spikePosition.z)})`}>
              {hud.spikeState === 'planted' && (
                <circle r={8} fill="rgba(255, 70, 85, 0.16)" stroke="#FF4655" strokeWidth="1.2" />
              )}
              <polygon
                points="0,-5.5 5.2,4.2 -5.2,4.2"
                fill={hud.spikeState === 'planted' ? '#FF4655' : '#F5C84C'}
                stroke="#ffffff"
                strokeWidth="1"
              />
            </g>
          )}

          {/* Task 4: Tactical Map Markers (Cover / Smoke / Route / Plant) */}
          {tacticalMarkers.map((m) => {
            const mx = toSvgX(m.pos.x);
            const my = toSvgY(m.pos.z);
            const color =
              m.type === 'cover'
                ? '#38bdf8'
                : m.type === 'smoke'
                ? '#a855f7'
                : m.type === 'route'
                ? '#22c55e'
                : '#ff4655';
            return (
              <g key={m.id} transform={`translate(${mx}, ${my})`} opacity="0.72">
                <circle r={2.3} fill={color} stroke="#090d14" strokeWidth="0.6" />
              </g>
            );
          })}

          {hud.minimapEntities
            .filter((e) => e.visible && !e.isPlayer)
            .map((e) => {
              const ex = toSvgX(e.x);
              const ey = toSvgY(e.z);
              const eYaw = (-(e.yaw ?? 0) * 180) / Math.PI;
              const isTeal =
                hud.myRole === 'spectator'
                  ? e.team === 'attackers'
                  : e.team === hud.playerTeam;
              const isSpecFocused = hud.spectating && hud.spectateTargetId === e.id;
              const agInitial = e.agentId
                ? (AGENTS[e.agentId]?.codename || e.agentId).slice(0, 2).toUpperCase()
                : '';
              return (
                <g key={e.id} transform={`translate(${ex}, ${ey})`}>
                  {isSpecFocused && (
                    <circle r={8.5} fill="none" stroke="#ffffff" strokeWidth="1.5" />
                  )}
                  <g transform={`rotate(${eYaw})`}>
                    <polygon
                      points="0,-8 3.8,-3.2 -3.8,-3.2"
                      fill={isTeal ? '#18E6B8' : '#FF4655'}
                      opacity="0.92"
                    />
                  </g>
                  <circle
                    r={isTeal ? 5.2 : 4.2}
                    fill={isTeal ? '#0d262b' : '#FF4655'}
                    stroke={isTeal ? '#18E6B8' : '#090d14'}
                    strokeWidth="1.2"
                  />
                  {isTeal && agInitial && (
                    <text
                      x="0"
                      y="1.8"
                      textAnchor="middle"
                      fill="#ECE8E1"
                      fontSize="4.6"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {agInitial}
                    </text>
                  )}
                </g>
              );
            })}

          {activePings.map((ping) => {
            const pStyle = PING_STYLE[ping.type] || PING_STYLE.move;
            const gx = toSvgX(ping.x);
            const gy = toSvgY(ping.z);
            return (
              <g key={ping.id} transform={`translate(${gx}, ${gy})`}>
                <circle r={7.5} fill="none" stroke={pStyle.color} strokeWidth="1.2" opacity="0.72" />
                <polygon
                  points="0,-5.5 5,0 0,5.5 -5,0"
                  fill={pStyle.color}
                  stroke="#090e15"
                  strokeWidth="1"
                />
                <text x={0} y={2.1} textAnchor="middle" fill="#090e15" fontSize="6" fontWeight="900">
                  {pStyle.short}
                </text>
              </g>
            );
          })}

          {hud.playerAlive && hud.myRole === 'player' && (
            <g transform={`translate(${px}, ${py}) rotate(${yawDeg})`}>
              {showVisionCones && (
                <path
                  d="M 0 0 L -16 -32 A 36 36 0 0 1 16 -32 Z"
                  fill="rgba(24, 230, 184, 0.22)"
                />
              )}
              <polygon points="0,-7.5 3.8,-2 -3.8,-2" fill="#ffffff" />
              <circle r={4.2} fill="#ffffff" stroke="#0f1923" strokeWidth="1.6" />
            </g>
          )}
        </svg>

        {jammed && (
          <div
            className="pointer-events-none absolute inset-1 flex items-center justify-center bg-[#090e15]/78"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(255,70,85,0.12) 0px, rgba(255,70,85,0.12) 2px, transparent 2px, transparent 5px)',
            }}
          >
            <div className="border border-[#FF4655]/80 bg-[#090e15]/95 px-2.5 py-1 text-center font-mono text-[10px] font-bold tracking-widest text-[#FF4655]">
              RADAR JAMMED
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const Minimap = React.memo(MinimapInner);
