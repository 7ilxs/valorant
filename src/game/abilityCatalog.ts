import type { AbilityEffect } from './types';

export type AbilityMechanics =
  | 'updraft'
  | 'blast_pack'
  | 'dash'
  | 'double_dash'
  | 'sprint'
  | 'teleport'
  | 'anchor_teleport'
  | 'return_ult'
  | 'smoke'
  | 'curtain_wall'
  | 'solid_wall'
  | 'moving_wall'
  | 'x_barrier_mesh'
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
  | 'interceptor'
  | 'trap_slow'
  | 'slow_orb'
  | 'vortex_pull'
  | 'pulse_device'
  | 'recon_wave'
  | 'recon_dart'
  | 'suppress_blade'
  | 'heal'
  | 'overheal'
  | 'shield_buff'
  | 'resurrect'
  | 'self_revive'
  | 'overclock'
  | 'stim_beacon'
  | 'kunai_barrage'
  | 'golden_gun'
  | 'golden_sniper'
  | 'lightning_beam'
  | 'levitate_vortex'
  | 'viper_pit'
  | 'evolution_ult'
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
  // 2026 VALORANT Full-Roster Shared Mechanics
  bounces?: number;
  bounceDetonate?: boolean;
  guided?: boolean;
  applyStun?: number;
  applyVulnerable?: number;
  applySuppress?: number;
  applyDecay?: number;
  applyHinder?: number;
  applyDisarm?: number;
  applyLevitate?: number;
  applyPull?: boolean;
  applyKnockback?: number;
  healsOwner?: boolean;
  alliesOnlyHeal?: boolean;
  invulnDuration?: number;
  hitsNullifyShield?: boolean;
  abilityImmuneDuration?: number;
  returnMarkerDuration?: number;
  blocksBullets?: boolean;
  twinWall?: boolean;
  multiShots?: number;
  subBursts?: number;
  seekerCount?: number;
  recoverableOrb?: boolean;
  kayoCommand?: boolean;
  stimAllies?: boolean;
  forceCrouch?: boolean;
  applyNearsight?: number;
  applyDeafen?: number;
  applyDetain?: number;
  destructibleHp?: number;
  isoDuelContract?: boolean;
}

export const ABILITY_SPECS: Record<string, AbilitySpec> = {
  // =========================================================================
  // 1. DUELISTS (9)
  // =========================================================================
  // 1. JETT (パッシブ: ドリフト)
  jett_c: { mechanic: 'smoke', color: 0xe0f2fe, secondaryColor: 0x38bdf8, radius: 4.0, duration: 4.5, guided: true },
  jett_q: { mechanic: 'updraft', color: 0x7dd3fc, range: 5.0 },
  jett_e: { mechanic: 'dash', color: 0x38bdf8, speed: 24, duration: 0.25, range: 10.0 },
  jett_x: { mechanic: 'kunai_barrage', color: 0x38bdf8, damage: 50, range: 65, multiShots: 5 },

  // 2. RAZE
  raze_c: { mechanic: 'seeker', color: 0xf97316, radius: 4.0, duration: 10.0, damage: 80, bounces: 3, destructibleHp: 60 },
  raze_q: { mechanic: 'blast_pack', color: 0xf97316, damage: 50, radius: 4.5, duration: 5.0, applyKnockback: 11 },
  raze_e: { mechanic: 'cluster_grenade', color: 0xf97316, damage: 55, radius: 4.5, speed: 24, subBursts: 4 },
  raze_x: { mechanic: 'rocket', color: 0xef4444, damage: 150, radius: 6.0, duration: 10.0, speed: 34, applyKnockback: 8 },

  // 3. PHOENIX (パッシブ: ヒーティングアップ)
  phoenix_c: { mechanic: 'curtain_wall', color: 0xf97316, secondaryColor: 0xef4444, wallWidth: 10.5, wallHeight: 3.0, duration: 8.0, damage: 30, guided: true, healsOwner: true },
  phoenix_q: { mechanic: 'flash', color: 0xfdba74, radius: 24, speed: 24, duration: 0.8, applyBlind: 2.0, guided: true },
  phoenix_e: { mechanic: 'molotov', color: 0xf97316, radius: 4.5, duration: 4.0, damage: 60, healsOwner: true },
  phoenix_x: { mechanic: 'return_ult', color: 0xf97316, duration: 10.0, returnMarkerDuration: 10.0 },

  // 4. REYNA (パッシブ: ソウルハーベスト / Q・Eチャージ共有)
  reyna_c: { mechanic: 'flash', color: 0xa855f7, radius: 28, speed: 14, duration: 2.0, piercesWalls: true, applyNearsight: 2.0, applyBlind: 1.2, destructibleHp: 80 },
  reyna_q: { mechanic: 'overheal', color: 0xc084fc, damage: 100, duration: 2.0, overheal: true },
  reyna_e: { mechanic: 'dash', color: 0xa855f7, speed: 18, duration: 2.0, invulnDuration: 2.0 },
  reyna_x: { mechanic: 'overclock', color: 0xc026d3, duration: 30.0 },

  // 5. YORU
  yoru_c: { mechanic: 'seeker', color: 0x6366f1, radius: 4.2, duration: 10.0, damage: 0, applyBlind: 2.0, destructibleHp: 50 },
  yoru_q: { mechanic: 'flash', color: 0x818cf8, radius: 26, speed: 26, duration: 0.6, bounces: 1, applyBlind: 2.0 },
  yoru_e: { mechanic: 'anchor_teleport', color: 0x3b82f6, range: 22, duration: 30.0, destructibleHp: 60 },
  yoru_x: { mechanic: 'overclock', color: 0x4f46e5, duration: 12.0, invulnDuration: 12.0, applyRecon: 4.0 },

  // 6. NEON
  neon_c: { mechanic: 'curtain_wall', color: 0x38bdf8, secondaryColor: 0x0284c7, wallWidth: 20.0, wallHeight: 4.0, duration: 6.0, damage: 15, twinWall: true },
  neon_q: { mechanic: 'shock_bolt', color: 0x60a5fa, damage: 20, radius: 4.0, duration: 1.0, speed: 34, bounces: 1, bounceDetonate: true, applyStun: 3.0 },
  neon_e: { mechanic: 'sprint', color: 0x38bdf8, speed: 12, duration: 10.0 },
  neon_x: { mechanic: 'lightning_beam', color: 0x38bdf8, damage: 90, range: 40, duration: 20.0 },

  // 7. ISO (C=Double Tap shield, Q=Contingency moving bulletproof wall, E=Undercut vulnerable bolt, X=Kill Contract 1v1 duel)
  iso_c: { mechanic: 'shield_buff', color: 0xa5b4fc, shieldAmount: 50, duration: 12.0, hitsNullifyShield: true },
  iso_q: { mechanic: 'moving_wall', color: 0x818cf8, secondaryColor: 0x3730a3, wallWidth: 5.0, wallHeight: 3.1, duration: 5.0, speed: 4.8, blocksBullets: true },
  iso_e: { mechanic: 'wave_blind', color: 0x818cf8, radius: 3.8, speed: 24, duration: 1.6, piercesWalls: true, applyVulnerable: 4.0 },
  iso_x: { mechanic: 'overclock', color: 0x6366f1, duration: 15.0, shieldAmount: 50, hitsNullifyShield: true, applyRecon: 4.0, isoDuelContract: true },

  // 8. WAYLAY
  waylay_c: { mechanic: 'shock_bolt', color: 0x38bdf8, damage: 20, radius: 5.0, duration: 4.0, speed: 28, applyHinder: 4.0, applyStun: 3.0 },
  waylay_q: { mechanic: 'double_dash', color: 0x67e8f9, speed: 23, duration: 1.0 },
  waylay_e: { mechanic: 'anchor_teleport', color: 0x22d3ee, range: 18, duration: 10.0, invulnDuration: 0.9 },
  waylay_x: { mechanic: 'barrage', color: 0x06b6d4, damage: 25, radius: 6.0, range: 26, applyHinder: 6.0, applyStun: 4.0, duration: 6.0 },

  // 9. HUSH (パッシブ: テレキネシス CD30s)
  hush_c: { mechanic: 'anchor_teleport', color: 0xc4b5fd, range: 15, duration: 1.0 },
  hush_q: { mechanic: 'flash', color: 0xa78bfa, radius: 26, speed: 22, guided: true, applyBlind: 2.5 },
  hush_e: { mechanic: 'vortex_pull', color: 0x8b5cf6, radius: 5.0, duration: 3.0, speed: 24, guided: true, applyPull: true, applyStun: 3.2, damage: 15 },
  hush_x: { mechanic: 'levitate_vortex', color: 0xa78bfa, radius: 7.0, duration: 4.0, speed: 18, guided: true, damage: 20, applyLevitate: 4.0, applyDetain: 4.0, applyRecon: 4.0 },

  // =========================================================================
  // 2. INITIATORS (7)
  // =========================================================================
  // 10. SOVA
  sova_c: { mechanic: 'seeker', color: 0x38bdf8, radius: 4.0, duration: 7.0, damage: 10, applyRecon: 5.0, destructibleHp: 100 },
  sova_q: { mechanic: 'shock_bolt', color: 0x38bdf8, damage: 75, radius: 4.0, speed: 38, bounces: 2 },
  sova_e: { mechanic: 'recon_dart', color: 0x60a5fa, radius: 20, duration: 4.0, speed: 34, bounces: 2, applyRecon: 4.0, destructibleHp: 20 },
  sova_x: { mechanic: 'wall_beam', color: 0x38bdf8, damage: 80, range: 66, duration: 6.0, piercesWalls: true, applyRecon: 4.5, multiShots: 3 },

  // 11. BREACH
  breach_c: { mechanic: 'wall_beam', color: 0xf59e0b, damage: 60, radius: 3.0, range: 18, piercesWalls: true, subBursts: 3 },
  breach_q: { mechanic: 'flash', color: 0xfbbf24, radius: 28, speed: 38, duration: 0.5, piercesWalls: true, applyBlind: 2.0 },
  breach_e: { mechanic: 'wave_blind', color: 0xd97706, radius: 6.0, speed: 30, duration: 1.4, piercesWalls: true, applyStun: 3.5 },
  breach_x: { mechanic: 'barrage', color: 0xf59e0b, damage: 20, radius: 10.0, range: 35, applyStun: 6.0, applyKnockback: 9 },

  // 12. SKYE
  skye_c: { mechanic: 'heal', color: 0x4ade80, damage: 100, radius: 15.0, alliesOnlyHeal: true },
  skye_q: { mechanic: 'seeker', color: 0x22c55e, radius: 3.8, duration: 5.0, damage: 30, applyStun: 3.5, destructibleHp: 100 },
  skye_e: { mechanic: 'flash', color: 0x86efac, radius: 26, speed: 22, guided: true, applyBlind: 2.5, applyRecon: 2.0, destructibleHp: 60 },
  skye_x: { mechanic: 'seeker', color: 0x4ade80, radius: 4.2, duration: 15.0, damage: 0, seekerCount: 3, applyNearsight: 3.5, applyBlind: 1.5, applyRecon: 4.5, destructibleHp: 150 },

  // 13. KAY/O
  kayo_c: { mechanic: 'molotov', color: 0x38bdf8, radius: 4.0, duration: 3.0, damage: 60, subBursts: 4 },
  kayo_q: { mechanic: 'flash', color: 0x7dd3fc, radius: 26, speed: 26, duration: 1.6, bounces: 1, applyBlind: 2.0 },
  kayo_e: { mechanic: 'suppress_blade', color: 0x38bdf8, radius: 15.0, duration: 8.0, speed: 34, piercesWalls: true, applySuppress: 8.0, applyRecon: 4.0, destructibleHp: 20 },
  kayo_x: { mechanic: 'overclock', color: 0x0ea5e9, radius: 20.0, duration: 12.0, applySuppress: 4.0, kayoCommand: true, shieldAmount: 25 },

  // 14. FADE
  fade_c: { mechanic: 'seeker', color: 0x9333ea, radius: 3.8, duration: 2.5, damage: 0, guided: true, applyNearsight: 3.0, applyBlind: 1.2, applyRecon: 3.0, destructibleHp: 60 },
  fade_q: { mechanic: 'trap_slow', color: 0x7e22ce, radius: 5.0, duration: 4.5, slowFactor: 0.28, applyDecay: 75, applyDeafen: 4.5 },
  fade_e: { mechanic: 'recon_dart', color: 0xa855f7, radius: 22, duration: 2.0, speed: 28, applyRecon: 5.5, destructibleHp: 20 },
  fade_x: { mechanic: 'wave_blind', color: 0x7e22ce, radius: 8.5, speed: 24, duration: 12.0, piercesWalls: true, applyDecay: 75, applyDeafen: 12.0, applyRecon: 12.0 },

  // 15. GEKKO (パッシブ: クリーチャー回収)
  gekko_c: { mechanic: 'molotov', color: 0xa3e635, radius: 5.0, duration: 3.0, damage: 150 },
  gekko_q: { mechanic: 'seeker', color: 0x84cc16, radius: 3.8, duration: 5.0, damage: 0, applyStun: 2.5, recoverableOrb: true, destructibleHp: 80 },
  gekko_e: { mechanic: 'flash', color: 0xbef264, radius: 28, duration: 2.0, speed: 24, applyBlind: 2.0, recoverableOrb: true, destructibleHp: 40 },
  gekko_x: { mechanic: 'seeker', color: 0x65a30d, radius: 5.0, duration: 5.0, damage: 0, applyDetain: 6.0, applyStun: 6.0, applyRecon: 4.0, recoverableOrb: true, destructibleHp: 180 },

  // 16. TEJO
  tejo_c: { mechanic: 'seeker', color: 0xf59e0b, radius: 5.0, duration: 7.0, damage: 0, applyRecon: 4.5, applySuppress: 6.0, destructibleHp: 80 },
  tejo_q: { mechanic: 'shock_bolt', color: 0xfbbf24, damage: 25, radius: 4.0, duration: 1.0, speed: 28, bounces: 1, applyStun: 3.5 },
  tejo_e: { mechanic: 'barrage', color: 0xf97316, damage: 65, radius: 4.8, range: 24, duration: 2.0, multiShots: 2 },
  tejo_x: { mechanic: 'barrage', color: 0xea580c, damage: 150, radius: 6.2, range: 32, duration: 4.0, multiShots: 4 },

  // =========================================================================
  // 3. CONTROLLERS (7)
  // =========================================================================
  // 17. BRIMSTONE
  brimstone_c: { mechanic: 'stim_beacon', color: 0xf97316, radius: 5.0, duration: 12.0, stimAllies: true },
  brimstone_q: { mechanic: 'molotov', color: 0xea580c, radius: 4.5, duration: 7.0, damage: 60, bounces: 1 },
  brimstone_e: { mechanic: 'smoke', color: 0xfb923c, secondaryColor: 0x7c2d12, radius: 4.0, duration: 19.25 },
  brimstone_x: { mechanic: 'orbital_beam', color: 0xf97316, radius: 6.0, duration: 4.0, damage: 120 },

  // 18. OMEN
  omen_c: { mechanic: 'teleport', color: 0x6366f1, range: 15, duration: 1.0 },
  omen_q: { mechanic: 'wave_blind', color: 0x6366f1, radius: 4.2, range: 25, speed: 22, duration: 2.0, piercesWalls: true, applyNearsight: 2.0, applyDeafen: 2.0, applyBlind: 1.2 },
  omen_e: { mechanic: 'smoke', color: 0x4338ca, secondaryColor: 0x1e1b4b, radius: 4.0, duration: 15.0 },
  omen_x: { mechanic: 'teleport', color: 0x4f46e5, range: 60, duration: 3.5, applyRecon: 3.0 },

  // 19. VIPER (パッシブ: 毒素)
  viper_c: { mechanic: 'molotov', color: 0x22c55e, radius: 4.0, duration: 5.5, damage: 25, applyVulnerable: 4.0 },
  viper_q: { mechanic: 'smoke', color: 0x22c55e, secondaryColor: 0x14532d, radius: 4.0, duration: 13.0, applyDecay: 30 },
  viper_e: { mechanic: 'curtain_wall', color: 0x22c55e, secondaryColor: 0x14532d, wallWidth: 50.0, wallHeight: 5.0, duration: 13.0, damage: 15, applyDecay: 30 },
  viper_x: { mechanic: 'viper_pit', color: 0x16a34a, radius: 15.0, duration: 45.0, damage: 22, applyDecay: 99, applyNearsight: 4.0, applyRecon: 5.0 },

  // 20. ASTRA (パッシブ: アストラルフォーム)
  astra_c: { mechanic: 'vortex_pull', color: 0xc084fc, radius: 5.0, duration: 2.75, applyPull: true, applyVulnerable: 5.0 },
  astra_q: { mechanic: 'shock_bolt', color: 0xa855f7, damage: 0, radius: 5.0, duration: 1.0, speed: 34, applyStun: 3.5 },
  astra_e: { mechanic: 'smoke', color: 0x9333ea, secondaryColor: 0x3b0764, radius: 4.0, duration: 14.25 },
  astra_x: { mechanic: 'curtain_wall', color: 0xa855f7, secondaryColor: 0x4c1d95, wallWidth: 60.0, wallHeight: 6.0, duration: 21.0, damage: 0, blocksBullets: true },

  // 21. HARBOR (C=Cove 500HP shield smoke, Q=Storm Surge nearsight+slow, E=High Tide, X=Reckoning)
  harbor_c: { mechanic: 'smoke', color: 0x2dd4bf, secondaryColor: 0x115e59, radius: 4.0, duration: 15.0, blocksBullets: true, destructibleHp: 500 },
  harbor_q: { mechanic: 'slow_orb', color: 0x2dd4bf, radius: 4.0, duration: 3.0, slowFactor: 0.50, applyNearsight: 3.0 },
  harbor_e: { mechanic: 'curtain_wall', color: 0x14b8a6, secondaryColor: 0x0f766e, wallWidth: 40.0, wallHeight: 5.0, duration: 15.0, damage: 0, guided: true, slowFactor: 0.50 },
  harbor_x: { mechanic: 'barrage', color: 0x2dd4bf, damage: 10, radius: 6.5, range: 26, duration: 7.0, slowFactor: 0.50, applyNearsight: 3.0, applyStun: 3.2, multiShots: 3 },

  // 22. CLOVE
  clove_c: { mechanic: 'overheal', color: 0xf472b6, damage: 100, duration: 8.0, overheal: true, speed: 10 },
  clove_q: { mechanic: 'slow_orb', color: 0xe879f9, radius: 5.0, duration: 3.0, slowFactor: 0.72, applyDecay: 90 },
  clove_e: { mechanic: 'smoke', color: 0xf472b6, secondaryColor: 0x831843, radius: 4.0, duration: 13.5 },
  clove_x: { mechanic: 'self_revive', color: 0xf472b6, shieldAmount: 25, duration: 12.0 },

  // 23. MIKS
  miks_c: { mechanic: 'pulse_device', color: 0x34d399, secondaryColor: 0xfbbf24, radius: 5.0, duration: 7.0, applyStun: 2.6, damage: 35, destructibleHp: 60 },
  miks_q: { mechanic: 'stim_beacon', color: 0x10b981, radius: 14.0, duration: 10.0, stimAllies: true },
  miks_e: { mechanic: 'smoke', color: 0x34d399, secondaryColor: 0x064e3b, radius: 4.0, duration: 15.0 },
  miks_x: { mechanic: 'wave_blind', color: 0x10b981, radius: 8.0, speed: 24, duration: 5.0, piercesWalls: true, applyKnockback: 10, slowFactor: 0.50, applyStun: 2.5, applyDeafen: 5.0 },

  // =========================================================================
  // 4. SENTINELS (7)
  // =========================================================================
  // 24. SAGE
  sage_c: { mechanic: 'solid_wall', color: 0x5eead4, secondaryColor: 0x0f766e, wallWidth: 10.0, wallHeight: 3.0, duration: 40.0, destructibleHp: 800 },
  sage_q: { mechanic: 'slow_orb', color: 0x5eead4, radius: 5.0, duration: 7.0, slowFactor: 0.50 },
  sage_e: { mechanic: 'heal', color: 0x4ade80, damage: 100, duration: 5.0 },
  sage_x: { mechanic: 'resurrect', color: 0x34d399, shieldAmount: 0 },

  // 25. CYPHER
  cypher_c: { mechanic: 'trap_slow', color: 0x38bdf8, radius: 4.0, duration: 60.0, slowFactor: 0.50, damage: 10, applyRecon: 4.5, applyStun: 3.0, destructibleHp: 20 },
  cypher_q: { mechanic: 'smoke', color: 0x06b6d4, secondaryColor: 0x083344, radius: 3.0, duration: 7.0 },
  cypher_e: { mechanic: 'recon_dart', color: 0x38bdf8, radius: 24, duration: 5.0, speed: 36, applyRecon: 5.5, destructibleHp: 30 },
  cypher_x: { mechanic: 'recon_wave', color: 0x38bdf8, duration: 4.0, applyRecon: 4.0 },

  // 26. KILLJOY
  killjoy_c: { mechanic: 'molotov', color: 0xfacc15, radius: 4.5, duration: 4.0, damage: 45, destructibleHp: 20 },
  killjoy_q: { mechanic: 'trap_slow', color: 0xfacc15, radius: 4.8, duration: 4.0, slowFactor: 0.50, damage: 25, applyVulnerable: 4.0, destructibleHp: 50 },
  killjoy_e: { mechanic: 'turret', color: 0xfacc15, duration: 60.0, damage: 12, range: 28, destructibleHp: 100 },
  killjoy_x: { mechanic: 'trap_slow', color: 0xeab308, radius: 15.0, duration: 13.0, slowFactor: 0.15, applyDetain: 8.0, applyStun: 8.0, applySuppress: 8.0, applyRecon: 5.0, destructibleHp: 200 },

  // 27. CHAMBER
  chamber_c: { mechanic: 'trap_slow', color: 0xfbbf24, radius: 5.0, duration: 4.0, slowFactor: 0.50, applyRecon: 3.0, destructibleHp: 30 },
  chamber_q: { mechanic: 'golden_gun', color: 0xfbbf24, damage: 55, range: 70 },
  chamber_e: { mechanic: 'anchor_teleport', color: 0xf59e0b, range: 15, duration: 60.0, destructibleHp: 50 },
  chamber_x: { mechanic: 'golden_sniper', color: 0xfef08a, damage: 150, radius: 5.0, range: 85, multiShots: 5 },

  // 28. DEADLOCK (C=Barrier Mesh, Q=Sonic Sensor, E=GravNet, X=Annihilation)
  deadlock_c: { mechanic: 'x_barrier_mesh', color: 0x94a3b8, secondaryColor: 0x334155, wallWidth: 5.0, wallHeight: 3.3, duration: 30.0, destructibleHp: 570 },
  deadlock_q: { mechanic: 'trap_slow', color: 0x38bdf8, radius: 10.0, duration: 25.0, slowFactor: 0.50, applyStun: 3.5, applyRecon: 3.0, destructibleHp: 30 },
  deadlock_e: { mechanic: 'slow_orb', color: 0x94a3b8, radius: 5.0, duration: 6.0, slowFactor: 0.50, forceCrouch: true },
  deadlock_x: { mechanic: 'shock_bolt', color: 0x64748b, damage: 180, radius: 3.8, duration: 3.0, speed: 34, bounces: 1, applyPull: true, applyDetain: 3.0, destructibleHp: 600 },

  // 29. VYSE
  vyse_c: { mechanic: 'trap_slow', color: 0xa855f7, radius: 4.5, duration: 7.0, slowFactor: 0.50, damage: 25, destructibleHp: 40 },
  vyse_q: { mechanic: 'solid_wall', color: 0x9333ea, secondaryColor: 0x3b0764, wallWidth: 6.4, wallHeight: 3.2, duration: 8.0 },
  vyse_e: { mechanic: 'flash', color: 0xc084fc, radius: 26, speed: 28, piercesWalls: true, applyBlind: 2.25, destructibleHp: 20 },
  vyse_x: { mechanic: 'trap_slow', color: 0x7e22ce, radius: 15.0, duration: 8.0, slowFactor: 0.50, applyDisarm: 8.0, applyRecon: 4.0 },

  // 30. VETO
  veto_c: { mechanic: 'anchor_teleport', color: 0x38bdf8, range: 18, duration: 60.0 },
  veto_q: { mechanic: 'trap_slow', color: 0x64748b, radius: 5.0, duration: 4.0, slowFactor: 0.25, applyDetain: 4.0, applyDeafen: 4.0, applyDecay: 45, destructibleHp: 30 },
  veto_e: { mechanic: 'interceptor', color: 0x38bdf8, duration: 8.0, range: 8.0, destructibleHp: 80 },
  veto_x: { mechanic: 'evolution_ult', color: 0xfbbf24, duration: 15.0, abilityImmuneDuration: 15.0 },

  // =========================================================================
  // 5. CUSTOM PLAYABLE AGENTS (3 — ユリ / シンペイ / ウベ)
  // =========================================================================
  oishi_c: { mechanic: 'bug_trap', color: 0x38bdf8, radius: 4.5, duration: 28, slowFactor: 0.45, applyRecon: 2.5 },
  oishi_q: { mechanic: 'firewall_barrier', color: 0x22d3ee, secondaryColor: 0x0891b2, wallWidth: 7.4, wallHeight: 3.0, duration: 14 },
  oishi_e: { mechanic: 'system_recovery', color: 0x34d399, damage: 60, shieldAmount: 30 },
  oishi_x: { mechanic: 'happy_campus', color: 0x34d399, radius: 10.5, duration: 10 },

  ito_c: { mechanic: 'solution_pitch', color: 0xfef08a, radius: 22, speed: 24, applyBlind: 2.4 },
  ito_q: { mechanic: 'voice_sonar', color: 0x38bdf8, radius: 26, duration: 3.4, piercesWalls: true, applyRecon: 2.8 },
  ito_e: { mechanic: 'tailwind_cheer', color: 0x38bdf8, range: 14, duration: 9 },
  ito_x: { mechanic: 'live_broadcast', color: 0xf43f5e, radius: 13, duration: 10 },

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
