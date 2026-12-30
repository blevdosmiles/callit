// Calcul de la lumière de la boutique 3D (une fois, sur l'ordinateur) : lumière directe des spots, des bandes et du néon,
// ombres douces et rebonds sur les murs, le sol et les meubles. La boutique ne fait ensuite que lire le résultat.
// g++ -O3 -march=native -ffast-math -fopenmp cuire.cpp -o cuire && ./cuire scene.txt sortie.bin 512
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstring>
#include <vector>
#include <cstdint>
struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float k) { return {a.x * k, a.y * k, a.z * k}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V croix(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V norme(V a) { return a * (1.f / std::sqrt(dot(a, a))); }
struct R { uint64_t s; float f() { s ^= s >> 12; s ^= s << 25; s ^= s >> 27; return (uint32_t)((s * 2685821657736338717ull) >> 40) / 16777216.f; } };
const int MAX = 512;
alignas(32) static float X0[MAX], Y0[MAX], Z0[MAX], X1[MAX], Y1[MAX], Z1[MAX];
static int MB[MAX], NB = 0, NBA = 0, PAROI[6]; static V SALLE0, SALLE1;
alignas(32) static float GX0[MAX / 8], GY0[MAX / 8], GZ0[MAX / 8], GX1[MAX / 8], GY1[MAX / 8], GZ1[MAX / 8]; static int NG = 0;
struct Lum { int t; V c, u, v, n, l; int deux; float ci, co; int petite = 0; };
static std::vector<Lum> LU; static std::vector<V> MAT;
struct Face { V o, u, v, n; int nu, nv; };
static std::vector<Face> FA;

// Le premier meuble ou mur touché : distance, normale, matière
static float toucher(V o, V d, V &n, int &m) {
  V inv = {1.f / (std::fabs(d.x) < 1e-7f ? 1e-7f : d.x), 1.f / (std::fabs(d.y) < 1e-7f ? 1e-7f : d.y), 1.f / (std::fabs(d.z) < 1e-7f ? 1e-7f : d.z)};
  float best = 1e9f; int qui = -1;
  // la pièce, vue de l'intérieur
  float tx = ((d.x > 0 ? SALLE1.x : SALLE0.x) - o.x) * inv.x, ty = ((d.y > 0 ? SALLE1.y : SALLE0.y) - o.y) * inv.y, tz = ((d.z > 0 ? SALLE1.z : SALLE0.z) - o.z) * inv.z;
  if (tx <= ty && tx <= tz) { best = tx; n = {d.x > 0 ? -1.f : 1.f, 0, 0}; m = PAROI[d.x > 0 ? 1 : 0]; }
  else if (ty <= tz) { best = ty; n = {0, d.y > 0 ? -1.f : 1.f, 0}; m = PAROI[d.y > 0 ? 3 : 2]; }
  else { best = tz; n = {0, 0, d.z > 0 ? -1.f : 1.f}; m = PAROI[d.z > 0 ? 5 : 4]; }
  alignas(32) float TG[MAX / 8];
  for (int i = 0; i < NG; i++) {
    float a = (GX0[i] - o.x) * inv.x, b = (GX1[i] - o.x) * inv.x, c = (GY0[i] - o.y) * inv.y, e = (GY1[i] - o.y) * inv.y, f = (GZ0[i] - o.z) * inv.z, g = (GZ1[i] - o.z) * inv.z;
    float lo = std::fmax(std::fmax(std::fmin(a, b), std::fmin(c, e)), std::fmin(f, g)), hi = std::fmin(std::fmin(std::fmax(a, b), std::fmax(c, e)), std::fmax(f, g));
    TG[i] = (lo <= hi && hi > 0) ? std::fmax(lo, 0.f) : 1e9f;
  }
  for (int q = 0; q < NG; q++) if (TG[q] < best) {
    alignas(32) float T[8]; const int k0 = q * 8;
    for (int j = 0; j < 8; j++) { int i = k0 + j;
      float a = (X0[i] - o.x) * inv.x, b = (X1[i] - o.x) * inv.x, c = (Y0[i] - o.y) * inv.y, e = (Y1[i] - o.y) * inv.y, f = (Z0[i] - o.z) * inv.z, g = (Z1[i] - o.z) * inv.z;
      float lo = std::fmax(std::fmax(std::fmin(a, b), std::fmin(c, e)), std::fmin(f, g)), hi = std::fmin(std::fmin(std::fmax(a, b), std::fmax(c, e)), std::fmax(f, g));
      T[j] = (lo < hi && lo > 1e-5f) ? lo : 1e9f; }
    for (int j = 0; j < 8; j++) if (T[j] < best) { best = T[j]; qui = k0 + j; }
  }
  if (qui >= 0) {
    m = MB[qui]; V p = o + d * best;
    float e = 1e-4f + best * 1e-5f; n = {0, 0, 0};
    float dd[6] = {std::fabs(p.x - X0[qui]), std::fabs(p.x - X1[qui]), std::fabs(p.y - Y0[qui]), std::fabs(p.y - Y1[qui]), std::fabs(p.z - Z0[qui]), std::fabs(p.z - Z1[qui])};
    int k = 0; for (int i = 1; i < 6; i++) if (dd[i] < dd[k]) k = i; (void)e;
    if (k < 2) n.x = k ? 1 : -1; else if (k < 4) n.y = k == 3 ? 1 : -1; else n.z = k == 5 ? 1 : -1;
  }
  return best;
}
static bool cache(V o, V d, float max) {
  V inv = {1.f / (std::fabs(d.x) < 1e-7f ? 1e-7f : d.x), 1.f / (std::fabs(d.y) < 1e-7f ? 1e-7f : d.y), 1.f / (std::fabs(d.z) < 1e-7f ? 1e-7f : d.z)};
  alignas(32) int TG[MAX / 8];
  for (int i = 0; i < NG; i++) {
    float a = (GX0[i] - o.x) * inv.x, b = (GX1[i] - o.x) * inv.x, c = (GY0[i] - o.y) * inv.y, e = (GY1[i] - o.y) * inv.y, f = (GZ0[i] - o.z) * inv.z, g = (GZ1[i] - o.z) * inv.z;
    float lo = std::fmax(std::fmax(std::fmin(a, b), std::fmin(c, e)), std::fmin(f, g)), hi = std::fmin(std::fmin(std::fmax(a, b), std::fmax(c, e)), std::fmax(f, g));
    TG[i] = (lo <= hi && hi > 0 && lo < max);
  }
  int k = 0;
  for (int q = 0; q < NG && !k; q++) if (TG[q]) { const int k0 = q * 8;
    for (int j = 0; j < 8; j++) { int i = k0 + j;
      float a = (X0[i] - o.x) * inv.x, b = (X1[i] - o.x) * inv.x, c = (Y0[i] - o.y) * inv.y, e = (Y1[i] - o.y) * inv.y, f = (Z0[i] - o.z) * inv.z, g = (Z1[i] - o.z) * inv.z;
      float lo = std::fmax(std::fmax(std::fmin(a, b), std::fmin(c, e)), std::fmin(f, g)), hi = std::fmin(std::fmin(std::fmax(a, b), std::fmax(c, e)), std::fmax(f, g));
      k |= (lo < hi && hi > 1e-4f && lo < max); }
  }
  return k;
}
// Lumière directe reçue en p : une lumière tirée au sort selon ce que chacune apporte, puis son rayon d'ombre
static V directe(V p, V n, R &r) {
  int N = LU.size(); float w[256], som = 0; V dir[256], c[256]; float dist[256]; const int tour = (int)(r.f() * 4);
  for (int i = 0; i < N; i++) {
    const Lum &L = LU[i]; w[i] = 0; float loin = 1; if (L.t == 0 && L.petite) { V z = L.c - p; if (dot(z, z) > 2.2f) { if (((i + tour) & 3) != 0) continue; loin = 4; } } float a = r.f() * 2 - 1, b = r.f() * 2 - 1; V q, e;
    if (L.t == 0) q = L.c + L.u * a + L.v * b;
    else { float rr = L.u.x * std::sqrt(std::fabs(a)), th = b * 3.14159265f; q = L.c + V{rr * std::cos(th), 0, rr * std::sin(th)}; }
    V d = q - p; float d2 = dot(d, d), l = std::sqrt(d2); d = d * (1.f / l); float cs = dot(d, n); if (cs <= 0) continue;
    if (L.t == 0) { float cl = -dot(d, L.n); if (L.deux) cl = std::fabs(cl); if (cl <= 0) continue; V k = croix(L.u, L.v); float aire = 4 * std::sqrt(dot(k, k)); e = L.l * (cs * cl * aire / std::fmax(d2, 1e-4f)); }
    else { float ca = -dot(d, L.n), f = (ca - L.co) / (L.ci - L.co); if (f <= 0) continue; if (f > 1) f = 1; f = f * f * (3 - 2 * f); e = L.l * (f * cs / d2); }
    if (loin > 1) e = e * loin;
    c[i] = e; dir[i] = d; dist[i] = l; w[i] = .3f * e.x + .6f * e.y + .1f * e.z; som += w[i];
  }
  if (som <= 0) return {0, 0, 0};
  float t = r.f() * som; int k = 0; for (; k < N - 1; k++) { t -= w[k]; if (t <= 0 && w[k] > 0) break; }
  if (w[k] <= 0) return {0, 0, 0};
  if (cache(p + n * 2e-4f, dir[k], dist[k] - 2e-3f)) return {0, 0, 0};
  return c[k] * (som / w[k]);
}
static V recue(V p, V n, R &r, int prof) {
  V e = directe(p, n, r);
  if (prof >= 6) return e;
  float a = r.f() * 6.2831853f, b = r.f(), s = std::sqrt(b); V t = std::fabs(n.x) > .5f ? V{0, 1, 0} : V{1, 0, 0}; V u = norme(croix(t, n)), v = croix(n, u);
  V d = norme(u * (std::cos(a) * s) + v * (std::sin(a) * s) + n * std::sqrt(1 - b));
  V nn; int m; V o = p + n * 2e-4f; float l = toucher(o, d, nn, m); V al = MAT[m];
  float pc = std::fmin(.95f, std::fmax(al.x, std::fmax(al.y, al.z)) * 1.3f + .1f); if (prof > 0 && r.f() > pc) return e; if (prof == 0) pc = 1;
  V suite = recue(o + d * l, nn, r, prof + 1);
  return e + al * suite * (1.f / pc);
}
static bool dedans(V p) { for (int i = 0; i < NB; i++) if (p.x > X0[i] + 1e-4f && p.x < X1[i] - 1e-4f && p.y > Y0[i] + 1e-4f && p.y < Y1[i] - 1e-4f && p.z > Z0[i] + 1e-4f && p.z < Z1[i] - 1e-4f) return true; return false; }
int main(int c, char **v) {
  FILE *f = fopen(v[1], "r"); int spp = c > 3 ? atoi(v[3]) : 128; float w, d, h, ze; int n;
  if (!f || fscanf(f, " salle %f %f %f %f", &w, &d, &h, &ze) != 4) return 1; SALLE0 = {-w / 2, 0, -d / 2}; SALLE1 = {w / 2, h, ze};
  if (fscanf(f, " matieres %d", &n) != 1) return 1; MAT.resize(n); for (auto &m : MAT) if (fscanf(f, "%f %f %f", &m.x, &m.y, &m.z) != 3) return 1;
  if (fscanf(f, " parois %d %d %d %d %d %d", PAROI, PAROI + 1, PAROI + 2, PAROI + 3, PAROI + 4, PAROI + 5) != 6) return 1;
  if (fscanf(f, " boites %d", &NB) != 1) return 1; for (int i = 0; i < NB; i++) if (fscanf(f, "%d %f %f %f %f %f %f", &MB[i], &X0[i], &Y0[i], &Z0[i], &X1[i], &Y1[i], &Z1[i]) != 7) return 1;
  NBA = (NB + 7) / 8 * 8; for (int i = NB; i < NBA; i++) { X0[i] = Y0[i] = Z0[i] = 1e6f; X1[i] = Y1[i] = Z1[i] = 1e6f; }
  NG = NBA / 8; for (int q = 0; q < NG; q++) { GX0[q] = GY0[q] = GZ0[q] = 1e6f; GX1[q] = GY1[q] = GZ1[q] = -1e6f; for (int j = 0; j < 8; j++) { int i = q * 8 + j; if (i >= NB) continue; GX0[q] = std::fmin(GX0[q], X0[i]); GY0[q] = std::fmin(GY0[q], Y0[i]); GZ0[q] = std::fmin(GZ0[q], Z0[i]); GX1[q] = std::fmax(GX1[q], X1[i]); GY1[q] = std::fmax(GY1[q], Y1[i]); GZ1[q] = std::fmax(GZ1[q], Z1[i]); } }
  if (fscanf(f, " lumieres %d", &n) != 1) return 1; LU.resize(n);
  for (auto &L : LU) if (fscanf(f, "%d %f %f %f %f %f %f %f %f %f %f %f %f %f %f %f %d %f %f", &L.t, &L.c.x, &L.c.y, &L.c.z, &L.u.x, &L.u.y, &L.u.z, &L.v.x, &L.v.y, &L.v.z, &L.n.x, &L.n.y, &L.n.z, &L.l.x, &L.l.y, &L.l.z, &L.deux, &L.ci, &L.co) != 19) return 1;
  for (auto &L : LU) L.petite = L.t == 0 && !L.deux && 4 * std::sqrt(dot(croix(L.u, L.v), croix(L.u, L.v))) < .05f;
  if (fscanf(f, " faces %d", &n) != 1) return 1; FA.resize(n);
  for (auto &F : FA) if (fscanf(f, "%f %f %f %f %f %f %f %f %f %f %f %f %d %d", &F.o.x, &F.o.y, &F.o.z, &F.u.x, &F.u.y, &F.u.z, &F.v.x, &F.v.y, &F.v.z, &F.n.x, &F.n.y, &F.n.z, &F.nu, &F.nv) != 14) return 1;
  fclose(f);
  struct T { int f, i, j; size_t k; }; std::vector<T> TT; size_t tot = 0;
  for (size_t q = 0; q < FA.size(); q++) for (int j = 0; j < FA[q].nv; j++) for (int i = 0; i < FA[q].nu; i++) TT.push_back({(int)q, i, j, tot++});
  std::vector<float> S(tot * 3);
  #pragma omp parallel for schedule(dynamic, 256)
  for (long t = 0; t < (long)TT.size(); t++) {
    const T &k = TT[t]; const Face &F = FA[k.f]; R r{(uint64_t)(t + 1) * 0x9E3779B97F4A7C15ull ^ 0xD1B54A32D192ED03ull}; for (int i = 0; i < 4; i++) r.f();
    V som = {0, 0, 0}; int bon = 0;
    for (int s = 0; s < spp; s++) {
      float a = (k.i + (r.f() - .5f) * .9f) / (F.nu - 1), b = (k.j + (r.f() - .5f) * .9f) / (F.nv - 1); a = std::fmin(.9985f, std::fmax(.0015f, a)); b = std::fmin(.9985f, std::fmax(.0015f, b));
      V p = F.o + F.u * a + F.v * b; if (dedans(p + F.n * 1e-3f)) { if (s > 7 && !bon) break; continue; }
      V e = recue(p, F.n, r, 0); float m = std::fmax(e.x, std::fmax(e.y, e.z)); if (m > 60.f) e = e * (60.f / m); som = som + e; bon++;
    }
    float q = bon ? 1.f / bon : 0; if (bon * 4 < spp) q *= (float)bon * 4 / spp;
    S[k.k * 3] = som.x * q; S[k.k * 3 + 1] = som.y * q; S[k.k * 3 + 2] = som.z * q;
  }
  f = fopen(v[2], "wb"); fwrite(S.data(), 4, S.size(), f); fclose(f); printf("%zu points calculés\n", tot); return 0;
}
