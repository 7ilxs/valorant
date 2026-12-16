import React, { lazy, Suspense, useMemo, useState } from 'react';
import { AGENTS, WEAPONS } from '../game/constants';
import {
  DEFAULT_PLAYER_CARD_ID,
  equipPlayerCard,
  getPlayerCardById,
  getRankInfoFromRr,
  GUN_BUDDIES,
  loadProgressionState,
  PLAYER_CARDS,
  PLAYER_TITLES,
  ProgressionState,
  saveProgressionState,
  setSprayWheelSlot,
  setWeaponChromaId,
  SKIN_CHROMAS,
  SPRAYS_CATALOG,
  toggleFavoriteItem,
  unlockChroma,
} from '../game/progressionStore';
import type { AgentId, WeaponId } from '../game/types';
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
import { OfficialWeaponIcon, PlayerCardBannerArt, RankBadgeIcon } from './ValorantArt';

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
  const [focusedWeaponId, setFocusedWeaponId] = useState<WeaponId>('vandal');
  const [weaponInspectorOpen, setWeaponInspectorOpen] = useState<boolean>(false);
  const [cosmeticModal, setCosmeticModal] = useState<'cards' | 'titles' | 'sprays' | 'buddies' | null>(
    null
  );
  const [bannerCategoryFilter, setBannerCategoryFilter] = useState<'all' | 'default' | 'agent' | 'collection'>('all');
  const [bannerRoleFilter, setBannerRoleFilter] = useState<'ALL' | 'Duelist' | 'Initiator' | 'Controller' | 'Sentinel'>('ALL');
  const [activeSpraySlot, setActiveSpraySlot] = useState<number>(0);
  const [previewSkinOverride, setPreviewSkinOverride] = useState<string | null>(null);
  const [inspectNonce, setInspectNonce] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const [notice, setNotice] = useState<string | null>(null);

  void refreshTick;

  const wCfg = WEAPONS[focusedWeaponId] || WEAPONS.vandal;
  const equippedSkinId = getWeaponSkinId(focusedWeaponId);
  const activePreviewSkinId = previewSkinOverride || equippedSkinId;
  const activeSkin =
    WEAPON_SKIN_THEMES.find((s) => s.id === activePreviewSkinId) || WEAPON_SKIN_THEMES[0];
  const activeUnlocked = isSkinUnlocked(activeSkin.id);
  const activeFav = isSkinFavorite(focusedWeaponId, activeSkin.id);
  const activeChromaId =
    prog.equippedChromaByWeapon[focusedWeaponId] ||
    prog.equippedChromaByWeapon['*'] ||
    'base';
  const activeBuddyId =
    prog.equippedBuddyByWeapon[focusedWeaponId] ||
    prog.equippedBuddyByWeapon['*'] ||
    'buddy_none';
  const activeBuddy = GUN_BUDDIES.find((b) => b.id === activeBuddyId) || GUN_BUDDIES[0];
  const equippedCard = getPlayerCardById(prog.equippedCardId);
  const equippedTitle =
    PLAYER_TITLES.find((t) => t.id === prog.equippedTitleId) || PLAYER_TITLES[0];
  const rankInfo = getRankInfoFromRr(prog.totalRr, prog.isRankedPlaced);

  const filteredBannerCards = useMemo(() => {
    return PLAYER_CARDS.filter((card) => {
      if (bannerCategoryFilter !== 'all' && card.category !== bannerCategoryFilter) return false;
      if (bannerRoleFilter !== 'ALL') {
        if (card.category !== 'agent' || !card.agentId) return false;
        const ag = AGENTS[card.agentId];
        if (!ag || ag.role !== bannerRoleFilter) return false;
      }
      return true;
    });
  }, [bannerCategoryFilter, bannerRoleFilter]);
  const wheelIds = prog.equippedSprayWheel || [
    'spray_gg',
    'spray_clutch',
    'spray_one_tap',
    'spray_heart',
  ];

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 2800);
  };

  const openWeaponInspector = (wId: WeaponId) => {
    playUiSound('click');
    setFocusedWeaponId(wId);
    setPreviewSkinOverride(null);
    setWeaponInspectorOpen(true);
  };

  const handleEquip = (skinId: string) => {
    playUiSound('confirm');
    if (!isSkinUnlocked(skinId)) unlockSkin(skinId);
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
    if (!isSkinUnlocked(skinId)) unlockSkin(skinId);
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
    flashNotice(`${wCfg.name.toUpperCase()} のクロマを「${ch?.nameJa || chromaId}」へ変更`);
  };

  const updateProg = (mutate: (draft: ProgressionState) => void, msg: string) => {
    const next = loadProgressionState();
    mutate(next);
    saveProgressionState(next);
    setProg(next);
    flashNotice(msg);
  };

  const renderWeaponCard = (wId: WeaponId) => {
    const cfg = WEAPONS[wId];
    const eqSkinId = getWeaponSkinId(wId);
    const eqSkin = WEAPON_SKIN_THEMES.find((s) => s.id === eqSkinId) || WEAPON_SKIN_THEMES[0];
    return (
      <button
        key={wId}
        type="button"
        onClick={() => openWeaponInspector(wId)}
        className="group relative flex h-[78px] w-full cursor-pointer flex-col justify-between border border-white/15 bg-[#121e2b]/82 px-3 py-2 text-left transition-all hover:border-[#18e6b8] hover:bg-[#19293a]"
      >
        <div className="flex flex-1 items-center justify-center overflow-hidden">
          <OfficialWeaponIcon
            weaponId={wId}
            variant="display"
            invertToWhite
            className="max-h-[42px] w-auto max-w-[165px] text-[#ece8e1] opacity-90 transition-transform duration-200 group-hover:scale-105"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#cbd5e1] group-hover:text-white">
            {cfg.nameJa}
          </span>
          <span
            className="truncate font-mono text-[9px] font-bold"
            style={{ color: eqSkinId === 'standard' ? '#64748b' : eqSkin.rarityColor }}
          >
            {eqSkinId === 'standard' ? '純正' : eqSkin.jpName}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-3 overflow-y-auto px-5 py-4 text-[#ece8e1] rp-screen-enter">
      {/* Subtle Top Utility Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openWeaponInspector(focusedWeaponId)}
            className="cursor-pointer border border-[#18e6b8]/50 bg-[#18e6b8]/12 px-3 py-1 text-[11px] font-bold text-[#18e6b8] hover:bg-[#18e6b8] hover:text-[#0f1923]"
          >
            3Dスキン検査 ({WEAPONS[focusedWeaponId].nameJa})
          </button>
          <button
            type="button"
            onClick={() => setCosmeticModal('cards')}
            className="cursor-pointer border border-[#ff4655]/55 bg-[#ff4655]/14 px-3 py-1 text-[11px] font-bold text-[#ff9aa3] hover:bg-[#ff4655] hover:text-white"
          >
            バナー / プレイヤーカード変更
          </button>
          <button
            type="button"
            onClick={() => setCosmeticModal('titles')}
            className="cursor-pointer border border-white/15 bg-[#111c28] px-3 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-white/40 hover:text-white"
          >
            称号
          </button>
          <button
            type="button"
            onClick={() => setCosmeticModal('sprays')}
            className="cursor-pointer border border-white/15 bg-[#111c28] px-3 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-white/40 hover:text-white"
          >
            スプレーホイール [T]
          </button>
          <button
            type="button"
            onClick={() => setCosmeticModal('buddies')}
            className="cursor-pointer border border-white/15 bg-[#111c28] px-3 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-white/40 hover:text-white"
          >
            ガンバディ
          </button>
        </div>
        <div className="text-[11px] text-[#8ea3b8]">
          各武器をクリックすると3Dメッシュ・9スキン・5クロマ・効果音を編集できます
        </div>
      </div>

      {notice && (
        <div className="border border-[#18e6b8]/60 bg-[#0d2229] px-4 py-1.5 text-xs font-bold text-[#18e6b8]">
          {notice}
        </div>
      )}

      {/* EXACT 5-COLUMN ARMORY GRID (Matching Screenshot 5) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
        {/* COL 1: サイドアーム (5) */}
        <div className="space-y-2">
          <h3 className="text-center text-sm font-bold tracking-wider text-white">サイドアーム</h3>
          <div className="space-y-2">
            {(['classic', 'shorty', 'frenzy', 'ghost', 'sheriff'] as WeaponId[]).map(
              renderWeaponCard
            )}
          </div>
        </div>

        {/* COL 2: サブマシンガン (2) + ショットガン (2) + 近接武器 (1) */}
        <div className="space-y-2">
          <h3 className="text-center text-sm font-bold tracking-wider text-white">サブマシンガン</h3>
          <div className="space-y-2">
            {(['stinger', 'spectre'] as WeaponId[]).map(renderWeaponCard)}
          </div>
          <h3 className="pt-2 text-center text-sm font-bold tracking-wider text-white">
            ショットガン
          </h3>
          <div className="space-y-2">
            {(['bucky', 'judge'] as WeaponId[]).map(renderWeaponCard)}
          </div>
          <h3 className="pt-2 text-center text-sm font-bold tracking-wider text-white">近接武器</h3>
          <div className="space-y-2">{renderWeaponCard('knife')}</div>
        </div>

        {/* COL 3: ライフル (4) */}
        <div className="space-y-2">
          <h3 className="text-center text-sm font-bold tracking-wider text-white">ライフル</h3>
          <div className="space-y-2">
            {(['bulldog', 'guardian', 'phantom', 'vandal'] as WeaponId[]).map(renderWeaponCard)}
          </div>
        </div>

        {/* COL 4: スナイパー (3) + マシンガン (2) */}
        <div className="space-y-2">
          <h3 className="text-center text-sm font-bold tracking-wider text-white">スナイパー</h3>
          <div className="space-y-2">
            {(['marshal', 'outlaw', 'operator'] as WeaponId[]).map(renderWeaponCard)}
          </div>
          <h3 className="pt-2 text-center text-sm font-bold tracking-wider text-white">マシンガン</h3>
          <div className="space-y-2">
            {(['ares', 'odin'] as WeaponId[]).map(renderWeaponCard)}
          </div>
        </div>

        {/* COL 5: バナー / プレイヤーカード + エクスプレッション (4-Slot Spray Wheel) */}
        <div className="flex flex-col items-center justify-between gap-4">
          <div className="flex w-full flex-col items-center">
            <h3 className="mb-2 text-center text-sm font-bold tracking-wider text-white">
              バナー / プレイヤーカード
            </h3>
            <button
              type="button"
              onClick={() => setCosmeticModal('cards')}
              className="group val-banner-pointed relative flex h-[286px] w-[158px] cursor-pointer flex-col items-center justify-between overflow-hidden border border-white/25 p-3 transition-all hover:border-[#18e6b8]"
            >
              <PlayerCardBannerArt card={equippedCard} variant="tall" />
              <div className="relative z-10 rounded-full border border-white/40 bg-[#0d1824]/90 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white">
                {prog.level}
              </div>
              <div className="relative z-10 mt-auto flex w-full flex-col items-center bg-gradient-to-t from-[#081018]/92 via-[#081018]/75 to-transparent px-1 pb-2 pt-6">
                <RankBadgeIcon
                  imageUrl={rankInfo.tier.imageUrl}
                  alt={rankInfo.tier.nameJa}
                  className="h-9 w-9 drop-shadow-[0_4px_12px_rgba(0,0,0,0.75)]"
                />
                <div className="mt-1 truncate font-valorant text-sm font-bold tracking-wider text-white">
                  {equippedCard.nameJa}
                </div>
                <div className="font-mono text-[10px] text-[#18e6b8]">
                  [{equippedTitle.text}]
                </div>
                <div className="mt-1 text-[10px] font-bold text-white/80 group-hover:text-[#18e6b8]">
                  クリックでバナー変更
                </div>
              </div>
            </button>
          </div>

          {/* エクスプレッション Radial 4-Slot Spray Wheel */}
          <div className="flex flex-col items-center">
            <h3 className="mb-2 text-center text-sm font-bold tracking-wider text-white">
              エクスプレッション
            </h3>
            <div className="relative flex h-36 w-36 items-center justify-center rounded-full border border-white/20 bg-[#101c28]/85 shadow-inner">
              <div className="pointer-events-none h-8 w-8 rounded-full border border-white/25 bg-[#09121b]" />
              {[
                { idx: 0, pos: 'top-2 left-1/2 -translate-x-1/2' },
                { idx: 1, pos: 'right-2 top-1/2 -translate-y-1/2' },
                { idx: 2, pos: 'bottom-2 left-1/2 -translate-x-1/2' },
                { idx: 3, pos: 'left-2 top-1/2 -translate-y-1/2' },
              ].map((slot) => {
                const spId = wheelIds[slot.idx] || prog.equippedSprayId;
                const sp = SPRAYS_CATALOG.find((s) => s.id === spId) || SPRAYS_CATALOG[0];
                return (
                  <button
                    key={slot.idx}
                    type="button"
                    onClick={() => {
                      setActiveSpraySlot(slot.idx);
                      setCosmeticModal('sprays');
                    }}
                    title={`スロット ${slot.idx + 1}: ${sp.nameJa}`}
                    className={`absolute ${slot.pos} flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-[#182534] font-valorant text-sm font-bold transition-transform hover:scale-110 hover:border-[#18e6b8]`}
                    style={{ color: sp.color }}
                  >
                    {sp.glyph}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* WEAPON 3D INSPECTOR & SKINS/CHROMAS/BUDDIES MODAL */}
      {weaponInspectorOpen && (
        <div className="fixed inset-0 z-[72] flex items-center justify-center bg-[#060b12]/90 p-4">
          <div className="max-h-[92vh] w-full max-w-6xl overflow-y-auto border border-white/20 bg-[#0d1622] p-5 shadow-2xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-valorant text-3xl font-bold text-white">
                  {wCfg.name.toUpperCase()} ({wCfg.nameJa})
                </span>
                <span
                  className="border px-2 py-0.5 text-[10px] font-bold"
                  style={{ borderColor: activeSkin.rarityColor, color: activeSkin.rarityColor }}
                >
                  {activeSkin.rarity} · {activeSkin.jpName}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playSkinPreviewEffect('fire');
                    flashNotice(`${activeSkin.jpName} — 射撃サウンド再生`);
                  }}
                  className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  ♪ 射撃音
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSkinPreviewEffect('reload');
                    setInspectNonce((n) => n + 1);
                  }}
                  className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  ♪ リロード
                </button>
                <button
                  type="button"
                  onClick={() => playSkinPreviewEffect('killBanner')}
                  className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  ♪ キルバナー
                </button>
                <button
                  type="button"
                  onClick={() => setWeaponInspectorOpen(false)}
                  className="cursor-pointer bg-[#ff4655] px-4 py-1 text-xs font-bold text-white"
                >
                  閉じる
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <div className="h-72 w-full border border-white/10 bg-[#081018]">
                  <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-[#18e6b8]">3D PREVIEW LOADING...</div>}>
                    <ModelPreview3D
                      mode="weapon"
                      agentId={previewAgentId}
                      weaponId={focusedWeaponId}
                      skinId={activeSkin.id}
                      inspectNonce={inspectNonce}
                      title={`${wCfg.name.toUpperCase()} · ${activeSkin.name}`}
                      subtitle={`BUDDY: ${activeBuddy.name} · ドラッグで回転 / ズーム`}
                    />
                  </Suspense>
                </div>

                {/* 5 Chromas */}
                <div className="flex flex-wrap items-center gap-2 border border-white/12 bg-[#0a121c] p-2.5">
                  <span className="font-mono text-[10px] font-bold text-[#9fb2c5]">クロマ:</span>
                  {SKIN_CHROMAS.map((ch) => {
                    const isSelected = activeChromaId === ch.id;
                    const unlocked = prog.unlockedChromaIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => handleSelectChroma(ch.id)}
                        className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-1 text-[10px] font-bold ${
                          isSelected ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-white' : 'border-white/15 bg-[#121e2b] text-[#9fb2c5]'
                        }`}
                      >
                        <span className="h-3 w-3 border border-white/40" style={{ backgroundColor: ch.swatchHex }} />
                        <span>{ch.nameJa}</span>
                        {!unlocked && <span className="text-amber-300">{ch.rpCost}RP</span>}
                      </button>
                    );
                  })}
                </div>

                {/* Equip / Unlock Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {!activeUnlocked ? (
                      <button
                        type="button"
                        onClick={() => handleUnlock(activeSkin.id)}
                        className="cursor-pointer bg-amber-400 px-4 py-1.5 text-xs font-black text-[#0f1923]"
                      >
                        スキンをアンロック
                      </button>
                    ) : equippedSkinId === activeSkin.id ? (
                      <>
                        <span className="border border-[#18e6b8]/60 bg-[#18e6b8]/15 px-3 py-1.5 font-mono text-xs font-bold text-[#18e6b8]">
                          ✓ 装備中
                        </span>
                        {activeSkin.id !== 'standard' && (
                          <button
                            type="button"
                            onClick={handleUnequipToStandard}
                            className="cursor-pointer border border-white/20 px-3 py-1.5 text-xs text-[#9fb2c5]"
                          >
                            標準へ戻す
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleEquip(activeSkin.id)}
                        className="cursor-pointer bg-[#ff4655] px-4 py-1.5 text-xs font-black text-white"
                      >
                        この武器に装備する
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleEquipAll(activeSkin.id)}
                      className="cursor-pointer border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-bold text-white hover:border-[#18e6b8]"
                    >
                      全19武器に一括装備
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(activeSkin.id)}
                      className={`cursor-pointer border px-2.5 py-1.5 text-xs font-bold ${
                        activeFav ? 'border-amber-400 text-amber-300' : 'border-white/20 text-[#9fb2c5]'
                      }`}
                    >
                      {activeFav ? '★' : '☆'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCosmeticModal('buddies')}
                    className="cursor-pointer border border-white/20 px-3 py-1 text-[11px] font-bold text-[#18e6b8]"
                  >
                    バディ変更: {activeBuddy.nameJa}
                  </button>
                </div>
              </div>

              {/* Right: 9 Skins List */}
              <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-1 lg:col-span-5">
                {WEAPON_SKIN_THEMES.map((skin) => {
                  const isEquipped = equippedSkinId === skin.id;
                  const isSelected = activeSkin.id === skin.id;
                  const unlocked = isSkinUnlocked(skin.id);
                  return (
                    <div
                      key={skin.id}
                      onClick={() => setPreviewSkinOverride(skin.id)}
                      className={`flex cursor-pointer items-center justify-between border px-3 py-2 ${
                        isSelected ? 'border-[#18e6b8] bg-[#162a38]' : 'border-white/12 bg-[#0a121b]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5" style={{ backgroundColor: skin.rarityColor }} />
                          <span className="truncate text-xs font-bold text-white">{skin.jpName}</span>
                        </div>
                        <div className="text-[10px] text-[#9fb2c5]">
                          {skin.name} · {unlocked ? '所有済' : '未解放'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!unlocked) handleUnlock(skin.id);
                          else handleEquip(skin.id);
                        }}
                        className={`cursor-pointer px-2.5 py-1 text-[10px] font-bold ${
                          isEquipped
                            ? 'text-[#18e6b8]'
                            : !unlocked
                            ? 'bg-amber-400 text-[#0f1923]'
                            : 'bg-white/10 text-white hover:bg-[#ff4655]'
                        }`}
                      >
                        {isEquipped ? 'EQUIPPED' : !unlocked ? '解放' : '装備'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COSMETIC PICKER MODAL (Player Cards / Titles / 4-Slot Spray Wheel / Buddies) */}
      {cosmeticModal && (
        <div className="fixed inset-0 z-[74] flex items-center justify-center bg-[#060b12]/90 p-4">
          <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto border border-white/20 bg-[#0d1622] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/12 pb-3">
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: 'cards', label: 'バナー / プレイヤーカード' },
                    { id: 'titles', label: '称号' },
                    { id: 'sprays', label: `スプレー (スロット ${activeSpraySlot + 1})` },
                    { id: 'buddies', label: 'ガンバディ' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCosmeticModal(t.id)}
                    className={`cursor-pointer border px-3 py-1 text-xs font-bold ${
                      cosmeticModal === t.id
                        ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-[#18e6b8]'
                        : 'border-white/15 bg-[#121e2b] text-[#9fb2c5]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setCosmeticModal(null)}
                className="cursor-pointer bg-[#ff4655] px-4 py-1 text-xs font-bold text-white"
              >
                閉じる
              </button>
            </div>

            {cosmeticModal === 'cards' && (
              <div className="space-y-4">
                {/* Active Banner Live Preview & Category/Role Filters */}
                <div className="flex flex-col gap-4 border border-white/12 bg-[#09121b] p-4 sm:flex-row sm:items-center">
                  <div className="val-banner-pointed relative mx-auto flex h-[196px] w-[112px] shrink-0 flex-col items-center justify-end overflow-hidden border border-[#18e6b8]/65 shadow-xl sm:mx-0">
                    <PlayerCardBannerArt card={equippedCard} variant="tall" />
                    <div className="relative z-10 w-full bg-gradient-to-t from-[#081018] via-[#081018]/85 to-transparent px-1.5 pb-4 pt-5 text-center">
                      <div className="truncate text-[10px] font-bold text-white">
                        {equippedCard.nameJa}
                      </div>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-[#18e6b8]">
                          EQUIPPED BANNER · 現在のバナー
                        </div>
                        <div className="text-lg font-black text-white">
                          {equippedCard.nameJa}
                          <span className="ml-2 font-mono text-xs font-normal text-[#8ea3b8]">
                            {equippedCard.subtitle}
                          </span>
                        </div>
                      </div>
                      {prog.equippedCardId !== DEFAULT_PLAYER_CARD_ID && (
                        <button
                          type="button"
                          onClick={() => {
                            playUiSound('confirm');
                            const next = equipPlayerCard(DEFAULT_PLAYER_CARD_ID);
                            setProg(next);
                            flashNotice('バナーを「VALORANT デフォルト」に戻しました');
                          }}
                          className="cursor-pointer border border-[#ff4655]/60 bg-[#ff4655]/15 px-3 py-1 text-[11px] font-bold text-[#ff9aa3] hover:bg-[#ff4655] hover:text-white"
                        >
                          VALORANTデフォルトに戻す
                        </button>
                      )}
                    </div>

                    {/* Category Filter Tabs */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'all', label: `すべて (${PLAYER_CARDS.length})` },
                          { id: 'default', label: 'デフォルト' },
                          { id: 'agent', label: 'キャラクター別バナー' },
                          { id: 'collection', label: 'コレクション' },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            playUiSound('click');
                            setBannerCategoryFilter(cat.id);
                            if (cat.id !== 'agent' && cat.id !== 'all') {
                              setBannerRoleFilter('ALL');
                            }
                          }}
                          className={`cursor-pointer border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            bannerCategoryFilter === cat.id
                              ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-[#18e6b8]'
                              : 'border-white/15 bg-[#121e2b] text-[#9fb2c5] hover:text-white'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    {/* Role Filter (visible for All or Agent banners) */}
                    {(bannerCategoryFilter === 'all' || bannerCategoryFilter === 'agent') && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-[#8ea3b8]">ロール:</span>
                        {(
                          [
                            { id: 'ALL', label: '全ロール' },
                            { id: 'Duelist', label: 'デュエリスト' },
                            { id: 'Initiator', label: 'イニシエーター' },
                            { id: 'Controller', label: 'コントローラー' },
                            { id: 'Sentinel', label: 'センチネル' },
                          ] as const
                        ).map((role) => (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() => {
                              playUiSound('click');
                              setBannerRoleFilter(role.id);
                            }}
                            className={`cursor-pointer border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                              bannerRoleFilter === role.id
                                ? 'border-[#ff4655] bg-[#ff4655]/20 text-white'
                                : 'border-white/12 bg-[#101a26] text-[#9fb2c5] hover:text-white'
                            }`}
                          >
                            {role.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Banner Grid */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {filteredBannerCards.map((card) => {
                    const owned = prog.unlockedCardIds.includes(card.id) || card.vpCost === 0;
                    const equipped = prog.equippedCardId === card.id;
                    const isFav = prog.favoriteCardIds?.includes(card.id);
                    return (
                      <div
                        key={card.id}
                        className={`flex flex-col justify-between border p-2 transition-colors ${
                          equipped
                            ? 'border-[#18e6b8] bg-[#11282d] shadow-[0_0_0_1px_rgba(24,230,184,0.35)]'
                            : 'border-white/15 bg-[#0e1722] hover:border-white/35'
                        }`}
                      >
                        <div className="relative mb-2 flex h-44 flex-col items-center justify-end overflow-hidden border border-white/10 p-2 text-center">
                          <PlayerCardBannerArt card={card} variant="card" />
                          <button
                            type="button"
                            onClick={() => setProg(toggleFavoriteItem('card', card.id))}
                            className={`absolute right-1.5 top-1 z-20 cursor-pointer text-xs drop-shadow ${
                              isFav ? 'text-amber-300' : 'text-white/45 hover:text-white'
                            }`}
                          >
                            ★
                          </button>
                          <div className="relative z-20 w-full bg-gradient-to-t from-[#070d14]/95 via-[#070d14]/75 to-transparent px-1 pb-0.5 pt-4">
                            <div className="truncate text-xs font-bold text-white">
                              {card.nameJa}
                            </div>
                            <div className="truncate text-[9px] text-white/65">{card.subtitle}</div>
                          </div>
                        </div>
                        {equipped ? (
                          <div className="py-1 text-center font-mono text-[10px] font-bold text-[#18e6b8]">
                            ✓ 装備中
                          </div>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={() => {
                              playUiSound('confirm');
                              const next = equipPlayerCard(card.id);
                              setProg(next);
                              flashNotice(`バナーを「${card.nameJa}」に変更しました`);
                            }}
                            className="w-full cursor-pointer bg-[#ff4655] py-1 text-[11px] font-bold text-white hover:bg-[#e53a48]"
                          >
                            装備
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (prog.vp < card.vpCost) {
                                flashNotice(`VP不足 (必要: ${card.vpCost} VP)`);
                                return;
                              }
                              playUiSound('confirm');
                              updateProg(
                                (d) => {
                                  d.vp -= card.vpCost;
                                  d.unlockedCardIds = [...d.unlockedCardIds, card.id];
                                  d.equippedCardId = card.id;
                                  d.bannerCustomized = true;
                                },
                                `「${card.nameJa}」を解放・装備`
                              );
                            }}
                            className="w-full cursor-pointer border border-amber-400/60 bg-amber-400/15 py-1 font-mono text-[10px] font-bold text-amber-300"
                          >
                            {card.vpCost} VP
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {cosmeticModal === 'titles' && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {PLAYER_TITLES.map((t) => {
                  const owned = prog.unlockedTitleIds.includes(t.id);
                  const equipped = prog.equippedTitleId === t.id;
                  return (
                    <div
                      key={t.id}
                      className={`flex items-center justify-between border p-3.5 ${
                        equipped ? 'border-[#18e6b8] bg-[#10262b]' : 'border-white/15 bg-[#0e1722]'
                      }`}
                    >
                      <div>
                        <div className="font-valorant text-xl font-bold text-white">{t.text}</div>
                        <div className="text-[10px] text-[#9fb2c5]">{t.source}</div>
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
                              `称号「${t.text}」を装備`
                            )
                          }
                          className="cursor-pointer bg-[#ff4655] px-3 py-1 text-xs font-bold text-white"
                        >
                          装備
                        </button>
                      ) : (
                        <span className="text-[10px] text-white/40">LOCKED</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {cosmeticModal === 'sprays' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#9fb2c5]">装備先スロット:</span>
                  {[0, 1, 2, 3].map((slotIdx) => (
                    <button
                      key={slotIdx}
                      type="button"
                      onClick={() => setActiveSpraySlot(slotIdx)}
                      className={`cursor-pointer border px-3 py-1 text-xs font-bold ${
                        activeSpraySlot === slotIdx
                          ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-[#18e6b8]'
                          : 'border-white/15 bg-[#121e2b] text-[#9fb2c5]'
                      }`}
                    >
                      スロット {slotIdx + 1}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {SPRAYS_CATALOG.map((sp) => {
                    const owned = prog.unlockedSprayIds.includes(sp.id);
                    const equippedHere = wheelIds[activeSpraySlot] === sp.id;
                    return (
                      <div
                        key={sp.id}
                        className={`flex flex-col justify-between border p-3 text-center ${
                          equippedHere
                            ? 'border-[#18e6b8] bg-[#10262b]'
                            : 'border-white/15 bg-[#0e1722]'
                        }`}
                      >
                        <div className="my-2 flex flex-col items-center">
                          <div
                            className="flex h-16 w-16 items-center justify-center border-2 bg-[#09111a]"
                            style={{ borderColor: sp.color }}
                          >
                            <span
                              className="font-valorant text-2xl font-bold"
                              style={{ color: sp.color }}
                            >
                              {sp.glyph}
                            </span>
                          </div>
                          <div className="mt-2 font-valorant text-base font-bold text-white">
                            {sp.name}
                          </div>
                          <div className="text-[10px] text-[#9fb2c5]">{sp.nameJa}</div>
                        </div>
                        {owned ? (
                          <button
                            type="button"
                            onClick={() => {
                              const next = setSprayWheelSlot(activeSpraySlot, sp.id);
                              setProg(next);
                              flashNotice(
                                `スロット ${activeSpraySlot + 1} に「${sp.nameJa}」を装備`
                              );
                            }}
                            className={`w-full cursor-pointer py-1 text-xs font-bold ${
                              equippedHere
                                ? 'bg-[#18e6b8] text-[#0f1923]'
                                : 'bg-[#ff4655] text-white'
                            }`}
                          >
                            {equippedHere ? 'スロット装備中' : 'セットする'}
                          </button>
                        ) : (
                          <div className="text-[10px] text-white/40">未解放</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {cosmeticModal === 'buddies' && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {GUN_BUDDIES.map((b) => {
                  const owned = prog.unlockedBuddyIds.includes(b.id);
                  const equipped = activeBuddyId === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`flex flex-col justify-between border p-3 text-center ${
                        equipped ? 'border-[#18e6b8] bg-[#10262b]' : 'border-white/15 bg-[#0e1722]'
                      }`}
                    >
                      <div className="my-2 flex flex-col items-center">
                        <div
                          className="flex h-12 w-12 rotate-45 items-center justify-center border-2"
                          style={{ borderColor: b.color, backgroundColor: `${b.color}22` }}
                        >
                          <span className="-rotate-45 font-valorant text-xs font-bold" style={{ color: b.accent }}>
                            {b.shape.slice(0, 3).toUpperCase()}
                          </span>
                        </div>
                        <div className="mt-3 font-valorant text-base font-bold text-white">{b.name}</div>
                        <div className="text-[10px] text-[#9fb2c5]">{b.nameJa}</div>
                      </div>
                      {equipped ? (
                        <div className="font-mono text-[10px] font-bold text-[#18e6b8]">EQUIPPED</div>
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
                              `バディ「${b.nameJa}」を装着`
                            )
                          }
                          className="w-full cursor-pointer bg-[#ff4655] py-1 text-xs font-bold text-white"
                        >
                          装着
                        </button>
                      ) : (
                        <span className="text-[10px] text-white/40">LOCKED</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
