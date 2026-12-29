// 3D smoke/fire simulation → 8×8 flipbook (64 frames) of a volumetric explosion.
//   g++ -O3 -march=native -ffast-math -fopenmp blast.cpp -o blast && ./blast burst|nuke out.rgb
// Output is raw RGB, 4096×4096: R = fire, G = lit smoke (premultiplied), B = coverage.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <vector>
using std::vector; using F = vector<float>;
static int NX = 168, NY = 184, NZ = 168;
static inline int I(int x, int y, int z) { return (z * NY + y) * NX + x; }
#define EACH(b) _Pragma("omp parallel for schedule(static)") for (int z = b; z < NZ - b; z++) for (int y = b; y < NY - b; y++) for (int x = b; x < NX - b; x++)
static float hsh(int x, int y, int z) { unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u + 9u; h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffff) / 65535.f; }
static float vn(float x, float y, float z) {
  int a = floorf(x), b = floorf(y), c = floorf(z); x -= a; y -= b; z -= c;
  x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  auto m = [](float p, float q, float t) { return p + (q - p) * t; };
  return m(m(m(hsh(a, b, c), hsh(a + 1, b, c), x), m(hsh(a, b + 1, c), hsh(a + 1, b + 1, c), x), y), m(m(hsh(a, b, c + 1), hsh(a + 1, b, c + 1), x), m(hsh(a, b + 1, c + 1), hsh(a + 1, b + 1, c + 1), x), y), z);
}
static float fbm(float x, float y, float z) { float s = 0, a = .5; for (int i = 0; i < 4; i++) { s += a * vn(x, y, z); x = x * 2.03f + 7; y = y * 2.03f + 3; z = z * 2.03f + 5; a *= .5f; } return s; }
static float samp(const F& f, float x, float y, float z) {
  x = std::clamp(x, 0.f, NX - 1.001f); y = std::clamp(y, 0.f, NY - 1.001f); z = std::clamp(z, 0.f, NZ - 1.001f);
  int a = x, b = y, c = z; x -= a; y -= b; z -= c; const float* p = &f[I(a, b, c)]; const int Y = NX, Z = NX * NY;
  float p0 = (p[0] * (1 - x) + p[1] * x) * (1 - y) + (p[Y] * (1 - x) + p[Y + 1] * x) * y, p1 = (p[Z] * (1 - x) + p[Z + 1] * x) * (1 - y) + (p[Z + Y] * (1 - x) + p[Z + Y + 1] * x) * y;
  return p0 * (1 - z) + p1 * z;
}
int main(int argc, char** argv) {
  const bool nuke = argc > 1 && !strcmp(argv[1], "nuke");
  const int N = NX * NY * NZ, SUB = 4, FR = 64, TILE = 512;
  F u(N), v(N), w(N), T(N), S(N), a(N), b(N), c(N), d(N), e(N), pr(N), dv(N), wx(N), wy(N), wz(N), wm(N);
  const float cx = NX / 2.f, cz = NZ / 2.f, cy = nuke ? NY * .13f : NY * .48f, R0 = NX * (nuke ? .105f : .078f);
  EACH(0) {
    float X = x - cx, Y = y - cy, Z = z - cz, r = sqrtf(X * X + Y * Y + Z * Z) + 1e-3f;
    float k = fbm(X / r * 2.6f + 11, Y / r * 2.6f + 5, Z / r * 2.6f + 3), q = r / (R0 * (nuke ? .72f + .6f * k : .35f + 1.5f * k));
    float in = std::clamp((1.15f - q) * 5, 0.f, 1.f); int i = I(x, y, z);
    T[i] = in * (.8f + .7f * fbm(x * .11f, y * .11f, z * .11f)); S[i] = in * .5f;
    float j = powf(std::clamp(k * 1.75f - .35f, 0.f, 1.5f), 2.2f) * (nuke ? .0f : 2.5f) * expf(-q * q * .5f); // jets give the blast fingers
    u[i] = X / r * j; v[i] = Y / r * j; w[i] = Z / r * j;
    if (nuke && y < 7) S[i] += .5f * fbm(x * .09f, y * .2f, z * .09f) * expf(-(X * X + Z * Z) / (NX * NX * .05f)); // loose ground gets dragged up into the stem
  }
  vector<unsigned char> out(size_t(TILE * 8) * (TILE * 8) * 3);
  F lit(N), glow(N), g2(N);
  for (int f = 0; f < FR; f++) {
    for (int s = 0; s < SUB; s++) {
      float t = (f + s / float(SUB)) / FR;
      auto adv = [&](const F& q, F& o, float keep) { EACH(1) { int i = I(x, y, z); o[i] = keep * samp(q, x - u[i], y - v[i], z - w[i]); } };
      // error-compensated advection for heat and smoke keeps the cauliflower edges sharp
      auto mac = [&](F& q, float keep) {
        adv(q, d, 1);
        EACH(1) { int i = I(x, y, z); float fx = x - u[i], fy = y - v[i], fz = z - w[i]; float bk = samp(d, x + u[i], y + v[i], z + w[i]); float r = d[i] + .5f * (q[i] - bk);
          int X = std::clamp((int)fx, 0, NX - 2), Y = std::clamp((int)fy, 0, NY - 2), Z = std::clamp((int)fz, 0, NZ - 2); const float* p = &q[I(X, Y, Z)]; float lo = 1e9, hi = -1e9;
          for (int k = 0; k < 8; k++) { float m = p[(k & 1) + ((k >> 1) & 1) * NX + (k >> 2) * NX * NY]; lo = std::min(lo, m); hi = std::max(hi, m); }
          e[i] = keep * std::clamp(r, lo, hi); }
        q.swap(e);
      };
      mac(T, 1); mac(S, nuke ? .9995f : .998f);
      adv(u, a, .998f); adv(v, b, .998f); adv(w, c, .998f); u.swap(a); v.swap(b); w.swap(c);
      const float buoy = nuke ? .046f : .010f, cool = nuke ? .0068f : .0105f;
      if (nuke && t < .42f) EACH(1) { float X = x - cx, Z = z - cz, q = sqrtf(X * X + Z * Z) / (NX * .034f); if (y < 16 && q < 1.6f) { int i = I(x, y, z); float k = expf(-q * q) * (1 - t / .42f) * (.5f + vn(x * .2f, y * .2f - t * 60, z * .2f)); T[i] = std::max(T[i], .85f * k); S[i] = std::max(S[i], .7f * k); } }
      EACH(1) { int i = I(x, y, z); float h = T[i]; v[i] += buoy * h - .0012f * S[i]; float n = std::max(0.f, h - cool * (.35f + 1.3f * h * h)); S[i] += (h - n) * 1.7f; T[i] = n; }
      // vorticity confinement
      EACH(1) { int i = I(x, y, z); wx[i] = .5f * (w[i + NX] - w[i - NX] - v[i + NX * NY] + v[i - NX * NY]); wy[i] = .5f * (u[i + NX * NY] - u[i - NX * NY] - w[i + 1] + w[i - 1]); wz[i] = .5f * (v[i + 1] - v[i - 1] - u[i + NX] + u[i - NX]); wm[i] = sqrtf(wx[i] * wx[i] + wy[i] * wy[i] + wz[i] * wz[i]); }
      const float eps = nuke ? .24f : .28f;
      EACH(2) { int i = I(x, y, z); float gx = wm[i + 1] - wm[i - 1], gy = wm[i + NX] - wm[i - NX], gz = wm[i + NX * NY] - wm[i - NX * NY], l = eps / (sqrtf(gx * gx + gy * gy + gz * gz) + 1e-4f); u[i] += l * (gy * wz[i] - gz * wy[i]); v[i] += l * (gz * wx[i] - gx * wz[i]); w[i] += l * (gx * wy[i] - gy * wx[i]); }
      const float push = (nuke ? .16f : .30f) * expf(-t * (nuke ? 16 : 20)); // gas expansion
      EACH(1) { int i = I(x, y, z); dv[i] = .5f * (u[i + 1] - u[i - 1] + v[i + NX] - v[i - NX] + w[i + NX * NY] - w[i - NX * NY]) - push * std::min(T[i], 1.2f); }
      for (int k = 0; k < 44; k++) for (int col = 0; col < 2; col++) {
        _Pragma("omp parallel for schedule(static)") for (int z = 1; z < NZ - 1; z++) for (int y = 1; y < NY - 1; y++) for (int x = 1 + ((y + z + col) & 1); x < NX - 1; x += 2) { int i = I(x, y, z); float dn = (y == 1) ? pr[i] : pr[i - NX]; pr[i] += 1.72f * ((pr[i + 1] + pr[i - 1] + pr[i + NX] + dn + pr[i + NX * NY] + pr[i - NX * NY] - dv[i]) / 6 - pr[i]); }
      }
      EACH(1) { int i = I(x, y, z); u[i] -= .5f * (pr[i + 1] - pr[i - 1]); v[i] -= .5f * (pr[i + NX] - (y == 1 ? pr[i] : pr[i - NX])); w[i] -= .5f * (pr[i + NX * NY] - pr[i - NX * NY]); if (y < 2 && v[i] < 0) v[i] = 0; }
    }
    // light: march toward a key light up-left-front; fire also lights the smoke around it
    const float K = nuke ? .085f : .10f; const float lx = -.52f, ly = .68f, lz = .52f;
    EACH(0) { float o = 0, st = 1.6f, q = st; for (int k = 0; k < 9; k++) { o += samp(S, x + lx * q, y + ly * q, z + lz * q) * st * ((x + lx * q > 0 && x + lx * q < NX && y + ly * q < NY && z + lz * q < NZ) ? 1 : 0); st *= 1.32f; q += st; } lit[I(x, y, z)] = expf(-o * K * 1.5f); }
    glow = T; for (int p = 0; p < 3; p++) for (int ax = 0; ax < 3; ax++) { int D = ax == 0 ? 1 : ax == 1 ? NX : NX * NY; EACH(5) { int i = I(x, y, z); float q = 0; for (int k = -5; k <= 5; k++) q += glow[i + k * D]; g2[i] = q / 11; } glow.swap(g2); }
    _Pragma("omp parallel for schedule(dynamic,8)") for (int py = 0; py < TILE; py++) for (int px = 0; px < TILE; px++) {
      const float sc = float(NY) / TILE; float X = (px + .5f - TILE / 2) * sc + NX / 2.f, Y = (TILE - py - .5f) * sc; float tr = 1, fire = 0, smoke = 0; if (X < 1 || X > NX - 2) continue;
      for (float Z = NZ - 2; Z > 1; Z -= .8f) { float s = samp(S, X, Y, Z), h = samp(T, X, Y, Z); if (s + h < .004f) continue; float al = 1 - expf(-(s * K + h * .10f) * .8f); float g = samp(glow, X, Y, Z);
        fire += tr * (al * (std::min(3.f, h * h * h * 4.2f + g * g * .40f))); smoke += tr * al * (.05f + .95f * samp(lit, X, Y, Z)); tr *= 1 - al; if (tr < .01f) break; }
      auto q = [](float v) { return (unsigned char)std::clamp(v * 255 + .5f, 0.f, 255.f); }; // soft frame edge so no tile ever shows its border
      float ex = std::min(1.f, std::min(px, TILE - 1 - px) / 40.f) * std::min(1.f, py / 40.f) * (nuke ? 1 : std::min(1.f, (TILE - 1 - py) / 40.f));
      size_t o = (size_t((f / 8) * TILE + py) * TILE * 8 + (f % 8) * TILE + px) * 3; out[o] = q((1 - expf(-fire * .95f)) * ex); out[o + 1] = q(smoke * ex); out[o + 2] = q((1 - tr) * ex);
    }
    if (f % 8 == 0) { fprintf(stderr, "%s %d/64\n", argv[1], f); }
  }
  FILE* o = fopen(argv[2], "wb"); if (!o || fwrite(out.data(), 1, out.size(), o) != out.size()) { fprintf(stderr, "write failed\n"); return 1; } fclose(o);
}
