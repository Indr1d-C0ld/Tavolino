-- Partite fra due giocatori registrati sullo stesso dispositivo.
-- Chi si è seduto (con la sua password) accanto a chi ha aperto la sessione. Il posto vale
-- solo per quella sessione: se chi ospita esce, sparisce da solo.
create table if not exists table_seats (
  host_session text not null references "session" ("id") on delete cascade,
  host_id text not null references "user" ("id") on delete cascade,
  user_id text not null references "user" ("id") on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (host_session, user_id)
);

-- Una partita fra due account è di tutti e due: chi la elimina la toglie solo dal proprio
-- archivio, all'altro resta.
create table if not exists hidden_games (
  user_id text not null references "user" ("id") on delete cascade,
  game_id integer not null references games ("id") on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, game_id)
);
