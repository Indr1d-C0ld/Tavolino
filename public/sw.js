// Service worker di Tavolino. Non mette niente in cache (gli aggiornamenti arrivano
// subito, partite e accessi passano sempre dal server): serve solo a mostrare una
// pagina di cortesia quando la rete manca, invece dell'errore del browser.
const PAGINA_SENZA_RETE = `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tavolino</title>
<style>
  html,body{height:100%;margin:0;background:#14110e;color:#f4ecdf;font-family:system-ui,sans-serif}
  main{min-height:100%;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box}
  h1{font-family:Georgia,serif;font-weight:500;font-size:34px;margin:0 0 12px}
  p{color:#b6a58e;margin:0 0 24px;line-height:1.5}
  button{background:#e0b15a;color:#1a140c;border:0;border-radius:12px;padding:12px 22px;font-size:15px;font-weight:600}
</style></head>
<body><main><div>
  <h1>Tavolino</h1>
  <p>Il tavolo non è raggiungibile: manca la rete,<br>oppure il server di casa è spento.</p>
  <button onclick="location.reload()">Riprova</button>
</div></main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(PAGINA_SENZA_RETE, { headers: { "content-type": "text/html; charset=utf-8" } }),
    ),
  );
});
