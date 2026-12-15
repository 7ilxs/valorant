import React, { useEffect, useState } from 'react';
import { MAPS_DATA } from '../game/mapsData';
import type { RoomInvite, SocialStateSnapshot, SocialStatus } from '../game/netTypes';
import { getPlayerCardById } from '../game/progressionStore';
import { RpButton, RpTabs, RpToast } from './ui/RpUi';
import { PlayerCardBannerArt } from './ValorantArt';

interface SocialPanelProps {
  open: boolean;
  onClose: () => void;
  socialState: SocialStateSnapshot | null;
  notice: { message: string; tone: 'info' | 'success' | 'error' } | null;
  activeRoomId: string | null;
  onSendFriendRequest: (query: string) => void;
  onRespondFriendRequest: (requestId: string, accept: boolean) => void;
  onRemoveFriend: (targetUserId: string) => void;
  onInviteFriendToParty: (targetUserId: string) => void;
  onInviteFriend: (targetUserId: string) => void;
  onJoinFriendRoom: (roomId: string) => void;
  onAcceptInvite: (invite: RoomInvite) => void;
  onDismissInvite: (inviteId: string) => void;
  onLeaveParty: () => void;
  onToggleAway: (away: boolean) => void;
  onEditProfile: () => void;
}

const statusMeta = (status: SocialStatus): { label: string; dot: string; text: string } => {
  if (status === 'in_lobby') return { label: 'ロビー待機中', dot: 'bg-[#18e6b8]', text: 'text-[#18e6b8]' };
  if (status === 'in_match') return { label: '試合中', dot: 'bg-[#ff4655]', text: 'text-[#ff7582]' };
  if (status === 'away') return { label: '離席中', dot: 'bg-[#f5c84c]', text: 'text-[#f5c84c]' };
  if (status === 'online') return { label: 'オンライン', dot: 'bg-emerald-400', text: 'text-emerald-300' };
  return { label: 'オフライン', dot: 'bg-slate-600', text: 'text-slate-400' };
};

export const SocialPanel: React.FC<SocialPanelProps> = ({
  open,
  onClose,
  socialState,
  notice,
  activeRoomId,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriend,
  onInviteFriendToParty,
  onInviteFriend,
  onJoinFriendRoom,
  onAcceptInvite,
  onDismissInvite,
  onLeaveParty,
  onToggleAway,
  onEditProfile,
}) => {
  const [tab, setTab] = useState<'friends' | 'requests' | 'online'>('friends');
  const [query, setQuery] = useState('');
  const [copiedTag, setCopiedTag] = useState(false);

  const me = socialState?.me;
  const friends = socialState?.friends || [];
  const incoming = socialState?.incomingRequests || [];
  const outgoing = socialState?.outgoingRequests || [];
  const onlineUsers = socialState?.onlineUsers || [];
  const invites = socialState?.pendingInvites || [];
  const party = socialState?.party;
  const partyMembers = party?.members || [];
  const isAway = me?.status === 'away';
  const backendMode = socialState?.backendMode || 'guest_offline';

  const friendIds = new Set(friends.map((f) => f.userId));
  const outgoingIds = new Set(outgoing.map((r) => r.toUserId));
  const partyMemberIds = new Set(partyMembers.map((m) => m.userId));

  // Auto-dismiss incoming party/room invite popups after a short interval
  useEffect(() => {
    if (invites.length === 0) return;
    const timers = invites.map((inv) =>
      window.setTimeout(() => {
        onDismissInvite(inv.id);
      }, 6500)
    );
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [invites, onDismissInvite]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onSendFriendRequest(query);
    setQuery('');
  };

  const handleCopyMyTag = () => {
    if (!me) return;
    navigator.clipboard?.writeText(me.displayTag).catch(() => {});
    setCopiedTag(true);
    window.setTimeout(() => setCopiedTag(false), 1800);
  };

  return (
    <>
      {/* Global Real-Time Incoming Party / Room Invite Toasts */}
      {(invites.length > 0 || (!open && notice)) && (
        <div className="fixed right-4 top-16 z-[70] flex w-80 flex-col gap-2">
          {!open && notice && <RpToast message={notice.message} tone={notice.tone} />}
          {invites.map((inv) => {
            const mapName = MAPS_DATA[inv.mapId]?.codename || inv.mapId.toUpperCase();
            const isPartyInvite = inv.kind === 'party';
            return (
              <div
                key={inv.id}
                className="rp-drawer-enter border border-[#18e6b8]/70 bg-[#0b131c]/96 p-3.5 text-[#ece8e1] shadow-2xl"
              >
                <div className="flex items-center justify-between text-[10px] font-bold tracking-widest text-[#18e6b8]">
                  <span>{isPartyInvite ? 'パーティー招待' : 'カスタムルーム招待'}</span>
                  {!isPartyInvite && (
                    <span className="font-mono-tabular text-white">{inv.roomId}</span>
                  )}
                </div>
                <div className="mt-1 text-xs font-bold text-white">
                  {inv.fromDisplayTag}{' '}
                  <span className="font-normal text-[#9fb2c5]">
                    {isPartyInvite ? 'からパーティー招待が届いています' : 'から対戦招待が届いています'}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#9fb2c5]">
                  {inv.mode === 'deathmatch' ? 'デスマッチ' : 'アンレート'} · {mapName}
                </div>
                <div className="mt-2.5 flex gap-2">
                  <RpButton
                    variant="mint"
                    size="sm"
                    fullWidth
                    onClick={() => onAcceptInvite(inv)}
                  >
                    {isPartyInvite ? '参加する' : '入室する'}
                  </RpButton>
                  <RpButton
                    variant="back"
                    size="sm"
                    onClick={() => onDismissInvite(inv.id)}
                  >
                    辞退
                  </RpButton>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-out Right Social / Friends Drawer */}
      {open && (
        <div
          role="dialog"
          aria-label="フレンドとパーティー"
          className="rp-drawer-enter fixed inset-y-0 right-0 z-[65] flex w-full max-w-sm flex-col border-l border-white/15 bg-[#0b131c]/98 text-[#ece8e1] shadow-2xl"
        >
          {/* Header & Own Player Name#TAG */}
          <div className="border-b border-white/15 bg-[#0f1923] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-valorant text-2xl font-bold tracking-wider text-white">
                  SOCIAL · フレンド
                </h2>
                <div className="text-[11px] text-[#8ea3b8]">
                  {backendMode === 'supabase'
                    ? 'オンライン接続済 (Supabase Realtime)'
                    : backendMode === 'local_ws'
                    ? 'ローカルサーバー接続中'
                    : 'オフライン / ゲストモード (ローカル状態)'}
                </div>
              </div>
              <RpButton variant="back" size="sm" onClick={onClose}>
                閉じる
              </RpButton>
            </div>

            {me && (
              <div className="mt-2.5 border border-white/12 bg-[#091017] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="relative h-9 w-9 shrink-0 overflow-hidden border border-[#ff4655]/80 bg-[#101c28]">
                      <PlayerCardBannerArt
                        card={getPlayerCardById(me.cardId)}
                        variant="badge"
                        showWatermark={false}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-block h-2 w-2 shrink-0 ${statusMeta(me.status).dot}`}
                        />
                        <span className="truncate font-mono-tabular text-xs font-bold text-[#18e6b8]">
                          {me.displayTag}
                        </span>
                      </div>
                      <div className={`mt-0.5 text-[11px] font-semibold ${statusMeta(me.status).text}`}>
                        {backendMode === 'guest_offline' ? 'オフライン (ゲスト)' : statusMeta(me.status).label}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <RpButton
                      variant="ghost"
                      size="sm"
                      onClick={() => onToggleAway(!isAway)}
                      className={`border px-2 py-1 text-[10px] ${
                        isAway
                          ? 'border-[#f5c84c]/60 bg-[#f5c84c]/15 text-[#f5c84c]'
                          : 'border-white/15 bg-white/5 text-[#9fb2c5]'
                      }`}
                    >
                      {isAway ? '離席解除' : '離席中'}
                    </RpButton>
                    <RpButton
                      variant="secondary"
                      size="sm"
                      onClick={onEditProfile}
                      className="px-2 py-1 text-[10px]"
                    >
                      ID編集
                    </RpButton>
                    <RpButton
                      variant="secondary"
                      size="sm"
                      onClick={handleCopyMyTag}
                      className="border-[#18e6b8]/45 px-2 py-1 text-[10px] text-[#18e6b8]"
                    >
                      {copiedTag ? '済' : 'コピー'}
                    </RpButton>
                  </div>
                </div>
              </div>
            )}

            {/* Current Party Roster */}
            {partyMembers.length > 0 && (
              <div className="mt-2 border border-[#18e6b8]/25 bg-[#0c1a24] px-2.5 py-2">
                <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-[#18e6b8]">
                  <span className="font-mono-tabular">
                    パーティー ({partyMembers.length}/5)
                  </span>
                  {partyMembers.length > 1 && (
                    <button
                      type="button"
                      onClick={onLeaveParty}
                      className="cursor-pointer text-[11px] font-bold text-[#ff7582] hover:underline"
                    >
                      パーティー離脱
                    </button>
                  )}
                </div>
                <div className="mt-1.5 space-y-1">
                  {partyMembers.map((m) => (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <div className="relative h-6 w-6 shrink-0 overflow-hidden border border-white/20 bg-[#101c28]">
                          <PlayerCardBannerArt
                            card={getPlayerCardById(m.cardId)}
                            variant="badge"
                            showWatermark={false}
                            className="h-full w-full"
                          />
                        </div>
                        <span className={`inline-block h-1.5 w-1.5 shrink-0 ${statusMeta(m.status).dot}`} />
                        <span className="truncate font-mono-tabular font-semibold text-white">
                          {m.displayTag}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] font-bold tracking-wider text-[#ece8a1]">
                        {m.isLeader ? 'LEADER' : 'MEMBER'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Add Friend Search Bar */}
          <form onSubmit={handleAddSubmit} className="flex gap-1.5 border-b border-white/10 bg-[#0d1722] p-3">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="フレンドIDを入力 (例: Player#JP1)"
              className="w-full border border-white/18 bg-[#080f16] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#18e6b8] focus:outline-none"
            />
            <RpButton type="submit" variant="primary" size="sm">
              申請
            </RpButton>
          </form>

          {notice && (
            <div className="border-b border-white/10 p-2">
              <RpToast message={notice.message} tone={notice.tone} />
            </div>
          )}

          {/* Drawer Tabs */}
          <div className="bg-[#0f1923] px-2">
            <RpTabs
              activeId={tab}
              onChange={setTab}
              items={[
                { id: 'friends', label: `フレンド (${friends.length})`, accent: 'mint' },
                { id: 'requests', label: '申請', badge: incoming.length, accent: 'crimson' },
                { id: 'online', label: `オンライン (${onlineUsers.length})`, accent: 'mint' },
              ]}
            />
          </div>

          {/* Drawer Content */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {tab === 'friends' && (
              <>
                {friends.length === 0 ? (
                  <div className="border border-white/10 bg-[#0f1923]/65 p-4 text-center text-xs leading-relaxed text-[#8ea3b8]">
                    登録済みのフレンドはいません。
                    <br />
                    上の入力欄から <span className="font-mono text-[#18e6b8]">名前#タグ</span> で検索するか、「オンライン」タブから申請できます。
                  </div>
                ) : (
                  friends.map((f) => {
                    const st = statusMeta(f.status);
                    const isOnline = f.status !== 'offline';
                    const inSameParty = partyMemberIds.has(f.userId);
                    return (
                      <div key={f.userId} className="border border-white/12 bg-[#111e2b] p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="relative h-9 w-9 shrink-0 overflow-hidden border border-white/20 bg-[#0b141e]">
                              <PlayerCardBannerArt
                                card={getPlayerCardById(f.cardId)}
                                variant="badge"
                                showWatermark={false}
                                className="h-full w-full"
                              />
                              <span
                                className={`absolute bottom-0.5 right-0.5 z-20 h-2 w-2 rounded-full border border-[#081018] ${st.dot}`}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-mono-tabular text-xs font-bold text-white">
                                  {f.displayTag}
                                </span>
                              </div>
                              <div className={`mt-0.5 text-[11px] ${st.text}`}>
                                {st.label}
                                {inSameParty ? ' · パーティー参加中' : ''}
                                {f.roomId ? ` · ROOM ${f.roomId}` : ''}
                                {f.mapId ? ` · ${MAPS_DATA[f.mapId]?.codename || f.mapId.toUpperCase()}` : ''}
                              </div>
                            </div>
                          </div>
                          <RpButton
                            variant="ghost"
                            size="sm"
                            onClick={() => onRemoveFriend(f.userId)}
                            className="px-2 py-0.5 text-[10px] hover:text-[#ff7582]"
                          >
                            解除
                          </RpButton>
                        </div>

                        {isOnline && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {!inSameParty && (
                              <RpButton
                                variant="mint"
                                size="sm"
                                className="flex-1 py-1 text-[11px]"
                                onClick={() => onInviteFriendToParty(f.userId)}
                              >
                                パーティー招待
                              </RpButton>
                            )}
                            {activeRoomId && (
                              <RpButton
                                variant="secondary"
                                size="sm"
                                className="flex-1 border-[#18e6b8]/50 py-1 text-[11px] text-[#18e6b8]"
                                onClick={() => onInviteFriend(f.userId)}
                              >
                                ルーム招待
                              </RpButton>
                            )}
                            {f.roomId && (
                              <RpButton
                                variant="primary"
                                size="sm"
                                className="flex-1 py-1 text-[11px]"
                                onClick={() => onJoinFriendRoom(f.roomId!)}
                              >
                                合流
                              </RpButton>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </>
            )}

            {tab === 'requests' && (
              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 text-[11px] font-bold tracking-wider text-[#9fb2c5]">
                    届いたフレンド申請 ({incoming.length})
                  </div>
                  {incoming.length === 0 ? (
                    <div className="border border-white/10 bg-[#0f1923]/60 p-3 text-xs text-[#8ea3b8]">
                      受信中の申請はありません
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {incoming.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-2 border border-[#18e6b8]/35 bg-[#111e2b] p-2.5"
                        >
                          <span className="truncate font-mono-tabular text-xs font-bold text-white">
                            {r.fromDisplayTag}
                          </span>
                          <div className="flex gap-1.5">
                            <RpButton
                              variant="mint"
                              size="sm"
                              onClick={() => onRespondFriendRequest(r.id, true)}
                            >
                              承認
                            </RpButton>
                            <RpButton
                              variant="back"
                              size="sm"
                              onClick={() => onRespondFriendRequest(r.id, false)}
                            >
                              拒否
                            </RpButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-bold tracking-wider text-[#9fb2c5]">
                    送信中の申請 ({outgoing.length})
                  </div>
                  {outgoing.length === 0 ? (
                    <div className="border border-white/10 bg-[#0f1923]/60 p-3 text-xs text-[#8ea3b8]">
                      送信中の申請はありません
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {outgoing.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between border border-white/10 bg-[#111e2b] px-2.5 py-2 text-xs"
                        >
                          <span className="font-mono-tabular text-[#cbd5e1]">{r.toDisplayTag}</span>
                          <span className="text-[11px] text-[#8ea3b8]">承認待ち</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'online' && (
              <>
                {onlineUsers.length === 0 ? (
                  <div className="border border-white/10 bg-[#0f1923]/60 p-4 text-center text-xs leading-relaxed text-[#8ea3b8]">
                    {backendMode === 'guest_offline'
                      ? '現在オフライン / ゲストモードのため、他のオンラインプレイヤーは取得されていません。'
                      : '現在ほかにオンラインのプレイヤーはいません。別ブラウザや別端末で接続するとリアルタイムに表示されます。'}
                  </div>
                ) : (
                  onlineUsers.map((u) => {
                    const st = statusMeta(u.status);
                    const isFriend = friendIds.has(u.userId);
                    const isPending = outgoingIds.has(u.userId);
                    const inSameParty = partyMemberIds.has(u.userId);
                    return (
                      <div
                        key={u.userId}
                        className="flex items-center justify-between gap-2 border border-white/12 bg-[#111e2b] p-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="relative h-8 w-8 shrink-0 overflow-hidden border border-white/20 bg-[#0b141e]">
                            <PlayerCardBannerArt
                              card={getPlayerCardById(u.cardId)}
                              variant="badge"
                              showWatermark={false}
                              className="h-full w-full"
                            />
                            <span
                              className={`absolute bottom-0.5 right-0.5 z-20 h-2 w-2 rounded-full border border-[#081018] ${st.dot}`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-mono-tabular text-xs font-bold text-white">
                                {u.displayTag}
                              </span>
                            </div>
                            <div className={`text-[11px] ${st.text}`}>
                              {st.label}
                              {u.roomId ? ` · ROOM ${u.roomId}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          {isFriend ? (
                            !inSameParty ? (
                              <RpButton
                                variant="mint"
                                size="sm"
                                onClick={() => onInviteFriendToParty(u.userId)}
                              >
                                招待
                              </RpButton>
                            ) : (
                              <span className="px-2 py-1 text-[11px] font-bold text-[#18e6b8]">
                                参加中
                              </span>
                            )
                          ) : isPending ? (
                            <span className="px-2 py-1 text-[11px] text-[#8ea3b8]">申請中</span>
                          ) : (
                            <RpButton
                              variant="primary"
                              size="sm"
                              onClick={() => onSendFriendRequest(u.displayTag)}
                            >
                              申請
                            </RpButton>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
