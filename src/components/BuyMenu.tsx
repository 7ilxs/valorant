import React, { useState } from 'react';
import {
  AGENTS,
  getAbilityCreditCost,
  SHIELD_OPTIONS,
  WEAPONS,
} from '../game/constants';
import { AbilityDef, AbilityKey, HudSnapshot, WeaponId } from '../game/types';
import {
  WEAPON_SKIN_THEMES,
  getWeaponSkinId,
  setAllWeaponsSkinId,
  setWeaponSkinId,
} from '../game/weaponSkinsData';
import { getWeaponChromaDef } from '../game/progressionStore';
import {
  OfficialAgentImg,
  OfficialWeaponIcon,
  ShieldCrestSvg,
} from './ValorantArt';

type BuyActionResult = void | { ok: boolean; reason?: string };

interface BuyMenuProps {
  hud: HudSnapshot;
  onBuyWeapon: (id: WeaponId) => BuyActionResult;
  onBuyShield: (id: 'light' | 'heavy') => BuyActionResult;
  onBuyAbility?: (key: AbilityKey) => BuyActionResult;
  onRefundWeapon?: (id: WeaponId) => BuyActionResult;
  onRefundShield?: () => BuyActionResult;
  onRefundAbility?: (key: AbilityKey) => BuyActionResult;
  onRequestWeapon?: (id: WeaponId) => BuyActionResult;
  onCancelWeaponRequest?: () => void;
  onBuyWeaponForAlly?: (requesterId: string) => BuyActionResult;
  onSkipBuy: () => void;
  onClose: () => void;
  onSendChat?: (text: string, channel: 'all' | 'team') => void;
}

const SIDEARM_IDS: WeaponId[] = ['classic', 'shorty', 'frenzy', 'ghost', 'sheriff'];
const SMG_IDS: WeaponId[] = ['stinger', 'spectre'];
const SHOTGUN_IDS: WeaponId[] = ['bucky', 'judge'];
const RIFLE_IDS: WeaponId[] = ['bulldog', 'guardian', 'phantom', 'vandal'];
const SNIPER_IDS: WeaponId[] = ['marshal', 'outlaw', 'operator'];
const HEAVY_IDS: WeaponId[] = ['ares', 'odin'];

type InspectTarget =
  | { kind: 'weapon'; id: WeaponId }
  | { kind: 'shield'; id: 'light' | 'heavy' }
  | { kind: 'ability'; ability: AbilityDef };

const BuyMenuInner: React.FC<BuyMenuProps> = ({
  hud,
  onBuyWeapon,
  onBuyShield,
  onBuyAbility,
  onRefundWeapon,
  onRefundShield,
  onRefundAbility,
  onRequestWeapon,
  onCancelWeaponRequest,
  onBuyWeaponForAlly,
  onSkipBuy,
  onClose,
  onSendChat,
}) => {
  const isDm = hud.mode === 'deathmatch';
  const isFreeBuy = isDm || hud.mode === 'practice' || Boolean(hud.customConfig?.unrestrictedBuy);
  const canBuy = isFreeBuy || hud.phase === 'buy';
  const isBuyPhaseRefundable = hud.phase === 'buy' && !isFreeBuy;
  const agentCfg = AGENTS[hud.playerAgent];
  const myId = hud.myClientId || 'player';
  const activeRequests = hud.weaponRequests || [];
  const myRequest = activeRequests.find((r) => r.requesterId === myId) || null;

  const [inspect, setInspect] = useState<InspectTarget>(() => ({
    kind: 'weapon',
    id: hud.primaryWeapon || (hud.hasSecondaryWeapon !== false ? hud.secondaryWeapon : null) || 'vandal',
  }));
  const [statusNotice, setStatusNotice] = useState<{ text: string; tone: 'info' | 'ok' | 'error' }>({
    text: isDm
      ? 'FREE ARSENAL READY'
      : hud.phase === 'buy'
      ? '購入フェーズ中 — 右クリックで売却 / 武器リクエスト可'
      : '交戦中 — 購入・売却ロック',
    tone: hud.phase === 'buy' || isFreeBuy ? 'info' : 'error',
  });
  const [, setSkinRefreshTick] = useState<number>(0);

  // Estimate guaranteed minimum next-round credits (Loss +1900 / Win +3000)
  const minNextRound = Math.min(9000, hud.credits + 1900);
  const winNextRound = Math.min(9000, hud.credits + 3000);

  const reportActionResult = (res: BuyActionResult, successText: string) => {
    if (res && typeof res === 'object' && 'ok' in res) {
      if (res.ok) {
        setStatusNotice({ text: successText, tone: 'ok' });
      } else {
        setStatusNotice({ text: res.reason || '操作を実行できませんでした', tone: 'error' });
      }
      return;
    }
    setStatusNotice({ text: successText, tone: 'ok' });
  };

  const handleBuyWeaponClick = (wId: WeaponId) => {
    const res = onBuyWeapon(wId);
    setInspect({ kind: 'weapon', id: wId });
    reportActionResult(res, `${WEAPONS[wId].name} を購入しました`);
  };

  const handleRefundWeaponClick = (wId: WeaponId) => {
    if (!isBuyPhaseRefundable) {
      setStatusNotice({ text: '購入フェーズ終了後は売却できません', tone: 'error' });
      return;
    }
    const res = onRefundWeapon?.(wId);
    reportActionResult(res, `${WEAPONS[wId].name} を売却（全額返金）しました`);
  };

  const handleBuyShieldClick = (tier: 'light' | 'heavy') => {
    const res = onBuyShield(tier);
    setInspect({ kind: 'shield', id: tier });
    reportActionResult(res, `${tier === 'heavy' ? 'ヘビー' : 'ライト'}シールドを購入しました`);
  };

  const handleRefundShieldClick = () => {
    if (!isBuyPhaseRefundable) {
      setStatusNotice({ text: '購入フェーズ終了後は売却できません', tone: 'error' });
      return;
    }
    const res = onRefundShield?.();
    reportActionResult(res, 'シールドを売却（全額返金）しました');
  };

  const handleBuyAbilityClick = (ab: AbilityDef) => {
    setInspect({ kind: 'ability', ability: ab });
    if (ab.key === 'X' || !canBuy) return;
    const res = onBuyAbility?.(ab.key);
    reportActionResult(res, `[${ab.key}] ${ab.nameJa} チャージを購入しました`);
  };

  const handleRefundAbilityClick = (ab: AbilityDef) => {
    if (!isBuyPhaseRefundable) return;
    const res = onRefundAbility?.(ab.key);
    reportActionResult(res, `[${ab.key}] ${ab.nameJa} チャージを売却しました`);
  };

  const handleRequestWeaponClick = (wId: WeaponId) => {
    if (hud.mode !== 'tactical' || hud.phase !== 'buy') return;
    const res = onRequestWeapon?.(wId);
    setInspect({ kind: 'weapon', id: wId });
    reportActionResult(res, `${WEAPONS[wId].name} を味方にリクエストしました`);
  };

  const handleBuyForAllyClick = (requesterId: string, requesterName: string, wId: WeaponId) => {
    const res = onBuyWeaponForAlly?.(requesterId);
    reportActionResult(res, `${requesterName} に ${WEAPONS[wId].name} を購入しました！`);
  };

  const handleRadioCallout = (label: string, message: string) => {
    onSendChat?.(message, 'team');
    setStatusNotice({ text: label, tone: 'info' });
  };

  const isWeaponRefundable = (wId: WeaponId) =>
    isBuyPhaseRefundable &&
    (hud.refundableBuy?.primaryWeapon === wId || hud.refundableBuy?.secondaryWeapon === wId);

  const isShieldRefundable = (tier: 'light' | 'heavy') =>
    isBuyPhaseRefundable && hud.refundableBuy?.shieldTier === tier;

  const getRefundableAbilityCount = (key: AbilityKey) =>
    isBuyPhaseRefundable ? hud.refundableBuy?.abilityCharges?.[key]?.count ?? 0 : 0;

  const renderWeaponCard = (wId: WeaponId, heightClass = 'h-[68px]') => {
    const w = WEAPONS[wId];
    const owned =
      hud.primaryWeapon === wId ||
      (hud.hasSecondaryWeapon !== false && hud.secondaryWeapon === wId);
    const refundable = owned && isWeaponRefundable(wId);
    const cost = isFreeBuy ? 0 : w.cost;
    const affordable = canBuy && hud.credits >= cost;
    const canRequest =
      hud.mode === 'tactical' && hud.phase === 'buy' && !owned && cost > 0 && !isFreeBuy;
    const isMyRequested = myRequest?.weaponId === wId;
    const isHovered = inspect.kind === 'weapon' && inspect.id === wId;

    return (
      <div
        key={wId}
        onMouseEnter={() => setInspect({ kind: 'weapon', id: wId })}
        onContextMenu={(e) => {
          e.preventDefault();
          if (refundable) handleRefundWeaponClick(wId);
          else if (canRequest) handleRequestWeaponClick(wId);
        }}
        className={`group relative w-full ${heightClass} px-2.5 py-1.5 text-left border transition-all flex flex-col justify-between ${
          owned
            ? 'border-[#18E6B8] bg-gradient-to-t from-[#18E6B8]/25 via-[#1a4944]/55 to-[#12262a]/60 shadow-[inset_0_0_16px_rgba(24,230,184,0.18)]'
            : isMyRequested
            ? 'border-[#ECE8A1] bg-[#2e2b18]/75'
            : isHovered && affordable
            ? 'border-[#d6e4df]/75 bg-[#2d3d47]/80'
            : affordable
            ? 'border-white/14 bg-[#1c2630]/74 hover:border-white/40 hover:bg-[#263541]/82'
            : 'border-white/10 bg-[#101720]/70 opacity-65 hover:opacity-90'
        }`}
      >
        {/* Main Click-to-Buy Layer */}
        <button
          type="button"
          onClick={() => {
            if (affordable && !owned) handleBuyWeaponClick(wId);
            else setInspect({ kind: 'weapon', id: wId });
          }}
          className={`flex-1 flex flex-col justify-between w-full text-left ${
            affordable || owned ? 'cursor-pointer' : 'cursor-default'
          }`}
        >
          <div className="flex-1 flex items-center justify-center px-1">
            <OfficialWeaponIcon
              weaponId={wId}
              variant="display"
              invertToWhite
              className="h-7 max-h-8 w-auto max-w-[132px] text-[#ECE8E1] drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] transition-transform duration-150 group-hover:scale-105"
            />
          </div>

          <div className="flex items-end justify-between gap-1 leading-none">
            <div>
              <div className="font-valorant text-[11px] font-bold uppercase tracking-[0.08em] text-[#ece8e1]">
                {w.name}
              </div>
              <div
                className={`font-mono text-[10px] font-bold tracking-wider tabular-nums mt-0.5 ${
                  owned
                    ? 'text-[#18E6B8]'
                    : isMyRequested
                    ? 'text-[#ECE8A1]'
                    : 'text-[#dce5e3]/90'
                }`}
              >
                {owned
                  ? 'OWNED'
                  : isMyRequested
                  ? 'REQUESTED'
                  : cost === 0
                  ? 'FREE'
                  : `¤${cost.toLocaleString()}`}
              </div>
            </div>
          </div>
        </button>

        {/* Buy-Phase Full Refund / Sell Button (Right-click or Click) */}
        {refundable && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleRefundWeaponClick(wId);
            }}
            title="右クリックでも売却（全額返金）可能"
            className="absolute right-1.5 top-1.5 z-10 cursor-pointer border border-[#FF4655]/80 bg-[#2b1016]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#ff8a94] hover:bg-[#FF4655] hover:text-white transition-colors"
          >
            売却
          </button>
        )}

        {/* Buy-Phase Weapon Request Button (Right-click or Click) */}
        {!refundable && canRequest && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isMyRequested) onCancelWeaponRequest?.();
              else handleRequestWeaponClick(wId);
            }}
            title="右クリックでも味方に購入リクエスト可能"
            className={`absolute right-1 top-1 z-10 cursor-pointer border px-1.5 py-0.5 font-mono text-[8px] font-bold transition-colors ${
              isMyRequested
                ? 'border-[#ECE8A1] bg-[#ECE8A1]/25 text-[#ECE8A1]'
                : 'border-white/25 bg-[#0c1622]/85 text-white/75 opacity-0 group-hover:opacity-100 hover:border-[#00F5D4] hover:text-[#00F5D4]'
            }`}
          >
            {isMyRequested ? '取消' : '要求'}
          </button>
        )}
      </div>
    );
  };

  const renderCategoryHeader = (title: string) => (
    <div className="w-full py-1 text-center bg-[#18E6B8]/18 border border-[#18E6B8]/35 font-mono text-[10px] font-bold tracking-[0.2em] text-[#dcfaf3] uppercase">
      {title}
    </div>
  );

  // Right-side dynamic inspector content
  const inspectWeaponCfg =
    inspect.kind === 'weapon' ? WEAPONS[inspect.id] || WEAPONS.vandal : null;
  const activeSkinId = inspectWeaponCfg ? getWeaponSkinId(inspectWeaponCfg.id) : 'standard';

  return (
    <div
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto select-none px-4 py-2 text-[#ECE8E1] 2xl:items-center 2xl:py-3"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(12, 20, 30, 0.90) 0%, rgba(6, 11, 18, 0.95) 100%)',
      }}
    >
      <div className="my-auto w-full max-w-[1360px] flex flex-col gap-1.5 2xl:gap-2.5">
        {/* Top Economy & Owned Loadout Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border border-white/15 bg-[#121c26]/86 px-4 py-2">
          {/* Left: Current Credits + Min Next Round Guaranteed */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2.5">
              <OfficialAgentImg
                agentId={hud.playerAgent}
                alt={agentCfg.nameJa}
                className="h-10 w-10 border border-white/20 object-contain object-bottom"
              />
              <div>
                <div className="text-[10px] font-mono tracking-[0.18em] text-white/55">
                  CURRENT CREDITS · R{hud.roundNumber}
                </div>
                <div className="font-valorant text-2xl font-bold leading-none text-[#18E6B8] tabular-nums">
                  {isDm ? '¤ ∞' : `¤ ${hud.credits.toLocaleString()}`}
                </div>
              </div>
            </div>

            <div className="h-8 w-px bg-white/15" />

            <div>
              <div className="text-[10px] font-mono tracking-[0.16em] text-white/50">
                NEXT ROUND (最低 / 勝利時)
              </div>
              <div className="font-mono text-sm font-bold tabular-nums">
                {isDm ? (
                  <span className="text-[#ECE8A1]">¤ ∞</span>
                ) : (
                  <>
                    <span className="text-[#ECE8A1]">¤ {minNextRound.toLocaleString()}</span>
                    <span className="mx-1.5 text-white/30">/</span>
                    <span className="text-[#18E6B8]">¤ {winNextRound.toLocaleString()}</span>
                  </>
                )}
              </div>
            </div>

            <div className="hidden h-8 w-px bg-white/15 md:block" />

            {/* Owned Armor & Weapons Live Status */}
            <div className="hidden items-center gap-3 md:flex">
              <div className="flex items-center gap-1.5 border border-white/10 bg-white/[0.04] px-2.5 py-1">
                <ShieldCrestSvg
                  active={hud.shield > 0}
                  className={`h-4 w-4 ${hud.shield > 0 ? 'text-[#18E6B8]' : 'text-white/30'}`}
                />
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  {hud.shield}/{hud.maxShield || 50}
                </span>
              </div>
              <div className="flex items-center gap-2 border border-white/10 bg-white/[0.04] px-2.5 py-1">
                {hud.hasSecondaryWeapon !== false ? (
                  <OfficialWeaponIcon
                    weaponId={hud.secondaryWeapon}
                    variant="display"
                    invertToWhite
                    className="h-4 w-auto max-w-[46px] text-white"
                  />
                ) : (
                  <span className="font-mono text-[10px] text-white/35">—</span>
                )}
                {hud.primaryWeapon && (
                  <>
                    <span className="text-white/25">|</span>
                    <OfficialWeaponIcon
                      weaponId={hud.primaryWeapon}
                      variant="display"
                      invertToWhite
                      className="h-5 w-auto max-w-[74px] text-white"
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Status Notice, Radio Callouts, Timer, Close */}
          <div className="flex items-center gap-2">
            <span
              className={`hidden font-mono text-[10px] font-semibold lg:inline ${
                statusNotice.tone === 'error'
                  ? 'text-[#FF4655]'
                  : statusNotice.tone === 'ok'
                  ? 'text-[#18E6B8]'
                  : 'text-[#ECE8A1]'
              }`}
            >
              {statusNotice.text}
            </span>
            <div className="hidden items-center gap-1 xl:flex">
              <button
                type="button"
                onClick={() => handleRadioCallout("Callout: LET'S BUY", "LET'S BUY (フルバイ)")}
                className="cursor-pointer border border-white/20 bg-white/5 px-2 py-1 font-mono text-[9px] font-bold hover:bg-white/15"
              >
                BUY
              </button>
              <button
                type="button"
                onClick={() => handleRadioCallout("Callout: LET'S SAVE", "LET'S SAVE (エコ)")}
                className="cursor-pointer border border-white/20 bg-white/5 px-2 py-1 font-mono text-[9px] font-bold hover:bg-white/15"
              >
                SAVE
              </button>
            </div>
            {!isDm && (
              <span className="border border-white/15 bg-black/35 px-2.5 py-1 font-mono text-xs font-bold text-[#ECE8E1] tabular-nums">
                0:{Math.ceil(hud.phaseTimer).toString().padStart(2, '0')}
              </span>
            )}
            {!isDm && hud.phase === 'buy' && (
              <button
                type="button"
                onClick={onSkipBuy}
                className="cursor-pointer bg-[#18E6B8] hover:bg-[#49f3ce] text-[#091319] px-3 py-1 font-mono text-[10px] font-black tracking-wider uppercase transition-colors"
              >
                [F] 戦闘開始
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer border border-white/30 bg-[#17212b]/90 hover:border-[#FF4655] hover:text-[#FF4655] px-3 py-1 font-mono text-[10px] font-bold tracking-wider uppercase transition-colors"
            >
              [B/ESC] 閉じる
            </button>
          </div>
        </div>

        {/* Ally Team Economy & Loadout Strip */}
        {hud.mode === 'tactical' && (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
            {hud.scoreboard
              .filter((p) => p.team === hud.playerTeam)
              .slice(0, 5)
              .map((ally) => {
                const allyW = WEAPONS[ally.weaponId] || WEAPONS.classic;
                return (
                  <div
                    key={ally.id}
                    className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 text-[11px] ${
                      ally.isPlayer
                        ? 'border-[#18E6B8]/55 bg-[#122a30]/85'
                        : 'border-white/12 bg-[#0f1924]/82'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <OfficialAgentImg
                        agentId={ally.agentId}
                        variant="display"
                        alt={ally.name}
                        className="h-6 w-6 shrink-0 object-contain object-bottom"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="truncate font-bold text-[#ece8e1]">
                          {ally.name}
                        </div>
                        <div className="truncate font-mono text-[9px] text-[#9fb2c5]">
                          {allyW.name}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[10px] font-bold tabular-nums text-[#18E6B8]">
                      ¤{(ally.isPlayer ? hud.credits : ally.credits).toLocaleString()}
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {/* Team Weapon Requests Strip (Request & Buy-for-Ally) */}
        {activeRequests.length > 0 && hud.phase === 'buy' && (
          <div className="flex flex-wrap items-center gap-2 border border-[#00F5D4]/35 bg-[#10212b]/88 px-3.5 py-1.5">
            <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#00F5D4] uppercase">
              WEAPON REQUESTS
            </span>
            <div className="flex flex-wrap items-center gap-2 flex-1">
              {activeRequests.map((req) => {
                const isMine = req.requesterId === myId;
                const wCfg = WEAPONS[req.weaponId];
                const canAffordForAlly = !isMine && hud.credits >= req.cost;
                return (
                  <div
                    key={req.requesterId}
                    className="flex items-center gap-2 border border-white/15 bg-[#162835]/90 px-2.5 py-1"
                  >
                    <OfficialAgentImg
                      agentId={req.requesterAgent}
                      variant="display"
                      alt={req.requesterName}
                      className="h-6 w-6 object-contain object-bottom"
                    />
                    <div className="leading-tight">
                      <div className="font-display text-[11px] font-bold text-white">
                        {req.requesterName}
                        <span className="ml-1.5 font-mono text-[10px] text-[#ECE8A1]">
                          {wCfg?.name}
                        </span>
                      </div>
                      <div className="font-mono text-[9px] text-white/55 tabular-nums">
                        所持 ¤{req.requesterCredits.toLocaleString()} · 必要 ¤{req.cost.toLocaleString()}
                      </div>
                    </div>
                    {isMine ? (
                      <button
                        type="button"
                        onClick={() => onCancelWeaponRequest?.()}
                        className="ml-1 cursor-pointer border border-[#FF4655]/70 bg-[#2b1016]/85 px-2 py-0.5 font-mono text-[9px] font-bold text-[#ff8a94] hover:bg-[#FF4655] hover:text-white"
                      >
                        キャンセル
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAffordForAlly}
                        onClick={() =>
                          handleBuyForAllyClick(req.requesterId, req.requesterName, req.weaponId)
                        }
                        className={`ml-1 px-2.5 py-1 font-mono text-[10px] font-black tracking-wider transition-colors ${
                          canAffordForAlly
                            ? 'cursor-pointer bg-[#00F5D4] text-[#08131a] hover:bg-[#52ffea]'
                            : 'cursor-not-allowed border border-white/15 bg-white/5 text-white/35'
                        }`}
                      >
                        味方に購入 ¤{req.cost.toLocaleString()}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Authentic 4-Column Shop Grid + Right Hover-Spec Inspector */}
        <div className="grid grid-cols-12 gap-3 items-stretch">
          {/* 4-COLUMN SHOP AREA (10 cols) */}
          <div className="col-span-10 grid grid-cols-12 gap-2.5">
            {/* COLUMN 1: SIDEARMS (2 cols) */}
            <div className="col-span-2 flex flex-col gap-1.5">
              {renderCategoryHeader('サイドアーム')}
              <div className="flex flex-col gap-1.5 flex-1 justify-between">
                {SIDEARM_IDS.map((id) => renderWeaponCard(id, 'h-[62px] 2xl:h-[76px]'))}
              </div>
            </div>

            {/* COLUMN 2: SMGS & SHOTGUNS (2 cols) */}
            <div className="col-span-2 flex flex-col justify-between gap-2">
              <div className="flex flex-col gap-1.5">
                {renderCategoryHeader('SMG')}
                {SMG_IDS.map((id) => renderWeaponCard(id, 'h-[70px] 2xl:h-[86px]'))}
              </div>
              <div className="flex flex-col gap-1.5">
                {renderCategoryHeader('ショットガン')}
                {SHOTGUN_IDS.map((id) => renderWeaponCard(id, 'h-[70px] 2xl:h-[86px]'))}
              </div>
            </div>

            {/* COLUMN 3: RIFLES & SNIPERS / HEAVY (5 cols split internally so all real VALORANT weapons stay crisp) */}
            <div className="col-span-5 grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1.5">
                {renderCategoryHeader('ライフル')}
                <div className="flex flex-col justify-between gap-1.5 flex-1">
                  {RIFLE_IDS.map((id) => renderWeaponCard(id, 'h-[78px] 2xl:h-[94px]'))}
                </div>
              </div>
              <div className="flex flex-col justify-between gap-2">
                <div className="flex flex-col gap-1.5">
                  {renderCategoryHeader('スナイパー')}
                  {SNIPER_IDS.map((id) => renderWeaponCard(id, 'h-[58px] 2xl:h-[70px]'))}
                </div>
                <div className="flex flex-col gap-1.5">
                  {renderCategoryHeader('ヘビー')}
                  {HEAVY_IDS.map((id) => renderWeaponCard(id, 'h-[60px] 2xl:h-[72px]'))}
                </div>
              </div>
            </div>

            {/* COLUMN 4: ARMOR & ABILITIES (3 cols) */}
            <div className="col-span-3 flex flex-col justify-between gap-2">
              <div className="flex flex-col gap-1.5">
                {renderCategoryHeader('アーマー')}
                <div className="grid grid-cols-2 gap-1.5">
                  {SHIELD_OPTIONS.map((s) => {
                    const owned = hud.shield >= s.shield && hud.maxShield === s.shield;
                    const refundable = owned && isShieldRefundable(s.id);
                    const cost = isDm ? 0 : s.cost;
                    const affordable = canBuy && hud.credits >= cost && !owned;
                    const isHovered = inspect.kind === 'shield' && inspect.id === s.id;
                    return (
                      <div
                        key={s.id}
                        onMouseEnter={() => setInspect({ kind: 'shield', id: s.id })}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          if (refundable) handleRefundShieldClick();
                        }}
                        className={`relative min-h-[124px] 2xl:min-h-[152px] p-2 border transition-all flex flex-col justify-between text-left ${
                          owned
                            ? 'border-[#18E6B8] bg-gradient-to-t from-[#18E6B8]/25 via-[#1a4944]/55 to-[#12262a]/60'
                            : isHovered && affordable
                            ? 'border-[#d6e4df]/75 bg-[#2d3d47]/80'
                            : affordable
                            ? 'border-white/14 bg-[#1c2630]/74 hover:border-white/40'
                            : 'border-white/8 bg-[#101720]/65 opacity-45'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (affordable) handleBuyShieldClick(s.id);
                            else setInspect({ kind: 'shield', id: s.id });
                          }}
                          disabled={!affordable && !owned}
                          className={`flex-1 flex flex-col justify-between w-full text-left ${
                            affordable || owned ? 'cursor-pointer' : 'cursor-not-allowed'
                          }`}
                        >
                          <div className="flex-1 flex flex-col items-center justify-center gap-1">
                            <ShieldCrestSvg
                              active={true}
                              className="h-11 w-11 text-[#f4f7f6]"
                            />
                            {owned && (
                              <span className="font-mono text-[11px] font-bold text-[#18E6B8] tabular-nums">
                                {hud.shield}/{s.shield}
                              </span>
                            )}
                          </div>
                          <div className="leading-none">
                            <div className="font-valorant text-[11px] font-bold uppercase tracking-[0.06em] text-[#ece8e1]">
                              {s.id === 'light' ? 'LIGHT' : 'HEAVY'}
                            </div>
                            <div
                              className={`font-mono text-[10px] font-bold mt-0.5 tabular-nums ${
                                owned ? 'text-[#18E6B8]' : 'text-[#dce5e3]/90'
                              }`}
                            >
                              {owned ? 'OWNED' : cost === 0 ? 'FREE' : `¤${cost.toLocaleString()}`}
                            </div>
                          </div>
                        </button>
                        {refundable && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRefundShieldClick();
                            }}
                            className="absolute right-1 top-1 z-10 cursor-pointer border border-[#FF4655]/80 bg-[#2b1016]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#ff8a94] hover:bg-[#FF4655] hover:text-white"
                          >
                            売却
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 flex-1">
                {renderCategoryHeader('アビリティ (購入可)')}
                <div className="grid grid-cols-2 gap-1.5 flex-1">
                  {agentCfg.abilities.map((ab) => {
                    const st = hud.abilities.find((a) => a.key === ab.key);
                    const charges = st?.charges ?? 0;
                    const isUlt = ab.key === 'X';
                    const isFull = isUlt ? false : charges >= ab.maxCharges;
                    const unitCost = isFreeBuy
                      ? 0
                      : getAbilityCreditCost(ab.key, ab.effect, ab.creditCost);
                    const canBuyCharge =
                      !isUlt && canBuy && !isFull && hud.credits >= unitCost;
                    const refundableCount = getRefundableAbilityCount(ab.key);
                    const isSelected =
                      inspect.kind === 'ability' && inspect.ability.key === ab.key;
                    const pipCount = Math.min(8, Math.max(1, ab.maxCharges));
                    const pipSize = pipCount > 4 ? 'h-1 w-1' : 'h-1.5 w-1.5';
                    return (
                      <div
                        key={ab.key}
                        onMouseEnter={() => setInspect({ kind: 'ability', ability: ab })}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          if (refundableCount > 0) handleRefundAbilityClick(ab);
                        }}
                        className={`relative p-2 border transition-all flex flex-col justify-between text-left ${
                          isFull
                            ? 'border-[#18E6B8] bg-gradient-to-t from-[#18E6B8]/22 via-[#1a4944]/55 to-[#12262a]/60'
                            : isSelected
                            ? 'border-[#d6e4df]/75 bg-[#233742]/80'
                            : canBuyCharge
                            ? 'border-white/18 bg-[#182530]/75 hover:border-[#18E6B8]'
                            : 'border-white/10 bg-[#101720]/65 opacity-70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (canBuyCharge) handleBuyAbilityClick(ab);
                            else setInspect({ kind: 'ability', ability: ab });
                          }}
                          className={`flex-1 flex flex-col justify-between w-full text-left ${
                            canBuyCharge ? 'cursor-pointer' : 'cursor-default'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span className="font-mono text-[10px] font-bold text-[#18E6B8]">
                              [{ab.key}]
                            </span>
                            {!isUlt && (
                              <div className="flex gap-0.5">
                                {Array.from({ length: pipCount }).map((_, idx) => (
                                  <span
                                    key={idx}
                                    className={`${pipSize} rounded-full ${
                                      idx < charges ? 'bg-[#ECE8A1]' : 'bg-white/25'
                                    }`}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="my-1 flex justify-center">
                            <img
                              src={ab.iconUrl}
                              alt={ab.nameJa}
                              className="h-8 w-8 object-contain brightness-0 invert"
                            />
                          </div>
                          <div className="leading-none">
                            <div className="font-valorant text-[10px] font-bold text-white truncate">
                              {ab.nameJa}
                            </div>
                            <div
                              className={`font-mono text-[9px] mt-0.5 tabular-nums ${
                                isFull
                                  ? 'text-[#18E6B8]'
                                  : canBuyCharge
                                  ? 'text-[#ECE8A1]'
                                  : 'text-white/55'
                              }`}
                            >
                              {isUlt
                                ? `ULT ${hud.ultPoints ?? 0}/${
                                    hud.ultMaxPoints ?? agentCfg.ultPoints ?? ab.ultCost ?? 7
                                  }`
                                : isFull
                                ? 'FULL'
                                : unitCost === 0
                                ? `FREE (${charges}/${ab.maxCharges})`
                                : `¤${unitCost} (${charges}/${ab.maxCharges})`}
                            </div>
                          </div>
                        </button>
                        {refundableCount > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRefundAbilityClick(ab);
                            }}
                            title="右クリックでもアビリティ売却（返金）可能"
                            className="absolute right-1 top-1 z-10 cursor-pointer border border-[#FF4655]/80 bg-[#2b1016]/90 px-1 py-0.5 font-mono text-[8px] font-bold text-[#ff8a94] hover:bg-[#FF4655] hover:text-white"
                          >
                            売却
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT HOVER-SPEC & 3D SKIN INSPECTOR (2 cols) */}
          <div className="col-span-2 border border-white/15 bg-[#131c25]/86 p-3.5 flex flex-col justify-between">
            {inspect.kind === 'ability' ? (
              <div className="flex flex-col items-center text-center my-auto">
                <img
                  src={inspect.ability.iconUrl}
                  alt={inspect.ability.nameJa}
                  className="h-24 w-24 object-contain brightness-125 drop-shadow-[0_4px_16px_rgba(126,234,209,0.28)]"
                />
                <h3 className="mt-4 font-valorant text-2xl font-bold tracking-[0.08em] text-[#ece8e1]">
                  {inspect.ability.nameJa}
                </h3>
                <div className="font-mono text-[11px] font-bold text-[#7eead1]">
                  [{inspect.ability.key}] {inspect.ability.key === 'X' ? 'アルティメット' : inspect.ability.isSignature ? '固有アビリティ' : 'アビリティ'}
                </div>
                <div className="mt-1 font-mono text-[10px] text-[#ece8a1] tabular-nums">
                  {(() => {
                    const ab = inspect.ability;
                    if (ab.key === 'X') {
                      return `ULT ${agentCfg.ultPoints ?? ab.ultCost ?? 7} PT`;
                    }
                    const cost = getAbilityCreditCost(ab.key, ab.effect, ab.creditCost);
                    const costText =
                      ab.isSignature && cost > 0
                        ? `無料 (追加 ¤${cost})`
                        : cost === 0
                        ? '無料 / 固有'
                        : `¤${cost}`;
                    const cdText =
                      ab.rechargeType === 'kills'
                        ? ` · ${ab.killsToRecharge ?? 2}キル再チャージ`
                        : ab.rechargeType === 'cooldown' && ab.cooldown > 0
                        ? ` · CD ${ab.cooldown}s`
                        : '';
                    return `${costText} · 最大${ab.maxCharges}${cdText}`;
                  })()}
                </div>
                <div className="my-3 h-px w-full bg-white/15" />
                <p className="text-left text-xs leading-relaxed text-[#dce5e3]/90">
                  {inspect.ability.description}
                </p>
              </div>
            ) : inspect.kind === 'shield' ? (
              (() => {
                const s = SHIELD_OPTIONS.find((opt) => opt.id === inspect.id)!;
                return (
                  <div className="flex flex-col items-center text-center my-auto">
                    <ShieldCrestSvg active={true} className="h-24 w-24 text-[#f4f7f6]" />
                    <h3 className="mt-4 font-valorant text-2xl font-bold uppercase tracking-[0.12em] text-[#ece8e1]">
                      {s.id === 'light' ? 'LIGHT SHIELDS' : 'HEAVY SHIELDS'}
                    </h3>
                    <div className="font-mono text-xs font-bold text-[#7eead1]">
                      {s.nameJa} · ¤{s.cost}
                    </div>
                    <div className="my-3 h-px w-full bg-white/15" />
                    <div className="w-full space-y-2 text-left font-mono text-xs">
                      <div className="flex justify-between">
                        <span className="text-white/55">ARMOR HP</span>
                        <span className="font-bold text-[#ece8e1]">+{s.shield}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-white/55">ABSORPTION</span>
                        <span className="font-bold text-[#7eead1]">66% DAMAGE</span>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              inspectWeaponCfg && (
                <div className="flex flex-col justify-between h-full gap-2.5">
                  <div>
                    <div className="flex flex-col items-center border-b border-white/10 pb-2.5">
                      <OfficialWeaponIcon
                        weaponId={inspectWeaponCfg.id}
                        variant="display"
                        invertToWhite
                        className="h-12 w-auto max-w-[175px] text-[#ECE8E1]"
                      />
                      <div className="mt-2 font-valorant text-xl font-bold uppercase tracking-[0.1em] text-[#ECE8E1]">
                        {inspectWeaponCfg.name}
                      </div>
                      <div className="text-[10px] font-mono text-[#00F5D4]">
                        {inspectWeaponCfg.nameJa} · ¤{inspectWeaponCfg.cost.toLocaleString()}
                      </div>
                    </div>

                    {/* Weapon Specs */}
                    <div className="mt-2 space-y-1 font-mono text-[10px]">
                      <div className="flex justify-between border-b border-white/5 pb-0.5">
                        <span className="text-white/50">FIRE MODE</span>
                        <span className="text-[#18E6B8] uppercase">
                          {inspectWeaponCfg.fireMode === 'auto'
                            ? 'FULL AUTO'
                            : inspectWeaponCfg.hasBurst
                            ? 'SEMI / BURST'
                            : inspectWeaponCfg.fireMode.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-0.5">
                        <span className="text-white/50">FIRE RATE</span>
                        <span className="text-[#ECE8E1] tabular-nums">
                          {(inspectWeaponCfg.rpm / 60).toFixed(2)} / SEC
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-0.5">
                        <span className="text-white/50">RUN SPEED</span>
                        <span className="text-[#ECE8E1] tabular-nums">
                          {(inspectWeaponCfg.baseMoveSpeed ?? 5.4).toFixed(2)} M/S
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-0.5">
                        <span className="text-white/50">EQUIP / RELOAD</span>
                        <span className="text-[#ECE8E1] tabular-nums">
                          {inspectWeaponCfg.equipTime.toFixed(2)}s / {inspectWeaponCfg.reloadTime.toFixed(2)}s
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-0.5">
                        <span className="text-white/50">MAGAZINE</span>
                        <span className="text-[#ECE8E1] tabular-nums">
                          {inspectWeaponCfg.magSize} / {inspectWeaponCfg.reserveAmmo}
                        </span>
                      </div>
                      <div className="flex justify-between border-b border-white/5 pb-0.5">
                        <span className="text-white/50">WALL PEN</span>
                        <span className="text-[#ECE8E1] uppercase">
                          {inspectWeaponCfg.penetration || 'MEDIUM'}
                        </span>
                      </div>
                    </div>

                    {/* Exact Multi-Tier VALORANT Damage Matrix */}
                    {(() => {
                      const ranges = inspectWeaponCfg.damageRanges || [
                        {
                          maxDist: 999,
                          head: inspectWeaponCfg.damageHead,
                          body: inspectWeaponCfg.damageBody,
                          leg: inspectWeaponCfg.damageLeg,
                        },
                      ];
                      const colClass =
                        ranges.length === 1
                          ? 'grid-cols-2'
                          : ranges.length === 2
                            ? 'grid-cols-3'
                            : 'grid-cols-4';
                      let prevDist = 0;
                      return (
                        <div className="mt-2 border border-white/10 bg-[#0b121a]/85 p-2 font-mono text-[10px] tabular-nums">
                          <div
                            className={`grid ${colClass} text-white/45 border-b border-white/10 pb-0.5 mb-1`}
                          >
                            <span>ZONE</span>
                            {ranges.map((r, i) => {
                              const label =
                                r.maxDist >= 999
                                  ? prevDist === 0
                                    ? '0-50M'
                                    : `${prevDist}M+`
                                  : `${prevDist}-${r.maxDist}M`;
                              prevDist = r.maxDist;
                              return (
                                <span key={i} className="text-right">
                                  {label}
                                </span>
                              );
                            })}
                          </div>
                          <div className={`grid ${colClass}`}>
                            <span className="text-[#FF4655] font-bold">HEAD</span>
                            {ranges.map((r, i) => (
                              <span key={i} className="text-right font-bold text-[#ECE8E1]">
                                {r.head}
                              </span>
                            ))}
                          </div>
                          <div className={`grid ${colClass}`}>
                            <span className="text-white/75">BODY</span>
                            {ranges.map((r, i) => (
                              <span key={i} className="text-right font-bold text-[#ECE8E1]">
                                {r.body}
                              </span>
                            ))}
                          </div>
                          <div className={`grid ${colClass}`}>
                            <span className="text-white/50">LEGS</span>
                            {ranges.map((r, i) => (
                              <span key={i} className="text-right text-white/75">
                                {r.leg}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* 3D Weapon Skin Selector (Preserved!) */}
                  <div className="border border-white/10 bg-[#0b121a]/85 p-2">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-mono text-[9px] font-bold tracking-wider text-[#7eead1]">
                        3D SKIN · {getWeaponChromaDef(inspectWeaponCfg.id).nameJa}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAllWeaponsSkinId(activeSkinId);
                          setSkinRefreshTick((t) => t + 1);
                        }}
                        className="cursor-pointer border border-[#7eead1]/40 bg-[#7eead1]/15 px-1.5 py-0.5 text-[8px] font-bold text-[#7eead1] hover:bg-[#7eead1]/30"
                      >
                        全武器適用
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {WEAPON_SKIN_THEMES.map((skin) => {
                        const isSel = activeSkinId === skin.id;
                        return (
                          <button
                            key={skin.id}
                            type="button"
                            onClick={() => {
                              setWeaponSkinId(inspectWeaponCfg.id, skin.id);
                              setSkinRefreshTick((t) => t + 1);
                            }}
                            className={`cursor-pointer border px-1.5 py-1 text-left flex items-center gap-1 transition-colors ${
                              isSel
                                ? 'border-[#7eead1] bg-[#19343b]'
                                : 'border-white/10 bg-[#101824] hover:border-white/30'
                            }`}
                          >
                            <span
                              className="h-2 w-2 shrink-0"
                              style={{ backgroundColor: skin.rarityColor }}
                            />
                            <span className="truncate text-[9px] font-bold text-[#ece8e1]">
                              {skin.name.split(' // ')[0]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const BuyMenu = React.memo(BuyMenuInner, (prev, next) => {
  const a = prev.hud;
  const b = next.hud;
  if (
    a.credits !== b.credits ||
    a.phase !== b.phase ||
    Math.ceil(a.phaseTimer) !== Math.ceil(b.phaseTimer) ||
    a.primaryWeapon !== b.primaryWeapon ||
    a.secondaryWeapon !== b.secondaryWeapon ||
    a.hasSecondaryWeapon !== b.hasSecondaryWeapon ||
    a.shield !== b.shield ||
    a.maxShield !== b.maxShield ||
    a.playerAgent !== b.playerAgent ||
    a.mode !== b.mode ||
    a.roundNumber !== b.roundNumber ||
    a.ultPoints !== b.ultPoints ||
    a.refundableBuy !== b.refundableBuy ||
    a.weaponRequests !== b.weaponRequests ||
    a.abilities.length !== b.abilities.length
  ) {
    return false;
  }
  for (let i = 0; i < a.abilities.length; i++) {
    if (a.abilities[i].charges !== b.abilities[i].charges) return false;
  }
  return (
    prev.onClose === next.onClose &&
    prev.onBuyWeapon === next.onBuyWeapon &&
    prev.onBuyShield === next.onBuyShield &&
    prev.onBuyAbility === next.onBuyAbility &&
    prev.onRefundWeapon === next.onRefundWeapon &&
    prev.onRefundShield === next.onRefundShield &&
    prev.onRefundAbility === next.onRefundAbility &&
    prev.onRequestWeapon === next.onRequestWeapon &&
    prev.onCancelWeaponRequest === next.onCancelWeaponRequest &&
    prev.onBuyWeaponForAlly === next.onBuyWeaponForAlly &&
    prev.onSkipBuy === next.onSkipBuy &&
    prev.onSendChat === next.onSendChat
  );
});
