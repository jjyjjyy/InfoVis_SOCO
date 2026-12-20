import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
ASSET = re.compile(r"(?:index\.html|theme\.css|src/(?:study/)?[\w-]+\.(?:js|css)|"
                   r"inputs/(?:(?:clusters|information|relationships|analysis)/)?INPUTS\.md|inputs/analysis/(?:CONTEXT|PREDICTION)\.md|"
                   r"data/clips/(?:index\.js|tsne\.js|analyses\.js|questions\.js|analyses/[a-z0-9-]+\.json|pose/clip-[ab]\.js))")
PLATFORM = re.compile(r"(?:packages/(?:core|sdk|data)/[\w-]+\.(?:js|css)|registry/(?:catalog\.json|(?:builtins|offline)\.js|"
                      r"packages/[\w-]+/\d+\.\d+\.\d+/index\.js)|data/db/clips/[\w-]+\.(?:json|parquet)|"
                      r"data/engine/[\w.-]+\.(?:js|wasm))")
TYPES = {".md": "text/plain; charset=utf-8", ".json": "application/json", ".wasm": "application/wasm", ".parquet": "application/octet-stream",
         ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".webm": "video/webm"}


def byte_range(header, size):
    if not header:
        return 0, size - 1
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", header.strip())
    if not match or not any(match.groups()):
        raise ValueError
    start, stop = match.groups()
    if not start:
        if int(stop) <= 0:
            raise ValueError
        return max(0, size-int(stop)), size-1
    first = int(start)
    last = min(size-1, int(stop)) if stop else size-1
    if first > last:
        raise ValueError
    return first, last


class Viewer(BaseHTTPRequestHandler):
    root = ROOT
    videos = True

    def do_HEAD(self):
        self.serve(False)

    def do_GET(self):
        self.serve(True)

    def serve(self, body):
        host = self.headers.get("Host", "").split(":")[0].lower()
        if host not in ("127.0.0.1", "localhost"):
            return self.send_error(403)
        path = unquote(urlsplit(self.path).path).lstrip("/") or "index.html"
        local = self.videos and re.fullmatch(r"local-clips/clip-[ab]\.webm", path)
        if not (local or ASSET.fullmatch(path) or PLATFORM.fullmatch(path)):
            return self.send_error(404)
        target = self.root / path
        if target.resolve() != target:
            return self.send_error(404)
        if not target.is_file():
            return self.send_error(404)
        with target.open("rb") as stream:
            size = target.stat().st_size
            header = self.headers.get("Range")
            try:
                start, stop = byte_range(header, size)
            except ValueError:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            length = stop-start+1
            self.send_response(206 if header else 200)
            self.send_header("Content-Type", TYPES[target.suffix])
            self.send_header("Content-Length", str(length))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("X-Content-Type-Options", "nosniff")
            if header:
                self.send_header("Content-Range", f"bytes {start}-{stop}/{size}")
            self.end_headers()
            if not body:
                return
            stream.seek(start)
            try:
                while length:
                    chunk = stream.read(min(131072, length))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    length -= len(chunk)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                return

    def log_message(self, *args):
        return


class SkeletonViewer(Viewer):
    videos = False


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", default=8786, type=int)
    parser.add_argument("--no-video", action="store_true", help="Use skeletons only, even when local clips exist")
    args = parser.parse_args()
    handler = SkeletonViewer if args.no_video else Viewer
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"behaviall http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
