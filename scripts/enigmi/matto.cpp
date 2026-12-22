// Risolutore esatto di «matto in N» per gli enigmi di Tavolino.
//
// Legge da stdin righe «N FEN» e per ognuna scrive una riga:
//   no                      nessun matto forzato entro N mosse
//   si K U LINEA            matto in K (il minimo), U = quante prime mosse lo danno in K,
//                           LINEA = mosse UCI: attacco, difesa, attacco, ... matto.
//                           Lungo la linea ogni mossa d'attacco tranne l'ultima è l'unica
//                           che mantiene il matto nei tempi (se possibile; altrimenti U=0).
// «perft D FEN» conta i nodi: serve a verificare il generatore di mosse.
//
// Compilazione: g++ -O2 -std=c++17 -o matto matto.cpp
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
using namespace std;

struct Pos {
  char b[128];   // 0x88: maiuscole bianche, minuscole nere, 0 vuota
  bool w;        // tocca al Bianco
  int castle;    // 1 K, 2 Q, 4 k, 8 q
  int ep;        // casa di presa al varco o -1
  int king[2];   // [0] bianco, [1] nero
};
struct Move { int from, to; char promo; };

static inline bool isW(char c) { return c >= 'A' && c <= 'Z'; }
static inline char up(char c) { return c & ~32; }
static const int N_[8] = {33, 31, 18, 14, -33, -31, -18, -14};
static const int K_[8] = {1, -1, 16, -16, 17, 15, -17, -15};

static bool attacked(const Pos& p, int sq, bool byW) {
  int pd = byW ? -16 : 16;
  for (int d : {pd - 1, pd + 1}) {
    int s = sq + d;
    if (!(s & 0x88) && p.b[s] == (byW ? 'P' : 'p')) return true;
  }
  for (int d : N_) { int s = sq + d; if (!(s & 0x88) && p.b[s] == (byW ? 'N' : 'n')) return true; }
  for (int i = 0; i < 8; i++) {
    int d = K_[i], s = sq + d;
    if (!(s & 0x88) && p.b[s] == (byW ? 'K' : 'k')) return true;
    for (; !(s & 0x88); s += d) {
      char c = p.b[s];
      if (!c) continue;
      if (isW(c) == byW) { char u = up(c); if (u == 'Q' || (i < 4 ? u == 'R' : u == 'B')) return true; }
      break;
    }
  }
  return false;
}
static inline bool inCheck(const Pos& p, bool w) { return attacked(p, p.king[w ? 0 : 1], !w); }

static Pos make(const Pos& p, const Move& m) {
  Pos q = p;
  char c = q.b[m.from];
  q.b[m.from] = 0;
  if (up(c) == 'P' && m.to == p.ep) q.b[m.to + (p.w ? -16 : 16)] = 0;
  q.b[m.to] = m.promo ? (p.w ? m.promo : (char)(m.promo | 32)) : c;
  q.ep = -1;
  if (up(c) == 'P' && abs(m.to - m.from) == 32) q.ep = (m.to + m.from) / 2;
  if (up(c) == 'K') {
    q.king[p.w ? 0 : 1] = m.to;
    if (m.to - m.from == 2) { q.b[m.from + 1] = q.b[m.from + 3]; q.b[m.from + 3] = 0; }
    if (m.from - m.to == 2) { q.b[m.from - 1] = q.b[m.from - 4]; q.b[m.from - 4] = 0; }
    q.castle &= p.w ? ~3 : ~12;
  }
  for (int s : {m.from, m.to}) {
    if (s == 0x07) q.castle &= ~1;
    if (s == 0x00) q.castle &= ~2;
    if (s == 0x77) q.castle &= ~4;
    if (s == 0x70) q.castle &= ~8;
  }
  q.w = !p.w;
  return q;
}

static void gen(const Pos& p, vector<Move>& out) {
  out.clear();
  auto add = [&](int f, int t) {
    Move m{f, t, 0};
    bool last = up(p.b[f]) == 'P' && ((t >> 4) == 7 || (t >> 4) == 0);
    Pos q = make(p, m);
    if (attacked(q, q.king[p.w ? 0 : 1], !p.w)) return;
    if (last) for (char c : {'Q', 'N', 'R', 'B'}) out.push_back({f, t, c});
    else out.push_back(m);
  };
  for (int s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    char c = p.b[s];
    if (!c || isW(c) != p.w) continue;
    char u = up(c);
    if (u == 'P') {
      int f = p.w ? 16 : -16, r = s >> 4;
      if (!(s + f & 0x88) && !p.b[s + f]) {
        add(s, s + f);
        if (r == (p.w ? 1 : 6) && !p.b[s + 2 * f]) add(s, s + 2 * f);
      }
      for (int d : {f - 1, f + 1}) {
        int t = s + d;
        if (t & 0x88) continue;
        if ((p.b[t] && isW(p.b[t]) != p.w) || t == p.ep) add(s, t);
      }
    } else if (u == 'N' || u == 'K') {
      for (int d : (u == 'N' ? N_ : K_)) {
        int t = s + d;
        if (!(t & 0x88) && (!p.b[t] || isW(p.b[t]) != p.w)) add(s, t);
      }
      if (u == 'K' && !attacked(p, s, !p.w)) {
        if ((p.castle & (p.w ? 1 : 4)) && !p.b[s + 1] && !p.b[s + 2] && !attacked(p, s + 1, !p.w)) add(s, s + 2);
        if ((p.castle & (p.w ? 2 : 8)) && !p.b[s - 1] && !p.b[s - 2] && !p.b[s - 3] && !attacked(p, s - 1, !p.w)) add(s, s - 2);
      }
    } else {
      int a = u == 'B' ? 4 : 0, z = u == 'R' ? 4 : 8;
      for (int i = a; i < z; i++)
        for (int t = s + K_[i]; !(t & 0x88); t += K_[i]) {
          if (p.b[t]) { if (isW(p.b[t]) != p.w) add(s, t); break; }
          add(s, t);
        }
    }
  }
}

static long perft(const Pos& p, int d) {
  if (!d) return 1;
  vector<Move> ms; gen(p, ms);
  if (d == 1) return ms.size();
  long n = 0;
  for (auto& m : ms) n += perft(make(p, m), d - 1);
  return n;
}

static long nodes, LIMIT = 80000000L;

static bool mateIn(const Pos& p, int n);
// Dopo una mossa d'attacco: il difensore è mattato in al più n altre mosse d'attacco?
static bool lost(const Pos& q, int n) {
  nodes++;
  bool chk = inCheck(q, q.w);
  if (n == 0 && !chk) return false;
  vector<Move> ms; gen(q, ms);
  if (ms.empty()) return chk;
  if (n == 0) return false;
  for (auto& r : ms) if (!mateIn(make(q, r), n)) return false;
  return true;
}
static bool mateIn(const Pos& p, int n) {
  if (nodes > LIMIT) return false;
  vector<Move> ms; gen(p, ms);
  // prima gli scacchi: quasi sempre il matto comincia da lì
  vector<Pos> quiet;
  for (auto& m : ms) {
    Pos q = make(p, m);
    if (inCheck(q, q.w)) { if (lost(q, n - 1)) return true; }
    else if (n > 1) quiet.push_back(q);
  }
  for (auto& q : quiet) if (lost(q, n - 1)) return true;
  return false;
}

static string uci(const Move& m) {
  string s;
  for (int x : {m.from, m.to}) { s += char('a' + (x & 7)); s += char('1' + (x >> 4)); }
  if (m.promo) s += char(m.promo | 32);
  return s;
}

// Costruisce la linea: false se da qualche parte (prima dell'ultima mossa) la chiave non è unica.
static bool line(const Pos& p, int n, vector<string>& out) {
  vector<Move> ms; gen(p, ms);
  vector<Move> keys;
  for (auto& m : ms) if (lost(make(p, m), n - 1)) { keys.push_back(m); if (n > 1 && keys.size() > 1) return false; }
  if (keys.empty()) return false;
  out.push_back(uci(keys[0]));
  if (n == 1) return true;
  Pos q = make(p, keys[0]);
  vector<Move> rs; gen(q, rs);
  // Fra le difese che resistono fino in fondo, quella che lascia una sola continuazione.
  size_t base = out.size();
  for (auto& r : rs) {
    Pos t = make(q, r);
    if (n > 2 && mateIn(t, n - 2)) continue;  // difesa più debole
    out.resize(base);
    out.push_back(uci(r));
    if (line(t, n - 1, out)) return true;
  }
  return false;
}

static bool parse(const string& fen, Pos& p) {
  memset(&p, 0, sizeof p);
  istringstream in(fen);
  string b, t, c, e;
  if (!(in >> b >> t >> c >> e)) return false;
  int r = 7, f = 0;
  for (char x : b) {
    if (x == '/') { r--; f = 0; }
    else if (isdigit(x)) f += x - '0';
    else { int s = r * 16 + f++; p.b[s] = x; if (x == 'K') p.king[0] = s; if (x == 'k') p.king[1] = s; }
  }
  p.w = t == "w";
  for (char x : c) p.castle |= x == 'K' ? 1 : x == 'Q' ? 2 : x == 'k' ? 4 : x == 'q' ? 8 : 0;
  p.ep = e == "-" ? -1 : (e[1] - '1') * 16 + (e[0] - 'a');
  return true;
}

int main() {
  string l;
  while (getline(cin, l)) {
    istringstream in(l);
    string first; in >> first;
    bool pf = first == "perft";
    int n; if (pf) in >> n; else n = atoi(first.c_str());
    string fen; getline(in, fen);
    Pos p;
    if (!parse(fen, p)) { puts("errore"); fflush(stdout); continue; }
    if (pf) { printf("%ld\n", perft(p, n)); fflush(stdout); continue; }
    nodes = 0;
    int k = 0;
    for (int i = 1; i <= n && !k; i++) if (mateIn(p, i)) k = i;
    if (!k || nodes > LIMIT) { puts("no"); fflush(stdout); continue; }
    vector<Move> ms; gen(p, ms);
    int u = 0;
    for (auto& m : ms) if (lost(make(p, m), k - 1)) u++;
    vector<string> out;
    bool ok = (k == 1 || u == 1) && line(p, k, out);
    if (nodes > LIMIT) ok = false;
    printf("si %d %d", k, ok ? u : 0);
    if (ok) for (auto& s : out) printf(" %s", s.c_str());
    puts(""); fflush(stdout);
  }
}
