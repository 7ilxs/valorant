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
  // 1. DUELISTS (9) — Patch 13.11
  // =========================================================================
  // 1. JETT (パッシブ: ドリフト)
  jett_c: { mechanic: 'smoke', color: 0xf8fafc, secondaryColor: 0xe2e8f0, radius: 4.0, duration: 4.5, guided: true },
  jett_q: { mechanic: 'updraft', color: 0x7dd3fc, range: 5.0 },
  jett_e: { mechanic: 'dash', color: 0x38bdf8, speed: 24.5, duration: 0.26, range: 10.0 },
  jett_x: { mechanic: 'kunai_barrage', color: 0x38bdf8, damage: 50, range: 70, multiShots: 5 },

  // 2. RAZE
  raze_c: { mechanic: 'seeker', color: 0xf97316, radius: 4.0, duration: 5.0, damage: 80, bounces: 3, destructibleHp: 60 },
  raze_q: { mechanic: 'blast_pack', color: 0xf97316, damage: 50, radius: 4.8, duration: 5.0, applyKnockback: 11 },
  raze_e: { mechanic: 'cluster_grenade', color: 0xf97316, damage: 55, radius: 4.6, speed: 24, subBursts: 4, bounces: 2 },
  raze_x: { mechanic: 'rocket', color: 0xef4444, damage: 150, radius: 6.2, duration: 10.0, speed: 36, applyKnockback: 8 },

  // 3. PHOENIX (Patch 13.11: C=Blaze 8s, Q=Hot Hands 3.25s 60DPS, E=Curveball 0.6s->1.5s, X=Run it Back 10s 7pt)
  phoenix_c: { mechanic: 'curtain_wall', color: 0xef4444, secondaryColor: 0xf97316, wallWidth: 14.0, wallHeight: 3.1, duration: 8.0, damage: 30, guided: true, healsOwner: true, piercesWalls: true },
  phoenix_q: { mechanic: 'molotov', color: 0xef4444, radius: 4.5, duration: 3.25, damage: 60, bounces: 1, healsOwner: true },
  phoenix_e: { mechanic: 'flash', color: 0xef4444, radius: 24, speed: 24, duration: 0.6, applyBlind: 1.5, guided: false },
  phoenix_x: { mechanic: 'return_ult', color: 0xf97316, duration: 10.0, returnMarkerDuration: 10.0 },

  // 4. REYNA (パッシブ: ソウルハーベスト / Q・Eチャージ共有)
  reyna_c: { mechanic: 'flash', color: 0xa855f7, radius: 28, speed: 14, duration: 2.0, piercesWalls: true, applyNearsight: 2.0, destructibleHp: 80 },
  reyna_q: { mechanic: 'overheal', color: 0xc084fc, damage: 100, duration: 2.0, overheal: true },
  reyna_e: { mechanic: 'dash', color: 0xa855f7, speed: 18, duration: 2.0, invulnDuration: 2.0 },
  reyna_x: { mechanic: 'overclock', color: 0xc026d3, duration: 30.0 },

  // 5. YORU (Patch 13.11: C=Fakeout 200, Q=Blindside 1 charge 1.75s, E=Gatecrash 20s, X=Dimensional Drift 10s 8pt)
  yoru_c: { mechanic: 'seeker', color: 0x6366f1, radius: 4.5, duration: 10.0, damage: 0, applyBlind: 1.75, destructibleHp: 120 },
  yoru_q: { mechanic: 'flash', color: 0x3b82f6, radius: 26, speed: 26, duration: 0.6, bounces: 1, applyBlind: 1.75 },
  yoru_e: { mechanic: 'anchor_teleport', color: 0x3b82f6, range: 26, duration: 20.0, destructibleHp: 60 },
  yoru_x: { mechanic: 'overclock', color: 0x4f46e5, duration: 10.0, invulnDuration: 10.0 },

  // 6. NEON (Patch 13.11: C=Fast Lane 4s+2s, Q=Relay Bolt 1.1s->2.5s stun, E=High Gear 16s gauge, X=Overdrive 10s 8pt)
  neon_c: { mechanic: 'curtain_wall', color: 0x38bdf8, secondaryColor: 0x0284c7, wallWidth: 20.0, wallHeight: 4.0, duration: 6.0, damage: 30, twinWall: true },
  neon_q: { mechanic: 'shock_bolt', color: 0x60a5fa, damage: 0, radius: 4.8, duration: 1.1, speed: 34, bounces: 1, bounceDetonate: true, applyStun: 2.5 },
  neon_e: { mechanic: 'sprint', color: 0x38bdf8, speed: 12, duration: 16.0 },
  neon_x: { mechanic: 'lightning_beam', color: 0x38bdf8, damage: 18, range: 45, duration: 10.0 },

  // 7. ISO (Patch 13.11: C=Double Tap 200, Q=Contingency, E=Undercut 1 charge 2-kill, X=Kill Contract 15s 7pt)
  iso_c: { mechanic: 'shield_buff', color: 0xa855f7, secondaryColor: 0xc084fc, shieldAmount: 0, duration: 12.0, hitsNullifyShield: true },
  iso_q: { mechanic: 'moving_wall', color: 0x8b5cf6, secondaryColor: 0x4c1d95, wallWidth: 5.4, wallHeight: 3.1, duration: 5.5, speed: 5.8, blocksBullets: true },
  iso_e: { mechanic: 'wave_blind', color: 0xa855f7, secondaryColor: 0x7e22ce, radius: 3.8, speed: 26, duration: 1.6, piercesWalls: true, applyVulnerable: 4.0 },
  iso_x: { mechanic: 'overclock', color: 0x7c3aed, secondaryColor: 0xc4b5fd, duration: 15.0, isoDuelContract: true },

  // 8. WAYLAY (Patch 13.11: C=Saturate 3s Hinder, Q=Lightspeed 1 charge double dash, E=Refract 9s, X=Convergent Paths 6s Hinder + 10% speed)
  waylay_c: { mechanic: 'shock_bolt', color: 0xfbbf24, secondaryColor: 0xfef3c7, damage: 0, radius: 5.2, duration: 3.0, speed: 26, bounces: 1, applyHinder: 3.0 },
  waylay_q: { mechanic: 'double_dash', color: 0xfde047, secondaryColor: 0xfffbeb, speed: 22, duration: 0.22 },
  waylay_e: { mechanic: 'anchor_teleport', color: 0xf59e0b, secondaryColor: 0xfef08a, range: 0, duration: 9.0, invulnDuration: 0.55 },
  waylay_x: { mechanic: 'barrage', color: 0xfbbf24, secondaryColor: 0xfef9c3, damage: 0, radius: 6.75, range: 36, applyHinder: 6.0, duration: 6.0 },

  // 9. HUSH (Patch 13.11: Passive Telekinesis 30s CD, C=Flow anchor leap, Q=Flashbulb 2.5s flight 1.5s pink flash, E=Displacement 0dmg pull+collision stun, X=Suspension 6s/50m orb -> 4s 0dmg Levitate/Suspend)
  hush_c: { mechanic: 'anchor_teleport', color: 0xf472b6, range: 16, duration: 0.36 },
  hush_q: { mechanic: 'flash', color: 0xec4899, radius: 26, speed: 21, duration: 2.5, bounces: 1, guided: true, applyBlind: 1.5 },
  hush_e: { mechanic: 'vortex_pull', color: 0xec4899, radius: 5.8, duration: 2.5, speed: 21, bounces: 1, guided: true, applyPull: true, applyStun: 2.5, damage: 0 },
  hush_x: { mechanic: 'levitate_vortex', color: 0xf472b6, radius: 7.5, duration: 6.0, speed: 14, guided: true, damage: 0, applyLevitate: 4.0, applyDetain: 4.0 },

  // =========================================================================
  // 2. INITIATORS (7) — Patch 13.11
  // =========================================================================
  // 10. SOVA (E=50s CD)
  sova_c: { mechanic: 'seeker', color: 0x38bdf8, radius: 4.0, duration: 7.0, damage: 0, applyRecon: 5.0, destructibleHp: 100 },
  sova_q: { mechanic: 'shock_bolt', color: 0x38bdf8, damage: 75, radius: 4.0, speed: 38, bounces: 2 },
  sova_e: { mechanic: 'recon_dart', color: 0x60a5fa, radius: 20, duration: 4.0, speed: 34, bounces: 2, applyRecon: 4.0, destructibleHp: 20 },
  sova_x: { mechanic: 'wall_beam', color: 0x38bdf8, damage: 80, range: 66, duration: 6.0, piercesWalls: true, applyRecon: 4.5, multiShots: 3 },

  // 11. BREACH (Q=2.25s flash, E=2.5s stun 50s CD, X=4s stun 18m wide 9pt)
  breach_c: { mechanic: 'wall_beam', color: 0xf59e0b, damage: 60, radius: 3.0, range: 18, piercesWalls: true, subBursts: 3 },
  breach_q: { mechanic: 'flash', color: 0xf97316, radius: 28, speed: 38, duration: 0.5, piercesWalls: true, applyBlind: 2.25 },
  breach_e: { mechanic: 'wave_blind', color: 0xd97706, radius: 6.0, speed: 30, duration: 1.1, piercesWalls: true, applyStun: 2.5 },
  breach_x: { mechanic: 'barrage', color: 0xf59e0b, damage: 0, radius: 9.0, range: 35, applyStun: 4.0, applyKnockback: 9 },

  // 12. SKYE (Q=6s tiger 30dmg + 4s stun, E=1 charge 50s CD)
  skye_c: { mechanic: 'heal', color: 0x4ade80, damage: 100, radius: 15.0, alliesOnlyHeal: true },
  skye_q: { mechanic: 'seeker', color: 0x22c55e, radius: 3.8, duration: 6.0, damage: 30, applyStun: 4.0, destructibleHp: 100 },
  skye_e: { mechanic: 'flash', color: 0x22c55e, radius: 26, speed: 22, duration: 2.5, guided: true, applyBlind: 2.25, applyRecon: 2.0, destructibleHp: 60 },
  skye_x: { mechanic: 'seeker', color: 0x4ade80, radius: 4.2, duration: 15.0, damage: 0, seekerCount: 3, applyNearsight: 3.5, applyBlind: 1.2, applyRecon: 4.5, destructibleHp: 150 },

  // 13. KAY/O (C=4s, E=50s CD)
  kayo_c: { mechanic: 'molotov', color: 0x38bdf8, radius: 4.0, duration: 4.0, damage: 60, subBursts: 4 },
  kayo_q: { mechanic: 'flash', color: 0x7dd3fc, radius: 26, speed: 26, duration: 1.6, bounces: 1, applyBlind: 2.0 },
  kayo_e: { mechanic: 'suppress_blade', color: 0x38bdf8, radius: 15.0, duration: 8.0, speed: 34, piercesWalls: true, applySuppress: 8.0, applyRecon: 4.0, destructibleHp: 20 },
  kayo_x: { mechanic: 'overclock', color: 0x0ea5e9, radius: 20.0, duration: 12.0, applySuppress: 4.0, kayoCommand: true, shieldAmount: 25 },

  // 14. FADE (C=2.75s nearsight, E=50s CD)
  fade_c: { mechanic: 'seeker', color: 0x9333ea, radius: 3.8, duration: 2.5, damage: 0, guided: true, applyNearsight: 2.75, applyBlind: 1.0, applyRecon: 3.0, destructibleHp: 60 },
  fade_q: { mechanic: 'trap_slow', color: 0x7e22ce, radius: 5.0, duration: 4.5, slowFactor: 0.28, applyDecay: 75, applyDeafen: 4.5 },
  fade_e: { mechanic: 'recon_dart', color: 0xa855f7, radius: 22, duration: 2.0, speed: 28, applyRecon: 5.5, destructibleHp: 20 },
  fade_x: { mechanic: 'wave_blind', color: 0x7e22ce, radius: 8.5, speed: 24, duration: 12.0, piercesWalls: true, applyDecay: 75, applyDeafen: 12.0, applyRecon: 12.0 },

  // 15. GEKKO (パッシブ: クリーチャー回収 / X=6s drive -> 6s detain)
  gekko_c: { mechanic: 'molotov', color: 0xa3e635, secondaryColor: 0x65a30d, radius: 5.0, duration: 3.0, damage: 150 },
  gekko_q: { mechanic: 'seeker', color: 0x84cc16, secondaryColor: 0xfacc15, radius: 3.8, duration: 5.0, damage: 0, applyStun: 2.5, recoverableOrb: true, destructibleHp: 80 },
  gekko_e: { mechanic: 'flash', color: 0x38bdf8, secondaryColor: 0xbae6fd, radius: 28, duration: 2.0, speed: 24, applyBlind: 2.0, recoverableOrb: true, destructibleHp: 40 },
  gekko_x: { mechanic: 'seeker', color: 0xf43f5e, secondaryColor: 0xfb7185, radius: 5.0, duration: 6.0, damage: 0, applyDetain: 6.0, applyStun: 6.0, applyRecon: 4.0, recoverableOrb: true, destructibleHp: 180 },

  // 16. TEJO (C=6s drone 16m 8s suppress, Q=20-35dmg 2.5s stun, E=45m AR map 3x65dmg, X=wave 60dmg)
  tejo_c: { mechanic: 'seeker', color: 0xf59e0b, radius: 16.0, duration: 6.0, damage: 0, applyRecon: 6.0, applySuppress: 8.0, destructibleHp: 80 },
  tejo_q: { mechanic: 'shock_bolt', color: 0xfbbf24, damage: 35, radius: 4.4, duration: 0.8, speed: 28, bounces: 1, applyStun: 2.5 },
  tejo_e: { mechanic: 'barrage', color: 0xf97316, damage: 65, radius: 4.5, range: 45, duration: 2.0, multiShots: 3 },
  tejo_x: { mechanic: 'barrage', color: 0xea580c, damage: 60, radius: 5.8, range: 48, duration: 4.0, multiShots: 6 },

  // =========================================================================
  // 3. CONTROLLERS (7) — Patch 13.11
  // =========================================================================
  // 17. BRIMSTONE (Q=8s, E=19.25s)
  brimstone_c: { mechanic: 'stim_beacon', color: 0xf97316, radius: 5.0, duration: 12.0, stimAllies: true },
  brimstone_q: { mechanic: 'molotov', color: 0xea580c, radius: 4.5, duration: 8.0, damage: 60, bounces: 1 },
  brimstone_e: { mechanic: 'smoke', color: 0x475569, secondaryColor: 0x1e293b, radius: 4.0, duration: 19.25 },
  brimstone_x: { mechanic: 'orbital_beam', color: 0xf97316, radius: 6.0, duration: 3.5, damage: 120 },

  // 18. OMEN (E=40s CD)
  omen_c: { mechanic: 'teleport', color: 0x6366f1, range: 15, duration: 1.0 },
  omen_q: { mechanic: 'wave_blind', color: 0x6366f1, radius: 4.2, range: 25, speed: 22, duration: 2.0, piercesWalls: true, applyNearsight: 2.0, applyDeafen: 2.0, applyBlind: 1.0 },
  omen_e: { mechanic: 'smoke', color: 0x4338ca, secondaryColor: 0x1e1b4b, radius: 4.0, duration: 15.0 },
  omen_x: { mechanic: 'teleport', color: 0x4f46e5, range: 60, duration: 4.0, applyRecon: 3.0 },

  // 19. VIPER (C=6.5s, Q/E=15s solo fuel)
  viper_c: { mechanic: 'molotov', color: 0x22c55e, radius: 4.0, duration: 6.5, damage: 25, applyVulnerable: 4.0 },
  viper_q: { mechanic: 'smoke', color: 0x22c55e, secondaryColor: 0x14532d, radius: 4.0, duration: 15.0, applyDecay: 30 },
  viper_e: { mechanic: 'curtain_wall', color: 0x22c55e, secondaryColor: 0x14532d, wallWidth: 50.0, wallHeight: 5.0, duration: 15.0, damage: 15, applyDecay: 30 },
  viper_x: { mechanic: 'viper_pit', color: 0x16a34a, radius: 15.0, duration: 45.0, damage: 22, applyDecay: 99, applyNearsight: 4.0, applyRecon: 5.0 },

  // 20. ASTRA (Q=2.5s stun, E=14.25s)
  astra_c: { mechanic: 'vortex_pull', color: 0xc084fc, radius: 5.0, duration: 2.75, applyPull: true, applyVulnerable: 5.0 },
  astra_q: { mechanic: 'shock_bolt', color: 0xa855f7, damage: 0, radius: 5.0, duration: 1.25, speed: 34, applyStun: 2.5 },
  astra_e: { mechanic: 'smoke', color: 0x9333ea, secondaryColor: 0x3b0764, radius: 4.0, duration: 14.25 },
  astra_x: { mechanic: 'curtain_wall', color: 0xa855f7, secondaryColor: 0x4c1d95, wallWidth: 60.0, wallHeight: 6.0, duration: 21.0, damage: 0, blocksBullets: true },

  // 21. HARBOR REWORK (Patch 13.11: C=Storm Surge 0.6s nearsight+2s slow, Q=High Tide 15s steerable water wall, E=Cove signature 40s 15s smoke + recast bulletproof shield, X=Reckoning advancing wave nearsight+2s slow)
  harbor_c: { mechanic: 'slow_orb', color: 0x0ea5e9, secondaryColor: 0x2dd4bf, radius: 4.5, duration: 2.0, slowFactor: 0.50, applyNearsight: 2.5 },
  harbor_q: { mechanic: 'curtain_wall', color: 0x0284c7, secondaryColor: 0x2dd4bf, wallWidth: 40.0, wallHeight: 5.0, duration: 15.0, damage: 0, guided: true, slowFactor: 0.50 },
  harbor_e: { mechanic: 'smoke', color: 0x0ea5e9, secondaryColor: 0x0c4a6e, radius: 4.0, duration: 15.0, blocksBullets: true, destructibleHp: 500 },
  harbor_x: { mechanic: 'barrage', color: 0x0ea5e9, secondaryColor: 0x7dd3fc, damage: 0, radius: 6.5, range: 28, duration: 7.0, slowFactor: 0.50, applyNearsight: 2.5, multiShots: 3 },

  // 22. CLOVE (C=+50 overheal 9s, Q=4m 5s decay, E=40s CD, X=10s revive window)
  clove_c: { mechanic: 'overheal', color: 0xf472b6, secondaryColor: 0xd946ef, damage: 50, duration: 9.0, overheal: true, speed: 10 },
  clove_q: { mechanic: 'slow_orb', color: 0xe879f9, secondaryColor: 0xa21caf, radius: 4.0, duration: 5.0, slowFactor: 0.85, applyDecay: 90 },
  clove_e: { mechanic: 'smoke', color: 0xec4899, secondaryColor: 0x831843, radius: 4.0, duration: 13.5 },
  clove_x: { mechanic: 'self_revive', color: 0xf472b6, secondaryColor: 0xe879f9, shieldAmount: 0, duration: 10.0 },

  // 23. MIKS (C=M-Pulse 3 pulses stun/heal toggle, Q=Harmonize 8s stim, E=Waveform 40s CD, X=Bassquake knockback+deafen+slow NO accuracy/vision stun)
  miks_c: { mechanic: 'pulse_device', color: 0xf97316, secondaryColor: 0x34d399, radius: 5.0, duration: 7.0, applyStun: 2.2, damage: 20, destructibleHp: 60 },
  miks_q: { mechanic: 'stim_beacon', color: 0x10b981, secondaryColor: 0x8b5cf6, radius: 14.0, duration: 8.0, stimAllies: true },
  miks_e: { mechanic: 'smoke', color: 0x6d28d9, secondaryColor: 0x10b981, radius: 4.0, duration: 15.0 },
  miks_x: { mechanic: 'wave_blind', color: 0x8b5cf6, secondaryColor: 0x34d399, radius: 8.5, speed: 24, duration: 5.0, piercesWalls: true, applyKnockback: 11, slowFactor: 0.50, applyDeafen: 5.0 },

  // =========================================================================
  // 4. SENTINELS (7) — Patch 13.11
  // =========================================================================
  // 24. SAGE
  sage_c: { mechanic: 'solid_wall', color: 0x7dd3fc, secondaryColor: 0x0284c7, wallWidth: 10.0, wallHeight: 3.0, duration: 40.0, destructibleHp: 800 },
  sage_q: { mechanic: 'slow_orb', color: 0x7dd3fc, secondaryColor: 0xe0f2fe, radius: 5.0, duration: 7.0, slowFactor: 0.50 },
  sage_e: { mechanic: 'heal', color: 0x4ade80, secondaryColor: 0x67e8f9, damage: 100, duration: 5.0 },
  sage_x: { mechanic: 'resurrect', color: 0x38bdf8, secondaryColor: 0xbae6fd, shieldAmount: 0 },

  // 25. CYPHER (C=0.7s stun/tether, X=7pt)
  cypher_c: { mechanic: 'trap_slow', color: 0xef4444, secondaryColor: 0x991b1b, radius: 4.0, duration: 60.0, slowFactor: 0.45, damage: 5, applyRecon: 4.5, applyStun: 0.7, destructibleHp: 20 },
  cypher_q: { mechanic: 'smoke', color: 0xf8fafc, secondaryColor: 0xbae6fd, radius: 3.0, duration: 7.0 },
  cypher_e: { mechanic: 'recon_dart', color: 0x38bdf8, secondaryColor: 0xfacc15, radius: 24, duration: 5.0, speed: 36, applyRecon: 5.5, destructibleHp: 30 },
  cypher_x: { mechanic: 'recon_wave', color: 0x38bdf8, secondaryColor: 0xfacc15, duration: 4.0, applyRecon: 4.0 },

  // 26. KILLJOY (C=5s DoT)
  killjoy_c: { mechanic: 'molotov', color: 0xef4444, secondaryColor: 0xf97316, radius: 4.5, duration: 5.0, damage: 45, destructibleHp: 20 },
  killjoy_q: { mechanic: 'trap_slow', color: 0xfacc15, secondaryColor: 0xa855f7, radius: 4.8, duration: 4.0, slowFactor: 0.50, damage: 25, applyVulnerable: 4.0, destructibleHp: 50 },
  killjoy_e: { mechanic: 'turret', color: 0xfacc15, secondaryColor: 0x18181b, duration: 60.0, damage: 12, range: 28, destructibleHp: 100 },
  killjoy_x: { mechanic: 'trap_slow', color: 0xeab308, secondaryColor: 0xfef08a, radius: 15.0, duration: 13.0, slowFactor: 0.15, applyDetain: 8.0, applyStun: 8.0, applySuppress: 8.0, applyRecon: 5.0, destructibleHp: 200 },

  // 27. CHAMBER
  chamber_c: { mechanic: 'trap_slow', color: 0xfbbf24, secondaryColor: 0x38bdf8, radius: 5.0, duration: 4.0, slowFactor: 0.50, applyRecon: 3.0, destructibleHp: 30 },
  chamber_q: { mechanic: 'golden_gun', color: 0xfbbf24, secondaryColor: 0xa855f7, damage: 55, range: 70 },
  chamber_e: { mechanic: 'anchor_teleport', color: 0xf59e0b, secondaryColor: 0x60a5fa, range: 15, duration: 60.0, destructibleHp: 50 },
  chamber_x: { mechanic: 'golden_sniper', color: 0xfef08a, secondaryColor: 0xa855f7, damage: 150, radius: 5.0, range: 85, multiShots: 5 },

  // 28. DEADLOCK (Patch 13.11: C=GravNet 200, Q=Sonic Sensor, E=Barrier Mesh signature free, X=Annihilation 8pt)
  deadlock_c: { mechanic: 'slow_orb', color: 0x93c5fd, secondaryColor: 0xe0f2fe, radius: 5.0, duration: 6.0, slowFactor: 0.50, forceCrouch: true },
  deadlock_q: { mechanic: 'trap_slow', color: 0x38bdf8, secondaryColor: 0xbae6fd, radius: 10.0, duration: 25.0, slowFactor: 0.50, applyStun: 3.5, applyRecon: 3.0, destructibleHp: 30 },
  deadlock_e: { mechanic: 'x_barrier_mesh', color: 0x60a5fa, secondaryColor: 0x1d4ed8, wallWidth: 5.0, wallHeight: 3.3, duration: 30.0, destructibleHp: 570 },
  deadlock_x: { mechanic: 'shock_bolt', color: 0x94a3b8, secondaryColor: 0x67e8f9, damage: 180, radius: 3.8, duration: 3.0, speed: 34, bounces: 1, applyPull: true, applyDetain: 3.0, destructibleHp: 600 },

  // 29. VYSE (C=6s, Q=6s, E=2.0s flash, X=28m 8s primary jam)
  vyse_c: { mechanic: 'trap_slow', color: 0xa855f7, secondaryColor: 0xcbd5e1, radius: 4.5, duration: 6.0, slowFactor: 0.50, damage: 25, destructibleHp: 40 },
  vyse_q: { mechanic: 'solid_wall', color: 0x9333ea, secondaryColor: 0x94a3b8, wallWidth: 6.4, wallHeight: 3.2, duration: 6.0 },
  vyse_e: { mechanic: 'flash', color: 0xa855f7, secondaryColor: 0xf3e8ff, radius: 26, speed: 28, piercesWalls: true, applyBlind: 2.0, destructibleHp: 20 },
  vyse_x: { mechanic: 'trap_slow', color: 0x7e22ce, secondaryColor: 0xcbd5e1, radius: 28.0, duration: 8.0, slowFactor: 0.75, applyDisarm: 8.0, applyRecon: 4.0 },

  // 30. VETO (C=30m TP, Q=Chokehold, E=Interceptor 9s active 20s recall, X=Evolution full-round mutation until death)
  veto_c: { mechanic: 'anchor_teleport', color: 0x9333ea, secondaryColor: 0xec4899, range: 30, duration: 90.0 },
  veto_q: { mechanic: 'trap_slow', color: 0x6b21a8, secondaryColor: 0x1e1b4b, radius: 5.0, duration: 4.0, slowFactor: 0.25, applyDetain: 4.0, applyDeafen: 4.0, applyDecay: 45, destructibleHp: 30 },
  veto_e: { mechanic: 'interceptor', color: 0xa855f7, secondaryColor: 0xf472b6, duration: 9.0, range: 8.0, destructibleHp: 80 },
  veto_x: { mechanic: 'evolution_ult', color: 0x7e22ce, secondaryColor: 0xc084fc, duration: 100.0, abilityImmuneDuration: 100.0 },

  // =========================================================================
  // 5. CUSTOM PLAYABLE AGENTS (3 — ユリ / シンペイ / ウベ)
  // =========================================================================
  oishi_c: { mechanic: 'bug_trap', color: 0x22d3ee, secondaryColor: 0x0891b2, radius: 4.8, duration: 40, damage: 25, slowFactor: 0.45, applyRecon: 3.0, applyVulnerable: 3.0 },
  oishi_q: { mechanic: 'firewall_barrier', color: 0x22d3ee, secondaryColor: 0x06b6d4, wallWidth: 7.6, wallHeight: 3.1, duration: 15 },
  oishi_e: { mechanic: 'system_recovery', color: 0x34d399, secondaryColor: 0x6ee7b7, damage: 70, shieldAmount: 30, range: 24 },
  oishi_x: { mechanic: 'happy_campus', color: 0x34d399, secondaryColor: 0x22d3ee, radius: 12.0, duration: 12 },

  ito_c: { mechanic: 'solution_pitch', color: 0xfef08a, secondaryColor: 0x38bdf8, radius: 24, speed: 26, applyBlind: 2.4 },
  ito_q: { mechanic: 'voice_sonar', color: 0x38bdf8, secondaryColor: 0x7dd3fc, radius: 30, duration: 4.2, piercesWalls: true, applyRecon: 3.0 },
  ito_e: { mechanic: 'tailwind_cheer', color: 0x38bdf8, secondaryColor: 0xe0f2fe, range: 16, duration: 10 },
  ito_x: { mechanic: 'live_broadcast', color: 0xf43f5e, secondaryColor: 0xfbbf24, radius: 15, duration: 11, applyRecon: 2.5 },

  ube_c: { mechanic: 'wide_block', color: 0x6366f1, secondaryColor: 0x38bdf8, wallWidth: 9.6, wallHeight: 3.4, duration: 16 },
  ube_q: { mechanic: 'intimidating_smile', color: 0xf472b6, secondaryColor: 0x818cf8, radius: 5.8, speed: 25, damage: 25, duration: 5.0 },
  ube_e: { mechanic: 'horizon_smoke', color: 0x6366f1, secondaryColor: 0x1e1b4b, radius: 3.0, duration: 12.0 },
  ube_x: { mechanic: 'absolute_tpose', color: 0x4f46e5, secondaryColor: 0xa5b4fc, radius: 10.5, duration: 12 },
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
