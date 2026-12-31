"""Local preview without caching: python src/serve.py, then open http://127.0.0.1:8148"""
import functools, http.server, os
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()
    def log_message(self, *a): pass
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
http.server.ThreadingHTTPServer(("127.0.0.1", 8148), functools.partial(H, directory=root)).serve_forever()
