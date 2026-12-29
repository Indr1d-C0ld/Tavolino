import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";
import type { Style } from "./strength.ts";
import { OPENING_LINES, positionKey } from "./openings.ts";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/**
 * `local`: in due sullo stesso dispositivo, l'avversario è un nome scritto a mano.
 * `table`: in due sullo stesso dispositivo, tutti e due con il proprio account.
 */
export type Mode = "engine" | "local" | "table" | "online" | "import";
export type GameStatus = "waiting" | "playing" | "finished";
export type Result = "1-0" | "0-1" | "1/2-1/2";
export type Bucket = "none" | "bullet" | "blitz" | "rapid" | "classical";
export type PieceSetId =
  "legno" | "torneo" | "marmo" | "metallo" | "vetro" | "giada" | "classico" | "linea" | "geometria";

export type StoredMove = {
  san: string;
  uci: string;
  from: string;
  to: string;
  fen: string;
  whiteMs: number | null;
  blackMs: number | null;
};

export type PlyNote = {
  san: string;
  /** Perdita in centipedoni per chi ha mosso (i matti valgono 1000): solo per riferimento. */
  loss: number;
  best: boolean;
  /** Valutazione dopo la mossa, dal punto di vista del Bianco (i matti valgono ±1000). */
  cp: number | null;
  /**
   * Calo della probabilità di vittoria di chi ha mosso, in punti percentuali (0–100).
   * È quello che decide etichette e precisione. Manca nelle analisi salvate prima
   * della correzione: quelle si ricalcolano.
   */
  drop?: number;
  /** Mossa consigliata da Stockfish al posto di quella giocata (UCI). */
  bestUci?: string;
};

export type AnalysisPayload = {
  plies: PlyNote[];
};

export type Prefs = {
  board: string;
  pieces: PieceSetId;
  coords: boolean;
  dots: boolean;
  sound: boolean;
};

export const DEFAULT_PREFS: Prefs = {
  board: "noce",
  pieces: "legno",
  coords: true,
  dots: true,
  sound: true,
};

/** Texture disegnate in `components/chess/textures.ts`; senza, la scacchiera è a tinta unita. */
export type BoardTexture =
  "acero-noce" | "palissandro" | "carrara" | "ardesia" | "cuoio" | "pergamena";

export type BoardTheme = {
  id: string;
  name: string;
  texture?: BoardTexture;
  /** Cornice attorno alla scacchiera: colore del legno/pietra e colore delle coordinate incise. */
  frame?: { base: string; ink: string };
  light: string;
  dark: string;
  last: string;
  check: string;
  coordOnLight: string;
  coordOnDark: string;
};

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: "intarsio",
    name: "Acero e noce",
    texture: "acero-noce",
    frame: { base: "#3b2414", ink: "#e9cf9f" },
    light: "#e8cf9f",
    dark: "#7a4a26",
    last: "#f2c14e8c",
    check: "#e0573fb0",
    coordOnLight: "#6a4524",
    coordOnDark: "#f1dcb3",
  },
  {
    id: "palissandro",
    name: "Palissandro",
    texture: "palissandro",
    frame: { base: "#2a120c", ink: "#e7b98d" },
    light: "#e9c9a0",
    dark: "#6b2e1f",
    last: "#f2c14e8c",
    check: "#e0573fb0",
    coordOnLight: "#6b2e1f",
    coordOnDark: "#f1d4b0",
  },
  {
    id: "carrara",
    name: "Marmo di Carrara",
    texture: "carrara",
    frame: { base: "#c9c3ba", ink: "#4b4640" },
    light: "#f1eee9",
    dark: "#3c3a3f",
    last: "#d9b45a80",
    check: "#d25a48a8",
    coordOnLight: "#55514c",
    coordOnDark: "#e9e6e1",
  },
  {
    id: "ardesia",
    name: "Ardesia",
    texture: "ardesia",
    frame: { base: "#1d2124", ink: "#b9c2c8" },
    light: "#aab3b8",
    dark: "#3f4a51",
    last: "#e8c06a80",
    check: "#d25a48a8",
    coordOnLight: "#2f383e",
    coordOnDark: "#d5dde2",
  },
  {
    id: "cuoio",
    name: "Cuoio",
    texture: "cuoio",
    frame: { base: "#2c1a10", ink: "#d9a86c" },
    light: "#d7a874",
    dark: "#7b4424",
    last: "#f5d06a80",
    check: "#d9503ca8",
    coordOnLight: "#6b3a1e",
    coordOnDark: "#f0cfa4",
  },
  {
    id: "pergamena",
    name: "Pergamena",
    texture: "pergamena",
    frame: { base: "#5b3f22", ink: "#f0dcb4" },
    light: "#f1e2c2",
    dark: "#a77b4f",
    last: "#c9952f70",
    check: "#b8432f90",
    coordOnLight: "#7a5733",
    coordOnDark: "#f6ead2",
  },
  {
    id: "noce",
    name: "Noce",
    light: "#f0d9b5",
    dark: "#b58863",
    last: "#e0b15acc",
    check: "#d4785ae0",
    coordOnLight: "#6b4e32",
    coordOnDark: "#f3e6d0",
  },
  {
    id: "torneo",
    name: "Torneo",
    light: "#eeeed2",
    dark: "#769656",
    last: "#f6f669cc",
    check: "#d4785ae0",
    coordOnLight: "#4a6134",
    coordOnDark: "#f4f4e4",
  },
  {
    id: "notte",
    name: "Notte",
    light: "#d5dce4",
    dark: "#3e5c86",
    last: "#e0b15acc",
    check: "#d4785ae0",
    coordOnLight: "#2c415f",
    coordOnDark: "#e7eef6",
  },
  {
    id: "marmo",
    name: "Marmo",
    light: "#ece7e1",
    dark: "#8d868f",
    last: "#e0b15acc",
    check: "#d4785ae0",
    coordOnLight: "#5c564f",
    coordOnDark: "#f6f3ef",
  },
  {
    id: "inchiostro",
    name: "Inchiostro",
    light: "#f4efe6",
    dark: "#3a3128",
    last: "#e0b15acc",
    check: "#d4785ae0",
    coordOnLight: "#4a3d32",
    coordOnDark: "#f4ecdf",
  },
  {
    id: "contrasto",
    name: "Contrasto",
    light: "#f7f4ef",
    dark: "#1c1a17",
    last: "#e0b15ae6",
    check: "#d4785ae6",
    coordOnLight: "#1c1a17",
    coordOnDark: "#f7f4ef",
  },
];

export const PIECE_SETS: { id: PieceSetId; name: string; detail: string }[] = [
  { id: "legno", name: "Legno", detail: "Staunton in bosso ed ebano" },
  { id: "torneo", name: "Torneo", detail: "Staunton da circolo, opaco" },
  { id: "marmo", name: "Marmo", detail: "Bianco venato e nero Marquina" },
  { id: "metallo", name: "Argento e bronzo", detail: "Metallo lucidato" },
  { id: "vetro", name: "Vetro", detail: "Cristallo e vetro fumé" },
  { id: "giada", name: "Giada e corallo", detail: "Pietre dure" },
  { id: "classico", name: "Classico", detail: "Il disegno originale" },
  { id: "linea", name: "Linea", detail: "Solo contorni" },
  { id: "geometria", name: "Geometria", detail: "Forme astratte" },
];

export function themeById(id: string): BoardTheme {
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0];
}

export function sanitizePrefs(raw: unknown): Prefs {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<Prefs>;
  const pieces = PIECE_SETS.some((p) => p.id === o.pieces)
    ? (o.pieces as PieceSetId)
    : DEFAULT_PREFS.pieces;
  const board = BOARD_THEMES.some((t) => t.id === o.board) ? String(o.board) : DEFAULT_PREFS.board;
  return {
    board,
    pieces,
    coords: o.coords !== false,
    dots: o.dots !== false,
    sound: o.sound !== false,
  };
}

export type Level = {
  level: number;
  name: string;
  rating: number;
  /** Che avversario è, in parole. */
  blurb: string;
  depth: number;
  movetime: number;
  /** Per quante semimosse può seguire il repertorio di aperture. */
  book: number;
} & Style;

/**
 * I livelli. Sotto c'è sempre Stockfish 19: cambia quanto calcola e quanto è disposto ad
 * accontentarsi (vedi `strength.ts`). Nessun livello gioca mosse a caso. Il punteggio è
 * misurato con `scripts/motore/torneo.mjs`, contro Stockfish limitato con UCI_Elo.
 */
export const LEVELS: Level[] = [
  {
    level: 1,
    name: "Primi passi",
    rating: 550,
    blurb: "Conosce le regole e poco più: regala volentieri.",
    depth: 1,
    movetime: 300,
    book: 2,
    multipv: 24,
    temp: 190,
    maxLoss: 500,
  },
  {
    level: 2,
    name: "Scolaro",
    rating: 850,
    blurb: "Sviluppa i pezzi, ma vede solo le minacce dirette.",
    depth: 1,
    movetime: 300,
    book: 4,
    multipv: 20,
    temp: 130,
    maxLoss: 380,
  },
  {
    level: 3,
    name: "Circolo",
    rating: 1200,
    blurb: "Non lascia pezzi in presa; sbaglia i piani e le tattiche lunghe.",
    depth: 2,
    movetime: 400,
    book: 8,
    multipv: 14,
    temp: 97,
    maxLoss: 280,
  },
  {
    level: 4,
    name: "Agonista",
    rating: 1500,
    blurb: "Punisce gli errori semplici e difende con ordine.",
    depth: 3,
    movetime: 500,
    book: 10,
    multipv: 12,
    temp: 75,
    maxLoss: 210,
  },
  {
    level: 5,
    name: "Esperto",
    rating: 1800,
    blurb: "Vede le combinazioni brevi: serve un piano vero.",
    depth: 4,
    movetime: 600,
    book: 14,
    multipv: 10,
    temp: 56,
    maxLoss: 150,
  },
  {
    level: 6,
    name: "Maestro",
    rating: 2200,
    blurb: "Concede poco e converte i vantaggi.",
    depth: 5,
    movetime: 800,
    book: 16,
    multipv: 8,
    temp: 39,
    maxLoss: 105,
  },
  {
    level: 7,
    name: "Grande maestro",
    rating: 2550,
    blurb: "Quasi sempre la mossa giusta.",
    depth: 7,
    movetime: 1000,
    book: 18,
    multipv: 6,
    temp: 25,
    maxLoss: 80,
  },
  {
    level: 8,
    name: "Stockfish",
    rating: 3000,
    blurb: "Il motore a piena forza, senza sconti.",
    depth: 24,
    movetime: 1800,
    book: 18,
    multipv: 1,
    temp: 0,
    maxLoss: 0,
  },
];

export function levelById(level: number): Level {
  return LEVELS.find((l) => l.level === level) ?? LEVELS[2];
}

export const TIME_PRESETS: {
  id: string;
  label: string;
  initialMs: number | null;
  incrementMs: number;
}[] = [
  { id: "none", label: "Senza orologio", initialMs: null, incrementMs: 0 },
  { id: "1+0", label: "1+0", initialMs: 60_000, incrementMs: 0 },
  { id: "3+2", label: "3+2", initialMs: 180_000, incrementMs: 2_000 },
  { id: "5+0", label: "5+0", initialMs: 300_000, incrementMs: 0 },
  { id: "10+5", label: "10+5", initialMs: 600_000, incrementMs: 5_000 },
  { id: "15+10", label: "15+10", initialMs: 900_000, incrementMs: 10_000 },
  { id: "30+0", label: "30+0", initialMs: 1_800_000, incrementMs: 0 },
];

export function bucketOf(initialMs: number | null, incrementMs: number): Bucket {
  if (initialMs == null) return "none";
  const est = initialMs / 1000 + 40 * (incrementMs / 1000);
  if (est < 180) return "bullet";
  if (est < 480) return "blitz";
  if (est < 1500) return "rapid";
  return "classical";
}

export function bucketLabel(bucket: string): string {
  if (bucket === "bullet") return "Bullet";
  if (bucket === "blitz") return "Blitz";
  if (bucket === "rapid") return "Rapid";
  if (bucket === "classical") return "Classica";
  return "Senza orologio";
}

export function formatClock(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}:${String(m % 60).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function clockLabel(initialMs: number | null, incrementMs: number): string {
  if (initialMs == null) return "Senza orologio";
  const base = Math.round(initialMs / 60000);
  const inc = Math.round(incrementMs / 1000);
  return inc ? `${base}+${inc}` : `${base}+0`;
}

const OPENINGS: [string, string][] = [
  ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3", "Spagnola chiusa"],
  ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7", "Spagnola chiusa"],
  ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6", "Spagnola aperta"],
  ["e4 e5 Nf3 Nc6 Bb5 a6", "Spagnola"],
  ["e4 e5 Nf3 Nc6 Bb5", "Spagnola"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 c3", "Italiana"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5", "Giuoco piano"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6", "Difesa dei due cavalli"],
  ["e4 e5 Nf3 Nc6 Bc4", "Italiana"],
  ["e4 e5 Nf3 Nf6", "Difesa russa"],
  ["e4 e5 Nf3 d6", "Philidor"],
  ["e4 e5 Nf3 Nc6 d4", "Scozzese"],
  ["e4 e5 f4", "Gambetto di re"],
  ["e4 e5", "Partita di re"],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3", "Siciliana Najdorf / classica"],
  ["e4 c5 Nf3 d6 d4", "Siciliana aperta"],
  ["e4 c5 Nf3 Nc6", "Siciliana"],
  ["e4 c5 Nf3 e6", "Siciliana"],
  ["e4 c5 Nf3 d6", "Siciliana"],
  ["e4 c5 c3", "Siciliana Alapin"],
  ["e4 c5", "Siciliana"],
  ["e4 e6 d4 d5", "Francese"],
  ["e4 e6", "Francese"],
  ["e4 c6 d4 d5", "Caro-Kann"],
  ["e4 c6", "Caro-Kann"],
  ["e4 d5", "Scandinava"],
  ["e4 g6 d4 Bg7", "Moderna"],
  ["e4 g6", "Moderna"],
  ["e4 d6 d4 Nf6", "Pirc"],
  ["e4 d6", "Pirc"],
  ["e4 Nf6", "Alekhine"],
  ["d4 d5 c4 e6 Nc3 Nf6", "Gambetto di donna rifiutato"],
  ["d4 d5 c4 e6", "Gambetto di donna rifiutato"],
  ["d4 d5 c4 c6", "Slava"],
  ["d4 d5 c4 dxc4", "Gambetto di donna accettato"],
  ["d4 d5 c4", "Gambetto di donna"],
  ["d4 Nf6 c4 g6 Nc3 d5", "Grünfeld"],
  ["d4 Nf6 c4 g6", "Indiana di re"],
  ["d4 Nf6 c4 e6 Nc3 Bb4", "Nimzo-indiana"],
  ["d4 Nf6 c4 e6 Nf3 b6", "Indiana di donna"],
  ["d4 Nf6 c4 e6", "Indiana"],
  ["d4 Nf6 Nf3 g6", "Indiana di re"],
  ["d4 Nf6", "Sistema indiano"],
  ["d4 d5", "Giuoco di donna"],
  ["c4 e5", "Inglese"],
  ["c4 c5", "Inglese simmetrica"],
  ["c4 Nf6", "Inglese"],
  ["c4", "Inglese"],
  ["Nf3 d5 c4", "Réti"],
  ["Nf3 d5", "Réti"],
  ["Nf3 Nf6", "Réti"],
  ["Nf3", "Zukertort"],
  ["f4", "Bird"],
  ["b3", "Larsen"],
  ["g3", "Fianchetto di re"],
];

let openingNames: Map<string, string> | null = null;

/** Nome per ogni posizione nota: le radici qui sopra più il punto d'arrivo delle linee del repertorio. */
function namesByPosition(): Map<string, string> {
  if (openingNames) return openingNames;
  openingNames = new Map();
  // Ogni linea dà il suo nome da dove si separa dalle altre, non solo in fondo.
  const seen = new Map<string, number>();
  for (const l of OPENING_LINES)
    l.moves.forEach((_, i) => {
      const k = l.moves.slice(0, i + 1).join(" ");
      seen.set(k, (seen.get(k) ?? 0) + 1);
    });
  for (const l of OPENING_LINES) {
    const chess = new Chess();
    l.moves.forEach((san, i) => {
      chess.move(san);
      const own = seen.get(l.moves.slice(0, i + 1).join(" ")) === 1 || i === l.moves.length - 1;
      if (own && i >= 2) openingNames!.set(positionKey(chess.fen()), `${l.family}: ${l.name}`);
    });
  }
  for (const [line, name] of OPENINGS) {
    const chess = new Chess();
    for (const san of line.split(" ")) chess.move(san);
    openingNames.set(positionKey(chess.fen()), name);
  }
  return openingNames;
}

/**
 * L'apertura di una partita: vale l'ultima posizione conosciuta, così si riconosce anche
 * chi ci arriva con un altro ordine di mosse.
 */
export function detectOpening(sans: string[]): string | null {
  const names = namesByPosition();
  const chess = new Chess();
  let found: string | null = null;
  for (const san of sans.slice(0, 24)) {
    try {
      chess.move(san);
    } catch {
      break;
    }
    found = names.get(positionKey(chess.fen())) ?? found;
  }
  return found;
}

const FIGURE_IT: Record<string, string> = { K: "R", Q: "D", R: "T", B: "A", N: "C" };

/** Una mossa in notazione italiana: Nf3 → Cf3, exd8=Q → exd8=D. Solo per mostrarla. */
export function itSan(san: string): string {
  return san.replace(/[KQRBN]/g, (c) => FIGURE_IT[c]);
}

export function playUci(chess: Chess, uci: string): Move | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  try {
    return chess.move({
      from: uci.slice(0, 2) as Square,
      to: uci.slice(2, 4) as Square,
      promotion: (uci[4] as PieceSymbol | undefined) ?? undefined,
    });
  } catch {
    return null;
  }
}

export function newChess(fen: string): Chess {
  return fen === "start" || fen === START_FEN ? new Chess() : new Chess(fen);
}

export function replay(initialFen: string, moves: StoredMove[]): Chess {
  const chess = newChess(initialFen);
  for (const m of moves) {
    const played = playUci(chess, m.uci);
    if (!played) throw new Error("Sequenza di mosse non valida");
  }
  return chess;
}

export type Facts = {
  promotions: number;
  under: number;
  ep: number;
  castles: number;
  matePiece: string | null;
  plies: number;
  sans: string[];
};

export function factsOf(chess: Chess): Facts {
  const hist = chess.history({ verbose: true });
  let promotions = 0;
  let under = 0;
  let ep = 0;
  let castles = 0;
  for (const m of hist) {
    if (m.isPromotion()) {
      promotions += 1;
      if (m.promotion && m.promotion !== "q") under += 1;
    }
    if (m.isEnPassant()) ep += 1;
    if (m.isKingsideCastle() || m.isQueensideCastle()) castles += 1;
  }
  return {
    promotions,
    under,
    ep,
    castles,
    matePiece: chess.isCheckmate() && hist.length ? hist[hist.length - 1].piece : null,
    plies: hist.length,
    sans: hist.map((m) => m.san),
  };
}

export function outcomeOf(chess: Chess): { result: Result; reason: string } | null {
  if (chess.isCheckmate()) {
    return { result: chess.turn() === "w" ? "0-1" : "1-0", reason: "scacco matto" };
  }
  if (chess.isStalemate()) return { result: "1/2-1/2", reason: "stallo" };
  if (chess.isThreefoldRepetition()) return { result: "1/2-1/2", reason: "triplice ripetizione" };
  if (chess.isInsufficientMaterial())
    return { result: "1/2-1/2", reason: "materiale insufficiente" };
  if (chess.isDraw()) return { result: "1/2-1/2", reason: "regola delle 50 mosse" };
  return null;
}

export function buildPgn(opts: {
  initialFen: string;
  white: string;
  black: string;
  result: string | null;
  moves: StoredMove[];
  time: string;
}): string {
  const chess = newChess(opts.initialFen);
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, ".");
  chess.setHeader("Event", "Tavolino");
  chess.setHeader("Site", "Tavolino");
  chess.setHeader("Date", date);
  chess.setHeader("White", opts.white);
  chess.setHeader("Black", opts.black);
  chess.setHeader("Result", opts.result ?? "*");
  chess.setHeader("TimeControl", opts.time);
  if (opts.initialFen !== START_FEN && opts.initialFen !== "start") {
    chess.setHeader("SetUp", "1");
    chess.setHeader("FEN", opts.initialFen);
  }
  for (const m of opts.moves) playUci(chess, m.uci);
  return chess.pgn();
}

export function timeControlTag(initialMs: number | null, incrementMs: number): string {
  if (initialMs == null) return "-";
  return `${Math.round(initialMs / 1000)}+${Math.round(incrementMs / 1000)}`;
}

// ── Analisi ──────────────────────────────────────────────────────────────
//
// Le mosse si giudicano dal calo della probabilità di vittoria di chi muove, non
// dai centipedoni: perdere 300 punti da +900 non cambia niente, perderli da +100
// cambia la partita. Curva e formule sono quelle pubbliche di Lichess.

/** Valutazione dal punto di vista del Bianco: centipedoni oppure matto in N (positivo = matta il Bianco). */
export type WhiteEval = { cp: number | null; mate: number | null };

/** Probabilità di vittoria del Bianco (0–100), o null se la valutazione manca. */
export function whiteWinPercent(e: WhiteEval | null | undefined): number | null {
  if (!e) return null;
  if (e.mate != null && e.mate !== 0) return e.mate > 0 ? 100 : 0;
  if (e.cp == null) return null;
  const cp = Math.max(-1000, Math.min(1000, e.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Centipedoni dal punto di vista del Bianco, con i matti a ±1000 (per grafico e perdita). */
export function whiteCp(e: WhiteEval | null | undefined): number | null {
  if (!e) return null;
  if (e.mate != null && e.mate !== 0) return e.mate > 0 ? 1000 : -1000;
  return e.cp == null ? null : Math.max(-1000, Math.min(1000, e.cp));
}

/**
 * Valutazione di una posizione finale, senza motore: matto, stallo o materiale
 * insufficiente. Null se la partita non è finita lì.
 */
export function terminalEval(fen: string): WhiteEval | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  if (chess.isCheckmate()) return { cp: null, mate: chess.turn() === "w" ? -1 : 1 };
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { cp: 0, mate: null };
  return null;
}

/**
 * La nota di una mossa, date le valutazioni (lato Bianco) prima e dopo.
 *
 * Se la mossa giocata è proprio quella che il motore consigliava, non può aver
 * perso niente: un calo fra le due valutazioni è solo rumore della ricerca (una
 * posizione valutata più a fondo dell'altra). In quel caso la valutazione dopo
 * non scende sotto quella di prima, e calo e perdita sono zero.
 */
export function plyNote(
  san: string,
  mover: "w" | "b",
  before: WhiteEval | null,
  after: WhiteEval | null,
  best: boolean,
): PlyNote {
  const sign = mover === "w" ? 1 : -1;
  const cb = whiteCp(before);
  let ca = whiteCp(after);
  const wb = whiteWinPercent(before);
  let wa = whiteWinPercent(after);
  if (best && wb != null && wa != null && sign * (wb - wa) > 0) {
    wa = wb;
    ca = cb;
  }
  const drop = wb == null || wa == null ? 0 : Math.max(0, sign * (wb - wa));
  const loss = cb == null || ca == null ? 0 : Math.max(0, sign * (cb - ca));
  return { san, loss: Math.round(loss), best, cp: ca, drop: Math.round(drop * 10) / 10 };
}

export type MoveTag = "best" | "good" | "inaccuracy" | "mistake" | "blunder";

/**
 * Etichetta di una mossa. Con `drop` (analisi nuove): soglie di Lichess sul calo
 * della probabilità di vittoria, 5 / 10 / 15 punti. Senza (analisi vecchie): le
 * soglie in centipedoni di prima.
 */
export function tagOf(loss: number, best: boolean, drop?: number | null): MoveTag {
  if (drop != null) {
    if (best || drop < 2) return "best";
    if (drop < 5) return "good";
    if (drop < 10) return "inaccuracy";
    if (drop < 15) return "mistake";
    return "blunder";
  }
  if (best || loss <= 8) return "best";
  if (loss <= 30) return "good";
  if (loss <= 80) return "inaccuracy";
  if (loss <= 200) return "mistake";
  return "blunder";
}

export function tagGlyph(tag: MoveTag): string {
  if (tag === "inaccuracy") return "?!";
  if (tag === "mistake") return "?";
  if (tag === "blunder") return "??";
  return "";
}

/** Precisione di una singola mossa (0–100) dal calo della probabilità di vittoria. */
export function moveAccuracy(drop: number): number {
  const raw = 103.1668 * Math.exp(-0.04354 * Math.max(0, drop)) - 3.1669 + 1;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Precisione di un giocatore: media fra la media aritmetica e quella armonica
 * delle precisioni delle sue mosse. L'armonica pesa di più le sviste gravi, come
 * fa Lichess, senza che una sola mossa porti tutto a zero.
 */
export function accuracyFromDrops(drops: number[]): number | null {
  if (!drops.length) return null;
  const acc = drops.map(moveAccuracy);
  const mean = acc.reduce((a, b) => a + b, 0) / acc.length;
  const harmonic = acc.length / acc.reduce((a, b) => a + 1 / Math.max(1, b), 0);
  return Math.round(Math.max(0, Math.min(100, (mean + harmonic) / 2)));
}

/**
 * Riepilogo di un'analisi. `firstMover` è chi muove per primo nella partita: in
 * una partita che parte da una posizione col Nero al tratto, la prima nota è sua.
 */
export function summarizeAnalysis(plies: PlyNote[], firstMover: "w" | "b" = "w") {
  const drops = { w: [] as number[], b: [] as number[] };
  const count = {
    w: { blunder: 0, mistake: 0, inaccuracy: 0 },
    b: { blunder: 0, mistake: 0, inaccuracy: 0 },
  };
  const complete = plies.every((p) => p.drop != null);
  plies.forEach((p, i) => {
    const side: "w" | "b" = (i % 2 === 0) === (firstMover === "w") ? "w" : "b";
    const tag = tagOf(Math.max(0, Math.round(p.loss)), p.best, p.drop);
    if (p.drop != null) drops[side].push(p.drop);
    if (tag === "blunder" || tag === "mistake" || tag === "inaccuracy") count[side][tag] += 1;
  });
  return {
    // Senza i cali (analisi vecchie) la precisione non si calcola: meglio niente che un numero sbagliato.
    accuracyWhite: complete ? accuracyFromDrops(drops.w) : null,
    accuracyBlack: complete ? accuracyFromDrops(drops.b) : null,
    blundersWhite: count.w.blunder,
    blundersBlack: count.b.blunder,
    mistakesWhite: count.w.mistake,
    mistakesBlack: count.b.mistake,
    inaccuraciesWhite: count.w.inaccuracy,
    inaccuraciesBlack: count.b.inaccuracy,
  };
}

export function kFactor(games: number): number {
  if (games < 20) return 40;
  if (games < 50) return 28;
  return 16;
}

export function rate(player: number, opponent: number, score: number, games: number) {
  const expected = 1 / (1 + 10 ** ((opponent - player) / 400));
  const delta = Math.round(kFactor(games) * (score - expected));
  return { delta, next: Math.max(100, player + delta) };
}

export function scoreFor(color: "w" | "b", result: Result): number {
  if (result === "1/2-1/2") return 0.5;
  if (color === "w") return result === "1-0" ? 1 : 0;
  return result === "0-1" ? 1 : 0;
}

export function resultLabel(result: string | null, reason: string | null): string {
  const head =
    result === "1-0"
      ? "Vince il Bianco"
      : result === "0-1"
        ? "Vince il Nero"
        : result === "1/2-1/2"
          ? "Patta"
          : "In corso";
  return reason ? `${head} · ${reason}` : head;
}

export function materialScore(chess: Chess): number {
  const val: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let s = 0;
  for (const row of chess.board()) {
    for (const p of row) {
      if (!p) continue;
      s += (p.color === "w" ? 1 : -1) * (val[p.type] ?? 0);
    }
  }
  return s;
}

export type Snap = {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  winsWhite: number;
  winsBlack: number;
  gamesWhite: number;
  gamesBlack: number;
  engineWins: number;
  maxEngineBeaten: number;
  drawsVsStrong: number;
  localGames: number;
  onlineGames: number;
  imports: number;
  analyzed: number;
  bestAccuracy: number;
  cleanGames: number;
  sharpGames: number;
  perfectGames: number;
  promotions: number;
  underpromotions: number;
  enPassants: number;
  castles: number;
  pawnMates: number;
  knightMates: number;
  bishopMates: number;
  rookMates: number;
  queenMates: number;
  mates: number;
  shortWins: number;
  longGames: number;
  bullet: number;
  blitz: number;
  rapid: number;
  classical: number;
  night: number;
  morning: number;
  peak: number;
  playDays: number;
  bestStreak: number;
  puzzlesSolved: number;
  puzzleStreak: number;
  puzzlePeak: number;
  openingsLearned: number;
  openingsMastered: number;
};

export type Achv = {
  code: string;
  title: string;
  detail: string;
  target: number;
  progress: (s: Snap) => number;
};

function a(
  code: string,
  title: string,
  detail: string,
  target: number,
  progress: (s: Snap) => number,
): Achv {
  return { code, title, detail, target, progress };
}

export const ACHIEVEMENTS: Achv[] = [
  a("prima", "Prima luce", "Concludi una partita al tavolo.", 1, (s) => s.games),
  a("vittoria", "Prima vittoria", "Vinci una partita valutata.", 1, (s) => s.wins),
  a("matto", "Scacco matto", "Chiudi una partita con il matto.", 1, (s) => s.mates),
  a("dieci", "Dieci sere", "Dieci partite concluse.", 10, (s) => s.games),
  a("cinquanta", "Cinquantina", "Cinquanta partite concluse.", 50, (s) => s.games),
  a("cento", "Cento partite", "Un centinaio di partite alle spalle.", 100, (s) => s.games),
  a(
    "motore6",
    "Contro il maestro",
    "Batti il motore dal livello Maestro in su.",
    6,
    (s) => s.maxEngineBeaten,
  ),
  a("motore8", "Contro Stockfish", "Batti il livello Stockfish.", 8, (s) => s.maxEngineBeaten),
  a(
    "pareggio",
    "Pareggio onorevole",
    "Patta contro Maestro o più forte.",
    1,
    (s) => s.drawsVsStrong,
  ),
  a(
    "casa",
    "Tavolo di casa",
    "Concludi una partita in due, allo stesso tavolo.",
    1,
    (s) => s.localGames,
  ),
  a("casa10", "Casa piena", "Dieci partite in famiglia.", 10, (s) => s.localGames),
  a("stanza", "Stanza", "Concludi una partita online.", 1, (s) => s.onlineGames),
  a("importa", "Archivio", "Importa una partita in PGN.", 1, (s) => s.imports),
  a("analisi5", "Studioso", "Analizza cinque partite.", 5, (s) => s.analyzed),
  a("analisi20", "Ricercatore", "Analizza venti partite.", 20, (s) => s.analyzed),
  a(
    "pulita",
    "Mano pulita",
    "Una partita analizzata, almeno 15 mosse, zero sviste.",
    1,
    (s) => s.cleanGames,
  ),
  a("precisa", "Precisione", "Raggiungi il 90% di accuratezza.", 90, (s) => s.bestAccuracy),
  a("fermo", "Occhio fermo", "Raggiungi il 97% di accuratezza.", 97, (s) => s.bestAccuracy),
  a("arrocco", "Arrocco", "Arrocca in una partita.", 1, (s) => s.castles),
  a("ep", "En passant", "Cattura en passant.", 1, (s) => s.enPassants),
  a("promo", "Promozione", "Promuovi un pedone.", 1, (s) => s.promotions),
  a(
    "under",
    "Sottopromozione",
    "Promuovi in un pezzo diverso dalla donna.",
    1,
    (s) => s.underpromotions,
  ),
  a("mp", "Matto di pedone", "Dai matto con un pedone.", 1, (s) => s.pawnMates),
  a("mn", "Matto di cavallo", "Dai matto con un cavallo.", 1, (s) => s.knightMates),
  a(
    "mini",
    "Miniatura",
    "Vinci una partita valutata in non più di 20 mosse.",
    1,
    (s) => s.shortWins,
  ),
  a("lunga", "Maratona", "Concludi una partita di almeno 80 mosse.", 1, (s) => s.longGames),
  a(
    "colori",
    "Entrambi i colori",
    "Vinci una valutata col Bianco e una col Nero.",
    2,
    (s) => (s.winsWhite > 0 ? 1 : 0) + (s.winsBlack > 0 ? 1 : 0),
  ),
  a(
    "ritmi",
    "Quattro ritmi",
    "Gioca bullet, blitz, rapid e classica.",
    4,
    (s) =>
      (s.bullet > 0 ? 1 : 0) +
      (s.blitz > 0 ? 1 : 0) +
      (s.rapid > 0 ? 1 : 0) +
      (s.classical > 0 ? 1 : 0),
  ),
  a("notte", "Notte fonda", "Concludi una partita tra le 22 e le 5.", 1, (s) => s.night),
  a("alba", "Prima ora", "Concludi una partita tra le 5 e le 8.", 1, (s) => s.morning),
  a("giorni7", "Settimana piena", "Gioca in sette giorni diversi.", 7, (s) => s.playDays),
  a(
    "giorni30",
    "Mese di gioco",
    "Trenta giorni in cui ti sei seduto al tavolo.",
    30,
    (s) => s.playDays,
  ),
  a("e1400", "1400", "Raggiungi 1400 di punteggio.", 1400, (s) => s.peak),
  a("e1600", "1600", "Raggiungi 1600 di punteggio.", 1600, (s) => s.peak),
  a("e1800", "1800", "Raggiungi 1800 di punteggio.", 1800, (s) => s.peak),
  a("e2000", "2000", "Raggiungi 2000 di punteggio.", 2000, (s) => s.peak),
  a("e2200", "2200", "Raggiungi 2200 di punteggio.", 2200, (s) => s.peak),
  a("serie3", "Tre di fila", "Tre vittorie valutate di seguito.", 3, (s) => s.bestStreak),
  a("serie5", "Cinque di fila", "Cinque vittorie valutate di seguito.", 5, (s) => s.bestStreak),
  a("serie8", "Otto di fila", "Otto vittorie valutate di seguito.", 8, (s) => s.bestStreak),
  a("en1", "Primo enigma", "Risolvi un enigma senza errori.", 1, (s) => s.puzzlesSolved),
  a("en25", "Mente allenata", "Venticinque enigmi risolti.", 25, (s) => s.puzzlesSolved),
  a("en100", "Cento enigmi", "Cento enigmi risolti.", 100, (s) => s.puzzlesSolved),
  a("en500", "Cacciatore di matti", "Cinquecento enigmi risolti.", 500, (s) => s.puzzlesSolved),
  a("enserie", "Dieci senza sbagliare", "Dieci enigmi di seguito.", 10, (s) => s.puzzleStreak),
  a("en1600", "Tattico", "Raggiungi 1600 negli enigmi.", 1600, (s) => s.puzzlePeak),
  a("ap1", "Prime mosse", "Impara una linea d'apertura a memoria.", 1, (s) => s.openingsLearned),
  a("ap10", "Repertorio", "Dieci linee d'apertura imparate.", 10, (s) => s.openingsLearned),
  a("ap50", "Teorico", "Cinquanta linee d'apertura imparate.", 50, (s) => s.openingsLearned),
  a(
    "apm",
    "A occhi chiusi",
    "Cinque linee consolidate: tre ripassi puliti ciascuna.",
    5,
    (s) => s.openingsMastered,
  ),
  a("re", "Re del tavolo", "Picco di almeno 2000 e venticinque vittorie valutate.", 1, (s) =>
    s.peak >= 2000 && s.wins >= 25 ? 1 : 0,
  ),
];

export function earnedCodes(s: Snap): string[] {
  return ACHIEVEMENTS.filter((item) => item.progress(s) >= item.target).map((item) => item.code);
}

export function splitPgn(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const parts = trimmed
    .split(/\n(?=\[Event\s)/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts : [trimmed];
}

export function parseResultHeader(header: string | undefined): Result | null {
  if (header === "1-0" || header === "0-1" || header === "1/2-1/2") return header;
  return null;
}

export function localStamp(): { localDate: string; hour: number } {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return { localDate: `${y}-${m}-${day}`, hour: d.getHours() };
}

/** Una data vera in formato AAAA-MM-GG (il 2026-99-99 no). */
export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function turnOf(fen: string): "w" | "b" {
  return fen.split(" ")[1] === "b" ? "b" : "w";
}
