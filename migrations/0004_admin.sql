-- Ruoli, esclusioni e nome utente (plugin `admin` e `username` di Better Auth).
alter table "user" add column if not exists "role" text default 'user';
alter table "user" add column if not exists "banned" boolean default false;
alter table "user" add column if not exists "banReason" text;
alter table "user" add column if not exists "banExpires" timestamptz;
alter table "user" add column if not exists "username" text;
alter table "user" add column if not exists "displayUsername" text;
create unique index if not exists "user_username_uidx" on "user" ("username");
alter table "session" add column if not exists "impersonatedBy" text;

-- Regolazioni del sito, modificabili solo dal pannello admin.
create table if not exists settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Registro degli accessi: riusciti, falliti, uscite, ospiti.
create table if not exists access_log (
  id serial primary key,
  at timestamptz not null default now(),
  kind text not null,
  user_id text,
  identifier text,
  ip text,
  user_agent text
);
create index if not exists access_log_at_idx on access_log (at desc);
create index if not exists access_log_user_idx on access_log (user_id, at desc);

-- Ultima attività di ogni utente (aggiornata al massimo ogni 30 secondi).
create table if not exists presence (
  user_id text primary key,
  last_seen timestamptz not null default now(),
  ip text,
  user_agent text
);

-- Azioni eseguite dal pannello admin.
create table if not exists admin_log (
  id serial primary key,
  at timestamptz not null default now(),
  admin_id text not null,
  action text not null,
  target text,
  detail text
);
create index if not exists admin_log_at_idx on admin_log (at desc);

-- Nota privata dell'admin su un giocatore.
alter table profiles add column if not exists admin_note text;
