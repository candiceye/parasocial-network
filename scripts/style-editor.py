"""Serve the local pixel editor and save its artwork into the project."""
import json
import os
from pathlib import Path
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit

DESIGN = Path(__file__).resolve().parents[1] / "design"
ADDRESS = ("127.0.0.1", 5327)
HOST = "127.0.0.1:5327"
PREFIX = "window.savedStyleMasks = "
SAVED = DESIGN / "saved-style-masks.js"
ALPHABETS = {"Hair": ".h", "Hats": ".qQroP", "Facial hair": ".bg"}
FILES = {"/": "style-editor.html", "/style-editor.html": "style-editor.html",
         "/screens-v12.html": "screens-v12.html", "/saved-style-masks.js": SAVED.name}


def valid(group, name, rows):
    return (group in ALPHABETS and isinstance(name, str) and name != "None"
            and re.fullmatch(r"[a-zA-Z][a-zA-Z0-9 _-]{0,48}", name)
            and isinstance(rows, list) and 0 < len(rows) <= 26
            and all(isinstance(row, str) and len(row) == 18
                    and set(row) <= set(ALPHABETS[group]) for row in rows))


class Editor(BaseHTTPRequestHandler):
    def reply(self, status, content=b"", mime="text/plain"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        name = FILES.get(urlsplit(self.path).path)
        if self.headers.get("Host") != HOST or not name:
            return self.reply(404)
        self.reply(200, (DESIGN / name).read_bytes(),
                   "text/javascript" if name.endswith(".js") else "text/html; charset=utf-8")

    def do_POST(self):
        if (self.path != "/save-style" or self.headers.get("Host") != HOST
                or self.headers.get("Origin") != "http://" + HOST):
            return self.reply(403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 65536:
                return self.reply(413)
            payload = json.loads(self.rfile.read(size))
            group, name, rows = (payload[k] for k in ("group", "name", "rows"))
            if not valid(group, name, rows):
                return self.reply(400)
        except (ValueError, KeyError, TypeError):
            return self.reply(400)
        try:
            source = SAVED.read_text().strip()
            if not source.startswith(PREFIX) or not source.endswith(";"):
                raise ValueError("Invalid saved artwork")
            saved = json.loads(source[len(PREFIX):-1])
            # Import old browser-only edits once. Existing project saves take precedence.
            for category, styles in payload.get("legacy", {}).items():
                if category in ALPHABETS and isinstance(styles, dict):
                    for style, mask in styles.items():
                        if valid(category, style, mask):
                            saved.setdefault(category, {}).setdefault(style, mask)
            saved.setdefault(group, {})[name] = rows
            temp = SAVED.with_suffix(".tmp")
            temp.write_text(PREFIX + json.dumps(saved, indent=2) + ";\n")
            os.replace(temp, SAVED)
            self.reply(200, json.dumps(saved).encode(), "application/json")
        except (OSError, ValueError):
            self.reply(500)


if __name__ == "__main__":
    HTTPServer(ADDRESS, Editor).serve_forever()
