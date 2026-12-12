-- 三张表就是这套静态站的"后端"。没有自建服务，只有这三张表和它们上面的
-- 读写规则，全部跑在 WorkBuddy 云服务（Postgres + PostgREST）上。
--
-- 这份文件是"取证用的副本"：线上是照这个建的，放在仓库里是为了让
-- 「班级榜与存档码只开放 SELECT + INSERT」这句话可以被核对，而不是只能信我。
--
-- 为什么要这样收权限：站点是纯静态的，publishable key 就在 index.html 里，
-- 谁都能看到。既然藏不住钥匙，就只能把门锁在数据库上——
-- 能读、能插，不能改、不能删。写坏的记录最多碍眼，删不掉别人的成绩。
--
-- 应用到线上：Supabase / WorkBuddy 云服务的 SQL 编辑器里整段执行一次。

-- ---------------------------- 班级榜 ----------------------------
-- 一个班一个口令（class_code），一个昵称就能交成绩。同班同游戏取最高一条。

create table if not exists public.class_scores (
  id          bigint generated always as identity primary key,
  class_code  text        not null check (char_length(class_code) between 4 and 16),
  player      text        not null check (char_length(player) between 1 and 16),
  game        text        not null check (char_length(game) between 1 and 32),
  score       integer     not null check (score >= 0 and score <= 10000000),
  mode        text                 check (mode is null or char_length(mode) <= 12),
  created_at  timestamptz not null default now()
);

create index if not exists class_scores_board_idx
  on public.class_scores (class_code, score desc);
create index if not exists class_scores_game_idx
  on public.class_scores (class_code, game, score desc);

-- ---------------------------- 存档码 ----------------------------
-- players：一个码一行。六位码由客户端生成，主键冲突时客户端会重摇。
-- 昵称只是给人看的，不做登录。

create table if not exists public.players (
  code        text        primary key check (code ~ '^[0-9A-Z]{6}$'),
  name        text        not null check (char_length(name) between 1 and 12),
  created_at  timestamptz not null default now()
);

-- player_saves：只增不改。同一个游戏每传一次就多一行，
-- 拉回时客户端按"哪个更好"自己挑（滑块、翻牌比步数，越少越好）。
create table if not exists public.player_saves (
  id          bigint generated always as identity primary key,
  code        text        not null references public.players (code) on delete cascade,
  game        text        not null check (char_length(game) between 1 and 32),
  score       integer     not null check (score >= 0),
  extra       jsonb       not null,
  created_at  timestamptz not null default now()
);

create index if not exists player_saves_code_idx
  on public.player_saves (code, created_at desc);

-- ---------------------------- 读写规则 ----------------------------

alter table public.class_scores enable row level security;
alter table public.players      enable row level security;
alter table public.player_saves enable row level security;

-- 匿名角色（站点用的就是这个）只拿 SELECT 和 INSERT。
-- 没有 update / delete 策略 = 改不了、删不掉。
drop policy if exists class_scores_read on public.class_scores;
create policy class_scores_read on public.class_scores
  for select to anon using (true);

drop policy if exists class_scores_add on public.class_scores;
create policy class_scores_add on public.class_scores
  for insert to anon with check (true);

drop policy if exists players_read on public.players;
create policy players_read on public.players
  for select to anon using (true);

drop policy if exists players_add on public.players;
create policy players_add on public.players
  for insert to anon with check (true);

drop policy if exists player_saves_read on public.player_saves;
create policy player_saves_read on public.player_saves
  for select to anon using (true);

drop policy if exists player_saves_add on public.player_saves;
create policy player_saves_add on public.player_saves
  for insert to anon with check (true);

-- 说明：能读全部 = 知道别人的码就能看别人的存档。这是刻意的取舍——
-- 码是六位、没有找回、也没有个人隐私字段（只有六款游戏的数字纪录）。
-- 要更严就得引入登录，那和"一张可以抄在纸上的码"的初衷冲突。
