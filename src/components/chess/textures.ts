import type { BoardTexture } from "@/lib/chess/domain";

/**
 * Texture procedurali per le scacchiere: piccole immagini SVG con rumore
 * (`feTurbulence`) usate come sfondo CSS. Ogni casa mostra la sua porzione di
 * un'unica immagine grande quanto la tavola, così venature e macchie
 * proseguono da una casa all'altra come in una scacchiera vera.
 */

type Layer = {
  /** fractalNoise = nuvole/fibre; turbulence = creste sottili (venature del marmo). */
  type: "fractalNoise" | "turbulence";
  /** Frequenza "x y": valori diversi sui due assi stirano il rumore in venature. */
  freq: string;
  octaves: number;
  seed: number;
  color: string;
  /** alfa = k * rumore + b: k alto e b negativo danno tratti netti e radi. */
  k: number;
  b: number;
  opacity?: number;
};

type Tex = { base: string; layers: Layer[] };

/** Venatura del legno: `along` = direzione delle fibre. */
function grain(base: string, dark: string, light: string, along: "x" | "y", seed: number): Tex {
  const f = (a: number, b: number) => (along === "x" ? `${a} ${b}` : `${b} ${a}`);
  return {
    base,
    layers: [
      {
        type: "fractalNoise",
        freq: f(0.0035, 0.06),
        octaves: 4,
        seed,
        color: dark,
        k: 2.2,
        b: -0.75,
        opacity: 0.85,
      },
      {
        type: "fractalNoise",
        freq: f(0.002, 0.5),
        octaves: 2,
        seed: seed + 7,
        color: dark,
        k: 1.6,
        b: -0.62,
        opacity: 0.55,
      },
      {
        type: "fractalNoise",
        freq: f(0.012, 0.03),
        octaves: 3,
        seed: seed + 13,
        color: light,
        k: 1.4,
        b: -0.5,
        opacity: 0.6,
      },
    ],
  };
}

function marble(base: string, vein: string, cloud: string, seed: number, strength = 1): Tex {
  return {
    base,
    layers: [
      {
        type: "fractalNoise",
        freq: "0.009",
        octaves: 4,
        seed: seed + 3,
        color: cloud,
        k: 1.5,
        b: -0.45,
        opacity: 0.9,
      },
      {
        type: "turbulence",
        freq: "0.0065 0.011",
        octaves: 5,
        seed,
        color: vein,
        k: -5,
        b: 1.18,
        opacity: 0.75 * strength,
      },
      {
        type: "turbulence",
        freq: "0.02 0.03",
        octaves: 3,
        seed: seed + 9,
        color: vein,
        k: -7,
        b: 1.0,
        opacity: 0.35 * strength,
      },
    ],
  };
}

function stone(base: string, speck: string, mottle: string, seed: number, fine = 0.75): Tex {
  return {
    base,
    layers: [
      {
        type: "fractalNoise",
        freq: "0.012",
        octaves: 3,
        seed,
        color: mottle,
        k: 1.6,
        b: -0.5,
        opacity: 0.7,
      },
      {
        type: "fractalNoise",
        freq: String(fine),
        octaves: 2,
        seed: seed + 5,
        color: speck,
        k: 2.2,
        b: -0.95,
        opacity: 0.6,
      },
    ],
  };
}

const TEXTURES: Record<BoardTexture, { light: Tex; dark: Tex; frame: Tex }> = {
  "acero-noce": {
    light: grain("#e9cf9f", "#b98b55", "#f6e3bd", "x", 11),
    dark: grain("#77461f", "#3b1f0c", "#9a6337", "y", 23),
    frame: grain("#3b2414", "#1d0f07", "#5a3820", "x", 31),
  },
  palissandro: {
    light: grain("#ebcaa0", "#c08d5e", "#f7dfbd", "x", 41),
    dark: grain("#6a2c1c", "#300f08", "#8e4a30", "y", 53),
    frame: grain("#2a120c", "#110604", "#4a2218", "x", 61),
  },
  carrara: {
    light: marble("#f3f0eb", "#8e877f", "#ddd6cc", 71),
    dark: marble("#2f2d33", "#cfc9c2", "#3d3a42", 83, 0.6),
    frame: marble("#cbc5bc", "#7e776e", "#e2ddd5", 97),
  },
  ardesia: {
    light: stone("#aab3b8", "#6d787e", "#c3cbd0", 101),
    dark: stone("#3d474e", "#20272c", "#56626a", 113),
    frame: stone("#1d2124", "#0a0c0d", "#2f363a", 127),
  },
  cuoio: {
    light: stone("#d6a672", "#8f5c2f", "#e8c08e", 131, 0.9),
    dark: stone("#7a4323", "#3d1c0a", "#94582f", 139, 0.9),
    frame: stone("#2c1a10", "#120a05", "#43291a", 149, 0.9),
  },
  pergamena: {
    light: stone("#f1e2c2", "#c9a876", "#e3c99a", 151, 0.45),
    dark: stone("#a77b4f", "#6d4a2a", "#c09468", 163, 0.45),
    frame: grain("#5b3f22", "#2e1d0e", "#7a5a37", "x", 173),
  },
};

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h.slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function svgOf(tex: Tex, size = 640): string {
  const parts = tex.layers.map((l, i) => {
    const [r, g, b] = rgb(l.color);
    const matrix = `0 0 0 0 ${r.toFixed(3)} 0 0 0 0 ${g.toFixed(3)} 0 0 0 0 ${b.toFixed(3)} ${l.k} 0 0 0 ${l.b}`;
    return (
      `<filter id='f${i}' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>` +
      `<feTurbulence type='${l.type}' baseFrequency='${l.freq}' numOctaves='${l.octaves}' seed='${l.seed}' stitchTiles='stitch'/>` +
      `<feColorMatrix type='matrix' values='${matrix}'/></filter>` +
      `<rect width='100%' height='100%' filter='url(#f${i})' opacity='${l.opacity ?? 1}'/>`
    );
  });
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'>` +
    `<rect width='100%' height='100%' fill='${tex.base}'/>${parts.join("")}</svg>`
  );
}

const cache = new Map<string, string>();

function uri(key: string, tex: Tex): string {
  let value = cache.get(key);
  if (!value) {
    value = `url("data:image/svg+xml,${encodeURIComponent(svgOf(tex))}")`;
    cache.set(key, value);
  }
  return value;
}

export function squareTexture(texture: BoardTexture, light: boolean): string {
  const t = TEXTURES[texture];
  return uri(`${texture}:${light ? "l" : "d"}`, light ? t.light : t.dark);
}

export function frameTexture(texture: BoardTexture): string {
  return uri(`${texture}:f`, TEXTURES[texture].frame);
}
