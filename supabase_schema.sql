-- ============================================================================
-- RADIANT POINT / ValTrainer — Supabase 無料枠ハイブリッドオンライン基盤 SQL
-- ----------------------------------------------------------------------------
-- Supabase ダッシュボード > SQL Editor に貼り付けて「Run」を押すだけで
-- 既存テーブルの補完・権限付与（anon / authenticated）・Realtime有効化まで完了します。
-- ============================================================================

-- 1. プレイヤープロフィール（例: 7ilxs#JP1）
create table if not exists public.profiles (
  id text primary key,
  username text not null default 'AGENT',
  tag text not null default 'JP1',
  display_tag text not null default 'AGENT#JP1',
  peer_id text,
  status text not null default 'online',
  party_id text,
  room_code text,
  updated_at timestamptz not null default now()
);

-- 既存の profiles テーブルがある場合も不足カラムを安全に追加
alter table public.profiles add column if not exists username text not null default 'AGENT';
alter table public.profiles add column if not exists tag text not null default 'JP1';
alter table public.profiles add column if not exists display_tag text not null default 'AGENT#JP1';
alter table public.profiles add column if not exists peer_id text;
alter table public.profiles add column if not exists status text not null default 'online';
alter table public.profiles add column if not exists party_id text;
alter table public.profiles add column if not exists room_code text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_profiles_display_tag on public.profiles (lower(display_tag));

-- 2. フレンド関係（申請・承認・フレンド一覧）
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id text not null,
  addressee_id text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id, addressee_id)
);

create index if not exists idx_friendships_requester on public.friendships (requester_id);
create index if not exists idx_friendships_addressee on public.friendships (addressee_id);

-- 3. パーティー招待 & カスタムルーム招待
create table if not exists public.party_invites (
  id uuid primary key default gen_random_uuid(),
  from_user_id text not null,
  from_display_tag text not null,
  to_user_id text not null,
  party_id text not null,
  room_id text,
  host_peer_id text,
  mode text not null default 'tactical',
  map_id text not null default 'ascent',
  kind text not null default 'party' check (kind in ('party', 'room')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);

create index if not exists idx_party_invites_to_user on public.party_invites (to_user_id, status);

-- 4. 自動マッチングキュー（アンレート / デスマッチ）
create table if not exists public.matchmaking_queue (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  display_tag text not null,
  peer_id text not null,
  mode text not null default 'tactical',
  map_pref text not null default 'random',
  party_id text,
  status text not null default 'waiting' check (status in ('waiting', 'matched', 'cancelled')),
  room_code text,
  host_peer_id text,
  matched_map_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_mm_queue_waiting on public.matchmaking_queue (mode, status, created_at);

-- 5. カスタムゲームルーム一覧（招待コード ↔ PeerJS Host ID）
create table if not exists public.custom_rooms (
  room_code text primary key,
  host_user_id text not null,
  host_display_tag text not null,
  host_peer_id text not null,
  mode text not null default 'tactical',
  map_pref text not null default 'ascent',
  map_id text not null default 'ascent',
  fill_bots boolean not null default true,
  status text not null default 'lobby',
  updated_at timestamptz not null default now()
);

-- 6. アカウント別ユーザー設定（クロスヘア・グラフィック・感度・キー配置等）
create table if not exists public.account_settings (
  user_id text primary key,
  display_tag text not null default '',
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_account_settings_display_tag on public.account_settings (lower(display_tag));

-- 7. anon / authenticated ロールへの権限付与 + RLS ポリシー
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles to anon, authenticated;
grant select, insert, update, delete on table public.friendships to anon, authenticated;
grant select, insert, update, delete on table public.party_invites to anon, authenticated;
grant select, insert, update, delete on table public.matchmaking_queue to anon, authenticated;
grant select, insert, update, delete on table public.custom_rooms to anon, authenticated;
grant select, insert, update, delete on table public.account_settings to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.party_invites enable row level security;
alter table public.matchmaking_queue enable row level security;
alter table public.custom_rooms enable row level security;
alter table public.account_settings enable row level security;

drop policy if exists "public_all_profiles" on public.profiles;
create policy "public_all_profiles" on public.profiles for all to anon, authenticated using (true) with check (true);

drop policy if exists "public_all_friendships" on public.friendships;
create policy "public_all_friendships" on public.friendships for all to anon, authenticated using (true) with check (true);

drop policy if exists "public_all_party_invites" on public.party_invites;
create policy "public_all_party_invites" on public.party_invites for all to anon, authenticated using (true) with check (true);

drop policy if exists "public_all_matchmaking_queue" on public.matchmaking_queue;
create policy "public_all_matchmaking_queue" on public.matchmaking_queue for all to anon, authenticated using (true) with check (true);

drop policy if exists "public_all_custom_rooms" on public.custom_rooms;
create policy "public_all_custom_rooms" on public.custom_rooms for all to anon, authenticated using (true) with check (true);

drop policy if exists "public_all_account_settings" on public.account_settings;
create policy "public_all_account_settings" on public.account_settings for all to anon, authenticated using (true) with check (true);

-- 8. Supabase Realtime 購読を有効化
do $$
begin
  begin alter publication supabase_realtime add table public.friendships; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.party_invites; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.matchmaking_queue; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.custom_rooms; exception when duplicate_object then null; end;
end $$;
