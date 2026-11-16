"""Serve the portfolio over HTTP on the local network, with browser caching turned off
so every refresh shows the latest files.

usage: python3 tools/serve.py [port]      (run from the repo root)
"""
import http.server, functools, socket, sys
from pathlib import Path

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
root = Path(__file__).resolve().parent.parent


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Expires', '0')
        super().end_headers()


try:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(('8.8.8.8', 80)); ip = s.getsockname()[0]; s.close()
except OSError:
    ip = 'localhost'
print(f'Serving {root} at http://{ip}:{port}/', flush=True)
http.server.ThreadingHTTPServer(('0.0.0.0', port), functools.partial(NoCache, directory=str(root))).serve_forever()
