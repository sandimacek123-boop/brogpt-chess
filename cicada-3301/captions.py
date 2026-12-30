"""Usage: captions.py <vo dir> <out.srt>"""
import json, sys
from narration import LINES
from timeline import VO
d = json.load(open(f"{sys.argv[1]}/durations.json"))
ts = lambda t: f"{int(t//3600):02}:{int(t//60%60):02}:{int(t%60):02},{int(t*1000%1000):03}"
assert LINES.keys() == VO.keys()
open(sys.argv[2], "w").write("".join(f"{i}\n{ts(VO[k])} --> {ts(VO[k]+d[k]*1.06+.3)}\n{LINES[k]}\n\n" for i, k in enumerate(LINES, 1)))
