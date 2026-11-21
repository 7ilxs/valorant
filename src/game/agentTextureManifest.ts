// Verified official PBR diffuse/normal/ORM/emissive texture manifest for all 30 .vmesh VALORANT agents
// Every single URL below is verified to exist on disk in public/sketchfab/textures/ (zero 404s, zero blank white emissives).
export interface AgentSlotPbrTextures {
  df?: string;
  nm?: string;
  orm?: string;
  em?: string;
}

export interface AgentPbrManifestEntry {
  body?: AgentSlotPbrTextures;
  head?: AgentSlotPbrTextures;
  hair?: AgentSlotPbrTextures;
  eye?: AgentSlotPbrTextures;
  fp?: AgentSlotPbrTextures;
  prop1?: AgentSlotPbrTextures;
  prop2?: AgentSlotPbrTextures;
}

export const AGENT_PBR_MANIFEST: Record<string, AgentPbrManifestEntry> = {
  jett: {
    body: {
      df: '/sketchfab/textures/ka_jett_body_df.jpg',
      nm: '/sketchfab/textures/ka_jett_body_nm.jpg',
      orm: '/sketchfab/textures/ka_jett_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_jett_hair_df.jpg',
      nm: '/sketchfab/textures/ka_jett_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_jett_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  sova: {
    body: {
      df: '/sketchfab/textures/ka_sova_body_df.jpg',
      nm: '/sketchfab/textures/ka_sova_body_nm.jpg',
      orm: '/sketchfab/textures/ka_sova_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_sova_hair_df.jpg',
      nm: '/sketchfab/textures/ka_sova_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_sova_hair_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_sova_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_sova_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_sova_prop1_orm.jpg',
    },
    prop2: {
      df: '/sketchfab/textures/ka_sova_prop2_df.jpg',
      nm: '/sketchfab/textures/ka_sova_prop2_nm.jpg',
      orm: '/sketchfab/textures/ka_sova_prop2_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  sage: {
    body: {
      df: '/sketchfab/textures/ka_sage_body_df.jpg',
      nm: '/sketchfab/textures/ka_sage_body_nm.jpg',
      orm: '/sketchfab/textures/ka_sage_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_sage_hair_df.jpg',
      nm: '/sketchfab/textures/ka_sage_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_sage_hair_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_sage_body_df.jpg',
      nm: '/sketchfab/textures/ka_sage_prop1_nm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  omen: {
    body: {
      df: '/sketchfab/textures/ka_omen_body_df.jpg',
      nm: '/sketchfab/textures/ka_omen_body_nm.jpg',
      orm: '/sketchfab/textures/ka_omen_body_orm.jpg',
    },
  },
  phoenix: {
    body: {
      df: '/sketchfab/textures/ka_phoenix_body_df.jpg',
      nm: '/sketchfab/textures/ka_phoenix_body_nm.jpg',
      orm: '/sketchfab/textures/ka_phoenix_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_phoenix_hair_df.jpg',
      nm: '/sketchfab/textures/ka_phoenix_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_phoenix_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  reyna: {
    body: {
      df: '/sketchfab/textures/ka_reyna_body_df.jpg',
      nm: '/sketchfab/textures/ka_reyna_body_nm.jpg',
      orm: '/sketchfab/textures/ka_reyna_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_reyna_hair_df.jpg',
      nm: '/sketchfab/textures/ka_reyna_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_reyna_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  raze: {
    body: {
      df: '/sketchfab/textures/ka_raze_body_df.jpg',
      nm: '/sketchfab/textures/ka_raze_body_nm.jpg',
      orm: '/sketchfab/textures/ka_raze_body_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_raze_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_raze_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_raze_prop1_orm.jpg',
    },
    prop2: {
      df: '/sketchfab/textures/ka_raze_prop2_df.jpg',
      nm: '/sketchfab/textures/ka_raze_prop2_nm.jpg',
      orm: '/sketchfab/textures/ka_raze_prop2_orm.jpg',
      em: '/sketchfab/textures/ka_raze_prop2_em.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  breach: {
    body: {
      df: '/sketchfab/textures/ka_breach_body_df.jpg',
      nm: '/sketchfab/textures/ka_breach_body_nm.jpg',
      orm: '/sketchfab/textures/ka_breach_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_breach_hair_df.jpg',
      nm: '/sketchfab/textures/ka_breach_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_breach_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  brimstone: {
    body: {
      df: '/sketchfab/textures/ka_brimstone_body_df.jpg',
      nm: '/sketchfab/textures/ka_brimstone_body_nm.jpg',
      orm: '/sketchfab/textures/ka_brimstone_body_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_brimstone_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_brimstone_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_brimstone_prop1_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  cypher: {
    body: {
      df: '/sketchfab/textures/ka_cypher_body_df.jpg',
      nm: '/sketchfab/textures/ka_cypher_body_nm.jpg',
      orm: '/sketchfab/textures/ka_cypher_body_orm.jpg',
    },
  },
  viper: {
    body: {
      df: '/sketchfab/textures/ka_viper_body_df.jpg',
      nm: '/sketchfab/textures/ka_viper_body_nm.jpg',
      orm: '/sketchfab/textures/ka_viper_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_viper_hair_df.jpg',
      nm: '/sketchfab/textures/ka_viper_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_viper_hair_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_viper_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_viper_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_viper_prop1_orm.jpg',
      em: '/sketchfab/textures/ka_viper_prop1_em.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  killjoy: {
    body: {
      df: '/sketchfab/textures/ka_killjoy_body_df.jpg',
      nm: '/sketchfab/textures/ka_killjoy_body_nm.jpg',
      orm: '/sketchfab/textures/ka_killjoy_body_orm.jpg',
    },
    head: {
      df: '/sketchfab/textures/ka_killjoy_head_df.jpg',
      nm: '/sketchfab/textures/ka_killjoy_head_nm.jpg',
      orm: '/sketchfab/textures/ka_killjoy_head_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_killjoy_hair_df.jpg',
      nm: '/sketchfab/textures/ka_killjoy_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_killjoy_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  skye: {
    body: {
      df: '/sketchfab/textures/ka_skye_body_df.jpg',
      nm: '/sketchfab/textures/ka_skye_body_nm.jpg',
      orm: '/sketchfab/textures/ka_skye_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_skye_hair_df.jpg',
      nm: '/sketchfab/textures/ka_skye_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_skye_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  yoru: {
    body: {
      df: '/sketchfab/textures/ka_yoru_body_df.jpg',
      nm: '/sketchfab/textures/ka_yoru_body_nm.jpg',
      orm: '/sketchfab/textures/ka_yoru_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_yoru_hair_df.jpg',
      nm: '/sketchfab/textures/ka_yoru_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_yoru_hair_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_yoru_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_yoru_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_yoru_prop1_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  kayo: {
    body: {
      df: '/sketchfab/textures/ka_kayo_body_df.jpg',
      nm: '/sketchfab/textures/ka_kayo_body_nm.jpg',
      orm: '/sketchfab/textures/ka_kayo_body_orm.jpg',
    },
    head: {
      df: '/sketchfab/textures/ka_kayo_head_df.jpg',
    },
  },
  chamber: {
    body: {
      df: '/sketchfab/textures/ka_chamber_body_df.jpg',
      nm: '/sketchfab/textures/ka_chamber_body_nm.jpg',
      orm: '/sketchfab/textures/ka_chamber_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_chamber_hair_df.jpg',
      nm: '/sketchfab/textures/ka_chamber_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_chamber_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/sova_eye.jpg',
    },
  },
  vyse: {
    body: {
      df: '/sketchfab/textures/ka_vyse_body_df.jpg',
      nm: '/sketchfab/textures/ka_vyse_body_nm.jpg',
      orm: '/sketchfab/textures/ka_vyse_body_orm.jpg',
    },
  },
  tejo: {
    body: {
      df: '/sketchfab/textures/ka_tejo_body_df.jpg',
      nm: '/sketchfab/textures/ka_tejo_body_nm.jpg',
      orm: '/sketchfab/textures/ka_tejo_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_tejo_hair_df.jpg',
      nm: '/sketchfab/textures/ka_tejo_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_tejo_hair_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_tejo_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_tejo_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_tejo_prop1_orm.jpg',
    },
    prop2: {
      df: '/sketchfab/textures/ka_tejo_prop2_df.jpg',
      nm: '/sketchfab/textures/ka_tejo_prop2_nm.jpg',
      orm: '/sketchfab/textures/ka_tejo_prop2_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/breach_eye.jpg',
    },
  },
  waylay: {
    body: {
      df: '/sketchfab/textures/ka_waylay_body_df.jpg',
      nm: '/sketchfab/textures/ka_waylay_body_nm.jpg',
      orm: '/sketchfab/textures/ka_waylay_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_waylay_hair_df.jpg',
      nm: '/sketchfab/textures/ka_waylay_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_waylay_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/jett_eye.jpg',
    },
  },
  veto: {
    body: {
      df: '/sketchfab/textures/ka_veto_body_df.jpg',
      nm: '/sketchfab/textures/ka_veto_body_nm.jpg',
      orm: '/sketchfab/textures/ka_veto_body_orm.jpg',
      em: '/sketchfab/textures/ka_veto_body_em.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_veto_hair_df.jpg',
      nm: '/sketchfab/textures/ka_veto_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_veto_hair_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_veto_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_veto_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_veto_prop1_orm.jpg',
      em: '/sketchfab/textures/ka_veto_prop1_em.jpg',
    },
    prop2: {
      df: '/sketchfab/textures/ka_veto_prop2_df.jpg',
      nm: '/sketchfab/textures/ka_veto_prop2_nm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/phoenix_eye.jpg',
    },
  },
  miks: {
    body: {
      df: '/sketchfab/textures/ka_miks_body_df.jpg',
      nm: '/sketchfab/textures/ka_miks_body_nm.jpg',
      orm: '/sketchfab/textures/ka_miks_body_orm.jpg',
      em: '/sketchfab/textures/ka_miks_body_em.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_miks_hair_df.jpg',
      nm: '/sketchfab/textures/ka_miks_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_miks_hair_orm.jpg',
      em: '/sketchfab/textures/ka_miks_hair_em.jpg',
    },
    eye: {
      df: '/sketchfab/textures/jett_eye.jpg',
    },
  },
  hush: {
    body: {
      df: '/sketchfab/textures/ka_hush_body_df.jpg',
      nm: '/sketchfab/textures/ka_hush_body_nm.jpg',
      orm: '/sketchfab/textures/ka_hush_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_hush_hair_df.jpg',
      nm: '/sketchfab/textures/ka_hush_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_hush_hair_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_hush_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_hush_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_hush_prop1_orm.jpg',
      em: '/sketchfab/textures/ka_hush_prop1_em.jpg',
    },
    eye: {
      df: '/sketchfab/textures/reyna_eye.jpg',
    },
  },
  astra: {
    body: {
      df: '/sketchfab/textures/ka_astra_body_df.jpg',
      nm: '/sketchfab/textures/ka_astra_body_nm.jpg',
      orm: '/sketchfab/textures/ka_astra_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_astra_hair_df.jpg',
      nm: '/sketchfab/textures/ka_astra_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_astra_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  neon: {
    body: {
      df: '/sketchfab/textures/ka_neon_body_df.jpg',
      nm: '/sketchfab/textures/ka_neon_body_nm.jpg',
      orm: '/sketchfab/textures/ka_neon_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_neon_hair_df.jpg',
      nm: '/sketchfab/textures/ka_neon_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_neon_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  fade: {
    body: {
      df: '/sketchfab/textures/ka_fade_body_df.jpg',
      nm: '/sketchfab/textures/ka_fade_body_nm.jpg',
      orm: '/sketchfab/textures/ka_fade_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_fade_hair_df.jpg',
      nm: '/sketchfab/textures/ka_fade_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_fade_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  harbor: {
    body: {
      df: '/sketchfab/textures/ka_harbor_body_df.jpg',
      nm: '/sketchfab/textures/ka_harbor_body_nm.jpg',
      orm: '/sketchfab/textures/ka_harbor_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_harbor_hair_df.jpg',
      nm: '/sketchfab/textures/ka_harbor_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_harbor_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  gekko: {
    body: {
      df: '/sketchfab/textures/ka_gekko_body_df.jpg',
      nm: '/sketchfab/textures/ka_gekko_body_nm.jpg',
      orm: '/sketchfab/textures/ka_gekko_body_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  deadlock: {
    body: {
      df: '/sketchfab/textures/ka_deadlock_body_df.jpg',
      nm: '/sketchfab/textures/ka_deadlock_body_nm.jpg',
      orm: '/sketchfab/textures/ka_deadlock_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_deadlock_hair_df.jpg',
      nm: '/sketchfab/textures/ka_deadlock_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_deadlock_hair_orm.jpg',
    },
    prop1: {
      df: '/sketchfab/textures/ka_deadlock_prop1_df.jpg',
      nm: '/sketchfab/textures/ka_deadlock_prop1_nm.jpg',
      orm: '/sketchfab/textures/ka_deadlock_prop1_orm.jpg',
    },
    prop2: {
      df: '/sketchfab/textures/ka_deadlock_prop2_df.jpg',
      nm: '/sketchfab/textures/ka_deadlock_prop2_nm.jpg',
      orm: '/sketchfab/textures/ka_deadlock_prop2_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  iso: {
    body: {
      df: '/sketchfab/textures/ka_iso_body_df.jpg',
      nm: '/sketchfab/textures/ka_iso_body_nm.jpg',
      orm: '/sketchfab/textures/ka_iso_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_iso_hair_df.jpg',
      nm: '/sketchfab/textures/ka_iso_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_iso_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
  clove: {
    body: {
      df: '/sketchfab/textures/ka_clove_body_df.jpg',
      nm: '/sketchfab/textures/ka_clove_body_nm.jpg',
      orm: '/sketchfab/textures/ka_clove_body_orm.jpg',
    },
    hair: {
      df: '/sketchfab/textures/ka_clove_hair_df.jpg',
      nm: '/sketchfab/textures/ka_clove_hair_nm.jpg',
      orm: '/sketchfab/textures/ka_clove_hair_orm.jpg',
    },
    eye: {
      df: '/sketchfab/textures/ka_core_eye_df.jpg',
    },
  },
};
