import { getPglite } from "@/lib/db";

/**
 * Copia di sicurezza di tutto il database, password e sessioni comprese: è la cartella di
 * PGlite in un `.tar.gz`, da rimettere al suo posto con `deploy/copie.mjs ripristina`.
 *
 * La fa il processo che tiene aperto il database, perché è l'unico che può farla coerente
 * senza fermarsi: PGlite è una cartella di file che cambiano a ogni scrittura, e copiarla da
 * fuori a servizio acceso può prendere metà di una mossa. Qui la cartella viene letta tutta
 * in un colpo dentro una transazione: finché dura (circa un secondo) le altre richieste
 * aspettano. La compressione viene dopo, a tavolo libero.
 *
 * Il file nasce come `in-corso-….tar.gz`: è `copie.mjs`, dopo averlo riaperto e controllato,
 * a dargli il nome definitivo e a buttare le copie vecchie.
 */
export type Copia = {
  /** Nome del file dentro `copie/notturne`, accanto al database. */
  file: string;
  byte: number;
  /** Quante righe ha ogni tabella nella copia: chi la riapre deve ritrovarle. */
  tabelle: Record<string, number>;
};

export async function scriviCopia(): Promise<Copia> {
  const { randomUUID } = await import("node:crypto");
  const { createWriteStream } = await import("node:fs");
  const { chmod, mkdir, rm, stat } = await import("node:fs/promises");
  const { dirname, join } = await import("node:path");
  const { Readable } = await import("node:stream");
  const { pipeline } = await import("node:stream/promises");
  const { createGzip } = await import("node:zlib");

  const dir = join(dirname(process.env.PGLITE_DIR?.trim() || ".data/pglite"), "copie", "notturne");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await chmod(dir, 0o700);

  const pg = await getPglite();
  // Porta su disco tutto quel che è ancora in memoria: la copia riparte senza rigiocare il WAL.
  await pg.query("checkpoint");
  const tabelle: Record<string, number> = {};
  const tar = await pg.transaction(async (tx) => {
    const { rows } = await tx.query<{ nome: string; sql: string }>(
      `select table_name as nome, format('select count(*)::int as n from public.%I', table_name) as sql
       from information_schema.tables
       where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`,
    );
    for (const { nome, sql } of rows)
      tabelle[nome] = (await tx.query<{ n: number }>(sql)).rows[0].n;
    return pg.dumpDataDir("none");
  });

  const file = `in-corso-${randomUUID()}.tar.gz`;
  const path = join(dir, file);
  try {
    await pipeline(
      Readable.from(tar.stream() as unknown as AsyncIterable<Uint8Array>),
      createGzip(),
      createWriteStream(path, { mode: 0o600, flags: "wx", flush: true }),
    );
    return { file, byte: (await stat(path)).size, tabelle };
  } catch (err) {
    await rm(path, { force: true });
    throw err;
  }
}
