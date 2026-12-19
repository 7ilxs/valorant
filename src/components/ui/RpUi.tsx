import React, { useEffect, useState } from 'react';
import { audioEngine } from '../../game/audio';
import { getPlayerCardById, PlayerCardItem } from '../../game/progressionStore';
import { PlayerCardBannerArt } from '../ValorantArt';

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
  playerCard?: PlayerCardItem;
  onCustomizeBannerClick?: () => void;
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
  onRankClick?: () => void;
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
  bannerFrom = '#4c131d',
  bannerTo = '#110b12',
  bannerImageUrl,
  playerCard,
  onCustomizeBannerClick,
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
  onRankClick,
  editableName = false,
  onNameChange,
  featured = false,
  badgeText,
}) => {
  const [portraitFailed, setPortraitFailed] = React.useState(false);
  const [micMuted, setMicMuted] = React.useState(true);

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
        className="group relative flex h-full w-full cursor-pointer items-center justify-center transition-transform duration-150 hover:-translate-y-0.5"
      >
        <div className="val-banner-pointed relative flex h-full w-full flex-col items-center justify-center bg-[#09121b]/82 px-3 text-center transition-colors group-hover:bg-[#10202e]/88">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <polygon
              points="0.6,0.5 99.4,0.5 99.4,80 50,99.4 0.6,80"
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              className="transition-colors group-hover:stroke-[#36ebc5]/60"
            />
            <polyline
              points="11,64 11,80 50,94.5 89,80 89,64"
              fill="none"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span className="relative z-10 text-2xl font-light leading-none text-white/50 transition-transform duration-150 group-hover:scale-110 group-hover:text-[#36ebc5]">
            +
          </span>
          <span className="relative z-10 mt-2 text-[10px] font-semibold tracking-wider text-[#9fb2c5] opacity-0 transition-opacity duration-150 group-hover:opacity-100">
            {inviting ? '招待送信中...' : emptyHint}
          </span>
        </div>
      </button>
    );
  }

  return (
    <div className="relative flex h-full w-full select-none flex-col items-center">
      {/* Top Centered Hexagonal Account Level Badge */}
      {level !== undefined && (
        <div
          className="val-hex-badge relative z-30 -mb-2.5 flex h-5 w-7 items-center justify-center bg-[#1e2d3b] ring-1 ring-white/40 shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
          title={`ACCOUNT LEVEL ${level}`}
        >
          <span className="font-mono text-[10px] font-extrabold text-[#ece8e1] tabular-nums">
            {level}
          </span>
        </div>
      )}

      {/* Top-Right 3-Bar Mint Network Ping Indicator */}
      <div
        className="pointer-events-none absolute right-1 top-1 z-30 flex items-end gap-[2px]"
        aria-hidden="true"
      >
        <span className="h-[5px] w-[3px] bg-[#18e6b8]" />
        <span className="h-[8px] w-[3px] bg-[#18e6b8]" />
        <span className="h-[11px] w-[3px] bg-[#18e6b8]" />
      </div>

      {/* Main Pointed V-Shaped VALORANT Player Banner */}
      <div
        className={`val-banner-pointed relative flex w-full min-h-0 flex-1 flex-col overflow-hidden bg-[#120b12] shadow-[0_22px_54px_rgba(0,0,0,0.68)] ${
          featured ? 'ring-1 ring-[#ff6a78]/45' : ''
        }`}
      >
        {/* Crisp V-pointed perimeter border */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-30 h-full w-full"
          aria-hidden="true"
        >
          <polygon
            points="0.6,0.5 99.4,0.5 99.4,80 50,99.4 0.6,80"
            fill="none"
            stroke={featured || isSelf ? 'rgba(255, 118, 128, 0.72)' : 'rgba(255, 255, 255, 0.28)'}
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Card Background Artwork: Custom Equipped PlayerCardBannerArt or fallback */}
        {playerCard ? (
          <PlayerCardBannerArt card={playerCard} variant="tall" />
        ) : (
          <>
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(180deg, ${bannerFrom} 0%, ${bannerTo} 72%, #1d090e 100%)`,
              }}
            />
            {bannerImageUrl && (
              <img
                src={bannerImageUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover opacity-32"
              />
            )}
            {agentPortraitUrl && !portraitFailed ? (
              <img
                src={agentPortraitUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setPortraitFailed(true)}
                className="pointer-events-none absolute inset-x-0 top-1 mx-auto h-[84%] w-full object-cover object-top opacity-90"
              />
            ) : (
              <PlayerCardBannerArt card={getPlayerCardById()} variant="tall" />
            )}
          </>
        )}

        {/* Top tiny role indicator if party leader or bot + optional banner customize button */}
        {(isLeader || isBot || badgeText || onCustomizeBannerClick) && (
          <div className="relative z-20 flex items-center justify-between px-2 pt-3 font-mono text-[9px] font-bold tracking-wider text-white/80">
            <span>{isLeader ? '★' : isBot ? 'AI' : badgeText || ''}</span>
            {onCustomizeBannerClick && (
              <button
                type="button"
                onMouseEnter={() => audioEngine.playUiHover()}
                onClick={() => {
                  audioEngine.playUiClick(true);
                  onCustomizeBannerClick();
                }}
                title="バナーをカスタマイズ"
                className="cursor-pointer border border-white/25 bg-[#09121b]/75 px-1.5 py-0.5 text-[9px] font-bold text-[#ece8e1] transition-colors hover:border-[#18e6b8] hover:text-[#18e6b8]"
              >
                バナー変更
              </button>
            )}
          </div>
        )}

        {/* Bottom Dark Gradient + Ready Line + Nameplate + Diagonal Gold Corner Wings */}
        <div className="relative z-20 mt-auto flex flex-col items-center">
          {/* Ready Text above crisp mint divider */}
          {onToggleReady ? (
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick(true);
                onToggleReady();
              }}
              className="mb-1 cursor-pointer text-[11px] font-bold tracking-wider text-[#e2fff9] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] hover:text-[#36ebc5]"
              title="準備状態を切り替え"
            >
              {isReady ? '準備完了' : '準備待機中'}
            </button>
          ) : (
            <div className="mb-1 text-[11px] font-bold tracking-wider text-[#e2fff9] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {isReady ? '準備完了' : connectionLabel || (isBot ? 'AI待機' : '待機中')}
            </div>
          )}

          {/* Crisp Mint Horizontal Rule */}
          <div
            className={`h-[2px] w-full ${
              isReady || featured || isSelf ? 'bg-[#18e6b8]' : 'bg-white/35'
            }`}
          />

          {/* Lower Dark V-Zone: Player Name, Gold Diagonal Wings, Mic Toggle & Optional Rank Crest */}
          <div className="relative flex h-[92px] w-full flex-col items-center bg-gradient-to-b from-[#0b1018]/92 via-[#150c12]/90 to-[#591622]/90 px-2 pt-2">
            {/* Player Name & Optional Title */}
            {editableName && onNameChange ? (
              <input
                type="text"
                maxLength={16}
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                aria-label="プレイヤー名"
                className="w-full max-w-[140px] bg-transparent text-center text-[13px] font-bold leading-tight tracking-wide text-[#e8cf8a] focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={onEditProfileClick}
                title={tag ? `${tag} · プロフィール編集` : titleText || name}
                className="max-w-full cursor-pointer truncate text-center text-[13px] font-bold leading-tight tracking-wide text-[#e8cf8a] hover:text-white"
              >
                {name}
              </button>
            )}

            {titleText && (
              <div className="mt-0.5 truncate text-[9px] font-medium tracking-wider text-white/55">
                {titleText}
              </div>
            )}

            {/* Gold Diagonal Corner Wings matching Screenshot 1 */}
            <div
              className="pointer-events-none absolute left-[12%] bottom-[22px] h-[16px] w-[18px] rotate-[34deg] bg-gradient-to-br from-[#e2b95b] to-[#9b7626] opacity-90"
              style={{ clipPath: 'polygon(0 0, 100% 25%, 100% 100%, 25% 100%)' }}
            />
            <div
              className="pointer-events-none absolute right-[12%] bottom-[22px] h-[16px] w-[18px] -rotate-[34deg] bg-gradient-to-bl from-[#e2b95b] to-[#9b7626] opacity-90"
              style={{ clipPath: 'polygon(0 25%, 100% 0, 75% 100%, 0 100%)' }}
            />

            {/* Mic Mute / Side-Member Rank Indicator Row at Apex */}
            <div
              className={`mt-auto flex items-center justify-center gap-2 ${
                rankImageUrl && (featured || isSelf) ? 'mb-6' : 'mb-3.5'
              }`}
            >
              {rankImageUrl && !isSelf && !featured && (
                <img
                  src={rankImageUrl}
                  alt={rankName || 'Rank'}
                  title={rankName ? `${rankName}${rrText ? ` (${rrText})` : ''}` : undefined}
                  className="h-5 w-5 object-contain"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick(true);
                  setMicMuted((m) => !m);
                }}
                title={micMuted ? 'マイクミュート中 (クリックで切替)' : 'マイク有効中'}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              >
                {micMuted ? (
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current">
                    <path d="M10 3a2.5 2.5 0 0 0-2.5 2.5v3.2l4.8 4.8A2.5 2.5 0 0 0 12.5 11V5.5A2.5 2.5 0 0 0 10 3Zm-5.3 1.3-1 1 2 2V9.5a4.3 4.3 0 0 0 3.6 4.2V16H7.5v1.5h5V16h-1.8v-2.3c.7-.1 1.4-.4 2-.8l2.6 2.6 1-1L4.7 4.3Z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-[#18e6b8]">
                    <path d="M10 2.5a2.8 2.8 0 0 0-2.8 2.8v4.2a2.8 2.8 0 0 0 5.6 0V5.3A2.8 2.8 0 0 0 10 2.5Zm-4.8 6.8H3.8a6.2 6.2 0 0 0 5.4 6.1V17.5h1.6v-2.1a6.2 6.2 0 0 0 5.4-6.1h-1.4a4.8 4.8 0 0 1-9.6 0Z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Prominent Bottom Rank Display anchored at Banner Apex */}
      {rankImageUrl && (featured || isSelf) && (
        <button
          type="button"
          onMouseEnter={() => audioEngine.playUiHover()}
          onClick={() => {
            audioEngine.playUiClick(true);
            (onRankClick ?? onEditProfileClick)?.();
          }}
          title={rankName ? `${rankName}${rrText ? ` (${rrText})` : ''}` : 'ランク詳細'}
          className="group relative z-30 -mt-7 flex shrink-0 cursor-pointer flex-col items-center focus:outline-none"
        >
          <div className="relative flex items-center justify-center">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-1 rounded-full opacity-45 blur-md transition-opacity group-hover:opacity-80"
              style={{ backgroundColor: rankColor }}
            />
            <img
              src={rankImageUrl}
              alt={rankName || 'Rank'}
              className="relative h-14 w-14 object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.9)] transition-transform duration-150 group-hover:scale-105 sm:h-16 sm:w-16"
            />
          </div>
          {rankName && (
            <span
              className="mt-0.5 text-center font-valorant text-sm font-black tracking-[0.12em] uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] sm:text-base"
              style={{ color: rankColor }}
            >
              {rankName}
            </span>
          )}
          {rrText && (
            <span className="font-mono text-[11px] font-bold tracking-wider text-[#ece8e1]/90 tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {rrText}
            </span>
          )}
        </button>
      )}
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
    className={`group relative block w-full overflow-hidden border p-0 transition-colors ${
      taken
        ? 'cursor-not-allowed border-white/12 bg-[#090e15]/75 opacity-38 grayscale'
        : selected
        ? 'cursor-pointer border-[#18e6b8] bg-[#1a3a4a]/70 ring-1 ring-[#18e6b8]'
        : disabled
        ? 'cursor-not-allowed border-white/20 bg-[#0d1621]/65 opacity-75'
        : 'cursor-pointer border-white/25 bg-[#0e1824]/80 hover:border-white hover:bg-[#192b3d]'
    }`}
  >
    <span aria-hidden="true" className="block w-full pt-[100%]" />
    <img
      src={iconUrl}
      alt={name}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-150 group-hover:scale-105"
    />
    <span className="pointer-events-none absolute inset-x-0 bottom-0 z-10 truncate bg-[#080f18]/88 px-1 py-0.5 text-center text-[9px] font-bold tracking-wide text-[#ece8e1]">
      {taken && takenLabel ? takenLabel : name}
    </span>
    {selected && !taken && (
      <span className="pointer-events-none absolute right-1 top-1 z-10 h-1.5 w-1.5 bg-[#18e6b8]" />
    )}
  </button>
);
