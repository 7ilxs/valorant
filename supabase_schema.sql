-- =============================================================================
-- ValTrainer Online Multiplayer Schema (Supabase Free Tier + PeerJS Hybrid)
-- Supabase Dashboard > SQL Editor でこのまま実行してください
-- =============================================================================

-- 1. Player Profiles (プレイヤー名 + 4桁タグ)
create table if not exists public.profiles (
  id text primary key,
  username text not null,
  tag text not null,
  display_tag text not null,
  peer_id text,
  status text not null default 'online',
  party_id text,
  room_code text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_display_tag_lower
  on public.profiles (lower(display_tag));

-- 2. Friendships (フレンド申請・承認・フレンド一覧)
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id text not null references public.profiles(id) on delete cascade,
  addressee_id text not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id, addressee_id)
);

create index if not exists idx_friendships_requester on public.friendships (requester_id);
create index if not exists idx_friendships_addressee on public.friendships (addressee_id);

-- 3. Party & Room Invites (パーティー招待・カスタムルーム招待)
create table if not exists public.party_invites (
  id uuid primary key default gen_random_uuid(),
  from_user_id text not null references public.profiles(id) on delete cascade,
  from_display_tag text not null,
  to_user_id text not null references public.profiles(id) on delete cascade,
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

-- 4. Matchmaking Queue (アンレート / デスマッチ 自動マッチング)
create table if not exists public.matchmaking_queue (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,
  display_tag text not null,
  peer_id text not null,
  mode text not null check (mode in ('tactical', 'deathmatch')),
  map_pref text not null default 'random',
  party_id text,
  status text not null default 'waiting' check (status in ('waiting', 'matched', 'cancelled')),
  room_code text,
  host_peer_id text,
  matched_map_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_mm_queue_waiting on public.matchmaking_queue (mode, status, created_at);

-- 5. Custom Rooms (カスタムゲーム招待コード -> Host PeerID 解決)
create table if not exists public.custom_rooms (
  room_code text primary key,
  host_user_id text not null,
  host_display_tag text not null,
  host_peer_id text not null,
  mode text not null default 'tactical',
  map_pref text not null default 'ascent',
  map_id text not null default 'ascent',
  fill_bots boolean not null default true,
  status text not null default 'lobby' check (status in ('lobby', 'in_match', 'closed')),
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- Row Level Security (公開ゲストプレイ用オープンポリシー)
-- ※必要に応じて Supabase Auth (auth.uid()) ベースへ厳格化できます
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.party_invites enable row level security;
alter table public.matchmaking_queue enable row level security;
alter table public.custom_rooms enable row level security;

drop policy if exists "profiles_all" on public.profiles;
create policy "profiles_all" on public.profiles for all using (true) with check (true);

drop policy if exists "friendships_all" on public.friendships;
create policy "friendships_all" on public.friendships for all using (true) with check (true);

drop policy if exists "party_invites_all" on public.party_invites;
create policy "party_invites_all" on public.party_invites for all using (true) with check (true);

drop policy if exists "matchmaking_queue_all" on public.matchmaking_queue;
create policy "matchmaking_queue_all" on public.matchmaking_queue for all using (true) with check (true);

drop policy if exists "custom_rooms_all" on public.custom_rooms;
create policy "custom_rooms_all" on public.custom_rooms for all using (true) with check (true);

-- Realtime購読を有効化
do $$
begin
  alter publication supabase_realtime add table public.friendships;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.party_invites;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.matchmaking_queue;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.custom_rooms;
exception when duplicate_object then null;
end $$;
