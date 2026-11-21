import type { AbilityEffect } from './types';

export type AbilityMechanics =
  | 'updraft'
  | 'blast_pack'
  | 'dash'
  | 'sprint'
  | 'teleport'
  | 'smoke'
  | 'curtain_wall'
  | 'solid_wall'
  | 'moving_wall'
  | 'flash'
  | 'wave_blind'
  | 'molotov'
  | 'cluster_grenade'
  | 'rocket'
  | 'shock_bolt'
  | 'wall_beam'
  | 'orbital_beam'
  | 'barrage'
  | 'seeker'
  | 'turret'
  | 'trap_slow'
  | 'slow_orb'
  | 'recon_wave'
  | 'recon_dart'
  | 'suppress_blade'
  | 'heal'
  | 'overheal'
  | 'shield_buff'
  | 'resurrect'
  | 'overclock'
  | 'kunai_barrage'
  | 'golden_gun'
  | 'golden_sniper'
  | 'lightning_beam'
  | 'levitate_vortex'
  | 'viper_pit'
  | 'bug_trap'
  | 'firewall_barrier'
  | 'system_recovery'
  | 'happy_campus'
  | 'solution_pitch'
  | 'voice_sonar'
  | 'tailwind_cheer'
  | 'live_broadcast'
  | 'wide_block'
  | 'intimidating_smile'
  | 'horizon_smoke'
  | 'absolute_tpose';

export interface AbilitySpec {
  mechanic: AbilityMechanics;
  color: number;
  secondaryColor?: number;
  damage?: number;
  radius?: number;
  duration?: number;
  range?: number;
  speed?: number;
  wallWidth?: number;
  wallHeight?: number;
  slowFactor?: number;
  overheal?: boolean;
  shieldAmount?: number;
  piercesWalls?: boolean;
  applyBlind?: number;
  applyRecon?: number;
}

export const ABILITY_SPECS: Record<string, AbilitySpec> = {
  // === JETT ===
  jett_c: { mechanic: 'smoke', color: 0xe0f2fe, secondaryColor: 0x38bdf8, radius: 3.2, duration: 5.0 },
  jett_q: { mechanic: 'updraft', color: 0x7dd3fc },
  jett_e: { mechanic: 'dash', color: 0x38bdf8, speed: 24, duration: 0.24 },
  jett_x: { mechanic: 'kunai_barrage', color: 0x38bdf8, damage: 55, range: 60 },

  // === SOVA ===
  sova_c: { mechanic: 'seeker', color: 0x38bdf8, radius: 3.5, duration: 5.5, damage: 25, applyRecon: 4.5 },
  sova_q: { mechanic: 'shock_bolt', color: 0x38bdf8, damage: 75, radius: 4.8, speed: 38 },
  sova_e: { mechanic: 'recon_dart', color: 0x60a5fa, radius: 18, duration: 5.0, speed: 34, applyRecon: 5.0 },
  sova_x: { mechanic: 'wall_beam', color: 0x38bdf8, damage: 85, range: 65, piercesWalls: true, applyRecon: 4.5 },

  // === SAGE ===
  sage_c: { mechanic: 'solid_wall', color: 0x5eead4, secondaryColor: 0x0f766e, wallWidth: 6.2, wallHeight: 3.1, duration: 16 },
  sage_q: { mechanic: 'slow_orb', color: 0x5eead4, radius: 4.8, duration: 7.0, slowFactor: 0.42 },
  sage_e: { mechanic: 'heal', color: 0x4ade80, damage: 65 },
  sage_x: { mechanic: 'resurrect', color: 0x34d399, shieldAmount: 50 },

  // === OMEN ===
  omen_c: { mechanic: 'teleport', color: 0x6366f1, range: 14 },
  omen_q: { mechanic: 'wave_blind', color: 0x6366f1, radius: 4.2, speed: 22, duration: 1.6, piercesWalls: true, applyBlind: 2.4 },
  omen_e: { mechanic: 'smoke', color: 0x4338ca, secondaryColor: 0x1e1b4b, radius: 3.6, duration: 10.0 },
  omen_x: { mechanic: 'teleport', color: 0x4f46e5, range: 30, applyRecon: 3.5 },

  // === PHOENIX ===
  phoenix_c: { mechanic: 'curtain_wall', color: 0xf97316, secondaryColor: 0xef4444, wallWidth: 8.5, wallHeight: 2.9, duration: 7.5, damage: 22 },
  phoenix_q: { mechanic: 'molotov', color: 0xf97316, radius: 4.2, duration: 4.8, damage: 32 },
  phoenix_e: { mechanic: 'flash', color: 0xfdba74, radius: 24, speed: 24, applyBlind: 2.2 },
  phoenix_x: { mechanic: 'overclock', color: 0xf97316, duration: 7.0, shieldAmount: 25 },

  // === REYNA ===
  reyna_c: { mechanic: 'flash', color: 0xa855f7, radius: 28, speed: 15, applyBlind: 2.5 },
  reyna_q: { mechanic: 'overheal', color: 0xc084fc, damage: 60, overheal: true },
  reyna_e: { mechanic: 'dash', color: 0xa855f7, speed: 19, duration: 0.32, shieldAmount: 25 },
  reyna_x: { mechanic: 'overclock', color: 0xc026d3, duration: 8.0 },

  // === RAZE ===
  raze_c: { mechanic: 'seeker', color: 0xf97316, radius: 3.8, duration: 6.0, damage: 80 },
  raze_q: { mechanic: 'blast_pack', color: 0xf97316, damage: 45, radius: 4.5 },
  raze_e: { mechanic: 'cluster_grenade', color: 0xf97316, damage: 65, radius: 4.5, speed: 24 },
  raze_x: { mechanic: 'rocket', color: 0xef4444, damage: 150, radius: 5.6, speed: 34 },

  // === BREACH ===
  breach_c: { mechanic: 'wall_beam', color: 0xf59e0b, damage: 85, range: 18, piercesWalls: true },
  breach_q: { mechanic: 'flash', color: 0xfbbf24, radius: 28, speed: 34, applyBlind: 2.5 },
  breach_e: { mechanic: 'wave_blind', color: 0xd97706, radius: 4.6, speed: 28, duration: 1.4, piercesWalls: true, applyBlind: 2.0 },
  breach_x: { mechanic: 'barrage', color: 0xf59e0b, damage: 45, radius: 6.5, range: 26 },

  // === BRIMSTONE ===
  brimstone_c: { mechanic: 'overclock', color: 0xf97316, duration: 6.5 },
  brimstone_q: { mechanic: 'molotov', color: 0xea580c, radius: 4.5, duration: 6.5, damage: 36 },
  brimstone_e: { mechanic: 'smoke', color: 0xfb923c, secondaryColor: 0x7c2d12, radius: 3.8, duration: 11.0 },
  brimstone_x: { mechanic: 'orbital_beam', color: 0xf97316, radius: 5.6, duration: 4.2, damage: 55 },

  // === CYPHER ===
  cypher_c: { mechanic: 'trap_slow', color: 0x38bdf8, radius: 3.8, duration: 18.0, slowFactor: 0.35, damage: 25, applyRecon: 4.5 },
  cypher_q: { mechanic: 'smoke', color: 0x06b6d4, secondaryColor: 0x083344, radius: 3.1, duration: 7.0 },
  cypher_e: { mechanic: 'recon_dart', color: 0x38bdf8, radius: 22, duration: 4.5, speed: 34, applyRecon: 5.0 },
  cypher_x: { mechanic: 'recon_wave', color: 0x38bdf8, applyRecon: 6.0 },

  // === VIPER ===
  viper_c: { mechanic: 'molotov', color: 0x22c55e, radius: 4.2, duration: 5.5, damage: 28 },
  viper_q: { mechanic: 'smoke', color: 0x22c55e, secondaryColor: 0x14532d, radius: 3.6, duration: 9.0 },
  viper_e: { mechanic: 'curtain_wall', color: 0x22c55e, secondaryColor: 0x14532d, wallWidth: 16.0, wallHeight: 3.4, duration: 9.0, damage: 14 },
  viper_x: { mechanic: 'viper_pit', color: 0x16a34a, radius: 7.5, duration: 14.0, damage: 18 },

  // === KILLJOY ===
  killjoy_c: { mechanic: 'molotov', color: 0xfacc15, radius: 4.0, duration: 4.5, damage: 34 },
  killjoy_q: { mechanic: 'trap_slow', color: 0xfacc15, radius: 4.5, duration: 16.0, slowFactor: 0.45, damage: 30 },
  killjoy_e: { mechanic: 'turret', color: 0xfacc15, duration: 18.0, damage: 12, range: 26 },
  killjoy_x: { mechanic: 'trap_slow', color: 0xeab308, radius: 9.5, duration: 8.5, slowFactor: 0.25, applyRecon: 4.0 },

  // === SKYE ===
  skye_c: { mechanic: 'heal', color: 0x4ade80, damage: 70 },
  skye_q: { mechanic: 'seeker', color: 0x22c55e, radius: 3.6, duration: 5.0, damage: 40, applyBlind: 1.5 },
  skye_e: { mechanic: 'flash', color: 0x86efac, radius: 26, speed: 24, applyBlind: 2.3, applyRecon: 2.5 },
  skye_x: { mechanic: 'seeker', color: 0x4ade80, radius: 4.2, duration: 7.5, damage: 30, applyBlind: 2.0, applyRecon: 4.5 },

  // === YORU ===
  yoru_c: { mechanic: 'seeker', color: 0x6366f1, radius: 3.6, duration: 5.0, damage: 10, applyBlind: 2.4 },
  yoru_q: { mechanic: 'flash', color: 0x818cf8, radius: 24, speed: 26, applyBlind: 2.4 },
  yoru_e: { mechanic: 'teleport', color: 0x3b82f6, range: 16 },
  yoru_x: { mechanic: 'overclock', color: 0x4f46e5, duration: 6.5, shieldAmount: 25 },

  // === ASTRA ===
  astra_c: { mechanic: 'slow_orb', color: 0xc084fc, radius: 5.0, duration: 6.0, slowFactor: 0.35 },
  astra_q: { mechanic: 'shock_bolt', color: 0xa855f7, damage: 60, radius: 5.2, speed: 32 },
  astra_e: { mechanic: 'smoke', color: 0x9333ea, secondaryColor: 0x3b0764, radius: 3.6, duration: 10.0 },
  astra_x: { mechanic: 'curtain_wall', color: 0xa855f7, secondaryColor: 0x4c1d95, wallWidth: 32.0, wallHeight: 5.2, duration: 12.0, damage: 0 },

  // === KAY/O ===
  kayo_c: { mechanic: 'molotov', color: 0x38bdf8, radius: 4.3, duration: 4.0, damage: 38 },
  kayo_q: { mechanic: 'flash', color: 0x7dd3fc, radius: 26, speed: 26, applyBlind: 2.4 },
  kayo_e: { mechanic: 'suppress_blade', color: 0x38bdf8, radius: 14.0, duration: 5.0, speed: 32, applyRecon: 4.5 },
  kayo_x: { mechanic: 'overclock', color: 0x0ea5e9, duration: 7.5, shieldAmount: 25 },

  // === CHAMBER ===
  chamber_c: { mechanic: 'trap_slow', color: 0xfbbf24, radius: 5.2, duration: 16.0, slowFactor: 0.42 },
  chamber_q: { mechanic: 'golden_gun', color: 0xfbbf24, damage: 78, range: 65 },
  chamber_e: { mechanic: 'teleport', color: 0xf59e0b, range: 14 },
  chamber_x: { mechanic: 'golden_sniper', color: 0xfef08a, damage: 175, radius: 4.5, range: 75 },

  // === NEON ===
  neon_c: { mechanic: 'curtain_wall', color: 0x38bdf8, secondaryColor: 0x0284c7, wallWidth: 12.0, wallHeight: 3.1, duration: 6.5, damage: 12 },
  neon_q: { mechanic: 'shock_bolt', color: 0x60a5fa, damage: 45, radius: 4.6, speed: 34 },
  neon_e: { mechanic: 'sprint', color: 0x38bdf8, speed: 12, duration: 5.5 },
  neon_x: { mechanic: 'lightning_beam', color: 0x38bdf8, damage: 95, range: 40 },

  // === FADE ===
  fade_c: { mechanic: 'seeker', color: 0x9333ea, radius: 3.5, duration: 5.0, damage: 20, applyBlind: 2.0, applyRecon: 3.5 },
  fade_q: { mechanic: 'trap_slow', color: 0x7e22ce, radius: 4.8, duration: 5.5, slowFactor: 0.35, damage: 25 },
  fade_e: { mechanic: 'recon_dart', color: 0xa855f7, radius: 22, duration: 5.0, speed: 30, applyRecon: 5.5 },
  fade_x: { mechanic: 'wave_blind', color: 0x7e22ce, radius: 7.0, speed: 24, duration: 2.2, piercesWalls: true, applyBlind: 2.4, applyRecon: 5.0 },

  // === HARBOR ===
  harbor_c: { mechanic: 'slow_orb', color: 0x2dd4bf, radius: 5.0, duration: 6.5, slowFactor: 0.45 },
  harbor_q: { mechanic: 'curtain_wall', color: 0x14b8a6, secondaryColor: 0x0f766e, wallWidth: 14.0, wallHeight: 3.2, duration: 8.5, damage: 0 },
  harbor_e: { mechanic: 'smoke', color: 0x2dd4bf, secondaryColor: 0x115e59, radius: 3.4, duration: 9.0 },
  harbor_x: { mechanic: 'barrage', color: 0x2dd4bf, damage: 35, radius: 6.0, range: 24 },

  // === GEKKO ===
  gekko_c: { mechanic: 'molotov', color: 0xa3e635, radius: 4.4, duration: 4.2, damage: 42 },
  gekko_q: { mechanic: 'seeker', color: 0x84cc16, radius: 3.6, duration: 5.5, damage: 45, applyBlind: 1.4 },
  gekko_e: { mechanic: 'flash', color: 0xbef264, radius: 28, speed: 24, applyBlind: 2.3 },
  gekko_x: { mechanic: 'seeker', color: 0x65a30d, radius: 4.5, duration: 6.5, damage: 55, applyBlind: 2.5, applyRecon: 4.0 },

  // === DEADLOCK ===
  deadlock_c: { mechanic: 'solid_wall', color: 0x94a3b8, secondaryColor: 0x334155, wallWidth: 7.2, wallHeight: 3.3, duration: 15.0 },
  deadlock_q: { mechanic: 'recon_dart', color: 0x38bdf8, radius: 16, duration: 5.0, speed: 26, applyRecon: 4.5 },
  deadlock_e: { mechanic: 'slow_orb', color: 0x94a3b8, radius: 5.2, duration: 7.0, slowFactor: 0.38 },
  deadlock_x: { mechanic: 'shock_bolt', color: 0x64748b, damage: 140, radius: 4.2, speed: 34 },

  // === ISO ===
  iso_c: { mechanic: 'moving_wall', color: 0x818cf8, secondaryColor: 0x3730a3, wallWidth: 5.0, wallHeight: 3.0, duration: 5.0, speed: 5.2 },
  iso_q: { mechanic: 'wave_blind', color: 0x818cf8, radius: 3.6, speed: 24, duration: 1.5, piercesWalls: true, applyBlind: 1.8 },
  iso_e: { mechanic: 'shield_buff', color: 0xa5b4fc, shieldAmount: 50, duration: 8.0 },
  iso_x: { mechanic: 'overclock', color: 0x6366f1, duration: 8.0, shieldAmount: 50 },

  // === CLOVE ===
  clove_c: { mechanic: 'overheal', color: 0xf472b6, damage: 55, overheal: true },
  clove_q: { mechanic: 'slow_orb', color: 0xe879f9, radius: 4.8, duration: 6.0, slowFactor: 0.44 },
  clove_e: { mechanic: 'smoke', color: 0xf472b6, secondaryColor: 0x831843, radius: 3.4, duration: 9.0 },
  clove_x: { mechanic: 'resurrect', color: 0xf472b6, shieldAmount: 35 },

  // === VYSE ===
  vyse_c: { mechanic: 'trap_slow', color: 0xa855f7, radius: 4.6, duration: 12.0, slowFactor: 0.36, damage: 22 },
  vyse_q: { mechanic: 'solid_wall', color: 0x9333ea, secondaryColor: 0x3b0764, wallWidth: 5.8, wallHeight: 3.0, duration: 10.0 },
  vyse_e: { mechanic: 'flash', color: 0xc084fc, radius: 25, speed: 24, applyBlind: 2.3 },
  vyse_x: { mechanic: 'trap_slow', color: 0x7e22ce, radius: 10.0, duration: 8.0, slowFactor: 0.45, applyRecon: 4.0 },

  // === TEJO ===
  tejo_c: { mechanic: 'seeker', color: 0xf59e0b, radius: 3.6, duration: 5.5, damage: 25, applyRecon: 4.0 },
  tejo_q: { mechanic: 'shock_bolt', color: 0xfbbf24, damage: 70, radius: 4.8, speed: 30 },
  tejo_e: { mechanic: 'barrage', color: 0xf97316, damage: 55, radius: 5.0, range: 22 },
  tejo_x: { mechanic: 'orbital_beam', color: 0xea580c, radius: 6.2, duration: 4.0, damage: 60 },

  // === WAYLAY ===
  waylay_c: { mechanic: 'shock_bolt', color: 0x38bdf8, damage: 50, radius: 5.0, speed: 28 },
  waylay_q: { mechanic: 'updraft', color: 0x67e8f9 },
  waylay_e: { mechanic: 'teleport', color: 0x22d3ee, range: 15 },
  waylay_x: { mechanic: 'barrage', color: 0x06b6d4, damage: 45, radius: 5.5, range: 22 },

  // === VETO ===
  veto_c: { mechanic: 'teleport', color: 0x94a3b8, range: 14 },
  veto_q: { mechanic: 'trap_slow', color: 0x64748b, radius: 4.6, duration: 12.0, slowFactor: 0.38 },
  veto_e: { mechanic: 'turret', color: 0x38bdf8, duration: 14.0, damage: 14, range: 22 },
  veto_x: { mechanic: 'overclock', color: 0xfbbf24, duration: 7.5, shieldAmount: 35 },

  // === MIKS ===
  miks_c: { mechanic: 'shock_bolt', color: 0x34d399, damage: 65, radius: 4.6, speed: 30 },
  miks_q: { mechanic: 'recon_wave', color: 0x10b981, applyRecon: 5.0 },
  miks_e: { mechanic: 'smoke', color: 0x34d399, secondaryColor: 0x064e3b, radius: 3.5, duration: 9.0 },
  miks_x: { mechanic: 'barrage', color: 0x10b981, damage: 50, radius: 6.0, range: 24 },

  // === HUSH ===
  hush_c: { mechanic: 'updraft', color: 0xc4b5fd },
  hush_q: { mechanic: 'flash', color: 0xa78bfa, radius: 25, speed: 24, applyBlind: 2.4 },
  hush_e: { mechanic: 'dash', color: 0xc4b5fd, speed: 22, duration: 0.25 },
  hush_x: { mechanic: 'levitate_vortex', color: 0xa78bfa, radius: 7.5, duration: 4.5, damage: 35, applyRecon: 4.5 },

  // === OISHI (大石 有里 — Sentinel) ===
  oishi_c: { mechanic: 'bug_trap', color: 0x38bdf8, radius: 4.5, duration: 28, slowFactor: 0.45, applyRecon: 2.5 },
  oishi_q: { mechanic: 'firewall_barrier', color: 0x22d3ee, secondaryColor: 0x0891b2, wallWidth: 7.4, wallHeight: 3.0, duration: 14 },
  oishi_e: { mechanic: 'system_recovery', color: 0x34d399, damage: 60, shieldAmount: 30 },
  oishi_x: { mechanic: 'happy_campus', color: 0x34d399, radius: 10.5, duration: 10 },

  // === ITO (伊藤 晋平 — Initiator) ===
  ito_c: { mechanic: 'solution_pitch', color: 0xfef08a, radius: 22, speed: 24, applyBlind: 2.4 },
  ito_q: { mechanic: 'voice_sonar', color: 0x38bdf8, radius: 26, duration: 3.4, piercesWalls: true, applyRecon: 2.8 },
  ito_e: { mechanic: 'tailwind_cheer', color: 0x38bdf8, range: 14, duration: 9 },
  ito_x: { mechanic: 'live_broadcast', color: 0xf43f5e, radius: 13, duration: 10 },

  // === UBE (宇部 — Controller) ===
  ube_c: { mechanic: 'wide_block', color: 0x38bdf8, secondaryColor: 0x1d4ed8, wallWidth: 9.2, wallHeight: 3.3, duration: 15 },
  ube_q: { mechanic: 'intimidating_smile', color: 0xf472b6, radius: 5.2, speed: 22, duration: 4.5 },
  ube_e: { mechanic: 'horizon_smoke', color: 0x6366f1, secondaryColor: 0x1e1b4b, radius: 2.7, duration: 10.5 },
  ube_x: { mechanic: 'absolute_tpose', color: 0x4f46e5, radius: 9.5, duration: 11 },
};

export function getAbilitySpec(abilityId: string, fallbackEffect?: AbilityEffect): AbilitySpec {
  if (ABILITY_SPECS[abilityId]) return ABILITY_SPECS[abilityId];
  switch (fallbackEffect) {
    case 'updraft':
      return { mechanic: 'updraft', color: 0x38bdf8 };
    case 'dash':
      return { mechanic: 'dash', color: 0x38bdf8, speed: 22, duration: 0.22 };
    case 'smoke':
      return { mechanic: 'smoke', color: 0x38bdf8, radius: 3.4, duration: 8.5 };
    case 'recon':
      return { mechanic: 'recon_wave', color: 0xf59e0b, applyRecon: 4.5 };
    case 'flash':
      return { mechanic: 'flash', color: 0xfef08a, radius: 25, speed: 22, applyBlind: 2.3 };
    case 'slow':
      return { mechanic: 'slow_orb', color: 0x14b8a6, radius: 4.6, duration: 7.0, slowFactor: 0.45 };
    case 'heal':
      return { mechanic: 'heal', color: 0x4ade80, damage: 60 };
    case 'wall':
      return { mechanic: 'solid_wall', color: 0x5eead4, wallWidth: 5.6, wallHeight: 3.0, duration: 14 };
    case 'overclock':
      return { mechanic: 'overclock', color: 0xfbbf24, duration: 5.0 };
    default:
      return { mechanic: 'shock_bolt', color: 0x60a5fa, damage: 65, radius: 4.8, speed: 28 };
  }
}
