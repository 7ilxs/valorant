import React, { lazy, Suspense, useEffect, useState } from 'react';
import storeVaultBg from '../assets/images/rp_store_vault_bg_1795661959865.jpg';
import { WEAPONS } from '../game/constants';
import {
  loadProgressionState,
  ProgressionState,
  purchaseFeaturedBundle,
  purchaseStoreOffer,
  revealNightMarketOffer,
  StoreOfferItem,
} from '../game/progressionStore';
import type { WeaponId } from '../game/types';
import { WEAPON_SKIN_THEMES } from '../game/weaponSkinsData';
import { audioEngine } from '../game/audio';
import { OfficialWeaponIcon } from './ValorantArt';

const ModelPreview3D = lazy(() =>
  import('./ModelPreview3D').then((m) => ({ default: m.ModelPreview3D }))
);

function playUiSound(kind: 'click' | 'confirm' | 'tab' | 'cancel'): void {
  if (kind === 'confirm') audioEngine.playUiClick(true);
  else if (kind === 'cancel') audioEngine.playUiBack();
  else audioEngine.playUiClick(false);
}

interface StoreViewProps {
  onProgressionChanged?: (st: ProgressionState) => void;
}

const FEATURED_BUNDLE = {
  id: 'bundle_radiant_eclipse_s1',
  name: 'RADIANT ECLIPSE // PROTOCOL',
  nameJa: 'レディアント・エクリプス コレクション',
  subtitle: '限定3Dウェポンメッシュ + プレイヤーカード + ガンバディ完全収録',
  priceVp: 3600,
  originalVp: 5200,
  skinIds: ['kuronami_ronin', 'araxys_iridescence', 'elderflame_fantasy'],
  cardId: 'card_eclipse',
  buddyId: 'buddy_obsidian',
  showcaseWeapons: ['vandal', 'operator', 'knife', 'sheriff'] as WeaponId[],
};

function getTimeUntilMidnight(): string {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  const diff = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const StoreView: React.FC<StoreViewProps> = ({ onProgressionChanged }) => {
  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const [subTab, setSubTab] = useState<'featured' | 'nightMarket' | 'history'>('featured');
  const [bundleWeapon, setBundleWeapon] = useState<WeaponId>('vandal');
  const [countdown, setCountdown] = useState<string>(() => getTimeUntilMidnight());
  const [inspectOffer, setInspectOffer] = useState<StoreOfferItem | null>(null);
  const [confirmModal, setConfirmModal] = useState<
    | { kind: 'offer'; source: 'daily' | 'nightMarket'; offer: StoreOfferItem; finalPrice: number }
    | { kind: 'bundle' }
    | null
  >(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setCountdown(getTimeUntilMidnight()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const flash = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setNotice({ text, tone });
    window.setTimeout(() => setNotice((c) => (c?.text === text ? null : c)), 3200);
  };

  const syncState = (next: ProgressionState) => {
    setProg(next);
    onProgressionChanged?.(next);
  };

  const bundleOwned = prog.ownedBundleIds.includes(FEATURED_BUNDLE.id);

  const handleConfirmPurchase = () => {
    if (!confirmModal) return;
    if (confirmModal.kind === 'bundle') {
      const res = purchaseFeaturedBundle(
        FEATURED_BUNDLE.id,
        FEATURED_BUNDLE.priceVp,
        FEATURED_BUNDLE.skinIds,
        FEATURED_BUNDLE.cardId,
        FEATURED_BUNDLE.buddyId
      );
      syncState(res.state);
      if (res.ok) {
        playUiSound('confirm');
        flash(`${FEATURED_BUNDLE.nameJa} を購入しました（コレクションから装備可能）`);
      } else {
        playUiSound('cancel');
        flash(res.error || '購入できませんでした', 'err');
      }
      setConfirmModal(null);
      return;
    }

    const res = purchaseStoreOffer(confirmModal.offer.id, confirmModal.source);
    syncState(res.state);
    if (res.ok) {
      playUiSound('confirm');
      flash(`${confirmModal.offer.jpTitle} を購入しました（コレクションに解放済み）`);
    } else {
      playUiSound('cancel');
      flash(res.error || '購入できませんでした', 'err');
    }
    setConfirmModal(null);
  };

  const bundleSkinId =
    bundleWeapon === 'operator'
      ? 'kuronami_ronin'
      : bundleWeapon === 'knife'
      ? 'elderflame_fantasy'
      : bundleWeapon === 'sheriff'
      ? 'elderflame_fantasy'
      : 'araxys_iridescence';

  return (
    <div className="relative flex flex-1 flex-col overflow-y-auto text-[#ece8e1]">
      {/* Original Armory Vault Atmospheric Backdrop */}
      <img
        src={storeVaultBg}
        alt=""
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-25"
      />
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(11,18,27,0.84) 0%, rgba(11,18,27,0.72) 50%, rgba(8,14,22,0.96) 100%)',
        }}
      />

      <div className="relative z-10 mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-5 px-6 py-5 rp-screen-enter">
        {/* Top Store Header & Currency Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 pb-3.5">
          <div className="flex flex-wrap items-center gap-5">
            <div>
              <div className="font-mono text-[10px] font-bold tracking-[0.28em] text-[#ff4655]">
                RADIANT POINT ARMORY · LOCAL VIRTUAL STORE（実課金なし）
              </div>
              <h2 className="font-valorant text-4xl font-bold leading-none tracking-[0.1em] text-[#ece8e1]">
                STORE
              </h2>
            </div>

            <div className="flex border border-white/15 bg-[#0b121b]/85 p-0.5">
              <button
                type="button"
                onClick={() => {
                  playUiSound('tab');
                  setSubTab('featured');
                }}
                className={`cursor-pointer px-4 py-1.5 text-xs font-bold tracking-wider transition-colors ${
                  subTab === 'featured'
                    ? 'bg-[#ece8e1] text-[#0b121b]'
                    : 'text-[#9fb2c5] hover:text-white'
                }`}
              >
                バンドル・デイリー
              </button>
              <button
                type="button"
                onClick={() => {
                  playUiSound('tab');
                  setSubTab('nightMarket');
                }}
                className={`cursor-pointer px-4 py-1.5 text-xs font-bold tracking-wider transition-colors ${
                  subTab === 'nightMarket'
                    ? 'bg-[#ff4655] text-white'
                    : 'text-[#9fb2c5] hover:text-white'
                }`}
              >
                ナイトマーケット (6枠割引)
              </button>
              <button
                type="button"
                onClick={() => {
                  playUiSound('tab');
                  setSubTab('history');
                }}
                className={`cursor-pointer px-4 py-1.5 text-xs font-bold tracking-wider transition-colors ${
                  subTab === 'history'
                    ? 'bg-[#18e6b8] text-[#0b121b]'
                    : 'text-[#9fb2c5] hover:text-white'
                }`}
              >
                購入履歴 ({prog.purchaseHistory?.length || 0})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <div className="flex items-center gap-2 border border-white/15 bg-[#0e1722]/90 px-3.5 py-1.5">
              <span className="text-[10px] text-[#9fb2c5]">DAILY RESET</span>
              <span className="text-xs font-bold text-[#18e6b8]">{countdown}</span>
            </div>
            <div className="flex items-center gap-2 border border-[#18e6b8]/35 bg-[#0d1f26]/90 px-3.5 py-1.5">
              <span className="text-[10px] font-bold text-[#18e6b8]">VP</span>
              <span className="text-sm font-black text-white">{prog.vp.toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-2 border border-amber-400/35 bg-[#211b0d]/90 px-3.5 py-1.5">
              <span className="text-[10px] font-bold text-amber-300">RP</span>
              <span className="text-sm font-black text-white">{prog.rp.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {notice && (
          <div
            className={`border px-4 py-2 text-xs font-bold ${
              notice.tone === 'ok'
                ? 'border-[#18e6b8]/60 bg-[#0d2629]/90 text-[#18e6b8]'
                : 'border-[#ff4655]/60 bg-[#2c1118]/90 text-[#ff9aa2]'
            }`}
          >
            {notice.text}
          </div>
        )}

        {subTab === 'featured' && (
          <>
            {/* Featured Bundle Hero Section */}
            <div className="grid grid-cols-1 gap-4 border border-white/15 bg-[#0e1722]/86 p-4 lg:grid-cols-12">
              <div className="flex flex-col justify-between gap-3 lg:col-span-5">
                <div>
                  <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-amber-300">
                    FEATURED BUNDLE · -31% VALUE
                  </div>
                  <h3 className="mt-1 font-valorant text-4xl font-bold leading-none tracking-wider text-white">
                    {FEATURED_BUNDLE.name}
                  </h3>
                  <div className="mt-1 text-xs font-bold text-[#18e6b8]">
                    {FEATURED_BUNDLE.nameJa}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#9fb2c5]">
                    {FEATURED_BUNDLE.subtitle}
                  </p>
                </div>

                {/* Bundle Included Weapons Selector */}
                <div>
                  <div className="mb-1.5 font-mono text-[10px] tracking-[0.2em] text-white/55">
                    PREVIEW INCLUDED SKINS
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {FEATURED_BUNDLE.showcaseWeapons.map((wId) => (
                      <button
                        key={wId}
                        type="button"
                        onClick={() => setBundleWeapon(wId)}
                        className={`cursor-pointer border px-2 py-2 text-center transition-colors ${
                          bundleWeapon === wId
                            ? 'border-[#18e6b8] bg-[#18e6b8]/15 text-white'
                            : 'border-white/15 bg-[#0a121b] text-[#9fb2c5] hover:border-white/35'
                        }`}
                      >
                        <div className="font-valorant text-sm font-bold uppercase">
                          {WEAPONS[wId].name}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-3">
                  <div>
                    <div className="font-mono text-[11px] text-white/45 line-through tabular-nums">
                      {FEATURED_BUNDLE.originalVp.toLocaleString()} VP
                    </div>
                    <div className="font-valorant text-3xl font-bold leading-none text-[#18e6b8] tabular-nums">
                      {FEATURED_BUNDLE.priceVp.toLocaleString()} VP
                    </div>
                  </div>
                  {bundleOwned ? (
                    <span className="border border-[#18e6b8]/50 bg-[#18e6b8]/15 px-5 py-2.5 font-mono text-xs font-bold tracking-wider text-[#18e6b8]">
                      OWNED · 所有済み
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmModal({ kind: 'bundle' })}
                      className="rp-cta-primary cursor-pointer bg-[#ff4655] px-7 py-2.5 font-display text-xs font-bold tracking-[0.18em] text-white uppercase hover:bg-[#ff5b69]"
                    >
                      バンドルを購入
                    </button>
                  )}
                </div>
              </div>

              {/* 3D Bundle Weapon Showcase */}
              <div className="relative h-64 overflow-hidden border border-white/10 bg-[#09111a] lg:col-span-7 lg:h-72">
                <Suspense fallback={<div className="flex h-full items-center justify-center font-mono text-xs text-slate-400">3D PREVIEW LOADING...</div>}>
                  <ModelPreview3D
                    mode="weapon"
                    agentId="jett"
                    weaponId={bundleWeapon}
                    skinId={bundleSkinId}
                    title={`${WEAPONS[bundleWeapon].name.toUpperCase()} · ${FEATURED_BUNDLE.name}`}
                    subtitle="3D リアルタイムプレビュー（ドラッグ回転対応）"
                  />
                </Suspense>
              </div>
            </div>

            {/* Daily Offers (4 Rotating Weapon Skin Cards) */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <div className="font-valorant text-2xl font-bold tracking-[0.14em] text-[#ece8e1]">
                  DAILY OFFERS · デイリーオファー
                </div>
                <div className="font-mono text-[11px] text-[#9fb2c5]">
                  カードをクリックで3D検閲 · 試合報酬で貯めた仮想VPで購入可能（課金不要）
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {prog.dailyOffers.map((offer) => {
                  const skinTheme = WEAPON_SKIN_THEMES.find((s) => s.id === offer.skinId);
                  return (
                    <div
                      key={offer.id}
                      className="group relative flex flex-col justify-between border border-white/15 bg-[#0e1722]/90 p-4 transition-colors hover:border-white/45"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                        <span style={{ color: offer.rarityColor }}>{offer.rarity}</span>
                        <span className="text-white/50">
                          {WEAPONS[offer.weaponId].name.toUpperCase()}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setInspectOffer(offer)}
                        className="my-5 flex h-20 w-full cursor-pointer items-center justify-center"
                        title="クリックして3Dモデルを検閲"
                      >
                        <OfficialWeaponIcon
                          weaponId={offer.weaponId}
                          variant="display"
                          invertToWhite
                          className="h-14 w-auto max-w-[200px] text-[#ece8e1] transition-transform duration-200 group-hover:scale-105"
                        />
                      </button>

                      <div>
                        <div className="font-valorant text-xl font-bold leading-tight tracking-wider text-white">
                          {offer.title}
                        </div>
                        <div className="text-[11px] text-[#9fb2c5]">
                          {skinTheme?.jpName || offer.jpTitle}
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
                          <span className="font-mono text-sm font-bold text-[#18e6b8] tabular-nums">
                            {offer.basePriceVp.toLocaleString()} VP
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectOffer(offer)}
                              className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-[#9fb2c5] hover:border-[#18e6b8] hover:text-[#18e6b8]"
                            >
                              3D検閲
                            </button>
                            {offer.purchased ? (
                              <span className="font-mono text-[10px] font-bold text-[#18e6b8]">
                                OWNED
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmModal({
                                    kind: 'offer',
                                    source: 'daily',
                                    offer,
                                    finalPrice: offer.basePriceVp,
                                  })
                                }
                                className="cursor-pointer bg-white/12 px-3.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#ff4655]"
                              >
                                購入
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {subTab === 'nightMarket' && (
          /* NIGHT MARKET (6 Interactive Flip-to-Reveal Cards) */
          <div className="flex flex-1 flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3 border border-white/15 bg-[#0e1722]/85 px-5 py-3.5">
              <div>
                <div className="font-mono text-[10px] font-bold tracking-[0.28em] text-[#ff4655]">
                  NIGHT.MARKET · LIMITED DISCOUNT VAULT
                </div>
                <h3 className="font-valorant text-3xl font-bold tracking-wider text-white">
                  ナイトマーケット — カードをクリックして割引オファーを開封
                </h3>
              </div>
              <div className="text-right font-mono text-xs text-[#9fb2c5]">
                <div>最大 49% OFF · ローカル仮想VP専用</div>
                <div className="text-[10px] text-[#18e6b8]">
                  開催期間: {prog.nightMarketExpiresAt?.slice(0, 10) || 'ACT I 期間中'} まで固定ラインナップ
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {prog.nightMarketOffers.map((offer) => {
                const discountedVp = Math.round(offer.basePriceVp * (1 - offer.discountPct / 100));
                const isRevealed = Boolean(offer.revealed || offer.purchased);
                return (
                  <div key={offer.id} className="rp-flip-perspective h-64">
                    <div
                      className={`rp-flip-inner relative h-full w-full ${
                        isRevealed ? 'is-revealed' : ''
                      }`}
                    >
                      {/* Unrevealed Card Front */}
                      <button
                        type="button"
                        onClick={() => {
                          playUiSound('confirm');
                          syncState(revealNightMarketOffer(offer.id));
                        }}
                        className="rp-flip-face absolute inset-0 flex cursor-pointer flex-col items-center justify-center border border-white/20 bg-gradient-to-b from-[#172536] via-[#0e1723] to-[#0a111a] p-6 text-center transition-colors hover:border-[#ff4655]"
                      >
                        <div
                          className="h-12 w-12 rotate-45 border-2"
                          style={{ borderColor: offer.rarityColor }}
                        />
                        <div className="mt-5 font-valorant text-2xl font-bold tracking-[0.18em] text-[#ece8e1]">
                          NIGHT.MARKET
                        </div>
                        <div
                          className="mt-1 font-mono text-[11px] font-bold tracking-[0.2em]"
                          style={{ color: offer.rarityColor }}
                        >
                          {offer.rarity} OFFER
                        </div>
                        <div className="mt-4 border border-white/20 bg-white/5 px-4 py-1 text-[11px] font-bold tracking-wider text-white/80">
                          クリックでめくる
                        </div>
                      </button>

                      {/* Revealed Card Back */}
                      <div
                        className="rp-flip-face rp-flip-back absolute inset-0 flex flex-col justify-between border bg-[#0f1924] p-4"
                        style={{ borderColor: `${offer.rarityColor}88` }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="font-mono text-[10px] font-bold tracking-wider"
                            style={{ color: offer.rarityColor }}
                          >
                            {offer.rarity}
                          </span>
                          <span className="bg-[#ff4655] px-2 py-0.5 font-mono text-xs font-black text-white tabular-nums">
                            -{offer.discountPct}%
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setInspectOffer(offer)}
                          className="my-2 flex h-20 w-full cursor-pointer items-center justify-center"
                          title="クリックで3Dプレビュー"
                        >
                          <OfficialWeaponIcon
                            weaponId={offer.weaponId}
                            variant="display"
                            invertToWhite
                            className="h-14 w-auto max-w-[210px] text-[#ece8e1]"
                          />
                        </button>

                        <div>
                          <div className="font-valorant text-2xl font-bold leading-none tracking-wider text-white">
                            {offer.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#9fb2c5]">{offer.jpTitle}</div>

                          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
                            <div className="flex items-baseline gap-2 font-mono tabular-nums">
                              <span className="text-base font-black text-[#18e6b8]">
                                {discountedVp.toLocaleString()} VP
                              </span>
                              <span className="text-[11px] text-white/40 line-through">
                                {offer.basePriceVp.toLocaleString()}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectOffer(offer)}
                                className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-[#9fb2c5] hover:border-[#18e6b8] hover:text-[#18e6b8]"
                              >
                                3D検閲
                              </button>
                              {offer.purchased ? (
                                <span className="font-mono text-xs font-bold text-[#18e6b8]">
                                  OWNED
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmModal({
                                      kind: 'offer',
                                      source: 'nightMarket',
                                      offer,
                                      finalPrice: discountedVp,
                                    })
                                  }
                                  className="cursor-pointer bg-[#ff4655] px-4 py-1 text-xs font-bold text-white hover:bg-[#ff5f6d]"
                                >
                                  購入
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subTab === 'history' && (
          /* TRANSACTION & PURCHASE HISTORY */
          <div className="border border-white/15 bg-[#0e1722]/90 p-5">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <div className="font-mono text-[10px] font-bold tracking-[0.24em] text-[#18e6b8]">
                  LOCAL VIRTUAL CURRENCY LEDGER
                </div>
                <h3 className="font-valorant text-2xl font-bold tracking-wider text-white">
                  仮想通貨取引・アンロック履歴
                </h3>
              </div>
              <span className="font-mono text-xs text-[#9fb2c5]">
                保存失敗時は自動ロールバック保護が適用されます
              </span>
            </div>

            {!prog.purchaseHistory || prog.purchaseHistory.length === 0 ? (
              <div className="py-12 text-center font-mono text-xs text-[#9fb2c5]">
                まだストアでの購入履歴はありません。試合報酬で獲得した仮想VP/RPでアンロックするとここに記録されます。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] text-[#9fb2c5]">
                      <th className="py-2 pr-3">日時</th>
                      <th className="py-2 pr-3">種別</th>
                      <th className="py-2 pr-3">アイテム名</th>
                      <th className="py-2 pr-3 text-right">消費額</th>
                      <th className="py-2 text-right">取引後残高</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prog.purchaseHistory.map((tx) => (
                      <tr key={tx.id} className="border-b border-white/5">
                        <td className="py-2.5 pr-3 text-white/65">
                          {new Date(tx.timestamp).toLocaleString('ja-JP')}
                        </td>
                        <td className="py-2.5 pr-3 uppercase text-[#18e6b8]">{tx.itemType}</td>
                        <td className="py-2.5 pr-3 font-sans font-bold text-white">
                          {tx.itemNameJa}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold text-[#ff4655]">
                          -{tx.cost.toLocaleString()} {tx.currency}
                        </td>
                        <td className="py-2.5 text-right text-white">
                          {tx.balanceAfter.toLocaleString()} {tx.currency}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3D Offer Inspector Modal */}
      {inspectOffer && (
        <div
          className="fixed inset-0 z-[68] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 10, 16, 0.90)' }}
        >
          <div className="w-full max-w-3xl border border-white/20 bg-[#0e1722] p-5 shadow-2xl rp-screen-enter">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div
                  className="font-mono text-[10px] font-bold tracking-[0.24em]"
                  style={{ color: inspectOffer.rarityColor }}
                >
                  3D ARMORY INSPECTOR · {inspectOffer.rarity}
                </div>
                <h3 className="font-valorant text-3xl font-bold tracking-wider text-white">
                  {inspectOffer.title} ({inspectOffer.jpTitle})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectOffer(null)}
                className="cursor-pointer border border-white/20 bg-white/5 px-3 py-1 text-xs font-bold text-white hover:bg-white/15"
              >
                閉じる [ESC]
              </button>
            </div>

            <div className="h-80 w-full border border-white/10 bg-[#081018]">
              <Suspense fallback={<div className="flex h-full items-center justify-center font-mono text-xs text-slate-400">3D PREVIEW LOADING...</div>}>
                <ModelPreview3D
                  mode="weapon"
                  agentId="jett"
                  weaponId={inspectOffer.weaponId}
                  skinId={inspectOffer.skinId}
                  title={inspectOffer.title}
                  subtitle="ドラッグで360°回転 · ホイールでズーム"
                />
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Confirmation Modal (Safe Virtual Currency Only) */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 10, 16, 0.90)' }}
        >
          <div className="w-full max-w-md border border-white/20 bg-[#101925] p-6 shadow-2xl rp-screen-enter">
            <div className="font-mono text-[10px] font-bold tracking-[0.26em] text-[#18e6b8]">
              CONFIRM PURCHASE · VIRTUAL CURRENCY
            </div>
            <h3 className="mt-1 font-valorant text-3xl font-bold tracking-wider text-white">
              {confirmModal.kind === 'bundle' ? FEATURED_BUNDLE.name : confirmModal.offer.title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#9fb2c5]">
              ゲーム内の仮想ポイント（VP）を使用してアンロックします。実際の課金や外部決済は一切発生しません。
            </p>

            <div className="mt-4 space-y-2 border border-white/10 bg-[#0a121b] p-3.5 font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-white/60">現在の残高</span>
                <span className="font-bold text-white">{prog.vp.toLocaleString()} VP</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">必要ポイント</span>
                <span className="font-bold text-[#ff4655]">
                  -
                  {(confirmModal.kind === 'bundle'
                    ? FEATURED_BUNDLE.priceVp
                    : confirmModal.finalPrice
                  ).toLocaleString()}{' '}
                  VP
                </span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2">
                <span className="text-white/60">購入後残高</span>
                <span className="font-bold text-[#18e6b8]">
                  {(
                    prog.vp -
                    (confirmModal.kind === 'bundle'
                      ? FEATURED_BUNDLE.priceVp
                      : confirmModal.finalPrice)
                  ).toLocaleString()}{' '}
                  VP
                </span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-[#ece8e1] hover:bg-white/10"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmPurchase}
                className="cursor-pointer bg-[#ff4655] px-6 py-2 text-xs font-black tracking-wider text-white hover:bg-[#ff5f6d]"
              >
                購入を確定する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
