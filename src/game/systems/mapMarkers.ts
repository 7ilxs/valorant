import * as THREE from 'three';
import { MAPS_DATA, MapDefinition } from '../mapsData';
import type { MapId, SiteId } from '../types';

/**
 * Task 4: Map Placement Marker / Waypoint Tool & Bot AI Integration System
 *
 * Allows placing, editing, persisting, exporting/importing, and 3D-visualizing 4 marker types on any map:
 * 1. 隠れる場所 (cover) - Cover Points (Bots retreat here when HP <= 40 or hold post-plant / anchor angles)
 * 2. スモークを焚く場所 (smoke) - Smoke Target Points (Controller Bots & Attacker executes smoke these exact choke coordinates)
 * 3. 移動ルート (route) - Attack / Defend Route Waypoints (Bots patrol/advance along these tactical nodes)
 * 4. 爆弾設置エリア (plant) - Bomb Plant Zones (Attackers plant Spike at these site coordinates)
 */

export type TacticalMarkerKind = 'cover' | 'smoke' | 'route' | 'plant';

export interface TacticalMapMarker {
  id: string;
  mapId: MapId;
  kind: TacticalMarkerKind;
  type?: TacticalMarkerKind;
  site: SiteId | 'Mid';
  label: string;
  x: number;
  y: number;
  z: number;
  position: { x: number; y: number; z: number };
  pos: { x: number; y: number; z: number };
  radius: number;
}

function hydrateMarker(m: Omit<TacticalMapMarker, 'position' | 'pos' | 'type'>): TacticalMapMarker {
  const pt = { x: m.x, y: m.y, z: m.z };
  return {
    ...m,
    type: m.kind,
    position: pt,
    pos: pt,
  };
}

const STORAGE_KEY_PREFIX = 'val_tactical_map_markers_v1_';

export const MARKER_KIND_META: Record<
  TacticalMarkerKind,
  { labelJa: string; short: string; colorHex: number; cssColor: string; defaultRadius: number }
> = {
  cover: {
    labelJa: '隠れる場所 (Cover)',
    short: 'COV',
    colorHex: 0x38bdf8,
    cssColor: '#38bdf8',
    defaultRadius: 1.6,
  },
  smoke: {
    labelJa: 'スモーク目標 (Smoke)',
    short: 'SMK',
    colorHex: 0xa855f7,
    cssColor: '#a855f7',
    defaultRadius: 3.8,
  },
  route: {
    labelJa: '移動ルート (Route)',
    short: 'RTE',
    colorHex: 0x22c55e,
    cssColor: '#22c55e',
    defaultRadius: 1.4,
  },
  plant: {
    labelJa: '爆弾設置エリア (Plant)',
    short: 'PLT',
    colorHex: 0xff4655,
    cssColor: '#ff4655',
    defaultRadius: 4.5,
  },
};

export class TacticalMapMarkerRegistry {
  private markersByMap = new Map<MapId, TacticalMapMarker[]>();
  private debugGroup: THREE.Group | null = null;
  private debugVisible = false;
  private activeMapId: MapId = 'ascent';
  private seq = 1;

  public getMarkersForMap(mapId: MapId): TacticalMapMarker[] {
    if (!this.markersByMap.has(mapId)) {
      const loaded = this.loadFromStorage(mapId);
      if (loaded && loaded.length > 0) {
        this.markersByMap.set(mapId, loaded.map((m) => hydrateMarker(m)));
      } else {
        const defaults = this.generateDefaultMarkersForMap(mapId);
        this.markersByMap.set(mapId, defaults);
      }
    }
    return this.markersByMap.get(mapId)!;
  }

  public getMarkers(mapId: MapId): TacticalMapMarker[] {
    return this.getMarkersForMap(mapId);
  }

  /**
   * Synchronizes default markers with the loaded 3D arena's real site & waypoint coordinates
   * so Bot AI and Minimap markers match the actual 3D map layout.
   */
  public syncWithRealArena(
    mapId: MapId,
    meta: {
      sites: Array<{ id: SiteId; x: number; y: number; z: number; radius: number }>;
      waypoints: Array<{ id: string; x: number; y: number; z: number }>;
    }
  ): void {
    const existing = this.markersByMap.get(mapId) || [];
    const hasUserCustom = existing.some((m) => m.id.startsWith('mk_'));
    if (hasUserCustom) return;

    const result: TacticalMapMarker[] = [];
    const resolveNearestSite = (x: number, z: number): SiteId | 'Mid' => {
      let bestSite: SiteId | 'Mid' = 'Mid';
      let bestD = 26.0;
      for (const s of meta.sites) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < bestD) {
          bestD = d;
          bestSite = s.id;
        }
      }
      return bestSite;
    };

    for (const site of meta.sites) {
      result.push(
        hydrateMarker({
          id: `${mapId}_plant_${site.id}`,
          mapId,
          kind: 'plant',
          site: site.id,
          label: `${site.id} サイト設置エリア`,
          x: Number(site.x.toFixed(2)),
          y: Number(site.y.toFixed(2)),
          z: Number(site.z.toFixed(2)),
          radius: site.radius,
        })
      );
      result.push(
        hydrateMarker({
          id: `${mapId}_smoke_${site.id}_heaven`,
          mapId,
          kind: 'smoke',
          site: site.id,
          label: `${site.id} 奥スモーク (CT/Heaven)`,
          x: Number((site.x * 0.88).toFixed(2)),
          y: Number(site.y.toFixed(2)),
          z: Number((site.z - 5.5).toFixed(2)),
          radius: 4.0,
        })
      );
      result.push(
        hydrateMarker({
          id: `${mapId}_smoke_${site.id}_choke`,
          mapId,
          kind: 'smoke',
          site: site.id,
          label: `${site.id} メイン入口スモーク`,
          x: Number((site.x * 0.92).toFixed(2)),
          y: Number(site.y.toFixed(2)),
          z: Number((site.z + 5.8).toFixed(2)),
          radius: 4.0,
        })
      );
      result.push(
        hydrateMarker({
          id: `${mapId}_cover_${site.id}_back`,
          mapId,
          kind: 'cover',
          site: site.id,
          label: `${site.id} バックサイト遮蔽`,
          x: Number((site.x + (site.x < 0 ? -3.5 : 3.5)).toFixed(2)),
          y: Number(site.y.toFixed(2)),
          z: Number((site.z - 3.2).toFixed(2)),
          radius: 1.8,
        })
      );
      result.push(
        hydrateMarker({
          id: `${mapId}_cover_${site.id}_entry`,
          mapId,
          kind: 'cover',
          site: site.id,
          label: `${site.id} サイト脇遮蔽`,
          x: Number((site.x + (site.x < 0 ? 3.2 : -3.2)).toFixed(2)),
          y: Number(site.y.toFixed(2)),
          z: Number((site.z + 3.0).toFixed(2)),
          radius: 1.8,
        })
      );
    }

    result.push(
      hydrateMarker({
        id: `${mapId}_smoke_mid`,
        mapId,
        kind: 'smoke',
        site: 'Mid',
        label: 'MID 中央スモーク',
        x: 0,
        y: 0,
        z: -3.5,
        radius: 4.0,
      })
    );

    meta.waypoints.forEach((wp, idx) => {
      const site = resolveNearestSite(wp.x, wp.z);
      result.push(
        hydrateMarker({
          id: `${mapId}_route_${wp.id}`,
          mapId,
          kind: 'route',
          site,
          label: `ルート ${wp.id.toUpperCase()}`,
          x: Number(wp.x.toFixed(2)),
          y: Number(wp.y.toFixed(2)),
          z: Number(wp.z.toFixed(2)),
          radius: 1.5,
        })
      );
      if (idx % 3 === 0) {
        result.push(
          hydrateMarker({
            id: `${mapId}_cover_wp_${wp.id}`,
            mapId,
            kind: 'cover',
            site,
            label: `${site} 遮蔽カバー (${wp.id.toUpperCase()})`,
            x: Number((wp.x + 1.4).toFixed(2)),
            y: Number(wp.y.toFixed(2)),
            z: Number((wp.z - 1.2).toFixed(2)),
            radius: 1.6,
          })
        );
      }
    });

    this.markersByMap.set(mapId, result);
    this.rebuild3DGizmos();
  }

  public getRouteWaypointsForSite(
    mapId: MapId,
    siteId: SiteId | 'Mid',
    _team?: string
  ): TacticalMapMarker[] {
    return this.getMarkersByKind(mapId, 'route', siteId);
  }

  public getMarkersByKind(
    mapId: MapId,
    kind: TacticalMarkerKind,
    siteFilter?: SiteId | 'Mid'
  ): TacticalMapMarker[] {
    const all = this.getMarkersForMap(mapId);
    return all.filter(
      (m) => m.kind === kind && (!siteFilter || m.site === siteFilter)
    );
  }

  /**
   * Finds the best Cover marker near `origin` (used by Bots when HP <= 40 or holding post-plant / anchor).
   */
  public findNearestCoverMarker(
    mapId: MapId,
    origin: { x: number; y: number; z: number },
    threatPos?: { x: number; y: number; z: number } | null,
    maxSearchDist = 28
  ): TacticalMapMarker | null {
    const covers = this.getMarkersByKind(mapId, 'cover');
    if (covers.length === 0) return null;

    let best: TacticalMapMarker | null = null;
    let bestScore = Infinity;

    for (const c of covers) {
      const distToBot = Math.hypot(c.x - origin.x, c.z - origin.z);
      if (distToBot > maxSearchDist) continue;
      let score = distToBot;
      // Prefer cover that moves away from the visible threat
      if (threatPos) {
        const distToThreat = Math.hypot(c.x - threatPos.x, c.z - threatPos.z);
        const curThreatDist = Math.hypot(origin.x - threatPos.x, origin.z - threatPos.z);
        if (distToThreat < curThreatDist - 1.0) {
          score += 9.5; // Penalize running toward the enemy when low HP
        }
      }
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  /**
   * Finds the designated Smoke target marker for a given Site ('A' | 'B' | 'C' | 'Mid').
   */
  public findSmokeTargetForSite(
    mapId: MapId,
    siteId: SiteId | 'Mid',
    nearPosOrTeam?: { x: number; z: number } | string
  ): TacticalMapMarker | null {
    const candidates = this.getMarkersByKind(mapId, 'smoke', siteId);
    const pool = candidates.length > 0 ? candidates : this.getMarkersByKind(mapId, 'smoke');
    if (pool.length === 0) return null;
    if (!nearPosOrTeam || typeof nearPosOrTeam === 'string') {
      if (nearPosOrTeam === 'defenders' && pool.length > 1) return pool[1];
      return pool[0];
    }

    let best = pool[0];
    let bestD = Infinity;
    for (const m of pool) {
      const d = Math.hypot(m.x - nearPosOrTeam.x, m.z - nearPosOrTeam.z);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  /**
   * Finds the Plant marker for a given Site ('A' | 'B' | 'C').
   */
  public findPlantMarkerForSite(mapId: MapId, siteId: SiteId): TacticalMapMarker | null {
    const plants = this.getMarkersByKind(mapId, 'plant', siteId);
    return plants[0] ?? null;
  }

  public addMarker(input: {
    mapId: MapId;
    kind: TacticalMarkerKind;
    site: SiteId | 'Mid';
    label?: string;
    x: number;
    y?: number;
    z: number;
    radius?: number;
  }): TacticalMapMarker {
    const list = this.getMarkersForMap(input.mapId);
    const meta = MARKER_KIND_META[input.kind];
    const marker: TacticalMapMarker = hydrateMarker({
      id: `${input.mapId}_${input.kind}_${Date.now()}_${this.seq++}`,
      mapId: input.mapId,
      kind: input.kind,
      site: input.site,
      label:
        input.label?.trim() ||
        `${input.site} ${meta.short} #${list.filter((m) => m.kind === input.kind).length + 1}`,
      x: Number(input.x.toFixed(2)),
      y: Number((input.y ?? 0).toFixed(2)),
      z: Number(input.z.toFixed(2)),
      radius: input.radius ?? meta.defaultRadius,
    });
    list.push(marker);
    this.saveToStorage(input.mapId, list);
    this.rebuild3DGizmos();
    return marker;
  }

  public removeMarker(mapId: MapId, markerId: string): boolean {
    const list = this.getMarkersForMap(mapId);
    const idx = list.findIndex((m) => m.id === markerId);
    if (idx < 0) return false;
    list.splice(idx, 1);
    this.saveToStorage(mapId, list);
    this.rebuild3DGizmos();
    return true;
  }

  public resetMapToDefault(mapId: MapId): TacticalMapMarker[] {
    const defaults = this.generateDefaultMarkersForMap(mapId);
    this.markersByMap.set(mapId, defaults);
    this.saveToStorage(mapId, defaults);
    this.rebuild3DGizmos();
    return defaults;
  }

  public exportMapMarkersJson(mapId: MapId): string {
    return JSON.stringify(this.getMarkersForMap(mapId), null, 2);
  }

  public importMapMarkersJson(mapId: MapId, jsonText: string): TacticalMapMarker[] {
    const parsed = JSON.parse(jsonText) as TacticalMapMarker[];
    if (!Array.isArray(parsed)) {
      throw new Error('Invalid marker JSON array');
    }
    const sanitized: TacticalMapMarker[] = parsed
      .filter(
        (m) =>
          m &&
          (m.kind === 'cover' || m.kind === 'smoke' || m.kind === 'route' || m.kind === 'plant') &&
          typeof m.x === 'number' &&
          typeof m.z === 'number'
      )
      .map((m, i) =>
        hydrateMarker({
          id: m.id || `${mapId}_${m.kind}_imp_${i}`,
          mapId,
          kind: m.kind,
          site: m.site || 'A',
          label: m.label || `${m.site || 'A'} ${m.kind.toUpperCase()}`,
          x: Number(m.x.toFixed(2)),
          y: Number((m.y ?? 0).toFixed(2)),
          z: Number(m.z.toFixed(2)),
          radius: m.radius ?? MARKER_KIND_META[m.kind].defaultRadius,
        })
      );
    this.markersByMap.set(mapId, sanitized);
    this.saveToStorage(mapId, sanitized);
    this.rebuild3DGizmos();
    return sanitized;
  }

  /**
   * Attaches 3D visual gizmos to the Three.js scene so developers can inspect Cover/Smoke/Route/Plant markers in 3D.
   */
  public attachScene(scene: THREE.Scene, mapId: MapId): void {
    this.activeMapId = mapId;
    if (!this.debugGroup) {
      this.debugGroup = new THREE.Group();
      this.debugGroup.name = 'TacticalMapMarkers3DGizmos';
    }
    if (this.debugGroup.parent !== scene) {
      scene.add(this.debugGroup);
    }
    this.debugGroup.visible = this.debugVisible;
    this.rebuild3DGizmos();
  }

  public setDebugGizmosVisible(visible: boolean): void {
    this.debugVisible = visible;
    if (this.debugGroup) {
      this.debugGroup.visible = visible;
      if (visible) this.rebuild3DGizmos();
    }
  }

  public isDebugGizmosVisible(): boolean {
    return this.debugVisible;
  }

  public rebuild3DGizmos(): void {
    if (!this.debugGroup || !this.debugVisible) return;
    while (this.debugGroup.children.length > 0) {
      const child = this.debugGroup.children[0];
      this.debugGroup.remove(child);
    }

    const markers = this.getMarkersForMap(this.activeMapId);
    for (const m of markers) {
      const meta = MARKER_KIND_META[m.kind];
      const g = new THREE.Group();
      const ringGeo = new THREE.RingGeometry(
        Math.max(0.25, m.radius - 0.15),
        m.radius,
        24
      );
      const ringMat = new THREE.MeshBasicMaterial({
        color: meta.colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;

      const poleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8);
      const poleMat = new THREE.MeshBasicMaterial({
        color: meta.colorHex,
        transparent: true,
        opacity: 0.65,
      });
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 1.1;

      g.add(ring, pole);
      g.position.set(m.x, m.y, m.z);
      this.debugGroup.add(g);
    }
  }

  private generateDefaultMarkersForMap(mapId: MapId): TacticalMapMarker[] {
    const def: MapDefinition = MAPS_DATA[mapId] || MAPS_DATA.ascent;
    const result: TacticalMapMarker[] = [];

    const resolveNearestSite = (x: number, z: number): SiteId | 'Mid' => {
      let bestSite: SiteId | 'Mid' = 'Mid';
      let bestD = 18.0;
      for (const s of def.sites) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < bestD) {
          bestD = d;
          bestSite = s.id;
        }
      }
      return bestSite;
    };

    // 1. Bomb Plant Areas (plant) from map sites
    def.sites.forEach((site) => {
      result.push(
        hydrateMarker({
          id: `${mapId}_plant_${site.id}`,
          mapId,
          kind: 'plant',
          site: site.id,
          label: `${site.id} サイト設置エリア`,
          x: site.x,
          y: 0,
          z: site.z,
          radius: site.radius,
        })
      );

      // 2. Smoke Targets (smoke) at site defender choke & entry choke
      result.push(
        hydrateMarker({
          id: `${mapId}_smoke_${site.id}_heaven`,
          mapId,
          kind: 'smoke',
          site: site.id,
          label: `${site.id} 奥スモーク (CT/Heaven)`,
          x: Number((site.x * 0.85).toFixed(2)),
          y: 0,
          z: Number((site.z - 4.2).toFixed(2)),
          radius: 3.8,
        })
      );
      result.push(
        hydrateMarker({
          id: `${mapId}_smoke_${site.id}_choke`,
          mapId,
          kind: 'smoke',
          site: site.id,
          label: `${site.id} メイン入口スモーク`,
          x: Number((site.x * 0.92).toFixed(2)),
          y: 0,
          z: Number((site.z + 4.5).toFixed(2)),
          radius: 3.8,
        })
      );
    });

    // Mid smoke target
    result.push(
      hydrateMarker({
        id: `${mapId}_smoke_mid`,
        mapId,
        kind: 'smoke',
        site: 'Mid',
        label: `MID 中央スモーク`,
        x: 0,
        y: 0,
        z: -3.5,
        radius: 3.8,
      })
    );

    // 3. Cover Points (cover) derived from map cover boxes & wood crates
    const coverRects = def.rects.filter((r) => r.kind === 'cover' || r.kind === 'wood');
    coverRects.slice(0, 14).forEach((r, idx) => {
      const site = resolveNearestSite(r.x, r.z);
      const offsetZ = r.z >= 0 ? 1.35 : -1.35;
      result.push(
        hydrateMarker({
          id: `${mapId}_cover_${idx + 1}`,
          mapId,
          kind: 'cover',
          site,
          label: `${site} 遮蔽カバー #${idx + 1}`,
          x: Number(r.x.toFixed(2)),
          y: 0,
          z: Number((r.z + offsetZ).toFixed(2)),
          radius: 1.6,
        })
      );
    });

    // Ensure at least 2 cover points per site even if map has few cover rects
    def.sites.forEach((s) => {
      result.push(
        hydrateMarker({
          id: `${mapId}_cover_${s.id}_back`,
          mapId,
          kind: 'cover',
          site: s.id,
          label: `${s.id} バックサイト遮蔽`,
          x: Number((s.x + (s.x < 0 ? -3.2 : 3.2)).toFixed(2)),
          y: 0,
          z: Number((s.z - 2.8).toFixed(2)),
          radius: 1.8,
        })
      );
    });

    // 4. Route Points (route) from map waypoints
    def.waypoints.forEach((wp) => {
      const site: SiteId | 'Mid' =
        wp.tag === 'siteA'
          ? 'A'
          : wp.tag === 'siteB'
          ? 'B'
          : wp.tag === 'siteC'
          ? 'C'
          : resolveNearestSite(wp.x, wp.z);
      result.push(
        hydrateMarker({
          id: `${mapId}_route_${wp.id}`,
          mapId,
          kind: 'route',
          site,
          label: `ルート ${wp.id.toUpperCase()}`,
          x: wp.x,
          y: 0,
          z: wp.z,
          radius: 1.4,
        })
      );
    });

    return result.map((m) => hydrateMarker(m));
  }

  private loadFromStorage(mapId: MapId): TacticalMapMarker[] | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${mapId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as TacticalMapMarker[];
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
    } catch {
      return null;
    }
  }

  private saveToStorage(mapId: MapId, markers: TacticalMapMarker[]): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${mapId}`, JSON.stringify(markers));
    } catch {
      // ignore storage quota errors
    }
  }
}

export const globalMapMarkerRegistry = new TacticalMapMarkerRegistry();
