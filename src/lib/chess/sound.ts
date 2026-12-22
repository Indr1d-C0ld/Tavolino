let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Il tocco di un pezzo sul legno: un colpo di rumore filtrato più il corpo della tavola. */
export function playWood(capture: boolean) {
  const ac = audio();
  if (!ac) return;
  const hit = (at: number, tone: number, level: number) => {
    const len = Math.floor(ac.sampleRate * 0.05);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len / 6));
    const noise = ac.createBufferSource();
    noise.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = tone * 5;
    filter.Q.value = 1.4;
    const ng = ac.createGain();
    ng.gain.value = level * 2.4;
    noise.connect(filter).connect(ng).connect(ac.destination);
    noise.start(at);
    const osc = ac.createOscillator();
    const og = ac.createGain();
    osc.frequency.setValueAtTime(tone, at);
    osc.frequency.exponentialRampToValueAtTime(tone * 0.6, at + 0.07);
    og.gain.setValueAtTime(level, at);
    og.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    osc.connect(og).connect(ac.destination);
    osc.start(at);
    osc.stop(at + 0.11);
  };
  const now = ac.currentTime;
  if (capture) hit(now, 320, 0.07);
  hit(now + (capture ? 0.045 : 0), 230, 0.09);
}

/** Due note che salgono per una soluzione giusta, una bassa per un errore. */
export function playResult(ok: boolean) {
  const ac = audio();
  if (!ac) return;
  const notes = ok ? [523, 784] : [196];
  notes.forEach((f, i) => {
    const at = ac.currentTime + i * 0.11;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = ok ? "sine" : "triangle";
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.07, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
    osc.connect(gain).connect(ac.destination);
    osc.start(at);
    osc.stop(at + 0.28);
  });
}
