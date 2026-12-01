import { Chess, type Move, type PieceSymbol, type Square } from "chess.js";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export type Mode = "engine" | "local" | "online" | "import";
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
  loss: number;
  best: boolean;
  cp: number | null;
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
  depth: number;
  movetime: number;
  skill: number;
  slip: number;
};

export const LEVELS: Level[] = [
  { level: 1, name: "Primi passi", rating: 600, depth: 1, movetime: 120, skill: 0, slip: 0.62 },
  { level: 2, name: "Scolaro", rating: 900, depth: 2, movetime: 180, skill: 2, slip: 0.4 },
  { level: 3, name: "Circolo", rating: 1200, depth: 5, movetime: 280, skill: 5, slip: 0.2 },
  { level: 4, name: "Agonista", rating: 1450, depth: 7, movetime: 420, skill: 8, slip: 0.1 },
  { level: 5, name: "Esperto", rating: 1700, depth: 9, movetime: 560, skill: 12, slip: 0.04 },
  { level: 6, name: "Maestro", rating: 1950, depth: 11, movetime: 720, skill: 16, slip: 0 },
  { level: 7, name: "Grande maestro", rating: 2250, depth: 13, movetime: 1000, skill: 19, slip: 0 },
  { level: 8, name: "Stockfish", rating: 2600, depth: 16, movetime: 1400, skill: 20, slip: 0 },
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

const OPENING_SORTED = [...OPENINGS].sort((a, b) => b[0].length - a[0].length);

export function detectOpening(sans: string[]): string | null {
  const line = sans.join(" ");
  for (const [prefix, name] of OPENING_SORTED) {
    if (line === prefix || line.startsWith(`${prefix} `)) return name;
  }
  return null;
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

export function tagOf(
  loss: number,
  best: boolean,
): "best" | "good" | "inaccuracy" | "mistake" | "blunder" {
  if (best || loss <= 8) return "best";
  if (loss <= 30) return "good";
  if (loss <= 80) return "inaccuracy";
  if (loss <= 200) return "mistake";
  return "blunder";
}

export function tagGlyph(tag: ReturnType<typeof tagOf>): string {
  if (tag === "best") return "";
  if (tag === "good") return "";
  if (tag === "inaccuracy") return "?!";
  if (tag === "mistake") return "?";
  return "??";
}

export function accuracyFromLosses(losses: number[]): number | null {
  if (!losses.length) return null;
  const avg = losses.reduce((a, b) => a + b, 0) / losses.length;
  const raw = 103.1668 * Math.exp(-0.04354 * Math.min(avg, 1000)) - 3.1669;
  return Math.round(Math.max(0, Math.min(100, raw)));
}

export function summarizeAnalysis(plies: PlyNote[]) {
  const white: number[] = [];
  const black: number[] = [];
  let blundersWhite = 0;
  let blundersBlack = 0;
  let mistakesWhite = 0;
  let mistakesBlack = 0;
  let inaccWhite = 0;
  let inaccBlack = 0;
  plies.forEach((p, i) => {
    const tag = tagOf(Math.max(0, Math.round(p.loss)), p.best);
    const side = i % 2 === 0 ? white : black;
    side.push(Math.max(0, p.loss));
    const bag =
      i % 2 === 0
        ? {
            b: () => (blundersWhite += 1),
            m: () => (mistakesWhite += 1),
            n: () => (inaccWhite += 1),
          }
        : {
            b: () => (blundersBlack += 1),
            m: () => (mistakesBlack += 1),
            n: () => (inaccBlack += 1),
          };
    if (tag === "blunder") bag.b();
    else if (tag === "mistake") bag.m();
    else if (tag === "inaccuracy") bag.n();
  });
  return {
    accuracyWhite: accuracyFromLosses(white),
    accuracyBlack: accuracyFromLosses(black),
    blundersWhite,
    blundersBlack,
    mistakesWhite,
    mistakesBlack,
    inaccuraciesWhite: inaccWhite,
    inaccuraciesBlack: inaccBlack,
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

export function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function turnOf(fen: string): "w" | "b" {
  return fen.split(" ")[1] === "b" ? "b" : "w";
}
