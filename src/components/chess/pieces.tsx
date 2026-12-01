import { memo, type ReactNode } from "react";
import type { PieceSetId } from "@/lib/chess/domain";

type Ink = "w" | "b";

// ─────────────────────────────────────────────────────────────────────────
// Staunton: sagome su griglia 100×100, base a gradini, collari e dettagli.
// Ogni sagoma è un unico tracciato (con sotto-tracciati per sfere e croce),
// così gradienti, texture e ombre si applicano al pezzo intero.
// ─────────────────────────────────────────────────────────────────────────

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const WIDE_BASE_L = "Q30 80 30 86H25.5Q22 86 22 89.5Z";
const NARROW_BASE_L = "Q32 80 32 86H27.5Q24 86 24 89.5Z";

type Shape = {
  /** Sagoma piena. */
  body: string;
  /** Linee incise (anelli, bande, criniera), disegnate sopra il materiale. */
  lines: string;
  /** Punti pieni nel colore del contorno (occhio, narice). */
  dots?: string;
  /** Tagli marcati (la mitra dell'alfiere). */
  cut?: string;
};

const SHAPES: Record<string, Shape> = {
  p: {
    body:
      "M24 94H76V89.5Q76 86 72.5 86H68Q68 79 60.5 76Q54.5 72.5 55 62H58Q62 62 62 58.5Q62 55 58 55H56.5Q63 50 63 41A13 13 0 0 0 37 41Q37 50 43.5 55H42Q38 55 38 58.5Q38 62 42 62H45Q45.5 72.5 39.5 76" +
      NARROW_BASE_L,
    lines: "M28 86H72M36 80.5Q50 83.5 64 80.5M42.5 58.5H57.5",
  },
  r: {
    body:
      "M22 94H78V89.5Q78 86 74.5 86H70Q70 80 64.5 77.5V76H66Q68.5 76 68.5 73Q68.5 70 66 70H63L61 41L66.5 36V21H59.5V27H54V21H46V27H40.5V21H33.5V36L39 41L37 70H34Q31.5 70 31.5 73Q31.5 76 34 76H35.5V77.5" +
      WIDE_BASE_L,
    lines:
      "M26 86H74M33.5 36H66.5M39 41H61M38.6 52H61.4M50 41V52M44 52V63M56 52V63M38.2 63H61.8M34 80.5Q50 83.5 66 80.5",
  },
  n: {
    body:
      "M22 94H78V89.5Q78 86 74.5 86H71Q71 79 66 77Q71 62 69 47Q67 31 57 23L58 11L51 18.5L48 11.5L44.5 20Q37 22 33 28Q27 36 24.5 44Q22 50 21.5 54Q21.5 59 25.5 60.5Q29 61.5 32 59Q35.5 56.5 40 56.5Q45 56 47.5 51.5Q49 60 43 68Q37 74 36 77" +
      WIDE_BASE_L,
    lines:
      "M26 86H74M33 80.5Q50 83.5 67 80.5M58 25Q66 34 66.5 50M62.5 30Q69 42 68 58M54.5 24Q61 31 62 40M22.5 57.5Q26 58.5 29 57M34 45Q40 44 43.5 49.5M49.5 18Q50.5 21 53 23",
    dots: `${circle(39, 33, 2.4)}${circle(26.2, 53.6, 1.5)}`,
  },
  b: {
    body:
      "M24 94H76V89.5Q76 86 72.5 86H68Q68 80 61.5 77Q57 74 57 68H59Q63 68 63 64.5Q63 61 59 61H58Q66 54 66 42Q66 30 50 18Q34 30 34 42Q34 54 42 61H41Q37 61 37 64.5Q37 68 41 68H43Q43 74 38.5 77" +
      NARROW_BASE_L +
      circle(50, 13.5, 4.6),
    lines: "M28 86H72M36 80.5Q50 83.5 64 80.5M37.5 52.5Q50 56.5 62.5 52.5M41 64.5H59",
    cut: "M57 29.5L45.5 44.5",
  },
  q: {
    body:
      "M22 94H78V89.5Q78 86 74.5 86H70Q70 80 63.5 77Q58 74 58 68H60Q64 68 64 64.5Q64 61 60 61H58L68 30L62 42L59 24L54 38L50 20L46 38L41 24L38 42L32 30L42 61H40Q36 61 36 64.5Q36 68 40 68H42Q42 74 36.5 77" +
      WIDE_BASE_L +
      circle(32, 27.5, 3.4) +
      circle(41, 21.5, 3.4) +
      circle(50, 16.8, 3.8) +
      circle(59, 21.5, 3.4) +
      circle(68, 27.5, 3.4),
    lines: "M26 86H74M34 80.5Q50 84 66 80.5M38.4 49.5Q50 53.5 61.6 49.5M40 64.5H60",
  },
  k: {
    body:
      "M22 94H78V89.5Q78 86 74.5 86H70Q70 80 63.5 77Q58 74 58 68H60Q64 68 64 64.5Q64 61 60 61H58Q61 48 65.5 37Q67 32 62 31H38Q33 32 34.5 37Q39 48 42 61H40Q36 61 36 64.5Q36 68 40 68H42Q42 74 36.5 77" +
      WIDE_BASE_L +
      "M38 31Q39.5 23.5 50 22.5Q60.5 23.5 62 31Z" +
      "M47.5 5.5H52.5V10.5H57.5V15.5H52.5V22.8H47.5V15.5H42.5V10.5H47.5Z",
    lines: "M26 86H74M34 80.5Q50 84 66 80.5M34.8 36.5H65.2M39 50Q50 53.5 61 50M40 64.5H60",
  },
};

// ─────────────────────────────────────────────────────────────────────────
// Materiali
// ─────────────────────────────────────────────────────────────────────────

type Stop = [offset: number, color: string, opacity?: number];

type Texture = {
  type: "fractalNoise" | "turbulence";
  freq: string;
  octaves: number;
  color: string;
  k: number;
  b: number;
  opacity: number;
};

type Look = {
  stops: Stop[];
  /** Gradiente orizzontale (metallo) invece che verticale. */
  across?: boolean;
  outline: string;
  detail: string;
  detailOpacity: number;
  texture?: Texture;
  /** Ombra cilindrica da sinistra (luce) a destra (ombra). */
  shade: number;
  /** Riflesso morbido in alto a sinistra. */
  gloss: number;
  /** Bordo luminoso del vetro. */
  rim?: number;
};

type Material = "legno" | "torneo" | "marmo" | "metallo" | "vetro" | "giada";

const LOOKS: Record<Material, Record<Ink, Look>> = {
  legno: {
    w: {
      stops: [
        [0, "#fbecce"],
        [0.55, "#ebcb92"],
        [1, "#cf9e5c"],
      ],
      outline: "#5e3c1f",
      detail: "#7a5230",
      detailOpacity: 0.55,
      texture: {
        type: "fractalNoise",
        freq: "0.32 0.012",
        octaves: 3,
        color: "#a06a33",
        k: 2.1,
        b: -0.78,
        opacity: 0.55,
      },
      shade: 0.9,
      gloss: 0.3,
    },
    b: {
      stops: [
        [0, "#6e4a33"],
        [0.5, "#3c2416"],
        [1, "#1a0e08"],
      ],
      outline: "#0c0603",
      detail: "#e7c79c",
      detailOpacity: 0.32,
      texture: {
        type: "fractalNoise",
        freq: "0.3 0.01",
        octaves: 3,
        color: "#000000",
        k: 2,
        b: -0.7,
        opacity: 0.5,
      },
      shade: 0.9,
      gloss: 0.32,
    },
  },
  torneo: {
    w: {
      stops: [
        [0, "#fdfbf6"],
        [1, "#e9e3d6"],
      ],
      outline: "#2b2723",
      detail: "#6d655c",
      detailOpacity: 0.5,
      shade: 0.55,
      gloss: 0.3,
    },
    b: {
      stops: [
        [0, "#3d3a37"],
        [1, "#161514"],
      ],
      outline: "#000000",
      detail: "#a39b93",
      detailOpacity: 0.42,
      shade: 0.55,
      gloss: 0.25,
    },
  },
  marmo: {
    w: {
      stops: [
        [0, "#fefdfb"],
        [1, "#e6e1d9"],
      ],
      outline: "#5d5853",
      detail: "#8d877f",
      detailOpacity: 0.5,
      texture: {
        type: "turbulence",
        freq: "0.035 0.05",
        octaves: 4,
        color: "#857e76",
        k: -6,
        b: 1.12,
        opacity: 0.75,
      },
      shade: 0.65,
      gloss: 0.5,
    },
    b: {
      stops: [
        [0, "#4a4850"],
        [1, "#18171c"],
      ],
      outline: "#040405",
      detail: "#d6d2da",
      detailOpacity: 0.35,
      texture: {
        type: "turbulence",
        freq: "0.035 0.05",
        octaves: 4,
        color: "#e2dee6",
        k: -6.5,
        b: 1.08,
        opacity: 0.55,
      },
      shade: 0.7,
      gloss: 0.45,
    },
  },
  metallo: {
    w: {
      across: true,
      stops: [
        [0, "#878f96"],
        [0.2, "#e8edf0"],
        [0.3, "#ffffff"],
        [0.52, "#b3bac0"],
        [0.8, "#656c72"],
        [1, "#c4c9cd"],
      ],
      outline: "#353b40",
      detail: "#454c52",
      detailOpacity: 0.55,
      shade: 0.25,
      gloss: 0.55,
    },
    b: {
      across: true,
      stops: [
        [0, "#55340f"],
        [0.2, "#d9a650"],
        [0.3, "#fbe3a6"],
        [0.52, "#a06a26"],
        [0.8, "#45290a"],
        [1, "#b98336"],
      ],
      outline: "#241303",
      detail: "#3a2106",
      detailOpacity: 0.55,
      shade: 0.25,
      gloss: 0.45,
    },
  },
  vetro: {
    w: {
      stops: [
        [0, "#f2f8ff", 0.72],
        [1, "#bcd6ee", 0.58],
      ],
      outline: "#4f6f8f",
      detail: "#ffffff",
      detailOpacity: 0.75,
      texture: {
        type: "fractalNoise",
        freq: "0.9",
        octaves: 2,
        color: "#ffffff",
        k: 1.4,
        b: -0.6,
        opacity: 0.35,
      },
      shade: 0.25,
      gloss: 0.85,
      rim: 0.8,
    },
    b: {
      stops: [
        [0, "#3d4a5e", 0.9],
        [1, "#0c1018", 0.94],
      ],
      outline: "#03050a",
      detail: "#a9c2de",
      detailOpacity: 0.55,
      texture: {
        type: "fractalNoise",
        freq: "0.9",
        octaves: 2,
        color: "#9fb6d0",
        k: 1.4,
        b: -0.65,
        opacity: 0.3,
      },
      shade: 0.3,
      gloss: 0.6,
      rim: 0.45,
    },
  },
  giada: {
    w: {
      stops: [
        [0, "#dcf2de"],
        [0.5, "#97c9a5"],
        [1, "#5a9574"],
      ],
      outline: "#1f4a35",
      detail: "#2c6a4a",
      detailOpacity: 0.45,
      texture: {
        type: "fractalNoise",
        freq: "0.05",
        octaves: 4,
        color: "#f1fff3",
        k: 1.7,
        b: -0.6,
        opacity: 0.6,
      },
      shade: 0.7,
      gloss: 0.55,
    },
    b: {
      stops: [
        [0, "#f6a98c"],
        [0.5, "#d6603f"],
        [1, "#952f1d"],
      ],
      outline: "#45110a",
      detail: "#ffe3d8",
      detailOpacity: 0.38,
      texture: {
        type: "fractalNoise",
        freq: "0.05",
        octaves: 4,
        color: "#ffd6c7",
        k: 1.6,
        b: -0.62,
        opacity: 0.45,
      },
      shade: 0.7,
      gloss: 0.5,
    },
  },
};

const MATERIALS = Object.keys(LOOKS) as Material[];

function isMaterial(set: PieceSetId): set is Material {
  return (MATERIALS as string[]).includes(set);
}

/** Matrice che colora il rumore di `color` con alfa = k·rumore + b. */
function colorMatrix(color: string, k: number, b: number): string {
  const n = parseInt(color.slice(1, 7), 16);
  const [r, g, bl] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3));
  return `0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${bl}  ${k} 0 0 0 ${b}`;
}

/**
 * Gradienti e filtri condivisi dai pezzi Staunton. Va messo una volta nella
 * pagina accanto ai pezzi (la scacchiera e le anteprime lo includono già);
 * gli id sono identici ovunque, quindi più copie non fanno danni.
 */
export function PieceDefs() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden
      style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}
    >
      <defs>
        <linearGradient id="tvp-shade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.45" />
        </linearGradient>
        <radialGradient id="tvp-gloss" cx="0.33" cy="0.22" r="0.42">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tvp-rim" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="0.1" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.86" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.55" />
        </linearGradient>
        {MATERIALS.flatMap((m) =>
          (["w", "b"] as Ink[]).map((ink) => {
            const look = LOOKS[m][ink];
            const t = look.texture;
            return (
              <g key={`${m}-${ink}`}>
                <linearGradient
                  id={`tvp-${m}-${ink}`}
                  x1="0"
                  y1="0"
                  x2={look.across ? 1 : 0}
                  y2={look.across ? 0 : 1}
                >
                  {look.stops.map(([offset, color, opacity]) => (
                    <stop
                      key={offset}
                      offset={offset}
                      stopColor={color}
                      stopOpacity={opacity ?? 1}
                    />
                  ))}
                </linearGradient>
                {t ? (
                  <filter
                    id={`tvp-tex-${m}-${ink}`}
                    x="0"
                    y="0"
                    width="100%"
                    height="100%"
                    colorInterpolationFilters="sRGB"
                  >
                    <feTurbulence
                      type={t.type}
                      baseFrequency={t.freq}
                      numOctaves={t.octaves}
                      seed={m.length * 7 + (ink === "w" ? 1 : 2)}
                    />
                    <feColorMatrix type="matrix" values={colorMatrix(t.color, t.k, t.b)} />
                    <feComposite operator="in" in2="SourceGraphic" />
                  </filter>
                ) : null}
              </g>
            );
          }),
        )}
      </defs>
    </svg>
  );
}

function Staunton({ ink, type, material }: { ink: Ink; type: string; material: Material }) {
  const shape = SHAPES[type] ?? SHAPES.p;
  const look = LOOKS[material][ink];
  return (
    <svg
      viewBox="0 0 100 100"
      className="h-[94%] w-[94%]"
      aria-hidden
      style={{ filter: "drop-shadow(0 1.5px 1.2px rgba(0,0,0,0.45))", overflow: "visible" }}
    >
      <path d={shape.body} fill={`url(#tvp-${material}-${ink})`} />
      {look.texture ? (
        <path
          d={shape.body}
          fill="#000"
          filter={`url(#tvp-tex-${material}-${ink})`}
          opacity={look.texture.opacity}
        />
      ) : null}
      {look.shade ? <path d={shape.body} fill="url(#tvp-shade)" opacity={look.shade} /> : null}
      {look.gloss ? <path d={shape.body} fill="url(#tvp-gloss)" opacity={look.gloss} /> : null}
      {look.rim ? <path d={shape.body} fill="url(#tvp-rim)" opacity={look.rim} /> : null}
      <path
        d={shape.lines}
        fill="none"
        stroke={look.detail}
        strokeOpacity={look.detailOpacity}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      {shape.cut ? (
        <path
          d={shape.cut}
          fill="none"
          stroke={look.outline}
          strokeWidth={3.2}
          strokeLinecap="round"
        />
      ) : null}
      {shape.dots ? <path d={shape.dots} fill={look.outline} /> : null}
      <path
        d={shape.body}
        fill="none"
        stroke={look.outline}
        strokeWidth={2.1}
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Set originali (Classico, Linea, Geometria)
// ─────────────────────────────────────────────────────────────────────────

function colors(ink: Ink, set: PieceSetId) {
  if (set === "linea") {
    return {
      fill: "none",
      stroke: ink === "w" ? "#f7f1e5" : "#1a140f",
      halo: ink === "w" ? "#2a2118" : "#f4ecdf",
      sw: 1.7,
    };
  }
  return {
    fill: ink === "w" ? "#f7f1e5" : "#241c16",
    stroke: ink === "w" ? "#2a2118" : "#f3eadc",
    halo: "none",
    sw: 1.35,
  };
}

function Body({ ink, set, children }: { ink: Ink; set: PieceSetId; children: ReactNode }) {
  const c = colors(ink, set);
  return (
    <g
      fill={c.fill}
      stroke={c.stroke}
      strokeWidth={c.sw}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {set === "linea" ? (
        <g fill="none" stroke={c.halo} strokeWidth={3.4}>
          {children}
        </g>
      ) : null}
      {children}
    </g>
  );
}

export const PieceSvg = memo(function PieceSvg({ code, set }: { code: string; set: PieceSetId }) {
  const ink = code[0] === "w" ? "w" : "b";
  const type = code[1];
  if (isMaterial(set)) return <Staunton ink={ink} type={type} material={set} />;
  if (set === "geometria") return <Geometric ink={ink} type={type} />;
  return (
    <svg viewBox="0 0 40 40" className="h-[82%] w-[82%] drop-shadow-sm" aria-hidden>
      <Body ink={ink} set={set}>
        {type === "p" && <Pawn />}
        {type === "r" && <Rook />}
        {type === "n" && <Knight />}
        {type === "b" && <Bishop />}
        {type === "q" && <Queen />}
        {type === "k" && <King />}
      </Body>
    </svg>
  );
});

function Pawn() {
  return (
    <>
      <circle cx="20" cy="13" r="4.2" />
      <path d="M15.2 29.5c.4-6 2-8.4 4.8-9.2 2.8.8 4.4 3.2 4.8 9.2" />
      <path d="M12.5 31.5h15v2.4h-15z" />
    </>
  );
}

function Rook() {
  return (
    <>
      <path d="M12 11h4v3.2h2.4V11h3.2v3.2H24.8V11H29v4.4H12z" />
      <path d="M14 15.4h12v12.2H14z" />
      <path d="M12 29.2h16v2.6H12z" />
    </>
  );
}

function Knight() {
  return (
    <path d="M13.5 32.2h14.2v-2.4c-3.6-.2-5.2-2-6.2-4.6l5.6-3.6c2.2-1.4 3.2-3.4 2.6-6.2-.4-1.6-1.2-2.6-1.6-3.2l2.2-4.6-3.4 1.6-3.2-2.2 1.2 4.4c-2.2-.2-4 .8-5.2 2.6-1.2 1.8-2 4.6-2 7.4 0 2.6.6 4.4 1.4 5.8-1.8 1.6-3.6 2.6-5.6 2.8v2.2z" />
  );
}

function Bishop() {
  return (
    <>
      <circle cx="20" cy="10.2" r="2.3" />
      <path d="M20 13.2c-4.6 1.6-7 5-7 9.2 0 2.2.8 4 2.2 5.4-2.2 1.2-3.8 3.4-4.2 5.6h18c-.4-2.2-2-4.4-4.2-5.6 1.4-1.4 2.2-3.2 2.2-5.4 0-4.2-2.4-7.6-7-9.2z" />
      <path d="M20 15.2v6.4" fill="none" />
      <path d="M13.2 31.6h13.6v2.4H13.2z" />
    </>
  );
}

function Queen() {
  return (
    <>
      <circle cx="10.5" cy="13" r="1.6" />
      <circle cx="16" cy="10" r="1.6" />
      <circle cx="20" cy="8.4" r="1.7" />
      <circle cx="24" cy="10" r="1.6" />
      <circle cx="29.5" cy="13" r="1.6" />
      <path d="M11 15.2 14.2 28h11.6L29 15.2l-4.2 3.2L20 14.2l-4.8 4.2z" />
      <path d="M12.4 30h15.2v2.5H12.4z" />
    </>
  );
}

function King() {
  return (
    <>
      <path d="M18.6 5.2h2.8v2.6h2.7v2.6h-2.7v2.5h-2.8V10.4h-2.7V7.8h2.7z" />
      <path d="M13.2 16.4c1.6-.8 3.6.2 5.2 1.6 1.2.8 2 1.2 1.6 1.2s.4-.4 1.6-1.2c1.6-1.4 3.6-2.4 5.2-1.6 1 .6 1.4 1.6 1.2 2.8-1.2 2.4-3.4 4.2-5.4 5.2 0 2.2-.4 4.2-.8 5.6H18.2c-.4-1.4-.8-3.4-.8-5.6-2-.1-4.2-2.8-5.4-5.2-.2-1.2.2-2.2 1.2-2.8z" />
      <path d="M12.2 30.4h15.6v2.6H12.2z" />
    </>
  );
}

function Geometric({ ink, type }: { ink: Ink; type: string }) {
  const fill = ink === "w" ? "#f7f1e5" : "#241c16";
  const stroke = ink === "w" ? "#2a2118" : "#f3eadc";
  return (
    <svg viewBox="0 0 40 40" className="h-[78%] w-[78%]" aria-hidden>
      <g fill={fill} stroke={stroke} strokeWidth="1.6">
        {type === "p" && <circle cx="20" cy="20" r="7" />}
        {type === "r" && <rect x="12" y="12" width="16" height="16" />}
        {type === "n" && <polygon points="12,28 16,12 28,16 24,28" />}
        {type === "b" && <polygon points="20,8 30,20 20,32 10,20" />}
        {type === "q" && (
          <>
            <circle cx="20" cy="20" r="8" />
            <circle cx="20" cy="8" r="2" />
            <circle cx="31" cy="14" r="2" />
            <circle cx="31" cy="26" r="2" />
            <circle cx="9" cy="14" r="2" />
            <circle cx="9" cy="26" r="2" />
          </>
        )}
        {type === "k" && (
          <>
            <circle cx="20" cy="22" r="8" />
            <path d="M20 8v8M16 12h8" fill="none" />
          </>
        )}
      </g>
    </svg>
  );
}
