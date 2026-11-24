import React, { useEffect, useState } from 'react';
import { MAPS_DATA } from '../game/mapsData';
import type { RoomInvite, SocialStateSnapshot, SocialStatus } from '../game/netTypes';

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
  if (status === 'in_lobby') return { label: 'ロビー待機中', dot: 'bg-[#18E6B8]', text: 'text-[#18E6B8]' };
  if (status === 'in_match') return { label: 'マッチ中', dot: 'bg-[#FF4655]', text: 'text-[#ff7582]' };
  if (status === 'away') return { label: '離席中', dot: 'bg-[#F5C84C]', text: 'text-[#F5C84C]' };
  if (status === 'online') return { label: 'オンライン', dot: 'bg-emerald-400', text: 'text-emerald-300' };
  return { label: 'オフライン', dot: 'bg-slate-600', text: 'text-slate-500' };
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

  // Auto-dismiss incoming party/room invite popups after a few seconds
  useEffect(() => {
    if (invites.length === 0) return;
    const timers = invites.map((inv) =>
      window.setTimeout(() => {
        onDismissInvite(inv.id);
      }, 5500)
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
    setTimeout(() => setCopiedTag(false), 1800);
  };

  return (
    <>
      {/* Global Real-Time Incoming Party / Room Invite Toasts (visible even when drawer is closed) */}
      {(invites.length > 0 || (!open && notice)) && (
        <div className="fixed right-4 top-16 z-[70] flex w-80 flex-col gap-2">
          {!open && notice && (
            <div
              className={`border px-3.5 py-2.5 text-xs font-semibold shadow-2xl ${
                notice.tone === 'error'
                  ? 'border-[#FF4655]/60 bg-[#1a0d12]/95 text-[#ff8993]'
                  : notice.tone === 'success'
                  ? 'border-[#18E6B8]/60 bg-[#0b1818]/95 text-[#18E6B8]'
                  : 'border-white/25 bg-[#0b131c]/95 text-[#ece8e1]'
              }`}
            >
              {notice.message}
            </div>
          )}
          {invites.map((inv) => {
            const mapName = MAPS_DATA[inv.mapId]?.codename || inv.mapId.toUpperCase();
            const isPartyInvite = inv.kind === 'party';
            return (
              <div
                key={inv.id}
                className="border border-[#18E6B8]/70 bg-[#0b131c]/96 p-3.5 text-[#ece8e1] shadow-2xl"
              >
                <div className="flex items-center justify-between text-[10px] font-bold tracking-widest text-[#18E6B8]">
                  <span>{isPartyInvite ? 'PARTY INVITE / パーティー招待' : 'ROOM INVITE / カスタム招待'}</span>
                  {!isPartyInvite && (
                    <span className="font-mono-tabular text-white">{inv.roomId}</span>
                  )}
                </div>
                <div className="mt-1 text-xs font-bold text-white">
                  {inv.fromDisplayTag}{' '}
                  <span className="font-normal text-[#9fb2c5]">
                    {isPartyInvite ? 'がパーティーに招待しています' : 'からの対戦招待'}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#9fb2c5]">
                  {inv.mode === 'deathmatch' ? 'デスマッチ' : 'アンレート'} · MAP: {mapName}
                </div>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onAcceptInvite(inv)}
                    className="flex-1 cursor-pointer bg-[#18E6B8] py-1.5 text-xs font-bold text-[#0f1923] hover:bg-[#5ef3d1]"
                  >
                    {isPartyInvite ? 'パーティーに参加' : 'ルームに参加'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissInvite(inv.id)}
                    className="cursor-pointer border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#9fb2c5] hover:bg-white/15"
                  >
                    辞退
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-out Right VALORANT Social / Friends Drawer */}
      {open && (
        <div className="fixed inset-y-0 right-0 z-[65] flex w-full max-w-sm flex-col border-l border-white/15 bg-[#0b131c]/98 text-[#ece8e1] shadow-2xl">
          {/* Header & Own VALORANT Name#TAG */}
          <div className="border-b border-white/15 bg-[#0f1923] px-4 py-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-valorant text-2xl font-bold tracking-wider text-white">
                  SOCIAL · フレンド
                </div>
                <div className="text-[10px] tracking-wider text-[#7f93a8]">
                  {backendMode === 'supabase'
                    ? 'Supabase Realtime 連携中'
                    : backendMode === 'local_ws'
                    ? 'ローカルサーバー接続中'
                    : 'ローカルゲストモード'}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer border border-white/20 bg-white/5 px-2.5 py-1 text-xs font-bold text-[#cbd5e1] hover:bg-white/15"
              >
                閉じる
              </button>
            </div>

            {me && (
              <div className="mt-2.5 border border-white/10 bg-[#091017] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`inline-block h-2 w-2 ${statusMeta(me.status).dot}`} />
                      <span className="truncate font-mono-tabular text-xs font-bold text-[#18E6B8]">
                        {me.displayTag}
                      </span>
                    </div>
                    <div className={`mt-0.5 text-[10px] font-semibold ${statusMeta(me.status).text}`}>
                      {statusMeta(me.status).label}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleAway(!isAway)}
                      className={`cursor-pointer border px-2 py-1 text-[10px] font-bold whitespace-nowrap ${
                        isAway
                          ? 'border-[#F5C84C]/60 bg-[#F5C84C]/15 text-[#F5C84C]'
                          : 'border-white/15 bg-white/5 text-[#9fb2c5] hover:text-white'
                      }`}
                    >
                      {isAway ? '離席解除' : '離席中'}
                    </button>
                    <button
                      type="button"
                      onClick={onEditProfile}
                      className="cursor-pointer border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-[#cbd5e1] hover:border-[#18E6B8] hover:text-[#18E6B8] whitespace-nowrap"
                    >
                      ID編集
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyMyTag}
                      className="cursor-pointer border border-[#18E6B8]/40 bg-[#18E6B8]/15 px-2 py-1 text-[10px] font-bold text-[#18E6B8] hover:bg-[#18E6B8]/25 whitespace-nowrap"
                    >
                      {copiedTag ? '済' : 'コピー'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Current Party Roster */}
            {partyMembers.length > 0 && (
              <div className="mt-2 border border-[#18E6B8]/25 bg-[#0c1a24] px-2.5 py-2">
                <div className="flex items-center justify-between text-[10px] font-bold tracking-widest text-[#18E6B8]">
                  <span>PARTY / ロビーパーティー ({partyMembers.length}/5)</span>
                  {partyMembers.length > 1 && (
                    <button
                      type="button"
                      onClick={onLeaveParty}
                      className="cursor-pointer text-[#ff7582] hover:underline"
                    >
                      パーティー離脱
                    </button>
                  )}
                </div>
                <div className="mt-1.5 space-y-1">
                  {partyMembers.map((m) => (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className={`inline-block h-1.5 w-1.5 ${statusMeta(m.status).dot}`} />
                        <span className="truncate font-mono-tabular font-semibold text-white">
                          {m.displayTag}
                        </span>
                      </div>
                      <span className="text-[9px] font-bold tracking-wider text-[#ECE8A1]">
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
              placeholder="ID検索でフレンド追加 (例: 7ilxs#JP1)"
              className="w-full border border-white/15 bg-[#080f16] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#18E6B8] focus:outline-none"
            />
            <button
              type="submit"
              className="cursor-pointer bg-[#FF4655] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#e13b49] whitespace-nowrap"
            >
              申請
            </button>
          </form>

          {notice && (
            <div
              className={`border-b px-3 py-2 text-[11px] font-semibold ${
                notice.tone === 'error'
                  ? 'border-[#FF4655]/40 bg-[#FF4655]/15 text-[#ff8e97]'
                  : notice.tone === 'success'
                  ? 'border-[#18E6B8]/40 bg-[#18E6B8]/15 text-[#18E6B8]'
                  : 'border-white/10 bg-white/5 text-[#cbd5e1]'
              }`}
            >
              {notice.message}
            </div>
          )}

          {/* Drawer Tabs */}
          <div className="grid grid-cols-3 border-b border-white/10 bg-[#0f1923] text-xs font-bold">
            <button
              type="button"
              onClick={() => setTab('friends')}
              className={`cursor-pointer py-2.5 transition-colors ${
                tab === 'friends'
                  ? 'border-b-2 border-[#18E6B8] text-white'
                  : 'text-[#7f93a8] hover:text-white'
              }`}
            >
              フレンド ({friends.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`cursor-pointer py-2.5 transition-colors ${
                tab === 'requests'
                  ? 'border-b-2 border-[#FF4655] text-white'
                  : 'text-[#7f93a8] hover:text-white'
              }`}
            >
              申請 {incoming.length > 0 ? `(${incoming.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('online')}
              className={`cursor-pointer py-2.5 transition-colors ${
                tab === 'online'
                  ? 'border-b-2 border-[#18E6B8] text-white'
                  : 'text-[#7f93a8] hover:text-white'
              }`}
            >
              オンライン ({onlineUsers.length})
            </button>
          </div>

          {/* Drawer Content */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {tab === 'friends' && (
              <>
                {friends.length === 0 ? (
                  <div className="border border-white/10 bg-[#0f1923]/60 p-4 text-center text-xs leading-relaxed text-[#7f93a8]">
                    まだフレンドがいません。<br />
                    上の検索欄に相手の <span className="text-[#18E6B8]">名前#タグ</span> を入力するか、「オンライン」タブからフレンド申請できます。
                  </div>
                ) : (
                  friends.map((f) => {
                    const st = statusMeta(f.status);
                    const isOnline = f.status !== 'offline';
                    const inSameParty = partyMemberIds.has(f.userId);
                    return (
                      <div
                        key={f.userId}
                        className="border border-white/10 bg-[#111e2b] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`inline-block h-2 w-2 ${st.dot}`} />
                              <span className="truncate font-mono-tabular text-xs font-bold text-white">
                                {f.displayTag}
                              </span>
                            </div>
                            <div className={`mt-0.5 text-[11px] ${st.text}`}>
                              {st.label}
                              {inSameParty ? ' · パーティー参加中' : ''}
                              {f.roomId ? ` · ROOM ${f.roomId}` : ''}
                              {f.mapId ? ` (${MAPS_DATA[f.mapId]?.codename || f.mapId.toUpperCase()})` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveFriend(f.userId)}
                            title="フレンド削除"
                            className="cursor-pointer border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-[#7f93a8] hover:border-[#FF4655]/50 hover:text-[#ff7582]"
                          >
                            解除
                          </button>
                        </div>

                        {isOnline && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {!inSameParty && (
                              <button
                                type="button"
                                onClick={() => onInviteFriendToParty(f.userId)}
                                className="flex-1 cursor-pointer bg-[#18E6B8] py-1 text-[11px] font-bold text-[#0f1923] hover:bg-[#5ef3d1] whitespace-nowrap"
                              >
                                パーティーに招待
                              </button>
                            )}
                            {activeRoomId && (
                              <button
                                type="button"
                                onClick={() => onInviteFriend(f.userId)}
                                className="flex-1 cursor-pointer border border-[#18E6B8]/50 bg-[#18E6B8]/15 py-1 text-[11px] font-bold text-[#18E6B8] hover:bg-[#18E6B8]/25 whitespace-nowrap"
                              >
                                ルーム招待 ({activeRoomId})
                              </button>
                            )}
                            {f.roomId && (
                              <button
                                type="button"
                                onClick={() => onJoinFriendRoom(f.roomId!)}
                                className="flex-1 cursor-pointer bg-[#FF4655] py-1 text-[11px] font-bold text-white hover:bg-[#e13b49] whitespace-nowrap"
                              >
                                試合に合流
                              </button>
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
                    <div className="border border-white/10 bg-[#0f1923]/60 p-3 text-xs text-[#7f93a8]">
                      受信中の申請はありません
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {incoming.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-2 border border-[#18E6B8]/30 bg-[#111e2b] p-2.5"
                        >
                          <span className="truncate font-mono-tabular text-xs font-bold text-white">
                            {r.fromDisplayTag}
                          </span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => onRespondFriendRequest(r.id, true)}
                              className="cursor-pointer bg-[#18E6B8] px-2.5 py-1 text-[11px] font-bold text-[#0f1923] hover:bg-[#5ef3d1]"
                            >
                              承認
                            </button>
                            <button
                              type="button"
                              onClick={() => onRespondFriendRequest(r.id, false)}
                              className="cursor-pointer border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-[#9fb2c5] hover:bg-white/15"
                            >
                              拒否
                            </button>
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
                    <div className="border border-white/10 bg-[#0f1923]/60 p-3 text-xs text-[#7f93a8]">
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
                          <span className="text-[10px] text-[#7f93a8]">承認待ち</span>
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
                  <div className="border border-white/10 bg-[#0f1923]/60 p-4 text-center text-xs leading-relaxed text-[#7f93a8]">
                    現在ほかにオンラインのプレイヤーはいません。<br />
                    別ブラウザ・別端末で開くとリアルタイムに表示されます。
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
                        className="flex items-center justify-between gap-2 border border-white/10 bg-[#111e2b] p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`inline-block h-2 w-2 ${st.dot}`} />
                            <span className="truncate font-mono-tabular text-xs font-bold text-white">
                              {u.displayTag}
                            </span>
                          </div>
                          <div className={`text-[11px] ${st.text}`}>
                            {st.label}
                            {u.roomId ? ` · ROOM ${u.roomId}` : ''}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          {isFriend ? (
                            !inSameParty ? (
                              <button
                                type="button"
                                onClick={() => onInviteFriendToParty(u.userId)}
                                className="cursor-pointer bg-[#18E6B8] px-2 py-1 text-[10px] font-bold text-[#0f1923] hover:bg-[#5ef3d1] whitespace-nowrap"
                              >
                                パーティー招待
                              </button>
                            ) : (
                              <span className="border border-[#18E6B8]/40 bg-[#18E6B8]/10 px-2 py-1 text-[10px] font-bold text-[#18E6B8]">
                                参加中
                              </span>
                            )
                          ) : isPending ? (
                            <span className="border border-white/15 px-2 py-1 text-[10px] text-[#7f93a8]">
                              申請中
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSendFriendRequest(u.displayTag)}
                              className="cursor-pointer bg-[#FF4655] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#e13b49] whitespace-nowrap"
                            >
                              フレンド申請
                            </button>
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
