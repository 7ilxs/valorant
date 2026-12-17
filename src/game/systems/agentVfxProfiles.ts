import type { AgentId } from '../types';

export type AgentVfxStyle =
  | 'fire_wall'
  | 'fire_pool'
  | 'flash_orb'
  | 'flame_marker'
  | 'smoke_hollow'
  | 'smoke_dense'
  | 'smoke_cylinder'
  | 'wind_ring'
  | 'wind_dash'
  | 'kunai_storm'
  | 'explosive_bot'
  | 'blast_satchel'
  | 'cluster_paint'
  | 'rocket_launch'
  | 'nearsight_eye'
  | 'soul_tether'
  | 'phantom_dismiss'
  | 'self_aura'
  | 'decoy_clone'
  | 'portal_rift'
  | 'lightning_wall'
  | 'electric_stun'
  | 'electric_sprint'
  | 'energy_beam'
  | 'hex_shield'
  | 'prism_wall'
  | 'prism_wave'
  | 'digital_arena'
  | 'telekinesis'
  | 'gravity_vortex'
  | 'levitation_dome'
  | 'recon_drone'
  | 'shock_discharge'
  | 'sonar_pulse'
  | 'wall_charge'
  | 'seismic_wave'
  | 'heal_particles'
  | 'spirit_beast'
  | 'digital_frag'
  | 'suppress_dome'
  | 'nightmare_beast'
  | 'nightmare_chains'
  | 'nightmare_wave'
  | 'slime_puddle'
  | 'missile_barrage'
  | 'stim_beacon'
  | 'orbital_strike'
  | 'shadow_pillar'
  | 'shadow_wave'
  | 'acid_pool'
  | 'toxic_wall'
  | 'cosmic_wall'
  | 'water_surge'
  | 'water_wall'
  | 'butterfly_particles'
  | 'decay_mist'
  | 'sound_pulse'
  | 'equalizer_wave'
  | 'ice_wall'
  | 'ice_slow'
  | 'resurrect_pillar'
  | 'laser_tripwire'
  | 'spy_camera'
  | 'data_wave'
  | 'nanobot_swarm'
  | 'turret_deploy'
  | 'lockdown_dome'
  | 'gold_scanner'
  | 'gold_weapon'
  | 'energy_net'
  | 'sonic_sensor'
  | 'barrier_mesh'
  | 'nanowire_beam'
  | 'liquid_metal_thorns'
  | 'liquid_metal_wall'
  | 'mutated_aura'
  | 'intercept_dome';

export interface AgentAbilityVfxProfile {
  abilityId: string;
  agentId: AgentId;
  primaryHex: number;
  secondaryHex: number;
  style: AgentVfxStyle;
  /** Whether a smoke ability fills its interior densely (Brimstone Sky Smoke, Viper's Pit) vs hollow shell. */
  isDenseSmoke?: boolean;
  /** Smoke geometry silhouette (Cypher Cyber Cage is a hollow cylinder; others are spheres). */
  smokeShape?: 'sphere' | 'cylinder';
  /** Interior tint hex for hollow or dense smoke haze. */
  smokeInteriorHex?: number;
  /** True ONLY for world-placed ultimates that canonically project a tall pillar/dome at the target location. */
  worldPillarOnUlt?: boolean;
  /** True when the ultimate should never spawn an eye-level core/pillar on the caster. */
  suppressCasterPillar?: boolean;
  /** Optional nearsight screen vignette tint hex when this ability applies nearsight. */
  nearsightTintHex?: string;
  /** Optional subtle peripheral screen tint for self-ultimates / debuffs. */
  screenEdgeTintHex?: string;
}

/**
 * Complete Patch 13.11 VALORANT VFX profile registry covering all 30 official agents (120 abilities)
 * plus custom roster fallbacks. Colors, hollow vs. dense smoke behavior, pillar discipline, and
 * hit-screen tints match official visual readability while preventing vision-obstructing glare.
 */
export const AGENT_ABILITY_VFX_PROFILES: Record<string, AgentAbilityVfxProfile> = {
  // =========================================================================
  // 1. DUELISTS (9)
  // =========================================================================
  // Phoenix
  phoenix_c: {
    abilityId: 'phoenix_c',
    agentId: 'phoenix',
    primaryHex: 0xef4444,
    secondaryHex: 0xf97316,
    style: 'fire_wall',
  },
  phoenix_q: {
    abilityId: 'phoenix_q',
    agentId: 'phoenix',
    primaryHex: 0xf97316,
    secondaryHex: 0xef4444,
    style: 'fire_pool',
  },
  phoenix_e: {
    abilityId: 'phoenix_e',
    agentId: 'phoenix',
    primaryHex: 0xfb923c,
    secondaryHex: 0xfff7ed,
    style: 'flash_orb',
  },
  phoenix_x: {
    abilityId: 'phoenix_x',
    agentId: 'phoenix',
    primaryHex: 0xef4444,
    secondaryHex: 0xf97316,
    style: 'flame_marker',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#f97316',
  },

  // Jett
  jett_c: {
    abilityId: 'jett_c',
    agentId: 'jett',
    primaryHex: 0xf8fafc,
    secondaryHex: 0xcbd5e1,
    style: 'smoke_hollow',
    isDenseSmoke: false,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x94a3b8,
  },
  jett_q: {
    abilityId: 'jett_q',
    agentId: 'jett',
    primaryHex: 0xf8fafc,
    secondaryHex: 0xbae6fd,
    style: 'wind_ring',
  },
  jett_e: {
    abilityId: 'jett_e',
    agentId: 'jett',
    primaryHex: 0xe0f2fe,
    secondaryHex: 0x7dd3fc,
    style: 'wind_dash',
  },
  jett_x: {
    abilityId: 'jett_x',
    agentId: 'jett',
    primaryHex: 0xe2e8f0,
    secondaryHex: 0x7dd3fc,
    style: 'kunai_storm',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#bae6fd',
  },

  // Raze
  raze_c: {
    abilityId: 'raze_c',
    agentId: 'raze',
    primaryHex: 0xf97316,
    secondaryHex: 0x18181b,
    style: 'explosive_bot',
  },
  raze_q: {
    abilityId: 'raze_q',
    agentId: 'raze',
    primaryHex: 0xf97316,
    secondaryHex: 0x22d3ee,
    style: 'blast_satchel',
  },
  raze_e: {
    abilityId: 'raze_e',
    agentId: 'raze',
    primaryHex: 0xf97316,
    secondaryHex: 0xec4899,
    style: 'cluster_paint',
  },
  raze_x: {
    abilityId: 'raze_x',
    agentId: 'raze',
    primaryHex: 0xf97316,
    secondaryHex: 0xfacc15,
    style: 'rocket_launch',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#f97316',
  },

  // Reyna
  reyna_c: {
    abilityId: 'reyna_c',
    agentId: 'reyna',
    primaryHex: 0xa855f7,
    secondaryHex: 0x581c87,
    style: 'nearsight_eye',
    nearsightTintHex: '#2e1065',
  },
  reyna_q: {
    abilityId: 'reyna_q',
    agentId: 'reyna',
    primaryHex: 0xc084fc,
    secondaryHex: 0x9333ea,
    style: 'soul_tether',
  },
  reyna_e: {
    abilityId: 'reyna_e',
    agentId: 'reyna',
    primaryHex: 0xa855f7,
    secondaryHex: 0xf3e8ff,
    style: 'phantom_dismiss',
  },
  reyna_x: {
    abilityId: 'reyna_x',
    agentId: 'reyna',
    primaryHex: 0xc026d3,
    secondaryHex: 0x7e22ce,
    style: 'self_aura',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#a855f7',
  },

  // Yoru
  yoru_c: {
    abilityId: 'yoru_c',
    agentId: 'yoru',
    primaryHex: 0x3b82f6,
    secondaryHex: 0x93c5fd,
    style: 'decoy_clone',
  },
  yoru_q: {
    abilityId: 'yoru_q',
    agentId: 'yoru',
    primaryHex: 0x3b82f6,
    secondaryHex: 0xdbeafe,
    style: 'flash_orb',
  },
  yoru_e: {
    abilityId: 'yoru_e',
    agentId: 'yoru',
    primaryHex: 0x2563eb,
    secondaryHex: 0x60a5fa,
    style: 'portal_rift',
  },
  yoru_x: {
    abilityId: 'yoru_x',
    agentId: 'yoru',
    primaryHex: 0x4f46e5,
    secondaryHex: 0x38bdf8,
    style: 'self_aura',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#3b82f6',
  },

  // Neon
  neon_c: {
    abilityId: 'neon_c',
    agentId: 'neon',
    primaryHex: 0x38bdf8,
    secondaryHex: 0x0284c7,
    style: 'lightning_wall',
  },
  neon_q: {
    abilityId: 'neon_q',
    agentId: 'neon',
    primaryHex: 0x60a5fa,
    secondaryHex: 0x38bdf8,
    style: 'electric_stun',
  },
  neon_e: {
    abilityId: 'neon_e',
    agentId: 'neon',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xbae6fd,
    style: 'electric_sprint',
  },
  neon_x: {
    abilityId: 'neon_x',
    agentId: 'neon',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xe0f2fe,
    style: 'energy_beam',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#38bdf8',
  },

  // Iso
  iso_c: {
    abilityId: 'iso_c',
    agentId: 'iso',
    primaryHex: 0xa855f7,
    secondaryHex: 0xc084fc,
    style: 'hex_shield',
  },
  iso_q: {
    abilityId: 'iso_q',
    agentId: 'iso',
    primaryHex: 0x8b5cf6,
    secondaryHex: 0x4c1d95,
    style: 'prism_wall',
  },
  iso_e: {
    abilityId: 'iso_e',
    agentId: 'iso',
    primaryHex: 0xa855f7,
    secondaryHex: 0x7e22ce,
    style: 'prism_wave',
  },
  iso_x: {
    abilityId: 'iso_x',
    agentId: 'iso',
    primaryHex: 0x7c3aed,
    secondaryHex: 0xc4b5fd,
    style: 'digital_arena',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#8b5cf6',
  },

  // Waylay
  waylay_c: {
    abilityId: 'waylay_c',
    agentId: 'waylay',
    primaryHex: 0xfbbf24,
    secondaryHex: 0xfef3c7,
    style: 'prism_wave',
    screenEdgeTintHex: '#fde68a',
  },
  waylay_q: {
    abilityId: 'waylay_q',
    agentId: 'waylay',
    primaryHex: 0xfde047,
    secondaryHex: 0xfffbeb,
    style: 'wind_dash',
  },
  waylay_e: {
    abilityId: 'waylay_e',
    agentId: 'waylay',
    primaryHex: 0xf59e0b,
    secondaryHex: 0xfef08a,
    style: 'portal_rift',
  },
  waylay_x: {
    abilityId: 'waylay_x',
    agentId: 'waylay',
    primaryHex: 0xfbbf24,
    secondaryHex: 0xfef9c3,
    style: 'prism_wave',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#fde047',
  },

  // Hush
  hush_c: {
    abilityId: 'hush_c',
    agentId: 'hush',
    primaryHex: 0xf472b6,
    secondaryHex: 0xdb2777,
    style: 'telekinesis',
  },
  hush_q: {
    abilityId: 'hush_q',
    agentId: 'hush',
    primaryHex: 0xec4899,
    secondaryHex: 0xfce7f3,
    style: 'flash_orb',
  },
  hush_e: {
    abilityId: 'hush_e',
    agentId: 'hush',
    primaryHex: 0xec4899,
    secondaryHex: 0xbe185d,
    style: 'gravity_vortex',
  },
  hush_x: {
    abilityId: 'hush_x',
    agentId: 'hush',
    primaryHex: 0xf472b6,
    secondaryHex: 0xfbcfe8,
    style: 'levitation_dome',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#f472b6',
  },

  // =========================================================================
  // 2. INITIATORS (7)
  // =========================================================================
  // Sova
  sova_c: {
    abilityId: 'sova_c',
    agentId: 'sova',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xdbeafe,
    style: 'recon_drone',
  },
  sova_q: {
    abilityId: 'sova_q',
    agentId: 'sova',
    primaryHex: 0x38bdf8,
    secondaryHex: 0x93c5fd,
    style: 'shock_discharge',
  },
  sova_e: {
    abilityId: 'sova_e',
    agentId: 'sova',
    primaryHex: 0x60a5fa,
    secondaryHex: 0x93c5fd,
    style: 'sonar_pulse',
  },
  sova_x: {
    abilityId: 'sova_x',
    agentId: 'sova',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xe0f2fe,
    style: 'energy_beam',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#38bdf8',
  },

  // Breach
  breach_c: {
    abilityId: 'breach_c',
    agentId: 'breach',
    primaryHex: 0xf59e0b,
    secondaryHex: 0xfde047,
    style: 'wall_charge',
  },
  breach_q: {
    abilityId: 'breach_q',
    agentId: 'breach',
    primaryHex: 0xfacc15,
    secondaryHex: 0xfef9c3,
    style: 'flash_orb',
  },
  breach_e: {
    abilityId: 'breach_e',
    agentId: 'breach',
    primaryHex: 0xf59e0b,
    secondaryHex: 0xfde047,
    style: 'seismic_wave',
  },
  breach_x: {
    abilityId: 'breach_x',
    agentId: 'breach',
    primaryHex: 0xf59e0b,
    secondaryHex: 0xfef08a,
    style: 'seismic_wave',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#facc15',
  },

  // Skye
  skye_c: {
    abilityId: 'skye_c',
    agentId: 'skye',
    primaryHex: 0x4ade80,
    secondaryHex: 0x86efac,
    style: 'heal_particles',
  },
  skye_q: {
    abilityId: 'skye_q',
    agentId: 'skye',
    primaryHex: 0x22c55e,
    secondaryHex: 0x86efac,
    style: 'spirit_beast',
  },
  skye_e: {
    abilityId: 'skye_e',
    agentId: 'skye',
    primaryHex: 0x22c55e,
    secondaryHex: 0xdcfce7,
    style: 'flash_orb',
  },
  skye_x: {
    abilityId: 'skye_x',
    agentId: 'skye',
    primaryHex: 0x4ade80,
    secondaryHex: 0x16a34a,
    style: 'spirit_beast',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    nearsightTintHex: '#052e16',
  },

  // KAY/O
  kayo_c: {
    abilityId: 'kayo_c',
    agentId: 'kayo',
    primaryHex: 0x38bdf8,
    secondaryHex: 0x0284c7,
    style: 'digital_frag',
  },
  kayo_q: {
    abilityId: 'kayo_q',
    agentId: 'kayo',
    primaryHex: 0x7dd3fc,
    secondaryHex: 0xf0f9ff,
    style: 'flash_orb',
  },
  kayo_e: {
    abilityId: 'kayo_e',
    agentId: 'kayo',
    primaryHex: 0x38bdf8,
    secondaryHex: 0x6366f1,
    style: 'suppress_dome',
  },
  kayo_x: {
    abilityId: 'kayo_x',
    agentId: 'kayo',
    primaryHex: 0x38bdf8,
    secondaryHex: 0x818cf8,
    style: 'self_aura',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#38bdf8',
  },

  // Fade
  fade_c: {
    abilityId: 'fade_c',
    agentId: 'fade',
    primaryHex: 0x7c3aed,
    secondaryHex: 0x1e1b4b,
    style: 'nightmare_beast',
    nearsightTintHex: '#1e1033',
  },
  fade_q: {
    abilityId: 'fade_q',
    agentId: 'fade',
    primaryHex: 0x6d28d9,
    secondaryHex: 0x1e1b4b,
    style: 'nightmare_chains',
  },
  fade_e: {
    abilityId: 'fade_e',
    agentId: 'fade',
    primaryHex: 0x9333ea,
    secondaryHex: 0xef4444,
    style: 'sonar_pulse',
  },
  fade_x: {
    abilityId: 'fade_x',
    agentId: 'fade',
    primaryHex: 0x581c87,
    secondaryHex: 0xa855f7,
    style: 'nightmare_wave',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#581c87',
  },

  // Gekko
  gekko_c: {
    abilityId: 'gekko_c',
    agentId: 'gekko',
    primaryHex: 0xa3e635,
    secondaryHex: 0x65a30d,
    style: 'slime_puddle',
  },
  gekko_q: {
    abilityId: 'gekko_q',
    agentId: 'gekko',
    primaryHex: 0x84cc16,
    secondaryHex: 0xfacc15,
    style: 'spirit_beast',
  },
  gekko_e: {
    abilityId: 'gekko_e',
    agentId: 'gekko',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xbae6fd,
    style: 'flash_orb',
  },
  gekko_x: {
    abilityId: 'gekko_x',
    agentId: 'gekko',
    primaryHex: 0xf43f5e,
    secondaryHex: 0xfb7185,
    style: 'spirit_beast',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
  },

  // Tejo
  tejo_c: {
    abilityId: 'tejo_c',
    agentId: 'tejo',
    primaryHex: 0xf59e0b,
    secondaryHex: 0x27272a,
    style: 'recon_drone',
  },
  tejo_q: {
    abilityId: 'tejo_q',
    agentId: 'tejo',
    primaryHex: 0xfbbf24,
    secondaryHex: 0xf97316,
    style: 'shock_discharge',
  },
  tejo_e: {
    abilityId: 'tejo_e',
    agentId: 'tejo',
    primaryHex: 0xf97316,
    secondaryHex: 0xef4444,
    style: 'missile_barrage',
  },
  tejo_x: {
    abilityId: 'tejo_x',
    agentId: 'tejo',
    primaryHex: 0xea580c,
    secondaryHex: 0xfbbf24,
    style: 'missile_barrage',
    worldPillarOnUlt: true,
    suppressCasterPillar: true,
  },

  // =========================================================================
  // 3. CONTROLLERS (7)
  // =========================================================================
  // Brimstone
  brimstone_c: {
    abilityId: 'brimstone_c',
    agentId: 'brimstone',
    primaryHex: 0xf97316,
    secondaryHex: 0xfdba74,
    style: 'stim_beacon',
  },
  brimstone_q: {
    abilityId: 'brimstone_q',
    agentId: 'brimstone',
    primaryHex: 0xea580c,
    secondaryHex: 0xf97316,
    style: 'fire_pool',
  },
  brimstone_e: {
    abilityId: 'brimstone_e',
    agentId: 'brimstone',
    primaryHex: 0x475569,
    secondaryHex: 0x1e293b,
    style: 'smoke_dense',
    isDenseSmoke: true,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x334155,
  },
  brimstone_x: {
    abilityId: 'brimstone_x',
    agentId: 'brimstone',
    primaryHex: 0xf97316,
    secondaryHex: 0xfef9c3,
    style: 'orbital_strike',
    worldPillarOnUlt: true,
    suppressCasterPillar: false,
  },

  // Omen
  omen_c: {
    abilityId: 'omen_c',
    agentId: 'omen',
    primaryHex: 0x4338ca,
    secondaryHex: 0x1e1b4b,
    style: 'shadow_pillar',
  },
  omen_q: {
    abilityId: 'omen_q',
    agentId: 'omen',
    primaryHex: 0x4f46e5,
    secondaryHex: 0x1e1b4b,
    style: 'shadow_wave',
    nearsightTintHex: '#131638',
  },
  omen_e: {
    abilityId: 'omen_e',
    agentId: 'omen',
    primaryHex: 0x312e81,
    secondaryHex: 0x1e1b4b,
    style: 'smoke_hollow',
    isDenseSmoke: false,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x1e1b4b,
  },
  omen_x: {
    abilityId: 'omen_x',
    agentId: 'omen',
    primaryHex: 0x4338ca,
    secondaryHex: 0x0f172a,
    style: 'shadow_pillar',
    worldPillarOnUlt: true,
    suppressCasterPillar: true,
  },

  // Viper
  viper_c: {
    abilityId: 'viper_c',
    agentId: 'viper',
    primaryHex: 0x22c55e,
    secondaryHex: 0x84cc16,
    style: 'acid_pool',
  },
  viper_q: {
    abilityId: 'viper_q',
    agentId: 'viper',
    primaryHex: 0x16a34a,
    secondaryHex: 0x14532d,
    style: 'smoke_hollow',
    isDenseSmoke: false,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x14532d,
  },
  viper_e: {
    abilityId: 'viper_e',
    agentId: 'viper',
    primaryHex: 0x22c55e,
    secondaryHex: 0x14532d,
    style: 'toxic_wall',
  },
  viper_x: {
    abilityId: 'viper_x',
    agentId: 'viper',
    primaryHex: 0x15803d,
    secondaryHex: 0x052e16,
    style: 'smoke_dense',
    isDenseSmoke: true,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x064e3b,
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    nearsightTintHex: '#052e16',
    screenEdgeTintHex: '#16a34a',
  },

  // Astra
  astra_c: {
    abilityId: 'astra_c',
    agentId: 'astra',
    primaryHex: 0xc084fc,
    secondaryHex: 0xfbbf24,
    style: 'gravity_vortex',
  },
  astra_q: {
    abilityId: 'astra_q',
    agentId: 'astra',
    primaryHex: 0xa855f7,
    secondaryHex: 0xfde047,
    style: 'shock_discharge',
  },
  astra_e: {
    abilityId: 'astra_e',
    agentId: 'astra',
    primaryHex: 0x6b21a8,
    secondaryHex: 0x3b0764,
    style: 'smoke_hollow',
    isDenseSmoke: false,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x3b0764,
  },
  astra_x: {
    abilityId: 'astra_x',
    agentId: 'astra',
    primaryHex: 0x9333ea,
    secondaryHex: 0xfbbf24,
    style: 'cosmic_wall',
    worldPillarOnUlt: true,
    suppressCasterPillar: true,
  },

  // Harbor
  harbor_c: {
    abilityId: 'harbor_c',
    agentId: 'harbor',
    primaryHex: 0x0ea5e9,
    secondaryHex: 0x2dd4bf,
    style: 'water_surge',
    nearsightTintHex: '#082f49',
  },
  harbor_q: {
    abilityId: 'harbor_q',
    agentId: 'harbor',
    primaryHex: 0x0284c7,
    secondaryHex: 0x2dd4bf,
    style: 'water_wall',
  },
  harbor_e: {
    abilityId: 'harbor_e',
    agentId: 'harbor',
    primaryHex: 0x0ea5e9,
    secondaryHex: 0x0c4a6e,
    style: 'smoke_hollow',
    isDenseSmoke: false,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x0e7490,
  },
  harbor_x: {
    abilityId: 'harbor_x',
    agentId: 'harbor',
    primaryHex: 0x0ea5e9,
    secondaryHex: 0x7dd3fc,
    style: 'water_surge',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    nearsightTintHex: '#082f49',
  },

  // Clove
  clove_c: {
    abilityId: 'clove_c',
    agentId: 'clove',
    primaryHex: 0xf472b6,
    secondaryHex: 0xd946ef,
    style: 'butterfly_particles',
  },
  clove_q: {
    abilityId: 'clove_q',
    agentId: 'clove',
    primaryHex: 0xe879f9,
    secondaryHex: 0xa21caf,
    style: 'decay_mist',
  },
  clove_e: {
    abilityId: 'clove_e',
    agentId: 'clove',
    primaryHex: 0xec4899,
    secondaryHex: 0x831843,
    style: 'smoke_hollow',
    isDenseSmoke: false,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x831843,
  },
  clove_x: {
    abilityId: 'clove_x',
    agentId: 'clove',
    primaryHex: 0xf472b6,
    secondaryHex: 0xe879f9,
    style: 'butterfly_particles',
    worldPillarOnUlt: true,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#ec4899',
  },

  // Miks
  miks_c: {
    abilityId: 'miks_c',
    agentId: 'miks',
    primaryHex: 0xf97316,
    secondaryHex: 0x34d399,
    style: 'sound_pulse',
  },
  miks_q: {
    abilityId: 'miks_q',
    agentId: 'miks',
    primaryHex: 0x10b981,
    secondaryHex: 0x8b5cf6,
    style: 'sound_pulse',
  },
  miks_e: {
    abilityId: 'miks_e',
    agentId: 'miks',
    primaryHex: 0x6d28d9,
    secondaryHex: 0x10b981,
    style: 'smoke_hollow',
    isDenseSmoke: false,
    smokeShape: 'sphere',
    smokeInteriorHex: 0x10b981,
  },
  miks_x: {
    abilityId: 'miks_x',
    agentId: 'miks',
    primaryHex: 0x8b5cf6,
    secondaryHex: 0x34d399,
    style: 'equalizer_wave',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
  },

  // =========================================================================
  // 4. SENTINELS (7)
  // =========================================================================
  // Sage
  sage_c: {
    abilityId: 'sage_c',
    agentId: 'sage',
    primaryHex: 0x7dd3fc,
    secondaryHex: 0x0284c7,
    style: 'ice_wall',
  },
  sage_q: {
    abilityId: 'sage_q',
    agentId: 'sage',
    primaryHex: 0x7dd3fc,
    secondaryHex: 0xe0f2fe,
    style: 'ice_slow',
  },
  sage_e: {
    abilityId: 'sage_e',
    agentId: 'sage',
    primaryHex: 0x4ade80,
    secondaryHex: 0x67e8f9,
    style: 'heal_particles',
  },
  sage_x: {
    abilityId: 'sage_x',
    agentId: 'sage',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xbae6fd,
    style: 'resurrect_pillar',
    worldPillarOnUlt: true,
    suppressCasterPillar: true,
  },

  // Cypher
  cypher_c: {
    abilityId: 'cypher_c',
    agentId: 'cypher',
    primaryHex: 0xef4444,
    secondaryHex: 0x991b1b,
    style: 'laser_tripwire',
  },
  cypher_q: {
    abilityId: 'cypher_q',
    agentId: 'cypher',
    primaryHex: 0xf8fafc,
    secondaryHex: 0xbae6fd,
    style: 'smoke_cylinder',
    isDenseSmoke: false,
    smokeShape: 'cylinder',
    smokeInteriorHex: 0xcbd5e1,
  },
  cypher_e: {
    abilityId: 'cypher_e',
    agentId: 'cypher',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xfacc15,
    style: 'spy_camera',
  },
  cypher_x: {
    abilityId: 'cypher_x',
    agentId: 'cypher',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xfacc15,
    style: 'data_wave',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
  },

  // Killjoy
  killjoy_c: {
    abilityId: 'killjoy_c',
    agentId: 'killjoy',
    primaryHex: 0xef4444,
    secondaryHex: 0xf97316,
    style: 'nanobot_swarm',
  },
  killjoy_q: {
    abilityId: 'killjoy_q',
    agentId: 'killjoy',
    primaryHex: 0xfacc15,
    secondaryHex: 0xa855f7,
    style: 'turret_deploy',
  },
  killjoy_e: {
    abilityId: 'killjoy_e',
    agentId: 'killjoy',
    primaryHex: 0xfacc15,
    secondaryHex: 0x18181b,
    style: 'turret_deploy',
  },
  killjoy_x: {
    abilityId: 'killjoy_x',
    agentId: 'killjoy',
    primaryHex: 0xeab308,
    secondaryHex: 0xfef08a,
    style: 'lockdown_dome',
    worldPillarOnUlt: true,
    suppressCasterPillar: true,
  },

  // Chamber (note: custom purple Q/E/X bullet tracers are preserved in tracerPolicy.ts)
  chamber_c: {
    abilityId: 'chamber_c',
    agentId: 'chamber',
    primaryHex: 0xfbbf24,
    secondaryHex: 0x38bdf8,
    style: 'gold_scanner',
  },
  chamber_q: {
    abilityId: 'chamber_q',
    agentId: 'chamber',
    primaryHex: 0xfbbf24,
    secondaryHex: 0xa855f7,
    style: 'gold_weapon',
  },
  chamber_e: {
    abilityId: 'chamber_e',
    agentId: 'chamber',
    primaryHex: 0xf59e0b,
    secondaryHex: 0x60a5fa,
    style: 'portal_rift',
  },
  chamber_x: {
    abilityId: 'chamber_x',
    agentId: 'chamber',
    primaryHex: 0xfef08a,
    secondaryHex: 0xa855f7,
    style: 'gold_weapon',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
  },

  // Deadlock
  deadlock_c: {
    abilityId: 'deadlock_c',
    agentId: 'deadlock',
    primaryHex: 0x93c5fd,
    secondaryHex: 0xe0f2fe,
    style: 'energy_net',
  },
  deadlock_q: {
    abilityId: 'deadlock_q',
    agentId: 'deadlock',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xbae6fd,
    style: 'sonic_sensor',
  },
  deadlock_e: {
    abilityId: 'deadlock_e',
    agentId: 'deadlock',
    primaryHex: 0x60a5fa,
    secondaryHex: 0x1d4ed8,
    style: 'barrier_mesh',
  },
  deadlock_x: {
    abilityId: 'deadlock_x',
    agentId: 'deadlock',
    primaryHex: 0x94a3b8,
    secondaryHex: 0x67e8f9,
    style: 'nanowire_beam',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
  },

  // Vyse
  vyse_c: {
    abilityId: 'vyse_c',
    agentId: 'vyse',
    primaryHex: 0xa855f7,
    secondaryHex: 0xcbd5e1,
    style: 'liquid_metal_thorns',
  },
  vyse_q: {
    abilityId: 'vyse_q',
    agentId: 'vyse',
    primaryHex: 0x9333ea,
    secondaryHex: 0x94a3b8,
    style: 'liquid_metal_wall',
  },
  vyse_e: {
    abilityId: 'vyse_e',
    agentId: 'vyse',
    primaryHex: 0xa855f7,
    secondaryHex: 0xf3e8ff,
    style: 'flash_orb',
  },
  vyse_x: {
    abilityId: 'vyse_x',
    agentId: 'vyse',
    primaryHex: 0x7e22ce,
    secondaryHex: 0xcbd5e1,
    style: 'liquid_metal_thorns',
    worldPillarOnUlt: true,
    suppressCasterPillar: true,
  },

  // Veto
  veto_c: {
    abilityId: 'veto_c',
    agentId: 'veto',
    primaryHex: 0x9333ea,
    secondaryHex: 0xec4899,
    style: 'portal_rift',
  },
  veto_q: {
    abilityId: 'veto_q',
    agentId: 'veto',
    primaryHex: 0x6b21a8,
    secondaryHex: 0x1e1b4b,
    style: 'nightmare_chains',
  },
  veto_e: {
    abilityId: 'veto_e',
    agentId: 'veto',
    primaryHex: 0xa855f7,
    secondaryHex: 0xf472b6,
    style: 'intercept_dome',
  },
  veto_x: {
    abilityId: 'veto_x',
    agentId: 'veto',
    primaryHex: 0x7e22ce,
    secondaryHex: 0xc084fc,
    style: 'mutated_aura',
    worldPillarOnUlt: false,
    suppressCasterPillar: true,
    screenEdgeTintHex: '#7e22ce',
  },
};

export const OFFICIAL_30_AGENT_IDS: AgentId[] = [
  'phoenix',
  'jett',
  'raze',
  'reyna',
  'yoru',
  'neon',
  'iso',
  'waylay',
  'hush',
  'sova',
  'breach',
  'skye',
  'kayo',
  'fade',
  'gekko',
  'tejo',
  'brimstone',
  'omen',
  'viper',
  'astra',
  'harbor',
  'clove',
  'miks',
  'sage',
  'cypher',
  'killjoy',
  'chamber',
  'deadlock',
  'vyse',
  'veto',
];

export function getAgentAbilityVfxProfile(abilityId: string): AgentAbilityVfxProfile | undefined {
  return AGENT_ABILITY_VFX_PROFILES[abilityId];
}

export function getAgentNearsightTintHex(agentId?: AgentId | null): string {
  switch (agentId) {
    case 'reyna':
      return '#2e1065';
    case 'fade':
      return '#1e1033';
    case 'omen':
      return '#131638';
    case 'skye':
      return '#052e16';
    case 'harbor':
      return '#082f49';
    case 'viper':
      return '#052e16';
    default:
      return '#060810';
  }
}
