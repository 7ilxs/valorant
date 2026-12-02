import React, { lazy, Suspense, useEffect, useState } from 'react';
import storeBundleHero from '../assets/images/store_bundle_hero_1796210071474.jpg';
import { WEAPONS } from '../game/constants';
import {
  ACCESSORIES_KC_OFFERS,
  loadProgressionState,
  ProgressionState,
  purchaseAccessoryWithKc,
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
  onNavigate?: (tab: 'battlepass' | 'agents' | 'collection' | 'play') => void;
}

const FEATURED_BUNDLE = {
  id: 'bundle_radiant_eclipse_s1',
  name: 'プライム // レディアント・エクリプス',
  nameJa: 'プライム コレクション',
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

function getOfferCardGradient(rarityColor: string): string {
  const hex = rarityColor.toLowerCase();
  if (hex.includes('2ee6') || hex.includes('18e6') || hex.includes('22d3')) {
    return 'linear-gradient(180deg, #1b2838 0%, #104248 100%)';
  }
  if (hex.includes('f5d1') || hex.includes('facc') || hex.includes('fbbf')) {
    return 'linear-gradient(180deg, #1d2536 0%, #4b3919 100%)';
  }
  if (hex.includes('ff46') || hex.includes('f472') || hex.includes('e879')) {
    return 'linear-gradient(180deg, #1f2233 0%, #4e1c36 100%)';
  }
  return 'linear-gradient(180deg, #182334 0%, #243b55 100%)';
}

export const StoreView: React.FC<StoreViewProps> = ({ onProgressionChanged, onNavigate }) => {
  const [prog, setProg] = useState<ProgressionState>(() => loadProgressionState());
  const [subTab, setSubTab] = useState<'featured' | 'nightMarket' | 'accessories' | 'history'>('featured');
  const [bundlePreviewOpen, setBundlePreviewOpen] = useState<boolean>(false);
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
      flash(`${confirmModal.offer.jpTitle} を購入しました`);
    } else {
      playUiSound('cancel');
      flash(res.error || '購入できませんでした', 'err');
    }
    setConfirmModal(null);
  };

  const bundleSkinId =
    bundleWeapon === 'operator'
      ? 'kuronami_ronin'
      : bundleWeapon === 'knife' || bundleWeapon === 'sheriff'
      ? 'elderflame_fantasy'
      : 'araxys_iridescence';

  return (
    <div className="relative mx-auto flex w-full max-w-[1380px] flex-1 flex-col gap-4 overflow-y-auto px-6 py-4 text-[#ece8e1] rp-screen-enter">
      {/* Subtle Sub-Tabs Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'featured', label: '注目ストア' },
              { id: 'nightMarket', label: 'ナイトマーケット (6枠割引)' },
              { id: 'accessories', label: `アクセサリー (KC: ${(prog.kc ?? 2375).toLocaleString()})` },
              { id: 'history', label: `購入履歴 (${prog.purchaseHistory?.length || 0})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                playUiSound('tab');
                setSubTab(t.id);
              }}
              className={`cursor-pointer border px-3.5 py-1 text-xs font-bold tracking-wider transition-colors ${
                subTab === t.id
                  ? 'border-[#ece8e1] bg-[#ece8e1] text-[#0f1923]'
                  : 'border-white/15 bg-[#101c28] text-[#9fb2c5] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="font-mono text-[11px] text-[#9fb2c5]">
          実課金なし · 試合報酬の仮想VP / キングダムクレジット(KC)で解放可能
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

      {/* === SCREEN 6: FEATURED BUNDLE HERO + 4 DAILY OFFERS + 3 BOTTOM SHORTCUTS === */}
      {subTab === 'featured' && (
        <>
          {/* Hero Bundle Banner */}
          <div className="relative h-[300px] w-full overflow-hidden border border-white/15 bg-[#0e1722] sm:h-[340px]">
            <img
              src={storeBundleHero}
              alt={FEATURED_BUNDLE.name}
              className="h-full w-full object-cover object-center"
            />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(10,16,24,0.88) 0%, rgba(10,16,24,0.28) 55%, rgba(10,16,24,0.65) 100%)',
              }}
            />

            {/* Top-Left Title */}
            <div className="absolute left-6 top-6 max-w-lg">
              <div className="font-mono text-xs font-semibold text-[#cbd5e1] tabular-nums">
                注目 <span className="mx-1 text-white/40">|</span> 27:{countdown}
              </div>
              <h2 className="mt-2 font-display text-4xl font-black tracking-wide text-white sm:text-5xl">
                {FEATURED_BUNDLE.nameJa}
              </h2>
              <div className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#cbd5e1]">
                <span>コレクション</span>
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-white/60 text-[9px] font-bold">
                  V
                </span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {FEATURED_BUNDLE.priceVp.toLocaleString()}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-[#9fb2c5]">{FEATURED_BUNDLE.subtitle}</p>
            </div>

            {/* Bottom-Right Cream Price CTA & Inspect Icon */}
            <div className="absolute bottom-6 right-6 flex items-center gap-2.5">
              {bundleOwned ? (
                <div className="border border-[#18e6b8] bg-[#0e1f26]/95 px-6 py-2.5 font-mono text-xs font-bold text-[#18e6b8]">
                  OWNED · 所有済み
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmModal({ kind: 'bundle' })}
                  className="flex h-11 min-w-[175px] cursor-pointer items-center justify-center gap-2 border border-white/65 bg-[#ece8e1] px-6 font-mono text-sm font-black text-[#0f1923] shadow-lg ring-1 ring-white/40 ring-offset-2 ring-offset-[#0d1622] transition-colors hover:bg-white"
                >
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#0f1923] text-[9px]">
                    V
                  </span>
                  <span>{FEATURED_BUNDLE.priceVp.toLocaleString()}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setBundlePreviewOpen(true)}
                title="バンドル収録3Dモデルをプレビュー"
                className="flex h-11 w-11 cursor-pointer items-center justify-center border border-white/45 bg-[#ece8e1]/90 text-sm font-bold text-[#0f1923] hover:bg-white"
              >
                ⛨
              </button>
            </div>
          </div>

          {/* Centered Section Divider: — デイリーオファー | countdown — */}
          <div className="flex items-center justify-center gap-4 py-1 text-xs">
            <span className="h-[1px] flex-1 bg-white/15" />
            <span className="font-bold tracking-wider text-white">デイリーオファー</span>
            <span className="text-white/35">|</span>
            <span className="font-mono font-bold text-[#f5d16c] tabular-nums">{countdown}</span>
            <span className="h-[1px] flex-1 bg-white/15" />
          </div>

          {/* 4 Daily Offer Weapon Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {prog.dailyOffers.map((offer) => {
              const skinTheme = WEAPON_SKIN_THEMES.find((s) => s.id === offer.skinId);
              return (
                <div
                  key={offer.id}
                  onClick={() => setInspectOffer(offer)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setInspectOffer(offer);
                  }}
                  style={{ background: getOfferCardGradient(offer.rarityColor) }}
                  className="group relative flex h-40 cursor-pointer flex-col justify-between border border-white/15 p-3.5 transition-all hover:border-white/55"
                >
                  <div className="flex items-center justify-between font-mono text-[9px] font-bold">
                    <span style={{ color: offer.rarityColor }}>{offer.rarity}</span>
                    <span className="text-white/55">{WEAPONS[offer.weaponId].name.toUpperCase()}</span>
                  </div>

                  <div className="my-auto flex items-center justify-center">
                    <OfficialWeaponIcon
                      weaponId={offer.weaponId}
                      variant="display"
                      invertToWhite
                      className="max-h-14 w-auto max-w-[195px] text-[#ece8e1] transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-white">
                      {skinTheme?.jpName || offer.jpTitle}
                    </span>
                    {offer.purchased ? (
                      <span className="font-mono text-[10px] font-bold text-[#18e6b8]">OWNED</span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmModal({
                            kind: 'offer',
                            source: 'daily',
                            offer,
                            finalPrice: offer.basePriceVp,
                          });
                        }}
                        className="flex cursor-pointer items-center gap-1 font-mono text-xs font-bold text-white hover:text-[#18e6b8] tabular-nums"
                      >
                        <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-white/60 text-[8px]">
                          V
                        </span>
                        <span>{offer.basePriceVp.toLocaleString()}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom 3 Shortcut Cards: バトルパス | エージェント | アクセサリー */}
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(true);
                onNavigate?.('battlepass');
              }}
              className="flex h-12 cursor-pointer items-center justify-center border border-white/15 bg-gradient-to-r from-[#132232] via-[#1b3146] to-[#132232] text-xs font-bold tracking-wider text-white transition-colors hover:border-[#18e6b8]"
            >
              バトルパス
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(true);
                onNavigate?.('agents');
              }}
              className="flex h-12 cursor-pointer items-center justify-center border border-white/15 bg-gradient-to-r from-[#132232] via-[#1b3146] to-[#132232] text-xs font-bold tracking-wider text-white transition-colors hover:border-[#18e6b8]"
            >
              エージェント
            </button>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(true);
                setSubTab('accessories');
              }}
              className="flex h-12 cursor-pointer items-center justify-center border border-white/15 bg-gradient-to-r from-[#132232] via-[#1b3146] to-[#132232] text-xs font-bold tracking-wider text-white transition-colors hover:border-[#18e6b8]"
            >
              アクセサリー (KCショップ)
            </button>
          </div>
        </>
      )}

      {/* === NIGHT MARKET TAB === */}
      {subTab === 'nightMarket' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {prog.nightMarketOffers.map((offer) => {
            const discountedVp = Math.round(offer.basePriceVp * (1 - offer.discountPct / 100));
            const isRevealed = Boolean(offer.revealed || offer.purchased);
            return (
              <div key={offer.id} className="rp-flip-perspective h-64">
                <div className={`rp-flip-inner relative h-full w-full ${isRevealed ? 'is-revealed' : ''}`}>
                  <button
                    type="button"
                    onClick={() => {
                      playUiSound('confirm');
                      syncState(revealNightMarketOffer(offer.id));
                    }}
                    className="rp-flip-face absolute inset-0 flex cursor-pointer flex-col items-center justify-center border border-white/20 bg-gradient-to-b from-[#172536] via-[#0e1723] to-[#0a111a] p-6 text-center hover:border-[#ff4655]"
                  >
                    <div className="h-12 w-12 rotate-45 border-2" style={{ borderColor: offer.rarityColor }} />
                    <div className="mt-5 font-valorant text-2xl font-bold tracking-[0.18em] text-[#ece8e1]">
                      NIGHT.MARKET
                    </div>
                    <div className="mt-1 font-mono text-[11px] font-bold" style={{ color: offer.rarityColor }}>
                      {offer.rarity} OFFER
                    </div>
                    <div className="mt-4 border border-white/20 bg-white/5 px-4 py-1 text-[11px] font-bold text-white/80">
                      クリックでめくる
                    </div>
                  </button>

                  <div
                    className="rp-flip-face rp-flip-back absolute inset-0 flex flex-col justify-between border bg-[#0f1924] p-4"
                    style={{ borderColor: `${offer.rarityColor}88` }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold" style={{ color: offer.rarityColor }}>
                        {offer.rarity}
                      </span>
                      <span className="bg-[#ff4655] px-2 py-0.5 font-mono text-xs font-black text-white">
                        -{offer.discountPct}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectOffer(offer)}
                      className="my-2 flex h-20 w-full cursor-pointer items-center justify-center"
                    >
                      <OfficialWeaponIcon
                        weaponId={offer.weaponId}
                        variant="display"
                        invertToWhite
                        className="h-14 w-auto max-w-[200px] text-[#ece8e1]"
                      />
                    </button>
                    <div>
                      <div className="font-valorant text-xl font-bold text-white">{offer.title}</div>
                      <div className="text-[11px] text-[#9fb2c5]">{offer.jpTitle}</div>
                      <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2">
                        <div className="flex items-baseline gap-2 font-mono tabular-nums">
                          <span className="text-sm font-black text-[#18e6b8]">
                            {discountedVp.toLocaleString()} VP
                          </span>
                          <span className="text-[10px] text-white/40 line-through">
                            {offer.basePriceVp.toLocaleString()}
                          </span>
                        </div>
                        {offer.purchased ? (
                          <span className="font-mono text-xs font-bold text-[#18e6b8]">OWNED</span>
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
                            className="cursor-pointer bg-[#ff4655] px-4 py-1 text-xs font-bold text-white"
                          >
                            購入
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* === ACCESSORIES (KC SHOP) TAB === */}
      {subTab === 'accessories' && (
        <div className="space-y-4 border border-white/15 bg-[#0e1722]/90 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#18e6b8]">
                KINGDOM CREDITS ACCESSORY STORE
              </div>
              <h3 className="font-valorant text-2xl font-bold text-white">
                アクセサリーストア（キングダムクレジット交換）
              </h3>
            </div>
            <div className="font-mono text-sm font-bold text-[#18e6b8] tabular-nums">
              保有KC: {(prog.kc ?? 2375).toLocaleString()} KC
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ACCESSORIES_KC_OFFERS.map((item) => {
              const owned =
                (item.kind === 'card' && prog.unlockedCardIds.includes(item.itemId)) ||
                (item.kind === 'title' && prog.unlockedTitleIds.includes(item.itemId)) ||
                (item.kind === 'spray' && prog.unlockedSprayIds.includes(item.itemId)) ||
                (item.kind === 'buddy' && prog.unlockedBuddyIds.includes(item.itemId));
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between border border-white/15 bg-[#09111a] p-4"
                >
                  <div>
                    <div className="font-mono text-[10px] font-bold uppercase text-[#18e6b8]">
                      {item.kind}
                    </div>
                    <div className="mt-1 text-sm font-bold text-white">{item.nameJa}</div>
                    <div className="text-[11px] text-[#9fb2c5]">{item.subtitle}</div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-2.5">
                    <span className="font-mono text-xs font-bold text-white tabular-nums">
                      {item.kcCost.toLocaleString()} KC
                    </span>
                    {owned ? (
                      <span className="font-mono text-[11px] font-bold text-[#18e6b8]">OWNED ✓</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const res = purchaseAccessoryWithKc(item.id);
                          syncState(res.state);
                          if (res.ok) {
                            playUiSound('confirm');
                            flash(`「${item.nameJa}」を ${item.kcCost.toLocaleString()} KC で交換しました！`);
                          } else {
                            playUiSound('cancel');
                            flash(res.error || '交換できませんでした', 'err');
                          }
                        }}
                        className="cursor-pointer bg-[#ece8e1] px-3 py-1 text-[11px] font-bold text-[#0f1923] hover:bg-white"
                      >
                        交換する
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === PURCHASE HISTORY TAB === */}
      {subTab === 'history' && (
        <div className="border border-white/15 bg-[#0e1722]/90 p-5">
          <h3 className="mb-3 font-valorant text-2xl font-bold text-white">仮想通貨取引・アンロック履歴</h3>
          {!prog.purchaseHistory || prog.purchaseHistory.length === 0 ? (
            <div className="py-10 text-center font-mono text-xs text-[#9fb2c5]">
              まだストアでの購入履歴はありません。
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
                    <th className="py-2 text-right">残高</th>
                  </tr>
                </thead>
                <tbody>
                  {prog.purchaseHistory.map((tx) => (
                    <tr key={tx.id} className="border-b border-white/5">
                      <td className="py-2 pr-3 text-white/65">
                        {new Date(tx.timestamp).toLocaleString('ja-JP')}
                      </td>
                      <td className="py-2 pr-3 uppercase text-[#18e6b8]">{tx.itemType}</td>
                      <td className="py-2 pr-3 font-sans font-bold text-white">{tx.itemNameJa}</td>
                      <td className="py-2 pr-3 text-right font-bold text-[#ff4655]">
                        -{tx.cost.toLocaleString()} {tx.currency}
                      </td>
                      <td className="py-2 text-right text-white">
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

      {/* Bundle 3D Showcase Modal */}
      {bundlePreviewOpen && (
        <div className="fixed inset-0 z-[72] flex items-center justify-center bg-[#060b12]/90 p-4">
          <div className="w-full max-w-4xl border border-white/20 bg-[#0e1722] p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-valorant text-3xl font-bold text-white">
                {FEATURED_BUNDLE.nameJa} — 3D 収録プレビュー
              </h3>
              <button
                type="button"
                onClick={() => setBundlePreviewOpen(false)}
                className="cursor-pointer bg-[#ff4655] px-3 py-1 text-xs font-bold text-white"
              >
                閉じる
              </button>
            </div>
            <div className="mb-3 grid grid-cols-4 gap-2">
              {FEATURED_BUNDLE.showcaseWeapons.map((wId) => (
                <button
                  key={wId}
                  type="button"
                  onClick={() => setBundleWeapon(wId)}
                  className={`cursor-pointer border py-2 text-xs font-bold ${
                    bundleWeapon === wId ? 'border-[#18e6b8] bg-[#18e6b8]/18 text-white' : 'border-white/15 bg-[#09111a] text-[#9fb2c5]'
                  }`}
                >
                  {WEAPONS[wId].nameJa}
                </button>
              ))}
            </div>
            <div className="h-80 w-full border border-white/10 bg-[#081018]">
              <Suspense fallback={null}>
                <ModelPreview3D
                  mode="weapon"
                  agentId="jett"
                  weaponId={bundleWeapon}
                  skinId={bundleSkinId}
                  title={`${WEAPONS[bundleWeapon].name.toUpperCase()} · ${FEATURED_BUNDLE.nameJa}`}
                  subtitle="ドラッグ回転 / ホイールズーム"
                />
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* Offer 3D Inspector Modal */}
      {inspectOffer && (
        <div className="fixed inset-0 z-[72] flex items-center justify-center bg-[#060b12]/90 p-4">
          <div className="w-full max-w-3xl border border-white/20 bg-[#0e1722] p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] font-bold" style={{ color: inspectOffer.rarityColor }}>
                  {inspectOffer.rarity} · 3D INSPECTOR
                </div>
                <h3 className="font-valorant text-3xl font-bold text-white">
                  {inspectOffer.title} ({inspectOffer.jpTitle})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {!inspectOffer.purchased && (
                  <button
                    type="button"
                    onClick={() => {
                      const offer = inspectOffer;
                      setInspectOffer(null);
                      setConfirmModal({
                        kind: 'offer',
                        source: 'daily',
                        offer,
                        finalPrice: offer.basePriceVp,
                      });
                    }}
                    className="cursor-pointer bg-[#ece8e1] px-4 py-1.5 font-mono text-xs font-black text-[#0f1923]"
                  >
                    購入 ({inspectOffer.basePriceVp.toLocaleString()} VP)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setInspectOffer(null)}
                  className="cursor-pointer bg-[#ff4655] px-3 py-1.5 text-xs font-bold text-white"
                >
                  閉じる
                </button>
              </div>
            </div>
            <div className="h-80 w-full border border-white/10 bg-[#081018]">
              <Suspense fallback={null}>
                <ModelPreview3D
                  mode="weapon"
                  agentId="jett"
                  weaponId={inspectOffer.weaponId}
                  skinId={inspectOffer.skinId}
                  title={inspectOffer.title}
                  subtitle="ドラッグで360°回転"
                />
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-[#060b12]/90 p-4">
          <div className="w-full max-w-md border border-white/20 bg-[#101925] p-6 shadow-2xl">
            <div className="font-mono text-[10px] font-bold tracking-[0.24em] text-[#18e6b8]">
              CONFIRM PURCHASE · VIRTUAL CURRENCY
            </div>
            <h3 className="mt-1 font-valorant text-3xl font-bold text-white">
              {confirmModal.kind === 'bundle' ? FEATURED_BUNDLE.nameJa : confirmModal.offer.jpTitle}
            </h3>
            <p className="mt-2 text-xs text-[#9fb2c5]">
              ゲーム内の仮想ポイント（VP）を使用してアンロックします（実課金なし）。
            </p>
            <div className="mt-4 space-y-2 border border-white/10 bg-[#0a121b] p-3.5 font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-white/60">現在残高</span>
                <span className="font-bold text-white">{prog.vp.toLocaleString()} VP</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">必要VP</span>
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
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="cursor-pointer border border-white/20 bg-white/5 px-4 py-2 text-xs font-bold text-white"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmPurchase}
                className="cursor-pointer bg-[#ff4655] px-6 py-2 text-xs font-black text-white"
              >
                購入を確定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
