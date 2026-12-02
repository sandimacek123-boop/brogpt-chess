"""Build assets/www/data/puzzles.json from the lichess puzzle database (CC0).

Only the first ~20 MB of the 300 MB .zst file is downloaded: rows are ordered by random
puzzle id, so the head is already a fair sample across ratings and themes.
Usage: pip install zstandard && python3 tools/make_puzzles.py
"""
import csv, io, json, pathlib, urllib.request, zstandard

URL = "https://database.lichess.org/lichess_db_puzzle.csv.zst"
OUT = pathlib.Path(__file__).resolve().parent.parent / "app/src/main/assets/www/data/puzzles.json"
PER_BUCKET, LO, HI = 30, 500, 2500  # 30 puzzles per 100-point rating bucket

req = urllib.request.Request(URL, headers={"Range": "bytes=0-20000000"})
raw = urllib.request.urlopen(req).read()
text = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(io.BytesIO(raw)), encoding="utf-8")

buckets, out = {}, []
try:
    for row in csv.DictReader(text):
        if None in row.values():
            break  # last row cut off by the truncated download
        r = int(row["Rating"])
        if not (LO <= r < HI) or int(row["Popularity"]) < 80 or int(row["NbPlays"]) < 500:
            continue
        b = buckets.setdefault(r // 100, [])
        if len(b) < PER_BUCKET:
            b.append({"id": row["PuzzleId"], "fen": row["FEN"], "moves": row["Moves"],
                      "rating": r, "themes": row["Themes"]})
except (zstandard.ZstdError, csv.Error, UnicodeDecodeError):
    pass  # truncated download ends mid-frame/mid-row; everything parsed before that is fine

for k in sorted(buckets):
    out += buckets[k]
assert len(out) > 400, f"only {len(out)} puzzles"
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(out, separators=(",", ":")))
print(f"wrote {len(out)} puzzles to {OUT}")
