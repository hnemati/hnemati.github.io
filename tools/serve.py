#!/usr/bin/env python3
"""Serve this site locally for previewing.

    python3 tools/serve.py            # http://localhost:8000
    python3 tools/serve.py 8080       # a different port

Prefer this over a bare `python3 -m http.server`, for two reasons:

  * It sends `Cache-Control: no-store`, so the browser always shows the file on
    disk. Plain http.server lets the browser cache, and because every static
    site has an /index.html and a /style/main.css, two different projects served
    on the same localhost port will show each other's cached files.
  * It defaults to a port that is this project's alone (the group site uses
    8001), so the two never share a browser origin in the first place.

It also serves from the repository root regardless of where you run it.
"""

import http.server
import socketserver
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PORT = 8000


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PORT
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", port), Handler) as httpd:
        print(f"Serving {ROOT}")
        print(f"  http://localhost:{port}/              the site")
        print(f"  http://localhost:{port}/tools/editor.html   the editor")
        print("Caching is disabled. Ctrl-C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
