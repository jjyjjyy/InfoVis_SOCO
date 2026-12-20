import ctypes
import json
import os
from pathlib import Path

FPS = 30
FRAMES = 49980
PAIRS = [(i, j) for i in range(4) for j in range(i + 1, 4)]
ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data' / 'oft'


def configure(folder):
    if os.name == "nt":
        kernel = ctypes.windll.kernel32
        kernel.SetPriorityClass(kernel.GetCurrentProcess(), 0x4000)
    os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
    for name in ["OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS"]:
        os.environ[name] = "1"
    out = DATA / folder
    out.mkdir(parents=True, exist_ok=True)
    return out


def metadata(src):
    return json.loads((src / "arena_metadata.json").read_text(encoding="utf8"))["videos"]
