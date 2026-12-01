create table if not exists profiles (
  user_id text primary key,
  display_name text not null,
  rating integer not null default 1200,
  rd integer not null default 220,
  peak_rating integer not null default 1200,
  current_streak integer not null default 0,
  best_streak integer not null default 0,
  play_days integer not null default 0,
  last_played_on date,
  prefs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists rating_points (
  id serial primary key,
  user_id text not null,
  rating integer not null,
  delta integer not null default 0,
  game_id integer,
  created_at timestamptz not null default now()
);
create index if not exists rating_points_user_idx on rating_points (user_id, id);

create table if not exists games (
  id serial primary key,
  owner_id text not null,
  white_user_id text,
  black_user_id text,
  white_name text not null,
  black_name text not null,
  mode text not null,
  status text not null,
  result text,
  result_reason text,
  rated boolean not null default false,
  time_initial_ms integer,
  time_increment_ms integer not null default 0,
  time_bucket text not null default 'none',
  white_ms integer,
  black_ms integer,
  clock_at_ms bigint,
  engine_level integer,
  engine_rating integer,
  initial_fen text not null,
  fen text not null,
  moves jsonb not null default '[]'::jsonb,
  pgn text not null default '',
  opening text,
  move_count integer not null default 0,
  promo integer not null default 0,
  underpromo integer not null default 0,
  ep integer not null default 0,
  castles integer not null default 0,
  mate_piece text,
  accuracy_white integer,
  accuracy_black integer,
  blunders_white integer,
  blunders_black integer,
  mistakes_white integer,
  mistakes_black integer,
  inaccuracies_white integer,
  inaccuracies_black integer,
  analysis jsonb,
  room_code text,
  draw_offer text,
  white_rating_before integer,
  black_rating_before integer,
  white_rating_delta integer,
  black_rating_delta integer,
  finished_hour integer,
  played_on date,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists games_owner_idx on games (owner_id, id desc);
create index if not exists games_white_idx on games (white_user_id, id desc);
create index if not exists games_black_idx on games (black_user_id, id desc);
create index if not exists games_room_idx on games (room_code);

create table if not exists achievements (
  user_id text not null,
  code text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, code)
);
