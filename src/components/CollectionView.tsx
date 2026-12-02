import React, { lazy, Suspense, useMemo, useState } from 'react';
import { WEAPONS } from '../game/constants';
import {
  getRankInfoFromRr,
  GUN_BUDDIES,
  loadProgressionState,
  PLAYER_CARDS,
  PLAYER_TITLES,
  ProgressionState,
  saveProgressionState,
  setWeaponChromaId,
  SKIN_CHROMAS,
  SPRAYS_CATALOG,
  toggleFavoriteItem,
  unlockChroma,
} from '../game/progressionStore';
import type { AgentId, WeaponCategory, WeaponId } from '../game/types';
import {
  WEAPON_SKIN_THEMES,
  getWeaponSkinId,
  isSkinFavorite,
  isSkinUnlocked,
  setAllWeaponsSkinId,
  setWeaponSkinId,
  toggleFavoriteSkin,
  unlockSkin,
} from '../game/weaponSkinsData';
import { audioEngine } from '../game/audio';
import { WeaponSilhouetteSvg } from './ValorantArt';

const ModelPreview3D = lazy(() =>
  import('./ModelPreview3D').then((m) => ({ default: m.ModelPreview3D }))
);

function playUiSound(kind: 'click' | 'confirm' | 'tab' | 'cancel'): void {
  if (kind === 'confirm') audioEngine.playUiClick(true);
  else if (kind === 'cancel') audioEngine.playUiBack();
  else audioEngine.playUiClick(false);
}

interface CollectionViewProps {
  previewAgentId?: AgentId;
}

type CollectionSubTab = 'weapons' | 'cards' | 'titles' | 'sprays' | 'buddies';

const ALL_WEAPON_IDS: WeaponId[] = [
  'classic',
  'shorty',
  'frenzy',
  'ghost',
  'sheriff',
  'stinger',
  'spectre',
  'bucky',
  'judge',
  'bulldog',
  'guardian',
  'phantom',
  'vandal',
  'marshal',
  'outlaw',
  'operator',
  'ares',
  'odin',
  'knife',
];

const CATEGORIES: Array<{ id: 'all' | WeaponCategory; label: string }> = [
  { id: 'all', label: 'ALL (19)' },
  { id: 'rifle', label: 'RIFLE' },
  { id: 'sidearm', label: 'SIDEARM' },
  { id: 'smg', label: 'SMG' },
  { id: 'shotgun', label: 'SHOTGUN' },
  { id: 'sniper', label: 'SNIPER' },
  { id: 'heavy', label: 'HEAVY' },
  { id: 'melee', label: 'MELEE' },
];

function playSkinPreviewEffect(kind: 'fire' | 'reload' | 'killBanner'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'fire') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.14);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (kind === 'reload') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(760, now + 0.09);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      osc.frequency.setValueAtTime(1174.66, now + 0.17);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.start(now);
      osc.stop(now + 0.37);
    }
  } catch {
    // ignore audio block
  }
}

export const CollectionView: React.FC<CollectionViewProps> = ({ previewAgentId = 'jett' }) => {
  const [subTab, setSubTab] = useState<CollectionSubTab>('weapons');
  const [category, setCategory] = useState<'all' | WeaponCategory>('all');
  const [focusedWeaponId, setFocusedWeaponId] = useState<WeaponId>('vandal');
  const [previewSkinOverride, setPreviewSkinOverride] = useState<string | null>(null);
  const [inspectNonce, setInspectNonce] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const [notice, setNotice] = useState<string | null>(null);

  void refreshTick;

  const filteredWeapons = useMemo(() => {
    if (category === 'all') return ALL_WEAPON_IDS;
    return ALL_WEAPON_IDS.filter((id) => WEAPONS[id].category === category);
  }, [category]);

  const wCfg = WEAPONS[focusedWeaponId] || WEAPONS.vandal;
  const equippedSkinId = getWeaponSkinId(focusedWeaponId);
  const activePreviewSkinId = previewSkinOverride || equippedSkinId;
  const activeSkin =
    WEAPON_SKIN_THEMES.find((s) => s.id === activePreviewSkinId) || WEAPON_SKIN_THEMES[0];
  const activeUnlocked = isSkinUnlocked(activeSkin.id);
  const activeFav = isSkinFavorite(focusedWeaponId, activeSkin.id);
  const unlockedSkinCount = WEAPON_SKIN_THEMES.filter((s) => isSkinUnlocked(s.id)).length;
  const activeChromaId =
    prog.equippedChromaByWeapon[focusedWeaponId] ||
    prog.equippedChromaByWeapon['*'] ||
    'base';
  const activeBuddyId =
    prog.equippedBuddyByWeapon[focusedWeaponId] ||
    prog.equippedBuddyByWeapon['*'] ||
    'buddy_none';
  const activeBuddy = GUN_BUDDIES.find((b) => b.id === activeBuddyId) || GUN_BUDDIES[0];
  const equippedCard =
    PLAYER_CARDS.find((c) => c.id === prog.equippedCardId) || PLAYER_CARDS[0];
  const equippedTitle =
    PLAYER_TITLES.find((t) => t.id === prog.equippedTitleId) || PLAYER_TITLES[0];
  const rankInfo = getRankInfoFromRr(prog.totalRr);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 2800);
  };

  const handleSelectWeapon = (wId: WeaponId) => {
    playUiSound('click');
    setFocusedWeaponId(wId);
    setPreviewSkinOverride(null);
  };

  const handleEquip = (skinId: string) => {
    playUiSound('confirm');
    if (!isSkinUnlocked(skinId)) {
      unlockSkin(skinId);
    }
    setWeaponSkinId(focusedWeaponId, skinId);
    setPreviewSkinOverride(null);
    setRefreshTick((t) => t + 1);
    const theme = WEAPON_SKIN_THEMES.find((s) => s.id === skinId);
    flashNotice(`${wCfg.name.toUpperCase()} に「${theme?.jpName || skinId}」を装備しました`);
  };

  const handleUnequipToStandard = () => {
    playUiSound('tab');
    setWeaponSkinId(focusedWeaponId, 'standard');
    setPreviewSkinOverride('standard');
    setRefreshTick((t) => t + 1);
    flashNotice(`${wCfg.name.toUpperCase()} を標準スキン（S0 純正）へ戻しました`);
  };

  const handleEquipAll = (skinId: string) => {
    playUiSound('confirm');
    if (!isSkinUnlocked(skinId)) {
      unlockSkin(skinId);
    }
    setAllWeaponsSkinId(skinId);
    setPreviewSkinOverride(null);
    setRefreshTick((t) => t + 1);
    const theme = WEAPON_SKIN_THEMES.find((s) => s.id === skinId);
    flashNotice(`全19武器に「${theme?.jpName || skinId}」を一括装備しました`);
  };

  const handleUnlock = (skinId: string) => {
    playUiSound('confirm');
    unlockSkin(skinId);
    setRefreshTick((t) => t + 1);
    const theme = WEAPON_SKIN_THEMES.find((s) => s.id === skinId);
    flashNotice(`「${theme?.jpName || skinId}」をコレクションにアンロックしました`);
  };

  const handleToggleFavorite = (skinId: string) => {
    playUiSound('click');
    toggleFavoriteSkin(focusedWeaponId, skinId);
    setRefreshTick((t) => t + 1);
  };

  const handleSelectChroma = (chromaId: string) => {
    if (!prog.unlockedChromaIds.includes(chromaId)) {
      const res = unlockChroma(chromaId);
      setProg(res.state);
      if (!res.ok) {
        flashNotice(res.error || 'RPが不足しています');
        return;
      }
    }
    const next = setWeaponChromaId(focusedWeaponId, chromaId);
    setProg(next);
    setInspectNonce((n) => n + 1);
    setRefreshTick((t) => t + 1);
    const ch = SKIN_CHROMAS.find((c) => c.id === chromaId);
    flashNotice(
      `${wCfg.name.toUpperCase()} のクロマを「${ch?.nameJa || chromaId}」へ変更（試合内3Dモデル反映）`
    );
  };

  const updateProg = (mutate: (draft: ProgressionState) => void, msg: string) => {
    const next = loadProgressionState();
    mutate(next);
    saveProgressionState(next);
    setProg(next);
    flashNotice(msg);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-4 text-[#ece8e1] rp-screen-enter">
      {/* Header + Collection Sub-Tabs + Live Profile Preview Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-white/15 bg-[#0b131c]/95 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="bg-[#ff4655] px-2.5 py-0.5 font-valorant text-base font-bold tracking-widest text-white">
            COLLECTION &amp; ARSENAL
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'weapons', label: '武器スキン & クロマ (19)' },
                { id: 'cards', label: 'プレイヤーカード' },
                { id: 'titles', label: '称号' },
                { id: 'sprays', label: 'スプレー [T]' },
                { id: 'buddies', label: 'ガンバディ' },
              ] as Array<{ id: CollectionSubTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  playUiSound('tab');
                  setSubTab(t.id);
                }}
                className={`cursor-pointer border px-3 py-1 text-[11px] font-bold tracking-wider transition-colors ${
                  subTab === t.id
                    ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-[#18e6b8]'
                    : 'border-white/12 bg-[#0f1923] text-[#9fb2c5] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Profile Banner Preview + Currency */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex items-center gap-2.5 border border-white/20 px-3 py-1"
            style={{
              background: `linear-gradient(135deg, ${equippedCard.accentFrom} 0%, ${equippedCard.accentTo} 100%)`,
            }}
          >
            <img
              src={rankInfo.tier.imageUrl}
              alt={rankInfo.tier.nameJa}
              draggable={false}
              className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
            />
            <div>
              <div className="font-mono text-[10px] font-bold tracking-wider text-white">
                PLAYER // LV.{prog.level} · {rankInfo.tier.name}
              </div>
              <div className="font-mono text-[9px] tracking-[0.16em] text-[#18e6b8]">
                [{equippedTitle.text}] · {equippedCard.nameJa}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
            <span className="font-bold text-[#18e6b8]">VP {prog.vp.toLocaleString()}</span>
            <span className="text-white/25">|</span>
            <span className="font-bold text-amber-300">RP {prog.rp.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {notice && (
        <div className="border border-[#65e8cb]/50 bg-[#0d2229] px-4 py-1.5 text-xs font-bold text-[#65e8cb]">
          {notice}
        </div>
      )}

      {/* === TAB 1: WEAPONS, 3D PREVIEW & CHROMAS === */}
      {subTab === 'weapons' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] text-[#9fb2c5]">
              全19武器 · 所有スキンテーマ{' '}
              <strong className="text-[#18e6b8]">
                {unlockedSkinCount} / {WEAPON_SKIN_THEMES.length}
              </strong>{' '}
              · 5色クロマ（外観・3Dモデル形状・マテリアルのみ変更、戦闘性能は不変）
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`cursor-pointer border px-2.5 py-1 text-[10px] font-bold tracking-wider transition-colors whitespace-nowrap ${
                    category === c.id
                      ? 'border-[#65e8cb] bg-[#65e8cb]/20 text-[#65e8cb]'
                      : 'border-white/15 bg-[#0f1923] text-[#9fb2c5] hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left 7 cols: Single Persistent 3D Weapon Viewer + Chroma Swatches + SFX + Stats */}
            <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-3.5 lg:col-span-7">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-valorant text-3xl font-bold leading-none tracking-wider text-white">
                    {wCfg.name.toUpperCase()}
                  </span>
                  <span className="text-xs font-semibold text-[#9fb2c5]">({wCfg.nameJa})</span>
                  <span
                    className="border px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      borderColor: activeSkin.rarityColor,
                      color: activeSkin.rarityColor,
                    }}
                  >
                    {activeSkin.rarity} · {activeSkin.jpName}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playSkinPreviewEffect('fire');
                      flashNotice(`${activeSkin.jpName} — 射撃サウンドエフェクト再生`);
                    }}
                    className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-[#ece8e1] hover:border-[#ff4655] hover:text-[#ff4655]"
                  >
                    ♪ 射撃音
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playSkinPreviewEffect('reload');
                      setInspectNonce((n) => n + 1);
                      flashNotice(`${activeSkin.jpName} — リロード・モーションプレビュー`);
                    }}
                    className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-[#ece8e1] hover:border-[#65e8cb] hover:text-[#65e8cb]"
                  >
                    ♪ リロード
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playSkinPreviewEffect('killBanner');
                      flashNotice(`${activeSkin.jpName} — フィニッシャー/キルバナー音再生`);
                    }}
                    className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-[#ece8e1] hover:border-amber-300 hover:text-amber-300"
                  >
                    ♪ キルバナー音
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectNonce((n) => n + 1)}
                    className="cursor-pointer border border-[#65e8cb]/60 bg-[#65e8cb]/15 px-3 py-1 text-[11px] font-bold tracking-wider text-[#65e8cb] hover:bg-[#65e8cb] hover:text-[#0f1923]"
                  >
                    INSPECT 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(activeSkin.id)}
                    className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold ${
                      activeFav
                        ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                        : 'border-white/20 bg-white/5 text-[#9fb2c5] hover:text-white'
                    }`}
                  >
                    {activeFav ? '★ FAVORITE' : '☆ お気に入り'}
                  </button>
                </div>
              </div>

              <div className="relative h-72 w-full overflow-hidden sm:h-80">
                <Suspense fallback={<div className="flex h-full items-center justify-center font-mono text-xs text-slate-400">3D ARMORY LOADING...</div>}>
                  <ModelPreview3D
                    mode="weapon"
                    agentId={previewAgentId}
                    weaponId={focusedWeaponId}
                    skinId={activeSkin.id}
                    inspectNonce={inspectNonce}
                    title={`${wCfg.name.toUpperCase()} · ${activeSkin.name}`}
                    subtitle={`BUDDY: ${activeBuddy.name} · ドラッグ回転 / スクロールズーム対応`}
                    polyCountLabel={
                      activeSkin.customMeshOverrides?.[focusedWeaponId]
                        ? `CUSTOM 3D MESH (${activeSkin.customMeshOverrides[focusedWeaponId]}.vmesh)`
                        : `AUTHENTIC S0 3D MESH (${focusedWeaponId}.vmesh)`
                    }
                  />
                </Suspense>
              </div>

              {/* Skin Color Variants (Chromas) — Reflected Live in 3D & In-Game */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold tracking-wider text-[#9fb2c5]">
                    VARIANTS (クロマ):
                  </span>
                  {SKIN_CHROMAS.map((ch) => {
                    const isSelected = activeChromaId === ch.id;
                    const unlocked = prog.unlockedChromaIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => handleSelectChroma(ch.id)}
                        title={
                          unlocked
                            ? `${ch.nameJa}（クリックで装備）`
                            : `${ch.nameJa}（${ch.rpCost} RPで解放）`
                        }
                        className={`flex cursor-pointer items-center gap-1.5 border px-2 py-1 text-[10px] font-bold transition-colors ${
                          isSelected
                            ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-white'
                            : 'border-white/15 bg-[#0a121b] text-[#9fb2c5] hover:border-white/40'
                        }`}
                      >
                        <span
                          className="h-3 w-3 border border-white/40"
                          style={{ backgroundColor: ch.swatchHex }}
                        />
                        <span>{ch.nameJa}</span>
                        {!unlocked && (
                          <span className="font-mono text-[9px] text-amber-300">
                            {ch.rpCost}RP
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Bar for Active Preview Skin */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {!activeUnlocked ? (
                    <button
                      type="button"
                      onClick={() => handleUnlock(activeSkin.id)}
                      className="cursor-pointer bg-amber-400 px-4 py-1.5 text-xs font-black tracking-wider text-[#0f1923] hover:bg-amber-300"
                    >
                      スキンをアンロック
                    </button>
                  ) : equippedSkinId === activeSkin.id ? (
                    <>
                      <span className="border border-[#65e8cb]/60 bg-[#65e8cb]/15 px-3 py-1.5 font-mono text-xs font-bold text-[#65e8cb]">
                        ✓ {wCfg.name.toUpperCase()} に装備中
                      </span>
                      {activeSkin.id !== 'standard' && (
                        <button
                          type="button"
                          onClick={handleUnequipToStandard}
                          className="cursor-pointer border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-bold text-[#9fb2c5] hover:border-white/40 hover:text-white"
                        >
                          装備解除 (標準へ戻す)
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleEquip(activeSkin.id)}
                      className="cursor-pointer bg-[#ff4655] px-4 py-1.5 text-xs font-black tracking-wider text-white hover:bg-[#ff5d6b]"
                    >
                      この武器に装備する
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleEquipAll(activeSkin.id)}
                    className="cursor-pointer border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-bold text-[#ece8e1] hover:border-[#65e8cb] hover:text-[#65e8cb]"
                  >
                    全19武器に一括装備
                  </button>
                </div>

                <span className="font-mono text-xs text-[#65e8cb] tabular-nums">
                  {wCfg.cost === 0 ? 'FREE' : `¤ ${wCfg.cost.toLocaleString()}`}
                </span>
              </div>

              {/* Read-only Weapon Specs */}
              <div className="mt-2.5 grid grid-cols-4 gap-2 text-center font-mono text-xs tabular-nums">
                <div className="bg-[#09111a] p-1.5">
                  <div className="text-[10px] text-[#9fb2c5]">HEAD DMG</div>
                  <div className="font-bold text-[#ff4655]">{wCfg.damageHead}</div>
                </div>
                <div className="bg-[#09111a] p-1.5">
                  <div className="text-[10px] text-[#9fb2c5]">BODY DMG</div>
                  <div className="font-bold text-white">{wCfg.damageBody}</div>
                </div>
                <div className="bg-[#09111a] p-1.5">
                  <div className="text-[10px] text-[#9fb2c5]">FIRE RATE</div>
                  <div className="font-bold text-[#65e8cb]">
                    {wCfg.rpm > 0 ? `${(wCfg.rpm / 60).toFixed(1)}/s` : 'MELEE'}
                  </div>
                </div>
                <div className="bg-[#09111a] p-1.5">
                  <div className="text-[10px] text-[#9fb2c5]">MAG / RES</div>
                  <div className="font-bold text-white">
                    {wCfg.magSize > 0 ? `${wCfg.magSize} / ${wCfg.reserveAmmo}` : '--'}
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 cols: 9 Skin Themes */}
            <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-4 lg:col-span-5">
              <div>
                <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-valorant text-2xl font-bold tracking-wider text-white">
                    SKINS ({unlockedSkinCount}/{WEAPON_SKIN_THEMES.length} OWNED)
                  </span>
                  <span className="text-[11px] text-[#65e8cb]">クリックで3Dプレビュー</span>
                </div>

                <div className="max-h-[410px] space-y-1.5 overflow-y-auto pr-1">
                  {WEAPON_SKIN_THEMES.map((skin) => {
                    const isEquipped = equippedSkinId === skin.id;
                    const isSelected = activeSkin.id === skin.id;
                    const unlocked = isSkinUnlocked(skin.id);
                    const fav = isSkinFavorite(focusedWeaponId, skin.id);
                    const customMesh = skin.customMeshOverrides?.[focusedWeaponId];
                    return (
                      <div
                        key={skin.id}
                        onClick={() => setPreviewSkinOverride(skin.id)}
                        className={`flex cursor-pointer items-center justify-between gap-2 border px-3 py-2 transition-colors ${
                          isSelected
                            ? 'border-[#65e8cb] bg-[#162a38]'
                            : 'border-white/10 bg-[#0a121b] hover:border-white/35'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0"
                              style={{ backgroundColor: skin.rarityColor }}
                            />
                            <span className="truncate text-xs font-bold text-[#ece8e1]">
                              {skin.jpName}
                            </span>
                            {fav && <span className="text-[11px] text-amber-300">★</span>}
                            {customMesh && (
                              <span className="bg-[#ff4655] px-1 py-0.5 text-[9px] font-bold text-white">
                                3D専用形状
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-[10px] text-[#9fb2c5]">
                            {skin.name} · {skin.rarity} · {unlocked ? '所有済み' : '未解放'}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleFavorite(skin.id);
                            }}
                            title="お気に入り切替"
                            className={`cursor-pointer px-1.5 py-0.5 text-xs ${
                              fav ? 'text-amber-300' : 'text-white/30 hover:text-white/70'
                            }`}
                          >
                            ★
                          </button>
                          {!unlocked ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUnlock(skin.id);
                              }}
                              className="cursor-pointer border border-amber-400/60 bg-amber-400/15 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-amber-400 hover:text-[#0f1923]"
                            >
                              解放
                            </button>
                          ) : isEquipped ? (
                            <span className="font-mono text-[10px] font-bold text-[#65e8cb]">
                              EQUIPPED
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEquip(skin.id);
                              }}
                              className="cursor-pointer border border-white/20 bg-white/10 px-2 py-1 text-[10px] font-bold text-white hover:border-[#ff4655] hover:bg-[#ff4655]"
                            >
                              装備
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 border-t border-white/10 pt-2 text-[11px] text-[#9fb2c5]">
                スキン・クロマ・バディは自動保存され、試合中の1人称武器モデルとバイメニュー [B] へ即時反映されます。
              </div>
            </div>
          </div>

          {/* Bottom Weapon Grid */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs text-[#9fb2c5]">
              <span>
                武器一覧 ({filteredWeapons.length} / {ALL_WEAPON_IDS.length})
              </span>
              <span className="font-mono text-[11px] text-[#65e8cb]">
                試合中 [Y] 武器鑑賞 · [T] スプレー使用
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:grid-cols-10">
              {filteredWeapons.map((wId) => {
                const w = WEAPONS[wId];
                const isFocused = focusedWeaponId === wId;
                const eqSkinId = getWeaponSkinId(wId);
                const eqSkin = WEAPON_SKIN_THEMES.find((s) => s.id === eqSkinId);
                return (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => handleSelectWeapon(wId)}
                    className={`flex cursor-pointer flex-col items-center justify-between border p-1.5 text-center transition-colors ${
                      isFocused
                        ? 'border-[#65e8cb] bg-[#182e3d]'
                        : 'border-white/15 bg-[#0f1923] hover:border-white/40'
                    }`}
                  >
                    <WeaponSilhouetteSvg
                      weaponId={wId}
                      className="my-1 h-5 w-auto max-w-[78px] text-[#ece8e1]"
                    />
                    <div className="w-full truncate font-display text-[11px] font-bold uppercase text-[#ece8e1]">
                      {w.name}
                    </div>
                    <div
                      className="w-full truncate text-[9px] font-bold"
                      style={{ color: eqSkin?.rarityColor || '#65e8cb' }}
                    >
                      {eqSkinId === 'standard'
                        ? 'S0 純正'
                        : eqSkin?.name.split(' ')[0].toUpperCase()}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* === TAB 2: PLAYER CARDS === */}
      {subTab === 'cards' && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {PLAYER_CARDS.map((card) => {
            const owned = prog.unlockedCardIds.includes(card.id) || card.vpCost === 0;
            const equipped = prog.equippedCardId === card.id;
            const isFav = prog.favoriteCardIds?.includes(card.id);
            return (
              <div
                key={card.id}
                className={`flex flex-col justify-between border p-3 transition-colors ${
                  equipped ? 'border-[#18e6b8] bg-[#11282d]' : 'border-white/15 bg-[#0e1722]'
                }`}
              >
                <div
                  className="val-card-tip relative mb-3 flex h-56 flex-col items-center justify-center overflow-hidden border border-white/15 p-4 text-center"
                  style={{
                    background: `linear-gradient(160deg, ${card.accentFrom} 0%, ${card.accentTo} 100%)`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setProg(toggleFavoriteItem('card', card.id))}
                    className={`absolute top-2 right-2 cursor-pointer text-sm ${
                      isFav ? 'text-amber-300' : 'text-white/30 hover:text-white/75'
                    }`}
                    title="お気に入り切替"
                  >
                    ★
                  </button>
                  <div className="h-16 w-16 rotate-45 border-2 border-white/30 bg-white/5" />
                  <div className="mt-6 font-valorant text-lg font-bold tracking-[0.14em] text-white">
                    {card.name}
                  </div>
                  <div className="font-mono text-[9px] tracking-[0.2em] text-white/65">
                    {card.subtitle}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">{card.nameJa}</span>
                  <span className="font-mono text-[9px] text-[#9fb2c5]">
                    {owned ? '所有済み' : `${card.vpCost} VP`}
                  </span>
                </div>
                <div className="mt-2">
                  {equipped ? (
                    <div className="border border-[#18e6b8]/60 bg-[#18e6b8]/15 py-1.5 text-center font-mono text-[10px] font-bold text-[#18e6b8]">
                      EQUIPPED
                    </div>
                  ) : owned ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateProg(
                          (d) => {
                            d.equippedCardId = card.id;
                          },
                          `プレイヤーカード「${card.nameJa}」を装備しました`
                        )
                      }
                      className="w-full cursor-pointer bg-[#ff4655] py-1.5 text-xs font-bold text-white hover:bg-[#ff5f6d]"
                    >
                      装備する
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (prog.vp < card.vpCost) {
                          flashNotice(`VPが不足しています（必要: ${card.vpCost} VP）`);
                          return;
                        }
                        updateProg(
                          (d) => {
                            d.vp -= card.vpCost;
                            d.unlockedCardIds = [...d.unlockedCardIds, card.id];
                            d.equippedCardId = card.id;
                          },
                          `「${card.nameJa}」を解放して装備しました`
                        );
                      }}
                      className="w-full cursor-pointer border border-amber-400/60 bg-amber-400/15 py-1.5 font-mono text-[11px] font-bold text-amber-300 hover:bg-amber-400 hover:text-[#0f1923]"
                    >
                      解放 ({card.vpCost} VP)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* === TAB 3: PLAYER TITLES === */}
      {subTab === 'titles' && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {PLAYER_TITLES.map((t) => {
            const owned = prog.unlockedTitleIds.includes(t.id);
            const equipped = prog.equippedTitleId === t.id;
            const isFav = prog.favoriteTitleIds?.includes(t.id);
            return (
              <div
                key={t.id}
                className={`flex items-center justify-between border p-4 ${
                  equipped ? 'border-[#18e6b8] bg-[#10262b]' : 'border-white/15 bg-[#0e1722]'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-valorant text-2xl font-bold tracking-[0.16em] text-white">
                      {t.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => setProg(toggleFavoriteItem('title', t.id))}
                      className={`cursor-pointer text-xs ${
                        isFav ? 'text-amber-300' : 'text-white/30 hover:text-white/75'
                      }`}
                    >
                      ★
                    </button>
                  </div>
                  <div className="font-mono text-[10px] text-[#9fb2c5]">
                    {t.source} · {owned ? '解放済み' : '未解放'}
                  </div>
                </div>
                {equipped ? (
                  <span className="font-mono text-xs font-bold text-[#18e6b8]">EQUIPPED</span>
                ) : owned ? (
                  <button
                    type="button"
                    onClick={() =>
                      updateProg(
                        (d) => {
                          d.equippedTitleId = t.id;
                        },
                        `称号「${t.text}」を装備しました`
                      )
                    }
                    className="cursor-pointer bg-[#ff4655] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#ff5f6d]"
                  >
                    装備
                  </button>
                ) : (
                  <span className="font-mono text-[10px] text-white/40">LOCKED</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* === TAB 4: SPRAYS === */}
      {subTab === 'sprays' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {SPRAYS_CATALOG.map((sp) => {
            const owned = prog.unlockedSprayIds.includes(sp.id);
            const equipped = prog.equippedSprayId === sp.id;
            const isFav = prog.favoriteSprayIds?.includes(sp.id);
            return (
              <div
                key={sp.id}
                className={`relative flex flex-col justify-between border p-4 text-center ${
                  equipped ? 'border-[#18e6b8] bg-[#10262b]' : 'border-white/15 bg-[#0e1722]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setProg(toggleFavoriteItem('spray', sp.id))}
                  className={`absolute top-2.5 right-2.5 cursor-pointer text-sm ${
                    isFav ? 'text-amber-300' : 'text-white/30 hover:text-white/75'
                  }`}
                >
                  ★
                </button>
                <div className="my-4 flex flex-col items-center">
                  <div
                    className="flex h-24 w-24 items-center justify-center border-2 bg-[#09111a]"
                    style={{ borderColor: sp.color }}
                  >
                    <span
                      className="font-valorant text-4xl font-bold tracking-wider"
                      style={{ color: sp.color }}
                    >
                      {sp.glyph}
                    </span>
                  </div>
                  <div className="mt-3 font-valorant text-xl font-bold text-white">{sp.name}</div>
                  <div className="text-[11px] text-[#9fb2c5]">{sp.nameJa}</div>
                </div>
                {equipped ? (
                  <div className="border border-[#18e6b8]/60 bg-[#18e6b8]/15 py-1.5 font-mono text-[10px] font-bold text-[#18e6b8]">
                    EQUIPPED ([T])
                  </div>
                ) : owned ? (
                  <button
                    type="button"
                    onClick={() =>
                      updateProg(
                        (d) => {
                          d.equippedSprayId = sp.id;
                        },
                        `スプレー「${sp.nameJa}」を装備しました（試合中 [T] で使用可能）`
                      )
                    }
                    className="w-full cursor-pointer bg-[#ff4655] py-1.5 text-xs font-bold text-white hover:bg-[#ff5f6d]"
                  >
                    装備する
                  </button>
                ) : (
                  <div className="py-1.5 font-mono text-[10px] text-white/40">バトルパス報酬</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* === TAB 5: GUN BUDDIES === */}
      {subTab === 'buddies' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border border-white/12 bg-[#0e1722] px-4 py-2.5 text-xs">
            <span>
              対象武器: <strong className="text-[#18e6b8]">{wCfg.name.toUpperCase()}</strong>
            </span>
            <span className="text-[#9fb2c5]">
              ガンバディは各武器または全武器へ一括装着できます
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {GUN_BUDDIES.map((b) => {
              const owned = prog.unlockedBuddyIds.includes(b.id);
              const equipped = activeBuddyId === b.id;
              const isFav = prog.favoriteBuddyIds?.includes(b.id);
              return (
                <div
                  key={b.id}
                  className={`relative flex flex-col justify-between border p-4 text-center ${
                    equipped ? 'border-[#18e6b8] bg-[#10262b]' : 'border-white/15 bg-[#0e1722]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setProg(toggleFavoriteItem('buddy', b.id))}
                    className={`absolute top-2.5 right-2.5 cursor-pointer text-sm ${
                      isFav ? 'text-amber-300' : 'text-white/30 hover:text-white/75'
                    }`}
                  >
                    ★
                  </button>
                  <div className="my-4 flex flex-col items-center">
                    <div
                      className="flex h-16 w-16 rotate-45 items-center justify-center border-2"
                      style={{
                        borderColor: b.color,
                        backgroundColor: `${b.color}22`,
                      }}
                    >
                      <span
                        className="-rotate-45 font-valorant text-sm font-bold"
                        style={{ color: b.accent }}
                      >
                        {b.shape.toUpperCase().slice(0, 3)}
                      </span>
                    </div>
                    <div className="mt-4 font-valorant text-lg font-bold text-white">{b.name}</div>
                    <div className="text-[11px] text-[#9fb2c5]">{b.nameJa}</div>
                    <div className="mt-1 font-mono text-[9px] text-white/45">{b.source}</div>
                  </div>
                  {equipped ? (
                    <div className="border border-[#18e6b8]/60 bg-[#18e6b8]/15 py-1.5 font-mono text-[10px] font-bold text-[#18e6b8]">
                      EQUIPPED
                    </div>
                  ) : owned ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateProg(
                          (d) => {
                            d.equippedBuddyByWeapon = {
                              ...d.equippedBuddyByWeapon,
                              [focusedWeaponId]: b.id,
                              '*': b.id,
                            };
                          },
                          `ガンバディ「${b.nameJa}」を装着しました`
                        )
                      }
                      className="w-full cursor-pointer bg-[#ff4655] py-1.5 text-xs font-bold text-white hover:bg-[#ff5f6d]"
                    >
                      装着する
                    </button>
                  ) : (
                    <div className="py-1.5 font-mono text-[10px] text-white/40">LOCKED</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
