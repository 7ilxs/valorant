import * as THREE from 'three';
import { getWeaponMuzzleFlashProfile } from './ballisticEffects';
import { AGENTS } from './constants';
import {
  buildValorantFirstPersonArms,
  FirstPersonArmArchetype,
  FirstPersonArmMaterials,
} from './systems/firstPersonArmModel';
import type { ProceduralTextureSet } from './textures';
import { AgentId, Team, WeaponId } from './types';
import { AGENT_PBR_MANIFEST, AgentSlotPbrTextures } from './agentTextureManifest';
import {
  cloneOptionalAgentGlbScene,
  cloneWeaponGlbScene,
  extractAgentGlbArmParts,
  ExtractedGlbArms,
  getAgentVmeshSlug,
  getCachedAgentVmeshSync,
  getCachedOptionalAgentGlbSync,
  getCachedWeaponGlbForSkinSync,
  getCachedWeaponVmeshSync,
  isOptionalAgentGlbKnownUnavailable,
  isWeaponGlbAllCandidatesUnavailable,
  loadAgentVmesh,
  loadOptionalAgentGlb,
  loadWeaponGlbWithSkinPriority,
  loadWeaponVmesh,
  normalizeAgentGlbScene,
  normalizeWeaponGlbScene,
  OptionalAgentGlbAsset,
  VmeshData,
  WEAPON_TARGET_LENGTH_M,
  WeaponGlbAsset,
} from './vmeshLoader';
import {
  getWeaponDetailMaps,
  getWeaponSkinTexture,
  getWeaponSkinTheme,
  WeaponSkinTheme,
} from './weaponSkinsData';
import {
  cloneDriveModelForScene,
  getAgentDriveModelOverride,
  getAgentFaceTextureOverride,
} from './driveAgentModelsLoader';
import { getScopedUrlTexture } from './webglUtils';
import {
  assetManager,
  AssetPriority,
  getCachedCustomGlbAgentSync,
  getCustomGlbAgentAssetKey,
  instantiateCustomGlbAgent,
  isCustomGlbAgent,
  loadCustomGlbAgent,
  LoadedGlbAgentAsset,
  resolvePublicAssetUrl,
} from './assetManager';
import { attachAimProGameContrastShader } from './mapVisualUpgrade';
import {
  attachAimProCharacterShaderToHierarchy,
  attachAimProCharacterShaderToMaterial,
  attachCharacterAnimShaderToMaterial,
  attachEnemyHighlightShaderToHierarchy,
  attachEnemyHighlightShaderToMaterial,
  CHARACTER_IDENTITY_MAT4,
  CharacterActionKind,
  CharacterAnimationController,
  CharacterAnimInput,
  CharacterAnimState,
  CharacterWeaponCategory,
  createEnemyHighlightUniforms,
  EnemyHighlightConfig,
  getWeaponAnimCategory,
  measureModelArmBindProfile,
} from './characterAnimator';

export type WeaponViewCategory =
  | 'melee'
  | 'sidearm'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'sniper'
  | 'heavy';

export interface SkinAnimatedPart {
  obj: THREE.Object3D;
  mode: 'spin_y' | 'spin_xyz' | 'orbit_ring' | 'bob_pulse';
  basePos: THREE.Vector3;
  speed: number;
  amp: number;
  phase: number;
}

export type WeaponGlbAnimKind = 'idle' | 'draw' | 'fire' | 'reload' | 'inspect';

export const WEAPON_GLB_CLIP_PATTERNS: Array<{ kind: WeaponGlbAnimKind; regex: RegExp }> = [
  { kind: 'draw', regex: /(draw|equip|deploy|pullout|raise|unholster|take)/i },
  { kind: 'fire', regex: /(fire|shoot|attack|shot|recoil|slash|swing|stab)/i },
  { kind: 'reload', regex: /(reload|mag_?change|clip_?change|chamber)/i },
  { kind: 'inspect', regex: /(inspect|flourish|examine|showcase|look)/i },
  { kind: 'idle', regex: /(idle|rest|base|default|pose)/i },
];

export const WEAPON_GLB_MAG_MESH_REGEX =
  /(^|[_.\-\s])(mag|magazine|clip|ammo_?box|drum)($|[_.\-\s0-9])|(mag|magazine)/i;
export const WEAPON_GLB_BOLT_MESH_REGEX =
  /(bolt|slide|charging|cock|carrier|breech|hammer|cylinder)/i;

export interface WeaponViewModel {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
  weaponBodyGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  leftArmGroup: THREE.Group | null;
  magazineGroup: THREE.Group;
  boltGroup: THREE.Group;
  weaponCategory: WeaponViewCategory;
  skinId: string;
  skinPattern: WeaponSkinTheme['pattern'];
  skinCacheKey?: string;
  skinAnimatedParts?: SkinAnimatedPart[];
  restPos: [number, number, number];
  restRot: [number, number, number];
  adsPos: [number, number, number];
  adsRot: [number, number, number];
  leftArmBasePos: THREE.Vector3;
  rightArmBasePos: THREE.Vector3;
  hasRealVmesh?: boolean;
  hasRealGlb?: boolean;
  hasRealAgentArms?: boolean;
  glbSlug?: string;
  glbMixer?: THREE.AnimationMixer | null;
  glbClipActions?: Partial<Record<WeaponGlbAnimKind, THREE.AnimationAction>>;
  glbLinkedMagNodes?: THREE.Object3D[];
  glbLinkedBoltNodes?: THREE.Object3D[];
  hasGlbClip?: (kind: WeaponGlbAnimKind) => boolean;
  playGlbClip?: (kind: WeaponGlbAnimKind, durationOverrideSec?: number) => boolean;
  updateGlbMixer?: (dt: number) => void;
  ensureVmeshLoaded?: (priority?: AssetPriority, signal?: AbortSignal) => void;
  mountWeaponVmesh?: (vmeshGeo: THREE.BufferGeometry | null) => void;
  mountAgentArmVmesh?: (vmesh: VmeshData) => boolean;
}

export interface AgentVisualTraits {
  skinHex: number;
  hairHex: number;
  jacketHex: number;
  secondaryHex: number;
  trouserHex: number;
  sleeveHex: number;
  gloveHex: number;
  signatureGlowHex: number;
  build: 'athletic' | 'standard' | 'heavy' | 'robed' | 'tailored' | 'robot';
  hairStyle:
    | 'topknot'
    | 'swept'
    | 'bun'
    | 'flattop'
    | 'long'
    | 'braid'
    | 'spiky'
    | 'twintails'
    | 'bob'
    | 'buzz'
    | 'ponytail'
    | 'slick'
    | 'none';
  headgear:
    | 'hood'
    | 'fedora'
    | 'beret'
    | 'beanie'
    | 'headphones'
    | 'visor_robo'
    | 'crown_prism'
    | 'headband'
    | 'crest'
    | 'none';
  faceAccessory:
    | 'visor'
    | 'mask_respirator'
    | 'mask_cypher'
    | 'omen_eyes'
    | 'glasses_round'
    | 'glasses_square'
    | 'sunglasses'
    | 'bionic_eye'
    | 'oni_mask'
    | 'eye_crest'
    | 'beard'
    | 'none';
  armTrait:
    | 'normal'
    | 'bionic_twin_orange'
    | 'gold_left'
    | 'silver_left'
    | 'artifact_right'
    | 'claw_left'
    | 'robo_arms'
    | 'shadow_straps'
    | 'wind_wraps';
  backProp:
    | 'quiver'
    | 'satchel_rocket'
    | 'toxin_tanks'
    | 'cape_shadow'
    | 'jade_orbs'
    | 'tech_pack'
    | 'surge_fins'
    | 'pet_canister'
    | 'orbital_pack'
    | 'spycam'
    | 'prism_halo'
    | 'butterfly_wings'
    | 'kunai_belt'
    | 'ammo_rack'
    | 'cape_asym'
    | 'none';
}

export const AGENT_VISUAL_TRAITS: Record<AgentId, AgentVisualTraits> = {
  jett: {
    skinHex: 0xebd0bd,
    hairHex: 0xf1f5f9,
    jacketHex: 0x1e3a5f,
    secondaryHex: 0xe2e8f0,
    trouserHex: 0x17253b,
    sleeveHex: 0xf1f5f9,
    gloveHex: 0x1e293b,
    signatureGlowHex: 0x38bdf8,
    build: 'athletic',
    hairStyle: 'topknot',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'wind_wraps',
    backProp: 'kunai_belt',
  },
  sova: {
    skinHex: 0xebc6a8,
    hairHex: 0xeab308,
    jacketHex: 0x1e3a8a,
    secondaryHex: 0xd6d3d1,
    trouserHex: 0x1e293b,
    sleeveHex: 0x1e3a8a,
    gloveHex: 0x292524,
    signatureGlowHex: 0x38bdf8,
    build: 'standard',
    hairStyle: 'swept',
    headgear: 'none',
    faceAccessory: 'bionic_eye',
    armTrait: 'normal',
    backProp: 'quiver',
  },
  sage: {
    skinHex: 0xe8cab6,
    hairHex: 0x18181b,
    jacketHex: 0xf8fafc,
    secondaryHex: 0x0d9488,
    trouserHex: 0x111827,
    sleeveHex: 0xf1f5f9,
    gloveHex: 0x0f766e,
    signatureGlowHex: 0x2dd4bf,
    build: 'robed',
    hairStyle: 'bun',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'jade_orbs',
  },
  omen: {
    skinHex: 0x090d16,
    hairHex: 0x090d16,
    jacketHex: 0x1e1b4b,
    secondaryHex: 0x312e81,
    trouserHex: 0x0f172a,
    sleeveHex: 0x1e1b4b,
    gloveHex: 0x0f172a,
    signatureGlowHex: 0x38bdf8,
    build: 'robed',
    hairStyle: 'none',
    headgear: 'hood',
    faceAccessory: 'omen_eyes',
    armTrait: 'shadow_straps',
    backProp: 'cape_shadow',
  },
  phoenix: {
    skinHex: 0x7c4a32,
    hairHex: 0x171717,
    jacketHex: 0xea580c,
    secondaryHex: 0x18181b,
    trouserHex: 0x1f2937,
    sleeveHex: 0x18181b,
    gloveHex: 0xc2410c,
    signatureGlowHex: 0xf97316,
    build: 'athletic',
    hairStyle: 'flattop',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'none',
  },
  reyna: {
    skinHex: 0xc58d6b,
    hairHex: 0x2e1065,
    jacketHex: 0x581c87,
    secondaryHex: 0xec4899,
    trouserHex: 0x18181b,
    sleeveHex: 0x4c1d95,
    gloveHex: 0x1f1635,
    signatureGlowHex: 0xe879f9,
    build: 'athletic',
    hairStyle: 'long',
    headgear: 'none',
    faceAccessory: 'eye_crest',
    armTrait: 'normal',
    backProp: 'cape_asym',
  },
  raze: {
    skinHex: 0xb67b56,
    hairHex: 0x1c1917,
    jacketHex: 0x0f766e,
    secondaryHex: 0xf97316,
    trouserHex: 0x3f2e21,
    sleeveHex: 0xf97316,
    gloveHex: 0x14b8a6,
    signatureGlowHex: 0xf59e0b,
    build: 'standard',
    hairStyle: 'braid',
    headgear: 'headphones',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'satchel_rocket',
  },
  breach: {
    skinHex: 0xdfb292,
    hairHex: 0x9a3412,
    jacketHex: 0x365314,
    secondaryHex: 0xf97316,
    trouserHex: 0x292524,
    sleeveHex: 0xd97706,
    gloveHex: 0xea580c,
    signatureGlowHex: 0xf59e0b,
    build: 'heavy',
    hairStyle: 'ponytail',
    headgear: 'none',
    faceAccessory: 'beard',
    armTrait: 'bionic_twin_orange',
    backProp: 'orbital_pack',
  },
  brimstone: {
    skinHex: 0xdab090,
    hairHex: 0x57534e,
    jacketHex: 0x334155,
    secondaryHex: 0xea580c,
    trouserHex: 0x1e293b,
    sleeveHex: 0x334155,
    gloveHex: 0x1c1917,
    signatureGlowHex: 0xf97316,
    build: 'heavy',
    hairStyle: 'none',
    headgear: 'beret',
    faceAccessory: 'beard',
    armTrait: 'normal',
    backProp: 'orbital_pack',
  },
  cypher: {
    skinHex: 0xe2e8f0,
    hairHex: 0xf8fafc,
    jacketHex: 0xe2e8f0,
    secondaryHex: 0x334155,
    trouserHex: 0x1e293b,
    sleeveHex: 0xe2e8f0,
    gloveHex: 0x1e293b,
    signatureGlowHex: 0x38bdf8,
    build: 'robed',
    hairStyle: 'none',
    headgear: 'fedora',
    faceAccessory: 'mask_cypher',
    armTrait: 'normal',
    backProp: 'spycam',
  },
  viper: {
    skinHex: 0xe7cab6,
    hairHex: 0x09090b,
    jacketHex: 0x064e3b,
    secondaryHex: 0x10b981,
    trouserHex: 0x090d12,
    sleeveHex: 0x065f46,
    gloveHex: 0x052e16,
    signatureGlowHex: 0x22c55e,
    build: 'athletic',
    hairStyle: 'bob',
    headgear: 'none',
    faceAccessory: 'mask_respirator',
    armTrait: 'normal',
    backProp: 'toxin_tanks',
  },
  killjoy: {
    skinHex: 0xe8c7b0,
    hairHex: 0x27272a,
    jacketHex: 0xfacc15,
    secondaryHex: 0x7e22ce,
    trouserHex: 0x18181b,
    sleeveHex: 0xfacc15,
    gloveHex: 0x581c87,
    signatureGlowHex: 0x22d3ee,
    build: 'standard',
    hairStyle: 'bob',
    headgear: 'beanie',
    faceAccessory: 'glasses_round',
    armTrait: 'normal',
    backProp: 'tech_pack',
  },
  skye: {
    skinHex: 0xdfb99b,
    hairHex: 0xb45309,
    jacketHex: 0x15803d,
    secondaryHex: 0x713f12,
    trouserHex: 0x1c1917,
    sleeveHex: 0x166534,
    gloveHex: 0x451a03,
    signatureGlowHex: 0x4ade80,
    build: 'athletic',
    hairStyle: 'braid',
    headgear: 'headband',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'jade_orbs',
  },
  yoru: {
    skinHex: 0xe5c7b2,
    hairHex: 0x1d4ed8,
    jacketHex: 0x1e3a8a,
    secondaryHex: 0xf97316,
    trouserHex: 0x0f172a,
    sleeveHex: 0x1e3a8a,
    gloveHex: 0x0f172a,
    signatureGlowHex: 0x3b82f6,
    build: 'athletic',
    hairStyle: 'spiky',
    headgear: 'none',
    faceAccessory: 'oni_mask',
    armTrait: 'normal',
    backProp: 'cape_asym',
  },
  astra: {
    skinHex: 0x6b3e26,
    hairHex: 0x18181b,
    jacketHex: 0x5b21b6,
    secondaryHex: 0xfacc15,
    trouserHex: 0x1e1b4b,
    sleeveHex: 0x4c1d95,
    gloveHex: 0xf59e0b,
    signatureGlowHex: 0xc084fc,
    build: 'robed',
    hairStyle: 'bun',
    headgear: 'crown_prism',
    faceAccessory: 'none',
    armTrait: 'gold_left',
    backProp: 'prism_halo',
  },
  kayo: {
    skinHex: 0x475569,
    hairHex: 0x334155,
    jacketHex: 0x312e81,
    secondaryHex: 0x38bdf8,
    trouserHex: 0x1e293b,
    sleeveHex: 0x475569,
    gloveHex: 0x1e293b,
    signatureGlowHex: 0x38bdf8,
    build: 'robot',
    hairStyle: 'none',
    headgear: 'visor_robo',
    faceAccessory: 'visor',
    armTrait: 'robo_arms',
    backProp: 'ammo_rack',
  },
  chamber: {
    skinHex: 0xe2bda0,
    hairHex: 0x452b1a,
    jacketHex: 0x1e293b,
    secondaryHex: 0xeab308,
    trouserHex: 0x0f172a,
    sleeveHex: 0xf8fafc,
    gloveHex: 0x1c1917,
    signatureGlowHex: 0xfacc15,
    build: 'tailored',
    hairStyle: 'slick',
    headgear: 'none',
    faceAccessory: 'glasses_square',
    armTrait: 'normal',
    backProp: 'none',
  },
  neon: {
    skinHex: 0xd19f7e,
    hairHex: 0x0284c7,
    jacketHex: 0x1d4ed8,
    secondaryHex: 0xfacc15,
    trouserHex: 0x172554,
    sleeveHex: 0x2563eb,
    gloveHex: 0xfacc15,
    signatureGlowHex: 0x38bdf8,
    build: 'athletic',
    hairStyle: 'twintails',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'surge_fins',
  },
  fade: {
    skinHex: 0xe0c0ac,
    hairHex: 0x111827,
    jacketHex: 0x18181b,
    secondaryHex: 0x991b1b,
    trouserHex: 0x09090b,
    sleeveHex: 0x1f2937,
    gloveHex: 0x7f1d1d,
    signatureGlowHex: 0xef4444,
    build: 'robed',
    hairStyle: 'bob',
    headgear: 'none',
    faceAccessory: 'eye_crest',
    armTrait: 'claw_left',
    backProp: 'cape_asym',
  },
  harbor: {
    skinHex: 0x8d583a,
    hairHex: 0x1c1917,
    jacketHex: 0x0f766e,
    secondaryHex: 0x22d3ee,
    trouserHex: 0x1e293b,
    sleeveHex: 0x115e59,
    gloveHex: 0xd97706,
    signatureGlowHex: 0x22d3ee,
    build: 'standard',
    hairStyle: 'slick',
    headgear: 'none',
    faceAccessory: 'beard',
    armTrait: 'artifact_right',
    backProp: 'none',
  },
  gekko: {
    skinHex: 0xc9936d,
    hairHex: 0x84cc16,
    jacketHex: 0x6d28d9,
    secondaryHex: 0xa3e635,
    trouserHex: 0x27272a,
    sleeveHex: 0x7c3aed,
    gloveHex: 0x84cc16,
    signatureGlowHex: 0xa3e635,
    build: 'standard',
    hairStyle: 'buzz',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'pet_canister',
  },
  deadlock: {
    skinHex: 0xe9cbb5,
    hairHex: 0xfde047,
    jacketHex: 0x475569,
    secondaryHex: 0x94a3b8,
    trouserHex: 0x1e293b,
    sleeveHex: 0x334155,
    gloveHex: 0x94a3b8,
    signatureGlowHex: 0x38bdf8,
    build: 'standard',
    hairStyle: 'bob',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'silver_left',
    backProp: 'tech_pack',
  },
  iso: {
    skinHex: 0xe4c6b0,
    hairHex: 0x18181b,
    jacketHex: 0x6d28d9,
    secondaryHex: 0x1e1b4b,
    trouserHex: 0x0f172a,
    sleeveHex: 0x5b21b6,
    gloveHex: 0x1e1b4b,
    signatureGlowHex: 0xa855f7,
    build: 'athletic',
    hairStyle: 'swept',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'prism_halo',
  },
  clove: {
    skinHex: 0xecd0be,
    hairHex: 0xf472b6,
    jacketHex: 0x0f766e,
    secondaryHex: 0xec4899,
    trouserHex: 0x1e1b4b,
    sleeveHex: 0xdb2777,
    gloveHex: 0x0d9488,
    signatureGlowHex: 0xf472b6,
    build: 'robed',
    hairStyle: 'bob',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'butterfly_wings',
  },
  vyse: {
    skinHex: 0x94a3b8,
    hairHex: 0xc084fc,
    jacketHex: 0x3b0764,
    secondaryHex: 0xe2e8f0,
    trouserHex: 0x1e1b4b,
    sleeveHex: 0x4c1d95,
    gloveHex: 0xcbd5e1,
    signatureGlowHex: 0xe879f9,
    build: 'robed',
    hairStyle: 'swept',
    headgear: 'crest',
    faceAccessory: 'visor',
    armTrait: 'silver_left',
    backProp: 'cape_asym',
  },
  tejo: {
    skinHex: 0xb9825d,
    hairHex: 0x292524,
    jacketHex: 0x78350f,
    secondaryHex: 0xf59e0b,
    trouserHex: 0x292524,
    sleeveHex: 0x92400e,
    gloveHex: 0x1c1917,
    signatureGlowHex: 0xf59e0b,
    build: 'heavy',
    hairStyle: 'slick',
    headgear: 'none',
    faceAccessory: 'sunglasses',
    armTrait: 'normal',
    backProp: 'ammo_rack',
  },
  waylay: {
    skinHex: 0xdcb494,
    hairHex: 0xf8fafc,
    jacketHex: 0x0e7490,
    secondaryHex: 0xfde047,
    trouserHex: 0x0f172a,
    sleeveHex: 0xfef08a,
    gloveHex: 0x0891b2,
    signatureGlowHex: 0xfde047,
    build: 'athletic',
    hairStyle: 'bob',
    headgear: 'crown_prism',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'prism_halo',
  },
  veto: {
    skinHex: 0xc89a78,
    hairHex: 0x18181b,
    jacketHex: 0x7f1d1d,
    secondaryHex: 0xf97316,
    trouserHex: 0x18181b,
    sleeveHex: 0x991b1b,
    gloveHex: 0x27272a,
    signatureGlowHex: 0xef4444,
    build: 'standard',
    hairStyle: 'spiky',
    headgear: 'crest',
    faceAccessory: 'oni_mask',
    armTrait: 'normal',
    backProp: 'tech_pack',
  },
  miks: {
    skinHex: 0xdec0a8,
    hairHex: 0x06b6d4,
    jacketHex: 0x0f172a,
    secondaryHex: 0x22d3ee,
    trouserHex: 0x1e293b,
    sleeveHex: 0x155e75,
    gloveHex: 0x22d3ee,
    signatureGlowHex: 0x22d3ee,
    build: 'athletic',
    hairStyle: 'swept',
    headgear: 'headphones',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'surge_fins',
  },
  hush: {
    skinHex: 0xd1c7d8,
    hairHex: 0x312e81,
    jacketHex: 0x1e1b4b,
    secondaryHex: 0xa855f7,
    trouserHex: 0x090d16,
    sleeveHex: 0x312e81,
    gloveHex: 0x1e1b4b,
    signatureGlowHex: 0xa855f7,
    build: 'robed',
    hairStyle: 'none',
    headgear: 'hood',
    faceAccessory: 'omen_eyes',
    armTrait: 'shadow_straps',
    backProp: 'cape_shadow',
  },
  oishi: {
    skinHex: 0xe3b999,
    hairHex: 0x1c1917,
    jacketHex: 0xf1f5f9,
    secondaryHex: 0x38bdf8,
    trouserHex: 0x0f172a,
    sleeveHex: 0xf1f5f9,
    gloveHex: 0x1b2029,
    signatureGlowHex: 0x38bdf8,
    build: 'athletic',
    hairStyle: 'swept',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'none',
  },
  ube: {
    skinHex: 0xdba883,
    hairHex: 0x1e293b,
    jacketHex: 0xf1f5f9,
    secondaryHex: 0x38bdf8,
    trouserHex: 0x0f172a,
    sleeveHex: 0xf1f5f9,
    gloveHex: 0xdba883,
    signatureGlowHex: 0x38bdf8,
    build: 'standard',
    hairStyle: 'swept',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'none',
  },
  ito: {
    skinHex: 0xd79f78,
    hairHex: 0x1c1917,
    jacketHex: 0xf1f5f9,
    secondaryHex: 0x2dd4bf,
    trouserHex: 0x0f172a,
    sleeveHex: 0xf1f5f9,
    gloveHex: 0xd79f78,
    signatureGlowHex: 0x2dd4bf,
    build: 'standard',
    hairStyle: 'swept',
    headgear: 'none',
    faceAccessory: 'none',
    armTrait: 'normal',
    backProp: 'none',
  },
};

let cachedMuzzleTexStandard: THREE.CanvasTexture | null = null;
let cachedMuzzleTexSilenced: THREE.CanvasTexture | null = null;
let cachedMuzzleGeoStandard: THREE.BufferGeometry | null = null;
let cachedMuzzleGeoSilenced: THREE.BufferGeometry | null = null;
let cachedMuzzleCoreGeoStandard: THREE.BufferGeometry | null = null;
let cachedMuzzleCoreGeoSilenced: THREE.BufferGeometry | null = null;

function getMuzzleFlashTexture(silenced: boolean): THREE.CanvasTexture | null {
  if (silenced && cachedMuzzleTexSilenced) return cachedMuzzleTexSilenced;
  if (!silenced && cachedMuzzleTexStandard) return cachedMuzzleTexStandard;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cx = 64;
  const cy = 64;

  // Radial plasma core
  const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, 56);
  if (silenced) {
    core.addColorStop(0.0, 'rgba(255,255,255,0.85)');
    core.addColorStop(0.28, 'rgba(186,230,253,0.45)');
    core.addColorStop(0.65, 'rgba(148,163,184,0.14)');
    core.addColorStop(1.0, 'rgba(0,0,0,0)');
  } else {
    core.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    core.addColorStop(0.22, 'rgba(255,244,196,0.92)');
    core.addColorStop(0.52, 'rgba(255,168,54,0.48)');
    core.addColorStop(0.82, 'rgba(234,88,12,0.12)');
    core.addColorStop(1.0, 'rgba(0,0,0,0)');
  }
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 128, 128);

  // Sharp volumetric cross-star (+) & diagonal (x) muzzle prongs
  const prongs = silenced ? 4 : 8;
  for (let i = 0; i < prongs; i++) {
    const angle = (i / prongs) * Math.PI * 2;
    const isCardinal = i % 2 === 0;
    const len = isCardinal ? (silenced ? 48 : 63) : 46;
    const halfW = isCardinal ? 6.5 : 3.8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    if (silenced) {
      g.addColorStop(0, 'rgba(240,249,255,0.82)');
      g.addColorStop(0.5, 'rgba(186,230,253,0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      g.addColorStop(0, 'rgba(255,255,255,1.0)');
      g.addColorStop(0.28, 'rgba(255,232,148,0.92)');
      g.addColorStop(0.65, 'rgba(255,136,36,0.36)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -halfW);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, halfW);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.sharedCache = true;
  tex.needsUpdate = true;
  if (silenced) cachedMuzzleTexSilenced = tex;
  else cachedMuzzleTexStandard = tex;
  return tex;
}

function getMuzzleFlashGeometry(silenced: boolean): THREE.BufferGeometry {
  if (silenced && cachedMuzzleGeoSilenced) return cachedMuzzleGeoSilenced;
  if (!silenced && cachedMuzzleGeoStandard) return cachedMuzzleGeoStandard;

  const r = silenced ? 0.082 : 0.15;
  const len = silenced ? 0.16 : 0.32;
  const diag = r * 0.56;
  // Build 5 intersecting volumetric quads: front star (XY) + horizontal (XZ) + vertical (YZ) + two ±45° diagonal plumes
  const positions = new Float32Array([
    // Quad 1: XY front star
    -r, -r, 0,  r, -r, 0,  r, r, 0,
    -r, -r, 0,  r, r, 0,  -r, r, 0,
    // Quad 2: XZ horizontal muzzle flame extending forward (-Z)
    -r * 0.72, 0, 0.02,  r * 0.72, 0, 0.02,  r * 0.72, 0, -len,
    -r * 0.72, 0, 0.02,  r * 0.72, 0, -len,  -r * 0.72, 0, -len,
    // Quad 3: YZ vertical muzzle flame extending forward (-Z)
    0, -r * 0.72, 0.02,  0, r * 0.72, 0.02,  0, r * 0.72, -len,
    0, -r * 0.72, 0.02,  0, r * 0.72, -len,  0, -r * 0.72, -len,
    // Quad 4: +45° diagonal plume extending forward (-Z)
    -diag, -diag, 0.015,  diag, diag, 0.015,  diag, diag, -len * 0.9,
    -diag, -diag, 0.015,  diag, diag, -len * 0.9,  -diag, -diag, -len * 0.9,
    // Quad 5: -45° diagonal plume extending forward (-Z)
    -diag, diag, 0.015,  diag, -diag, 0.015,  diag, -diag, -len * 0.9,
    -diag, diag, 0.015,  diag, -diag, -len * 0.9,  -diag, diag, -len * 0.9,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1,  0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,  0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,  0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,  0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,  0, 0, 1, 1, 0, 1,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.userData.sharedVmesh = true;

  if (silenced) cachedMuzzleGeoSilenced = geo;
  else cachedMuzzleGeoStandard = geo;
  return geo;
}

function getMuzzleFlashCoreGeometry(silenced: boolean): THREE.BufferGeometry {
  if (silenced && cachedMuzzleCoreGeoSilenced) return cachedMuzzleCoreGeoSilenced;
  if (!silenced && cachedMuzzleCoreGeoStandard) return cachedMuzzleCoreGeoStandard;

  const geo = new THREE.OctahedronGeometry(silenced ? 0.022 : 0.042, 0);
  geo.scale(0.82, 0.82, silenced ? 1.8 : 2.35);
  geo.translate(0, 0, silenced ? -0.025 : -0.055);
  geo.userData.sharedVmesh = true;

  if (silenced) cachedMuzzleCoreGeoSilenced = geo;
  else cachedMuzzleCoreGeoStandard = geo;
  return geo;
}

function createMultiLayerMuzzleFlash(silenced: boolean): THREE.Mesh {
  const flashGeo = getMuzzleFlashGeometry(silenced);
  const flashMat = new THREE.MeshBasicMaterial({
    map: getMuzzleFlashTexture(silenced),
    color: silenced ? 0xdbeafe : 0xfff5d6,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const outerFlash = new THREE.Mesh(flashGeo, flashMat);
  outerFlash.renderOrder = 6;
  outerFlash.userData.isMuzzleFlash = true;
  outerFlash.userData.isSilenced = silenced;

  // Inner white-hot 3D volumetric core mesh (nested inside outer star/plumes)
  const coreMat = new THREE.MeshBasicMaterial({
    color: silenced ? 0xf0f9ff : 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreMesh = new THREE.Mesh(getMuzzleFlashCoreGeometry(silenced), coreMat);
  coreMesh.renderOrder = 7;
  coreMesh.userData.isMuzzleFlashCore = true;
  disableRaycast(coreMesh);
  outerFlash.add(coreMesh);
  outerFlash.userData.coreMesh = coreMesh;
  disableRaycast(outerFlash);

  return outerFlash;
}

function disableRaycast(obj: THREE.Object3D) {
  obj.raycast = () => {};
}

function enableRaycast(obj: THREE.Object3D) {
  if (obj instanceof THREE.Mesh) {
    obj.raycast = THREE.Mesh.prototype.raycast;
  }
}

function makeBeveledReceiverGeometry(len: number, height: number, width: number): THREE.ExtrudeGeometry {
  const halfH = height / 2;
  const halfL = len / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-halfL, -halfH);
  shape.lineTo(halfL * 0.85, -halfH);
  shape.lineTo(halfL, -halfH * 0.45);
  shape.lineTo(halfL, halfH * 0.72);
  shape.lineTo(halfL * 0.78, halfH);
  shape.lineTo(-halfL * 0.82, halfH);
  shape.lineTo(-halfL, halfH * 0.4);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.center();
  // Rotate so length lies along -Z and width along X
  geo.rotateY(Math.PI / 2);
  return geo;
}

interface WeaponVmeshPose {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
  rightGripPos: [number, number, number];
  leftSupportPos: [number, number, number] | null;
}

interface VmeshAdsOpticSpec {
  railX: number;
  opticY: number;
  opticZ: number;
  adsZ: number;
}

/**
 * Calibrated raw .vmesh top-rail centerlines & holographic sight apertures.
 * Compensates for asymmetric side charging handles / belt boxes so ADS snaps
 * both the weapon's physical rail/iron-sights and the holographic reticle dot
 * dead-center onto the screen crosshair (0, 0).
 */
export function getVmeshAdsOpticSpec(weaponId: WeaponId): VmeshAdsOpticSpec {
  switch (weaponId) {
    case 'vandal':
      return { railX: -0.0056, opticY: 0.100, opticZ: -0.02, adsZ: -0.25 };
    case 'phantom':
      return { railX: 0.0000, opticY: 0.098, opticZ: 0.02, adsZ: -0.25 };
    case 'bulldog':
      return { railX: -0.0129, opticY: 0.109, opticZ: -0.04, adsZ: -0.25 };
    case 'guardian':
      return { railX: 0.0061, opticY: 0.094, opticZ: 0.02, adsZ: -0.24 };
    case 'stinger':
      return { railX: -0.0054, opticY: 0.085, opticZ: 0.00, adsZ: -0.24 };
    case 'spectre':
      return { railX: 0.0000, opticY: 0.130, opticZ: 0.00, adsZ: -0.24 };
    case 'odin':
    case 'ares':
      return { railX: -0.0244, opticY: 0.078, opticZ: -0.04, adsZ: -0.25 };
    case 'operator':
      return { railX: 0.0000, opticY: 0.092, opticZ: 0.00, adsZ: -0.24 };
    case 'marshal':
      return { railX: 0.0000, opticY: 0.072, opticZ: 0.00, adsZ: -0.24 };
    case 'outlaw':
      return { railX: 0.0000, opticY: 0.106, opticZ: 0.00, adsZ: -0.24 };
    case 'bucky':
      return { railX: 0.0000, opticY: 0.078, opticZ: -0.02, adsZ: -0.25 };
    case 'judge':
      return { railX: 0.0000, opticY: 0.116, opticZ: -0.02, adsZ: -0.25 };
    case 'classic':
      return { railX: 0.0000, opticY: 0.098, opticZ: -0.02, adsZ: -0.245 };
    case 'frenzy':
      return { railX: 0.0000, opticY: 0.106, opticZ: -0.02, adsZ: -0.245 };
    case 'ghost':
      return { railX: 0.0000, opticY: 0.150, opticZ: -0.02, adsZ: -0.245 };
    case 'sheriff':
      return { railX: 0.0000, opticY: 0.092, opticZ: -0.02, adsZ: -0.245 };
    case 'shorty':
      return { railX: 0.0000, opticY: 0.068, opticZ: -0.02, adsZ: -0.245 };
    default:
      return { railX: 0.0000, opticY: 0.096, opticZ: 0.00, adsZ: -0.25 };
  }
}

function getFirstPersonWeaponPose(weaponId: WeaponId): WeaponVmeshPose {
  switch (weaponId) {
    case 'knife':
      // Matches VALORANT knife reference screenshot: right hand grips handle cleanly in bottom-right
      // with knuckles facing up and blade sweeping diagonally up-left below crosshair,
      // while left open guard hand angles diagonally up-right from bottom-left corner.
      return {
        pos: [-0.046, -0.022, -0.128],
        rot: [-0.30, 0.42, 1.18],
        scale: [1.18, 1.18, 1.18],
        rightGripPos: [0.068, -0.026, -0.016],
        leftSupportPos: [-0.382, -0.008, -0.092],
      };
    case 'classic':
    case 'frenzy':
      // Matches Reference Image 2: pistol tucked low in bottom-right (~60% Y top of slide) in two-handed grip
      return {
        pos: [0, -0.044, -0.175],
        rot: [0, 0, 0],
        scale: [1.02, 1.02, 1.02],
        rightGripPos: [0.008, -0.056, -0.032],
        leftSupportPos: [-0.010, -0.060, -0.044],
      };
    case 'ghost':
      // Ghost .vmesh has taller vertical bounds (maxY 0.148 vs 0.096) — seat lower so slide matches Image 2 height
      return {
        pos: [0, -0.080, -0.215],
        rot: [0, 0, 0],
        scale: [0.88, 0.88, 0.88],
        rightGripPos: [0.008, -0.058, -0.032],
        leftSupportPos: [-0.010, -0.062, -0.046],
      };
    case 'sheriff':
      return {
        pos: [0, -0.044, -0.215],
        rot: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        rightGripPos: [0.008, -0.058, -0.032],
        leftSupportPos: [-0.010, -0.062, -0.046],
      };
    case 'shorty':
      return {
        pos: [0, -0.032, -0.215],
        rot: [0, 0, 0],
        scale: [1.02, 1.02, 1.02],
        rightGripPos: [0.006, -0.068, -0.028],
        leftSupportPos: [-0.012, -0.044, -0.225],
      };
    case 'stinger':
    case 'spectre':
      return {
        pos: [0, -0.034, -0.275],
        rot: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        rightGripPos: [0.006, -0.072, -0.045],
        leftSupportPos: [-0.014, -0.046, -0.285],
      };
    case 'bucky':
    case 'judge':
      return {
        pos: [0, -0.036, -0.315],
        rot: [0, 0, 0],
        scale: [0.98, 0.98, 0.98],
        rightGripPos: [0.006, -0.072, -0.035],
        leftSupportPos: [-0.014, -0.046, -0.335],
      };
    case 'bulldog':
      return {
        pos: [0, -0.036, -0.305],
        rot: [0, 0, 0],
        scale: [0.98, 0.98, 0.98],
        rightGripPos: [0.006, -0.072, -0.105],
        leftSupportPos: [-0.014, -0.046, -0.345],
      };
    case 'guardian':
    case 'marshal':
    case 'outlaw':
      return {
        pos: [0, -0.038, -0.365],
        rot: [0, 0, 0],
        scale: [0.96, 0.96, 0.96],
        rightGripPos: [0.006, -0.072, -0.045],
        leftSupportPos: [-0.014, -0.046, -0.355],
      };
    case 'operator':
      // Keep rear stock clear of camera near plane (near = 0.08)
      return {
        pos: [0, -0.038, -0.435],
        rot: [0, 0, 0],
        scale: [0.94, 0.94, 0.94],
        rightGripPos: [0.006, -0.072, -0.055],
        leftSupportPos: [-0.016, -0.046, -0.385],
      };
    case 'odin':
      return {
        pos: [0.012, -0.044, -0.385],
        rot: [0, 0, 0],
        scale: [0.95, 0.95, 0.95],
        rightGripPos: [0.014, -0.074, -0.045],
        leftSupportPos: [-0.028, -0.048, -0.345],
      };
    case 'ares':
      // Sleeker scaled LMG profile on top of odin.vmesh
      return {
        pos: [0.008, -0.042, -0.365],
        rot: [0, 0, 0],
        scale: [0.84, 0.88, 0.88],
        rightGripPos: [0.010, -0.072, -0.045],
        leftSupportPos: [-0.022, -0.046, -0.335],
      };
    case 'vandal':
    case 'phantom':
    default:
      // Matches Reference Image 1: rifle tucked low in bottom-right with clear sightline below crosshair
      return {
        pos: [0, -0.036, -0.315],
        rot: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        rightGripPos: [0.006, -0.072, -0.045],
        leftSupportPos: [-0.014, -0.044, -0.335],
      };
  }
}

/**
 * Calibrated third-person weapon transform in RightHandSocket local space.
 * Origin (0, 0, 0) is the exact center of the right palm gripping the pistol grip / knife handle,
 * with barrel facing -Z and top rail facing +Y so the weapon never floats away from the hand.
 */
function getThirdPersonWeaponPose(weaponId: WeaponId): {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
} {
  switch (weaponId) {
    case 'knife':
      return {
        pos: [0.0, 0.012, -0.048],
        rot: [-1.18, 0.24, -0.18],
        scale: [0.92, 0.92, 0.92],
      };
    case 'classic':
    case 'frenzy':
      return {
        pos: [0.0, 0.056, -0.072],
        rot: [0, 0, 0],
        scale: [0.94, 0.94, 0.94],
      };
    case 'ghost':
    case 'sheriff':
      return {
        pos: [0.0, 0.060, -0.102],
        rot: [0, 0, 0],
        scale: [0.92, 0.92, 0.92],
      };
    case 'shorty':
      return {
        pos: [0.0, 0.045, -0.115],
        rot: [0, 0, 0],
        scale: [0.92, 0.92, 0.92],
      };
    case 'stinger':
    case 'spectre':
      return {
        pos: [0.0, 0.056, -0.082],
        rot: [0, 0, 0],
        scale: [0.90, 0.90, 0.90],
      };
    case 'bucky':
    case 'judge':
      return {
        pos: [0.0, 0.044, -0.175],
        rot: [0, 0, 0],
        scale: [0.90, 0.90, 0.90],
      };
    case 'bulldog':
      return {
        pos: [0.0, 0.054, -0.140],
        rot: [0, 0, 0],
        scale: [0.90, 0.90, 0.90],
      };
    case 'guardian':
    case 'marshal':
    case 'outlaw':
      return {
        pos: [0.0, 0.048, -0.215],
        rot: [0, 0, 0],
        scale: [0.88, 0.88, 0.88],
      };
    case 'operator':
      return {
        pos: [0.0, 0.058, -0.265],
        rot: [0, 0, 0],
        scale: [0.88, 0.88, 0.88],
      };
    case 'odin':
      return {
        pos: [0.008, 0.048, -0.165],
        rot: [0, 0, 0],
        scale: [0.86, 0.86, 0.86],
      };
    case 'ares':
      return {
        pos: [0.006, 0.048, -0.155],
        rot: [0, 0, 0],
        scale: [0.76, 0.82, 0.80],
      };
    case 'vandal':
    case 'phantom':
    default:
      return {
        pos: [0.0, 0.054, -0.175],
        rot: [0, 0, 0],
        scale: [0.90, 0.90, 0.90],
      };
  }
}

function createTaperedForearmGeometry(
  wristRadius: number,
  elbowRadius: number,
  length: number
): THREE.BufferGeometry {
  const halfL = length * 0.5;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(wristRadius * 0.90, -halfL),
    new THREE.Vector2(wristRadius * 1.02, -halfL * 0.72),
    new THREE.Vector2(THREE.MathUtils.lerp(wristRadius, elbowRadius, 0.34), -halfL * 0.28),
    new THREE.Vector2(THREE.MathUtils.lerp(wristRadius, elbowRadius, 0.76), halfL * 0.18),
    new THREE.Vector2(elbowRadius * 1.03, halfL * 0.68),
    new THREE.Vector2(elbowRadius * 0.96, halfL),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(1.0, 1.0, 0.80);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedFirstPersonHand(
  side: 'right' | 'left',
  gloveMat: THREE.Material,
  padMat: THREE.Material,
  knuckleTrimMat: THREE.Material,
  isCuppingSidearm: boolean
): THREE.Group {
  const hand = new THREE.Group();
  const s = side === 'right' ? 1 : -1;

  // Contoured anatomical palm + sculpted beveled dorsal armor plate (black tactical glove)
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.0235, 0.040, 8, 14), gloveMat);
  palm.rotation.x = Math.PI / 2;
  palm.scale.set(1.08, 1.0, 0.68);
  hand.add(palm);

  const backPlateGeo = makeBeveledReceiverGeometry(0.036, 0.0095, 0.034);
  const backPlate = new THREE.Mesh(backPlateGeo, knuckleTrimMat);
  backPlate.position.set(s * 0.003, 0.0155, 0.002);
  hand.add(backPlate);

  // Tactile armored knuckle guard bridge across metacarpals
  const knuckleGuard = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0095, 0.036, 6, 12),
    knuckleTrimMat
  );
  knuckleGuard.rotation.z = Math.PI / 2;
  knuckleGuard.position.set(s * 0.005, 0.0185, -0.018);
  hand.add(knuckleGuard);

  // Articulated 2-joint curled fingers firmly gripping pistol grip / handguard
  const fingerCount = side === 'right' ? 3 : 4;
  for (let i = 0; i < fingerCount; i++) {
    const fZ = -0.022 - i * 0.0108;
    const fY = side === 'right' ? -0.006 - i * 0.0112 : -0.002 + i * 0.0038;
    const fingerGroup = new THREE.Group();
    const prox = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0062, 0.0165, 5, 10),
      gloveMat
    );
    const knuckleCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.0065, 8, 8),
      knuckleTrimMat
    );
    knuckleCap.position.set(0, 0.0095, 0);
    const distal = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0053, 0.0145, 5, 10),
      padMat
    );
    distal.position.set(0, -0.013, -0.007);
    distal.rotation.x = 0.65;
    fingerGroup.add(prox, knuckleCap, distal);

    if (side === 'right') {
      fingerGroup.rotation.z = Math.PI / 2 + 0.34;
      fingerGroup.position.set(-0.015, fY, fZ);
    } else if (isCuppingSidearm) {
      fingerGroup.rotation.z = Math.PI / 2 - 0.28;
      fingerGroup.position.set(0.017, -0.008 - i * 0.0108, fZ);
    } else {
      fingerGroup.rotation.x = 0.28;
      fingerGroup.rotation.z = -0.54;
      fingerGroup.position.set(0.021, 0.012, fZ + 0.018);
    }
    hand.add(fingerGroup);
  }

  // Trigger finger (right hand) extended along receiver frame / trigger guard
  if (side === 'right') {
    const triggerProx = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0056, 0.022, 5, 10),
      gloveMat
    );
    triggerProx.rotation.x = Math.PI / 2 - 0.14;
    triggerProx.position.set(0.017, 0.0155, -0.032);
    const triggerTip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0049, 0.016, 5, 10),
      padMat
    );
    triggerTip.rotation.x = Math.PI / 2 - 0.32;
    triggerTip.rotation.z = 0.38;
    triggerTip.position.set(0.011, 0.0115, -0.048);
    hand.add(triggerProx, triggerTip);
  }

  // Articulated 2-segment thumb bracing grip/handguard
  const thumbBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.0072, 0.020, 5, 10), gloveMat);
  thumbBase.rotation.x = Math.PI / 2 - 0.28;
  thumbBase.rotation.z = s * 0.44;
  thumbBase.position.set(-s * 0.020, 0.0175, -0.01);
  const thumbTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0060, 0.014, 5, 10), padMat);
  thumbTip.rotation.x = Math.PI / 2 - 0.12;
  thumbTip.rotation.z = s * 0.25;
  thumbTip.position.set(-s * 0.015, 0.0235, -0.026);
  hand.add(thumbBase, thumbTip);

  hand.traverse((o) => {
    o.userData.isHandPart = true;
  });
  hand.userData.isHandPart = true;
  return hand;
}

function makeSkinFinGeometry(
  points: ReadonlyArray<readonly [number, number]>,
  thickness = 0.005
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  points.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: thickness * 0.3,
    bevelSegments: 1,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  return geo;
}

/**
 * Updates animated floating cores, gyro rings, hanging tassels, and hovering plates on skinned weapons.
 */
export function updateWeaponViewModelSkinAnimation(
  vm: WeaponViewModel | null | undefined,
  timeSec: number,
  inspectPulse = 0
): void {
  if (!vm?.skinAnimatedParts || vm.skinAnimatedParts.length === 0) return;
  const boost = 1 + inspectPulse * 1.45;
  for (let i = 0; i < vm.skinAnimatedParts.length; i++) {
    const item = vm.skinAnimatedParts[i];
    const t = timeSec * item.speed + item.phase;
    if (item.mode === 'spin_y') {
      item.obj.rotation.y = t * boost;
      item.obj.position.y = item.basePos.y + Math.sin(timeSec * 3.1 + item.phase) * item.amp;
    } else if (item.mode === 'spin_xyz') {
      item.obj.rotation.x = t * 0.72 * boost;
      item.obj.rotation.y = t * boost;
      item.obj.rotation.z = t * 0.48;
      item.obj.position.y = item.basePos.y + Math.sin(timeSec * 2.8 + item.phase) * item.amp;
    } else if (item.mode === 'orbit_ring') {
      item.obj.rotation.z = t * boost;
      item.obj.rotation.x = Math.sin(t * 0.65) * 0.42;
    } else if (item.mode === 'bob_pulse') {
      const wave = Math.sin(t);
      item.obj.position.y = item.basePos.y + wave * item.amp;
      if (item.obj.userData.expandSign) {
        item.obj.position.x =
          item.basePos.x + (item.obj.userData.expandSign as number) * (0.5 + 0.5 * wave) * item.amp * 0.9;
      }
    }
  }
}

interface SkinDecorContext {
  weaponId: WeaponId;
  weaponCategory: WeaponViewCategory;
  skinTheme: WeaponSkinTheme;
  muzzleZ: number;
  muzzleY: number;
  registerBodyPart: (...objs: THREE.Object3D[]) => void;
  registerMagPart: (...objs: THREE.Object3D[]) => void;
  registerBoltPart: (...objs: THREE.Object3D[]) => void;
  skinAnimatedParts: SkinAnimatedPart[];
}

function attachSkinSilhouetteArchitecture(ctx: SkinDecorContext): void {
  const {
    weaponId,
    weaponCategory,
    skinTheme,
    muzzleZ,
    muzzleY,
    registerBodyPart,
    registerMagPart,
    registerBoltPart,
    skinAnimatedParts,
  } = ctx;
  const pattern = skinTheme.pattern;
  if (pattern === 'standard') return;

  const isMelee = weaponCategory === 'melee';
  const isSidearm = weaponCategory === 'sidearm';
  const isSniper = weaponCategory === 'sniper';
  const isHeavy = weaponCategory === 'heavy';
  const isSmg = weaponCategory === 'smg';
  const isGhost = weaponId === 'ghost';
  const isRev = weaponId === 'sheriff';
  const isBulldog = weaponId === 'bulldog';

  const glowColor = skinTheme.emissiveColor !== 0 ? skinTheme.emissiveColor : skinTheme.accentColor;
  const glowMat = new THREE.MeshStandardMaterial({
    color: skinTheme.accentColor,
    emissive: glowColor,
    emissiveIntensity: Math.max(1.25, skinTheme.emissiveIntensity * 2.2),
    roughness: 0.14,
    metalness: 0.35,
  });

  const addAnimated = (
    obj: THREE.Object3D,
    mode: SkinAnimatedPart['mode'],
    speed = 2.0,
    amp = 0.0028,
    phase = 0
  ) => {
    skinAnimatedParts.push({
      obj,
      mode,
      basePos: obj.position.clone(),
      speed,
      amp,
      phase,
    });
  };

  // Anchor coordinates tuned so center ADS sightlines stay completely clear
  const recZ = isMelee ? -0.18 : isSidearm ? -0.14 : -0.22;
  const frontZ = isMelee ? -0.26 : isSidearm ? -0.21 : isSmg ? -0.34 : -0.40;
  const sideX = isMelee ? 0.015 : isHeavy ? 0.040 : isSidearm ? 0.025 : 0.032;
  const magZ = isBulldog ? 0.05 : isSmg ? -0.23 : isSidearm ? -0.02 : -0.19;
  const boltZ = isSidearm ? -0.13 : isBulldog ? -0.04 : weaponId === 'spectre' ? -0.31 : -0.13;

  if (pattern === 'luxury_gold') {
    const ivoryPlateMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f1ea,
      roughness: 0.22,
      metalness: 0.25,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: skinTheme.primaryColor === 0xd4af37 ? 0xf3c64f : skinTheme.primaryColor,
      roughness: 0.16,
      metalness: 0.94,
      emissive: 0x3b2a06,
      emissiveIntensity: 0.18,
    });
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: skinTheme.accentColor,
      emissive: glowColor,
      emissiveIntensity: 1.45,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.9,
      clearcoat: 1.0,
    });

    const corePos: [number, number, number] = isMelee
      ? [0, 0.024, -0.145]
      : isSidearm
      ? [0, 0.014, -0.175]
      : [0, 0.026, -0.295];
    const crystalCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(isMelee ? 0.014 : isSidearm ? 0.013 : 0.019, 0),
      crystalMat
    );
    crystalCore.name = 'skinDecor_prime_crystalCore';
    crystalCore.position.set(corePos[0], corePos[1], corePos[2]);
    crystalCore.scale.set(0.82, 1.25, 0.95);
    addAnimated(crystalCore, 'spin_y', 2.4, 0.0026);

    const gyroRing = new THREE.Mesh(
      new THREE.TorusGeometry(isMelee ? 0.019 : isSidearm ? 0.017 : 0.025, 0.0028, 8, 22),
      goldMat
    );
    gyroRing.name = 'skinDecor_prime_gyroRing';
    gyroRing.position.set(corePos[0], corePos[1], corePos[2]);
    addAnimated(gyroRing, 'orbit_ring', 1.85, 0.001);
    registerBodyPart(crystalCore, gyroRing);

    const wingGeo = makeSkinFinGeometry(
      [
        [0, -0.016],
        [isMelee ? 0.12 : isSidearm ? 0.11 : 0.21, -0.008],
        [isMelee ? 0.14 : isSidearm ? 0.13 : 0.24, 0.015],
        [0.02, 0.022],
      ],
      0.0055
    );
    const wingL = new THREE.Mesh(wingGeo, ivoryPlateMat);
    wingL.name = 'skinDecor_prime_wingL';
    wingL.position.set(-sideX, isMelee ? 0.026 : 0.014, frontZ + 0.05);
    wingL.rotation.z = 0.18;
    const wingR = wingL.clone();
    wingR.name = 'skinDecor_prime_wingR';
    wingR.position.x = sideX;
    wingR.rotation.z = -0.18;
    registerBodyPart(wingL, wingR);

    if (isMelee) {
      const goldSpine = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.009, 0.22), goldMat);
      goldSpine.name = 'skinDecor_prime_bladeSpine';
      goldSpine.position.set(0, 0.052, -0.245);
      goldSpine.rotation.x = 0.16;
      const goldGuard = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), goldMat);
      goldGuard.name = 'skinDecor_prime_bolsterPrism';
      goldGuard.scale.set(1.4, 0.9, 0.65);
      goldGuard.position.set(0, 0.008, -0.114);
      registerBodyPart(goldSpine, goldGuard);
    } else {
      const muzzleCrown = new THREE.Mesh(
        new THREE.CylinderGeometry(isSidearm ? 0.02 : 0.024, isSidearm ? 0.018 : 0.02, 0.044, 6),
        goldMat
      );
      muzzleCrown.name = 'skinDecor_prime_muzzleCrown';
      muzzleCrown.rotation.x = Math.PI / 2;
      muzzleCrown.position.set(0, muzzleY, muzzleZ + 0.02);
      registerBodyPart(muzzleCrown);

      if (!isSidearm && !isSniper) {
        const opticWingGeo = new THREE.BoxGeometry(0.007, 0.026, 0.068);
        const owL = new THREE.Mesh(opticWingGeo, goldMat);
        owL.name = 'skinDecor_prime_opticWingL';
        owL.position.set(-0.026, 0.082, -0.16);
        owL.rotation.z = 0.24;
        const owR = owL.clone();
        owR.name = 'skinDecor_prime_opticWingR';
        owR.position.x = 0.026;
        owR.rotation.z = -0.24;
        registerBodyPart(owL, owR);
      }

      const magCell = new THREE.Mesh(
        new THREE.OctahedronGeometry(isSidearm ? 0.015 : 0.022, 0),
        crystalMat
      );
      magCell.name = 'skinDecor_prime_magCore';
      magCell.position.set(0, isSidearm ? -0.12 : -0.145, magZ);
      const magGoldFrame = new THREE.Mesh(
        new THREE.BoxGeometry(isSidearm ? 0.036 : 0.042, 0.024, isSidearm ? 0.046 : 0.062),
        goldMat
      );
      magGoldFrame.name = 'skinDecor_prime_magFrame';
      magGoldFrame.position.set(0, isSidearm ? -0.105 : -0.125, magZ);
      registerMagPart(magGoldFrame, magCell);

      const boltFin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 0.045), goldMat);
      boltFin.name = 'skinDecor_prime_boltFin';
      boltFin.position.set(isSidearm ? 0 : 0.028, isSidearm ? 0.056 : 0.036, boltZ);
      registerBoltPart(boltFin);
    }
    return;
  }

  if (pattern === 'fantasy_fire') {
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1b1114,
      roughness: 0.56,
      metalness: 0.36,
      emissive: 0x260904,
      emissiveIntensity: 0.3,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xd9cbb5,
      roughness: 0.34,
      metalness: 0.14,
    });

    const hornCount = isMelee ? 2 : 2;
    for (let s = 0; s < hornCount; s++) {
      const sign = s === 0 ? -1 : 1;
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(isSidearm ? 0.01 : 0.013, isMelee ? 0.075 : 0.095, 6),
        hornMat
      );
      horn.name = `skinDecor_elderflame_horn${sign < 0 ? 'L' : 'R'}`;
      horn.position.set(
        sign * (isMelee ? 0.024 : 0.032),
        isMelee ? 0.025 : 0.055,
        isMelee ? -0.11 : isSidearm ? -0.06 : -0.10
      );
      horn.rotation.x = -0.85;
      horn.rotation.z = sign * -0.35;
      registerBodyPart(horn);
    }

    const scaleCount = isMelee ? 4 : isSidearm ? 3 : 5;
    for (let i = 0; i < scaleCount; i++) {
      const tZ = (isMelee ? -0.16 : frontZ + 0.09) - i * (isMelee ? 0.038 : 0.046);
      const scalePlate = new THREE.Mesh(
        new THREE.ConeGeometry(isSidearm ? 0.016 : 0.022, 0.045, 5),
        i % 2 === 0 ? obsidianMat : glowMat
      );
      scalePlate.name = `skinDecor_elderflame_scale_${i}`;
      scalePlate.position.set(0, isMelee ? 0.048 : muzzleY + 0.026, tZ);
      scalePlate.rotation.x = -0.58;
      scalePlate.scale.set(1.15, 1, 0.65);
      registerBodyPart(scalePlate);
    }

    const emberOrb = new THREE.Mesh(
      new THREE.SphereGeometry(isMelee ? 0.013 : 0.017, 10, 10),
      glowMat
    );
    emberOrb.name = 'skinDecor_elderflame_emberCore';
    emberOrb.position.set(0, isMelee ? 0.022 : muzzleY, isMelee ? -0.15 : muzzleZ + 0.045);
    addAnimated(emberOrb, 'bob_pulse', 4.6, 0.0022);
    registerBodyPart(emberOrb);

    if (!isMelee) {
      const jawUpper = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.065, 5), obsidianMat);
      jawUpper.name = 'skinDecor_elderflame_jawUpper';
      jawUpper.rotation.x = -Math.PI / 2 - 0.16;
      jawUpper.position.set(0, muzzleY + 0.02, muzzleZ);
      const jawLower = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.058, 5), hornMat);
      jawLower.name = 'skinDecor_elderflame_jawLower';
      jawLower.rotation.x = -Math.PI / 2 + 0.18;
      jawLower.position.set(0, muzzleY - 0.02, muzzleZ);
      registerBodyPart(jawUpper, jawLower);

      const magClaw = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.052, 5), obsidianMat);
      magClaw.name = 'skinDecor_elderflame_magClaw';
      magClaw.rotation.x = Math.PI + 0.22;
      magClaw.position.set(0, isSidearm ? -0.13 : -0.175, magZ);
      const magEmber = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.03, 0.044), glowMat);
      magEmber.name = 'skinDecor_elderflame_magEmber';
      magEmber.position.set(0, isSidearm ? -0.10 : -0.135, magZ);
      registerMagPart(magClaw, magEmber);

      const boltCrest = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.036, 4), obsidianMat);
      boltCrest.name = 'skinDecor_elderflame_boltCrest';
      boltCrest.rotation.z = -Math.PI / 2;
      boltCrest.position.set(isSidearm ? 0 : 0.034, isSidearm ? 0.058 : 0.036, boltZ);
      registerBoltPart(boltCrest);
    }
    return;
  }

  if (pattern === 'kuronami') {
    const damascusMat = new THREE.MeshStandardMaterial({
      color: 0x20263f,
      metalness: 0.9,
      roughness: 0.22,
    });
    const tsubaCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(isMelee ? 0.032 : 0.042, isMelee ? 0.032 : 0.042, 0.012, 8),
      damascusMat
    );
    tsubaCollar.name = 'skinDecor_kuronami_tsuba';
    tsubaCollar.rotation.x = Math.PI / 2;
    tsubaCollar.position.set(0, isMelee ? 0.01 : muzzleY, isMelee ? -0.114 : frontZ + 0.09);
    const tsubaTrim = new THREE.Mesh(
      new THREE.TorusGeometry(isMelee ? 0.032 : 0.042, 0.0032, 6, 16),
      glowMat
    );
    tsubaTrim.name = 'skinDecor_kuronami_tsubaRim';
    tsubaTrim.position.copy(tsubaCollar.position);
    registerBodyPart(tsubaCollar, tsubaTrim);

    const katanaFinGeo = makeSkinFinGeometry(
      [
        [0, -0.012],
        [isMelee ? 0.16 : isSidearm ? 0.14 : 0.26, -0.004],
        [isMelee ? 0.19 : isSidearm ? 0.17 : 0.30, 0.016],
        [0.04, 0.018],
      ],
      0.0045
    );
    const finL = new THREE.Mesh(katanaFinGeo, damascusMat);
    finL.name = 'skinDecor_kuronami_finL';
    finL.position.set(-sideX, isMelee ? 0.025 : 0.018, frontZ);
    const finR = finL.clone();
    finR.name = 'skinDecor_kuronami_finR';
    finR.position.x = sideX;
    registerBodyPart(finL, finR);

    // Kusari chain links hanging cleanly off pommel / lower handguard lug
    const chainAnchorZ = isMelee ? 0.024 : frontZ - 0.04;
    const chainAnchorY = isMelee ? -0.056 : -0.028;
    const chainGroup = new THREE.Group();
    chainGroup.name = 'skinDecor_kuronami_chainTassel';
    chainGroup.position.set(0, chainAnchorY, chainAnchorZ);
    for (let c = 0; c < 3; c++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0022, 6, 12), damascusMat);
      link.name = `skinDecor_kuronami_chainLink_${c}`;
      link.position.set(0, -0.012 * c, 0);
      link.rotation.y = (c % 2) * (Math.PI * 0.5);
      chainGroup.add(link);
    }
    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 0), glowMat);
    charm.name = 'skinDecor_kuronami_spiritCharm';
    charm.position.set(0, -0.044, 0);
    chainGroup.add(charm);
    addAnimated(chainGroup, 'orbit_ring', 1.6, 0.001, 0.3);
    registerBodyPart(chainGroup);

    if (!isMelee) {
      const crescentGeo = new THREE.TorusGeometry(isSidearm ? 0.022 : 0.029, 0.0038, 6, 14, Math.PI * 1.2);
      const crescentMuzzle = new THREE.Mesh(crescentGeo, glowMat);
      crescentMuzzle.name = 'skinDecor_kuronami_crescentMuzzle';
      crescentMuzzle.position.set(0, muzzleY, muzzleZ + 0.015);
      crescentMuzzle.rotation.z = -Math.PI * 0.1;
      registerBodyPart(crescentMuzzle);

      const magWrap = new THREE.Mesh(
        new THREE.BoxGeometry(isSidearm ? 0.036 : 0.04, 0.045, isSidearm ? 0.044 : 0.062),
        glowMat
      );
      magWrap.name = 'skinDecor_kuronami_magWrap';
      magWrap.position.set(0, isSidearm ? -0.112 : -0.135, magZ);
      registerMagPart(magWrap);

      const boltLatch = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.01, 0.044), glowMat);
      boltLatch.name = 'skinDecor_kuronami_boltLatch';
      boltLatch.position.set(isSidearm ? 0 : 0.032, isSidearm ? 0.056 : 0.034, boltZ);
      registerBoltPart(boltLatch);
    }
    return;
  }

  if (pattern === 'reaver') {
    const forgedIronMat = new THREE.MeshStandardMaterial({
      color: 0x1a1724,
      metalness: 0.88,
      roughness: 0.28,
    });
    const gothicBladeGeo = makeSkinFinGeometry(
      [
        [0, -0.018],
        [isMelee ? 0.14 : isSidearm ? 0.12 : 0.22, -0.024],
        [isMelee ? 0.18 : isSidearm ? 0.16 : 0.27, 0.012],
        [0.05, 0.028],
      ],
      0.005
    );
    const bladeL = new THREE.Mesh(gothicBladeGeo, forgedIronMat);
    bladeL.name = 'skinDecor_reaver_gothicBladeL';
    bladeL.position.set(-sideX - 0.004, isMelee ? 0.025 : 0.022, frontZ + 0.03);
    bladeL.rotation.z = -0.24;
    const bladeR = bladeL.clone();
    bladeR.name = 'skinDecor_reaver_gothicBladeR';
    bladeR.position.x = sideX + 0.004;
    bladeR.rotation.z = 0.24;

    const runeSlitGeo = new THREE.BoxGeometry(0.006, 0.008, isMelee ? 0.14 : isSidearm ? 0.11 : 0.22);
    const slitL = new THREE.Mesh(runeSlitGeo, glowMat);
    slitL.name = 'skinDecor_reaver_runeSlitL';
    slitL.position.set(-sideX, isMelee ? 0.024 : 0.018, frontZ + 0.02);
    const slitR = slitL.clone();
    slitR.name = 'skinDecor_reaver_runeSlitR';
    slitR.position.x = sideX;

    const wraithCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(isMelee ? 0.014 : 0.017, 0),
      glowMat
    );
    wraithCore.name = 'skinDecor_reaver_wraithCore';
    wraithCore.position.set(0, isMelee ? 0.006 : 0.036, isMelee ? -0.114 : recZ + 0.04);
    wraithCore.scale.set(0.75, 1.35, 0.75);
    addAnimated(wraithCore, 'spin_y', -2.2, 0.0024);

    registerBodyPart(bladeL, bladeR, slitL, slitR, wraithCore);

    if (!isMelee) {
      const spikeGeo = new THREE.ConeGeometry(0.009, 0.068, 4);
      const spikeL = new THREE.Mesh(spikeGeo, forgedIronMat);
      spikeL.name = 'skinDecor_reaver_muzzleSpikeL';
      spikeL.rotation.x = -Math.PI / 2;
      spikeL.position.set(-0.02, muzzleY, muzzleZ);
      const spikeR = spikeL.clone();
      spikeR.name = 'skinDecor_reaver_muzzleSpikeR';
      spikeR.position.x = 0.02;
      registerBodyPart(spikeL, spikeR);

      const fangMag = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.062, 4), forgedIronMat);
      fangMag.name = 'skinDecor_reaver_magFang';
      fangMag.rotation.x = Math.PI;
      fangMag.position.set(0, isSidearm ? -0.135 : -0.18, magZ);
      const magRune = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.05), glowMat);
      magRune.name = 'skinDecor_reaver_magRune';
      magRune.position.set(0, isSidearm ? -0.105 : -0.138, magZ);
      registerMagPart(fangMag, magRune);

      const boltSpur = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.042, 4), glowMat);
      boltSpur.name = 'skinDecor_reaver_boltSpur';
      boltSpur.rotation.z = -Math.PI / 2;
      boltSpur.position.set(isSidearm ? 0 : 0.036, isSidearm ? 0.056 : 0.036, boltZ);
      registerBoltPart(boltSpur);
    }
    return;
  }

  if (pattern === 'iceland') {
    const glacierMat = new THREE.MeshPhysicalMaterial({
      color: 0xc2f0ff,
      emissive: glowColor,
      emissiveIntensity: 0.72,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.86,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const frostSteelMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      metalness: 0.72,
      roughness: 0.2,
    });

    const shardCoords: Array<[number, number, number, number, number]> = isMelee
      ? [
          [-0.018, 0.045, -0.16, -0.4, 0.35],
          [0.018, 0.048, -0.21, -0.45, -0.35],
          [0, 0.056, -0.28, -0.6, 0],
        ]
      : isSidearm
      ? [
          [-sideX, 0.038, -0.12, -0.5, 0.38],
          [sideX, 0.038, -0.17, -0.52, -0.38],
          [0, 0.01, -0.22, -0.7, 0],
        ]
      : [
          [-sideX, 0.042, -0.28, -0.52, 0.36],
          [sideX, 0.042, -0.34, -0.55, -0.36],
          [-sideX, 0.036, -0.44, -0.62, 0.28],
          [sideX, 0.036, -0.49, -0.64, -0.28],
        ];
    shardCoords.forEach(([sx, sy, sz, rx, rz], idx) => {
      const shard = new THREE.Mesh(
        new THREE.ConeGeometry(isMelee ? 0.013 : 0.016, isMelee ? 0.068 : 0.084, 4),
        idx % 2 === 0 ? glacierMat : frostSteelMat
      );
      shard.name = `skinDecor_iceland_shard_${idx}`;
      shard.position.set(sx, sy, sz);
      shard.rotation.set(rx, 0, rz);
      registerBodyPart(shard);
    });

    const icePrism = new THREE.Mesh(
      new THREE.OctahedronGeometry(isMelee ? 0.014 : 0.018, 0),
      glacierMat
    );
    icePrism.name = 'skinDecor_iceland_icePrism';
    icePrism.position.set(0, isMelee ? 0.025 : 0.024, isMelee ? -0.125 : recZ);
    icePrism.scale.set(0.85, 1.4, 0.85);
    addAnimated(icePrism, 'spin_xyz', 1.8, 0.0022);
    registerBodyPart(icePrism);

    if (!isMelee) {
      const muzzleIcicle = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.068, 4), glacierMat);
      muzzleIcicle.name = 'skinDecor_iceland_muzzleIcicle';
      muzzleIcicle.rotation.x = -Math.PI / 2;
      muzzleIcicle.position.set(0, muzzleY - 0.015, muzzleZ - 0.01);
      registerBodyPart(muzzleIcicle);

      const magCrystal = new THREE.Mesh(new THREE.ConeGeometry(0.021, 0.056, 4), glacierMat);
      magCrystal.name = 'skinDecor_iceland_magCrystal';
      magCrystal.rotation.x = Math.PI;
      magCrystal.position.set(0, isSidearm ? -0.13 : -0.175, magZ);
      registerMagPart(magCrystal);

      const boltCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), glacierMat);
      boltCrystal.name = 'skinDecor_iceland_boltCrystal';
      boltCrystal.position.set(isSidearm ? 0 : 0.035, isSidearm ? 0.055 : 0.036, boltZ);
      registerBoltPart(boltCrystal);
    }
    return;
  }

  if (pattern === 'araxys') {
    const bronzePlateMat = new THREE.MeshStandardMaterial({
      color: 0x3b2618,
      metalness: 0.94,
      roughness: 0.15,
      emissive: 0x2a1406,
      emissiveIntensity: 0.25,
    });
    const conduit = new THREE.Mesh(
      new THREE.CylinderGeometry(
        isMelee ? 0.007 : 0.009,
        isMelee ? 0.007 : 0.009,
        isMelee ? 0.22 : isSidearm ? 0.18 : 0.34,
        8
      ),
      glowMat
    );
    conduit.name = 'skinDecor_araxys_energyConduit';
    conduit.rotation.x = Math.PI / 2;
    conduit.position.set(0, isMelee ? 0.026 : muzzleY - 0.006, isMelee ? -0.23 : frontZ);
    registerBodyPart(conduit);

    const plateCount = isMelee ? 2 : isSidearm ? 2 : 3;
    for (let i = 0; i < plateCount; i++) {
      const pz = (isMelee ? -0.17 : frontZ + 0.1) - i * (isMelee ? 0.06 : 0.09);
      for (const sign of [-1, 1] as const) {
        const plate = new THREE.Mesh(
          new THREE.BoxGeometry(0.008, isMelee ? 0.022 : 0.03, isMelee ? 0.048 : 0.072),
          bronzePlateMat
        );
        plate.name = `skinDecor_araxys_hoverPlate_${i}_${sign < 0 ? 'L' : 'R'}`;
        plate.position.set(sign * (sideX + 0.01), isMelee ? 0.032 : 0.02, pz);
        plate.rotation.y = sign * 0.12;
        plate.rotation.z = sign * -0.14;
        plate.userData.expandSign = sign;
        addAnimated(plate, 'bob_pulse', 3.4, 0.0032, i * 0.8);
        registerBodyPart(plate);
      }
    }

    const forkProngGeo = new THREE.BoxGeometry(0.009, 0.012, isMelee ? 0.12 : 0.088);
    const prongTop = new THREE.Mesh(forkProngGeo, bronzePlateMat);
    prongTop.name = 'skinDecor_araxys_forkProngTop';
    prongTop.position.set(0, isMelee ? 0.048 : muzzleY + 0.022, isMelee ? -0.32 : muzzleZ - 0.02);
    const prongBot = new THREE.Mesh(forkProngGeo, bronzePlateMat);
    prongBot.name = 'skinDecor_araxys_forkProngBot';
    prongBot.position.set(0, isMelee ? 0.016 : muzzleY - 0.022, isMelee ? -0.32 : muzzleZ - 0.02);
    registerBodyPart(prongTop, prongBot);

    if (!isMelee) {
      const magCoil = new THREE.Mesh(
        new THREE.BoxGeometry(isSidearm ? 0.038 : 0.042, 0.036, isSidearm ? 0.048 : 0.064),
        bronzePlateMat
      );
      magCoil.name = 'skinDecor_araxys_magCoil';
      magCoil.position.set(0, isSidearm ? -0.118 : -0.15, magZ);
      const magAmber = new THREE.Mesh(
        new THREE.BoxGeometry(isSidearm ? 0.04 : 0.044, 0.012, isSidearm ? 0.05 : 0.066),
        glowMat
      );
      magAmber.name = 'skinDecor_araxys_magAmber';
      magAmber.position.set(0, isSidearm ? -0.118 : -0.15, magZ);
      registerMagPart(magCoil, magAmber);

      const boltAlien = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 0), glowMat);
      boltAlien.name = 'skinDecor_araxys_boltRib';
      boltAlien.position.set(isSidearm ? 0 : 0.034, isSidearm ? 0.056 : 0.034, boltZ);
      registerBoltPart(boltAlien);
    }
    return;
  }

  if (pattern === 'blastx') {
    const polymerOrangeMat = new THREE.MeshPhysicalMaterial({
      color: skinTheme.primaryColor,
      roughness: 0.24,
      metalness: 0.18,
      clearcoat: 0.85,
    });
    const polymerIndigoMat = new THREE.MeshPhysicalMaterial({
      color: skinTheme.secondaryColor,
      roughness: 0.28,
      metalness: 0.22,
      clearcoat: 0.72,
    });

    const ringCount = isMelee ? 2 : isSidearm ? 2 : 3;
    for (let i = 0; i < ringCount; i++) {
      const rz = (isMelee ? -0.14 : frontZ + 0.04) - i * (isMelee ? 0.075 : 0.088);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(isMelee ? 0.023 : isSidearm ? 0.024 : 0.031, 0.0052, 8, 18),
        i % 2 === 0 ? polymerOrangeMat : polymerIndigoMat
      );
      ring.name = `skinDecor_blastx_ring_${i}`;
      ring.position.set(0, isMelee ? 0.025 : muzzleY, rz);
      registerBodyPart(ring);
    }

    const orbPos: [number, number, number] = isMelee
      ? [0, 0.022, -0.13]
      : isSidearm
      ? [0, 0.014, -0.16]
      : [0, 0.022, -0.26];
    const energyOrb = new THREE.Mesh(
      new THREE.SphereGeometry(isMelee ? 0.013 : isSidearm ? 0.014 : 0.02, 14, 14),
      glowMat
    );
    energyOrb.name = 'skinDecor_blastx_energyOrb';
    energyOrb.position.set(orbPos[0], orbPos[1], orbPos[2]);
    addAnimated(energyOrb, 'spin_xyz', 3.1, 0.0022);

    const orbGyro = new THREE.Mesh(
      new THREE.TorusGeometry(isMelee ? 0.018 : isSidearm ? 0.019 : 0.026, 0.003, 8, 20),
      polymerOrangeMat
    );
    orbGyro.name = 'skinDecor_blastx_gyroRing';
    orbGyro.position.set(orbPos[0], orbPos[1], orbPos[2]);
    addAnimated(orbGyro, 'orbit_ring', 2.8, 0.001);
    registerBodyPart(energyOrb, orbGyro);

    if (!isMelee) {
      const railBumper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, isSidearm ? 0.14 : 0.24, 12),
        polymerOrangeMat
      );
      railBumper.name = 'skinDecor_blastx_railBumper';
      railBumper.rotation.x = Math.PI / 2;
      railBumper.position.set(0, -0.024, frontZ + 0.04);
      registerBodyPart(railBumper);

      const magBumper = new THREE.Mesh(
        new THREE.CylinderGeometry(isSidearm ? 0.022 : 0.028, isSidearm ? 0.024 : 0.03, 0.042, 12),
        polymerOrangeMat
      );
      magBumper.name = 'skinDecor_blastx_magBumper';
      magBumper.position.set(0, isSidearm ? -0.125 : -0.165, magZ);
      registerMagPart(magBumper);

      const boltBlock = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.018, 0.044),
        polymerOrangeMat
      );
      boltBlock.name = 'skinDecor_blastx_boltBlock';
      boltBlock.position.set(isSidearm ? 0 : 0.036, isSidearm ? 0.056 : 0.036, boltZ);
      registerBoltPart(boltBlock);
    }
    return;
  }

  if (pattern === 'recon_camo') {
    const oliveMetalMat = new THREE.MeshStandardMaterial({
      color: skinTheme.primaryColor,
      roughness: 0.56,
      metalness: 0.58,
    });
    const darkRailMat = new THREE.MeshStandardMaterial({
      color: 0x1a2028,
      roughness: 0.48,
      metalness: 0.45,
    });
    const laserLensMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 2.1,
      roughness: 0.1,
    });

    if (isMelee) {
      for (let t = 0; t < 6; t++) {
        const saw = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.014), oliveMetalMat);
        saw.name = `skinDecor_recon_sawTooth_${t}`;
        saw.position.set(0, 0.052 + t * 0.0025, -0.15 - t * 0.022);
        saw.rotation.x = 0.16;
        registerBodyPart(saw);
      }
      const lanyardStud = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.022, 10), oliveMetalMat);
      lanyardStud.name = 'skinDecor_recon_lanyardStud';
      lanyardStud.rotation.z = Math.PI / 2;
      lanyardStud.position.set(0, -0.042, 0.022);
      registerBodyPart(lanyardStud);
      return;
    }

    // Quad Picatinny side rail blocks
    const railLen = isSidearm ? 0.11 : 0.24;
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, railLen), darkRailMat);
    railL.name = 'skinDecor_recon_quadRailL';
    railL.position.set(-sideX - 0.003, muzzleY - 0.004, frontZ);
    const railR = railL.clone();
    railR.name = 'skinDecor_recon_quadRailR';
    railR.position.x = sideX + 0.003;
    registerBodyPart(railL, railR);

    // Side-mounted PEQ-15 Tactical Laser Sight Box + luminous emitter lens
    const peqBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.022, isSidearm ? 0.052 : 0.078),
      oliveMetalMat
    );
    peqBox.name = 'skinDecor_recon_peqLaser';
    peqBox.position.set(sideX + 0.014, isSidearm ? -0.014 : muzzleY + 0.012, frontZ - 0.02);

    const laserLens = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.012, 10), laserLensMat);
    laserLens.name = 'skinDecor_recon_laserLens';
    laserLens.rotation.x = Math.PI / 2;
    laserLens.position.set(
      sideX + 0.016,
      isSidearm ? -0.014 : muzzleY + 0.012,
      frontZ - (isSidearm ? 0.048 : 0.062)
    );

    const laserBeamNub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0014, 0.0014, isSidearm ? 0.08 : 0.14, 6),
      laserLensMat
    );
    laserBeamNub.name = 'skinDecor_recon_laserBeam';
    laserBeamNub.rotation.x = Math.PI / 2;
    laserBeamNub.position.set(
      sideX + 0.016,
      isSidearm ? -0.014 : muzzleY + 0.012,
      frontZ - (isSidearm ? 0.092 : 0.135)
    );
    registerBodyPart(peqBox, laserLens, laserBeamNub);

    // Under-barrel tactical vertical foregrip (primaries) or tac-light mount (sidearms)
    if (!isSidearm) {
      const foregripBase = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.044), darkRailMat);
      foregripBase.name = 'skinDecor_recon_foregripBase';
      foregripBase.position.set(0, -0.022, -0.37);
      const foregripPost = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.082, 12), oliveMetalMat);
      foregripPost.name = 'skinDecor_recon_foregrip';
      foregripPost.position.set(0, -0.065, -0.37);
      foregripPost.rotation.x = -0.12;
      registerBodyPart(foregripBase, foregripPost);

      if (!isGhost) {
        const flashHider = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.055, 8), darkRailMat);
        flashHider.name = 'skinDecor_recon_flashHider';
        flashHider.rotation.x = Math.PI / 2;
        flashHider.position.set(0, muzzleY, muzzleZ + 0.02);
        registerBodyPart(flashHider);
      }
    } else if (!isRev) {
      const tacLight = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.068, 10), darkRailMat);
      tacLight.name = 'skinDecor_recon_foregrip';
      tacLight.rotation.x = Math.PI / 2;
      tacLight.position.set(0, -0.022, -0.185);
      registerBodyPart(tacLight);
    }

    const magPullLoop = new THREE.Mesh(
      new THREE.TorusGeometry(isSidearm ? 0.014 : 0.018, 0.0038, 6, 14),
      oliveMetalMat
    );
    magPullLoop.name = 'skinDecor_recon_magPull';
    magPullLoop.rotation.y = Math.PI / 2;
    magPullLoop.position.set(0, isSidearm ? -0.138 : -0.182, magZ);
    registerMagPart(magPullLoop);

    const tacBoltKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.026, 8), oliveMetalMat);
    tacBoltKnob.name = 'skinDecor_recon_boltKnob';
    tacBoltKnob.rotation.z = Math.PI / 2;
    tacBoltKnob.position.set(isSidearm ? 0 : 0.042, isSidearm ? 0.056 : 0.036, boltZ);
    registerBoltPart(tacBoltKnob);
  }
}

/**
 * Adds sleek, non-boxy floating skin visual effects (crystals, spirit charms, gyro rings, laser emitter)
 * anchored off-center so real .vmesh silhouettes stay sharp and center ADS sightlines remain clear.
 */
function attachVmeshSkinEffects(
  weaponId: WeaponId,
  weaponCategory: WeaponViewCategory,
  skinTheme: WeaponSkinTheme,
  muzzleZ: number,
  muzzleY: number,
  registerEffectPart: (...objs: THREE.Object3D[]) => void,
  skinAnimatedParts: SkinAnimatedPart[]
): void {
  const pattern = skinTheme.pattern;
  if (pattern === 'standard') return;

  const isMelee = weaponCategory === 'melee';
  const isSidearm = weaponCategory === 'sidearm';
  const glowColor = skinTheme.emissiveColor !== 0 ? skinTheme.emissiveColor : skinTheme.accentColor;

  const fxGlowMat = new THREE.MeshStandardMaterial({
    color: skinTheme.accentColor,
    emissive: glowColor,
    emissiveIntensity: Math.max(1.4, skinTheme.emissiveIntensity * 2.1),
    roughness: 0.14,
    metalness: 0.25,
    transparent: true,
    opacity: 0.92,
  });

  const addAnim = (
    obj: THREE.Object3D,
    mode: SkinAnimatedPart['mode'],
    speed = 2.0,
    amp = 0.0024,
    phase = 0
  ) => {
    skinAnimatedParts.push({
      obj,
      mode,
      basePos: obj.position.clone(),
      speed,
      amp,
      phase,
    });
  };

  if (pattern === 'luxury_gold') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 0), fxGlowMat);
    core.name = 'vmeshFx_prime_crystal';
    core.position.set(-0.042, 0.022, isMelee ? -0.14 : isSidearm ? -0.17 : -0.27);
    core.scale.set(0.8, 1.25, 0.9);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.016, 0.0022, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0xf3c64f, metalness: 0.92, roughness: 0.18 })
    );
    ring.name = 'vmeshFx_prime_gyro';
    ring.position.copy(core.position);
    addAnim(core, 'spin_y', 2.4, 0.0022);
    addAnim(ring, 'orbit_ring', 1.85, 0.001);
    registerEffectPart(core, ring);
  } else if (pattern === 'fantasy_fire') {
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), fxGlowMat);
    ember.name = 'vmeshFx_elderflame_ember';
    ember.position.set(-0.036, isMelee ? 0.022 : muzzleY + 0.008, isMelee ? -0.15 : muzzleZ + 0.07);
    addAnim(ember, 'bob_pulse', 4.4, 0.0022);
    registerEffectPart(ember);
  } else if (pattern === 'kuronami') {
    const chainGroup = new THREE.Group();
    chainGroup.name = 'vmeshFx_kuronami_charm';
    chainGroup.position.set(-0.024, isMelee ? -0.05 : -0.034, isMelee ? -0.02 : -0.34);
    for (let c = 0; c < 2; c++) {
      const link = new THREE.Mesh(
        new THREE.TorusGeometry(0.007, 0.0018, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0x20263f, metalness: 0.9, roughness: 0.22 })
      );
      link.position.set(0, -0.01 * c, 0);
      link.rotation.y = (c % 2) * (Math.PI * 0.5);
      chainGroup.add(link);
    }
    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.009, 0), fxGlowMat);
    charm.position.set(0, -0.026, 0);
    chainGroup.add(charm);
    addAnim(chainGroup, 'orbit_ring', 1.6, 0.001, 0.3);
    registerEffectPart(chainGroup);
  } else if (pattern === 'reaver') {
    const soul = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), fxGlowMat);
    soul.name = 'vmeshFx_reaver_soul';
    soul.position.set(-0.04, isMelee ? 0.012 : 0.028, isMelee ? -0.12 : -0.19);
    soul.scale.set(0.75, 1.35, 0.75);
    addAnim(soul, 'spin_y', -2.2, 0.0024);
    registerEffectPart(soul);
  } else if (pattern === 'iceland') {
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), fxGlowMat);
    prism.name = 'vmeshFx_iceland_prism';
    prism.position.set(-0.04, 0.022, isMelee ? -0.13 : -0.22);
    prism.scale.set(0.85, 1.35, 0.85);
    addAnim(prism, 'spin_xyz', 1.8, 0.002);
    registerEffectPart(prism);
  } else if (pattern === 'araxys') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 0), fxGlowMat);
    core.name = 'vmeshFx_araxys_core';
    core.position.set(-0.04, 0.02, isMelee ? -0.15 : -0.28);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.016, 0.0022, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0x3b2618, metalness: 0.92, roughness: 0.18 })
    );
    ring.name = 'vmeshFx_araxys_ring';
    ring.position.copy(core.position);
    addAnim(core, 'spin_y', 2.8, 0.002);
    addAnim(ring, 'orbit_ring', -2.1, 0.001);
    registerEffectPart(core, ring);
  } else if (pattern === 'blastx') {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 12), fxGlowMat);
    orb.name = 'vmeshFx_blastx_orb';
    orb.position.set(-0.04, 0.02, isMelee ? -0.13 : -0.24);
    const gyro = new THREE.Mesh(
      new THREE.TorusGeometry(0.015, 0.0024, 8, 18),
      new THREE.MeshStandardMaterial({ color: skinTheme.primaryColor, roughness: 0.24, metalness: 0.2 })
    );
    gyro.name = 'vmeshFx_blastx_gyro';
    gyro.position.copy(orb.position);
    addAnim(orb, 'spin_xyz', 3.1, 0.002);
    addAnim(gyro, 'orbit_ring', 2.6, 0.001);
    registerEffectPart(orb, gyro);
  } else if (pattern === 'recon_camo' && !isMelee) {
    const laserMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 2.0,
      roughness: 0.1,
    });
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), laserMat);
    dot.name = 'vmeshFx_recon_laserDot';
    dot.position.set(0.036, isSidearm ? -0.01 : muzzleY + 0.008, isSidearm ? -0.24 : -0.44);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0012, 0.0012, isSidearm ? 0.09 : 0.16, 6),
      laserMat
    );
    beam.name = 'vmeshFx_recon_laserBeam';
    beam.rotation.x = Math.PI / 2;
    beam.position.set(0.036, dot.position.y, dot.position.z - (isSidearm ? 0.05 : 0.085));
    registerEffectPart(dot, beam);
  }
}

const VMESH_PATTERN_INDEX: Record<WeaponSkinTheme['pattern'], number> = {
  standard: 0,
  luxury_gold: 1,
  fantasy_fire: 2,
  kuronami: 3,
  reaver: 4,
  iceland: 5,
  araxys: 6,
  blastx: 7,
  recon_camo: 8,
};

/**
 * Object-space triplanar per-zone skin & AimPro tonal contrast shader for UV-less `.vmesh` weapons.
 * Separates barrel, upper receiver/slide, top sight/rail glow, and grip/stock into distinct materials
 * and renders crisp pattern/chroma finishes directly in object coordinates without requiring UV maps.
 */
export function attachVmeshSkinContrastShader(
  mat: THREE.MeshStandardMaterial,
  skinTheme: WeaponSkinTheme,
  weaponId: WeaponId | string,
  bbox?: THREE.Box3 | null
): THREE.MeshStandardMaterial {
  if (mat.userData.__rpVmeshSkinAttached) return mat;
  mat.userData.__rpVmeshSkinAttached = true;
  mat.userData.__rpSkinId = skinTheme.id;
  mat.userData.__rpSkinPattern = skinTheme.pattern;

  const hasOwnCacheKey = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey');
  const prevCacheKey = hasOwnCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
  const hasOwnCompile = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevCompile = hasOwnCompile ? mat.onBeforeCompile : null;

  const minV = bbox && !bbox.isEmpty() ? bbox.min.clone() : new THREE.Vector3(-0.04, -0.14, -0.55);
  const maxV = bbox && !bbox.isEmpty() ? bbox.max.clone() : new THREE.Vector3(0.04, 0.14, 0.22);
  const primaryCol = new THREE.Color(skinTheme.id === 'standard' ? 0x3b4658 : skinTheme.primaryColor);
  const secondaryCol = new THREE.Color(skinTheme.id === 'standard' ? 0x1d2430 : skinTheme.secondaryColor);
  const accentCol = new THREE.Color(skinTheme.id === 'standard' ? 0xd9a441 : skinTheme.accentColor);
  const emissiveCol = new THREE.Color(
    skinTheme.emissiveColor !== 0 ? skinTheme.emissiveColor : skinTheme.accentColor
  );
  const patternMode = VMESH_PATTERN_INDEX[skinTheme.pattern] ?? 0;
  const isMelee = weaponId === 'knife';
  const emissiveStrength =
    skinTheme.id === 'standard' ? 0.55 : Math.max(0.95, skinTheme.emissiveIntensity * 1.45);

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    const tag = `vmesh_skin_v2_${skinTheme.id}_${weaponId}`;
    return base ? `${base}_${tag}` : tag;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(mat, shader, renderer);
    if (!shader.fragmentShader.includes('#include <lights_fragment_end>')) return;

    shader.uniforms.uVmeshMin = { value: minV };
    shader.uniforms.uVmeshMax = { value: maxV };
    shader.uniforms.uSkinPrimary = { value: primaryCol };
    shader.uniforms.uSkinSecondary = { value: secondaryCol };
    shader.uniforms.uSkinAccent = { value: accentCol };
    shader.uniforms.uSkinEmissive = { value: emissiveCol };
    shader.uniforms.uSkinParams = {
      value: new THREE.Vector4(
        patternMode,
        skinTheme.roughness,
        skinTheme.metalness,
        emissiveStrength
      ),
    };
    shader.uniforms.uIsMelee = { value: isMelee ? 1.0 : 0.0 };

    if (!shader.vertexShader.includes('vVmeshLocalPos')) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vVmeshLocalPos;
varying vec3 vVmeshLocalNorm;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vVmeshLocalPos = position;
vVmeshLocalNorm = normalize(objectNormal);`
        );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
varying vec3 vVmeshLocalPos;
varying vec3 vVmeshLocalNorm;
uniform vec3 uVmeshMin;
uniform vec3 uVmeshMax;
uniform vec3 uSkinPrimary;
uniform vec3 uSkinSecondary;
uniform vec3 uSkinAccent;
uniform vec3 uSkinEmissive;
uniform vec4 uSkinParams;
uniform float uIsMelee;
float vmHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}`
    );

    if (shader.fragmentShader.includes('#include <color_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 vmSpan = max(uVmeshMax - uVmeshMin, vec3(0.02));
vec3 vmNp = clamp((vVmeshLocalPos - uVmeshMin) / vmSpan, 0.0, 1.0);
float vmCenter = 1.0 - smoothstep(0.06, 0.24, abs(vmNp.x - 0.5));
float vmTopRail = smoothstep(0.68, 0.84, vmNp.y) * vmCenter;
float vmGripZone = (1.0 - smoothstep(0.24, 0.45, vmNp.y)) * smoothstep(0.26, 0.46, vmNp.z);
float vmBarrelZone = (1.0 - smoothstep(0.18, 0.34, vmNp.z)) * smoothstep(0.40, 0.56, vmNp.y);
float vmSightTip = smoothstep(0.82, 0.94, vmNp.y) * (1.0 - smoothstep(0.03, 0.11, abs(vmNp.x - 0.5))) * (step(vmNp.z, 0.18) + step(0.76, vmNp.z));
float vmPattern = uSkinParams.x;

vec3 vmZoneAlbedo = mix(uSkinPrimary, uSkinSecondary, vmGripZone * 0.82);
float vmZoneGlow = 0.0;

if (vmPattern < 0.5) {
  // Standard: crisp two-tone receiver, machined steel barrel, matte grip, subtle glowing sight posts
  vmZoneAlbedo = mix(uSkinPrimary, vec3(0.11, 0.13, 0.17), vmGripZone * 0.85);
  vmZoneAlbedo = mix(vmZoneAlbedo, vec3(0.28, 0.33, 0.41), vmBarrelZone * 0.55);
  vmZoneAlbedo = mix(vmZoneAlbedo, uSkinAccent, vmTopRail * 0.14);
  vmZoneGlow = clamp(vmSightTip, 0.0, 1.0) * 0.85;
} else if (vmPattern < 1.5) {
  // Prime (luxury_gold): clean pearl/obsidian split + diagonal gold filigree + cyan rail pinline
  float diag = smoothstep(0.35, 0.65, fract((vmNp.z * 3.8 + vmNp.y * 2.1)));
  float railBeam = smoothstep(0.60, 0.72, vmNp.y) * (1.0 - smoothstep(0.72, 0.82, vmNp.y));
  vmZoneAlbedo = mix(uSkinPrimary, uSkinSecondary, smoothstep(0.42, 0.58, vmNp.y) * 0.45 + vmGripZone * 0.7);
  vmZoneAlbedo = mix(vmZoneAlbedo, uSkinAccent, diag * 0.46 + vmBarrelZone * 0.32);
  vmZoneGlow = clamp(railBeam * 1.15 + vmSightTip * 1.25, 0.0, 1.5);
} else if (vmPattern < 2.5) {
  // Elderflame (fantasy_fire): dark scale ridges + pulsing glowing magma fissures
  float scaleN = sin(vmNp.z * 36.0 + sin(vmNp.y * 22.0) * 1.8) * cos(vmNp.y * 28.0);
  float vein = smoothstep(0.74, 0.95, abs(scaleN));
  vmZoneAlbedo = mix(uSkinSecondary, uSkinPrimary, 0.35 + 0.45 * smoothstep(-0.3, 0.6, scaleN));
  vmZoneAlbedo = mix(vmZoneAlbedo, uSkinAccent, vein * 0.7);
  vmZoneGlow = clamp(vein * 1.25 + vmSightTip, 0.0, 1.5);
} else if (vmPattern < 3.5) {
  // Kuronami: flowing indigo/slate Damascus waves + violet seam
  float damascus = 0.5 + 0.5 * sin(vmNp.z * 42.0 + sin(vmNp.y * 18.0 + vmNp.x * 12.0) * 2.4);
  float seam = smoothstep(0.56, 0.63, vmNp.y) * (1.0 - smoothstep(0.63, 0.70, vmNp.y));
  vmZoneAlbedo = mix(uSkinPrimary, uSkinSecondary, damascus * 0.65 + vmGripZone * 0.5);
  vmZoneAlbedo = mix(vmZoneAlbedo, uSkinAccent, seam * 0.55);
  vmZoneGlow = clamp(seam * 1.05 + vmSightTip, 0.0, 1.4);
} else if (vmPattern < 4.5) {
  // Reaver: obsidian-plum gradient + cursed spectral edge veins
  float cursed = smoothstep(0.68, 0.92, sin(vmNp.z * 24.0 - vmNp.y * 19.0) * 0.5 + 0.5);
  float edgeGlow = pow(1.0 - abs(dot(normalize(vVmeshLocalNorm), vec3(0.0, 0.0, 1.0))), 2.2);
  vmZoneAlbedo = mix(uSkinPrimary, uSkinSecondary, vmGripZone * 0.75 + vmBarrelZone * 0.35);
  vmZoneAlbedo = mix(vmZoneAlbedo, uSkinAccent, cursed * 0.42);
  vmZoneGlow = clamp(cursed * 0.7 + edgeGlow * 0.55 + vmSightTip, 0.0, 1.4);
} else if (vmPattern < 5.5) {
  // Iceland: faceted angular glacier crystals + icy cyan specular rim
  vec3 cell = floor(vmNp * vec3(10.0, 14.0, 20.0));
  float facet = vmHash(cell);
  vmZoneAlbedo = mix(uSkinPrimary, uSkinSecondary, facet * 0.65);
  vmZoneAlbedo = mix(vmZoneAlbedo, uSkinAccent, smoothstep(0.78, 0.98, facet) * 0.6);
  vmZoneGlow = clamp(smoothstep(0.84, 1.0, facet) * 0.8 + vmTopRail * 0.55 + vmSightTip, 0.0, 1.4);
} else if (vmPattern < 6.5) {
  // Araxys: dark bronze alien hex-lattice + hot plasma seam
  float hexWave = abs(sin(vmNp.z * 38.0) * sin(vmNp.y * 38.0 + vmNp.z * 14.0));
  float seam = 1.0 - smoothstep(0.06, 0.18, hexWave);
  vmZoneAlbedo = mix(uSkinPrimary, uSkinSecondary, vmGripZone * 0.65);
  vmZoneAlbedo = mix(vmZoneAlbedo, uSkinAccent, seam * 0.65);
  vmZoneGlow = clamp(seam * 1.2 + vmSightTip, 0.0, 1.5);
} else if (vmPattern < 7.5) {
  // BlastX: crisp toy-tech tactical polymer color blocking + vibrant accent stripes
  float stripe = step(0.66, fract(vmNp.z * 4.5));
  vmZoneAlbedo = mix(uSkinPrimary, uSkinSecondary, step(0.45, vmNp.z) * 0.55 + vmGripZone * 0.7);
  vmZoneAlbedo = mix(vmZoneAlbedo, uSkinAccent, stripe * 0.62 + vmTopRail * 0.35);
  vmZoneGlow = clamp(vmSightTip * 1.15 + stripe * 0.32, 0.0, 1.2);
} else {
  // Recon: multi-tone military camo blocks + matte dark rail
  vec3 camoCell = floor(vmNp * vec3(5.0, 6.0, 11.0));
  float ch = vmHash(camoCell);
  vec3 camoTone = ch < 0.35 ? uSkinPrimary : (ch < 0.72 ? uSkinSecondary : uSkinAccent * 0.55);
  vmZoneAlbedo = mix(camoTone, vec3(0.10, 0.12, 0.11), vmGripZone * 0.65 + vmTopRail * 0.35);
  vmZoneGlow = clamp(vmSightTip * 0.95, 0.0, 1.1);
}

// Keep knife blade crisp metallic contrast
if (uIsMelee > 0.5) {
  float bladeZone = smoothstep(0.42, 0.64, vmNp.y);
  vmZoneAlbedo = mix(vmZoneAlbedo * 0.65, mix(uSkinPrimary, uSkinAccent, 0.42), bladeZone);
}

diffuseColor.rgb = mix(diffuseColor.rgb, vmZoneAlbedo, 0.88);`
      );
    }

    if (shader.fragmentShader.includes('#include <roughnessmap_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(mix(uSkinParams.y, 0.82, vmGripZone) - vmBarrelZone * 0.12, 0.14, 0.92);`
      );
    }

    if (shader.fragmentShader.includes('#include <metalnessmap_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
metalnessFactor = clamp(mix(uSkinParams.z, 0.10, vmGripZone) + vmBarrelZone * 0.14, 0.05, 0.95);`
      );
    }

    if (shader.fragmentShader.includes('#include <emissivemap_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance = uSkinEmissive * (vmZoneGlow * uSkinParams.w + 0.06);`
      );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
{
  float vmLuma = max(dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114)), 1e-4);
  float vmLift = clamp(0.92 + vmLuma * 0.24, 0.88, 1.24);
  reflectedLight.directDiffuse *= vmLift;
  reflectedLight.indirectDiffuse *= 1.04;
}`
    );
  };

  return mat;
}

export function buildWeaponViewModel(
  weaponId: WeaponId,
  agentId: AgentId = 'jett',
  textures?: ProceduralTextureSet,
  priority: AssetPriority = AssetPriority.CRITICAL,
  signal?: AbortSignal,
  skinIdOverride?: string,
  textureScope = 'match',
  useLegacyVmesh = true
): WeaponViewModel {
  const group = new THREE.Group();
  const traits = AGENT_VISUAL_TRAITS[agentId] || AGENT_VISUAL_TRAITS.jett;
  const skinTheme = getWeaponSkinTheme(weaponId, skinIdOverride);
  const skinTex =
    typeof document !== 'undefined' ? getWeaponSkinTexture(skinTheme, weaponId, textureScope) : null;
  const detailMaps = typeof document !== 'undefined' ? getWeaponDetailMaps(textureScope) : null;
  const fpPose = getFirstPersonWeaponPose(weaponId);

  const gunMetal = new THREE.MeshStandardMaterial({
    // Never multiply an already-colored skinTex by a dark primaryColor (causes pitch-black double darkening!)
    color: skinTex ? 0xffffff : skinTheme.id === 'standard' ? 0x3f4c60 : skinTheme.primaryColor,
    map: skinTex ?? textures?.gunMetalTexture ?? null,
    roughnessMap: detailMaps?.roughnessMap ?? null,
    bumpMap: detailMaps?.bumpMap ?? textures?.gunMetalBump ?? null,
    bumpScale: 0.003,
    roughness: detailMaps ? Math.min(0.74, skinTheme.roughness + 0.22) : skinTheme.roughness,
    metalness: Math.min(0.84, skinTheme.metalness),
    // AimPro gunSkin self-illumination keeps receiver details crisp inside shadowed angles
    emissive: skinTheme.id === 'standard' ? (skinTex ? 0x384152 : 0x2a3342) : skinTheme.emissiveColor,
    emissiveMap: skinTex ?? textures?.gunMetalTexture ?? null,
    emissiveIntensity: skinTheme.id === 'standard' ? 0.28 : Math.max(0.26, skinTheme.emissiveIntensity * 0.34),
  });
  const darkAlloy = new THREE.MeshStandardMaterial({
    color: skinTex ? 0xcfd7e3 : skinTheme.id === 'standard' ? 0x263143 : skinTheme.secondaryColor,
    map: skinTex ?? textures?.gunMetalTexture ?? null,
    roughness: Math.min(0.80, skinTheme.roughness + 0.14),
    metalness: Math.max(0.25, skinTheme.metalness - 0.12),
    emissive: 0x1e2633,
    emissiveIntensity: 0.22,
  });
  const polymer = new THREE.MeshStandardMaterial({
    color: skinTheme.id === 'standard' ? 0x222d3f : skinTheme.secondaryColor,
    map: textures?.carbonFiberTexture ?? null,
    roughness: 0.50,
    metalness: 0.28,
    emissive: 0x1a2230,
    emissiveIntensity: 0.20,
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: skinTheme.id === 'standard' ? 0xdce4ee : skinTheme.accentColor,
    roughness: 0.18,
    metalness: 0.88,
  });
  const woodGripMat = new THREE.MeshStandardMaterial({
    color: skinTheme.id === 'standard' ? 0x8b5230 : skinTex ? 0xffffff : skinTheme.primaryColor,
    map: skinTheme.id === 'standard' ? textures?.walnutWoodTexture ?? null : skinTex,
    roughness: 0.52,
    metalness: skinTheme.id === 'standard' ? 0.08 : 0.55,
    emissive: skinTheme.id === 'standard' ? 0x3b2214 : 0x242424,
    emissiveIntensity: 0.16,
  });

  const accentHex =
    skinTheme.id !== 'standard'
      ? skinTheme.accentColor
      : weaponId === 'vandal'
      ? 0xff4655
      : weaponId === 'phantom'
      ? 0x14b8a6
      : weaponId === 'sheriff'
      ? 0xf59e0b
      : weaponId === 'operator'
      ? 0xc084fc
      : weaponId === 'spectre'
      ? 0x38bdf8
      : 0x65e8cb;

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.22,
    metalness: 0.62,
    emissive: skinTheme.id !== 'standard' ? skinTheme.emissiveColor : accentHex,
    emissiveIntensity: skinTheme.id !== 'standard' ? Math.max(0.35, skinTheme.emissiveIntensity) : 0.62,
  });

  const builtArmMats = buildAgentFirstPersonArmMaterials(agentId, traits, textures, detailMaps);
  for (const vmMat of [gunMetal, darkAlloy, polymer, woodGripMat]) {
    attachAimProGameContrastShader(vmMat, 0.42);
  }

  const isSidearm =
    weaponId === 'classic' ||
    weaponId === 'shorty' ||
    weaponId === 'frenzy' ||
    weaponId === 'ghost' ||
    weaponId === 'sheriff';

  const armArchetype: FirstPersonArmArchetype =
    weaponId === 'knife'
      ? 'knife'
      : isSidearm && weaponId !== 'shorty'
      ? 'pistol'
      : 'rifle';

  const [rgX, rgY, rgZ] = fpPose.rightGripPos;
  const builtArms = buildValorantFirstPersonArms({
    archetype: armArchetype,
    rightGripPos: fpPose.rightGripPos,
    leftSupportPos: fpPose.leftSupportPos,
    materials: builtArmMats,
  });

  const rightArmGroup = builtArms.rightArmGroup;
  const proceduralRightArmParts: THREE.Object3D[] = builtArms.proceduralRightParts;
  group.add(rightArmGroup);

  const leftArmGroup: THREE.Group | null = builtArms.leftArmGroup;
  const proceduralLeftArmParts: THREE.Object3D[] = builtArms.proceduralLeftParts;
  if (leftArmGroup) {
    group.add(leftArmGroup);
  }
  group.userData.fpArmArchetype = armArchetype;
  group.userData.rightSleeveRearZ = builtArms.rightSleeveRearZ;
  group.userData.leftSleeveRearZ = builtArms.leftSleeveRearZ;

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    roughness: 0.24,
    metalness: 0.88,
    emissive: 0x3a280a,
    emissiveIntensity: 0.14,
  });

  // Dedicated animatable weapon hierarchy (weaponBodyGroup + magazineGroup + boltGroup)
  const weaponBodyGroup = new THREE.Group();
  const proceduralWeaponHolder = new THREE.Group();
  // Match the lowered .vmesh/.glb weapon vertical seat inside the hands even when procedural fallback is shown
  proceduralWeaponHolder.position.y = weaponId === 'knife' ? -0.038 : -0.042;
  if (weaponId === 'knife') {
    proceduralWeaponHolder.position.set(0.055, -0.032, -0.025);
    proceduralWeaponHolder.rotation.set(0.18, 0.92, -0.46);
  }
  const magazineGroup = new THREE.Group();
  const boltGroup = new THREE.Group();
  weaponBodyGroup.add(proceduralWeaponHolder, magazineGroup, boltGroup);
  group.add(weaponBodyGroup);

  const proceduralFallbackParts: THREE.Object3D[] = [];
  const registerBodyPart = (...objs: THREE.Object3D[]) => {
    for (const o of objs) {
      o.userData.isProceduralWeaponFallback = true;
      proceduralWeaponHolder.add(o);
      proceduralFallbackParts.push(o);
    }
  };
  const registerMagPart = (...objs: THREE.Object3D[]) => {
    for (const o of objs) {
      o.userData.isProceduralWeaponFallback = true;
      o.userData.isProceduralMagPart = true;
      magazineGroup.add(o);
      proceduralFallbackParts.push(o);
    }
  };
  const registerBoltPart = (...objs: THREE.Object3D[]) => {
    for (const o of objs) {
      o.userData.isProceduralWeaponFallback = true;
      o.userData.isProceduralBoltPart = true;
      boltGroup.add(o);
      proceduralFallbackParts.push(o);
    }
  };
  const registerEffectPart = (...objs: THREE.Object3D[]) => {
    for (const o of objs) {
      o.userData.isSkinEffectPart = true;
      weaponBodyGroup.add(o);
    }
  };

  let muzzleZ = -0.52;
  let muzzleY = 0.03;

  if (weaponId === 'knife') {
    // High-detail VALORANT Tactical Combat Blade: cord pommel ring, contoured scale grip, machined bolster, chamfered blade, serrated spine & glowing edge
    const pommelRing = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.0062, 10, 20), chrome);
    pommelRing.rotation.y = Math.PI / 2;
    pommelRing.position.set(0, -0.042, 0.022);

    const handleCore = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.135, 14), polymer);
    handleCore.rotation.x = Math.PI / 2 - 0.34;
    handleCore.position.set(0, -0.02, -0.048);

    const gripWrapParts: THREE.Object3D[] = [];
    for (let w = 0; w < 4; w++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.0175, 0.0034, 6, 14), darkAlloy);
      wrap.rotation.x = -0.34;
      wrap.position.set(0, -0.031 + w * 0.0085, -0.018 - w * 0.021);
      gripWrapParts.push(wrap);
    }

    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.058, 0.024), darkAlloy);
    bolster.position.set(0, 0.006, -0.114);
    const guardPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.052, 8), accentMat);
    guardPin.rotation.z = Math.PI / 2;
    guardPin.position.set(0, 0.006, -0.114);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.019);
    bladeShape.lineTo(0.24, -0.007);
    bladeShape.lineTo(0.31, 0.018);
    bladeShape.lineTo(0.20, 0.029);
    bladeShape.lineTo(0, 0.026);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.0028,
      bevelSegments: 2,
    });
    bladeGeo.center();
    bladeGeo.rotateY(Math.PI / 2);

    const bladeBody = new THREE.Mesh(bladeGeo, chrome);
    bladeBody.position.set(0, 0.035, -0.262);
    bladeBody.rotation.x = 0.16;

    const fullerGroove = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.006, 0.16), darkAlloy);
    fullerGroove.position.set(0, 0.038, -0.235);
    fullerGroove.rotation.x = 0.16;

    const spineTeeth: THREE.Object3D[] = [];
    for (let t = 0; t < 4; t++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.008, 0.012), gunMetal);
      tooth.position.set(0, 0.051 + t * 0.0028, -0.165 - t * 0.018);
      tooth.rotation.x = 0.16;
      spineTeeth.push(tooth);
    }

    const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.0095, 0.0065, 0.24), accentMat);
    edgeGlow.position.set(0, 0.014, -0.245);
    edgeGlow.rotation.x = 0.16;

    registerBodyPart(
      pommelRing,
      handleCore,
      ...gripWrapParts,
      bolster,
      guardPin,
      bladeBody,
      fullerGroove,
      ...spineTeeth,
      edgeGlow
    );
    muzzleZ = -0.38;
  } else if (isSidearm) {
    const isRev = weaponId === 'sheriff';
    const isShorty = weaponId === 'shorty';
    const isGhost = weaponId === 'ghost';
    const isFrenzy = weaponId === 'frenzy';

    const frameLen = isRev ? 0.28 : isShorty ? 0.26 : 0.225;
    const frame = new THREE.Mesh(
      makeBeveledReceiverGeometry(frameLen, 0.038, isShorty ? 0.05 : 0.036),
      isRev ? darkAlloy : polymer
    );
    frame.position.set(0, 0.002, -0.112);

    const grip = new THREE.Mesh(
      makeBeveledReceiverGeometry(0.052, 0.118, 0.034),
      isRev || isShorty ? woodGripMat : polymer
    );
    grip.position.set(0, -0.066, -0.022);
    grip.rotation.x = isShorty ? 0.36 : 0.28;

    const gripPanelL = new THREE.Mesh(
      new THREE.BoxGeometry(0.039, 0.088, 0.036),
      isRev || isShorty ? darkAlloy : gunMetal
    );
    gripPanelL.position.set(0, -0.064, -0.021);
    gripPanelL.rotation.x = isShorty ? 0.36 : 0.28;

    const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0042, 6, 16), darkAlloy);
    triggerGuard.rotation.y = Math.PI / 2;
    triggerGuard.position.set(0, -0.028, -0.072);

    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.018, 0.007), chrome);
    trigger.position.set(0, -0.024, -0.068);
    trigger.rotation.x = 0.35;

    const underRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.01, 0.095),
      darkAlloy
    );
    underRail.position.set(0, -0.016, -0.175);

    registerBodyPart(frame, grip, gripPanelL, triggerGuard, trigger, underRail);

    if (isShorty) {
      // Sawed-off twin side-by-side double barrels + walnut forend + break-action latch (boltGroup) + twin shells (magazineGroup)
      const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.29, 16), gunMetal);
      barrelL.rotation.x = Math.PI / 2;
      barrelL.position.set(-0.016, 0.034, -0.175);
      const barrelR = barrelL.clone();
      barrelR.position.x = 0.016;

      const forend = new THREE.Mesh(makeBeveledReceiverGeometry(0.165, 0.032, 0.052), woodGripMat);
      forend.position.set(0, 0.012, -0.172);
      const topRib = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.008, 0.27), accentMat);
      topRib.position.set(0, 0.051, -0.175);
      const frontBead = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 8, 8), accentMat);
      frontBead.position.set(0, 0.058, -0.305);
      registerBodyPart(barrelL, barrelR, forend, topRib, frontBead);

      const breakLever = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.042), chrome);
      breakLever.position.set(0, 0.048, -0.045);
      registerBoltPart(breakLever);

      for (const sx of [-0.015, 0.015]) {
        const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.058, 12), accentMat);
        hull.rotation.x = Math.PI / 2;
        hull.position.set(sx, 0.034, -0.068);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.014, 12), brassMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(sx, 0.034, -0.036);
        registerMagPart(hull, rim);
      }
      muzzleZ = -0.33;
      muzzleY = 0.036;
    } else {
      const railStripe = new THREE.Mesh(new THREE.BoxGeometry(0.043, 0.007, 0.155), accentMat);
      railStripe.position.set(0, 0.018, -0.14);
      registerBodyPart(railStripe);

      if (isRev) {
        // Sheriff: Heavy octagonal barrel + underlug shroud + swinging 6-shot cylinder (magazineGroup) + hammer (boltGroup)
        const upperBarrel = new THREE.Mesh(
          makeBeveledReceiverGeometry(0.32, 0.034, 0.034),
          chrome
        );
        upperBarrel.position.set(0, 0.042, -0.175);
        const barrelUnderlug = new THREE.Mesh(
          makeBeveledReceiverGeometry(0.20, 0.028, 0.028),
          gunMetal
        );
        barrelUnderlug.position.set(0, 0.014, -0.22);
        const ventRib = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.25), darkAlloy);
        ventRib.position.set(0, 0.061, -0.195);
        const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, 0.02), accentMat);
        frontSight.position.set(0, 0.066, -0.295);
        const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.014), darkAlloy);
        rearSight.position.set(0, 0.064, -0.042);
        registerBodyPart(upperBarrel, barrelUnderlug, ventRib, frontSight, rearSight);

        // Real 6-shot cylinder + brass rims inside magazineGroup!
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.074, 18), gunMetal);
        cyl.rotation.x = Math.PI / 2;
        cyl.position.set(0, 0.024, -0.105);
        const cylBand = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0335, 0.012, 18), chrome);
        cylBand.rotation.x = Math.PI / 2;
        cylBand.position.set(0, 0.024, -0.078);
        registerMagPart(cyl, cylBand);
        for (let c = 0; c < 6; c++) {
          const ang = (c / 6) * Math.PI * 2;
          const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 8), brassMat);
          brass.rotation.x = Math.PI / 2;
          brass.position.set(Math.cos(ang) * 0.018, 0.024 + Math.sin(ang) * 0.018, -0.065);
          registerMagPart(brass);
        }

        const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.022, 0.024), chrome);
        hammer.position.set(0, 0.056, -0.018);
        hammer.rotation.x = -0.36;
        const cylLatch = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.022), darkAlloy);
        cylLatch.position.set(-0.02, 0.028, -0.055);
        registerBoltPart(hammer, cylLatch);
      } else {
        // Classic / Ghost / Frenzy: Real reciprocating Upper Slide + Sights inside boltGroup, Real Magazine inside magazineGroup!
        const innerBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.25, 12), chrome);
        innerBarrel.rotation.x = Math.PI / 2;
        innerBarrel.position.set(0, 0.034, -0.145);
        registerBodyPart(innerBarrel);

        const slideLen = isGhost ? 0.25 : 0.24;
        const slide = new THREE.Mesh(
          makeBeveledReceiverGeometry(slideLen, 0.038, 0.038),
          isGhost ? gunMetal : gunMetal
        );
        slide.position.set(0, 0.038, -0.135);
        const chamberBlock = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.044), brassMat);
        chamberBlock.position.set(0.008, 0.045, -0.125);
        const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.012, 0.016), accentMat);
        frontSight.position.set(0, 0.062, -0.238);
        const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.014), darkAlloy);
        rearSight.position.set(0, 0.062, -0.035);
        registerBoltPart(slide, chamberBlock, frontSight, rearSight);

        // Slide rear serration ribs
        for (let r = 0; r < 4; r++) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.006), darkAlloy);
          rib.position.set(0, 0.038, -0.042 - r * 0.013);
          registerBoltPart(rib);
        }

        // Actual Pistol Magazine seated in grip + bumper pad inside magazineGroup!
        const magH = isFrenzy ? 0.165 : 0.112;
        const magBody = new THREE.Mesh(
          new THREE.BoxGeometry(0.025, magH, 0.038),
          darkAlloy
        );
        magBody.position.set(0, isFrenzy ? -0.105 : -0.072, isFrenzy ? -0.025 : -0.018);
        magBody.rotation.x = 0.28;
        const magBumper = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, 0.02, 0.048),
          isFrenzy || isGhost ? accentMat : gunMetal
        );
        magBumper.position.set(0, isFrenzy ? -0.184 : -0.126, isFrenzy ? 0.0 : -0.002);
        magBumper.rotation.x = 0.28;
        registerMagPart(magBody, magBumper);

        if (isGhost) {
          const suppressor = new THREE.Mesh(
            new THREE.CylinderGeometry(0.0185, 0.0185, 0.215, 16),
            darkAlloy
          );
          suppressor.rotation.x = Math.PI / 2;
          suppressor.position.set(0, 0.036, -0.352);
          const suppCollar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.021, 0.021, 0.024, 16),
            gunMetal
          );
          suppCollar.rotation.x = Math.PI / 2;
          suppCollar.position.set(0, 0.036, -0.255);
          const suppRing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.0205, 0.0205, 0.016, 16),
            accentMat
          );
          suppRing.rotation.x = Math.PI / 2;
          suppRing.position.set(0, 0.036, -0.282);
          registerBodyPart(suppressor, suppCollar, suppRing);
        } else if (isFrenzy) {
          const comp = new THREE.Mesh(makeBeveledReceiverGeometry(0.06, 0.044, 0.038), chrome);
          comp.position.set(0, 0.034, -0.278);
          const compSlot = new THREE.Mesh(new THREE.BoxGeometry(0.041, 0.012, 0.022), accentMat);
          compSlot.position.set(0, 0.048, -0.278);
          const foreGrip = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.058, 0.03), polymer);
          foreGrip.position.set(0, -0.03, -0.205);
          foreGrip.rotation.x = -0.22;
          registerBodyPart(comp, compSlot, foreGrip);
        }
      }

      muzzleZ = isGhost ? -0.46 : isRev ? -0.32 : isFrenzy ? -0.31 : -0.27;
      muzzleY = 0.04;
    }
  } else {
    // Primary Weapons: SMGs, Shotguns, Rifles, Snipers, Heavy LMGs
    const isOp = weaponId === 'operator';
    const isMarshal = weaponId === 'marshal';
    const isOutlaw = weaponId === 'outlaw';
    const isSniper = isOp || isMarshal || isOutlaw;
    const isBucky = weaponId === 'bucky';
    const isJudge = weaponId === 'judge';
    const isSmg = weaponId === 'stinger' || weaponId === 'spectre';
    const isStinger = weaponId === 'stinger';
    const isSpectre = weaponId === 'spectre';
    const isBulldog = weaponId === 'bulldog';
    const isGuardian = weaponId === 'guardian';
    const isVandal = weaponId === 'vandal';
    const isPhantom = weaponId === 'phantom';
    const isAres = weaponId === 'ares';
    const isOdin = weaponId === 'odin';
    const isHeavy = isAres || isOdin;

    const bodyLen = isOp
      ? 0.56
      : isOdin
      ? 0.54
      : isGuardian || isMarshal || isAres
      ? 0.5
      : isSmg
      ? 0.34
      : 0.45;

    // Upper & Lower Split Receiver for authentic depth and edge catchlights
    const recGeo = makeBeveledReceiverGeometry(
      bodyLen,
      isHeavy ? 0.088 : 0.072,
      isHeavy ? 0.066 : 0.05
    );
    const receiver = new THREE.Mesh(
      recGeo,
      isSniper || isHeavy ? darkAlloy : gunMetal
    );
    receiver.position.set(0, 0.012, -0.18);

    const lowerRec = new THREE.Mesh(
      makeBeveledReceiverGeometry(bodyLen * 0.72, 0.038, isHeavy ? 0.06 : 0.046),
      darkAlloy
    );
    lowerRec.position.set(0, -0.018, -0.15);

    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.034, 0.014, bodyLen * 0.94),
      darkAlloy
    );
    topRail.position.set(0, isHeavy ? 0.062 : 0.056, -0.18);

    const sideRailL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, bodyLen * 0.46), darkAlloy);
    sideRailL.position.set(-0.028, 0.016, -0.34);
    const sideRailR = sideRailL.clone();
    sideRailR.position.x = 0.028;

    const magWell = new THREE.Mesh(
      new THREE.BoxGeometry(isHeavy ? 0.072 : 0.042, 0.036, isHeavy ? 0.105 : 0.068),
      darkAlloy
    );
    magWell.position.set(0, -0.03, isBulldog ? 0.05 : isSmg ? -0.225 : -0.19);

    const handguard = new THREE.Mesh(
      makeBeveledReceiverGeometry(
        bodyLen * 0.62,
        isHeavy ? 0.068 : 0.056,
        isHeavy ? 0.062 : 0.048
      ),
      isVandal || isMarshal || isBucky ? woodGripMat : polymer
    );
    handguard.position.set(0, 0.012, -0.36);

    const barrelLen = isOp
      ? 0.54
      : isMarshal || isGuardian
      ? 0.44
      : isOutlaw || isHeavy
      ? 0.38
      : isPhantom || isSpectre
      ? 0.3
      : isStinger
      ? 0.18
      : 0.26;
    const barrelRadius = isPhantom || isSpectre ? 0.023 : isBucky || isJudge ? 0.018 : 0.013;

    if (isOutlaw) {
      const bTop = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, barrelLen, 16), chrome);
      bTop.rotation.x = Math.PI / 2;
      bTop.position.set(0, 0.038, -0.44 - barrelLen * 0.45);
      const bBot = bTop.clone();
      bBot.position.y = 0.012;
      registerBodyPart(bTop, bBot);
    } else {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(barrelRadius, barrelRadius, barrelLen, 16),
        isPhantom || isSpectre ? darkAlloy : chrome
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.026, -0.44 - barrelLen * 0.45);
      registerBodyPart(barrel);

      if (isPhantom || isSpectre) {
        const suppRing = new THREE.Mesh(
          new THREE.CylinderGeometry(barrelRadius + 0.002, barrelRadius + 0.002, 0.018, 16),
          accentMat
        );
        suppRing.rotation.x = Math.PI / 2;
        suppRing.position.set(0, 0.026, -0.47);
        registerBodyPart(suppRing);
      }
    }

    if (isBucky) {
      const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 12), gunMetal);
      magTube.rotation.x = Math.PI / 2;
      magTube.position.set(0, -0.004, -0.45);
      registerBodyPart(magTube);
      // Ribbed pump forend moves in boltGroup on shots & reload
      const pumpTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.023, 0.023, 0.22, 14),
        woodGripMat
      );
      pumpTube.rotation.x = Math.PI / 2;
      pumpTube.position.set(0, -0.012, -0.38);
      registerBoltPart(pumpTube);
    }

    if (isVandal) {
      const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 12), gunMetal);
      gasTube.rotation.x = Math.PI / 2;
      gasTube.position.set(0, 0.044, -0.42);
      const frontSightPost = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.032, 0.022), darkAlloy);
      frontSightPost.position.set(0, 0.048, -0.58);
      registerBodyPart(gasTube, frontSightPost);
    }

    if (isVandal || isOp || isGuardian || isOdin) {
      const muzzleBrake = new THREE.Mesh(
        new THREE.BoxGeometry(isOp || isOdin ? 0.046 : 0.028, isOp || isOdin ? 0.036 : 0.024, 0.072),
        darkAlloy
      );
      muzzleBrake.position.set(0, 0.026, isOp ? -0.96 : isGuardian ? -0.82 : isOdin ? -0.78 : -0.7);
      const muzzleSlot = new THREE.Mesh(
        new THREE.BoxGeometry(isOp || isOdin ? 0.05 : 0.032, 0.012, 0.022),
        accentMat
      );
      muzzleSlot.position.copy(muzzleBrake.position);
      registerBodyPart(muzzleBrake, muzzleSlot);
    }

    if (isOp || isOdin || isAres) {
      const bipodL = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.24, 8), gunMetal);
      bipodL.rotation.x = Math.PI / 2;
      bipodL.position.set(-0.035, -0.024, -0.52);
      const bipodR = bipodL.clone();
      bipodR.position.x = 0.035;
      registerBodyPart(bipodL, bipodR);
    }

    // Real Ejection Bolt Carrier + Charging Handle inside boltGroup (visibly blows back & racks!)
    const boltBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.02, 0.078),
      isSniper || isVandal ? chrome : brassMat
    );
    boltBody.position.set(0.024, 0.028, isBulldog ? -0.02 : -0.14);
    const chargingHandle = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.013, 0.022),
      chrome
    );
    chargingHandle.position.set(
      isSpectre ? -0.034 : 0.038,
      isSpectre ? 0.038 : 0.034,
      isSpectre ? -0.32 : isBulldog ? -0.05 : -0.12
    );
    registerBoltPart(boltBody, chargingHandle);

    // Real Weapon Magazines placed directly inside magazineGroup (so reload drops/inserts the ACTUAL mag!)
    if (isJudge) {
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.066, 20),
        darkAlloy
      );
      drum.rotation.x = Math.PI / 2;
      drum.position.set(0, -0.076, -0.21);
      const drumHub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.072, 14),
        accentMat
      );
      drumHub.rotation.x = Math.PI / 2;
      drumHub.position.set(0, -0.076, -0.21);
      registerMagPart(drum, drumHub);
    } else if (isHeavy) {
      const boxMag = new THREE.Mesh(
        makeBeveledReceiverGeometry(0.115, 0.12, isOdin ? 0.11 : 0.086),
        darkAlloy
      );
      boxMag.position.set(0, -0.082, -0.20);
      const beltCover = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.02, 0.09), brassMat);
      beltCover.position.set(0, 0.044, -0.20);
      const boxLatch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.04), accentMat);
      boxLatch.position.set(0, -0.12, -0.20);
      registerMagPart(boxMag, beltCover, boxLatch);
    } else if (isVandal) {
      const magUpper = new THREE.Mesh(new THREE.BoxGeometry(0.033, 0.095, 0.054), darkAlloy);
      magUpper.position.set(0, -0.064, -0.19);
      magUpper.rotation.x = -0.14;
      const magLower = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.098, 0.052), woodGripMat);
      magLower.position.set(0, -0.142, -0.216);
      magLower.rotation.x = -0.38;
      const magFloor = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.058), accentMat);
      magFloor.position.set(0, -0.186, -0.236);
      magFloor.rotation.x = -0.38;
      registerMagPart(magUpper, magLower, magFloor);
    } else if (isBucky) {
      const shellCarrier = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.06, 10), accentMat);
      shellCarrier.rotation.x = Math.PI / 2;
      shellCarrier.position.set(0, -0.035, -0.18);
      const shellBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.015, 10), brassMat);
      shellBrass.rotation.x = Math.PI / 2;
      shellBrass.position.set(0, -0.035, -0.15);
      registerMagPart(shellCarrier, shellBrass);
    } else if (isOutlaw) {
      for (const sy of [0.034, 0.014]) {
        const sBody = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.075, 10), brassMat);
        sBody.rotation.x = Math.PI / 2;
        sBody.position.set(0, sy, -0.06);
        registerMagPart(sBody);
      }
    } else {
      // Phantom / Guardian / Bulldog / Spectre / Stinger / Marshal / Operator
      const magZ = isBulldog ? 0.05 : isSmg ? -0.23 : -0.19;
      const magH = isOp ? 0.125 : isMarshal ? 0.078 : isGuardian ? 0.115 : 0.158;
      const magLen = isSmg ? 0.038 : isOp ? 0.076 : 0.056;
      const magBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.033, magH, magLen),
        isOp || isPhantom ? gunMetal : polymer
      );
      magBody.position.set(0, -0.088, magZ);
      magBody.rotation.x = isSmg ? -0.26 : isBulldog ? 0.12 : -0.08;
      const magFloorplate = new THREE.Mesh(
        new THREE.BoxGeometry(0.038, 0.016, magLen + 0.008),
        accentMat
      );
      magFloorplate.position.set(0, -0.088 - magH * 0.52, magZ + (isSmg ? 0.018 : 0.006));
      magFloorplate.rotation.x = magBody.rotation.x;
      registerMagPart(magBody, magFloorplate);
    }

    const grip = new THREE.Mesh(
      makeBeveledReceiverGeometry(0.048, 0.112, 0.035),
      isVandal || isMarshal || isBucky ? woodGripMat : polymer
    );
    grip.position.set(0, -0.068, isBulldog ? -0.12 : -0.03);
    grip.rotation.x = 0.28;

    const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.004, 6, 14), darkAlloy);
    triggerGuard.rotation.y = Math.PI / 2;
    triggerGuard.position.set(0, -0.032, isBulldog ? -0.165 : -0.075);

    const stock = new THREE.Mesh(
      makeBeveledReceiverGeometry(0.20, 0.084, 0.04),
      isVandal || isMarshal || isBucky ? woodGripMat : polymer
    );
    stock.position.set(0, -0.006, 0.09);

    const cheekRiser = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.11), darkAlloy);
    cheekRiser.position.set(0, 0.036, 0.07);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(isHeavy ? 0.07 : 0.055, 0.009, bodyLen * 0.85),
      accentMat
    );
    stripe.position.set(0, 0.032, -0.19);

    registerBodyPart(
      receiver,
      lowerRec,
      topRail,
      sideRailL,
      sideRailR,
      magWell,
      handguard,
      grip,
      triggerGuard,
      stock,
      cheekRiser,
      stripe
    );

    if (isSniper) {
      const scopeLen = isOp ? 0.26 : 0.21;
      const scopeTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.021, 0.019, scopeLen, 16),
        darkAlloy
      );
      scopeTube.rotation.x = Math.PI / 2;
      scopeTube.position.set(0, 0.084, -0.17);
      const turretTop = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 12), chrome);
      turretTop.position.set(0, 0.108, -0.17);
      const scopeBell = new THREE.Mesh(
        new THREE.CylinderGeometry(isOp ? 0.032 : 0.026, 0.021, 0.064, 16),
        gunMetal
      );
      scopeBell.rotation.x = Math.PI / 2;
      scopeBell.position.set(0, 0.084, -0.17 - scopeLen * 0.5);
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(isOp ? 0.027 : 0.022, isOp ? 0.027 : 0.022, 0.008, 16),
        accentMat
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.084, -0.205 - scopeLen * 0.5);
      registerBodyPart(scopeTube, turretTop, scopeBell, lens);
    } else {
      const holoHousing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.078), darkAlloy);
      holoHousing.position.set(0, isHeavy ? 0.074 : 0.068, -0.16);
      const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0038, 10, 22), gunMetal);
      holoRing.position.set(0, isHeavy ? 0.098 : 0.088, -0.16);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 8, 8), accentMat);
      dot.position.set(0, isHeavy ? 0.098 : 0.088, -0.16);
      registerBodyPart(holoHousing, holoRing, dot);
    }

    muzzleZ = isOp ? -0.98 : isMarshal || isGuardian ? -0.84 : isOdin ? -0.8 : -0.7;
    muzzleY = 0.026;
  }

  // Always-visible glowing holographic optic reticle / luminous sight lens
  const weaponCategory: WeaponViewCategory =
    weaponId === 'knife'
      ? 'melee'
      : isSidearm
      ? 'sidearm'
      : weaponId === 'stinger' || weaponId === 'spectre'
      ? 'smg'
      : weaponId === 'bucky' || weaponId === 'judge'
      ? 'shotgun'
      : weaponId === 'marshal' || weaponId === 'outlaw' || weaponId === 'operator'
      ? 'sniper'
      : weaponId === 'ares' || weaponId === 'odin'
      ? 'heavy'
      : 'rifle';

  if (weaponId !== 'knife') {
    const opticGlowColor =
      weaponId === 'phantom' || weaponId === 'spectre' || weaponId === 'ghost'
        ? 0x18e6b8
        : weaponId === 'operator' || weaponId === 'marshal' || weaponId === 'outlaw'
        ? 0x38bdf8
        : 0xff4655;
    const reticleGlowMat = new THREE.MeshBasicMaterial({
      color: opticGlowColor,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lensGlassMat = new THREE.MeshPhysicalMaterial({
      color: opticGlowColor,
      emissive: opticGlowColor,
      emissiveIntensity: 0.42,
      transparent: true,
      opacity: 0.26,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    let opticReticleGroup: THREE.Group | null = null;
    if (weaponCategory === 'rifle' || weaponCategory === 'smg' || weaponCategory === 'heavy') {
      const opticY = (weaponCategory === 'heavy' ? 0.098 : 0.088) - 0.042;
      const opticZ = weaponCategory === 'smg' ? -0.15 : -0.175;
      opticReticleGroup = new THREE.Group();
      opticReticleGroup.name = 'opticReticleGroup';
      opticReticleGroup.position.set(0, opticY, opticZ);
      const lensDisc = new THREE.Mesh(new THREE.CircleGeometry(0.0135, 20), lensGlassMat);
      lensDisc.position.set(0, 0, 0);
      const reticleDot = new THREE.Mesh(new THREE.CircleGeometry(0.0018, 12), reticleGlowMat);
      reticleDot.position.set(0, 0, 0.001);
      const reticleRing = new THREE.Mesh(new THREE.RingGeometry(0.0082, 0.0096, 24), reticleGlowMat);
      reticleRing.position.set(0, 0, 0.001);
      lensDisc.userData.isOpticGlow = true;
      reticleDot.userData.isOpticGlow = true;
      reticleRing.userData.isOpticGlow = true;
      opticReticleGroup.add(lensDisc, reticleDot, reticleRing);
      weaponBodyGroup.add(opticReticleGroup);
    } else if (weaponCategory === 'sidearm') {
      // Glowing tritium iron sight dots attached directly to moving pistol slide (boltGroup)
      const frontTritium = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), reticleGlowMat);
      frontTritium.position.set(0, 0.064, weaponId === 'sheriff' ? -0.285 : -0.235);
      const rearL = new THREE.Mesh(new THREE.SphereGeometry(0.0021, 8, 8), reticleGlowMat);
      rearL.position.set(-0.009, 0.062, -0.036);
      const rearR = rearL.clone();
      rearR.position.x = 0.009;
      frontTritium.userData.isOpticGlow = true;
      rearL.userData.isOpticGlow = true;
      rearR.userData.isOpticGlow = true;
      boltGroup.add(frontTritium, rearL, rearR);
    }

    // Contoured detached magazine ONLY revealed when a single-piece .vmesh/.glb without split mag is active
    const animMag = new THREE.Mesh(
      makeBeveledReceiverGeometry(
        weaponCategory === 'sidearm' ? 0.042 : 0.048,
        weaponCategory === 'sidearm' ? 0.095 : 0.135,
        weaponCategory === 'heavy' ? 0.075 : 0.030
      ),
      gunMetal
    );
    animMag.position.set(
      0,
      weaponCategory === 'sidearm' ? -0.105 : -0.088,
      weaponCategory === 'sidearm' ? -0.025 : -0.195
    );
    animMag.rotation.x = weaponCategory === 'sidearm' ? 0.28 : -0.16;
    animMag.visible = false;
    animMag.userData.isReloadMag = true;
    magazineGroup.add(animMag);
  }

  const skinAnimatedParts: SkinAnimatedPart[] = [];
  attachSkinSilhouetteArchitecture({
    weaponId,
    weaponCategory,
    skinTheme,
    muzzleZ,
    muzzleY,
    registerBodyPart,
    registerMagPart,
    registerBoltPart,
    skinAnimatedParts,
  });
  attachVmeshSkinEffects(
    weaponId,
    weaponCategory,
    skinTheme,
    muzzleZ,
    muzzleY,
    registerEffectPart,
    skinAnimatedParts
  );

  const isSilenced = weaponId === 'phantom' || weaponId === 'spectre' || weaponId === 'ghost';
  const muzzleFlash = createMultiLayerMuzzleFlash(isSilenced);
  muzzleFlash.position.set(0, muzzleY, muzzleZ);
  weaponBodyGroup.add(muzzleFlash);

  const initialSlug = skinTheme.customMeshOverrides?.[weaponId] || weaponId;
  const hasSyncGlbReady = Boolean(
    getCachedWeaponGlbForSkinSync(weaponId, skinTheme.id, initialSlug)
  );
  // Hide procedural box fallback up front whenever real .vmesh or .glb loading is active on browser so boxy guns never flash
  if (hasSyncGlbReady || (useLegacyVmesh && typeof window !== 'undefined')) {
    for (const part of proceduralFallbackParts) {
      part.visible = false;
    }
  }

  // Per-weapon-class resting & ADS camera poses calibrated to VALORANT reference screenshots:
  // Rifle/LMG (Image 1), Pistol (Image 2), and Knife (Image 3) sit low in the bottom quadrant
  // with crisp sightline clearance strictly below the crosshair (Y > 56% from screen top at 70° HFOV).
  const restPos: [number, number, number] =
    weaponCategory === 'melee'
      ? [0.245, -0.145, -0.42]
      : weaponCategory === 'sidearm'
      ? [0.195, -0.128, -0.46]
      : weaponCategory === 'sniper'
      ? [0.238, -0.138, -0.44]
      : weaponCategory === 'heavy'
      ? [0.245, -0.140, -0.45]
      : [0.232, -0.132, -0.44];

  const restRot: [number, number, number] =
    weaponCategory === 'melee'
      ? [0.02, 0.0, 0.0]
      : weaponCategory === 'sidearm'
      ? [0.016, 0.095, -0.020]
      : [0.014, 0.085, -0.024];

  // Center optic reticle / front tritium post directly on camera sightline (X=0, Y=0) at full ADS
  const adsPos: [number, number, number] =
    weaponCategory === 'sidearm'
      ? [0.0, -0.064, -0.245]
      : weaponCategory === 'sniper'
      ? [0.0, -0.042, -0.24]
      : weaponCategory === 'heavy'
      ? [0.0, -0.056, -0.26]
      : [0.0, -0.046, -0.25];

  const adsRot: [number, number, number] = [0, 0, 0];

  const vmResult: WeaponViewModel = {
    group,
    muzzleFlash,
    weaponBodyGroup,
    rightArmGroup,
    leftArmGroup,
    magazineGroup,
    boltGroup,
    weaponCategory,
    skinId: skinTheme.id,
    skinPattern: skinTheme.pattern,
    skinCacheKey: `${skinTheme.id}:${skinTheme.pattern}:${skinTheme.primaryColor}:${skinTheme.secondaryColor}:${skinTheme.accentColor}:${skinTheme.emissiveColor}`,
    skinAnimatedParts,
    restPos,
    restRot,
    adsPos,
    adsRot,
    leftArmBasePos: leftArmGroup ? leftArmGroup.position.clone() : new THREE.Vector3(),
    rightArmBasePos: rightArmGroup.position.clone(),
    hasRealVmesh: false,
    hasRealGlb: false,
  };

  // Optional external 3D asset loader:
  // 1) Highest priority: skin-specific GLB /models/weapons/<weaponId>_<skinId>.glb
  // 2) Second priority: base weapon GLB /models/weapons/<weaponId>.glb (upgrades .vmesh automatically)
  // 3) Fallback real silhouette (useLegacyVmesh === true): /models/weapons/<id>.vmesh with object-space UV-less skin shader
  {
    const meshSlug = skinTheme.customMeshOverrides?.[weaponId] || weaponId;
    let loadInFlight = false;
    let glbProbeInFlight = false;

    const mountWeaponGlb = (glbAsset: WeaponGlbAsset | null): boolean => {
      if (!glbAsset || group.userData.disposed || vmResult.hasRealGlb) return false;
      for (const part of proceduralFallbackParts) {
        part.visible = false;
      }
      const existingVmesh = weaponBodyGroup.getObjectByName('realWeaponVmesh');
      if (existingVmesh) {
        weaponBodyGroup.remove(existingVmesh);
      }
      const existingGlb = weaponBodyGroup.getObjectByName('realWeaponGlb');
      if (existingGlb) {
        weaponBodyGroup.remove(existingGlb);
      }

      let glbRoot = cloneWeaponGlbScene(glbAsset);
      glbRoot.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(glbRoot);
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const targetLen = WEAPON_TARGET_LENGTH_M[weaponId] ?? 0.78;
      const needsAutoNorm =
        rawSize.x > rawSize.z * 1.15 ||
        rawSize.y > rawSize.z * 1.15 ||
        rawSize.z > targetLen * 1.38 ||
        rawSize.z < targetLen * 0.62;
      let normBox = rawBox;
      let muzzleTipLocal = glbAsset.muzzleTipLocal?.clone() ?? null;
      if (needsAutoNorm) {
        const normRes = normalizeWeaponGlbScene(glbRoot, weaponId, glbAsset.metadata);
        glbRoot = normRes.group;
        normBox = normRes.boundingBox;
        muzzleTipLocal = normRes.muzzleTipLocal;
      }

      const meta = glbAsset.metadata;
      const effectivePos: [number, number, number] = meta?.pos ?? fpPose.pos;
      // Normalized knife.glb already points along -Z, unlike vertical knife.vmesh
      const defaultGlbRot: [number, number, number] =
        weaponId === 'knife' ? [-0.18, 0.24, -0.14] : fpPose.rot;
      const effectiveRot: [number, number, number] = meta?.rot ?? defaultGlbRot;
      const effectiveScale: [number, number, number] = Array.isArray(meta?.scale)
        ? meta.scale
        : typeof meta?.scale === 'number'
        ? [meta.scale, meta.scale, meta.scale]
        : fpPose.scale;

      const applyMeshAdsAlignment = (
        meshPos: [number, number, number],
        meshScale: [number, number, number]
      ) => {
        if (weaponId === 'knife') return;
        const spec = getVmeshAdsOpticSpec(weaponId);
        const sightX = meshPos[0] + spec.railX * meshScale[0];
        const sightY = meshPos[1] + spec.opticY * meshScale[1];
        const sightZ = meshPos[2] + spec.opticZ * meshScale[2];
        const opticObj = weaponBodyGroup.getObjectByName('opticReticleGroup');
        if (opticObj) {
          opticObj.position.set(sightX, sightY, sightZ);
        }
        vmResult.adsPos = [-sightX, -sightY, spec.adsZ];
        vmResult.adsRot = [0, 0, 0];
      };

      if (meta?.adsPos) {
        vmResult.adsPos = [...meta.adsPos];
        if (meta?.adsRot) {
          vmResult.adsRot = [...meta.adsRot];
        }
      } else {
        applyMeshAdsAlignment(effectivePos, effectiveScale);
        if (meta?.adsRot) {
          vmResult.adsRot = [...meta.adsRot];
        }
      }

      glbRoot.name = 'realWeaponGlb';
      glbRoot.position.set(effectivePos[0], effectivePos[1], effectivePos[2]);
      glbRoot.rotation.set(effectiveRot[0], effectiveRot[1], effectiveRot[2]);
      glbRoot.scale.set(effectiveScale[0], effectiveScale[1], effectiveScale[2]);
      glbRoot.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
          disableRaycast(obj);
        }
      });
      weaponBodyGroup.add(glbRoot);
      weaponBodyGroup.updateMatrixWorld(true);

      // Snap muzzle flash to normalized GLB barrel tip
      if (weaponId !== 'knife') {
        const bb = !normBox.isEmpty() ? normBox : glbAsset.boundingBox;
        if (muzzleTipLocal) {
          muzzleFlash.position.set(
            effectivePos[0] + muzzleTipLocal.x * effectiveScale[0],
            effectivePos[1] + muzzleTipLocal.y * effectiveScale[1],
            effectivePos[2] + muzzleTipLocal.z * effectiveScale[2]
          );
        } else if (bb && !bb.isEmpty()) {
          const tipZ = effectivePos[2] + bb.min.z * effectiveScale[2] - 0.025;
          const tipY =
            effectivePos[1] + (bb.min.y + (bb.max.y - bb.min.y) * 0.64) * effectiveScale[1];
          muzzleFlash.position.set(effectivePos[0], tipY, tipZ);
        }
      }

      // 1) Wire embedded THREE.AnimationMixer clips (draw/equip, fire/shoot, reload, inspect, idle)
      const validClips = (glbAsset.animations || []).filter(
        (c) => c && c.tracks && c.tracks.length > 0
      );
      const clipActions: Partial<Record<WeaponGlbAnimKind, THREE.AnimationAction>> = {};
      let mixer: THREE.AnimationMixer | null = null;
      if (validClips.length > 0) {
        mixer = new THREE.AnimationMixer(glbRoot);
        for (const clip of validClips) {
          const clipName = (clip.name || '').trim();
          for (const { kind, regex } of WEAPON_GLB_CLIP_PATTERNS) {
            if (!clipActions[kind] && regex.test(clipName)) {
              const action = mixer.clipAction(clip);
              if (kind === 'idle') {
                action.setLoop(THREE.LoopRepeat, Infinity);
              } else {
                action.setLoop(THREE.LoopOnce, 1);
                action.clampWhenFinished = false;
              }
              clipActions[kind] = action;
              break;
            }
          }
        }
        if (clipActions.idle) {
          clipActions.idle.reset().play();
        }
        const prevDispose = group.userData.onDispose;
        group.userData.onDispose = () => {
          mixer?.stopAllAction();
          if (typeof prevDispose === 'function') prevDispose();
        };
      }

      let activeOneShot: THREE.AnimationAction | null = null;
      vmResult.glbMixer = mixer;
      vmResult.glbClipActions = clipActions;
      vmResult.hasGlbClip = (kind: WeaponGlbAnimKind) => Boolean(clipActions[kind]);
      vmResult.playGlbClip = (kind: WeaponGlbAnimKind, durationOverrideSec?: number): boolean => {
        const action = clipActions[kind];
        if (!action || !mixer) return false;
        if (activeOneShot && activeOneShot !== action) {
          activeOneShot.fadeOut(kind === 'fire' ? 0.04 : 0.08);
        }
        action.reset();
        action.enabled = true;
        action.setEffectiveWeight(1);
        const clipDur = action.getClip().duration;
        if (
          durationOverrideSec &&
          durationOverrideSec > 0.05 &&
          clipDur > 0.05 &&
          (kind === 'reload' || kind === 'draw')
        ) {
          action.setEffectiveTimeScale(clipDur / durationOverrideSec);
        } else {
          action.setEffectiveTimeScale(1.0);
        }
        action.play();
        if (kind !== 'idle') {
          activeOneShot = action;
        }
        mixer.update(0);
        return true;
      };
      vmResult.updateGlbMixer = (dt: number) => {
        if (mixer) {
          mixer.update(Math.max(0, dt));
        }
      };

      // 2) Fallback movable sub-mesh auto-linking (mag/magazine -> magazineGroup, bolt/slide/charging -> boltGroup)
      //    when the GLB does not have embedded reload/fire animation clips
      const linkedMagNodes: THREE.Object3D[] = [];
      const linkedBoltNodes: THREE.Object3D[] = [];
      const hasReloadClip = Boolean(clipActions.reload);
      const hasFireOrBoltClip = Boolean(clipActions.fire || clipActions.reload || clipActions.draw);

      if (!hasReloadClip || !hasFireOrBoltClip) {
        const candidateMagNodes: THREE.Object3D[] = [];
        const candidateBoltNodes: THREE.Object3D[] = [];

        const walkForMovableParts = (node: THREE.Object3D) => {
          if (node !== glbRoot) {
            const rawName = (node.name || '').trim();
            if (rawName) {
              if (!hasReloadClip && WEAPON_GLB_MAG_MESH_REGEX.test(rawName)) {
                candidateMagNodes.push(node);
                return; // don't also match children of this magazine group
              }
              if (!hasFireOrBoltClip && WEAPON_GLB_BOLT_MESH_REGEX.test(rawName)) {
                candidateBoltNodes.push(node);
                return; // don't also match children of this bolt/slide group
              }
            }
          }
          for (let i = 0; i < node.children.length; i++) {
            walkForMovableParts(node.children[i]);
          }
        };

        walkForMovableParts(glbRoot);

        if (candidateMagNodes.length > 0) {
          magazineGroup.visible = true;
          magazineGroup.position.set(0, 0, 0);
          magazineGroup.rotation.set(0, 0, 0);
          magazineGroup.updateMatrixWorld(true);
          for (const magNode of candidateMagNodes) {
            magNode.visible = true;
            magNode.userData.isGlbLinkedMag = true;
            magazineGroup.attach(magNode);
            linkedMagNodes.push(magNode);
          }
        }

        if (candidateBoltNodes.length > 0) {
          boltGroup.visible = true;
          boltGroup.position.set(0, 0, 0);
          boltGroup.rotation.set(0, 0, 0);
          boltGroup.updateMatrixWorld(true);
          for (const boltNode of candidateBoltNodes) {
            boltNode.visible = true;
            boltNode.userData.isGlbLinkedBolt = true;
            boltGroup.attach(boltNode);
            linkedBoltNodes.push(boltNode);
          }
        }
      }

      vmResult.glbSlug = glbAsset.slug ?? weaponId;
      vmResult.glbLinkedMagNodes = linkedMagNodes;
      vmResult.glbLinkedBoltNodes = linkedBoltNodes;
      vmResult.hasRealVmesh = true;
      vmResult.hasRealGlb = true;
      return true;
    };

    const mountWeaponVmesh = (vmeshGeo: THREE.BufferGeometry | null) => {
      loadInFlight = false;
      if (group.userData.disposed || vmResult.hasRealGlb) return;
      if (!vmeshGeo) {
        if (!vmResult.hasRealVmesh) {
          for (const part of proceduralFallbackParts) {
            part.visible = true;
          }
        }
        return;
      }
      if (vmResult.hasRealVmesh) return;

      for (const part of proceduralFallbackParts) {
        part.visible = false;
      }

      if (!vmeshGeo.boundingBox) vmeshGeo.computeBoundingBox();

      const realWeaponMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: skinTex ?? textures?.gunMetalTexture ?? null,
        roughnessMap: detailMaps?.roughnessMap ?? null,
        bumpMap: detailMaps?.bumpMap ?? textures?.gunMetalBump ?? null,
        bumpScale: 0.0028,
        roughness: Math.max(0.20, skinTheme.roughness),
        metalness: skinTheme.id === 'standard' ? 0.68 : Math.min(0.88, skinTheme.metalness),
        clearcoat: skinTheme.id === 'standard' ? 0.24 : Math.min(0.84, Math.max(0.28, skinTheme.clearcoat)),
        clearcoatRoughness: 0.16,
        envMapIntensity: skinTheme.id === 'standard' ? 1.28 : 1.48,
        emissive:
          skinTheme.id === 'standard'
            ? 0x3b4454
            : skinTheme.emissiveColor !== 0
            ? skinTheme.emissiveColor
            : skinTheme.accentColor,
        emissiveIntensity:
          skinTheme.id === 'standard'
            ? 0.28
            : Math.max(0.42, skinTheme.emissiveIntensity * 0.85),
      });
      attachVmeshSkinContrastShader(realWeaponMat, skinTheme, weaponId, vmeshGeo.boundingBox);

      const realMesh = new THREE.Mesh(vmeshGeo, realWeaponMat);
      realMesh.name = 'realWeaponVmesh';
      realMesh.castShadow = true;
      realMesh.receiveShadow = true;
      realMesh.position.set(fpPose.pos[0], fpPose.pos[1], fpPose.pos[2]);
      realMesh.rotation.set(fpPose.rot[0], fpPose.rot[1], fpPose.rot[2]);
      realMesh.scale.set(fpPose.scale[0], fpPose.scale[1], fpPose.scale[2]);
      weaponBodyGroup.add(realMesh);

      if (weaponId !== 'knife') {
        const spec = getVmeshAdsOpticSpec(weaponId);
        const sightX = fpPose.pos[0] + spec.railX * fpPose.scale[0];
        const sightY = fpPose.pos[1] + spec.opticY * fpPose.scale[1];
        const sightZ = fpPose.pos[2] + spec.opticZ * fpPose.scale[2];
        const opticObj = weaponBodyGroup.getObjectByName('opticReticleGroup');
        if (opticObj) {
          opticObj.position.set(sightX, sightY, sightZ);
        }
        vmResult.adsPos = [-sightX, -sightY, spec.adsZ];
        vmResult.adsRot = [0, 0, 0];
      }

      if (weaponId !== 'knife' && vmeshGeo.boundingBox) {
        const bb = vmeshGeo.boundingBox;
        const tipZ = fpPose.pos[2] + bb.min.z * fpPose.scale[2] - 0.025;
        const tipY =
          fpPose.pos[1] + (bb.min.y + (bb.max.y - bb.min.y) * 0.64) * fpPose.scale[1];
        muzzleFlash.position.set(fpPose.pos[0], tipY, tipZ);
      }

      vmResult.hasRealVmesh = true;
    };

    const ensureVmeshLoaded = (
      reqPriority: AssetPriority = AssetPriority.CRITICAL,
      reqSignal?: AbortSignal
    ) => {
      if (vmResult.hasRealGlb || group.userData.disposed) return;

      // Priority 1: <weaponId>_<skinId>.glb -> Priority 2: <weaponId>.glb
      const syncGlb = getCachedWeaponGlbForSkinSync(weaponId, skinTheme.id, meshSlug);
      if (syncGlb && mountWeaponGlb(syncGlb)) return;

      if (
        typeof window !== 'undefined' &&
        !isWeaponGlbAllCandidatesUnavailable(weaponId, skinTheme.id, meshSlug) &&
        !glbProbeInFlight
      ) {
        glbProbeInFlight = true;
        loadWeaponGlbWithSkinPriority(
          weaponId,
          skinTheme.id,
          meshSlug,
          reqPriority,
          reqSignal
        ).then((glbAsset) => {
          glbProbeInFlight = false;
          if (!group.userData.disposed && glbAsset) {
            mountWeaponGlb(glbAsset);
          }
        });
      }

      if (vmResult.hasRealVmesh) return;

      if (useLegacyVmesh) {
        const syncGeo = getCachedWeaponVmeshSync(meshSlug);
        if (syncGeo) {
          mountWeaponVmesh(syncGeo);
          return;
        }
        if (typeof window === 'undefined' || loadInFlight) return;
        loadInFlight = true;
        loadWeaponVmesh(meshSlug, reqPriority, reqSignal).then(mountWeaponVmesh);
        return;
      }
    };

    vmResult.mountWeaponVmesh = mountWeaponVmesh;
    vmResult.ensureVmeshLoaded = ensureVmeshLoaded;
    ensureVmeshLoaded(priority, signal);
  }

  // Mount ONLY the selected character's real 3D arm/forearm/hand geometry (.glb or .vmesh)
  // onto rightArmGroup & leftArmGroup with authentic per-agent PBR textures!
  {
    const isCuppingSidearm = isSidearm && weaponId !== 'shorty';
    const hideProceduralRightArm = () => {
      for (const p of proceduralRightArmParts) p.visible = false;
    };
    const hideProceduralLeftArm = () => {
      for (const p of proceduralLeftArmParts) p.visible = false;
    };

    const buildVmeshArmMaterials = (): THREE.MeshStandardMaterial[] => {
      const slug = getAgentVmeshSlug(agentId);
      const pbrSpec = AGENT_PBR_MANIFEST[slug];
      const legacyTex = VMESH_SLUG_TEXTURES[slug];
      const fallbackDfUrl = pbrSpec?.body?.df || legacyTex?.diffuse;
      const fallbackNmUrl = pbrSpec?.body?.nm || legacyTex?.normal;
      const isRobotLike = traits.build === 'robot';
      const texAnisotropy = 8;

      const makeSlotMat = (
        slotTex: AgentSlotPbrTextures | undefined,
        fallbackColor: number,
        roughness = 0.62,
        metalness = 0.12
      ): THREE.MeshStandardMaterial => {
        const dfUrl = slotTex?.df || fallbackDfUrl;
        const nmUrl = slotTex?.nm || (slotTex?.df ? undefined : fallbackNmUrl);
        const ormUrl = slotTex?.orm;
        const emUrl = slotTex?.em;
        const readyDfImg = dfUrl ? LOADED_IMAGES.get(dfUrl) : undefined;

        const mat = new THREE.MeshStandardMaterial({
          color: readyDfImg ? 0xffffff : fallbackColor,
          roughness,
          metalness,
          envMapIntensity: isRobotLike ? 1.08 : 0.96,
          emissive: fallbackColor,
          emissiveIntensity: 0.14,
          side: THREE.DoubleSide,
        });

        const applyDiffuse = (url: string, img: HTMLImageElement) => {
          const tex = getScopedUrlTexture(textureScope, url, true, img, texAnisotropy, true);
          mat.color.setHex(0xffffff);
          mat.map = tex;
          mat.emissive.setHex(0xffffff);
          mat.emissiveMap = tex;
          mat.emissiveIntensity = 0.15;
        };

        if (dfUrl && readyDfImg) {
          applyDiffuse(dfUrl, readyDfImg);
        } else if (dfUrl && typeof window !== 'undefined') {
          fetchCachedImage(dfUrl).then(async (img) => {
            if (group.userData.disposed || signal?.aborted) return;
            if (img) {
              applyDiffuse(dfUrl, img);
              mat.needsUpdate = true;
            } else if (fallbackDfUrl && fallbackDfUrl !== dfUrl) {
              const fb = await fetchCachedImage(fallbackDfUrl);
              if (group.userData.disposed || signal?.aborted || !fb) return;
              applyDiffuse(fallbackDfUrl, fb);
              mat.needsUpdate = true;
            }
          });
        }

        if (typeof window !== 'undefined') {
          if (nmUrl) {
            const readyNm = LOADED_IMAGES.get(nmUrl);
            if (readyNm) {
              mat.normalMap = getScopedUrlTexture(textureScope, nmUrl, false, readyNm, texAnisotropy, true);
              mat.normalScale.set(0.8, 0.8);
            } else {
              fetchCachedImage(nmUrl).then((img) => {
                if (!img || group.userData.disposed || signal?.aborted) return;
                mat.normalMap = getScopedUrlTexture(textureScope, nmUrl, false, img, texAnisotropy, true);
                mat.normalScale.set(0.8, 0.8);
                mat.needsUpdate = true;
              });
            }
          }
          if (ormUrl) {
            const applyOrm = (img: HTMLImageElement) => {
              const ormTex = getScopedUrlTexture(textureScope, ormUrl, false, img, texAnisotropy, true);
              ormTex.channel = 0;
              mat.roughnessMap = ormTex;
              mat.metalnessMap = ormTex;
              mat.roughness = 0.82;
              mat.metalness = isRobotLike ? 0.50 : 0.24;
            };
            const readyOrm = LOADED_IMAGES.get(ormUrl);
            if (readyOrm) {
              applyOrm(readyOrm);
            } else {
              fetchCachedImage(ormUrl).then((img) => {
                if (!img || group.userData.disposed || signal?.aborted) return;
                applyOrm(img);
                mat.needsUpdate = true;
              });
            }
          }
          if (emUrl) {
            const applyEm = (img: HTMLImageElement) => {
              if (!isSafeEmissiveImage(emUrl, img)) return;
              const emTex = getScopedUrlTexture(textureScope, emUrl, true, img, texAnisotropy, true);
              mat.emissive.setHex(0xffffff);
              mat.emissiveMap = emTex;
              mat.emissiveIntensity = 0.55;
            };
            const readyEm = LOADED_IMAGES.get(emUrl);
            if (readyEm) {
              applyEm(readyEm);
            } else {
              fetchCachedImage(emUrl).then((img) => {
                if (!img || group.userData.disposed || signal?.aborted) return;
                applyEm(img);
                mat.needsUpdate = true;
              });
            }
          }
        }

        attachAimProGameContrastShader(mat, 0.36);
        return mat;
      };

      const bodyMat = makeSlotMat(pbrSpec?.body, traits.sleeveHex, isRobotLike ? 0.44 : 0.62, isRobotLike ? 0.38 : 0.12);
      const fpMat = pbrSpec?.fp?.df
        ? makeSlotMat(pbrSpec.fp, traits.sleeveHex, 0.58, 0.14)
        : bodyMat;
      const prop1Mat = pbrSpec?.prop1?.df
        ? makeSlotMat(pbrSpec.prop1, traits.signatureGlowHex, 0.52, 0.22)
        : bodyMat;
      const prop2Mat = pbrSpec?.prop2?.df
        ? makeSlotMat(pbrSpec.prop2, traits.signatureGlowHex, 0.52, 0.22)
        : prop1Mat;

      // Indexed by vmesh matCategory (0=body, 1=head, 2=hair, 3=eye, 4=fp, 5=prop1, 6=prop2)
      return [bodyMat, bodyMat, bodyMat, bodyMat, fpMat, prop1Mat, prop2Mat];
    };

    const mountArmMeshPair = (
      rightGeo: THREE.BufferGeometry | null,
      rightMat: THREE.Material | THREE.Material[] | null,
      leftGeo: THREE.BufferGeometry | null,
      leftMat: THREE.Material | THREE.Material[] | null
    ): boolean => {
      if (group.userData.disposed || (!rightGeo && !leftGeo)) return false;
      let mountedAny = false;

      if (rightGeo && rightMat) {
        const prevR = rightArmGroup.getObjectByName('extractedAgentRightArm');
        if (prevR) rightArmGroup.remove(prevR);

        const armMeshR = new THREE.Mesh(rightGeo, rightMat);
        armMeshR.name = 'extractedAgentRightArm';
        armMeshR.frustumCulled = false;
        armMeshR.castShadow = false;
        armMeshR.receiveShadow = true;
        armMeshR.userData.isHandPart = true;
        armMeshR.userData.isExtractedAgentArm = true;
        armMeshR.userData.extractedAgentId = agentId;

        armMeshR.rotation.order = 'YXZ';
        if (isCuppingSidearm) {
          // Two-handed sidearm right hand: palm (-X) grips right side of grip, elbow angles cleanly down-right (+X pitch, +Y yaw)
          armMeshR.position.set(rgX + 0.018, rgY - 0.016, rgZ + 0.030);
          armMeshR.rotation.set(0.28, 0.24, 0.42);
          armMeshR.scale.setScalar(1.04);
        } else if (weaponCategory === 'melee') {
          // Knife right fist matching reference screenshot: enters cleanly from bottom-right (+X pitch, +Y yaw),
          // rolled ~+95 deg around forearm axis so knuckles/back-of-hand (+X) face UP over handle and fingers tuck under grip
          armMeshR.position.set(rgX + 0.016, rgY - 0.006, rgZ + 0.012);
          armMeshR.rotation.set(0.18, 0.70, 1.66);
          armMeshR.scale.setScalar(1.08);
        } else {
          // Rifle/SMG/sniper right firing hand: palm (-X) seated behind pistol grip, forearm exits down-right
          armMeshR.position.set(rgX + 0.026, rgY - 0.014, rgZ + 0.032);
          armMeshR.rotation.set(0.26, 0.28, 0.24);
          armMeshR.scale.setScalar(1.04);
        }
        rightArmGroup.add(armMeshR);
        hideProceduralRightArm();
        armMeshR.updateMatrixWorld(true);
        const rBox = new THREE.Box3().setFromObject(armMeshR);
        if (Number.isFinite(rBox.max.z)) {
          group.userData.rightSleeveRearZ = rBox.max.z;
        }
        mountedAny = true;
      }

      if (leftArmGroup && fpPose.leftSupportPos && leftGeo && leftMat) {
        const [lsX, lsY, lsZ] = fpPose.leftSupportPos;
        const prevL = leftArmGroup.getObjectByName('extractedAgentLeftArm');
        if (prevL) leftArmGroup.remove(prevL);

        const armMeshL = new THREE.Mesh(leftGeo, leftMat);
        armMeshL.name = 'extractedAgentLeftArm';
        armMeshL.frustumCulled = false;
        armMeshL.castShadow = false;
        armMeshL.receiveShadow = true;
        armMeshL.userData.isHandPart = true;
        armMeshL.userData.isExtractedAgentArm = true;
        armMeshL.userData.extractedAgentId = agentId;

        armMeshL.rotation.order = 'YXZ';
        if (isCuppingSidearm) {
          // Sidearm left support hand: palm (+X) cups left flank of grip, thumb (+Y) rides up-forward along slide
          armMeshL.position.set(lsX - 0.016, lsY - 0.018, lsZ + 0.028);
          armMeshL.rotation.set(0.30, -0.42, 0.50);
          armMeshL.scale.setScalar(1.02);
        } else if (weaponCategory === 'melee') {
          // Knife left guard hand matching reference screenshot: enters steeply up-right from bottom-left corner
          // (+X pitch puts elbow down-left, -Y yaw points fingers up-right, roll ~-1.44 puts back-of-hand up-left & thumb lower-right)
          armMeshL.position.set(lsX, lsY, lsZ);
          armMeshL.rotation.set(0.44, -0.74, -1.44);
          armMeshL.scale.setScalar(1.08);
        } else {
          // Rifle/SMG left support hand: palm (+X) rolled +0.96 rad to face UP-RIGHT cradling underside of handguard,
          // thumb (+Y) along left flank, forearm angling down-left off screen
          armMeshL.position.set(lsX - 0.002, lsY - 0.008, lsZ + 0.020);
          armMeshL.rotation.set(0.32, -0.46, 0.96);
          armMeshL.scale.setScalar(1.04);
        }
        leftArmGroup.add(armMeshL);
        hideProceduralLeftArm();
        armMeshL.updateMatrixWorld(true);
        const lBox = new THREE.Box3().setFromObject(armMeshL);
        if (Number.isFinite(lBox.max.z)) {
          group.userData.leftSleeveRearZ = lBox.max.z;
        }
        mountedAny = true;
      }

      if (mountedAny) {
        vmResult.hasRealAgentArms = true;
      }
      return mountedAny;
    };

    const cloneGlbArmMaterial = (
      mat: THREE.Material | THREE.Material[]
    ): THREE.Material | THREE.Material[] => {
      const upgradeOne = (m: THREE.Material): THREE.Material => {
        const cloned = m.clone();
        cloned.side = THREE.DoubleSide;
        if (cloned instanceof THREE.MeshStandardMaterial) {
          cloned.envMapIntensity = Math.max(0.88, cloned.envMapIntensity || 0.88);
          attachAimProGameContrastShader(cloned, 0.34);
        }
        return cloned;
      };
      return Array.isArray(mat) ? mat.map(upgradeOne) : upgradeOne(mat);
    };

    const mountAgentArmGlb = (glbScene: THREE.Object3D): boolean => {
      if (group.userData.disposed || signal?.aborted) return false;
      const extracted: ExtractedGlbArms = extractAgentGlbArmParts(glbScene);
      if (!extracted.right && !extracted.left) return false;
      return mountArmMeshPair(
        extracted.right?.geometry ?? null,
        extracted.right ? cloneGlbArmMaterial(extracted.right.material) : null,
        extracted.left?.geometry ?? null,
        extracted.left ? cloneGlbArmMaterial(extracted.left.material) : null
      );
    };

    const mountAgentArmVmesh = (vmesh: VmeshData): boolean => {
      if (group.userData.disposed || signal?.aborted) return false;
      const rGeo = vmesh.rightArmGeometry;
      const lGeo = vmesh.leftArmGeometry;
      if (!rGeo && !lGeo) return false;
      const mats = buildVmeshArmMaterials();
      return mountArmMeshPair(rGeo, mats, lGeo, mats);
    };

    vmResult.mountAgentArmVmesh = mountAgentArmVmesh;

    // Automatically mount the active character's real 3D model arms (.glb override -> optional .glb -> official .vmesh)
    // EXCEPT for custom portrait agents (oishi, ube, ito), whose bespoke sculpted 1P arms match their exact outfits
    // (bare forearms/fingerless gloves/smartwatch, white dress shirt, rolled sleeves/sports watch/silver ring).
    if (typeof window !== 'undefined' && !signal?.aborted && !isCustomSculptedFpArmAgent(agentId)) {
      const driveArmOverride = getAgentDriveModelOverride(agentId);
      const syncOptGlb = getCachedOptionalAgentGlbSync(agentId);
      if (driveArmOverride && mountAgentArmGlb(driveArmOverride.templateGroup)) {
        // Mounted from custom Drive 3D model
      } else if (syncOptGlb && mountAgentArmGlb(syncOptGlb.scene)) {
        // Mounted from cached optional GLB
      } else {
        const mountFromVmesh = () => {
          if (group.userData.disposed || signal?.aborted || vmResult.hasRealAgentArms) return;
          const syncVmesh = getCachedAgentVmeshSync(agentId);
          if (syncVmesh) {
            mountAgentArmVmesh(syncVmesh);
          } else {
            loadAgentVmesh(agentId, priority, signal).then((vmesh) => {
              if (!vmesh || group.userData.disposed || signal?.aborted || vmResult.hasRealAgentArms) {
                return;
              }
              mountAgentArmVmesh(vmesh);
            });
          }
        };

        if (!isOptionalAgentGlbKnownUnavailable(agentId)) {
          loadOptionalAgentGlb(agentId, priority, signal)
            .then((glbAsset) => {
              if (group.userData.disposed || signal?.aborted) return;
              if (!glbAsset || !mountAgentArmGlb(glbAsset.scene)) {
                mountFromVmesh();
              }
            })
            .catch(() => {
              mountFromVmesh();
            });
        } else {
          mountFromVmesh();
        }
      }
    }
  }

  return vmResult;
}

const FACE_CANVAS_CACHE: Partial<Record<AgentId, HTMLCanvasElement>> = {};
const OUTFIT_CANVAS_CACHE: Partial<Record<AgentId, HTMLCanvasElement>> = {};

interface VmeshSlugTextureSet {
  diffuse: string;
  normal?: string;
  hair?: string;
  headDiffuse?: string;
  fpDiffuse?: string;
  eyeDiffuse?: string;
  propDiffuse?: string;
}

const VMESH_SLUG_TEXTURES: Record<string, VmeshSlugTextureSet> = {
  jett: {
    diffuse: '/sketchfab/textures/jett_df.jpg',
    normal: '/sketchfab/textures/jett_nm.jpg',
    hair: '/sketchfab/textures/jett_hair.jpg',
    headDiffuse: '/sketchfab/textures/jett_head_df.png',
    fpDiffuse: '/sketchfab/textures/jett_fp_df.png',
    eyeDiffuse: '/sketchfab/textures/jett_eye.jpg',
  },
  phoenix: {
    diffuse: '/sketchfab/textures/phoenix_df.jpg',
    normal: '/sketchfab/textures/phoenix_nm.jpg',
    hair: '/sketchfab/textures/phoenix_hair.jpg',
    headDiffuse: '/sketchfab/textures/phoenix_head_df.png',
    eyeDiffuse: '/sketchfab/textures/phoenix_eye.jpg',
  },
  sage: {
    diffuse: '/sketchfab/textures/sage_df.jpg',
    normal: '/sketchfab/textures/sage_nm.jpg',
    hair: '/sketchfab/textures/sage_hair.jpg',
    eyeDiffuse: '/sketchfab/textures/sage_eye.jpg',
  },
  raze: {
    diffuse: '/sketchfab/textures/raze_df.jpg',
    normal: '/sketchfab/textures/raze_nm.jpg',
    eyeDiffuse: '/sketchfab/textures/raze_eye.jpg',
    propDiffuse: '/sketchfab/textures/raze_prop_df.png',
  },
  sova: {
    diffuse: '/sketchfab/textures/sova_df.jpg',
    normal: '/sketchfab/textures/sova_nm.jpg',
    hair: '/sketchfab/textures/sova_hair.jpg',
    headDiffuse: '/sketchfab/textures/sova_head_df.png',
    eyeDiffuse: '/sketchfab/textures/sova_eye.jpg',
    propDiffuse: '/sketchfab/textures/sova_bow_df.png',
  },
  breach: {
    diffuse: '/sketchfab/textures/breach_df.jpg',
    normal: '/sketchfab/textures/breach_nm.jpg',
    hair: '/sketchfab/textures/breach_hair.jpg',
    headDiffuse: '/sketchfab/textures/breach_head_df.png',
    fpDiffuse: '/sketchfab/textures/breach_fp_df.png',
    eyeDiffuse: '/sketchfab/textures/breach_eye.jpg',
  },
  brimstone: {
    diffuse: '/sketchfab/textures/brimstone_df.jpg',
    normal: '/sketchfab/textures/brimstone_nm.jpg',
    eyeDiffuse: '/sketchfab/textures/brimstone_eye.jpg',
    propDiffuse: '/sketchfab/textures/brimstone_prop_df.png',
  },
  cypher: {
    diffuse: '/sketchfab/textures/cypher_df.jpg',
    normal: '/sketchfab/textures/cypher_nm.jpg',
  },
  omen: {
    diffuse: '/sketchfab/textures/omen_df.jpg',
    normal: '/sketchfab/textures/omen_nm.jpg',
  },
  viper: {
    diffuse: '/sketchfab/textures/viper_df.jpg',
    normal: '/sketchfab/textures/viper_nm.jpg',
    hair: '/sketchfab/textures/viper_hair.jpg',
    fpDiffuse: '/sketchfab/textures/viper_fp_df.png',
    eyeDiffuse: '/sketchfab/textures/viper_eye.jpg',
    propDiffuse: '/sketchfab/textures/viper_prop_df.png',
  },
  killjoy: {
    diffuse: '/sketchfab/textures/killjoy_df.jpg',
    normal: '/sketchfab/textures/killjoy_nm.jpg',
    hair: '/sketchfab/textures/killjoy_hair.jpg',
    headDiffuse: '/sketchfab/textures/killjoy_head_df.png',
    eyeDiffuse: '/sketchfab/textures/killjoy_eye.jpg',
  },
  reyna: {
    diffuse: '/sketchfab/textures/reyna_df.jpg',
    normal: '/sketchfab/textures/reyna_nm.jpg',
    hair: '/sketchfab/textures/reyna_hair.jpg',
    eyeDiffuse: '/sketchfab/textures/reyna_eye.jpg',
  },
  skye: {
    diffuse: '/sketchfab/textures/skye_df.jpg',
    normal: '/sketchfab/textures/skye_nm.jpg',
    hair: '/sketchfab/textures/skye_hair.jpg',
    eyeDiffuse: '/sketchfab/textures/skye_eye.jpg',
  },
  yoru: {
    diffuse: '/sketchfab/textures/yoru_df.jpg',
    normal: '/sketchfab/textures/yoru_nm.jpg',
    hair: '/sketchfab/textures/yoru_hair.jpg',
    eyeDiffuse: '/sketchfab/textures/yoru_eye.jpg',
  },
  kayo: {
    diffuse: '/sketchfab/textures/kayo_df.jpg',
  },
  core_male: {
    diffuse: '/sketchfab/textures/core_male_df.png',
  },
};

const DECODED_IMAGE_CACHE = new Map<string, Promise<HTMLImageElement | null>>();
const LOADED_IMAGES = new Map<string, HTMLImageElement>();

function fetchCachedImage(url: string): Promise<HTMLImageElement | null> {
  const ready = LOADED_IMAGES.get(url);
  if (ready) return Promise.resolve(ready);

  const existing = DECODED_IMAGE_CACHE.get(url);
  if (existing) return existing;

  const resolvedSrc = resolvePublicAssetUrl(url);
  const tryLoad = (attempt: number): Promise<HTMLImageElement | null> =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        if (img.naturalWidth >= 8 && img.naturalHeight >= 8) {
          LOADED_IMAGES.set(url, img);
          resolve(img);
        } else {
          resolve(null);
        }
      };
      img.onerror = () => {
        if (attempt < 1) {
          setTimeout(() => {
            tryLoad(attempt + 1).then(resolve);
          }, 250);
        } else {
          resolve(null);
        }
      };
      img.src = resolvedSrc;
    });

  const promise = tryLoad(0).then((img) => {
    if (!img) {
      // Never permanently cache failed image loads
      DECODED_IMAGE_CACHE.delete(url);
    }
    return img;
  });

  DECODED_IMAGE_CACHE.set(url, promise);
  return promise;
}

/**
 * Proactively warms an agent's 3D mesh (.vmesh or custom .glb) and primary diffuse textures
 * so clicking the agent in Lobby Agents tab or Agent Select displays them immediately on Frame 0.
 * - HIGH priority (hover): downloads .vmesh + primary body/head diffuse in parallel (including custom GLBs).
 * - LOW priority (background): streams strictly 1 asset at a time, yields to foreground traffic,
 *   and skips the 15MB oishi.glb until explicitly hovered or selected.
 */
export async function prewarmAgentAssets(
  agentId: AgentId,
  priority: AssetPriority = AssetPriority.HIGH,
  signal?: AbortSignal
): Promise<void> {
  if (typeof window === 'undefined' || signal?.aborted) return;

  if (isCustomGlbAgent(agentId)) {
    if (agentId === 'oishi' && priority >= AssetPriority.LOW) return;
    if (getCachedCustomGlbAgentSync(agentId)) return;
    await loadCustomGlbAgent(agentId, priority, signal);
    return;
  }

  const slug = getAgentVmeshSlug(agentId);
  const pbrSpec = AGENT_PBR_MANIFEST[slug];
  const primaryDiffuses: string[] = [];
  if (pbrSpec?.body?.df && !LOADED_IMAGES.has(pbrSpec.body.df)) {
    primaryDiffuses.push(pbrSpec.body.df);
  }
  if (
    pbrSpec?.head?.df &&
    pbrSpec.head.df !== pbrSpec?.body?.df &&
    !LOADED_IMAGES.has(pbrSpec.head.df)
  ) {
    primaryDiffuses.push(pbrSpec.head.df);
  }
  if (
    priority <= AssetPriority.HIGH &&
    pbrSpec?.hair?.df &&
    pbrSpec.hair.df !== pbrSpec?.body?.df &&
    !LOADED_IMAGES.has(pbrSpec.hair.df)
  ) {
    primaryDiffuses.push(pbrSpec.hair.df);
  }

  const cachedVmesh = getCachedAgentVmeshSync(agentId);
  if (cachedVmesh && primaryDiffuses.length === 0) return;

  if (priority >= AssetPriority.LOW) {
    // Background pre-warming stays ultra-gentle (1 network request at a time)
    if (!cachedVmesh) {
      if (signal?.aborted || assetManager.hasForegroundTraffic()) return;
      await loadAgentVmesh(agentId, priority, signal);
    }
    for (const dfUrl of primaryDiffuses) {
      if (signal?.aborted || assetManager.hasForegroundTraffic()) return;
      await fetchCachedImage(dfUrl);
    }
    return;
  }

  // Hover pre-warming (HIGH): fetch mesh + primary diffuse textures together so click renders instantly
  const jobs: Promise<unknown>[] = [];
  if (!cachedVmesh) {
    jobs.push(loadAgentVmesh(agentId, priority, signal));
  }
  for (const dfUrl of primaryDiffuses) {
    jobs.push(fetchCachedImage(dfUrl));
  }
  if (jobs.length > 0) {
    await Promise.all(jobs);
  }
}

/**
 * Safely binds a decoded HTMLImageElement via context-scoped shared GPU texture cache
 * ONLY after the image is loaded (prevents duplicate VRAM allocations per actor AND prevents
 * cross-WebGLRenderer texture corruption when previews unmount while the match runs).
 */
function bindCachedUrlTexture(
  url: string | undefined,
  isSrgb: boolean,
  onTextureReady: (tex: THREE.Texture, img: HTMLImageElement) => void,
  onError?: () => void,
  scope = 'match',
  anisotropy = 8
): void {
  if (!url || typeof window === 'undefined') {
    onError?.();
    return;
  }

  const readyImg = LOADED_IMAGES.get(url);
  if (readyImg) {
    onTextureReady(getScopedUrlTexture(scope, url, isSrgb, readyImg, anisotropy, true), readyImg);
    return;
  }

  fetchCachedImage(url).then((img) => {
    if (!img) {
      onError?.();
      return;
    }
    onTextureReady(getScopedUrlTexture(scope, url, isSrgb, img, anisotropy, true), img);
  });
}

function loadCachedUrlTexture(
  url: string | undefined,
  isSrgb = true,
  onReady?: () => void,
  onError?: () => void,
  scope = 'match'
): THREE.Texture | null {
  if (!url || typeof window === 'undefined') return null;

  const readyImg = LOADED_IMAGES.get(url);
  if (readyImg) {
    const tex = getScopedUrlTexture(scope, url, isSrgb, readyImg, 8, true);
    onReady?.();
    return tex;
  }

  const tex = new THREE.Texture();
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.flipY = true;
  tex.anisotropy = 8;
  tex.channel = 0;

  fetchCachedImage(url).then((img) => {
    if (!img) {
      onError?.();
      return;
    }
    tex.image = img;
    tex.needsUpdate = true;
    onReady?.();
  });

  return tex;
}

const EMISSIVE_SAFETY_CACHE = new Map<string, boolean>();
const ORM_AO_SAFETY_CACHE = new Map<string, boolean>();

/**
 * Verifies an emissive texture is genuinely a dark mask with glowing accents (mean luminance < 0.35)
 * rather than a solid-white Blender placeholder that would wash out the entire character model.
 */
function isSafeEmissiveImage(url: string, img: HTMLImageElement): boolean {
  const cached = EMISSIVE_SAFETY_CACHE.get(url);
  if (cached !== undefined) return cached;
  try {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 8, 8);
    const data = ctx.getImageData(0, 0, 8, 8).data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
    }
    const mean = sum / 64;
    const ok = mean < 0.35;
    EMISSIVE_SAFETY_CACHE.set(url, ok);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Verifies an ORM texture's Red channel is a genuine white-based Ambient Occlusion map (mean R >= 0.72)
 * before binding it to aoMap (prevents dark/grey albedo darkening on non-standard MRA masks).
 */
function hasSafeAoChannel(url: string, img: HTMLImageElement): boolean {
  const cached = ORM_AO_SAFETY_CACHE.get(url);
  if (cached !== undefined) return cached;
  try {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 8, 8);
    const data = ctx.getImageData(0, 0, 8, 8).data;
    let sumR = 0;
    for (let i = 0; i < data.length; i += 4) {
      sumR += data[i] / 255;
    }
    const ok = sumR / 64 >= 0.72;
    ORM_AO_SAFETY_CACHE.set(url, ok);
    return ok;
  } catch {
    return false;
  }
}

function getSketchfabLoadedTextures(agentId: AgentId): {
  diffuse: THREE.Texture | null;
  normal: THREE.Texture | null;
  hair: THREE.Texture | null;
  headDiffuse: THREE.Texture | null;
  fpDiffuse: THREE.Texture | null;
  eyeDiffuse: THREE.Texture | null;
  propDiffuse: THREE.Texture | null;
} {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      diffuse: null,
      normal: null,
      hair: null,
      headDiffuse: null,
      fpDiffuse: null,
      eyeDiffuse: null,
      propDiffuse: null,
    };
  }
  const slug = getAgentVmeshSlug(agentId);
  const spec = VMESH_SLUG_TEXTURES[slug];
  if (!spec) {
    return {
      diffuse: null,
      normal: null,
      hair: null,
      headDiffuse: null,
      fpDiffuse: null,
      eyeDiffuse: null,
      propDiffuse: null,
    };
  }

  return {
    diffuse: loadCachedUrlTexture(spec.diffuse, true),
    normal: loadCachedUrlTexture(spec.normal, false),
    hair: loadCachedUrlTexture(spec.hair, true),
    headDiffuse: loadCachedUrlTexture(spec.headDiffuse, true),
    fpDiffuse: loadCachedUrlTexture(spec.fpDiffuse, true),
    eyeDiffuse: loadCachedUrlTexture(spec.eyeDiffuse, true),
    propDiffuse: loadCachedUrlTexture(spec.propDiffuse, true),
  };
}

function hexToCss(hex: number): string {
  return '#' + (hex >>> 0).toString(16).padStart(6, '0');
}

function adjustCssHex(hex: number, delta: number): string {
  const r = Math.max(0, Math.min(255, ((hex >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((hex >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (hex & 255) + delta));
  return `rgb(${r},${g},${b})`;
}

const AGENT_EYE_COLORS: Partial<Record<AgentId, string>> = {
  jett: '#60a5fa',
  sova: '#38bdf8',
  sage: '#14b8a6',
  omen: '#38bdf8',
  phoenix: '#f59e0b',
  reyna: '#d946ef',
  raze: '#92400e',
  breach: '#b45309',
  brimstone: '#64748b',
  cypher: '#38bdf8',
  viper: '#22c55e',
  killjoy: '#84cc16',
  skye: '#22c55e',
  yoru: '#3b82f6',
  astra: '#eab308',
  kayo: '#38bdf8',
  chamber: '#facc15',
  neon: '#22d3ee',
  fade: '#ef4444',
  harbor: '#06b6d4',
  gekko: '#a3e635',
  deadlock: '#38bdf8',
  iso: '#a855f7',
  clove: '#ec4899',
  vyse: '#e879f9',
  tejo: '#f59e0b',
  waylay: '#fde047',
  veto: '#ef4444',
  miks: '#22d3ee',
  hush: '#a855f7',
  oishi: '#f97316',
  ube: '#38bdf8',
  ito: '#2dd4bf',
};

function getAgentFaceTexture(agentId: AgentId, traits: AgentVisualTraits): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cachedCanvas = FACE_CANVAS_CACHE[agentId];
  if (cachedCanvas) {
    const tex = new THREE.CanvasTexture(cachedCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Base skin/chassis fill (note: u=0.5 / x=128 is -Z FRONT on SphereGeometry(r,w,h,PI/2,2PI))
  const baseSkin = hexToCss(traits.skinHex);
  const shadowSkin = adjustCssHex(traits.skinHex, -26);
  const highlightSkin = adjustCssHex(traits.skinHex, 16);

  const grad = ctx.createRadialGradient(128, 124, 14, 128, 128, 118);
  grad.addColorStop(0, highlightSkin);
  grad.addColorStop(0.55, baseSkin);
  grad.addColorStop(1, shadowSkin);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const eyeColor = AGENT_EYE_COLORS[agentId] || '#38bdf8';
  const hairCss = hexToCss(traits.hairHex);
  const glowCss = hexToCss(traits.signatureGlowHex);

  if (traits.build === 'robot') {
    // KAY/O machined tactical android head seams & glowing visor strip
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(88, 96, 80, 74);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(88, 96, 80, 74);
    // Glowing cyan LED optic bar
    ctx.fillStyle = '#090d16';
    ctx.fillRect(94, 112, 68, 22);
    ctx.fillStyle = glowCss;
    ctx.fillRect(98, 117, 60, 12);
    // Speaker / chin vent grille
    ctx.fillStyle = '#0f172a';
    for (let v = 0; v < 4; v++) {
      ctx.fillRect(106 + v * 12, 146, 6, 14);
    }
  } else if (traits.faceAccessory === 'mask_cypher') {
    // Cypher full tactical balaclava with seam stitching & optic socket
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128, 70);
    ctx.lineTo(128, 210);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(92, 116, 72, 22);
    ctx.fillStyle = glowCss;
    ctx.beginPath();
    ctx.arc(142, 127, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (traits.faceAccessory === 'omen_eyes') {
    // Omen / Hush spectral void cowl face with arcane glowing vertical slits
    ctx.fillStyle = '#070a12';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = glowCss;
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.fillStyle = glowCss;
      ctx.fillRect(125 + i * 16, 108, 6, 32);
    }
  } else {
    // Expressive VALORANT-style human face centered at x=128, y=126
    // Cheekbone / jaw shading
    ctx.fillStyle = adjustCssHex(traits.skinHex, -18);
    ctx.beginPath();
    ctx.ellipse(101, 140, 11, 7, 0.25, 0, Math.PI * 2);
    ctx.ellipse(155, 140, 11, 7, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Subtle hairline contour at top
    if (traits.hairStyle !== 'none') {
      ctx.fillStyle = hairCss;
      ctx.beginPath();
      ctx.moveTo(78, 92);
      ctx.quadraticCurveTo(106, 76, 128, 90);
      ctx.quadraticCurveTo(150, 76, 178, 92);
      ctx.lineTo(184, 62);
      ctx.lineTo(72, 62);
      ctx.closePath();
      ctx.fill();
    }

    // Left & Right Eyes (with Fade heterochromia support)
    const leftIris = agentId === 'fade' ? '#ef4444' : eyeColor;
    const rightIris = agentId === 'fade' ? '#38bdf8' : eyeColor;
    const eyeSpecs = [
      { cx: 112, iris: leftIris, isBionic: false },
      { cx: 144, iris: rightIris, isBionic: agentId === 'sova' },
    ];

    eyeSpecs.forEach(({ cx, iris, isBionic }) => {
      // Eye white
      ctx.fillStyle = isBionic ? '#0f172a' : '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(cx, 123, 9, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Iris
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.arc(cx, 123, isBionic ? 5.2 : 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Pupil & crisp specular glint
      ctx.fillStyle = isBionic ? '#bae6fd' : '#090d16';
      ctx.beginPath();
      ctx.arc(cx, 123, isBionic ? 2.1 : 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 1.6, 121.3, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Sharp upper lash / eyeliner
      ctx.strokeStyle = agentId === 'fade' || agentId === 'reyna' || agentId === 'viper' ? '#09090b' : '#1e293b';
      ctx.lineWidth = agentId === 'fade' ? 3 : 2.1;
      ctx.beginPath();
      ctx.moveTo(cx - 10, 121);
      ctx.quadraticCurveTo(cx, 116.5, cx + 10, 121);
      ctx.stroke();
    });

    // Expressive Eyebrows
    ctx.strokeStyle = hairCss;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(101, 113);
    ctx.lineTo(120, 111.5);
    ctx.moveTo(136, 111.5);
    ctx.lineTo(155, 113);
    ctx.stroke();

    // Nose bridge & tip shadow
    ctx.strokeStyle = adjustCssHex(traits.skinHex, -34);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(128, 123);
    ctx.lineTo(126.5, 136);
    ctx.lineTo(130, 137.5);
    ctx.stroke();

    // Mouth / Lips
    const lipCss =
      agentId === 'reyna'
        ? '#86198f'
        : agentId === 'viper'
        ? '#14532d'
        : agentId === 'fade'
        ? '#450a0a'
        : adjustCssHex(traits.skinHex, -42);
    ctx.strokeStyle = lipCss;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (agentId === 'jett' || agentId === 'phoenix' || agentId === 'yoru' || agentId === 'clove') {
      // Confident half-smirk
      ctx.moveTo(118, 149);
      ctx.quadraticCurveTo(128, 151.5, 139, 146.5);
    } else {
      ctx.moveTo(119, 148.5);
      ctx.quadraticCurveTo(128, 150, 137, 148.5);
    }
    ctx.stroke();

    // Agent-specific face markings, scars, freckles, tattoos & respirators
    if (agentId === 'sova') {
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(140, 108);
      ctx.lineTo(148, 136);
      ctx.stroke();
    } else if (agentId === 'neon') {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(95, 132);
      ctx.lineTo(106, 135);
      ctx.lineTo(102, 140);
      ctx.moveTo(161, 132);
      ctx.lineTo(150, 135);
      ctx.lineTo(154, 140);
      ctx.stroke();
    } else if (agentId === 'reyna') {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(102, 130);
      ctx.lineTo(111, 137);
      ctx.moveTo(154, 130);
      ctx.lineTo(145, 137);
      ctx.stroke();
    } else if (agentId === 'chamber') {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(94, 128);
      ctx.lineTo(103, 132);
      ctx.lineTo(103, 142);
      ctx.stroke();
    } else if (agentId === 'astra') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(128, 107, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (agentId === 'viper') {
      // Lower tactical toxin respirator contoured on face texture
      ctx.fillStyle = '#090d12';
      ctx.beginPath();
      ctx.moveTo(98, 138);
      ctx.lineTo(158, 138);
      ctx.lineTo(150, 174);
      ctx.lineTo(106, 174);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(118, 147, 20, 8);
    } else if (agentId === 'skye' || agentId === 'raze' || agentId === 'clove') {
      ctx.fillStyle = adjustCssHex(traits.skinHex, -32);
      for (const [fx, fy] of [
        [103, 133],
        [108, 135],
        [148, 135],
        [153, 133],
      ]) {
        ctx.fillRect(fx, fy, 2, 2);
      }
    }

    if (traits.faceAccessory === 'beard') {
      ctx.fillStyle = hairCss;
      ctx.beginPath();
      ctx.moveTo(98, 144);
      ctx.quadraticCurveTo(128, 186, 158, 144);
      ctx.lineTo(154, 172);
      ctx.quadraticCurveTo(128, 190, 102, 172);
      ctx.closePath();
      ctx.fill();
    }
  }

  FACE_CANVAS_CACHE[agentId] = c;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getAgentOutfitTexture(agentId: AgentId, traits: AgentVisualTraits): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cachedCanvas = OUTFIT_CANVAS_CACHE[agentId];
  if (cachedCanvas) {
    const tex = new THREE.CanvasTexture(cachedCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // On LatheGeometry torso: u=0.5 (x=128) is CHEST FRONT (-Z), u=0/1 (x=0/256) is BACK (+Z).
  // y=0..64 is collar/shoulders, y=64..185 is chest/vest, y=185..256 is waist/belt.
  const jacket = hexToCss(traits.jacketHex);
  const secondary = hexToCss(traits.secondaryHex);
  const sleeve = hexToCss(traits.sleeveHex);
  const glow = hexToCss(traits.signatureGlowHex);

  ctx.fillStyle = jacket;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven fabric / armor panel shading
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(0, y, 256, 2);
  }

  // Front lapel / tactical collar V-cut centered at x=128
  ctx.fillStyle = traits.build === 'tailored' ? '#f8fafc' : adjustCssHex(traits.jacketHex, -28);
  ctx.beginPath();
  ctx.moveTo(106, 0);
  ctx.lineTo(150, 0);
  ctx.lineTo(135, 118);
  ctx.lineTo(121, 118);
  ctx.closePath();
  ctx.fill();

  // Front center zipper / tie / radianite conduit
  ctx.fillStyle = traits.build === 'tailored' ? secondary : glow;
  ctx.fillRect(125, 18, 6, 158);

  // Shoulder & chest armor paneling
  ctx.strokeStyle = secondary;
  ctx.lineWidth = 4;
  ctx.strokeRect(86, 46, 84, 112);

  // Agent signature chest & back markings
  if (agentId === 'kayo') {
    // glowing reactor core on front + Kingdom serial back
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(128, 92, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(128, 92, 11, 0, Math.PI * 2);
    ctx.fill();
  } else if (agentId === 'raze') {
    // Spray paint & yellow utility cross strap
    ctx.fillStyle = '#facc15';
    ctx.fillRect(92, 134, 72, 14);
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.arc(108, 86, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (agentId === 'jett') {
    // Crisp white chest diamond & wind chevrons
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(128, 30);
    ctx.lineTo(148, 88);
    ctx.lineTo(128, 126);
    ctx.lineTo(108, 88);
    ctx.closePath();
    ctx.fill();
  } else if (agentId === 'phoenix') {
    // Flame crest on chest & back emblem
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.moveTo(128, 62);
    ctx.lineTo(144, 102);
    ctx.lineTo(128, 92);
    ctx.lineTo(112, 102);
    ctx.closePath();
    ctx.fill();
  } else if (agentId === 'killjoy') {
    // Iconic purple hoodie front & "X" back patch
    ctx.fillStyle = '#7e22ce';
    ctx.fillRect(102, 20, 52, 148);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(234, 65);
    ctx.lineTo(256, 105);
    ctx.moveTo(0, 65);
    ctx.lineTo(22, 105);
    ctx.stroke();
  } else if (agentId === 'sage') {
    // Diagonal jade sash
    ctx.strokeStyle = '#0d9488';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(92, 32);
    ctx.lineTo(164, 165);
    ctx.stroke();
  } else if (agentId === 'astra') {
    // Gold Ghanaian geometric chevrons
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(96, 62 + k * 28);
      ctx.lineTo(128, 80 + k * 28);
      ctx.lineTo(160, 62 + k * 28);
      ctx.stroke();
    }
  } else if (agentId === 'yoru') {
    // Orange shoulder patch & back Oni emblem
    ctx.fillStyle = '#f97316';
    ctx.fillRect(66, 26, 22, 26);
    ctx.fillRect(168, 26, 22, 26);
  } else if (agentId === 'viper') {
    // Toxic green spine & chest ribs
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(102, 56, 8, 92);
    ctx.fillRect(146, 56, 8, 92);
    ctx.fillRect(248, 44, 8, 128);
    ctx.fillRect(0, 44, 8, 128);
  } else {
    // Crisp tactical accent strips on chest
    ctx.fillStyle = sleeve;
    ctx.fillRect(88, 60, 14, 70);
    ctx.fillRect(154, 60, 14, 70);
  }

  // Lower belt / harness band
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 196, 256, 36);
  ctx.fillStyle = secondary;
  ctx.fillRect(114, 200, 28, 28);

  OUTFIT_CANVAS_CACHE[agentId] = c;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeAnatomicalTorsoGeometry(build: AgentVisualTraits['build']): THREE.LatheGeometry {
  const chestW = build === 'heavy' || build === 'robot' ? 0.245 : build === 'athletic' ? 0.198 : 0.215;
  const waistW = build === 'heavy' ? 0.195 : build === 'athletic' ? 0.148 : 0.165;
  const hipW = build === 'heavy' ? 0.21 : 0.18;

  const profile = [
    new THREE.Vector2(hipW * 0.85, -0.32),
    new THREE.Vector2(hipW, -0.24),
    new THREE.Vector2(waistW, -0.1),
    new THREE.Vector2(waistW * 1.06, 0.02),
    new THREE.Vector2(chestW * 0.96, 0.14),
    new THREE.Vector2(chestW, 0.23),
    new THREE.Vector2(chestW * 0.78, 0.3),
    new THREE.Vector2(0.085, 0.32),
  ];
  const geo = new THREE.LatheGeometry(profile, 22);
  // Subtle front-back anatomical depth squash while keeping chest (-Z) contoured
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    let nz = z * 0.68;
    if (z < 0 && y > 0.05 && y < 0.24) {
      nz -= 0.024; // subtle pectoral contour on -Z front
    }
    pos.setZ(i, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeAnatomicalLegGeometry(legR: number): THREE.LatheGeometry {
  // Coordinates run from hip (y=0.0) down to ankle (y=-0.78) so hip rotation pivots cleanly!
  const profile = [
    new THREE.Vector2(legR * 0.64, -0.78),
    new THREE.Vector2(legR * 0.72, -0.66),
    new THREE.Vector2(legR * 0.88, -0.52), // calf muscle
    new THREE.Vector2(legR * 0.78, -0.38), // knee joint
    new THREE.Vector2(legR * 0.96, -0.2),  // mid thigh
    new THREE.Vector2(legR * 1.08, -0.05), // upper thigh
    new THREE.Vector2(legR * 0.95, 0.0),   // hip socket
  ];
  const geo = new THREE.LatheGeometry(profile, 14);
  geo.computeVertexNormals();
  return geo;
}

function createAgentBadgeTexture(agentName: string, roleLabel: string, teamBlue: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 64);

  const accent = teamBlue ? '#38bdf8' : '#ff4655';

  // Crisp angled VALORANT tactical nameplate background (zero pills)
  ctx.fillStyle = 'rgba(11, 17, 26, 0.88)';
  ctx.beginPath();
  ctx.moveTo(14, 12);
  ctx.lineTo(246, 12);
  ctx.lineTo(238, 52);
  ctx.lineTo(6, 52);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Left team color chevron bar
  ctx.fillStyle = accent;
  ctx.fillRect(18, 18, 8, 28);

  // Agent Codename
  ctx.fillStyle = '#ece8e1';
  ctx.font = 'bold 26px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(agentName.toUpperCase(), 36, 33);

  // Role tag right
  ctx.fillStyle = accent;
  ctx.font = 'bold 16px "Chakra Petch", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(roleLabel, 230, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export type AgentLocomotionParams = CharacterAnimInput;
export type { CharacterAnimState, CharacterActionKind, CharacterWeaponCategory };

export interface AgentModelBundle {
  root: THREE.Group;
  headMesh: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  rightHandJoint: THREE.Group;
  weaponGroup: THREE.Group;
  reconOutlineMat: THREE.MeshBasicMaterial;
  reconShell: THREE.Group;
  setTeamPerspective?: (
    isBlueTeam: boolean,
    enemyHighlightHex?: string,
    highlightCfg?: Partial<EnemyHighlightConfig>
  ) => void;
  setEnemyHighlightColor?: (hexColor: string) => void;
  setEnemyHighlightConfig?: (config: Partial<EnemyHighlightConfig>) => void;
  triggerHitFlash?: (intensity?: number) => void;
  updateHitFlash?: (dt: number) => void;
  triggerMuzzleFlash?: (weaponId: WeaponId) => void;
  updateMuzzleFlash?: (dt: number) => void;
  getMuzzleWorldPosition?: (out: THREE.Vector3) => THREE.Vector3;
  setWeapon?: (weaponId: WeaponId) => void;
  updateLocomotion?: (params: AgentLocomotionParams) => void;
  getAnimState?: () => CharacterAnimState;
  getAnimController?: () => CharacterAnimationController;
  hasRiggedGlb?: () => boolean;
  /** Toggle Ultimate-only mask/carapace/shell overlay (Veto Evolution, Yoru Dimensional Drift, Viper's Pit). Hidden by default. */
  setUltimateMaskVisible?: (active: boolean) => void;
  isUltimateMaskVisible?: () => boolean;
}

export interface BuildAgentOptions {
  hideWeapon?: boolean;
  hideBadge?: boolean;
  isShowcase?: boolean;
  /** Prefer AimPro's articulated high-visibility Training Bot rig over Y-sliced .vmesh STL */
  useTrainingBot?: boolean;
  enemyHighlightColor?: string;
  enemyHighlightConfig?: Partial<EnemyHighlightConfig>;
  textureScope?: string;
  anisotropy?: number;
  priority?: AssetPriority;
  signal?: AbortSignal;
  initialWeaponId?: WeaponId;
  onModelReady?: () => void;
  onModelError?: () => void;
}

export function buildAgentModel(
  team: Team,
  agentId: AgentId,
  textures?: ProceduralTextureSet,
  options?: BuildAgentOptions
): AgentModelBundle {
  const root = new THREE.Group();
  const animController = new CharacterAnimationController();
  const locomotionUniforms = animController.uniforms;
  const attachDisposeHook = (fn: () => void) => {
    const prev = root.userData.onDispose;
    root.userData.onDispose = () => {
      try {
        fn();
      } catch {
        // ignore cleanup errors
      }
      if (typeof prev === 'function') prev();
    };
  };
  attachDisposeHook(() => animController.dispose());
  const agent = AGENTS[agentId] || AGENTS.jett;
  const traits = AGENT_VISUAL_TRAITS[agentId] || AGENT_VISUAL_TRAITS.jett;
  const hasUltimateMaskForm =
    agentId === 'veto' || agentId === 'yoru' || agentId === 'viper';
  let ultimateMaskActive = false;
  let ultOverlayMesh: THREE.Mesh | null = null;
  const proceduralUltMaskParts: THREE.Object3D[] = [];
  const textureScope = options?.textureScope || 'match';
  const texAnisotropy = options?.anisotropy ?? 8;
  const hasDriveOverride =
    typeof window !== 'undefined' && Boolean(getAgentDriveModelOverride(agentId));
  const isCustomGlb = isCustomGlbAgent(agentId);
  const useTrainingBotRig =
    Boolean(options?.useTrainingBot) &&
    !hasDriveOverride &&
    !isCustomGlb &&
    !options?.isShowcase;

  const isEnemy = team === 'defenders';
  const initHlCfg: EnemyHighlightConfig = {
    enabled: options?.enemyHighlightConfig?.enabled ?? true,
    colorHex: options?.enemyHighlightConfig?.colorHex || options?.enemyHighlightColor || '#ff2a2a',
    width: options?.enemyHighlightConfig?.width ?? 1.0,
    intensity: options?.enemyHighlightConfig?.intensity ?? 1.0,
    widenAtDistance: options?.enemyHighlightConfig?.widenAtDistance ?? true,
  };
  const initialHighlightHex = initHlCfg.colorHex;
  const outlineHex = isEnemy ? new THREE.Color(initialHighlightHex).getHex() : 0x38bdf8;
  const highlightUniforms = createEnemyHighlightUniforms(
    isEnemy && initHlCfg.enabled && !options?.isShowcase,
    initialHighlightHex,
    {
      width: initHlCfg.width,
      intensity: initHlCfg.intensity,
      widenAtDistance: initHlCfg.widenAtDistance,
    }
  );

  const outfitTex = getAgentOutfitTexture(agentId, traits);
  if (outfitTex) outfitTex.userData.sharedCache = true;
  const faceTex = getAgentFaceTexture(agentId, traits);
  if (faceTex) faceTex.userData.sharedCache = true;

  const trouserMat = new THREE.MeshStandardMaterial({
    color: traits.trouserHex,
    map: textures?.tacticalFabricTexture ?? null,
    bumpMap: textures?.tacticalFabricBump ?? null,
    bumpScale: 0.005,
    roughness: 0.84,
    metalness: 0.03,
    envMapIntensity: 0.24,
  });

  const jacketMat = new THREE.MeshStandardMaterial({
    color: outfitTex ? 0xffffff : traits.jacketHex,
    map:
      outfitTex ??
      (traits.build === 'robot' ? textures?.gunMetalTexture ?? null : textures?.tacticalFabricTexture ?? null),
    bumpMap:
      traits.build === 'robot'
        ? textures?.gunMetalBump ?? null
        : textures?.tacticalFabricBump ?? null,
    bumpScale: 0.005,
    roughness: traits.build === 'robot' ? 0.44 : 0.78,
    metalness: traits.build === 'robot' ? 0.48 : 0.04,
    envMapIntensity: traits.build === 'robot' ? 0.42 : 0.26,
  });

  const solidJacketMat = new THREE.MeshStandardMaterial({
    color: traits.jacketHex,
    map: traits.build === 'robot' ? textures?.gunMetalTexture ?? null : textures?.tacticalFabricTexture ?? null,
    bumpMap:
      traits.build === 'robot'
        ? textures?.gunMetalBump ?? null
        : textures?.tacticalFabricBump ?? null,
    bumpScale: 0.005,
    roughness: traits.build === 'robot' ? 0.44 : 0.78,
    metalness: traits.build === 'robot' ? 0.48 : 0.04,
    envMapIntensity: traits.build === 'robot' ? 0.42 : 0.26,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: traits.secondaryHex,
    map: textures?.tacticalFabricTexture ?? null,
    roughness: 0.76,
    metalness: 0.05,
    envMapIntensity: 0.26,
  });

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: traits.sleeveHex,
    map: textures?.tacticalFabricTexture ?? null,
    roughness: 0.80,
    metalness: 0.03,
    envMapIntensity: 0.24,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    color: traits.gloveHex,
    map: textures?.carbonFiberTexture ?? null,
    roughness: 0.76,
    metalness: 0.06,
    envMapIntensity: 0.26,
  });

  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x1a2333,
    map: textures?.carbonFiberTexture ?? null,
    roughness: 0.74,
    metalness: 0.08,
    envMapIntensity: 0.28,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: faceTex ? 0xffffff : traits.skinHex,
    map: faceTex ?? null,
    roughness: traits.build === 'robot' ? 0.42 : 0.72,
    metalness: traits.build === 'robot' ? 0.48 : 0.0,
    envMapIntensity: traits.build === 'robot' ? 0.42 : 0.22,
  });

  const bareSkinMat = new THREE.MeshStandardMaterial({
    color: traits.skinHex,
    roughness: traits.build === 'robot' ? 0.42 : 0.74,
    metalness: traits.build === 'robot' ? 0.48 : 0.0,
    envMapIntensity: traits.build === 'robot' ? 0.42 : 0.22,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: traits.hairHex,
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.24,
  });

  if (!options?.isShowcase) {
    for (const pm of [
      trouserMat,
      jacketMat,
      solidJacketMat,
      secondaryMat,
      sleeveMat,
      gloveMat,
      vestMat,
      skinMat,
      bareSkinMat,
      hairMat,
    ]) {
      attachEnemyHighlightShaderToMaterial(pm, highlightUniforms);
    }
  }

  const signatureGlowMat = new THREE.MeshStandardMaterial({
    color: traits.signatureGlowHex,
    emissive: traits.signatureGlowHex,
    emissiveIntensity: 0.78,
    roughness: 0.22,
    metalness: 0.48,
  });

  // Dedicated team rim highlight material (tagged with userData.isTeamTrim!)
  const rimHighlightMat = new THREE.MeshStandardMaterial({
    color: outlineHex,
    emissive: outlineHex,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.6,
  });

  // Body width multiplier by build archetype
  const torsoWScale =
    traits.build === 'heavy' || traits.build === 'robot'
      ? 1.15
      : traits.build === 'athletic'
      ? 0.96
      : 1.03;

  // 1. Articulated 3-Segment Legs (Hip -> Thigh -> Knee Pivot -> Shin -> Foot Pivot, ground flush at Y=0)
  // Enables true knee-bent crouching & crouch-walking with ZERO scale.y distortion!
  const legR = traits.build === 'heavy' ? 0.098 : 0.086;
  const thighGeo = new THREE.CylinderGeometry(legR * 1.04, legR * 0.84, 0.42, 10);
  thighGeo.translate(0, -0.21, 0);
  const shinGeo = new THREE.CylinderGeometry(legR * 0.82, legR * 0.64, 0.36, 10);
  shinGeo.translate(0, -0.18, 0);

  const buildLegAssembly = (side: -1 | 1) => {
    const leg = new THREE.Mesh(thighGeo, trouserMat);
    leg.position.set(side * 0.115, 0.80, 0);
    leg.castShadow = true;
    leg.userData.hitZone = 'limb';

    // Thigh holster on right leg / utility pouch on left leg
    const holster = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 0.14, 0.105),
      side > 0 ? vestMat : secondaryMat
    );
    holster.position.set(side * 0.088, -0.18, 0);
    disableRaycast(holster);

    // Knee pivot at y = -0.40 (world Y = 0.40 when standing)
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.40, 0);

    const shinMesh = new THREE.Mesh(shinGeo, trouserMat);
    shinMesh.castShadow = true;
    shinMesh.userData.hitZone = 'limb';

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.095, 0.075), secondaryMat);
    kneePad.position.set(0, 0.015, -0.058);
    kneePad.userData.hitZone = 'limb';

    // Ankle / foot pivot at y = -0.35 (world Y = 0.05 when standing; sole sits flush at Y = 0.00)
    const footPivot = new THREE.Group();
    footPivot.position.set(0, -0.35, 0);

    const bootUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.12, 10), vestMat);
    bootUpper.position.set(0, 0.035, 0.0);
    bootUpper.userData.hitZone = 'limb';

    const bootFoot = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.068, 0.23), vestMat);
    bootFoot.position.set(0, -0.008, -0.042);
    bootFoot.userData.hitZone = 'limb';

    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), secondaryMat);
    bootToe.scale.set(0.95, 0.62, 1.05);
    bootToe.position.set(0, -0.010, -0.145);
    bootToe.userData.hitZone = 'limb';

    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.022, 0.265), vestMat);
    bootSole.position.set(0, -0.039, -0.05);
    bootSole.userData.hitZone = 'limb';

    footPivot.add(bootUpper, bootFoot, bootToe, bootSole);
    kneePivot.add(shinMesh, kneePad, footPivot);
    leg.add(holster, kneePivot);
    leg.userData.kneePivot = kneePivot;
    leg.userData.footPivot = footPivot;
    return leg;
  };

  const leftLeg = buildLegAssembly(-1);
  const rightLeg = buildLegAssembly(1);

  // 2. Sculpted Anatomical Torso, Tactical Vest, Belt & Archetype Coat
  const torsoMesh = new THREE.Mesh(makeAnatomicalTorsoGeometry(traits.build), jacketMat);
  torsoMesh.position.set(0, 1.13, 0);
  torsoMesh.castShadow = true;
  torsoMesh.userData.hitZone = 'body';

  const chestVest = new THREE.Mesh(
    new THREE.BoxGeometry(0.32 * torsoWScale, 0.3, 0.235),
    traits.build === 'tailored' ? solidJacketMat : vestMat
  );
  chestVest.position.set(0, 1.19, -0.008);
  chestVest.userData.hitZone = 'body';

  const chestAccent = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.248), secondaryMat);
  chestAccent.position.set(0, 1.2, -0.01);
  chestAccent.userData.hitZone = 'body';

  const utilityBelt = new THREE.Mesh(new THREE.BoxGeometry(0.37 * torsoWScale, 0.075, 0.24), vestMat);
  utilityBelt.position.set(0, 0.86, 0);
  utilityBelt.userData.hitZone = 'body';

  // Belt utility pouches (visual detail only)
  for (const px of [-0.15, 0.15]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.06), secondaryMat);
    pouch.position.set(px * torsoWScale, 0.85, -0.12);
    disableRaycast(pouch);
    root.add(pouch);
  }

  // Team Rim Accent Strips (ONLY these get recolored by perspective!)
  const chestBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.258), rimHighlightMat);
  chestBeacon.position.set(0, 1.32, -0.008);
  chestBeacon.userData.hitZone = 'body';
  chestBeacon.userData.isTeamTrim = true;

  const shoulderTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.038, 0.18), rimHighlightMat);
  shoulderTrimL.position.set(-0.245 * torsoWScale, 1.39, 0);
  shoulderTrimL.userData.hitZone = 'body';
  shoulderTrimL.userData.isTeamTrim = true;
  const shoulderTrimR = shoulderTrimL.clone();
  shoulderTrimR.position.x = 0.245 * torsoWScale;
  shoulderTrimR.userData.hitZone = 'body';
  shoulderTrimR.userData.isTeamTrim = true;

  // Coat / Robe / Collar Silhouette Variation
  if (traits.build === 'robed') {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.185, 0.16, 14, 1, true),
      solidJacketMat
    );
    collar.position.set(0, 1.44, 0.02);
    collar.material.side = THREE.DoubleSide;
    collar.userData.hitZone = 'body';

    const coatSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.265, 0.48, 14, 1, true),
      solidJacketMat
    );
    coatSkirt.position.set(0, 0.65, 0.02);
    coatSkirt.material.side = THREE.DoubleSide;
    disableRaycast(coatSkirt);
    root.add(collar, coatSkirt);
  } else if (traits.build === 'tailored') {
    // Chamber gold tie & crisp tailored suit lapel + jacket tails
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.26, 0.255), secondaryMat);
    tie.position.set(0, 1.18, -0.015);
    tie.userData.hitZone = 'body';
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.28, 0.04), solidJacketMat);
    tailL.position.set(-0.085, 0.74, 0.125);
    tailL.rotation.x = 0.12;
    const tailR = tailL.clone();
    tailR.position.x = 0.085;
    disableRaycast(tailL);
    disableRaycast(tailR);
    root.add(tie, tailL, tailR);
  } else {
    // Cropped / flared jacket hem & stylized collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.155, 0.11, 12, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
      agentId === 'phoenix' ? secondaryMat : solidJacketMat
    );
    collar.position.set(0, 1.44, 0.02);
    collar.material.side = THREE.DoubleSide;
    disableRaycast(collar);

    const coatTail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.045), solidJacketMat);
    coatTail.position.set(0, 0.75, 0.125);
    coatTail.rotation.x = 0.14;
    disableRaycast(coatTail);
    root.add(collar, coatTail);
  }

  // Sova asymmetric parka fur collar
  if (agentId === 'sova') {
    const furCollar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.048, 8, 16, Math.PI * 1.35), secondaryMat);
    furCollar.rotation.x = Math.PI / 2 - 0.15;
    furCollar.rotation.z = -Math.PI * 0.18;
    furCollar.position.set(0, 1.43, 0.01);
    disableRaycast(furCollar);
    root.add(furCollar);
  }

  // 3. Articulated Left & Right Arms + Deltoid Caps + Tactical Gloves + Prosthetics
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.9 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.2, metalness: 0.92 });
  const orangeBionicMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.34, metalness: 0.78 });

  const leftArmMat =
    traits.armTrait === 'gold_left'
      ? goldMat
      : traits.armTrait === 'silver_left'
      ? silverMat
      : traits.armTrait === 'bionic_twin_orange'
      ? orangeBionicMat
      : sleeveMat;
  const rightArmMat =
    traits.armTrait === 'bionic_twin_orange'
      ? orangeBionicMat
      : traits.armTrait === 'artifact_right'
      ? goldMat
      : sleeveMat;

  const armRadius = traits.armTrait === 'bionic_twin_orange' ? 0.076 : 0.06;

  // Rounded Deltoid Shoulder Caps
  const shoulderCapL = new THREE.Mesh(new THREE.SphereGeometry(armRadius * 1.18, 10, 8), leftArmMat);
  shoulderCapL.position.set(-0.23 * torsoWScale, 1.35, -0.01);
  shoulderCapL.userData.hitZone = 'body';
  const shoulderCapR = new THREE.Mesh(new THREE.SphereGeometry(armRadius * 1.18, 10, 8), rightArmMat);
  shoulderCapR.position.set(0.23 * torsoWScale, 1.35, -0.01);
  shoulderCapR.userData.hitZone = 'body';

  const leftUpperArm = new THREE.Mesh(
    new THREE.CylinderGeometry(armRadius, armRadius * 0.85, 0.32, 10),
    leftArmMat
  );
  leftUpperArm.position.set(-0.25 * torsoWScale, 1.24, -0.06);
  leftUpperArm.rotation.x = 0.75;
  leftUpperArm.rotation.z = -0.24;
  leftUpperArm.userData.hitZone = 'body';

  const leftForearm = new THREE.Mesh(
    new THREE.CylinderGeometry(armRadius * 0.84, armRadius * 0.7, 0.29, 10),
    leftArmMat === sleeveMat ? gloveMat : leftArmMat
  );
  leftForearm.position.set(-0.14, 1.15, -0.25);
  leftForearm.rotation.x = 1.45;
  leftForearm.rotation.y = -0.52;
  leftForearm.userData.hitZone = 'body';

  const rightUpperArm = new THREE.Mesh(
    new THREE.CylinderGeometry(armRadius, armRadius * 0.85, 0.32, 10),
    rightArmMat
  );
  rightUpperArm.position.set(0.25 * torsoWScale, 1.24, -0.06);
  rightUpperArm.rotation.x = 0.85;
  rightUpperArm.rotation.z = 0.16;
  rightUpperArm.userData.hitZone = 'body';

  const rightForearm = new THREE.Mesh(
    new THREE.CylinderGeometry(armRadius * 0.84, armRadius * 0.7, 0.27, 10),
    rightArmMat === sleeveMat ? gloveMat : rightArmMat
  );
  rightForearm.position.set(0.21, 1.14, -0.21);
  rightForearm.rotation.x = 1.45;
  rightForearm.userData.hitZone = 'body';

  // Sculpted gloved hands gripping weapon
  const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.062, 0.088), gloveMat);
  leftHand.position.set(0.06, 1.15, -0.4);
  disableRaycast(leftHand);
  const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.062, 0.088), gloveMat);
  rightHand.position.set(0.18, 1.13, -0.31);
  disableRaycast(rightHand);
  root.add(leftHand, rightHand);

  // Signature Arm Straps / Claws / Wind Wraps / Artifact Glow / Hydraulic Gauntlets
  if (traits.armTrait === 'shadow_straps') {
    for (let s = 0; s < 3; s++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.008, 6, 12), signatureGlowMat);
      band.position.set(-0.15, 1.15, -0.18 - s * 0.05);
      band.userData.hitZone = 'body';
      root.add(band);
    }
  } else if (traits.armTrait === 'wind_wraps') {
    for (let s = 0; s < 2; s++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 6, 12), signatureGlowMat);
      wrap.position.set(-0.14 + s * 0.03, 1.15, -0.2 - s * 0.06);
      disableRaycast(wrap);
      root.add(wrap);
    }
  } else if (traits.armTrait === 'bionic_twin_orange') {
    const pistonL = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8), vestMat);
    pistonL.position.set(-0.19, 1.19, -0.22);
    pistonL.rotation.x = 1.45;
    const pistonR = pistonL.clone();
    pistonR.position.x = 0.24;
    disableRaycast(pistonL);
    disableRaycast(pistonR);
    root.add(pistonL, pistonR);
  } else if (traits.armTrait === 'claw_left') {
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 5), signatureGlowMat);
    claw.position.set(-0.08, 1.14, -0.44);
    claw.rotation.x = -Math.PI / 2;
    disableRaycast(claw);
    root.add(claw);
  } else if (traits.armTrait === 'artifact_right') {
    const orb = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.012, 8, 16), signatureGlowMat);
    orb.position.set(0.21, 1.14, -0.26);
    disableRaycast(orb);
    root.add(orb);
  }

  // 4. UV-Aligned Sculpted Head, Ears, Layered Hairstyles, Headgear & Face Accessories
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.076, 0.1, 10), bareSkinMat);
  neck.position.set(0, 1.47, 0);
  neck.userData.hitZone = 'body';

  // SphereGeometry(r, 22, 18, Math.PI/2, Math.PI*2) places UV u=0.5 (x=128 on canvas) at exact -Z FRONT!
  const headMesh = new THREE.Mesh(
    traits.build === 'robot'
      ? new THREE.BoxGeometry(0.245, 0.285, 0.26)
      : new THREE.SphereGeometry(0.155, 22, 18, Math.PI / 2, Math.PI * 2),
    skinMat
  );
  headMesh.position.set(0, 1.62, 0);
  if (traits.build !== 'robot') headMesh.scale.set(0.92, 1.06, 0.96);
  headMesh.castShadow = true;
  headMesh.userData.hitZone = 'head';

  // Sculpted Ears for humanoids without full headgear cover
  if (traits.build !== 'robot' && traits.headgear !== 'hood' && traits.faceAccessory !== 'mask_cypher') {
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), bareSkinMat);
    earL.scale.set(0.45, 0.95, 0.72);
    earL.position.set(-0.144, 1.615, 0.01);
    const earR = earL.clone();
    earR.position.x = 0.144;
    disableRaycast(earL);
    disableRaycast(earR);
    root.add(earL, earR);
  }

  // Sculpted Layered Hairstyles (distinct multi-strand 3D silhouettes!)
  if (traits.hairStyle !== 'none') {
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.159, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    hairCrown.position.set(0, 1.635, 0.014);
    hairCrown.scale.set(0.95, 1.05, 0.98);
    hairCrown.userData.hitZone = 'head';
    root.add(hairCrown);

    if (traits.hairStyle === 'topknot') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), hairMat);
      bun.position.set(0, 1.77, 0.085);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.19, 8), hairMat);
      tail.position.set(0, 1.69, 0.14);
      tail.rotation.x = 0.58;
      // Swept bangs framing Jett's forehead
      const bangL = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 6), hairMat);
      bangL.position.set(-0.075, 1.7, -0.115);
      bangL.rotation.set(0.45, 0, -0.35);
      const bangR = bangL.clone();
      bangR.position.x = 0.075;
      bangR.rotation.z = 0.35;
      disableRaycast(bun);
      disableRaycast(tail);
      disableRaycast(bangL);
      disableRaycast(bangR);
      root.add(bun, tail, bangL, bangR);
    } else if (traits.hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.076, 12, 10), hairMat);
      bun.position.set(0, 1.79, 0.055);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), signatureGlowMat);
      pin.rotation.z = 1.25;
      pin.position.set(0, 1.79, 0.055);
      disableRaycast(bun);
      disableRaycast(pin);
      root.add(bun, pin);
    } else if (traits.hairStyle === 'flattop') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.095, 0.21), hairMat);
      top.position.set(0, 1.76, 0.01);
      disableRaycast(top);
      root.add(top);
    } else if (traits.hairStyle === 'twintails') {
      const bunL = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.24, 8), hairMat);
      bunL.position.set(-0.155, 1.65, 0.06);
      bunL.rotation.z = 0.44;
      const streakL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.19, 0.028), secondaryMat);
      streakL.position.set(-0.175, 1.63, 0.06);
      streakL.rotation.z = 0.44;
      const bunR = bunL.clone();
      bunR.position.x = 0.155;
      bunR.rotation.z = -0.44;
      const streakR = streakL.clone();
      streakR.position.x = 0.175;
      streakR.rotation.z = -0.44;
      disableRaycast(bunL);
      disableRaycast(bunR);
      disableRaycast(streakL);
      disableRaycast(streakR);
      root.add(bunL, bunR, streakL, streakR);
    } else if (traits.hairStyle === 'spiky') {
      for (let sp = -2; sp <= 2; sp++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.135, 6), hairMat);
        spike.position.set(sp * 0.045, 1.77, -0.02 + Math.abs(sp) * 0.02);
        spike.rotation.z = -sp * 0.26;
        spike.rotation.x = -0.25;
        disableRaycast(spike);
        root.add(spike);
      }
    } else if (traits.hairStyle === 'long' || traits.hairStyle === 'bob') {
      const backLen = traits.hairStyle === 'long' ? 0.36 : 0.19;
      const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, backLen, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9), hairMat);
      backHair.position.set(0, 1.62 - backLen * 0.36, 0.045);
      // Side framing hair strands
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.036, backLen * 0.72, 0.055), hairMat);
      sideL.position.set(-0.132, 1.59 - backLen * 0.2, -0.03);
      const sideR = sideL.clone();
      sideR.position.x = 0.132;
      disableRaycast(backHair);
      disableRaycast(sideL);
      disableRaycast(sideR);
      root.add(backHair, sideL, sideR);
    } else if (traits.hairStyle === 'ponytail' || traits.hairStyle === 'braid') {
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.02, 0.26, 8), hairMat);
      tail.position.set(0, 1.56, 0.15);
      tail.rotation.x = 0.32;
      disableRaycast(tail);
      root.add(tail);
    } else if (traits.hairStyle === 'swept' || traits.hairStyle === 'slick') {
      const sweep = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.2), hairMat);
      sweep.position.set(traits.hairStyle === 'swept' ? 0.02 : 0, 1.745, -0.01);
      sweep.rotation.z = traits.hairStyle === 'swept' ? -0.18 : 0;
      disableRaycast(sweep);
      root.add(sweep);
    }
  }

  // Signature Headgear (Cypher Fedora, Brimstone Beret, Killjoy Beanie, Raze/Miks Headphones, Omen/Hush Hood)
  if (traits.headgear === 'hood') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.215, 0.31, 12), solidJacketMat);
    hood.position.set(0, 1.68, 0.03);
    hood.scale.set(0.95, 1, 1.12);
    hood.userData.hitZone = 'head';
    const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.026, 8, 16), secondaryMat);
    hoodRim.position.set(0, 1.62, -0.045);
    disableRaycast(hoodRim);
    root.add(hood, hoodRim);
  } else if (traits.headgear === 'fedora') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.285, 0.022, 22), solidJacketMat);
    brim.position.set(0, 1.73, -0.01);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.162, 0.12, 16), solidJacketMat);
    crown.position.set(0, 1.79, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.164, 0.028, 16), secondaryMat);
    band.position.set(0, 1.75, 0);
    disableRaycast(brim);
    disableRaycast(crown);
    disableRaycast(band);
    root.add(brim, crown, band);
  } else if (traits.headgear === 'beret') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.155, 0.072, 16), secondaryMat);
    beret.position.set(0.03, 1.75, 0);
    beret.rotation.z = -0.22;
    disableRaycast(beret);
    root.add(beret);
  } else if (traits.headgear === 'beanie') {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.168, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      secondaryMat
    );
    beanie.position.set(0, 1.66, 0.01);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.022, 8, 18), secondaryMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 1.69, 0.01);
    disableRaycast(beanie);
    disableRaycast(cuff);
    root.add(beanie, cuff);
  } else if (traits.headgear === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.018, 8, 18, Math.PI), secondaryMat);
    band.position.set(0, 1.66, 0);
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.044, 12), secondaryMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.166, 1.62, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.166;
    disableRaycast(band);
    disableRaycast(cupL);
    disableRaycast(cupR);
    root.add(band, cupL, cupR);
  } else if (traits.headgear === 'visor_robo') {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.19), secondaryMat);
    fin.position.set(0, 1.81, 0.02);
    disableRaycast(fin);
    root.add(fin);
  } else if (traits.headgear === 'crown_prism' || traits.headgear === 'crest') {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.014, 6, 18), signatureGlowMat);
    crown.rotation.x = Math.PI / 2 + 0.2;
    crown.position.set(0, 1.74, -0.01);
    disableRaycast(crown);
    root.add(crown);
  } else if (traits.headgear === 'headband') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 6, 18), sleeveMat);
    band.rotation.x = Math.PI / 2 - 0.15;
    band.position.set(0, 1.7, 0);
    disableRaycast(band);
    root.add(band);
  }

  // Face Accessories (Sculpted Respirators, Cypher Monocular, Omen Glowing Slits, Glasses, Beards)
  if (traits.faceAccessory === 'omen_eyes') {
    for (let e = -1; e <= 1; e++) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.066, 0.025), signatureGlowMat);
      slit.position.set(e * 0.044, 1.63, -0.145);
      slit.userData.hitZone = 'head';
      root.add(slit);
    }
  } else if (traits.faceAccessory === 'mask_cypher') {
    const faceMask = new THREE.Mesh(new THREE.SphereGeometry(0.156, 16, 14), skinMat);
    faceMask.position.set(0, 1.62, -0.005);
    faceMask.scale.set(0.92, 1.05, 0.96);
    faceMask.userData.hitZone = 'head';
    const monoEye = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.038, 12), signatureGlowMat);
    monoEye.rotation.x = Math.PI / 2;
    monoEye.position.set(0.042, 1.64, -0.148);
    monoEye.userData.hitZone = 'head';
    root.add(faceMask, monoEye);
  } else if (traits.faceAccessory === 'mask_respirator' || traits.faceAccessory === 'oni_mask') {
    const mask = new THREE.Mesh(
      new THREE.BoxGeometry(0.195, 0.092, 0.12),
      traits.faceAccessory === 'mask_respirator' ? vestMat : secondaryMat
    );
    mask.position.set(0, 1.56, -0.088);
    mask.userData.hitZone = 'head';
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.036, 0.035), signatureGlowMat);
    vent.position.set(0, 1.56, -0.152);
    vent.userData.hitZone = 'head';
    if (hasUltimateMaskForm && agentId !== 'viper') {
      // Veto and Yoru only wear their masks/shells while their Ultimate is active;
      // Viper always wears her lower mouth respirator mask.
      mask.visible = false;
      vent.visible = false;
      proceduralUltMaskParts.push(mask, vent);
    }
    root.add(mask, vent);
  } else if (
    traits.faceAccessory === 'glasses_round' ||
    traits.faceAccessory === 'glasses_square' ||
    traits.faceAccessory === 'sunglasses'
  ) {
    const isRound = traits.faceAccessory === 'glasses_round';
    const lensMat = new THREE.MeshStandardMaterial({
      color: traits.faceAccessory === 'sunglasses' ? 0x090d16 : traits.signatureGlowHex,
      emissive: traits.faceAccessory === 'sunglasses' ? 0xf59e0b : traits.signatureGlowHex,
      emissiveIntensity: 0.42,
      roughness: 0.1,
      metalness: 0.85,
    });
    const frameMat = traits.faceAccessory === 'glasses_square' ? goldMat : vestMat;
    const gL = new THREE.Mesh(
      isRound ? new THREE.CylinderGeometry(0.032, 0.032, 0.014, 12) : new THREE.BoxGeometry(0.058, 0.036, 0.014),
      lensMat
    );
    if (isRound) gL.rotation.x = Math.PI / 2;
    gL.position.set(-0.046, 1.635, -0.15);
    const gR = gL.clone();
    gR.position.x = 0.046;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.01, 0.014), frameMat);
    bridge.position.set(0, 1.64, -0.15);
    disableRaycast(gL);
    disableRaycast(gR);
    disableRaycast(bridge);
    root.add(gL, gR, bridge);
  } else if (traits.faceAccessory === 'bionic_eye' || traits.faceAccessory === 'eye_crest') {
    const eyeGlow = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), signatureGlowMat);
    eyeGlow.position.set(0.048, 1.635, -0.145);
    disableRaycast(eyeGlow);
    root.add(eyeGlow);
  } else if (traits.faceAccessory === 'beard') {
    const beard = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.068, 0.095, 10), hairMat);
    beard.position.set(0, 1.535, -0.075);
    disableRaycast(beard);
    root.add(beard);
  }

  // Subtle Team Rim Forehead Trim Strip (tagged with isTeamTrim for enemy red / ally blue clarity!)
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(traits.build === 'robot' ? 0.2 : 0.19, 0.024, 0.045),
    traits.faceAccessory === 'visor' ? signatureGlowMat : rimHighlightMat
  );
  visor.position.set(0, traits.faceAccessory === 'visor' ? 1.64 : 1.695, -0.132);
  visor.userData.hitZone = 'head';
  if (traits.faceAccessory !== 'visor') {
    visor.userData.isTeamTrim = true;
  }

  // 5. Iconic Sculpted Back Props & Breather Tubes (disabled from raycast so hitboxes stay clean & fair!)
  const backGroup = new THREE.Group();
  disableRaycast(backGroup);

  if (traits.backProp === 'toxin_tanks') {
    const tankL = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.34, 10), signatureGlowMat);
    tankL.position.set(-0.075, 1.18, 0.18);
    const tankR = tankL.clone();
    tankR.position.x = 0.075;
    backGroup.add(tankL, tankR);

    // Viper curved green breather hoses looping from cheek mask to back toxin tanks
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.08, 1.54, -0.08),
        new THREE.Vector3(side * 0.13, 1.46, 0.03),
        new THREE.Vector3(side * 0.11, 1.36, 0.14),
        new THREE.Vector3(side * 0.075, 1.32, 0.18),
      ]);
      const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.013, 8, false), vestMat);
      backGroup.add(hose);
    }
  } else if (traits.backProp === 'quiver') {
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.44, 8), secondaryMat);
    quiver.position.set(0.08, 1.24, 0.17);
    quiver.rotation.z = -0.38;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 6, 16, Math.PI), signatureGlowMat);
    bow.position.set(0, 1.22, 0.21);
    bow.rotation.z = 0.45;
    backGroup.add(quiver, bow);
  } else if (traits.backProp === 'satchel_rocket') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.56, 12), secondaryMat);
    tube.position.set(-0.04, 1.25, 0.19);
    tube.rotation.z = 0.55;
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.14, 10), signatureGlowMat);
    warhead.position.set(-0.22, 1.49, 0.19);
    warhead.rotation.z = 0.55;
    backGroup.add(tube, warhead);
  } else if (traits.backProp === 'cape_shadow' || traits.backProp === 'cape_asym') {
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(traits.backProp === 'cape_shadow' ? 0.42 : 0.28, 0.72, 0.028),
      solidJacketMat
    );
    cape.position.set(traits.backProp === 'cape_asym' ? -0.08 : 0, 1.0, 0.17);
    cape.rotation.x = 0.16;
    backGroup.add(cape);
  } else if (traits.backProp === 'surge_fins') {
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.36, 0.14), signatureGlowMat);
    finL.position.set(-0.09, 1.26, 0.18);
    finL.rotation.z = 0.25;
    const finR = finL.clone();
    finR.position.x = 0.09;
    finR.rotation.z = -0.25;
    backGroup.add(finL, finR);
  } else if (
    traits.backProp === 'tech_pack' ||
    traits.backProp === 'orbital_pack' ||
    traits.backProp === 'pet_canister' ||
    traits.backProp === 'ammo_rack'
  ) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.12), vestMat);
    pack.position.set(0, 1.18, 0.17);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.036), signatureGlowMat);
    core.position.set(0, 1.2, 0.235);
    backGroup.add(pack, core);
  } else if (traits.backProp === 'jade_orbs') {
    for (let o = -1; o <= 1; o += 2) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), signatureGlowMat);
      orb.position.set(o * 0.2, 0.9, -0.02);
      backGroup.add(orb);
    }
  } else if (traits.backProp === 'prism_halo') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 22), signatureGlowMat);
    halo.position.set(0, 1.38, 0.19);
    backGroup.add(halo);
  } else if (traits.backProp === 'butterfly_wings') {
    // Clove extruded butterfly silhouette wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.bezierCurveTo(0.14, 0.18, 0.26, 0.14, 0.2, -0.04);
    wingShape.bezierCurveTo(0.22, -0.18, 0.08, -0.22, 0, -0.06);
    wingShape.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.016, bevelEnabled: false });
    const wingR = new THREE.Mesh(wingGeo, signatureGlowMat);
    wingR.position.set(0.02, 1.26, 0.17);
    wingR.rotation.y = -0.35;
    const wingL = wingR.clone();
    wingL.scale.x = -1;
    wingL.position.x = -0.02;
    wingL.rotation.y = 0.35;
    backGroup.add(wingL, wingR);
  } else if (traits.backProp === 'kunai_belt') {
    for (let k = -1; k <= 1; k++) {
      const kunai = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.16, 4), silverMat);
      kunai.position.set(-0.2, 0.85, -0.04 + k * 0.045);
      kunai.rotation.x = Math.PI;
      backGroup.add(kunai);
    }
  } else if (traits.backProp === 'spycam') {
    const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.048, 14), signatureGlowMat);
    cam.rotation.x = Math.PI / 2;
    cam.position.set(0, 1.24, 0.16);
    backGroup.add(cam);
  }
  backGroup.traverse(disableRaycast);

  // 6. RightHand Socket Joint & Third-Person Held Weapon Group (weapon is ALWAYS parented to RightHand!)
  // Local origin (0, 0, 0) of weaponGroup is exact right-palm grip center so weapons never float.
  const rightHandJoint = new THREE.Group();
  rightHandJoint.name = 'RightHandSocket';
  rightHandJoint.position.set(0.115, 1.225, -0.265);

  const weaponGroup = new THREE.Group();
  weaponGroup.name = 'ThirdPersonWeaponGroup';
  const tpReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.072, 0.34), vestMat);
  tpReceiver.position.set(0.0, 0.052, -0.14);
  const tpHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.056, 0.24), trouserMat);
  tpHandguard.position.set(0.0, 0.054, -0.41);
  const tpStock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.088, 0.20), vestMat);
  tpStock.position.set(0.0, 0.04, 0.11);
  const tpBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.24, 8), trouserMat);
  tpBarrel.rotation.x = Math.PI / 2;
  tpBarrel.position.set(0.0, 0.064, -0.60);
  const tpOptic = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.03, 0.095), vestMat);
  tpOptic.position.set(0.0, 0.098, -0.15);
  const tpGrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.095, 0.044), vestMat);
  tpGrip.position.set(0.0, -0.005, 0.0);
  tpGrip.rotation.x = 0.22;
  const tpMag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.145, 0.048), vestMat);
  tpMag.position.set(0.0, -0.042, -0.185);
  tpMag.rotation.x = -0.22;
  const tpTrim = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.014, 0.32), rimHighlightMat);
  tpTrim.position.set(0.0, 0.082, -0.145);
  tpTrim.userData.isTeamTrim = true;
  const tpFallbackParts = [
    tpReceiver,
    tpHandguard,
    tpStock,
    tpBarrel,
    tpOptic,
    tpGrip,
    tpMag,
    tpTrim,
  ];
  for (const part of tpFallbackParts) {
    part.visible = useTrainingBotRig;
    part.userData.isTpFallback = true;
    disableRaycast(part);
  }
  weaponGroup.add(tpReceiver, tpHandguard, tpStock, tpBarrel, tpOptic, tpGrip, tpMag, tpTrim);

  // 3P multi-layer volumetric muzzle flash mounted at barrel tip (zero per-shot allocation)
  const tpMuzzleFlash = createMultiLayerMuzzleFlash(false);
  tpMuzzleFlash.position.set(0, 0.068, -0.63);
  tpMuzzleFlash.visible = false;
  weaponGroup.add(tpMuzzleFlash);

  rightHandJoint.add(weaponGroup);

  // 7. Crisp Floating Agent Nameplate Sprite (occluded by walls via depthTest: true, never raycasted)
  const roleShort =
    agent.role === 'Duelist'
      ? 'DUE'
      : agent.role === 'Initiator'
      ? 'INI'
      : agent.role === 'Controller'
      ? 'CTR'
      : 'SEN';
  let badgeTex = createAgentBadgeTexture(agent.nameJa, roleShort, !isEnemy);
  const badgeMat = new THREE.SpriteMaterial({
    map: badgeTex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const badgeSprite = new THREE.Sprite(badgeMat);
  badgeSprite.position.set(0, 2.06, 0);
  badgeSprite.scale.set(0.96, 0.24, 1);
  disableRaycast(badgeSprite);

  // 8. Recon reveal wireframe shell (hidden unless scanned)
  const reconOutlineMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    wireframe: true,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  });
  const reconShell = new THREE.Group();
  const rBody = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 1.72, 10), reconOutlineMat);
  rBody.position.set(0, 0.88, 0);
  disableRaycast(rBody);
  reconShell.add(rBody);
  reconShell.visible = false;

  // 8b. Procedural fallback Enemy Rimlight Halo (hidden once high-poly .vmesh/.glb Fresnel shader mounts)
  const enemyOutlineMat = new THREE.MeshBasicMaterial({
    color: initialHighlightHex,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const enemyRimShell = new THREE.Group();
  const rimHead = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), enemyOutlineMat);
  rimHead.position.set(0, 1.61, 0);
  const rimTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.245, 0.44, 6, 12), enemyOutlineMat);
  rimTorso.position.set(0, 1.13, 0);
  const rimLegL = new THREE.Mesh(new THREE.CapsuleGeometry(0.098, 0.56, 4, 8), enemyOutlineMat);
  rimLegL.position.set(-0.115, 0.42, 0);
  const rimLegR = rimLegL.clone();
  rimLegR.position.x = 0.115;
  enemyRimShell.add(rimHead, rimTorso, rimLegL, rimLegR);
  enemyRimShell.traverse((o) => disableRaycast(o));
  enemyRimShell.visible = isEnemy && !options?.isShowcase;

  root.add(
    leftLeg,
    rightLeg,
    torsoMesh,
    chestVest,
    chestAccent,
    utilityBelt,
    chestBeacon,
    shoulderTrimL,
    shoulderTrimR,
    shoulderCapL,
    shoulderCapR,
    leftUpperArm,
    leftForearm,
    rightUpperArm,
    rightForearm,
    neck,
    headMesh,
    visor,
    backGroup,
    rightHandJoint,
    badgeSprite,
    reconShell,
    enemyRimShell
  );

  if (options?.hideWeapon) {
    rightHandJoint.visible = false;
    weaponGroup.visible = false;
  }
  if (options?.hideBadge) {
    badgeSprite.visible = false;
  }

  let bundleHeadMesh: THREE.Mesh = headMesh;
  let bundleTorsoMesh: THREE.Mesh = torsoMesh;
  let bundleLeftLeg: THREE.Mesh = leftLeg;
  let bundleRightLeg: THREE.Mesh = rightLeg;

  interface TrainingBotRigRefs {
    group: THREE.Group;
    hipsPivot: THREE.Group;
    torsoPivot: THREE.Group;
    neckPivot: THREE.Group;
    headPivot: THREE.Group;
    leftLegPivot: THREE.Mesh;
    rightLegPivot: THREE.Mesh;
    shoulderJointL: THREE.Mesh;
    shoulderJointR: THREE.Mesh;
    upperArmL: THREE.Mesh;
    upperArmR: THREE.Mesh;
    elbowJointL: THREE.Mesh;
    elbowJointR: THREE.Mesh;
    forearmL: THREE.Mesh;
    forearmR: THREE.Mesh;
    handL: THREE.Mesh;
    handR: THREE.Mesh;
    visorMat: THREE.MeshStandardMaterial;
  }
  let trainingBotRig: TrainingBotRigRefs | null = null;

  if (useTrainingBotRig) {
    // Hide and de-raycast legacy mannequin parts so ONLY the articulated Training Bot rig renders & hit-tests
    const keepOverlay = new Set<THREE.Object3D>([rightHandJoint, badgeSprite, reconShell]);
    for (const child of root.children) {
      if (!keepOverlay.has(child)) {
        child.visible = false;
        child.traverse((o) => {
          disableRaycast(o);
        });
      }
    }
    enemyRimShell.visible = false;
    root.userData.isTrainingBot = true;

    // High-contrast AimPro Training Bot materials (dark slate chassis + composite joints + titanium plates)
    const botChassisMat = new THREE.MeshStandardMaterial({
      color: 0x263140,
      map: textures?.carbonFiberTexture ?? textures?.gunMetalTexture ?? null,
      roughness: 0.72,
      metalness: 0.18,
      envMapIntensity: 0.3,
    });
    const botJointMat = new THREE.MeshStandardMaterial({
      color: 0x131a23,
      roughness: 0.85,
      metalness: 0.12,
      envMapIntensity: 0.22,
    });
    const botPlateMat = new THREE.MeshStandardMaterial({
      color: 0x4b5c72,
      map: textures?.gunMetalTexture ?? null,
      roughness: 0.54,
      metalness: 0.3,
      envMapIntensity: 0.38,
    });
    const botVisorMat = new THREE.MeshStandardMaterial({
      color: isEnemy ? 0xff4655 : 0x38bdf8,
      emissive: isEnemy ? 0xff3b52 : 0x22d3ee,
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.2,
    });

    for (const bm of [botChassisMat, botJointMat, botPlateMat]) {
      attachAimProCharacterShaderToMaterial(bm, 0.58);
      attachEnemyHighlightShaderToMaterial(bm, highlightUniforms);
    }

    const botRigGroup = new THREE.Group();
    botRigGroup.name = 'trainingBotRig';

    // Articulated Spine & Head Hierarchy: Hips -> Torso -> Neck -> Head (exact Y=1.58m visor standing)
    const hipsPivot = new THREE.Group();
    hipsPivot.name = 'trainingBotHips';
    hipsPivot.position.set(0, 0.82, 0);

    const pelvisBlock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.19), botJointMat);
    pelvisBlock.castShadow = true;
    pelvisBlock.userData.hitZone = 'body';
    const beltArmor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.22), botPlateMat);
    beltArmor.position.set(0, 0.04, 0);
    beltArmor.userData.hitZone = 'body';
    hipsPivot.add(pelvisBlock, beltArmor);

    const torsoPivot = new THREE.Group();
    torsoPivot.name = 'trainingBotTorso';
    torsoPivot.position.set(0, 0.06, 0);

    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.20, 10), botJointMat);
    abdomen.position.set(0, 0.10, 0);
    abdomen.userData.hitZone = 'body';

    const botTorsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 0.23), botChassisMat);
    botTorsoMesh.position.set(0, 0.28, 0);
    botTorsoMesh.castShadow = true;
    botTorsoMesh.userData.hitZone = 'body';

    const breastPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.055), botPlateMat);
    breastPlate.position.set(0, 0.29, -0.115);
    breastPlate.rotation.x = -0.1;
    breastPlate.userData.hitZone = 'body';

    const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.02), botVisorMat);
    chestCore.position.set(0, 0.33, -0.144);
    chestCore.userData.hitZone = 'body';

    const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.10), botPlateMat);
    backPack.position.set(0, 0.29, 0.135);
    backPack.userData.hitZone = 'body';

    const backVent = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.022), botVisorMat);
    backVent.position.set(0, 0.30, 0.188);
    disableRaycast(backVent);

    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.055, 0.17), botPlateMat);
    collarL.position.set(-0.145, 0.43, 0);
    collarL.userData.hitZone = 'body';
    const collarR = collarL.clone();
    collarR.position.x = 0.145;
    collarR.userData.hitZone = 'body';

    torsoPivot.add(
      abdomen,
      botTorsoMesh,
      breastPlate,
      chestCore,
      backPack,
      backVent,
      collarL,
      collarR
    );

    const neckPivot = new THREE.Group();
    neckPivot.name = 'trainingBotNeck';
    neckPivot.position.set(0, 0.46, 0);
    const neckColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.11, 10), botJointMat);
    neckColumn.position.set(0, 0.05, 0);
    neckColumn.userData.hitZone = 'body';
    neckPivot.add(neckColumn);

    const headPivot = new THREE.Group();
    headPivot.name = 'trainingBotHead';
    headPivot.position.set(0, 0.12, 0);

    const botHeadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.134, 18, 14), botChassisMat);
    botHeadMesh.scale.set(0.95, 1.05, 1.04);
    botHeadMesh.position.set(0, 0.12, 0);
    botHeadMesh.castShadow = true;
    botHeadMesh.userData.hitZone = 'head';

    const helmetCrest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.22), botPlateMat);
    helmetCrest.position.set(0, 0.23, 0.005);
    helmetCrest.userData.hitZone = 'head';

    const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.092, 0.18), botPlateMat);
    jawPlate.position.set(0, 0.045, -0.02);
    jawPlate.userData.hitZone = 'head';

    const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.054, 0.13), botVisorMat);
    visorBand.position.set(0, 0.135, -0.084);
    visorBand.userData.hitZone = 'head';

    const earPodL = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 10), botPlateMat);
    earPodL.rotation.z = Math.PI / 2;
    earPodL.position.set(-0.132, 0.12, 0.005);
    earPodL.userData.hitZone = 'head';
    const earPodR = earPodL.clone();
    earPodR.position.x = 0.132;
    earPodR.userData.hitZone = 'head';

    headPivot.add(botHeadMesh, helmetCrest, jawPlate, visorBand, earPodL, earPodR);
    neckPivot.add(headPivot);
    torsoPivot.add(neckPivot);
    hipsPivot.add(torsoPivot);

    // Articulated Legs: Hip -> Thigh -> Knee -> Shin -> Ankle -> Boot (flush Y=0)
    const botThighGeo = new THREE.CylinderGeometry(0.088, 0.072, 0.38, 10);
    botThighGeo.translate(0, -0.19, 0);
    const botShinGeo = new THREE.CylinderGeometry(0.072, 0.054, 0.34, 10);
    botShinGeo.translate(0, -0.17, 0);

    const buildBotLeg = (side: -1 | 1): THREE.Mesh => {
      const thigh = new THREE.Mesh(botThighGeo, botChassisMat);
      thigh.name = side < 0 ? 'trainingBotLeftLeg' : 'trainingBotRightLeg';
      thigh.position.set(side * 0.11, 0.8, 0);
      thigh.castShadow = true;
      thigh.userData.hitZone = 'limb';

      const hipSphere = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), botJointMat);
      hipSphere.userData.hitZone = 'limb';
      const thighArmor = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.11), botPlateMat);
      thighArmor.position.set(side * 0.075, -0.19, 0);
      thighArmor.userData.hitZone = 'limb';

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.4, 0);
      const kneeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), botJointMat);
      kneeSphere.userData.hitZone = 'limb';
      const kneeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.095, 0.072), botPlateMat);
      kneeGuard.position.set(0, 0.01, -0.062);
      kneeGuard.userData.hitZone = 'limb';
      const shin = new THREE.Mesh(botShinGeo, botChassisMat);
      shin.castShadow = true;
      shin.userData.hitZone = 'limb';

      const footPivot = new THREE.Group();
      footPivot.position.set(0, -0.35, 0);
      const ankleSphere = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), botJointMat);
      ankleSphere.userData.hitZone = 'limb';
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.066, 0.22), botJointMat);
      boot.position.set(0, -0.005, -0.04);
      boot.userData.hitZone = 'limb';
      const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.048, 0.09), botPlateMat);
      toeCap.position.set(0, -0.015, -0.155);
      toeCap.userData.hitZone = 'limb';
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.022, 0.26), botJointMat);
      sole.position.set(0, -0.039, -0.052);
      sole.userData.hitZone = 'limb';

      footPivot.add(ankleSphere, boot, toeCap, sole);
      kneePivot.add(kneeSphere, kneeGuard, shin, footPivot);
      thigh.add(hipSphere, thighArmor, kneePivot);
      thigh.userData.kneePivot = kneePivot;
      thigh.userData.footPivot = footPivot;
      return thigh;
    };

    const botLeftLeg = buildBotLeg(-1);
    const botRightLeg = buildBotLeg(1);

    // Articulated 2-Bone IK Arm Segments + Pauldron Caps + Mechanical Elbows + Gauntlets
    const botUpperArmGeo = new THREE.CylinderGeometry(0.058, 0.050, 0.285, 10);
    const botForearmGeo = new THREE.CylinderGeometry(0.050, 0.040, 0.275, 10);

    const shoulderJointL = new THREE.Mesh(new THREE.SphereGeometry(0.084, 10, 8), botPlateMat);
    shoulderJointL.userData.hitZone = 'body';
    const shoulderJointR = new THREE.Mesh(new THREE.SphereGeometry(0.084, 10, 8), botPlateMat);
    shoulderJointR.userData.hitZone = 'body';

    const upperArmL = new THREE.Mesh(botUpperArmGeo, botChassisMat);
    upperArmL.castShadow = true;
    upperArmL.userData.hitZone = 'body';
    const upperArmR = new THREE.Mesh(botUpperArmGeo, botChassisMat);
    upperArmR.castShadow = true;
    upperArmR.userData.hitZone = 'body';

    const elbowJointL = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 8), botJointMat);
    elbowJointL.userData.hitZone = 'body';
    const elbowJointR = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 8), botJointMat);
    elbowJointR.userData.hitZone = 'body';

    const forearmL = new THREE.Mesh(botForearmGeo, botPlateMat);
    forearmL.castShadow = true;
    forearmL.userData.hitZone = 'body';
    const forearmR = new THREE.Mesh(botForearmGeo, botPlateMat);
    forearmR.castShadow = true;
    forearmR.userData.hitZone = 'body';

    const handL = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.060, 0.086), botJointMat);
    handL.userData.hitZone = 'body';
    const handR = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.060, 0.086), botJointMat);
    handR.userData.hitZone = 'body';

    botRigGroup.add(
      hipsPivot,
      botLeftLeg,
      botRightLeg,
      shoulderJointL,
      shoulderJointR,
      upperArmL,
      upperArmR,
      elbowJointL,
      elbowJointR,
      forearmL,
      forearmR,
      handL,
      handR
    );
    root.add(botRigGroup);

    bundleHeadMesh = botHeadMesh;
    bundleTorsoMesh = botTorsoMesh;
    bundleLeftLeg = botLeftLeg;
    bundleRightLeg = botRightLeg;

    trainingBotRig = {
      group: botRigGroup,
      hipsPivot,
      torsoPivot,
      neckPivot,
      headPivot,
      leftLegPivot: botLeftLeg,
      rightLegPivot: botRightLeg,
      shoulderJointL,
      shoulderJointR,
      upperArmL,
      upperArmR,
      elbowJointL,
      elbowJointR,
      forearmL,
      forearmR,
      handL,
      handR,
      visorMat: botVisorMat,
    };

    options?.onModelReady?.();
  }

  const loadPriority = options?.priority ?? AssetPriority.HIGH;
  const loadSignal = options?.signal;
  let mountedRiggedGlb = false;
  let riggedLeftLegBindY = 0.80;
  let riggedRightLegBindY = 0.80;
  const _syncBoneWorldPos = new THREE.Vector3();
  const _syncBoneLocalPos = new THREE.Vector3();

  const syncRiggedGlbBoneColliders = (crouchWeight = 0) => {
    const isSkeletalRig = animController.getBackendMode() !== 'vertex-shader';
    if (!isSkeletalRig) return;
    root.updateMatrixWorld(true);

    const realRightHandBone = animController.getRightHandBone();
    if (realRightHandBone) {
      realRightHandBone.getWorldPosition(_syncBoneWorldPos);
      _syncBoneLocalPos.copy(_syncBoneWorldPos);
      root.worldToLocal(_syncBoneLocalPos);
      rightHandJoint.position.copy(_syncBoneLocalPos);
    }

    if (options?.isShowcase) return;

    const headBone = animController.getBone('head');
    const chestBone = animController.getBone('chest') ?? animController.getBone('spine');
    const leftLegBone = animController.getBone('leftUpperLeg') ?? animController.getBone('leftLowerLeg');
    const rightLegBone = animController.getBone('rightUpperLeg') ?? animController.getBone('rightLowerLeg');

    if (headBone) {
      headBone.getWorldPosition(_syncBoneWorldPos);
      _syncBoneLocalPos.copy(_syncBoneWorldPos);
      root.worldToLocal(_syncBoneLocalPos);
      headMesh.position.set(
        THREE.MathUtils.clamp(_syncBoneLocalPos.x, -0.65, 0.65),
        THREE.MathUtils.clamp(_syncBoneLocalPos.y, 0.15, 1.95),
        THREE.MathUtils.clamp(_syncBoneLocalPos.z, -0.65, 0.65)
      );
    }
    if (chestBone) {
      chestBone.getWorldPosition(_syncBoneWorldPos);
      _syncBoneLocalPos.copy(_syncBoneWorldPos);
      root.worldToLocal(_syncBoneLocalPos);
      const maxTorsoY = headBone ? headMesh.position.y - 0.43 : 1.65;
      torsoMesh.position.set(
        THREE.MathUtils.clamp(_syncBoneLocalPos.x, -0.65, 0.65),
        THREE.MathUtils.clamp(Math.min(_syncBoneLocalPos.y, maxTorsoY), 0.15, 1.65),
        THREE.MathUtils.clamp(_syncBoneLocalPos.z, -0.65, 0.65)
      );
    }
    if (leftLegBone) {
      leftLegBone.getWorldPosition(_syncBoneWorldPos);
      _syncBoneLocalPos.copy(_syncBoneWorldPos);
      root.worldToLocal(_syncBoneLocalPos);
      const legOffsetY = riggedLeftLegBindY > 0.62 ? -0.34 * (1 - crouchWeight * 0.4) : 0;
      leftLeg.position.set(
        THREE.MathUtils.clamp(_syncBoneLocalPos.x, -0.55, 0.55),
        THREE.MathUtils.clamp(_syncBoneLocalPos.y + legOffsetY, 0.10, 1.05),
        THREE.MathUtils.clamp(_syncBoneLocalPos.z, -0.55, 0.55)
      );
    }
    if (rightLegBone) {
      rightLegBone.getWorldPosition(_syncBoneWorldPos);
      _syncBoneLocalPos.copy(_syncBoneWorldPos);
      root.worldToLocal(_syncBoneLocalPos);
      const legOffsetY = riggedRightLegBindY > 0.62 ? -0.34 * (1 - crouchWeight * 0.4) : 0;
      rightLeg.position.set(
        THREE.MathUtils.clamp(_syncBoneLocalPos.x, -0.55, 0.55),
        THREE.MathUtils.clamp(_syncBoneLocalPos.y + legOffsetY, 0.10, 1.05),
        THREE.MathUtils.clamp(_syncBoneLocalPos.z, -0.55, 0.55)
      );
    }
  };

  const applyOptionalRiggedGlb = (glbAsset: OptionalAgentGlbAsset) => {
    if (root.userData.disposed || loadSignal?.aborted) return;
    mountedRiggedGlb = true;

    if (trainingBotRig) {
      trainingBotRig.group.visible = false;
      trainingBotRig.group.traverse(disableRaycast);
      trainingBotRig = null;
      bundleHeadMesh = headMesh;
      bundleTorsoMesh = torsoMesh;
      bundleLeftLeg = leftLeg;
      bundleRightLeg = rightLeg;
    }

    const prevVmesh = root.getObjectByName('officialVmeshBody');
    if (prevVmesh) root.remove(prevVmesh);
    const prevRigged = root.getObjectByName('riggedAgentGlbBody');
    if (prevRigged) root.remove(prevRigged);

    while (leftLeg.children.length > 0) leftLeg.remove(leftLeg.children[0]);
    while (rightLeg.children.length > 0) rightLeg.remove(rightLeg.children[0]);

    const riggedHeadGeo = new THREE.SphereGeometry(0.165, 14, 12);
    const riggedTorsoGeo = new THREE.CylinderGeometry(0.20, 0.18, 0.56, 12);
    const riggedLegGeo = new THREE.CylinderGeometry(0.115, 0.095, 0.82, 10);
    (headMesh as THREE.Mesh).geometry = riggedHeadGeo;
    (torsoMesh as THREE.Mesh).geometry = riggedTorsoGeo;
    (leftLeg as THREE.Mesh).geometry = riggedLegGeo;
    (rightLeg as THREE.Mesh).geometry = riggedLegGeo;

    headMesh.userData.hitZone = 'head';
    torsoMesh.userData.hitZone = 'body';
    leftLeg.userData.hitZone = 'limb';
    rightLeg.userData.hitZone = 'limb';
    leftUpperArm.userData.hitZone = 'limb';
    leftForearm.userData.hitZone = 'limb';
    rightUpperArm.userData.hitZone = 'limb';
    rightForearm.userData.hitZone = 'limb';

    if (options?.isShowcase) {
      headMesh.visible = false;
      torsoMesh.visible = false;
      leftLeg.visible = false;
      rightLeg.visible = false;
      leftUpperArm.visible = false;
      leftForearm.visible = false;
      rightUpperArm.visible = false;
      rightForearm.visible = false;
    } else {
      const hitProxyMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      });
      const hitColliders: THREE.Mesh[] = [
        headMesh,
        torsoMesh,
        leftLeg,
        rightLeg,
        leftUpperArm,
        leftForearm,
        rightUpperArm,
        rightForearm,
      ];
      for (const collider of hitColliders) {
        collider.material = hitProxyMat;
        collider.visible = true;
        collider.castShadow = false;
        enableRaycast(collider);
      }
      headMesh.position.set(0, 1.56, 0);
      torsoMesh.position.set(0, 1.15, 0);
      leftLeg.position.set(-0.105, 0.45, 0);
      rightLeg.position.set(0.105, 0.45, 0);
    }

    let glbGroup = cloneOptionalAgentGlbScene(glbAsset);
    if (!glbGroup.userData?.agentGlbNormalized) {
      glbGroup = normalizeAgentGlbScene(glbGroup).group;
    }
    glbGroup.name = 'riggedAgentGlbBody';
    glbGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.visible = true;
        o.frustumCulled = false;
        disableRaycast(o);
      }
    });
    root.add(glbGroup);

    const riggedKeepSet = new Set<THREE.Object3D>([
      leftLeg,
      rightLeg,
      torsoMesh,
      headMesh,
      reconShell,
      glbGroup,
    ]);
    if (!options?.isShowcase) {
      riggedKeepSet.add(leftUpperArm);
      riggedKeepSet.add(leftForearm);
      riggedKeepSet.add(rightUpperArm);
      riggedKeepSet.add(rightForearm);
    }
    if (!options?.hideWeapon) riggedKeepSet.add(rightHandJoint);
    if (!options?.hideBadge) riggedKeepSet.add(badgeSprite);
    for (const child of root.children) {
      if (!riggedKeepSet.has(child)) {
        child.visible = false;
      }
    }

    try {
      animController.bindModel(root, glbGroup, glbAsset.animations);
      root.updateMatrixWorld(true);
      const lLegBone = animController.getBone('leftUpperLeg') ?? animController.getBone('leftLowerLeg');
      if (lLegBone) {
        lLegBone.getWorldPosition(_syncBoneWorldPos);
        _syncBoneLocalPos.copy(_syncBoneWorldPos);
        root.worldToLocal(_syncBoneLocalPos);
        riggedLeftLegBindY = _syncBoneLocalPos.y;
      }
      const rLegBone = animController.getBone('rightUpperLeg') ?? animController.getBone('rightLowerLeg');
      if (rLegBone) {
        rLegBone.getWorldPosition(_syncBoneWorldPos);
        _syncBoneLocalPos.copy(_syncBoneWorldPos);
        root.worldToLocal(_syncBoneLocalPos);
        riggedRightLegBindY = _syncBoneLocalPos.y;
      }
      syncRiggedGlbBoneColliders(0);
    } catch (bindErr) {
      console.warn('[AgentModel] Failed to bind optional rigged GLB animator:', agentId, bindErr);
    }
    attachAimProCharacterShaderToHierarchy(glbGroup, 0.34);
    if (!options?.isShowcase) {
      attachEnemyHighlightShaderToHierarchy(glbGroup, highlightUniforms);
    }
    root.userData.isHighPolyVmesh = true;
    root.userData.isRiggedAgentGlb = true;
    options?.onModelReady?.();
  };

  if (useTrainingBotRig) {
    const syncBotGlb = getCachedOptionalAgentGlbSync('training_bot');
    if (syncBotGlb) {
      applyOptionalRiggedGlb(syncBotGlb);
    } else if (typeof window !== 'undefined' && !isOptionalAgentGlbKnownUnavailable('training_bot')) {
      loadOptionalAgentGlb('training_bot', loadPriority, loadSignal)
        .then((glbAsset) => {
          if (glbAsset && !root.userData.disposed && !loadSignal?.aborted) {
            applyOptionalRiggedGlb(glbAsset);
          }
        })
        .catch(() => {
          // Negative cached inside vmeshLoader
        });
    }
  } else {
    const syncOptGlb = getCachedOptionalAgentGlbSync(agentId);
    if (syncOptGlb && !hasDriveOverride && !isCustomGlb) {
      applyOptionalRiggedGlb(syncOptGlb);
    }
  }

  // Upgrade agent & 3P held weapon to full-polygon official .vmesh 3D geometries + full PBR maps (DF + NM + ORM + EM)
  if (!useTrainingBotRig && !mountedRiggedGlb && typeof window !== 'undefined') {
    const slug = getAgentVmeshSlug(agentId);
    const pbrSpec = AGENT_PBR_MANIFEST[slug];
    const driveModelOverride = getAgentDriveModelOverride(agentId);
    const driveFaceOverrideUrl = getAgentFaceTextureOverride(agentId);

    if (driveModelOverride) {
      // Mount the user's Google Drive 3D model cleanly while preserving invisible head/body/limb hitboxes for combat raycasting
      const invisibleHitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      });
      while (leftLeg.children.length > 0) leftLeg.remove(leftLeg.children[0]);
      while (rightLeg.children.length > 0) rightLeg.remove(rightLeg.children[0]);
      (headMesh as THREE.Mesh).material = invisibleHitMat;
      (torsoMesh as THREE.Mesh).material = invisibleHitMat;
      (leftLeg as THREE.Mesh).material = invisibleHitMat;
      (rightLeg as THREE.Mesh).material = invisibleHitMat;
      (leftUpperArm as THREE.Mesh).material = invisibleHitMat;
      (leftForearm as THREE.Mesh).material = invisibleHitMat;
      (rightUpperArm as THREE.Mesh).material = invisibleHitMat;
      (rightForearm as THREE.Mesh).material = invisibleHitMat;
      headMesh.castShadow = false;
      torsoMesh.castShadow = false;
      leftLeg.castShadow = false;
      rightLeg.castShadow = false;
      leftUpperArm.castShadow = false;
      leftForearm.castShadow = false;
      rightUpperArm.castShadow = false;
      rightForearm.castShadow = false;

      const customModelGroup = cloneDriveModelForScene(driveModelOverride);
      customModelGroup.name = 'driveCustomAgentModel';
      customModelGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          disableRaycast(o);
        }
      });
      root.add(customModelGroup);
      animController.bindModel(root, customModelGroup, driveModelOverride.animations);
      attachAimProCharacterShaderToHierarchy(customModelGroup, 0.58);
      if (!options?.isShowcase) {
        attachEnemyHighlightShaderToHierarchy(customModelGroup, highlightUniforms);
      }
      root.userData.isHighPolyVmesh = true;

      const keepSet = new Set<THREE.Object3D>([
        leftLeg,
        rightLeg,
        torsoMesh,
        headMesh,
        reconShell,
        customModelGroup,
      ]);
      if (!options?.isShowcase) {
        keepSet.add(leftUpperArm);
        keepSet.add(leftForearm);
        keepSet.add(rightUpperArm);
        keepSet.add(rightForearm);
      }
      if (!options?.hideWeapon) keepSet.add(rightHandJoint);
      if (!options?.hideBadge) keepSet.add(badgeSprite);
      for (const child of root.children) {
        if (!keepSet.has(child)) {
          child.visible = false;
        }
      }
      options?.onModelReady?.();
    } else if (isCustomGlbAgent(agentId)) {
      // On-demand official custom GLB character (ユリ / ウベ / シンペイ) — loaded via AssetManager ONLY when requested
      const keepSet = new Set<THREE.Object3D>([
        leftLeg,
        rightLeg,
        torsoMesh,
        headMesh,
        reconShell,
      ]);
      if (!options?.isShowcase) {
        keepSet.add(leftUpperArm);
        keepSet.add(leftForearm);
        keepSet.add(rightUpperArm);
        keepSet.add(rightForearm);
      }
      if (!options?.hideWeapon) keepSet.add(rightHandJoint);
      if (!options?.hideBadge) keepSet.add(badgeSprite);
      for (const child of root.children) {
        if (!keepSet.has(child)) {
          child.visible = false;
        }
      }
      for (const legChild of leftLeg.children) legChild.visible = false;
      for (const legChild of rightLeg.children) legChild.visible = false;

      if (options?.isShowcase) {
        headMesh.visible = false;
        torsoMesh.visible = false;
        leftLeg.visible = false;
        rightLeg.visible = false;
      } else {
        const invisibleHitMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          colorWrite: false,
        });
        (headMesh as THREE.Mesh).material = invisibleHitMat;
        (torsoMesh as THREE.Mesh).material = invisibleHitMat;
        (leftLeg as THREE.Mesh).material = invisibleHitMat;
        (rightLeg as THREE.Mesh).material = invisibleHitMat;
        (leftUpperArm as THREE.Mesh).material = invisibleHitMat;
        (leftForearm as THREE.Mesh).material = invisibleHitMat;
        (rightUpperArm as THREE.Mesh).material = invisibleHitMat;
        (rightForearm as THREE.Mesh).material = invisibleHitMat;
        headMesh.castShadow = false;
        torsoMesh.castShadow = false;
        leftLeg.castShadow = false;
        rightLeg.castShadow = false;
        leftUpperArm.castShadow = false;
        leftForearm.castShadow = false;
        rightUpperArm.castShadow = false;
        rightForearm.castShadow = false;
      }

      const assetKey = getCustomGlbAgentAssetKey(agentId);
      const mountCustomGlb = async (loaded: LoadedGlbAgentAsset | null) => {
        if (root.userData.disposed || loadSignal?.aborted) return;
        if (!loaded) {
          options?.onModelError?.();
          return;
        }
        try {
          const glbGroup = await instantiateCustomGlbAgent(loaded);
          if (root.userData.disposed || loadSignal?.aborted) return;
          glbGroup.name = 'customGlbAgentModel';
          glbGroup.visible = true;
          glbGroup.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.visible = true;
              o.frustumCulled = false;
              disableRaycast(o);
            }
          });
          assetManager.pin(assetKey);
          const prevDispose = root.userData.onDispose;
          root.userData.onDispose = () => {
            assetManager.unpin(assetKey);
            if (typeof prevDispose === 'function') prevDispose();
          };
          root.add(glbGroup);
          try {
            animController.bindModel(root, glbGroup, loaded.animations);
          } catch (bindErr) {
            console.warn('[AgentModel] Failed to bind custom GLB animation shader, rendering static fallback:', bindErr);
          }
          attachAimProCharacterShaderToHierarchy(glbGroup, 0.58);
          if (!options?.isShowcase) {
            attachEnemyHighlightShaderToHierarchy(glbGroup, highlightUniforms);
          }
          root.userData.isHighPolyVmesh = true;
          options?.onModelReady?.();
        } catch (mountErr) {
          console.warn('[AgentModel] Failed to mount custom GLB agent:', agentId, mountErr);
          options?.onModelError?.();
        }
      };

      const syncGlb = getCachedCustomGlbAgentSync(agentId);
      if (syncGlb) {
        void mountCustomGlb(syncGlb);
      } else {
        loadCustomGlbAgent(agentId, loadPriority, loadSignal)
          .then(mountCustomGlb)
          .catch(() => {
            if (!root.userData.disposed && !loadSignal?.aborted) {
              options?.onModelError?.();
            }
          });
      }
    } else {
      const buildPbrSlotMaterial = (
        slotTex: AgentSlotPbrTextures | undefined,
        fallbackDfUrl: string | undefined,
        fallbackNmUrl: string | undefined,
        opts?: {
          roughness?: number;
          metalness?: number;
          envIntensity?: number;
          side?: THREE.Side;
          ormMetalCap?: number;
          selfGlow?: boolean;
          fallbackColorHex?: number;
        }
      ): THREE.MeshStandardMaterial => {
        const isRobotLike = traits.build === 'robot' || slug === 'vyse';
        const baseRoughness = opts?.roughness ?? (isRobotLike ? 0.46 : 0.78);
        const baseMetalness = opts?.metalness ?? (isRobotLike ? 0.44 : 0.04);
        const dfUrl = slotTex?.df || fallbackDfUrl;
        const nmUrl = slotTex?.nm || (slotTex?.df ? undefined : fallbackNmUrl);
        const ormUrl = slotTex?.orm;
        const emUrl = slotTex?.em;

        const readyDfImg = dfUrl ? LOADED_IMAGES.get(dfUrl) : undefined;
        // Use authentic agent slot color until diffuse texture finishes decoding so characters never flash uncolored white
        const mat = new THREE.MeshStandardMaterial({
          color: readyDfImg ? 0xffffff : opts?.fallbackColorHex ?? traits.jacketHex,
          roughness: baseRoughness,
          metalness: baseMetalness,
          envMapIntensity: opts?.envIntensity ?? (isRobotLike ? 1.02 : 0.88),
          emissive: opts?.selfGlow ? 0xffffff : opts?.fallbackColorHex ?? traits.jacketHex,
          emissiveIntensity: opts?.selfGlow ? 0.45 : 0.10,
          // Official Riot/Sketchfab VALORANT character GLBs use doubleSided: true for coats, capes, skirts, collars & hair
          side: opts?.side ?? THREE.DoubleSide,
        });

        let hasCustomEmissiveMap = false;
        const applyDiffuseImg = (url: string, img: HTMLImageElement) => {
          const tex = getScopedUrlTexture(textureScope, url, true, img, texAnisotropy, true);
          mat.color.setHex(0xffffff);
          mat.map = tex;
          if (opts?.selfGlow) {
            mat.emissive.setHex(0xffffff);
            mat.emissiveMap = tex;
            mat.emissiveIntensity = 0.52;
          } else if (!hasCustomEmissiveMap) {
            // Subtle diffuse-tinted shadow floor preserves deep surface contrast without crushing dark agents
            mat.emissive.setHex(0xffffff);
            mat.emissiveMap = tex;
            mat.emissiveIntensity = 0.11;
          }
        };

        const applySecondaryImgs = (
          nmImg: HTMLImageElement | null,
          ormImg: HTMLImageElement | null,
          emImg: HTMLImageElement | null
        ): boolean => {
          let changed = false;
          if (nmUrl && nmImg) {
            mat.normalMap = getScopedUrlTexture(textureScope, nmUrl, false, nmImg, texAnisotropy, true);
            mat.normalScale.set(0.75, 0.75);
            changed = true;
          }
          if (ormUrl && ormImg) {
            const ormTex = getScopedUrlTexture(textureScope, ormUrl, false, ormImg, texAnisotropy, true);
            ormTex.channel = 0;
            mat.roughnessMap = ormTex;
            mat.metalnessMap = ormTex;
            mat.roughness = 0.84;
            mat.metalness = opts?.ormMetalCap ?? (isRobotLike ? 0.52 : 0.24);
            if (hasSafeAoChannel(ormUrl, ormImg)) {
              mat.aoMap = ormTex;
              mat.aoMapIntensity = 0.16;
            }
            changed = true;
          }
          if (emUrl && emImg && isSafeEmissiveImage(emUrl, emImg)) {
            const emTex = getScopedUrlTexture(textureScope, emUrl, true, emImg, texAnisotropy, true);
            hasCustomEmissiveMap = true;
            mat.emissive.setHex(0xffffff);
            mat.emissiveMap = emTex;
            mat.emissiveIntensity = 0.62;
            changed = true;
          }
          return changed;
        };

        // Fast-path: bind already-decoded albedo synchronously BEFORE first render / shader compile
        let dfReadyPromise: Promise<void> = Promise.resolve();
        if (dfUrl && readyDfImg) {
          applyDiffuseImg(dfUrl, readyDfImg);
        } else if (dfUrl) {
          dfReadyPromise = fetchCachedImage(dfUrl).then(async (img) => {
            if (root.userData.disposed || loadSignal?.aborted) return;
            if (img) {
              applyDiffuseImg(dfUrl, img);
              mat.needsUpdate = true;
            } else if (fallbackDfUrl && fallbackDfUrl !== dfUrl) {
              const fbImg = await fetchCachedImage(fallbackDfUrl);
              if (root.userData.disposed || loadSignal?.aborted || !fbImg) return;
              applyDiffuseImg(fallbackDfUrl, fbImg);
              mat.needsUpdate = true;
            }
          });
        }

        // Bind secondary PBR maps (NM / ORM / EM) synchronously if already cached; otherwise
        // defer them until after primary diffuse finishes so core albedo + .vmesh never compete
        // for browser HTTP connections and abandoned preview selections waste zero bandwidth!
        const readyNmImg = nmUrl ? LOADED_IMAGES.get(nmUrl) ?? null : null;
        const readyOrmImg = ormUrl ? LOADED_IMAGES.get(ormUrl) ?? null : null;
        const readyEmImg = emUrl ? LOADED_IMAGES.get(emUrl) ?? null : null;
        const allSecondaryCached =
          (!nmUrl || Boolean(readyNmImg)) &&
          (!ormUrl || Boolean(readyOrmImg)) &&
          (!emUrl || Boolean(readyEmImg));

        if (allSecondaryCached) {
          applySecondaryImgs(readyNmImg, readyOrmImg, readyEmImg);
        } else if (nmUrl || ormUrl || emUrl) {
          dfReadyPromise.then(() => {
            if (root.userData.disposed || loadSignal?.aborted) return;
            Promise.all([
              nmUrl ? fetchCachedImage(nmUrl) : Promise.resolve(null),
              ormUrl ? fetchCachedImage(ormUrl) : Promise.resolve(null),
              emUrl ? fetchCachedImage(emUrl) : Promise.resolve(null),
            ]).then(([nmImg, ormImg, emImg]) => {
              if (root.userData.disposed || loadSignal?.aborted) return;
              if (applySecondaryImgs(nmImg, ormImg, emImg)) {
                mat.needsUpdate = true;
              }
            });
          });
        }
        return mat;
      };

      const keepSet = new Set<THREE.Object3D>([
        leftLeg,
        rightLeg,
        torsoMesh,
        headMesh,
        reconShell,
      ]);
      if (!options?.isShowcase) {
        keepSet.add(leftUpperArm);
        keepSet.add(leftForearm);
        keepSet.add(rightUpperArm);
        keepSet.add(rightForearm);
      }
      if (!options?.hideWeapon) keepSet.add(rightHandJoint);
      if (!options?.hideBadge) keepSet.add(badgeSprite);

      // Hide all procedural visual parts up front so simplified mannequins NEVER flash before official Sketchfab/KA .vmesh mounts
      const hideProceduralParts = () => {
        for (const child of root.children) {
          if (!keepSet.has(child)) {
            child.visible = false;
          }
        }
      };

      // Pre-warm ONLY core visible diffuse textures in parallel for foreground (CRITICAL/HIGH) agents
      // so background bots never flood HTTP connections during Agent Select.
      if (loadPriority <= AssetPriority.HIGH && !loadSignal?.aborted) {
        const urls = new Set<string>();
        if (pbrSpec?.body?.df) urls.add(pbrSpec.body.df);
        if (driveFaceOverrideUrl) urls.add(driveFaceOverrideUrl);
        else if (pbrSpec?.head?.df) urls.add(pbrSpec.head.df);
        if (pbrSpec?.hair?.df) urls.add(pbrSpec.hair.df);
        if (pbrSpec?.eye?.df) urls.add(pbrSpec.eye.df);
        urls.forEach((u) => {
          void fetchCachedImage(u);
        });
      }

      const applyOfficialVmesh = (vmesh: VmeshData) => {
        if (root.userData.disposed || loadSignal?.aborted) return;
        const fallbackBodyDfUrl = pbrSpec?.body?.df;
        const fallbackBodyNmUrl = pbrSpec?.body?.nm;

        // Slot 0: Primary Body & Outfit (official Kingdom Archives / Sketchfab PBR)
        const bodyVmeshMat = buildPbrSlotMaterial(
          pbrSpec?.body,
          fallbackBodyDfUrl,
          fallbackBodyNmUrl,
          {
            envIntensity: traits.build === 'robot' || slug === 'vyse' ? 1.02 : 0.88,
            side: THREE.DoubleSide,
            fallbackColorHex: traits.jacketHex,
          }
        );

        // Slot 1: Dedicated Head / Face (Killjoy head, KAY/O glowing face screen, or Drive face repair override)
        const headSlotSpec: AgentSlotPbrTextures | undefined = driveFaceOverrideUrl
          ? { ...(pbrSpec?.head ?? pbrSpec?.body), df: driveFaceOverrideUrl }
          : pbrSpec?.head ?? pbrSpec?.body;
        const headVmeshMat = buildPbrSlotMaterial(
          headSlotSpec,
          fallbackBodyDfUrl,
          fallbackBodyNmUrl,
          {
            roughness: slug === 'kayo' ? 0.35 : 0.74,
            metalness: slug === 'kayo' ? 0.15 : 0.01,
            envIntensity: 0.78,
            ormMetalCap: 0.12,
            side: THREE.DoubleSide,
            selfGlow: slug === 'kayo',
            fallbackColorHex: traits.skinHex,
          }
        );

        // Slot 2: Hair (DoubleSide matte hair cards & locks)
        const hairVmeshMat = buildPbrSlotMaterial(
          pbrSpec?.hair ?? pbrSpec?.body,
          fallbackBodyDfUrl,
          undefined,
          {
            roughness: 0.78,
            metalness: 0.02,
            envIntensity: 0.72,
            side: THREE.DoubleSide,
            ormMetalCap: 0.10,
            fallbackColorHex: traits.hairHex,
          }
        );

        // Slot 3: Eyes (crisp natural cornea highlight; dark fallback until eye texture binds so eyes never flash pure white)
        const eyeDfUrl = pbrSpec?.eye?.df || '/sketchfab/textures/ka_core_eye_df.jpg';
        const readyEyeImg = LOADED_IMAGES.get(eyeDfUrl);
        const eyeVmeshMat = new THREE.MeshStandardMaterial({
          color: readyEyeImg ? 0xffffff : 0x2b3340,
          roughness: 0.26,
          metalness: 0.02,
          envMapIntensity: 0.78,
          side: THREE.DoubleSide,
        });
        if (readyEyeImg) {
          eyeVmeshMat.map = getScopedUrlTexture(textureScope, eyeDfUrl, true, readyEyeImg, texAnisotropy, true);
        } else {
          bindCachedUrlTexture(
            eyeDfUrl,
            true,
            (tex) => {
              if (root.userData.disposed || loadSignal?.aborted) return;
              eyeVmeshMat.color.setHex(0xffffff);
              eyeVmeshMat.map = tex;
              eyeVmeshMat.needsUpdate = true;
            },
            () => {
              if (root.userData.disposed || loadSignal?.aborted) return;
              if (fallbackBodyDfUrl) {
                bindCachedUrlTexture(
                  fallbackBodyDfUrl,
                  true,
                  (tex) => {
                    if (root.userData.disposed || loadSignal?.aborted) return;
                    eyeVmeshMat.color.setHex(0xffffff);
                    eyeVmeshMat.map = tex;
                    eyeVmeshMat.needsUpdate = true;
                  },
                  undefined,
                  textureScope,
                  texAnisotropy
                );
              }
            },
            textureScope,
            texAnisotropy
          );
        }

        // Slot 4: Translucent Glasses / Visor (Killjoy, Chamber, Tejo) or explicit FP slot ONLY when declared in pbrSpec
        const hasFpArmsSlot = Boolean(pbrSpec?.fp?.df);
        const slot4VmeshMat = hasFpArmsSlot
          ? buildPbrSlotMaterial(pbrSpec?.fp, fallbackBodyDfUrl, undefined, {
              roughness: 0.76,
              metalness: 0.04,
              envIntensity: 0.78,
              side: THREE.DoubleSide,
            })
          : new THREE.MeshStandardMaterial({
              color: 0xb8d4f0,
              transparent: true,
              opacity: 0.30,
              roughness: 0.14,
              metalness: 0.16,
              envMapIntensity: 0.80,
              depthWrite: false,
              side: THREE.DoubleSide,
            });

        // Slot 5: Prop #1 (Sova bow, Sage orb, Raze grenade, Brimstone stim, Viper props, Yoru mask, Tejo/Veto/Hush/Deadlock gear)
        const prop1VmeshMat = buildPbrSlotMaterial(
          pbrSpec?.prop1 ?? pbrSpec?.body,
          fallbackBodyDfUrl,
          undefined,
          {
            roughness: 0.58,
            metalness: 0.14,
            envIntensity: 0.88,
            ormMetalCap: 0.34,
            side: THREE.DoubleSide,
          }
        );

        // Slot 6: Prop #2 (Sova gauntlet drone, Raze Showstopper, Tejo/Veto/Deadlock secondary gear)
        const prop2VmeshMat = buildPbrSlotMaterial(
          pbrSpec?.prop2 ?? pbrSpec?.prop1 ?? pbrSpec?.body,
          fallbackBodyDfUrl,
          undefined,
          {
            roughness: 0.58,
            metalness: 0.14,
            envIntensity: 0.88,
            ormMetalCap: 0.34,
            side: THREE.DoubleSide,
          }
        );

        const multiMats = [
          bodyVmeshMat,
          headVmeshMat,
          hairVmeshMat,
          eyeVmeshMat,
          slot4VmeshMat,
          prop1VmeshMat,
          prop2VmeshMat,
        ];

        // Clear procedural child parts on legs
        while (leftLeg.children.length > 0) leftLeg.remove(leftLeg.children[0]);
        while (rightLeg.children.length > 0) rightLeg.remove(rightLeg.children[0]);

        // Attach smooth GPU animation state-machine shader + AimPro contrast ramp + VALORANT enemy Fresnel highlight shader
        for (const mat of multiMats) {
          attachCharacterAnimShaderToMaterial(
            mat,
            locomotionUniforms,
            CHARACTER_IDENTITY_MAT4,
            CHARACTER_IDENTITY_MAT4
          );
          if (!mat.transparent) {
            attachAimProCharacterShaderToMaterial(mat, 0.58);
          }
          if (!options?.isShowcase && !mat.transparent) {
            attachEnemyHighlightShaderToMaterial(mat, highlightUniforms);
          }
        }

        // Render full high-poly .vmesh as a single seamless visual mesh (zero leg/hip seam cracking + 4x fewer draw calls)
        const prevFull = root.getObjectByName('officialVmeshBody');
        if (prevFull) root.remove(prevFull);
        const prevUlt = root.getObjectByName('officialVmeshUltOverlay');
        if (prevUlt) root.remove(prevUlt);
        ultOverlayMesh = null;

        const vmeshVisualMesh = new THREE.Mesh(vmesh.fullGeometry, multiMats);
        vmeshVisualMesh.name = 'officialVmeshBody';
        vmeshVisualMesh.position.set(0, 0, 0);
        vmeshVisualMesh.rotation.set(0, 0, 0);
        vmeshVisualMesh.scale.set(1, 1, 1);
        vmeshVisualMesh.castShadow = true;
        vmeshVisualMesh.receiveShadow = true;
        disableRaycast(vmeshVisualMesh);
        root.add(vmeshVisualMesh);

        // Mount separated Ultimate-only mask/carapace/shell mesh (Veto, Yoru, Viper) hidden by default
        // Shares exact multiMats so GPU animation shader, contrast ramp, and enemy highlight stay 1:1 synced!
        if (vmesh.ultOverlayGeometry) {
          ultOverlayMesh = new THREE.Mesh(vmesh.ultOverlayGeometry, multiMats);
          ultOverlayMesh.name = 'officialVmeshUltOverlay';
          ultOverlayMesh.position.set(0, 0, 0);
          ultOverlayMesh.rotation.set(0, 0, 0);
          ultOverlayMesh.scale.set(1, 1, 1);
          ultOverlayMesh.castShadow = true;
          ultOverlayMesh.receiveShadow = true;
          ultOverlayMesh.visible = ultimateMaskActive;
          disableRaycast(ultOverlayMesh);
          root.add(ultOverlayMesh);
          keepSet.add(ultOverlayMesh);
        }

        const armProfile = measureModelArmBindProfile(root, vmeshVisualMesh);
        locomotionUniforms.uRpArmRelaxAngle.value = armProfile.relaxAngle;
        locomotionUniforms.uRpArmBindLen.value = armProfile.bindLen;
        locomotionUniforms.uRpArmBindDirR.value.copy(armProfile.bindDirR);
        locomotionUniforms.uRpArmBindDirL.value.copy(armProfile.bindDirL);
        locomotionUniforms.uRpTorsoEdgeLow.value = armProfile.torsoEdgeLow;
        locomotionUniforms.uRpArmMinY.value = armProfile.armMinY;
        locomotionUniforms.uRpHasArmAttr.value = armProfile.hasArmWeights ? 1.0 : 0.0;
        keepSet.add(vmeshVisualMesh);

        // Keep headMesh / torsoMesh / leftLeg / rightLeg as exact invisible hitZone raycast proxies
        if (options?.isShowcase) {
          headMesh.visible = false;
          torsoMesh.visible = false;
          leftLeg.visible = false;
          rightLeg.visible = false;
        } else {
          const hitProxyMat = new THREE.MeshBasicMaterial({
            transparent: true,
            opacity: 0,
            depthWrite: false,
            colorWrite: false,
          });
          (headMesh as THREE.Mesh).geometry = vmesh.headGeometry;
          (headMesh as THREE.Mesh).material = hitProxyMat;
          headMesh.position.set(0, 1.56, 0);
          headMesh.rotation.set(0, 0, 0);
          headMesh.scale.set(1, 1, 1);
          headMesh.visible = true;
          headMesh.castShadow = false;

          (torsoMesh as THREE.Mesh).geometry = vmesh.torsoGeometry;
          (torsoMesh as THREE.Mesh).material = hitProxyMat;
          torsoMesh.position.set(0, 1.15, 0);
          torsoMesh.rotation.set(0, 0, 0);
          torsoMesh.scale.set(1, 1, 1);
          torsoMesh.visible = true;
          torsoMesh.castShadow = false;

          (leftLeg as THREE.Mesh).geometry = vmesh.leftLegGeometry;
          (leftLeg as THREE.Mesh).material = hitProxyMat;
          leftLeg.position.set(-0.105, 0.82, 0);
          leftLeg.rotation.set(0, 0, 0);
          leftLeg.scale.set(1, 1, 1);
          leftLeg.visible = true;
          leftLeg.castShadow = false;

          (rightLeg as THREE.Mesh).geometry = vmesh.rightLegGeometry;
          (rightLeg as THREE.Mesh).material = hitProxyMat;
          rightLeg.position.set(0.105, 0.82, 0);
          rightLeg.rotation.set(0, 0, 0);
          rightLeg.scale.set(1, 1, 1);
          rightLeg.visible = true;
          rightLeg.castShadow = false;

          (leftUpperArm as THREE.Mesh).material = hitProxyMat;
          (leftForearm as THREE.Mesh).material = hitProxyMat;
          (rightUpperArm as THREE.Mesh).material = hitProxyMat;
          (rightForearm as THREE.Mesh).material = hitProxyMat;
          leftUpperArm.visible = true;
          leftForearm.visible = true;
          rightUpperArm.visible = true;
          rightForearm.visible = true;
          leftUpperArm.castShadow = false;
          leftForearm.castShadow = false;
          rightUpperArm.castShadow = false;
          rightForearm.castShadow = false;
        }

        root.userData.isHighPolyVmesh = true;
        hideProceduralParts();
        options?.onModelReady?.();
      };

      const syncOptGlb = getCachedOptionalAgentGlbSync(agentId);
      if (syncOptGlb) {
        applyOptionalRiggedGlb(syncOptGlb);
      } else {
        const mountVmeshFallback = () => {
          if (mountedRiggedGlb || root.userData.disposed || loadSignal?.aborted) return;
          const syncVmesh = getCachedAgentVmeshSync(agentId);
          if (syncVmesh) {
            applyOfficialVmesh(syncVmesh);
          } else {
            // Hide simplified procedural geometry while the official .vmesh streams in (with 3x retry)
            hideProceduralParts();
            if (options?.isShowcase) {
              headMesh.visible = false;
              torsoMesh.visible = false;
              leftLeg.visible = false;
              rightLeg.visible = false;
            } else {
              const standbyHitMat = new THREE.MeshBasicMaterial({
                transparent: true,
                opacity: 0,
                depthWrite: false,
                colorWrite: false,
              });
              for (const legChild of leftLeg.children) legChild.visible = false;
              for (const legChild of rightLeg.children) legChild.visible = false;
              (headMesh as THREE.Mesh).material = standbyHitMat;
              (torsoMesh as THREE.Mesh).material = standbyHitMat;
              (leftLeg as THREE.Mesh).material = standbyHitMat;
              (rightLeg as THREE.Mesh).material = standbyHitMat;
              (leftUpperArm as THREE.Mesh).material = standbyHitMat;
              (leftForearm as THREE.Mesh).material = standbyHitMat;
              (rightUpperArm as THREE.Mesh).material = standbyHitMat;
              (rightForearm as THREE.Mesh).material = standbyHitMat;
              headMesh.castShadow = false;
              torsoMesh.castShadow = false;
              leftLeg.castShadow = false;
              rightLeg.castShadow = false;
              leftUpperArm.castShadow = false;
              leftForearm.castShadow = false;
              rightUpperArm.castShadow = false;
              rightForearm.castShadow = false;
            }

            loadAgentVmesh(agentId, loadPriority, loadSignal).then((vmesh) => {
              if (root.userData.disposed || loadSignal?.aborted || mountedRiggedGlb) return;
              if (vmesh) {
                applyOfficialVmesh(vmesh);
              } else {
                options?.onModelError?.();
                // Only restore fallback visuals if all network retries failed
                for (const child of root.children) {
                  if (child === reconShell) continue;
                  if (child === rightHandJoint && options?.hideWeapon) continue;
                  if (child === badgeSprite && options?.hideBadge) continue;
                  if (proceduralUltMaskParts.includes(child)) {
                    child.visible = ultimateMaskActive;
                    continue;
                  }
                  child.visible = true;
                }
                for (const legChild of leftLeg.children) legChild.visible = true;
                for (const legChild of rightLeg.children) legChild.visible = true;
                (headMesh as THREE.Mesh).material = skinMat;
                (torsoMesh as THREE.Mesh).material = jacketMat;
                (leftLeg as THREE.Mesh).material = trouserMat;
                (rightLeg as THREE.Mesh).material = trouserMat;
                headMesh.visible = true;
                torsoMesh.visible = true;
                leftLeg.visible = true;
                rightLeg.visible = true;
              }
            });
          }
        };

        // Prioritize /models/agents/<agentId>.glb over .vmesh; fall back to .vmesh only when .glb is unavailable
        if (!isOptionalAgentGlbKnownUnavailable(agentId)) {
          loadOptionalAgentGlb(agentId, loadPriority, loadSignal)
            .then((glbAsset) => {
              if (root.userData.disposed || loadSignal?.aborted) return;
              if (glbAsset) {
                applyOptionalRiggedGlb(glbAsset);
              } else {
                mountVmeshFallback();
              }
            })
            .catch(() => {
              mountVmeshFallback();
            });
        } else {
          mountVmeshFallback();
        }
      }
    }
  }

  // Dynamic 3P weapon mount: prioritizes <weaponId>_<skinId>.glb -> <weaponId>.glb -> .vmesh -> procedural fallback
  let currentTpWeaponId: WeaponId | null = null;
  let currentTpSkinId: string | null = null;
  let currentTpObject: THREE.Object3D | null = null;
  let tpWeaponReqSeq = 0;

  const clearCurrentTpObject = () => {
    if (!currentTpObject) return;
    weaponGroup.remove(currentTpObject);
    if (currentTpObject instanceof THREE.Mesh && currentTpObject.material instanceof THREE.Material) {
      currentTpObject.material.dispose();
    }
    currentTpObject = null;
  };

  const setWeapon = (weaponId: WeaponId) => {
    if (options?.hideWeapon || root.userData.disposed) return;
    const activeTheme = getWeaponSkinTheme(weaponId);
    if (currentTpWeaponId === weaponId && currentTpSkinId === activeTheme.id && currentTpObject) return;
    currentTpWeaponId = weaponId;
    currentTpSkinId = activeTheme.id;
    const reqSeq = ++tpWeaponReqSeq;

    const tpSlug = activeTheme.customMeshOverrides?.[weaponId] || weaponId;
    const tpPose = getThirdPersonWeaponPose(weaponId);

    const mountTpWeaponGlb = (glbAsset: WeaponGlbAsset | null): boolean => {
      if (root.userData.disposed || options?.signal?.aborted || reqSeq !== tpWeaponReqSeq) return false;
      if (!glbAsset) return false;

      for (const part of tpFallbackParts) part.visible = false;
      clearCurrentTpObject();

      let glbRoot = cloneWeaponGlbScene(glbAsset);
      if (!glbRoot.userData?.weaponGlbNormalized) {
        glbRoot = normalizeWeaponGlbScene(glbRoot, weaponId).group;
      }
      glbRoot.name = `tpWeaponGlb_${weaponId}`;
      glbRoot.userData.weaponGlbSlug = glbAsset.slug;
      glbRoot.userData.weaponId = weaponId;
      glbRoot.position.set(tpPose.pos[0], tpPose.pos[1] * 0.45, tpPose.pos[2] * 0.25);
      glbRoot.rotation.set(tpPose.rot[0], tpPose.rot[1], tpPose.rot[2]);
      glbRoot.scale.setScalar(0.84);
      glbRoot.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          disableRaycast(obj);
        }
      });
      weaponGroup.add(glbRoot);
      currentTpObject = glbRoot;

      const rawTip =
        (glbRoot.userData?.muzzleTipLocal as [number, number, number] | undefined) ??
        glbAsset.muzzleTipLocal;
      if (weaponId !== 'knife' && rawTip) {
        const tipX = Array.isArray(rawTip) ? rawTip[0] : rawTip.x;
        const tipY = Array.isArray(rawTip) ? rawTip[1] : rawTip.y;
        const tipZ = Array.isArray(rawTip) ? rawTip[2] : rawTip.z;
        tpMuzzleFlash.position.set(
          glbRoot.position.x + tipX * 0.84,
          glbRoot.position.y + tipY * 0.84,
          glbRoot.position.z + tipZ * 0.84 - 0.02
        );
      } else {
        tpMuzzleFlash.position.set(0, 0.068, -0.63);
      }
      return true;
    };

    const mountTpWeapon = (wepGeo: THREE.BufferGeometry | null) => {
      if (root.userData.disposed || options?.signal?.aborted || reqSeq !== tpWeaponReqSeq) return;
      if (!wepGeo) {
        if (!currentTpObject) {
          for (const part of tpFallbackParts) part.visible = true;
        }
        return;
      }
      for (const part of tpFallbackParts) part.visible = false;
      clearCurrentTpObject();

      const detailMaps = typeof document !== 'undefined' ? getWeaponDetailMaps(textureScope) : null;
      const tpSkinTex =
        typeof document !== 'undefined'
          ? getWeaponSkinTexture(activeTheme, weaponId, textureScope)
          : null;
      if (tpSkinTex) tpSkinTex.userData.sharedCache = true;
      const tpWepMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tpSkinTex,
        roughnessMap: detailMaps?.roughnessMap ?? null,
        bumpMap: detailMaps?.bumpMap ?? null,
        bumpScale: 0.0025,
        roughness: Math.min(0.84, activeTheme.roughness + 0.24),
        metalness: activeTheme.id === 'standard' ? 0.62 : Math.min(0.84, activeTheme.metalness * 0.88),
        envMapIntensity: 1.35,
        emissive:
          activeTheme.id === 'standard'
            ? 0x323946
            : activeTheme.emissiveColor !== 0
            ? activeTheme.emissiveColor
            : activeTheme.accentColor,
        emissiveMap: tpSkinTex,
        emissiveIntensity:
          activeTheme.id === 'standard'
            ? 0.26
            : Math.max(0.36, activeTheme.emissiveIntensity * 0.65),
      });
      const tpMesh = new THREE.Mesh(wepGeo, tpWepMat);
      tpMesh.name = `tpWeapon_${weaponId}`;
      tpMesh.position.set(tpPose.pos[0], tpPose.pos[1], tpPose.pos[2]);
      tpMesh.rotation.set(tpPose.rot[0], tpPose.rot[1], tpPose.rot[2]);
      tpMesh.scale.set(tpPose.scale[0], tpPose.scale[1], tpPose.scale[2]);
      tpMesh.castShadow = true;
      disableRaycast(tpMesh);
      weaponGroup.add(tpMesh);
      currentTpObject = tpMesh;

      // Snap 3P muzzle flash precisely to the loaded weapon's barrel tip
      if (weaponId !== 'knife' && wepGeo.boundingBox) {
        const bb = wepGeo.boundingBox;
        const tipZ = tpPose.pos[2] + bb.min.z * tpPose.scale[2] - 0.03;
        const tipY =
          tpPose.pos[1] + (bb.min.y + (bb.max.y - bb.min.y) * 0.64) * tpPose.scale[1];
        tpMuzzleFlash.position.set(tpPose.pos[0], tipY, tipZ);
      } else {
        tpMuzzleFlash.position.set(0, 0.068, -0.63);
      }
    };

    const syncTpGlb = getCachedWeaponGlbForSkinSync(weaponId, activeTheme.id, tpSlug);
    if (syncTpGlb && mountTpWeaponGlb(syncTpGlb)) {
      return;
    }

    const mountTpVmeshFallback = () => {
      const syncTpGeo = getCachedWeaponVmeshSync(tpSlug);
      if (syncTpGeo) {
        mountTpWeapon(syncTpGeo);
      } else if (typeof window !== 'undefined') {
        loadWeaponVmesh(tpSlug, AssetPriority.HIGH, options?.signal).then(mountTpWeapon);
      }
    };

    const allGlbUnavailable = isWeaponGlbAllCandidatesUnavailable(weaponId, activeTheme.id, tpSlug);
    if (!allGlbUnavailable && typeof window !== 'undefined') {
      loadWeaponGlbWithSkinPriority(
        weaponId,
        activeTheme.id,
        tpSlug,
        AssetPriority.HIGH,
        options?.signal
      )
        .then((glbAsset) => {
          if (!mountTpWeaponGlb(glbAsset)) {
            mountTpVmeshFallback();
          }
        })
        .catch(() => {
          mountTpVmeshFallback();
        });
    } else {
      mountTpVmeshFallback();
    }
  };

  if (!options?.hideWeapon) {
    setWeapon(options?.initialWeaponId ?? 'vandal');
  }

  let currentBlueState = !isEnemy;
  const currentHighlightCfg: EnemyHighlightConfig = { ...initHlCfg };
  let hitFlashValue = 0;

  const syncHighlightUniforms = () => {
    const active = !currentBlueState && currentHighlightCfg.enabled && !options?.isShowcase;
    highlightUniforms.uRpHighlightColor.value.set(currentHighlightCfg.colorHex);
    highlightUniforms.uRpHighlightStrength.value = active
      ? THREE.MathUtils.clamp(currentHighlightCfg.intensity, 0.2, 2.5)
      : 0.0;
    highlightUniforms.uRpHighlightWidth.value = THREE.MathUtils.clamp(
      currentHighlightCfg.width,
      0.3,
      2.2
    );
    highlightUniforms.uRpHighlightDistWiden.value = currentHighlightCfg.widenAtDistance ? 1.0 : 0.0;

    enemyOutlineMat.color.set(currentHighlightCfg.colorHex);
    enemyOutlineMat.opacity = THREE.MathUtils.clamp(
      0.56 * currentHighlightCfg.intensity,
      0.15,
      0.92
    );
    const rimScale = 1 + (currentHighlightCfg.width - 1) * 0.055;
    enemyRimShell.scale.set(rimScale, 1, rimScale);
    enemyRimShell.visible =
      active && !root.userData.isHighPolyVmesh && !root.userData.isTrainingBot;

    const enemyHexNum = highlightUniforms.uRpHighlightColor.value.getHex();
    const trimHex = currentBlueState ? 0x38bdf8 : enemyHexNum;
    rimHighlightMat.color.setHex(trimHex);
    rimHighlightMat.emissive.setHex(trimHex);
    rimHighlightMat.emissiveIntensity = currentBlueState
      ? 0.85
      : active
        ? THREE.MathUtils.clamp(0.85 * currentHighlightCfg.intensity, 0.25, 1.8)
        : 0.22;

    if (trainingBotRig) {
      const visorHex = currentBlueState ? 0x38bdf8 : enemyHexNum;
      trainingBotRig.visorMat.color.setHex(visorHex);
      trainingBotRig.visorMat.emissive.setHex(visorHex);
      trainingBotRig.visorMat.emissiveIntensity = currentBlueState
        ? 1.15
        : active
          ? THREE.MathUtils.clamp(1.25 * currentHighlightCfg.intensity, 0.65, 2.2)
          : 0.75;
    }
  };

  const setEnemyHighlightConfig = (cfg: Partial<EnemyHighlightConfig>) => {
    if (typeof cfg.enabled === 'boolean') currentHighlightCfg.enabled = cfg.enabled;
    if (typeof cfg.colorHex === 'string' && cfg.colorHex) currentHighlightCfg.colorHex = cfg.colorHex;
    if (typeof cfg.width === 'number' && Number.isFinite(cfg.width)) {
      currentHighlightCfg.width = THREE.MathUtils.clamp(cfg.width, 0.3, 2.2);
    }
    if (typeof cfg.intensity === 'number' && Number.isFinite(cfg.intensity)) {
      currentHighlightCfg.intensity = THREE.MathUtils.clamp(cfg.intensity, 0.2, 2.5);
    }
    if (typeof cfg.widenAtDistance === 'boolean') {
      currentHighlightCfg.widenAtDistance = cfg.widenAtDistance;
    }
    syncHighlightUniforms();
  };

  const setEnemyHighlightColor = (hexColor: string) => {
    setEnemyHighlightConfig({ colorHex: hexColor || '#ff2a2a' });
  };

  const triggerHitFlash = (intensity = 1.0) => {
    hitFlashValue = THREE.MathUtils.clamp(Math.max(hitFlashValue, intensity), 0, 1);
    highlightUniforms.uRpHitFlash.value = hitFlashValue;
  };

  const updateHitFlash = (dt: number) => {
    if (hitFlashValue > 0.0005) {
      hitFlashValue = Math.max(0, hitFlashValue - dt * 9.5);
      highlightUniforms.uRpHitFlash.value = hitFlashValue;
    } else if (highlightUniforms.uRpHitFlash.value !== 0) {
      highlightUniforms.uRpHitFlash.value = 0;
    }
  };

  let tpMuzzleTimer = 0;
  let tpMuzzleDuration = 0.044;
  let tpMuzzleCoreOpacity = 0.9;

  const triggerMuzzleFlash = (weaponId: WeaponId) => {
    if (options?.hideWeapon || root.userData.disposed) return;
    const prof = getWeaponMuzzleFlashProfile(weaponId);
    if (prof.durationSec <= 0 || prof.scale <= 0) return;

    tpMuzzleDuration = prof.durationSec;
    tpMuzzleTimer = prof.durationSec;
    tpMuzzleCoreOpacity = prof.coreOpacity;

    const outerMat = tpMuzzleFlash.material as THREE.MeshBasicMaterial;
    outerMat.map = getMuzzleFlashTexture(prof.silenced);
    outerMat.color.setHex(prof.flashColorHex);
    outerMat.opacity = prof.silenced ? 0.62 : 0.96;

    const coreMesh = tpMuzzleFlash.userData.coreMesh as THREE.Mesh | undefined;
    if (coreMesh) {
      const coreMat = coreMesh.material as THREE.MeshBasicMaterial;
      coreMat.color.setHex(prof.coreColorHex);
      coreMat.opacity = prof.coreOpacity;
    }

    const jitter = 0.88 + Math.random() * 0.28;
    tpMuzzleFlash.scale.setScalar(prof.scale * 1.15 * jitter);
    tpMuzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    tpMuzzleFlash.visible = true;
  };

  const updateMuzzleFlash = (dt: number) => {
    if (tpMuzzleTimer > 0) {
      tpMuzzleTimer = Math.max(0, tpMuzzleTimer - dt);
      const tNorm = tpMuzzleDuration > 0 ? Math.min(1, tpMuzzleTimer / tpMuzzleDuration) : 0;
      const outerMat = tpMuzzleFlash.material as THREE.MeshBasicMaterial;
      outerMat.opacity = tpMuzzleTimer > 0 ? Math.min(0.96, 0.2 + tNorm * 0.78) : 0;
      tpMuzzleFlash.rotation.z += dt * 20;
      const coreMesh = tpMuzzleFlash.userData.coreMesh as THREE.Mesh | undefined;
      if (coreMesh) {
        const coreMat = coreMesh.material as THREE.MeshBasicMaterial;
        coreMat.opacity = tpMuzzleTimer > 0 ? tNorm * tpMuzzleCoreOpacity : 0;
      }
      if (tpMuzzleTimer <= 0) {
        tpMuzzleFlash.visible = false;
      }
    } else if (tpMuzzleFlash.visible) {
      tpMuzzleFlash.visible = false;
    }
  };

  const getMuzzleWorldPosition = (out: THREE.Vector3): THREE.Vector3 => {
    root.updateMatrixWorld(true);
    return tpMuzzleFlash.getWorldPosition(out);
  };

  const setTeamPerspective = (
    isBlueTeam: boolean,
    enemyHighlightHex?: string,
    highlightCfg?: Partial<EnemyHighlightConfig>
  ) => {
    if (enemyHighlightHex) {
      currentHighlightCfg.colorHex = enemyHighlightHex;
    }
    if (highlightCfg) {
      if (typeof highlightCfg.enabled === 'boolean') currentHighlightCfg.enabled = highlightCfg.enabled;
      if (typeof highlightCfg.colorHex === 'string' && highlightCfg.colorHex) {
        currentHighlightCfg.colorHex = highlightCfg.colorHex;
      }
      if (typeof highlightCfg.width === 'number' && Number.isFinite(highlightCfg.width)) {
        currentHighlightCfg.width = THREE.MathUtils.clamp(highlightCfg.width, 0.3, 2.2);
      }
      if (typeof highlightCfg.intensity === 'number' && Number.isFinite(highlightCfg.intensity)) {
        currentHighlightCfg.intensity = THREE.MathUtils.clamp(highlightCfg.intensity, 0.2, 2.5);
      }
      if (typeof highlightCfg.widenAtDistance === 'boolean') {
        currentHighlightCfg.widenAtDistance = highlightCfg.widenAtDistance;
      }
    }
    const prevBlue = currentBlueState;
    currentBlueState = isBlueTeam;
    syncHighlightUniforms();
    // Recon scan shell stays completely independent of enemy highlight color/visibility
    reconOutlineMat.color.setHex(team === 'attackers' ? 0x38bdf8 : 0xff4655);
    if (isBlueTeam !== prevBlue) {
      badgeTex?.dispose();
      badgeTex = createAgentBadgeTexture(agent.nameJa, roleShort, isBlueTeam);
      badgeMat.map = badgeTex ?? null;
      badgeMat.needsUpdate = true;
    }
  };

  // Scratch helpers for zero-allocation RightHandSocket & procedural 2-bone limb alignment
  const _limbDir = new THREE.Vector3();
  const _limbMid = new THREE.Vector3();
  const _yAxisUp = new THREE.Vector3(0, 1, 0);
  const _boneWorldPos = new THREE.Vector3();
  const _boneLocalPos = new THREE.Vector3();

  const alignLimbCylinder = (mesh: THREE.Mesh, start: THREE.Vector3, end: THREE.Vector3) => {
    _limbMid.addVectors(start, end).multiplyScalar(0.5);
    _limbDir.subVectors(end, start);
    const len = _limbDir.length();
    mesh.position.copy(_limbMid);
    if (len > 1e-4) {
      _limbDir.multiplyScalar(1 / len);
      mesh.quaternion.setFromUnitVectors(_yAxisUp, _limbDir);
    }
    mesh.scale.set(1, 1, 1);
  };

  // Capture procedural upper-body meshes' rest Y offsets once so crouch drops them rigidly (scale=1)
  const procUpperBaseY: Array<{ obj: THREE.Object3D; baseY: number }> = [
    { obj: chestVest, baseY: chestVest.position.y },
    { obj: chestAccent, baseY: chestAccent.position.y },
    { obj: utilityBelt, baseY: utilityBelt.position.y },
    { obj: chestBeacon, baseY: chestBeacon.position.y },
    { obj: shoulderTrimL, baseY: shoulderTrimL.position.y },
    { obj: shoulderTrimR, baseY: shoulderTrimR.position.y },
    { obj: neck, baseY: neck.position.y },
    { obj: visor, baseY: visor.position.y },
    { obj: backGroup, baseY: backGroup.position.y },
  ];

  const updateLocomotion = (params: AgentLocomotionParams) => {
    // Enforce uniform (1,1,1) scale ALWAYS — crouch NEVER distorts character or weapon mesh!
    root.scale.set(1, 1, 1);
    updateHitFlash(params.dt || 0.016);

    const effectiveWeaponCategory: CharacterWeaponCategory = options?.hideWeapon
      ? 'unarmed'
      : params.weaponCategory ?? getWeaponAnimCategory(currentTpWeaponId ?? options?.initialWeaponId ?? 'vandal');

    const res = animController.update({
      ...params,
      weaponCategory: effectiveWeaponCategory,
    });
    const {
      smoothAmp,
      smoothRunWeight,
      smoothCrouchWeight,
      smoothAimPitch,
      smoothAirWeight,
      smoothDamageWeight,
      smoothMoveX,
      breath,
      hipDropY,
    } = res;
    const groundedAmp = smoothAmp * (1 - smoothAirWeight);
    const s = Math.sin(params.walkPhase);
    const c = Math.cos(params.walkPhase);

    // 1. Attach RightHandSocket (parent of weaponGroup) cleanly to the character's right palm
    //    - Tier 2 skeletal bone rig: lock socket position to actual RightHand bone (with unit scale)
    //    - Tier 3 .vmesh / static GLB & procedural rig: lock socket to exact solved 2-bone IK rightHand
    const realRightHandBone = animController.getRightHandBone();
    const isSkeletalRig = animController.getBackendMode() !== 'vertex-shader';
    if (isSkeletalRig) {
      root.updateMatrixWorld(true);
    }
    if (realRightHandBone && isSkeletalRig) {
      realRightHandBone.getWorldPosition(_boneWorldPos);
      _boneLocalPos.copy(_boneWorldPos);
      root.worldToLocal(_boneLocalPos);
      rightHandJoint.position.copy(_boneLocalPos);
      rightHandJoint.quaternion.copy(res.rightHandQuat);
    } else {
      rightHandJoint.position.copy(res.rightHand);
      rightHandJoint.quaternion.copy(res.rightHandQuat);
    }
    rightHandJoint.scale.set(1, 1, 1);
    weaponGroup.position.set(0, 0, 0);
    weaponGroup.rotation.set(0, 0, 0);
    weaponGroup.scale.set(1, 1, 1);

    // 2. Sync floating nameplate & recon wireframe smoothly with crouch hip drop (no scaling!)
    badgeSprite.position.y = 2.06 - hipDropY;
    reconShell.position.y = -hipDropY * 0.48;

    // 3. Articulated procedural rig & hitbox synchronization (ZERO scale.y distortion!)
    const bobY =
      (Math.abs(c) - 0.45) *
        ((1 - smoothCrouchWeight) * (0.03 + 0.025 * smoothRunWeight) + smoothCrouchWeight * 0.015) *
        groundedAmp +
      breath * 0.007 -
      smoothDamageWeight * 0.028;

    if (trainingBotRig) {
      // Articulated AimPro Training Bot Rig: drive real nested pivots + 2-bone IK limbs (hitboxes move 1:1!)
      const d = res.deathProgress;
      const swayHipX = res.torsoCenterLocal.x * 0.45;
      trainingBotRig.hipsPivot.position.set(
        swayHipX,
        0.82 - res.hipDropY + res.hipBobY,
        res.torsoCenterLocal.z * 0.22
      );
      trainingBotRig.torsoPivot.rotation.set(res.spinePitchX, res.chestTwistY, res.spineLeanRoll);
      trainingBotRig.headPivot.rotation.set(
        res.smoothAimPitch * 0.62 - res.spinePitchX * 0.35 + d * 0.34,
        -res.chestTwistY * 0.35,
        res.headTiltZ
      );

      trainingBotRig.leftLegPivot.position.set(-0.11 + swayHipX * 0.6, 0.80 - res.hipDropY, 0);
      trainingBotRig.rightLegPivot.position.set(0.11 + swayHipX * 0.6, 0.80 - res.hipDropY, 0);
      trainingBotRig.leftLegPivot.rotation.x = res.thighAngleL;
      trainingBotRig.rightLegPivot.rotation.x = res.thighAngleR;
      const strafeFootSpread =
        s * 0.14 * Math.abs(smoothMoveX) * groundedAmp * (1 - smoothCrouchWeight * 0.5);
      trainingBotRig.leftLegPivot.rotation.z = strafeFootSpread + d * 0.16 * res.deathDir;
      trainingBotRig.rightLegPivot.rotation.z = -strafeFootSpread - d * 0.12 * res.deathDir;

      const botLKnee = trainingBotRig.leftLegPivot.userData.kneePivot as THREE.Group | undefined;
      const botRKnee = trainingBotRig.rightLegPivot.userData.kneePivot as THREE.Group | undefined;
      const botLFoot = trainingBotRig.leftLegPivot.userData.footPivot as THREE.Group | undefined;
      const botRFoot = trainingBotRig.rightLegPivot.userData.footPivot as THREE.Group | undefined;
      if (botLKnee) botLKnee.rotation.x = res.kneeAngleL;
      if (botRKnee) botRKnee.rotation.x = res.kneeAngleR;
      if (botLFoot) botLFoot.rotation.x = -(res.thighAngleL + res.kneeAngleL) * smoothCrouchWeight;
      if (botRFoot) botRFoot.rotation.x = -(res.thighAngleR + res.kneeAngleR) * smoothCrouchWeight;

      trainingBotRig.shoulderJointL.position.copy(res.leftShoulder);
      trainingBotRig.shoulderJointR.position.copy(res.rightShoulder);
      alignLimbCylinder(trainingBotRig.upperArmL, res.leftShoulder, res.leftElbow);
      trainingBotRig.elbowJointL.position.copy(res.leftElbow);
      alignLimbCylinder(trainingBotRig.forearmL, res.leftElbow, res.leftHand);
      trainingBotRig.handL.position.copy(res.leftHand);
      trainingBotRig.handL.quaternion.copy(res.rightHandQuat);

      alignLimbCylinder(trainingBotRig.upperArmR, res.rightShoulder, res.rightElbow);
      trainingBotRig.elbowJointR.position.copy(res.rightElbow);
      alignLimbCylinder(trainingBotRig.forearmR, res.rightElbow, res.rightHand);
      trainingBotRig.handR.position.copy(res.rightHand);
      trainingBotRig.handR.quaternion.copy(res.rightHandQuat);
    } else if (!root.userData.isHighPolyVmesh) {
      // Articulated Thigh -> Knee -> Shin -> Foot crouch & gait (feet stay flat at Y=0!)
      leftLeg.position.y = 0.80 - hipDropY;
      rightLeg.position.y = 0.80 - hipDropY;
      leftLeg.rotation.x = res.thighAngleL;
      rightLeg.rotation.x = res.thighAngleR;
      leftLeg.rotation.z = s * 0.14 * Math.abs(smoothMoveX) * groundedAmp * (1 - smoothCrouchWeight * 0.5);
      rightLeg.rotation.z = -s * 0.14 * Math.abs(smoothMoveX) * groundedAmp * (1 - smoothCrouchWeight * 0.5);

      const lKnee = leftLeg.userData.kneePivot as THREE.Group | undefined;
      const rKnee = rightLeg.userData.kneePivot as THREE.Group | undefined;
      const lFoot = leftLeg.userData.footPivot as THREE.Group | undefined;
      const rFoot = rightLeg.userData.footPivot as THREE.Group | undefined;
      if (lKnee) lKnee.rotation.x = res.kneeAngleL;
      if (rKnee) rKnee.rotation.x = res.kneeAngleR;
      if (lFoot) lFoot.rotation.x = -(res.thighAngleL + res.kneeAngleL) * smoothCrouchWeight;
      if (rFoot) rFoot.rotation.x = -(res.thighAngleR + res.kneeAngleR) * smoothCrouchWeight;

      // Upper torso & head rigidly lower by hipDropY, lean with stride/strafe, and tilt subtly on weapon ADS
      const upperDrop = -hipDropY + bobY;
      torsoMesh.position.set(res.torsoCenterLocal.x, 1.13 + upperDrop, res.torsoCenterLocal.z);
      torsoMesh.rotation.set(res.spinePitchX, res.chestTwistY, res.spineLeanRoll);

      headMesh.position.set(
        res.headCenterLocal.x,
        1.62 + upperDrop + (res.headCenterLocal.y - (1.56 + upperDrop)),
        res.headCenterLocal.z
      );
      headMesh.rotation.set(smoothAimPitch * 0.72, res.chestTwistY * 0.35, res.headTiltZ);

      for (let i = 0; i < procUpperBaseY.length; i++) {
        procUpperBaseY[i].obj.position.y = procUpperBaseY[i].baseY + upperDrop;
      }

      // Exact 2-bone IK arm positioning connecting shoulders -> elbows -> gloved palms -> weapon!
      shoulderCapL.position.copy(res.leftShoulder);
      shoulderCapR.position.copy(res.rightShoulder);
      alignLimbCylinder(leftUpperArm, res.leftShoulder, res.leftElbow);
      alignLimbCylinder(leftForearm, res.leftElbow, res.leftHand);
      leftHand.position.copy(res.leftHand);
      leftHand.quaternion.copy(res.rightHandQuat);

      alignLimbCylinder(rightUpperArm, res.rightShoulder, res.rightElbow);
      alignLimbCylinder(rightForearm, res.rightElbow, res.rightHand);
      rightHand.position.copy(res.rightHand);
      rightHand.quaternion.copy(res.rightHandQuat);
    } else {
      // High-poly .vmesh / custom GLB mode: visual mesh is animated by CharacterAnimationController (GPU/Bones);
      // keep invisible combat raycast hit proxies (head/torso/arms/legs) synchronized 1:1 with bones & posture!
      if (!options?.isShowcase) {
        const headBone = isSkeletalRig ? animController.getBone('head') : null;
        const chestBone = isSkeletalRig
          ? animController.getBone('chest') ?? animController.getBone('spine')
          : null;
        const leftLegBone = isSkeletalRig
          ? animController.getBone('leftUpperLeg') ?? animController.getBone('leftLowerLeg')
          : null;
        const rightLegBone = isSkeletalRig
          ? animController.getBone('rightUpperLeg') ?? animController.getBone('rightLowerLeg')
          : null;

        if (headBone) {
          headBone.getWorldPosition(_boneWorldPos);
          _boneLocalPos.copy(_boneWorldPos);
          root.worldToLocal(_boneLocalPos);
          headMesh.position.set(
            THREE.MathUtils.clamp(_boneLocalPos.x, -0.65, 0.65),
            THREE.MathUtils.clamp(_boneLocalPos.y, 0.15, 1.95),
            THREE.MathUtils.clamp(_boneLocalPos.z, -0.65, 0.65)
          );
        } else {
          headMesh.position.copy(res.headCenterLocal);
        }
        headMesh.rotation.set(smoothAimPitch * 0.72, res.chestTwistY * 0.35, res.headTiltZ);

        if (chestBone) {
          chestBone.getWorldPosition(_boneWorldPos);
          _boneLocalPos.copy(_boneWorldPos);
          root.worldToLocal(_boneLocalPos);
          const maxTorsoY = headBone ? headMesh.position.y - 0.43 : 1.65;
          torsoMesh.position.set(
            THREE.MathUtils.clamp(_boneLocalPos.x, -0.65, 0.65),
            THREE.MathUtils.clamp(Math.min(_boneLocalPos.y, maxTorsoY), 0.15, 1.65),
            THREE.MathUtils.clamp(_boneLocalPos.z, -0.65, 0.65)
          );
        } else {
          torsoMesh.position.copy(res.torsoCenterLocal);
        }
        torsoMesh.rotation.set(res.spinePitchX, res.chestTwistY, res.spineLeanRoll);

        const legStrafeTilt = s * 0.14 * Math.abs(smoothMoveX) * groundedAmp * (1 - smoothCrouchWeight * 0.5);
        if (leftLegBone) {
          leftLegBone.getWorldPosition(_boneWorldPos);
          _boneLocalPos.copy(_boneWorldPos);
          root.worldToLocal(_boneLocalPos);
          const legOffsetY =
            root.userData.isRiggedAgentGlb && riggedLeftLegBindY > 0.62
              ? -0.34 * (1 - smoothCrouchWeight * 0.4)
              : 0;
          leftLeg.position.set(
            THREE.MathUtils.clamp(_boneLocalPos.x, -0.55, 0.55),
            THREE.MathUtils.clamp(_boneLocalPos.y + legOffsetY, 0.10, 1.05),
            THREE.MathUtils.clamp(_boneLocalPos.z, -0.55, 0.55)
          );
        } else {
          leftLeg.position.set(
            -0.105 + res.torsoCenterLocal.x * 0.55,
            0.82 - hipDropY * 0.52,
            -smoothCrouchWeight * 0.10
          );
        }
        if (rightLegBone) {
          rightLegBone.getWorldPosition(_boneWorldPos);
          _boneLocalPos.copy(_boneWorldPos);
          root.worldToLocal(_boneLocalPos);
          const legOffsetY =
            root.userData.isRiggedAgentGlb && riggedRightLegBindY > 0.62
              ? -0.34 * (1 - smoothCrouchWeight * 0.4)
              : 0;
          rightLeg.position.set(
            THREE.MathUtils.clamp(_boneLocalPos.x, -0.55, 0.55),
            THREE.MathUtils.clamp(_boneLocalPos.y + legOffsetY, 0.10, 1.05),
            THREE.MathUtils.clamp(_boneLocalPos.z, -0.55, 0.55)
          );
        } else {
          rightLeg.position.set(
            0.105 + res.torsoCenterLocal.x * 0.55,
            0.82 - hipDropY * 0.52,
            -smoothCrouchWeight * 0.10
          );
        }
        // Track leg stride swing & crouch knee fold on limb raycast proxies (clamped to keep feet grounded)
        leftLeg.rotation.set(res.thighAngleL * 0.38, 0, legStrafeTilt);
        rightLeg.rotation.set(res.thighAngleR * 0.38, 0, -legStrafeTilt);

        // Keep invisible arm hitZone proxies aligned with skeletal arm bones or 2-bone IK weapon stance
        alignLimbCylinder(leftUpperArm, res.leftShoulder, res.leftElbow);
        alignLimbCylinder(leftForearm, res.leftElbow, res.leftHand);
        alignLimbCylinder(rightUpperArm, res.rightShoulder, res.rightElbow);
        alignLimbCylinder(rightForearm, res.rightElbow, res.rightHand);
      } else {
        leftLeg.rotation.set(0, 0, 0);
        rightLeg.rotation.set(0, 0, 0);
      }
    }
    root.rotation.z = 0;
  };

  const setUltimateMaskVisible = (active: boolean) => {
    const next = Boolean(active);
    ultimateMaskActive = next;
    if (ultOverlayMesh) {
      ultOverlayMesh.visible = next;
    }
    if (!root.userData.isHighPolyVmesh) {
      for (const part of proceduralUltMaskParts) {
        part.visible = next;
      }
    }
  };

  return {
    root,
    get headMesh() {
      return bundleHeadMesh;
    },
    get torsoMesh() {
      return bundleTorsoMesh;
    },
    get leftLeg() {
      return bundleLeftLeg;
    },
    get rightLeg() {
      return bundleRightLeg;
    },
    rightHandJoint,
    weaponGroup,
    reconOutlineMat,
    reconShell,
    setTeamPerspective,
    setEnemyHighlightColor,
    setEnemyHighlightConfig,
    triggerHitFlash,
    updateHitFlash,
    triggerMuzzleFlash,
    updateMuzzleFlash,
    getMuzzleWorldPosition,
    setWeapon,
    updateLocomotion,
    getAnimState: () => animController.getState(),
    getAnimController: () => animController,
    hasRiggedGlb: () => Boolean(root.userData.isRiggedAgentGlb),
    setUltimateMaskVisible,
    isUltimateMaskVisible: () => ultimateMaskActive,
  };
}

export function buildSpikeModel(): THREE.Group {
  const spike = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.28,
    metalness: 0.9,
  });
  const accentFrameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.8,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0xff4655,
    emissiveIntensity: 0.98,
    roughness: 0.16,
    metalness: 0.72,
  });

  // Hexagonal Plinth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.28, 0.11, 6), frameMat);
  base.position.y = 0.055;

  // Inner Radianite Energy Core
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), coreMat);
  core.position.y = 0.38;
  core.name = 'spikeCore';

  const lowerBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.48, 10), coreMat);
  lowerBeam.position.y = 0.29;

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 24), coreMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.38;
  ring.name = 'spikeRing';

  const topCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.11, 6), frameMat);
  topCap.position.y = 0.56;

  spike.add(base, core, lowerBeam, ring, topCap);

  // 6 Angled Mechanical Containment Fins (Classic VALORANT Spike Silhouette)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.48, 0.075), accentFrameMat);
    fin.position.set(Math.cos(ang) * 0.2, 0.27, Math.sin(ang) * 0.2);
    fin.rotation.y = -ang;
    fin.rotation.z = 0.2;
    spike.add(fin);
  }

  // Upgrade to real 6,482-triangle VALORANT Bomb.dae (.vmesh) geometry while keeping animated spikeCore & spikeRing
  if (typeof window !== 'undefined') {
    const mountSpike = (spikeGeo: THREE.BufferGeometry | null) => {
      if (!spikeGeo || spike.userData.disposed) return;
      const realSpikeMesh = new THREE.Mesh(spikeGeo, accentFrameMat);
      realSpikeMesh.position.y = 0.28;
      realSpikeMesh.castShadow = true;
      spike.add(realSpikeMesh);
    };
    const syncSpike = getCachedWeaponVmeshSync('spike');
    if (syncSpike) {
      mountSpike(syncSpike);
    } else {
      loadWeaponVmesh('spike').then(mountSpike);
    }
  }

  return spike;
}

export function buildSpikeViewModel(agentId: AgentId = 'jett'): WeaponViewModel {
  const traits = AGENT_VISUAL_TRAITS[agentId] || AGENT_VISUAL_TRAITS.jett;
  const group = new THREE.Group();
  group.name = 'spike_first_person_vm';

  const weaponBodyGroup = new THREE.Group();
  const magazineGroup = new THREE.Group();
  const boltGroup = new THREE.Group();
  weaponBodyGroup.add(magazineGroup, boltGroup);
  group.add(weaponBodyGroup);

  const spikeModel = buildSpikeModel();
  spikeModel.scale.setScalar(0.46);
  spikeModel.position.set(0.0, -0.145, -0.02);
  spikeModel.rotation.set(0.24, 0.35, -0.06);
  weaponBodyGroup.add(spikeModel);

  const builtArmMats = buildAgentFirstPersonArmMaterials(agentId, traits);
  const builtArms = buildValorantFirstPersonArms({
    archetype: 'rifle',
    rightGripPos: [0.09, -0.08, 0.055],
    leftSupportPos: [-0.09, -0.055, -0.03],
    materials: builtArmMats,
  });

  const rightArmGroup = builtArms.rightArmGroup;
  const leftArmGroup = builtArms.leftArmGroup;
  group.add(rightArmGroup);
  if (leftArmGroup) {
    group.add(leftArmGroup);
  }

  const muzzleFlash = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  muzzleFlash.visible = false;
  weaponBodyGroup.add(muzzleFlash);

  group.userData.isSpikeViewModel = true;
  group.userData.spikeModel = spikeModel;
  group.userData.spikeCore = spikeModel.getObjectByName('spikeCore') ?? null;
  group.userData.spikeRing = spikeModel.getObjectByName('spikeRing') ?? null;

  const restPos: [number, number, number] = [0.14, -0.22, -0.44];
  const restRot: [number, number, number] = [0.06, -0.22, 0.03];
  const adsPos: [number, number, number] = [0.0, -0.25, -0.37];
  const adsRot: [number, number, number] = [0.24, 0.0, 0.0];

  group.position.set(restPos[0], restPos[1], restPos[2]);
  group.rotation.set(restRot[0], restRot[1], restRot[2]);

  return {
    group,
    muzzleFlash,
    weaponBodyGroup,
    rightArmGroup,
    leftArmGroup,
    magazineGroup,
    boltGroup,
    weaponCategory: 'melee',
    skinId: 'default',
    skinPattern: 'standard',
    restPos,
    restRot,
    adsPos,
    adsRot,
    leftArmBasePos: leftArmGroup ? leftArmGroup.position.clone() : new THREE.Vector3(),
    rightArmBasePos: rightArmGroup.position.clone(),
  };
}

export function updateSpikeViewModelAnimation(
  vm: WeaponViewModel,
  dt: number,
  timeSec: number,
  isPlanting: boolean
): void {
  const spikeCore = vm.group.userData.spikeCore as THREE.Object3D | null | undefined;
  const spikeRing = vm.group.userData.spikeRing as THREE.Object3D | null | undefined;
  const spinRate = isPlanting ? 7.5 : 1.8;
  if (spikeCore) {
    spikeCore.rotation.y += dt * spinRate;
    spikeCore.rotation.x = Math.sin(timeSec * (isPlanting ? 8 : 2.2)) * 0.16;
  }
  if (spikeRing) {
    spikeRing.rotation.z -= dt * spinRate * 1.3;
  }
  const targetBodyY = isPlanting ? -0.055 + Math.sin(timeSec * 16) * 0.008 : 0;
  const targetBodyZ = isPlanting ? -0.06 : 0;
  const targetBodyRotX = isPlanting ? 0.34 : 0;
  vm.weaponBodyGroup.position.y = THREE.MathUtils.damp(vm.weaponBodyGroup.position.y, targetBodyY, 12, dt);
  vm.weaponBodyGroup.position.z = THREE.MathUtils.damp(vm.weaponBodyGroup.position.z, targetBodyZ, 12, dt);
  vm.weaponBodyGroup.rotation.x = THREE.MathUtils.damp(vm.weaponBodyGroup.rotation.x, targetBodyRotX, 12, dt);
}

export function isCustomSculptedFpArmAgent(agentId: AgentId): boolean {
  return agentId === 'oishi' || agentId === 'ube' || agentId === 'ito';
}

export function buildAgentFirstPersonArmMaterials(
  agentId: AgentId,
  traits: AgentVisualTraits = AGENT_VISUAL_TRAITS[agentId] || AGENT_VISUAL_TRAITS.jett,
  textures?: ProceduralTextureSet,
  detailMaps?: { bumpMap?: THREE.Texture | null } | null
): FirstPersonArmMaterials {
  const skinMat = new THREE.MeshStandardMaterial({
    color: traits.skinHex,
    roughness: 0.62,
    metalness: 0.04,
    emissive: traits.skinHex,
    emissiveIntensity: 0.08,
  });
  attachAimProGameContrastShader(skinMat, 0.32);

  const accessoryMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4f0,
    roughness: 0.24,
    metalness: 0.82,
  });

  // Bespoke portrait-faithful first-person arm silhouettes for custom agents:
  // - ube (ウベ): Crisp white long-sleeve buttoned dress shirt + bare natural hands
  // - ito (シンペイ): Rolled-up white dress shirt + bare tanned forearms/hands + black sports watch + silver ring
  // - oishi (ユリ): White short-sleeve tee -> bare forearms + black fingerless gloves + cyan smartwatch
  if (agentId === 'ube') {
    const whiteShirtMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.78,
      metalness: 0.02,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.05,
    });
    const shirtCuffMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.72,
      metalness: 0.02,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.06,
    });
    attachAimProGameContrastShader(whiteShirtMat, 0.24);
    attachAimProGameContrastShader(shirtCuffMat, 0.24);
    return {
      rightSleeveMat: whiteShirtMat,
      leftSleeveMat: whiteShirtMat,
      cuffMat: shirtCuffMat,
      gloveMat: skinMat,
      padMat: skinMat,
      knuckleTrimMat: skinMat,
      skinMat,
      accessoryMat,
      fingerlessGloves: false,
      bareKnifeLeftHand: true,
      bareHands: true,
      suppressGauntletPlate: true,
      suppressKnifeIndexRing: true,
      cuffStyle: 'dress_shirt',
      watchStyle: 'none',
      leftRingFingerRing: false,
      shadowStraps: false,
    };
  }

  if (agentId === 'ito') {
    const whiteShirtMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.78,
      metalness: 0.02,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.05,
    });
    const rolledCuffMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.74,
      metalness: 0.02,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.05,
    });
    attachAimProGameContrastShader(whiteShirtMat, 0.24);
    attachAimProGameContrastShader(rolledCuffMat, 0.24);
    return {
      rightSleeveMat: skinMat,
      leftSleeveMat: skinMat,
      cuffMat: rolledCuffMat,
      rolledSleeveMat: whiteShirtMat,
      gloveMat: skinMat,
      padMat: skinMat,
      knuckleTrimMat: skinMat,
      skinMat,
      accessoryMat,
      fingerlessGloves: false,
      bareKnifeLeftHand: true,
      bareHands: true,
      suppressGauntletPlate: true,
      suppressKnifeIndexRing: true,
      cuffStyle: 'rolled_shirt',
      watchStyle: 'sport_black',
      leftRingFingerRing: true,
      shadowStraps: false,
    };
  }

  if (agentId === 'oishi') {
    const whiteTeeMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.80,
      metalness: 0.02,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.05,
    });
    const blackGloveMat = new THREE.MeshStandardMaterial({
      color: 0x1b2029,
      roughness: 0.56,
      metalness: 0.16,
    });
    const wristStrapTrimMat = new THREE.MeshStandardMaterial({
      color: 0x262d3a,
      roughness: 0.48,
      metalness: 0.24,
    });
    const knuckleMat = new THREE.MeshStandardMaterial({
      color: 0x242c38,
      roughness: 0.44,
      metalness: 0.30,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x161b23,
      roughness: 0.66,
      metalness: 0.12,
    });
    attachAimProGameContrastShader(whiteTeeMat, 0.24);
    attachAimProGameContrastShader(blackGloveMat, 0.34);
    return {
      rightSleeveMat: skinMat,
      leftSleeveMat: skinMat,
      cuffMat: wristStrapTrimMat,
      rolledSleeveMat: whiteTeeMat,
      gloveMat: blackGloveMat,
      padMat,
      knuckleTrimMat: knuckleMat,
      skinMat,
      accessoryMat,
      fingerlessGloves: true,
      bareKnifeLeftHand: false,
      bareHands: false,
      suppressGauntletPlate: true,
      suppressKnifeIndexRing: true,
      cuffStyle: 'short_sleeve_bare',
      watchStyle: 'smartwatch_cyan',
      leftRingFingerRing: false,
      shadowStraps: false,
    };
  }

  // Standard VALORANT agent tactical sleeves & gloves
  const sleeveColor =
    traits.armTrait === 'bionic_twin_orange'
      ? 0xd97706
      : traits.armTrait === 'robo_arms'
      ? 0x475569
      : traits.sleeveHex;

  const rightSleeveMat = new THREE.MeshStandardMaterial({
    color: traits.armTrait === 'artifact_right' ? 0xd97706 : sleeveColor,
    map: textures?.tacticalFabricTexture ?? null,
    bumpMap: textures?.tacticalFabricBump ?? null,
    bumpScale: 0.004,
    roughness: traits.armTrait === 'robo_arms' || traits.armTrait === 'bionic_twin_orange' ? 0.34 : 0.68,
    metalness: traits.armTrait === 'robo_arms' || traits.armTrait === 'bionic_twin_orange' ? 0.76 : 0.12,
  });

  const leftSleeveColor =
    traits.armTrait === 'gold_left'
      ? 0xeab308
      : traits.armTrait === 'silver_left'
      ? 0xcbd5e1
      : traits.armTrait === 'claw_left'
      ? 0x7f1d1d
      : sleeveColor;
  const leftIsMetallic =
    traits.armTrait === 'gold_left' ||
    traits.armTrait === 'silver_left' ||
    traits.armTrait === 'bionic_twin_orange' ||
    traits.armTrait === 'robo_arms';

  const leftSleeveMat = new THREE.MeshStandardMaterial({
    color: leftSleeveColor,
    map: leftIsMetallic ? textures?.gunMetalTexture ?? null : textures?.tacticalFabricTexture ?? null,
    bumpMap: leftIsMetallic ? detailMaps?.bumpMap ?? null : textures?.tacticalFabricBump ?? null,
    bumpScale: 0.004,
    roughness: leftIsMetallic ? 0.25 : 0.68,
    metalness: leftIsMetallic ? 0.85 : 0.12,
  });

  const cuffMat = new THREE.MeshStandardMaterial({
    color: traits.signatureGlowHex,
    emissive: traits.signatureGlowHex,
    emissiveIntensity: 0.34,
    roughness: 0.34,
    metalness: 0.52,
  });

  const isRoboGlove =
    traits.armTrait === 'robo_arms' || traits.armTrait === 'bionic_twin_orange';
  const gloveMat = new THREE.MeshStandardMaterial({
    color: isRoboGlove ? 0x2a3342 : 0x141923,
    map: textures?.carbonFiberTexture ?? null,
    roughness: 0.52,
    metalness: isRoboGlove ? 0.62 : 0.24,
  });

  const knuckleTrimMat = new THREE.MeshStandardMaterial({
    color: isRoboGlove ? 0x3b475a : 0x222a38,
    roughness: 0.36,
    metalness: 0.56,
  });

  const padMat = new THREE.MeshStandardMaterial({
    color: 0x1d2431,
    roughness: 0.64,
    metalness: 0.16,
  });

  for (const vmMat of [rightSleeveMat, leftSleeveMat, gloveMat, padMat]) {
    attachAimProGameContrastShader(vmMat, 0.42);
  }

  const isFullGloveAgent =
    traits.build === 'robot' ||
    isRoboGlove ||
    agentId === 'omen' ||
    agentId === 'viper' ||
    agentId === 'cypher' ||
    agentId === 'brimstone' ||
    agentId === 'vyse';

  return {
    rightSleeveMat,
    leftSleeveMat,
    cuffMat,
    gloveMat,
    padMat,
    knuckleTrimMat,
    skinMat,
    accessoryMat,
    fingerlessGloves: !isFullGloveAgent,
    bareKnifeLeftHand: !isFullGloveAgent,
    shadowStraps: traits.armTrait === 'shadow_straps',
  };
}

/**
 * Builds a clean First-Person Ability-Ready Hands viewmodel (NO gun!) shown while
 * arming/aiming any non-weapon ability so the equipped firearm is visibly holstered.
 */
export function buildAbilityHandsViewModel(agentId: AgentId): WeaponViewModel {
  const traits = AGENT_VISUAL_TRAITS[agentId] || AGENT_VISUAL_TRAITS.jett;
  const group = new THREE.Group();
  const weaponBodyGroup = new THREE.Group();
  const magazineGroup = new THREE.Group();
  const boltGroup = new THREE.Group();
  group.add(weaponBodyGroup);

  const builtArmMats = buildAgentFirstPersonArmMaterials(agentId, traits);
  const builtArms = buildValorantFirstPersonArms({
    archetype: 'ability',
    rightGripPos: [0.165, -0.045, 0.015],
    leftSupportPos: [-0.165, -0.055, -0.005],
    materials: builtArmMats,
  });

  const rightArmGroup = builtArms.rightArmGroup;
  const leftArmGroup = builtArms.leftArmGroup;
  group.add(rightArmGroup);
  if (leftArmGroup) {
    group.add(leftArmGroup);
  }

  // Subtle translucent agent-colored ability energy wisp held gently in the right casting palm
  const glowColor = traits.signatureGlowHex;
  const energyGroup = new THREE.Group();
  energyGroup.name = 'ability_energy_core';
  energyGroup.position.set(0.115, -0.012, -0.052);

  const coreMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreSphere = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 1), coreMat);
  energyGroup.add(coreSphere);

  const ringMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const energyRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0022, 8, 24), ringMat);
  energyGroup.add(energyRing);

  weaponBodyGroup.add(energyGroup);

  const muzzleFlash = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  muzzleFlash.visible = false;
  weaponBodyGroup.add(muzzleFlash);

  group.userData.isAbilityHandsViewModel = true;
  group.userData.abilityEnergyGroup = energyGroup;
  group.userData.abilityEnergyRing = energyRing;
  group.userData.fpArmArchetype = 'ability';
  group.userData.rightSleeveRearZ = builtArms.rightSleeveRearZ;
  group.userData.leftSleeveRearZ = builtArms.leftSleeveRearZ;

  const restPos: [number, number, number] = [0.0, -0.185, -0.40];
  const restRot: [number, number, number] = [0.04, 0.0, 0.0];
  const adsPos: [number, number, number] = [0.0, -0.185, -0.40];
  const adsRot: [number, number, number] = [0.04, 0.0, 0.0];

  group.position.set(restPos[0], restPos[1], restPos[2]);
  group.rotation.set(restRot[0], restRot[1], restRot[2]);

  return {
    group,
    muzzleFlash,
    weaponBodyGroup,
    rightArmGroup,
    leftArmGroup,
    magazineGroup,
    boltGroup,
    weaponCategory: 'melee',
    skinId: 'default',
    skinPattern: 'standard',
    restPos,
    restRot,
    adsPos,
    adsRot,
    leftArmBasePos: leftArmGroup ? leftArmGroup.position.clone() : new THREE.Vector3(),
    rightArmBasePos: rightArmGroup.position.clone(),
  };
}

export function updateAbilityHandsViewModelAnimation(
  vm: WeaponViewModel,
  dt: number,
  timeSec: number,
  isCharging: boolean
): void {
  const energyGroup = vm.group.userData.abilityEnergyGroup as THREE.Object3D | undefined;
  const energyRing = vm.group.userData.abilityEnergyRing as THREE.Object3D | undefined;
  if (energyGroup) {
    energyGroup.rotation.y += dt * (isCharging ? 6.2 : 2.1);
    energyGroup.rotation.x = Math.sin(timeSec * (isCharging ? 9.5 : 2.8)) * 0.25;
    const pulse = (isCharging ? 1.24 : 1.0) + Math.sin(timeSec * (isCharging ? 14 : 4.2)) * 0.12;
    energyGroup.scale.setScalar(pulse);
  }
  if (energyRing) {
    energyRing.rotation.x += dt * (isCharging ? 5.2 : 1.9);
    energyRing.rotation.z -= dt * (isCharging ? 4.0 : 1.4);
  }
  const breathY = Math.sin(timeSec * 2.4) * 0.005;
  vm.rightArmGroup.position.y = THREE.MathUtils.damp(
    vm.rightArmGroup.position.y,
    vm.rightArmBasePos.y + breathY + (isCharging ? 0.015 : 0),
    10,
    dt
  );
  if (vm.leftArmGroup) {
    vm.leftArmGroup.position.y = THREE.MathUtils.damp(
      vm.leftArmGroup.position.y,
      vm.leftArmBasePos.y - breathY * 0.8 + (isCharging ? 0.012 : 0),
      10,
      dt
    );
  }
}


