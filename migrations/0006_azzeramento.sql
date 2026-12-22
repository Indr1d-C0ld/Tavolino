-- Azzeramento delle statistiche dal pannello: le partite restano in archivio, ma si
-- contano solo quelle finite dopo questa data (vuota = tutte).
alter table profiles add column if not exists stats_since timestamptz;
