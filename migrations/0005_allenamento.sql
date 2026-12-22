-- Allenamento: aperture imparate ed enigmi risolti.
create table if not exists opening_progress (
  user_id text not null,
  line_id text not null,
  side text not null,
  runs integer not null default 0,
  -- ripassi puliti di seguito: decide quando ripresentare la linea
  clean integer not null default 0,
  best_errors integer,
  last_at timestamptz not null default now(),
  due_at timestamptz,
  primary key (user_id, line_id, side)
);

create table if not exists puzzle_profile (
  user_id text primary key,
  rating integer not null default 1000,
  peak integer not null default 1000,
  streak integer not null default 0,
  best_streak integer not null default 0,
  solved integer not null default 0,
  failed integer not null default 0
);

create table if not exists puzzle_attempts (
  user_id text not null,
  puzzle_id text not null,
  ok boolean not null,
  tries integer not null default 1,
  delta integer not null default 0,
  at timestamptz not null default now(),
  primary key (user_id, puzzle_id)
);
create index if not exists puzzle_attempts_at_idx on puzzle_attempts (user_id, at desc);
