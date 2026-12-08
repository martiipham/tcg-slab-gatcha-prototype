"""Serve this export only, on loopback; never expose its parent workspace."""
from functools import partial
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


def permitted_path(url, root=ROOT):
    """Allow visible paths under the export; never follow a symlink."""
    path = unquote(urlsplit(url).path)
    if "\\" in path or "\x00" in path:
        return False
    parts = [part for part in path.split("/") if part]
    if any(part.startswith(".") or part in {"__pycache__", "node_modules"} for part in parts):
        return False
    target = root
    for part in parts:
        target = target / part
        if target.is_symlink():
            return False
    if target.is_dir():
        # SimpleHTTPRequestHandler implicitly selects an index for directory URLs.
        for name in ("index.html", "index.htm"):
            candidate = target / name
            if candidate.is_symlink():
                return False
            if candidate.is_file():
                break
    return target.resolve().is_relative_to(root.resolve())


class DemoHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not permitted_path(self.path):
            self.send_error(404)
            return
        if self.path == "/":
            self.send_response(302)
            self.send_header("Location", "/apps/demo/")
            self.end_headers()
            return
        super().do_GET()

    def do_HEAD(self):
        if not permitted_path(self.path):
            self.send_error(404)
            return
        super().do_HEAD()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("port must be between 1 and 65535")
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), partial(DemoHandler, directory=str(ROOT)))
    except OSError as error:
        parser.exit(2, f"Could not start local server: {error}. Try --port with another port.\n")
    print(f"Portfolio demo: http://127.0.0.1:{args.port}/apps/demo/", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
