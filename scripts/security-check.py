#!/usr/bin/env python3
"""Fail publishing on unsafe browser policy, active resources or common secrets."""
import base64
import hashlib
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SITE = "dorianbrennan.com"
SECRETS = [
    r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----",
    r"\bgh[pousr]_[A-Za-z0-9]{30,}\b",
    r"\bgithub_pat_[A-Za-z0-9_]{30,}\b",
    r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    r"\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b",
    r"\bxox[baprs]-[A-Za-z0-9-]{15,}\b",
    r'\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|password)\s*[:=]\s*["\x27][A-Za-z0-9_+/=-]{20,}["\x27]',
]
TEXT = {".js", ".cjs", ".html", ".md", ".css", ".json", ".yaml", ".yml", ".xml", ".txt", ".py"}
SKIP = {".git", "node_modules", ".venv", "vendor", "__pycache__", ".bundle"}


def safe_resource(value, image=False):
    if not value or value.startswith("#"):
        return True
    url = urlsplit(value)
    if url.scheme == "data":
        return image and value.startswith(("data:image/png", "data:image/jpeg", "data:image/webp", "data:image/svg+xml"))
    if url.scheme:
        return url.scheme == "https" and url.hostname == SITE and not url.username and not url.password
    return not url.netloc or url.hostname == SITE


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=False)
        self.path = path
        self.policy = None
        self.referrer = None
        self.errors = []
        self.inline = []
        self.capture = None
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, pairs):
        a = dict(pairs)
        if tag == "meta":
            if a.get("http-equiv", "").lower() == "content-security-policy":
                self.policy = a.get("content")
            if a.get("name", "").lower() == "referrer":
                self.referrer = a.get("content")
        if any(k.startswith("on") for k in a):
            self.errors.append("inline event handler")
        if tag in {"iframe", "object", "embed", "base"}:
            self.errors.append(f"unexpected <{tag}>")
        if tag == "script":
            if not self.policy:
                self.errors.append("script before CSP")
            if not a.get("src"):
                self.capture = []
        resources = []
        if tag in {"img", "source", "script", "audio", "video"}:
            resources.extend(a.get(k) for k in ("src", "poster", "data-image-full", "data-light", "data-dark", "data-light-full", "data-dark-full", "data-viewer-src") if a.get(k))
            resources.extend(x.strip().split()[0] for x in a.get("srcset", "").split(",") if x.strip())
        if tag == "link" and a.get("rel") in {"stylesheet", "icon", "apple-touch-icon", "preload", "modulepreload"}:
            resources.append(a.get("href"))
        if tag == "a" and a.get("href", "").strip().lower().startswith("javascript:"):
            self.errors.append("javascript: link")
        if tag == "a" and a.get("data-viewer-src"):
            resources.append(a["data-viewer-src"])
        if tag == "form" and a.get("action"):
            resources.append(a["action"])
        if any(not safe_resource(v, image=tag in {"img", "source"}) for v in resources):
            self.errors.append("insecure or third-party active resource")

    def handle_data(self, data):
        if self.capture is not None:
            self.capture.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self.capture is not None:
            self.inline.append("sha256-"+base64.b64encode(hashlib.sha256("".join(self.capture).encode()).digest()).decode())
            self.capture = None

    def check(self):
        policy = {p.strip().split()[0]: p.strip().split()[1:] for p in (self.policy or "").split(";") if p.strip()}
        for key, value in {"default-src":["'none'"],"object-src":["'none'"],"base-uri":["'none'"],"frame-src":["'none'"],"form-action":["'self'"],"connect-src":["'self'"],"font-src":["'self'"]}.items():
            if policy.get(key) != value:
                self.errors.append(f"missing or weakened {key}")
        expected = {"'self'", *("'"+h+"'" for h in self.inline)}
        # A layout may share one policy across pages with identical scripts.
        if set(policy.get("script-src", [])) != expected:
            self.errors.append("inline script hash mismatch or permissive script-src")
        if self.referrer != "no-referrer":
            self.errors.append("missing referrer protection")
        return self.errors


def main():
    build = Path(sys.argv[1])
    errors = []
    for file in ROOT.rglob("*"):
        if any(x in SKIP for x in file.relative_to(ROOT).parts) or not file.is_file() or file.suffix.lower() not in TEXT:
            continue
        if file.name == "security-check.py":
            continue
        text = file.read_text(encoding="utf-8", errors="replace")
        if any(re.search(p, text, re.I if i == len(SECRETS)-1 else 0) for i,p in enumerate(SECRETS)):
            errors.append(f"{file.relative_to(ROOT)}: possible credential in source (value not printed)")
    pages = list(build.rglob("*.html"))
    for p in pages:
        for error in Page(p).check():
            errors.append(f"{p.relative_to(build)}: {error}")
    for css in build.rglob("*.css"):
        text = css.read_text(encoding="utf-8", errors="replace")
        for v in re.findall(r'url\(\s*["\x27]?([^)\x27"]+)', text, re.I):
            if not safe_resource(v.strip(), image=True):
                errors.append(f"{css.relative_to(build)}: unsafe CSS resource")
    for error in errors:
        print(error, file=sys.stderr)
    print(f"Security checks: {len(pages)} HTML pages, browser policy, active resources and credential patterns.")
    return int(bool(errors))


if __name__ == "__main__":
    sys.exit(main())
