import json
import subprocess
from pathlib import Path

import cv2
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
SCALE = 48
PAD = 12
SIZE = (10 * SCALE + PAD * 2, 7 * SCALE + PAD * 2)


def arena():
    rng = np.random.default_rng(18)
    w, h = SIZE
    background = np.clip(rng.normal(210, 3, (h, w)), 0, 255).astype(np.uint8)
    for i, tone in enumerate([49, 60, 78, 63, 52, 51, 62, 79, 95, 103, 141, 174, 190, 202]):
        cv2.rectangle(background, (i, i), (w - i - 1, h - i - 1), tone)
    return background


def draw(frame, animals):
    image = frame.copy()
    for i, animal in enumerate(animals):
        v = np.rint(np.array(animal) * SCALE + PAD).astype(np.int32)
        direction = v[1] - v[2]
        angle = np.degrees(np.arctan2(direction[1], direction[0]))
        tone = [44, 72, 60, 85][i]
        cv2.polylines(image, [v[[4, 11, 12, 13]]], False, 114, 1, cv2.LINE_AA)
        for k in range(7, 11):
            cv2.ellipse(image, v[k], (4, 2), angle, 0, 360, 105, -1, cv2.LINE_AA)
        for j, size, delta in [(3, (14, 9), 0), (2, (14, 8), 2), (1, (10, 7), 4)]:
            cv2.ellipse(image, v[j] + [1, 2], size, angle, 0, 360, 150, -1, cv2.LINE_AA)
            cv2.ellipse(image, v[j], size, angle, 0, 360, tone + delta, -1, cv2.LINE_AA)
        cv2.fillConvexPoly(image, v[[0, 5, 6]], tone + 5, cv2.LINE_AA)
        for j in (5, 6):
            cv2.circle(image, v[j], 3, tone - 13, -1, cv2.LINE_AA)
            cv2.circle(image, v[j], 2, tone + 29, -1, cv2.LINE_AA)
        cv2.circle(image, v[0], 1, 30, -1, cv2.LINE_AA)
    return image


def render():
    directory = ROOT / "media"
    directory.mkdir(exist_ok=True)
    source = (ROOT / "src/tracks.js").read_text(encoding="utf8")
    source += """
    console.log(Tracks.fps)
    for (const frames of Tracks.frames) {
      console.log(JSON.stringify(frames.slice(0,-1).map(row => row.map(Tracks.joints))))
    }
    """
    lines = subprocess.check_output(["node", "-e", source], cwd=ROOT).splitlines()
    base = arena()
    for ep, line in enumerate(lines[1:], 1):
        dest = directory / f"simulation-{ep}.webm"
        command = [
            "ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "gray",
            "-s", f"{SIZE[0]}x{SIZE[1]}", "-r", lines[0].decode(), "-i", "pipe:0",
            "-an", "-pix_fmt", "yuv420p", "-c:v", "libvpx-vp9", "-threads", "2",
            "-row-mt", "1", "-cpu-used", "5", "-b:v", "0", "-crf", "30", "-g", "12", str(dest)
        ]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as proc:
            for row in json.loads(line):
                proc.stdin.write(draw(base, row).tobytes())
        if proc.returncode:
            raise RuntimeError(f"Video encoding failed for {dest.name}")
        print(dest.name, dest.stat().st_size, flush=True)


if __name__ == "__main__":
    render()
