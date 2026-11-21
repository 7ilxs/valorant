import React, { useMemo, useState } from 'react';
import { WEAPONS } from '../game/constants';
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
import { ModelPreview3D } from './ModelPreview3D';
import { WeaponSilhouetteSvg } from './ValorantArt';

interface CollectionViewProps {
  previewAgentId?: AgentId;
}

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

export const CollectionView: React.FC<CollectionViewProps> = ({ previewAgentId = 'jett' }) => {
  const [category, setCategory] = useState<'all' | WeaponCategory>('all');
  const [focusedWeaponId, setFocusedWeaponId] = useState<WeaponId>('vandal');
  const [previewSkinOverride, setPreviewSkinOverride] = useState<string | null>(null);
  const [inspectNonce, setInspectNonce] = useState<number>(0);
  const [refreshTick, setRefreshTick] = useState<number>(0);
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

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const handleSelectWeapon = (wId: WeaponId) => {
    setFocusedWeaponId(wId);
    setPreviewSkinOverride(null);
  };

  const handleEquip = (skinId: string) => {
    if (!isSkinUnlocked(skinId)) {
      unlockSkin(skinId);
    }
    setWeaponSkinId(focusedWeaponId, skinId);
    setPreviewSkinOverride(null);
    setRefreshTick((t) => t + 1);
    const theme = WEAPON_SKIN_THEMES.find((s) => s.id === skinId);
    flashNotice(`${wCfg.name.toUpperCase()} に「${theme?.jpName || skinId}」を装備しました`);
  };

  const handleEquipAll = (skinId: string) => {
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
    unlockSkin(skinId);
    setRefreshTick((t) => t + 1);
    const theme = WEAPON_SKIN_THEMES.find((s) => s.id === skinId);
    flashNotice(`「${theme?.jpName || skinId}」をコレクションにアンロックしました`);
  };

  const handleToggleFavorite = (skinId: string) => {
    toggleFavoriteSkin(focusedWeaponId, skinId);
    setRefreshTick((t) => t + 1);
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3 px-5 py-4 text-[#ece8e1]">
      {/* Header + Category Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-white/15 bg-[#0b131c] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="bg-[#ff4655] px-2.5 py-0.5 font-valorant text-base font-bold tracking-widest text-white">
            COLLECTION
          </span>
          <div>
            <div className="text-xs font-bold tracking-wider text-white">
              武器スキン・カスタマイズ (全19武器 / 9コレクション)
            </div>
            <div className="text-[10px] text-[#9fb2c5]">
              外観・3Dモデル形状・マテリアルのみ変更されます（武器ダメージ・連射速度・リコイル性能は不変）
            </div>
          </div>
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

      {notice && (
        <div className="border border-[#65e8cb]/50 bg-[#0d2229] px-4 py-1.5 text-xs font-bold text-[#65e8cb]">
          {notice}
        </div>
      )}

      {/* Main Split: 3D Preview + Skins List */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left 7 cols: Single Persistent 3D Weapon Viewer + Stats */}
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
                {activeSkin.rarity} // {activeSkin.jpName}
              </span>
            </div>

            <div className="flex items-center gap-2">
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
            <ModelPreview3D
              mode="weapon"
              agentId={previewAgentId}
              weaponId={focusedWeaponId}
              skinId={activeSkin.id}
              inspectNonce={inspectNonce}
              title={`${wCfg.name.toUpperCase()} // ${activeSkin.name}`}
              subtitle={activeSkin.collectionSource}
              polyCountLabel={
                activeSkin.customMeshOverrides?.[focusedWeaponId]
                  ? `CUSTOM 3D SKIN MESH (${activeSkin.customMeshOverrides[focusedWeaponId]}.vmesh)`
                  : `AUTHENTIC S0 3D MESH (${focusedWeaponId}.vmesh)`
              }
            />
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
                  スキンをアンロック (無料解放)
                </button>
              ) : equippedSkinId === activeSkin.id ? (
                <span className="border border-[#65e8cb]/60 bg-[#65e8cb]/15 px-3 py-1.5 font-mono text-xs font-bold text-[#65e8cb]">
                  ✓ {wCfg.name.toUpperCase()} に装備中
                </span>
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

          {/* Read-only Weapon Specs (Cosmetic skins never alter combat stats) */}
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

        {/* Right 5 cols: 9 Skin Themes with Unlock, Favorite, Preview & Equip */}
        <div className="flex flex-col justify-between border border-white/15 bg-[#0f1923] p-4 lg:col-span-5">
          <div>
            <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-valorant text-2xl font-bold tracking-wider text-white">
                SKINS ({WEAPON_SKIN_THEMES.length})
              </span>
              <span className="text-[11px] text-[#65e8cb]">クリックで3Dプレビュー</span>
            </div>

            <div className="max-h-[370px] space-y-1.5 overflow-y-auto pr-1">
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
                        {skin.name} · {skin.rarity}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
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
            装備状態とお気に入りはブラウザに自動保存され、試合中の1人称武器モデル・バイメニュー [B] へ即時反映されます。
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
            試合中 [Y] キーで武器鑑賞アニメーション再生可能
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
                  {eqSkinId === 'standard' ? 'S0 純正' : eqSkin?.name.split(' ')[0].toUpperCase()}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
