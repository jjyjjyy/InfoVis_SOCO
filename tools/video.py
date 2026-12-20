import argparse
import json
import os
from pathlib import Path
import subprocess

from sources.oft import configure, metadata, FRAMES


def convert(src, dest, name, record):
    target = dest / f"{name}.webm"
    if target.exists():
        return
    temp = dest / f"{name}.partial.webm"
    start = int(record["video_frame_offset"])
    filters = f"trim=start_frame={start}:end_frame={start + FRAMES},settb=1/30,setpts=N,scale=576:432:flags=fast_bilinear"
    subprocess.run([
        "ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-threads", "1", "-filter_threads", "1",
        "-i", str(src / record["video"]), "-an", "-vf", filters, "-r", "30", "-fps_mode", "cfr",
        "-pix_fmt", "yuv420p", "-c:v", "libvpx", "-deadline", "realtime", "-cpu-used", "8",
        "-crf", "15", "-b:v", "850k", "-g", "30", "-threads", "1", str(temp)
    ], check=True, creationflags=getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0))
    info = json.loads(subprocess.check_output([
        "ffprobe", "-loglevel", "error", "-select_streams", "v:0", "-count_packets",
        "-show_entries", "stream=nb_read_packets", "-of", "json", str(temp)
    ]))
    if int(info["streams"][0]["nb_read_packets"]) != FRAMES:
        raise ValueError(f"Frame count mismatch for {name}")
    os.replace(temp, target)
    print(name, target.stat().st_size, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    dest = configure("video")
    for key, rec in metadata(args.source).items():
        convert(args.source, dest, key, rec)
