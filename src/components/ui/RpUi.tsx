import React, { useEffect, useState } from 'react';
import { audioEngine } from '../../game/audio';

export type RpButtonVariant = 'primary' | 'mint' | 'secondary' | 'back' | 'danger' | 'ghost';
export type RpButtonSize = 'sm' | 'md' | 'lg';

interface RpButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: RpButtonVariant;
  size?: RpButtonSize;
  silent?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<RpButtonVariant, string> = {
  primary:
    'rp-cta-primary bg-[#ff4655] text-white font-bold hover:bg-[#ff5a68] disabled:bg-[#ff4655]/40 disabled:text-white/60',
  mint:
    'rp-cta-mint bg-[#18e6b8] text-[#08121a] font-black hover:bg-[#52f2cd] disabled:bg-[#18e6b8]/35 disabled:text-[#08121a]/60',
  secondary:
    'border border-white/22 bg-[#142230]/90 text-[#ece8e1] font-bold hover:border-[#18e6b8] hover:text-[#18e6b8] hover:bg-[#192b3d] disabled:opacity-45',
  back:
    'border border-white/20 bg-white/[0.05] text-[#cbd5e1] font-bold hover:border-white/50 hover:text-white hover:bg-white/[0.1] disabled:opacity-45',
  danger:
    'border border-[#ff4655]/55 bg-[#2a1218]/85 text-[#ffb3ba] font-bold hover:bg-[#ff4655] hover:text-white disabled:opacity-45',
  ghost:
    'text-[#9fb2c5] font-bold hover:text-[#ece8e1] hover:bg-white/[0.06] disabled:opacity-45',
};

const SIZE_CLASSES: Record<RpButtonSize, string> = {
  sm: 'px-3 py-1.5 text-[11px] tracking-wider',
  md: 'px-4 py-2 text-xs tracking-wider',
  lg: 'px-7 py-2.5 font-valorant text-2xl leading-none tracking-[0.14em]',
};

export const RpButton: React.FC<RpButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  silent = false,
  fullWidth = false,
  className = '',
  onClick,
  onMouseEnter,
  disabled,
  type = 'button',
  children,
  ...rest
}) => {
  return (
    <button
      type={type}
      disabled={disabled}
      onMouseEnter={(e) => {
        if (!silent && !disabled) audioEngine.playUiHover();
        onMouseEnter?.(e);
      }}
      onClick={(e) => {
        if (!silent && !disabled) {
          if (variant === 'back') audioEngine.playUiBack();
          else if (variant === 'primary' || variant === 'mint') audioEngine.playUiConfirm();
          else audioEngine.playUiClick(true);
        }
        onClick?.(e);
      }}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors active:scale-[0.985] disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export interface RpTabItem<T extends string> {
  id: T;
  label: string;
  accent?: 'crimson' | 'mint' | 'gold';
  badge?: string | number;
}

interface RpTabsProps<T extends string> {
  items: RpTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
}

export function RpTabs<T extends string>({
  items,
  activeId,
  onChange,
  className = '',
}: RpTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`flex flex-wrap items-center gap-1 border-b border-white/12 ${className}`}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        const accentBorder =
          item.accent === 'crimson'
            ? 'border-[#ff4655] text-white'
            : item.accent === 'gold'
            ? 'border-amber-300 text-amber-200'
            : 'border-[#18e6b8] text-white';
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={active}
            onMouseEnter={() => audioEngine.playUiHover()}
            onClick={() => {
              audioEngine.playUiClick(true);
              onChange(item.id);
            }}
            className={`relative cursor-pointer border-b-2 px-3.5 py-2 text-xs font-bold tracking-wider whitespace-nowrap shrink-0 transition-colors ${
              active
                ? accentBorder
                : 'border-transparent text-[#8ea3b8] hover:text-[#ece8e1]'
            }`}
          >
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge !== 0 && (
              <span className="ml-1.5 font-mono text-[10px] font-bold text-[#ff4655] tabular-nums">
                ({item.badge})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface RpProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showPercent?: boolean;
  tone?: 'mint' | 'crimson' | 'gold' | 'gradient';
  heightClass?: string;
  className?: string;
}

export const RpProgressBar: React.FC<RpProgressBarProps> = ({
  value,
  max = 100,
  label,
  showPercent = false,
  tone = 'gradient',
  heightClass = 'h-1.5',
  className = '',
}) => {
  const pct = Math.max(0, Math.min(100, Math.round((value / Math.max(1, max)) * 100)));
  const fillClass =
    tone === 'mint'
      ? 'bg-[#18e6b8]'
      : tone === 'crimson'
      ? 'bg-[#ff4655]'
      : tone === 'gold'
      ? 'bg-amber-300'
      : 'bg-gradient-to-r from-[#ff4655] via-[#ece8e1] to-[#18e6b8]';
  return (
    <div className={`w-full ${className}`}>
      {(label || showPercent) && (
        <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
          <span className="truncate text-[#9fb2c5]">{label}</span>
          {showPercent && (
            <span className="font-mono font-bold text-[#ece8e1] tabular-nums">{pct}%</span>
          )}
        </div>
      )}
      <div className={`w-full overflow-hidden border border-white/15 bg-[#070c13] ${heightClass}`}>
        <div
          className={`h-full transition-[width] duration-200 ${fillClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

interface RpLoadingSpinnerProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const RpLoadingSpinner: React.FC<RpLoadingSpinnerProps> = ({
  label,
  size = 'md',
  className = '',
}) => {
  const dim = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-7 w-7' : 'h-4 w-4';
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`} role="status">
      <span
        className={`${dim} inline-block shrink-0 animate-spin rounded-full border-2 border-[#18e6b8]/25 border-t-[#18e6b8]`}
        aria-hidden="true"
      />
      {label && <span className="text-xs font-bold tracking-wider text-[#ece8e1]">{label}</span>}
    </div>
  );
};

interface RpErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

export const RpErrorBanner: React.FC<RpErrorBannerProps> = ({
  title,
  message,
  onRetry,
  retryLabel = '再試行',
  onDismiss,
  className = '',
}) => (
  <div
    role="alert"
    className={`flex flex-wrap items-center justify-between gap-3 border border-[#ff4655]/70 bg-[#250f15]/95 px-4 py-2.5 text-xs text-[#ffd0d4] ${className}`}
  >
    <div className="min-w-0 flex-1">
      {title && <div className="font-bold tracking-wider text-[#ff7380]">{title}</div>}
      <div className="leading-snug">{message}</div>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      {onRetry && (
        <RpButton variant="primary" size="sm" onClick={onRetry}>
          {retryLabel}
        </RpButton>
      )}
      {onDismiss && (
        <RpButton variant="back" size="sm" onClick={onDismiss}>
          閉じる
        </RpButton>
      )}
    </div>
  </div>
);

interface RpToastProps {
  message: string;
  tone?: 'info' | 'success' | 'error' | 'warning';
  onClose?: () => void;
}

export const RpToast: React.FC<RpToastProps> = ({ message, tone = 'info', onClose }) => {
  const toneStyles =
    tone === 'error'
      ? 'border-[#ff4655]/70 bg-[#1a0d12]/96 text-[#ff9aa3]'
      : tone === 'success'
      ? 'border-[#18e6b8]/70 bg-[#0b1919]/96 text-[#18e6b8]'
      : tone === 'warning'
      ? 'border-amber-400/70 bg-[#1d170b]/96 text-amber-200'
      : 'border-white/25 bg-[#0c1520]/96 text-[#ece8e1]';
  return (
    <div
      role="status"
      className={`rp-drawer-enter flex items-center justify-between gap-3 border px-3.5 py-2.5 text-xs font-semibold shadow-2xl ${toneStyles}`}
    >
      <span className="leading-snug">{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer px-1 text-[11px] font-bold opacity-75 hover:opacity-100"
          aria-label="通知を閉じる"
        >
          ✕
        </button>
      )}
    </div>
  );
};

interface RpTooltipProps {
  content: string;
  children: React.ReactNode;
  className?: string;
}

export const RpTooltip: React.FC<RpTooltipProps> = ({ content, children, className = '' }) => {
  const [open, setOpen] = useState(false);
  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[240px] -translate-x-1/2 border border-white/20 bg-[#080f18]/98 px-2.5 py-1.5 text-center text-[11px] font-medium leading-snug text-[#ece8e1] shadow-xl"
        >
          {content}
        </span>
      )}
    </span>
  );
};

interface RpDropdownOption {
  value: string;
  label: string;
}

interface RpDropdownProps {
  label?: string;
  value: string;
  options: RpDropdownOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export const RpDropdown: React.FC<RpDropdownProps> = ({
  label,
  value,
  options,
  onChange,
  disabled = false,
  className = '',
}) => (
  <label className={`flex flex-col gap-1 ${className}`}>
    {label && <span className="text-[11px] font-bold tracking-wider text-[#9fb2c5]">{label}</span>}
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => {
        audioEngine.playUiClick(true);
        onChange(e.target.value);
      }}
      className="cursor-pointer border border-white/20 bg-[#0b141f] px-3 py-1.5 text-xs font-bold text-[#ece8e1] transition-colors hover:border-[#18e6b8]/60 focus:border-[#18e6b8] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value} className="bg-[#0b141f] text-[#ece8e1]">
          {opt.label}
        </option>
      ))}
    </select>
  </label>
);

interface RpModalProps {
  open: boolean;
  onClose: () => void;
  kicker?: string;
  title: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const RpModal: React.FC<RpModalProps> = ({
  open,
  onClose,
  kicker,
  title,
  maxWidthClass = 'max-w-md',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#060a10]/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`rp-screen-enter w-full ${maxWidthClass} border border-white/20 bg-[#0f1924] p-6 text-[#ece8e1] shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/12 pb-3">
          <div>
            {kicker && (
              <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#18e6b8]">
                {kicker}
              </div>
            )}
            <h3 className="mt-0.5 font-valorant text-3xl font-bold tracking-wider text-white">
              {title}
            </h3>
          </div>
          <RpButton variant="ghost" size="sm" onClick={onClose} aria-label="閉じる">
            ✕
          </RpButton>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
};

interface RpConfirmDialogProps {
  open: boolean;
  title: string;
  kicker?: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const RpConfirmDialog: React.FC<RpConfirmDialogProps> = ({
  open,
  title,
  kicker = 'CONFIRMATION',
  description,
  confirmLabel = '確定する',
  cancelLabel = 'キャンセル',
  danger = true,
  onConfirm,
  onCancel,
}) => (
  <RpModal open={open} onClose={onCancel} kicker={kicker} title={title}>
    <p className="text-xs leading-relaxed text-[#9fb2c5]">{description}</p>
    <div className="mt-5 flex justify-end gap-2.5">
      <RpButton variant="back" size="md" onClick={onCancel}>
        {cancelLabel}
      </RpButton>
      <RpButton variant={danger ? 'primary' : 'mint'} size="md" onClick={onConfirm}>
        {confirmLabel}
      </RpButton>
    </div>
  </RpModal>
);

export interface RpPlayerCardProps {
  name: string;
  tag?: string;
  level?: number;
  rankName?: string;
  rankColor?: string;
  rankImageUrl?: string;
  rrText?: string;
  titleText?: string;
  bannerFrom?: string;
  bannerTo?: string;
  bannerImageUrl?: string;
  agentPortraitUrl?: string;
  isLeader?: boolean;
  isReady?: boolean;
  onToggleReady?: () => void;
  isBot?: boolean;
  isSelf?: boolean;
  connectionLabel?: string;
  inviting?: boolean;
  empty?: boolean;
  emptyHint?: string;
  onInviteClick?: () => void;
  onEditProfileClick?: () => void;
  editableName?: boolean;
  onNameChange?: (name: string) => void;
  featured?: boolean;
  badgeText?: string;
}

export const RpPlayerCard: React.FC<RpPlayerCardProps> = ({
  name,
  tag,
  level,
  rankName,
  rankColor = '#18e6b8',
  rankImageUrl,
  rrText,
  titleText,
  bannerFrom = '#192a3d',
  bannerTo = '#0b141f',
  bannerImageUrl,
  agentPortraitUrl,
  isLeader = false,
  isReady = false,
  onToggleReady,
  isBot = false,
  isSelf = false,
  connectionLabel,
  inviting = false,
  empty = false,
  emptyHint = 'パーティーに招待',
  onInviteClick,
  onEditProfileClick,
  editableName = false,
  onNameChange,
  featured = false,
  badgeText,
}) => {
  const [portraitFailed, setPortraitFailed] = React.useState(false);

  if (empty) {
    return (
      <button
        type="button"
        title={emptyHint}
        onMouseEnter={() => audioEngine.playUiHover()}
        onClick={() => {
          audioEngine.playUiClick(true);
          onInviteClick?.();
        }}
        className="group relative flex h-[300px] w-full cursor-pointer flex-col items-center justify-center border border-white/14 bg-[#071624]/18 px-3 text-center transition-colors hover:border-[#2ee6c4]/60 hover:bg-[#0c2235]/35 sm:h-[346px]"
      >
        <span className="text-2xl font-extralight leading-none text-white/45 transition-transform duration-150 group-hover:scale-110 group-hover:text-[#2ee6c4]">
          +
        </span>
        <span className="mt-2 text-[10px] font-semibold tracking-wider text-[#9fb2c5] opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          {inviting ? '招待送信中...' : emptyHint}
        </span>
      </button>
    );
  }

  const cardHeightClass = featured
    ? 'h-[330px] sm:h-[372px]'
    : 'h-[300px] sm:h-[346px]';

  return (
    <div className={`relative flex w-full select-none flex-col items-center ${cardHeightClass}`}>
      {/* Top thin mint highlight rule matching VALORANT Lobby Card */}
      <div
        className={`h-[2px] w-full ${
          featured || isReady ? 'bg-[#36ebc5]' : 'bg-white/30'
        }`}
      />

      {/* Main Rectangular Player Card Artwork */}
      <div
        className={`relative mt-1.5 flex w-full flex-1 flex-col overflow-hidden border bg-[#0e1a27] shadow-[0_20px_50px_rgba(0,0,0,0.58)] ${
          featured ? 'border-[#6b8399]/75' : 'border-white/20'
        }`}
      >
        {/* Card Gradient & Atmospheric Art */}
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(170deg, ${bannerFrom} 0%, ${bannerTo} 100%)`,
          }}
        />
        {bannerImageUrl && (
          <img
            src={bannerImageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        {agentPortraitUrl && !portraitFailed && (
          <img
            src={agentPortraitUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setPortraitFailed(true)}
            className="pointer-events-none absolute inset-x-0 bottom-4 mx-auto h-[94%] w-full object-cover object-top opacity-92 transition-transform duration-300"
          />
        )}
        {(!agentPortraitUrl || portraitFailed) && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25">
            <div className="h-24 w-24 rotate-45 border-2 border-[#e6e7b8]/50 bg-white/5" />
          </div>
        )}

        {/* Warm cinematic rim vignette like VALORANT Lobby Banner */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,140,95,0.14) 0%, rgba(10,18,28,0.06) 42%, rgba(7,13,20,0.86) 94%)',
          }}
        />

        {/* Subtle Top Metadata Overlay (hover-clean, no bulky boxes) */}
        <div className="relative z-10 flex items-center justify-between px-2 pt-1.5 font-mono text-[9px] font-semibold tracking-wider text-white/75">
          <span className="drop-shadow">
            {isLeader ? '★ PARTY LEADER' : isBot ? 'AI BOT' : badgeText || ''}
          </span>
          {level !== undefined && <span className="drop-shadow">LV.{level}</span>}
        </div>

        {/* Ready Status Label positioned right above Nameplate */}
        <div className="relative z-10 mt-auto flex flex-col items-center pb-1.5">
          {onToggleReady ? (
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(true);
                onToggleReady();
              }}
              className="cursor-pointer px-2 py-0.5 text-[11px] font-semibold tracking-wider text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] transition-colors hover:text-[#36ebc5]"
              title="準備状態を切り替え"
            >
              {isReady ? '準備完了' : '準備待機中'}
            </button>
          ) : (
            <div className="text-[11px] font-semibold tracking-wider text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {isReady ? '準備完了' : connectionLabel || (isBot ? 'AI待機' : '待機中')}
            </div>
          )}
        </div>

        {/* Signature VALORANT Cream-Yellow Nameplate Bar */}
        <div
          className={`relative z-20 flex w-full items-center justify-center gap-1.5 px-2 py-[5px] ${
            isSelf || featured
              ? 'bg-[#e6e7b8] text-[#111923]'
              : 'bg-[#d0d7df] text-[#0f1923]'
          }`}
        >
          <span className="text-[9px] leading-none opacity-80">◆</span>
          {editableName && onNameChange ? (
            <input
              type="text"
              maxLength={16}
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              aria-label="プレイヤー名"
              className="w-full max-w-[140px] bg-transparent text-center text-[13px] font-bold leading-none tracking-wide text-[#111923] focus:outline-none"
            />
          ) : (
            <span className="truncate text-[13px] font-bold leading-none tracking-wide">
              {name}
            </span>
          )}
        </div>
      </div>

      {/* Lower Tapered V-Point Section + Title + Glowing Side Wings + Overlapping Rank Crest */}
      <div className="relative flex h-[92px] w-full flex-col items-center">
        {/* Tapered V background plate */}
        <div
          className="flex h-[74px] w-full flex-col items-center border-x border-[#566b80]/55 bg-gradient-to-b from-[#233242]/92 to-[#13202c]/95 pt-1.5"
          style={{
            clipPath: 'polygon(0 0, 100% 0, 100% 34%, 50% 100%, 0 34%)',
          }}
        >
          {onEditProfileClick ? (
            <button
              type="button"
              onClick={onEditProfileClick}
              title={tag ? `${tag} · プロフィール編集` : 'プロフィール編集'}
              className="cursor-pointer truncate px-3 text-[11px] font-medium tracking-wide text-[#cbd5e1] transition-colors hover:text-[#36ebc5]"
            >
              {titleText || tag || 'RECRUIT'}
            </button>
          ) : (
            <div className="truncate px-3 text-[11px] font-medium tracking-wide text-[#cbd5e1]">
              {titleText || tag || 'VANGUARD'}
            </div>
          )}
        </div>

        {/* Glowing Diagonal Pale-Gold Chevron Wings flanking the V-slope */}
        <div
          className="pointer-events-none absolute left-[10%] top-[43px] h-[6px] w-[26%] rotate-[34deg] bg-[#f7f2c9] shadow-[0_0_12px_rgba(247,242,201,0.75)]"
          style={{ clipPath: 'polygon(0 0, 88% 0, 100% 100%, 12% 100%)' }}
        />
        <div
          className="pointer-events-none absolute right-[10%] top-[43px] h-[6px] w-[26%] -rotate-[34deg] bg-[#f7f2c9] shadow-[0_0_12px_rgba(247,242,201,0.75)]"
          style={{ clipPath: 'polygon(12% 0, 100% 0, 88% 100%, 0 100%)' }}
        />

        {/* Overlapping Rank Emblem Crest at the V Apex */}
        <div className="relative z-20 -mt-[34px] flex flex-col items-center">
          <button
            type="button"
            onClick={onEditProfileClick}
            title={
              rankName
                ? `${rankName}${rrText ? ` (${rrText})` : ''}`
                : tag || 'ランク・プロフィール'
            }
            className="flex h-10 w-10 cursor-pointer items-center justify-center border border-[#5f7489]/80 bg-[#0d1722]/95 shadow-[0_6px_18px_rgba(0,0,0,0.75)] transition-transform hover:scale-105"
            style={{
              clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
            }}
          >
            {rankImageUrl ? (
              <img
                src={rankImageUrl}
                alt={rankName || 'Rank'}
                draggable={false}
                className="h-7 w-7 object-contain"
              />
            ) : (
              <span
                className="font-valorant text-xs font-bold"
                style={{ color: rankColor }}
              >
                RP
              </span>
            )}
          </button>
          <span className="mt-1 text-[9px] text-white/45" aria-hidden="true">
            🔇
          </span>
        </div>
      </div>
    </div>
  );
};

interface RpCharacterCardProps {
  name: string;
  roleLabel: string;
  iconUrl: string;
  selected?: boolean;
  taken?: boolean;
  takenLabel?: string;
  disabled?: boolean;
  onClick?: () => void;
  onMouseEnter?: () => void;
}

export const RpCharacterCard: React.FC<RpCharacterCardProps> = ({
  name,
  roleLabel,
  iconUrl,
  selected = false,
  taken = false,
  takenLabel,
  disabled = false,
  onClick,
  onMouseEnter,
}) => (
  <button
    type="button"
    disabled={disabled || taken}
    title={taken && takenLabel ? `${name} (${takenLabel})` : `${name} (${roleLabel})`}
    onMouseEnter={() => {
      if (!disabled && !taken) audioEngine.playUiHover();
      onMouseEnter?.();
    }}
    onClick={() => {
      if (disabled || taken) return;
      audioEngine.playUiClick(true);
      onClick?.();
    }}
    className={`group relative aspect-square overflow-hidden border transition-colors ${
      taken
        ? 'cursor-not-allowed border-white/12 bg-[#090e15]/75 opacity-38 grayscale'
        : selected
        ? 'cursor-pointer border-[#18e6b8] bg-[#1a3a4a]/70 ring-1 ring-[#18e6b8]'
        : disabled
        ? 'cursor-not-allowed border-white/20 bg-[#0d1621]/65 opacity-75'
        : 'cursor-pointer border-white/25 bg-[#0e1824]/80 hover:border-white hover:bg-[#192b3d]'
    }`}
  >
    <img
      src={iconUrl}
      alt={name}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="h-full w-full object-contain object-bottom transition-transform duration-150 group-hover:scale-105"
    />
    <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-[#080f18]/88 px-1 py-0.5 text-center text-[9px] font-bold tracking-wide text-[#ece8e1]">
      {taken && takenLabel ? takenLabel : name}
    </span>
    {selected && !taken && (
      <span className="pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 bg-[#18e6b8]" />
    )}
  </button>
);
