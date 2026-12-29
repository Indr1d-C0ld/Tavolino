/** Copie di sicurezza: coerenti anche mentre si gioca, private, e quali restano nel tempo. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { apri, daTenere, differenze } from "../../deploy/copie.mjs";
import { banco } from "./banco.mjs";

const nome = (d, ora = "042000") => `tavolino-${d.toISOString().slice(0, 10)}-${ora}.tar.gz`;
const giorno = (n) => new Date(Date.UTC(2026, 11, 29) + n * 86_400_000);

let b;
let copia;
let cartella;
before(async () => {
  b = await banco();
  copia = await b.load("copia");
  cartella = join(b.dir, "copie", "notturne");
  await b.account("anna");
});
after(() => b.chiudi());

test("una copia presa durante le scritture ha tutto o niente di ogni transazione", async () => {
  let gioca = true;
  let scritte = 0;
  // Due tabelle nella stessa transazione, di continuo: nella copia devono restare pari.
  const partite = (async () => {
    while (gioca) {
      await b.sql.transaction(async (tx) => {
        await tx`insert into rating_points (user_id, rating, delta) values ('conta', 1200, 0)`;
        await tx`insert into achievements (user_id, code) values ('conta', ${`c${scritte}`})`;
      });
      scritte += 1;
      await new Promise((r) => setTimeout(r, 5));
    }
  })();
  const copie = [];
  try {
    for (let i = 0; i < 3; i += 1) copie.push({ prima: scritte, ...(await copia.scriviCopia()) });
  } finally {
    gioca = false;
    await partite;
  }
  assert.ok(copie[2].prima > copie[0].prima, "si è continuato a giocare durante le copie");
  for (const c of copie) {
    const dentro = await apri(join(cartella, c.file));
    assert.deepEqual(differenze(c.tabelle, dentro), []);
    assert.equal(dentro.rating_points, dentro.achievements + 1, "anna ha il suo primo punteggio");
    assert.ok(dentro.achievements >= c.prima, "le scritture già concluse ci sono");
    assert.equal(dentro.user, 1);
  }
});

test("cartella e file sono leggibili solo dal servizio", async () => {
  const c = await copia.scriviCopia();
  assert.equal((await stat(cartella)).mode & 0o777, 0o700);
  assert.equal((await stat(join(cartella, c.file))).mode & 0o777, 0o600);
});

test("una copia tronca, rovinata o di altro non passa il controllo", async () => {
  const c = await copia.scriviCopia();
  assert.equal((await apri(join(cartella, c.file))).user, 1, "intera si apre");
  const buona = await readFile(join(cartella, c.file));
  const dir = await mkdtemp(join(tmpdir(), "tavolino-copie-"));
  try {
    const tronca = join(dir, "tronca.tar.gz");
    await writeFile(tronca, buona.subarray(0, Math.floor(buona.length / 2)));
    await assert.rejects(apri(tronca), /non si apre/);
    const rovinata = join(dir, "rovinata.tar.gz");
    const byte = Buffer.from(buona);
    const punto = Math.floor(byte.length / 3);
    byte.fill(0x5a, punto, punto + 4096);
    await writeFile(rovinata, byte);
    await assert.rejects(apri(rovinata), /non si apre/);
    const altro = join(dir, "altro.tar.gz");
    await writeFile(altro, "non sono una copia");
    await assert.rejects(apri(altro), /non si apre/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  assert.deepEqual(differenze({ games: 3, user: 1 }, { games: 2, user: 1 }), [
    "games: 3 nel tavolo, 2 nella copia",
  ]);
});

test("una copia a notte per quattro mesi: restano 7 giorni e 4 settimane", () => {
  let nomi = [];
  for (let n = 0; n < 120; n += 1) nomi = [...daTenere([...nomi, nome(giorno(n))])];
  nomi.sort();
  assert.equal(nomi.at(-1), nome(giorno(119)));
  for (let n = 113; n < 120; n += 1) assert.ok(nomi.includes(nome(giorno(n))));
  // Il 119° giorno è martedì 27/4/2027: le quattro settimane prima finiscono di domenica.
  const domeniche = ["2027-04-04", "2027-04-11", "2027-04-18", "2027-04-25"];
  for (const d of domeniche) assert.ok(nomi.includes(`tavolino-${d}-042000.tar.gz`), d);
  assert.equal(nomi.length, 7 + 3, "domenica 25 è anche fra le giornaliere");
});

test("più copie nello stesso giorno, notti saltate e file di altri", () => {
  const stessoGiorno = [nome(giorno(0), "042000"), nome(giorno(0), "180000")];
  assert.deepEqual([...daTenere(stessoGiorno)], [stessoGiorno[1]]);
  // Fermo da mesi: le copie rimaste non scadono con il tempo, escono solo al posto di una nuova.
  const vecchie = [0, 1, 2, 3, 4, 5, 6].map((n) => nome(giorno(n)));
  assert.equal(daTenere(vecchie).size, 7);
  const ripresa = daTenere([...vecchie, nome(giorno(200))]);
  assert.deepEqual([...ripresa].sort(), [...vecchie.slice(1), nome(giorno(200))]);
  const altri = ["prima-del-trasloco.tar.gz", "in-corso-ab12.tar.gz", "tavolino-2026.tar.gz"];
  assert.equal(daTenere(altri).size, 0);
});
