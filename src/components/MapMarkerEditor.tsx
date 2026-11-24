import React, { useState } from 'react';
import {
  MARKER_KIND_META,
  TacticalMapMarker,
  TacticalMarkerKind,
  globalMapMarkerRegistry,
} from '../game/systems/mapMarkers';
import type { MapId, SiteId } from '../game/types';

interface MapMarkerEditorProps {
  mapId: MapId;
  playerPos: { x: number; y?: number; z: number };
  playerTeam?: string;
  markers?: TacticalMapMarker[];
  gizmosVisible?: boolean;
  selectedKind?: TacticalMarkerKind;
  selectedSite?: SiteId | 'Mid';
  onChangeKind?: (kind: TacticalMarkerKind) => void;
  onChangeSite?: (site: SiteId | 'Mid') => void;
  onPlaceAtPlayer?: () => void;
  onDeleteMarker?: (id: string) => void;
  onResetDefaults?: () => void;
  onToggle3DGizmos?: () => void;
  onImportJson?: (jsonText: string) => void;
}

const KINDS: TacticalMarkerKind[] = ['cover', 'smoke', 'route', 'plant'];
const SITES: Array<SiteId | 'Mid'> = ['A', 'B', 'C', 'Mid'];

export const MapMarkerEditor: React.FC<MapMarkerEditorProps> = ({
  mapId,
  playerPos,
  markers: markersProp,
  gizmosVisible: gizmosVisibleProp,
  selectedKind: selectedKindProp,
  selectedSite: selectedSiteProp,
  onChangeKind,
  onChangeSite,
  onPlaceAtPlayer,
  onDeleteMarker,
  onResetDefaults,
  onToggle3DGizmos,
  onImportJson,
}) => {
  const [localKind, setLocalKind] = useState<TacticalMarkerKind>('cover');
  const [localSite, setLocalSite] = useState<SiteId | 'Mid'>('A');
  const [, setRefreshTick] = useState(0);
  const [filterKind, setFilterKind] = useState<TacticalMarkerKind | 'all'>('all');
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [jsonBuffer, setJsonBuffer] = useState('');

  const selectedKind = selectedKindProp ?? localKind;
  const selectedSite = selectedSiteProp ?? localSite;
  const markers = markersProp ?? globalMapMarkerRegistry.getMarkersForMap(mapId);
  const gizmosVisible = gizmosVisibleProp ?? globalMapMarkerRegistry.isDebugGizmosVisible();

  const handleKindChange = (k: TacticalMarkerKind) => {
    setLocalKind(k);
    onChangeKind?.(k);
  };
  const handleSiteChange = (s: SiteId | 'Mid') => {
    setLocalSite(s);
    onChangeSite?.(s);
  };
  const handlePlaceAtPlayer = () => {
    if (onPlaceAtPlayer) {
      onPlaceAtPlayer();
    } else {
      globalMapMarkerRegistry.addMarker({
        mapId,
        kind: selectedKind,
        site: selectedSite,
        x: playerPos.x,
        y: playerPos.y ?? 0,
        z: playerPos.z,
      });
      setRefreshTick((t) => t + 1);
    }
  };
  const handleDelete = (id: string) => {
    if (onDeleteMarker) {
      onDeleteMarker(id);
    } else {
      globalMapMarkerRegistry.removeMarker(mapId, id);
      setRefreshTick((t) => t + 1);
    }
  };
  const handleReset = () => {
    if (onResetDefaults) {
      onResetDefaults();
    } else {
      globalMapMarkerRegistry.resetMapToDefault(mapId);
      setRefreshTick((t) => t + 1);
    }
  };
  const handleToggleGizmos = () => {
    if (onToggle3DGizmos) {
      onToggle3DGizmos();
    } else {
      globalMapMarkerRegistry.setDebugGizmosVisible(!gizmosVisible);
      setRefreshTick((t) => t + 1);
    }
  };
  const handleImport = (txt: string) => {
    if (onImportJson) {
      onImportJson(txt);
    } else {
      try {
        globalMapMarkerRegistry.importMapMarkersJson(mapId, txt);
        setRefreshTick((t) => t + 1);
      } catch {
        // ignore invalid JSON
      }
    }
  };

  const filtered =
    filterKind === 'all' ? markers : markers.filter((m) => m.kind === filterKind);

  return (
    <div
      className="pointer-events-auto flex w-80 flex-col border border-white/20 p-3 text-xs text-[#ece8e1] shadow-2xl"
      style={{ backgroundColor: 'rgba(11, 18, 27, 0.96)' }}
    >
      <div className="flex items-center justify-between border-b border-white/15 pb-2">
        <div>
          <div className="font-display text-xs font-bold tracking-[0.14em] text-[#18E6B8]">
            MAP MARKER TOOL (AI WAYPOINTS)
          </div>
          <div className="text-[10px] text-white/60">
            マップクリックまたは現在地にAI用目印を配置
          </div>
        </div>
        <button
          type="button"
          onClick={handleToggleGizmos}
          className={`cursor-pointer border px-2 py-1 font-mono text-[10px] font-bold ${
            gizmosVisible
              ? 'border-[#18E6B8] bg-[#18E6B8]/20 text-[#18E6B8]'
              : 'border-white/20 bg-white/5 text-white/60'
          }`}
        >
          3D表示: {gizmosVisible ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Marker Kind Selector */}
      <div className="mt-2.5">
        <div className="mb-1 text-[10px] font-bold text-white/65">
          1. 配置する目印の種類を選択
        </div>
        <div className="grid grid-cols-2 gap-1">
          {KINDS.map((k) => {
            const meta = MARKER_KIND_META[k];
            const active = selectedKind === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleKindChange(k)}
                className={`cursor-pointer border px-2 py-1.5 text-left text-[10px] font-bold transition-colors ${
                  active
                    ? 'border-white bg-white/15 text-white'
                    : 'border-white/15 bg-black/30 text-white/70 hover:border-white/35'
                }`}
              >
                <span
                  className="mr-1.5 inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: meta.cssColor }}
                />
                {meta.labelJa}
              </button>
            );
          })}
        </div>
      </div>

      {/* Site Tag Selector */}
      <div className="mt-2.5 flex items-center justify-between">
        <span className="text-[10px] font-bold text-white/65">2. 担当エリア</span>
        <div className="flex gap-1">
          {SITES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleSiteChange(s)}
              className={`cursor-pointer border px-2 py-0.5 font-mono text-[10px] font-bold ${
                selectedSite === s
                  ? 'border-[#18E6B8] bg-[#18E6B8]/20 text-[#18E6B8]'
                  : 'border-white/15 bg-black/30 text-white/65'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Place at Player Position */}
      <button
        type="button"
        onClick={handlePlaceAtPlayer}
        className="mt-2.5 cursor-pointer border border-[#18E6B8]/70 bg-[#18E6B8]/15 py-1.5 text-center text-[11px] font-bold text-[#18E6B8] hover:bg-[#18E6B8]/25"
      >
        + プレイヤー現在地 ({playerPos.x.toFixed(1)}, {playerPos.z.toFixed(1)}) に配置
      </button>

      {/* Filter & Marker List */}
      <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2">
        <span className="font-mono text-[10px] text-white/60">
          登録済み ({filtered.length}件)
        </span>
        <div className="flex gap-1">
          {(['all', ...KINDS] as const).map((fk) => (
            <button
              key={fk}
              type="button"
              onClick={() => setFilterKind(fk)}
              className={`cursor-pointer px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                filterKind === fk
                  ? 'bg-white/20 text-white'
                  : 'text-white/50 hover:text-white/80'
              }`}
            >
              {fk === 'all' ? 'ALL' : MARKER_KIND_META[fk].short}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-1.5 max-h-40 space-y-1 overflow-y-auto pr-1">
        {filtered.map((m) => {
          const meta = MARKER_KIND_META[m.kind];
          return (
            <div
              key={m.id}
              className="flex items-center justify-between border border-white/10 bg-black/30 px-2 py-1 text-[10px]"
            >
              <div className="flex items-center gap-1.5 truncate">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.cssColor }}
                />
                <span className="font-mono text-[9px] text-white/60">[{m.site}]</span>
                <span className="truncate font-semibold text-white/90">{m.label}</span>
              </div>
              <div className="ml-2 flex shrink-0 items-center gap-1.5">
                <span className="font-mono text-[9px] text-white/45">
                  {m.x.toFixed(0)},{m.z.toFixed(0)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(m.id)}
                  className="cursor-pointer text-[#FF4655] hover:text-white"
                  title="削除"
                >
                  ×
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* JSON Export/Import & Reset */}
      <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-white/15 pt-2">
        <button
          type="button"
          onClick={() => {
            setJsonBuffer(globalMapMarkerRegistry.exportMapMarkersJson(mapId));
            setJsonModalOpen((v) => !v);
          }}
          className="flex-1 cursor-pointer border border-white/20 bg-white/5 py-1 text-[10px] font-semibold text-white/80 hover:border-white/40"
        >
          JSON出力/読込
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="cursor-pointer border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/20"
        >
          初期値に戻す
        </button>
      </div>

      {jsonModalOpen && (
        <div className="mt-2 flex flex-col gap-1.5 border border-white/20 bg-black/60 p-2">
          <textarea
            value={jsonBuffer}
            onChange={(e) => setJsonBuffer(e.target.value)}
            rows={4}
            className="w-full border border-white/15 bg-black/80 p-1 font-mono text-[9px] text-white focus:outline-none"
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                handleImport(jsonBuffer);
                setJsonModalOpen(false);
              }}
              className="cursor-pointer border border-[#18E6B8] bg-[#18E6B8]/20 px-2 py-0.5 text-[10px] font-bold text-[#18E6B8]"
            >
              JSONを適用
            </button>
            <button
              type="button"
              onClick={() => setJsonModalOpen(false)}
              className="cursor-pointer border border-white/20 px-2 py-0.5 text-[10px] text-white/70"
            >
              閉じる
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
