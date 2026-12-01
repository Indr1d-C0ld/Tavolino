-- Profili ospite (plugin `anonymous` di Better Auth).
alter table "user" add column if not exists "isAnonymous" boolean default false;
