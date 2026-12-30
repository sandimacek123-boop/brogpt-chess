"""Single source of timing for picture, narration and score (seconds)."""
FPS = 24
END = 139.0
VO = dict(a1=3.0, a2=6.6, a3=11.0, a4=15.6, b1=21.4, b2=28.2, b3=31.6, b4=34.9, b5=38.3,
          c1=44.6, c2=48.4, c3=56.2, c4=62.8, d1=68.0, d2=74.2, d3=79.0,
          e1=85.6, e2=90.6, e3=96.4, e4=101.0, e5=106.2)
DIGITS = [15.7, 16.3, 16.9, 17.4]          # 3 · 3 · 0 · 1 assemble
PLATES = [27.6, 31.0, 34.4, 37.8]          # camera punches through image / cipher / book / phone
PRIMES, PRODUCT = 38.4, 40.9
CITIES = [("WARSAW", 52.23, 21.01), ("PARIS", 48.86, 2.35), ("SEOUL", 37.57, 126.98), ("SYDNEY", -33.87, 151.21),
          ("HAWAII", 20.8, -156.5), ("SEATTLE", 47.61, -122.33), ("NEW ORLEANS", 29.95, -90.07), ("MIAMI", 25.76, -80.19)]
CITY_T = [49.6 + 0.85 * i for i in range(8)]
SILENCE = 79.6
YEARS = [107.4, 108.2, 108.95, 109.6, 110.2, 110.7, 111.15, 111.55, 111.9, 112.2, 112.45, 112.67, 112.87]  # 2015..2027
BLACK, RISE, TITLE, CUT, CODA = 113.9, 115.2, 124.4, 132.0, 133.6
