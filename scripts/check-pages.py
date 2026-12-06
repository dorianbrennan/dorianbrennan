#!/usr/bin/env python3
"""Catch broken share images, thumbnail links and accidental build-tool exposure."""
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.meta = {}
        self.images = []
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta":
            key = attrs.get("property") or attrs.get("name")
            if key:
                self.meta[key] = attrs.get("content", "")
        elif tag == "img":
            self.images.append(attrs)


def asset(root, url):
    return root / unquote(urlsplit(url).path).lstrip("/")


def check(root):
    # Confirm that the same public entry points and static assets are still shipped.
    for route in ("index.html", "blog/index.html", "stories/index.html", "cv/index.html", "feed.xml", "CNAME"):
        assert (root / route).is_file(), f"Required site file missing: {route}"
    for private in ("scripts", ".github", ".git", "_data", "_posts", "_stories", "_includes", "_layouts", "_config.yml"):
        assert not (root / private).exists(), f"Unexpected private build source: {private}"

    blog = Page(root / "blog/index.html")
    manifest_path = Path(__file__).resolve().parents[1] / "_data/blog_previews.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    previews = {size["url"] for entries in manifest.values() for width, size in entries.items() if width in {"400", "800"}}
    for image in blog.images:
        urls = [image["src"]] + [
            variant.strip().split()[0]
            for variant in image.get("srcset", "").split(",") if variant.strip()
        ]
        for url in urls:
            if url in previews:
                assert asset(root, url).is_file(), f"Broken preview: {url}"
            assert url not in manifest, f"Original cover used on blog index: {url}"

    for page_path in root.rglob("*.html"):
        page = Page(page_path)
        if page.meta.get("og:type") != "article":
            continue
        for key in ("og:title", "og:description", "og:url", "og:image"):
            assert page.meta.get(key), f"{page_path}: missing {key}"
        page_url, image_url = (urlsplit(page.meta[key]) for key in ("og:url", "og:image"))
        assert page_url.scheme == "https" and page_url.netloc, f"{page_path}: invalid share URL"
        assert image_url.scheme in {"http", "https"} and image_url.netloc, f"{page_path}: invalid share image URL"
        if image_url.netloc == page_url.netloc:
            assert asset(root, page.meta["og:image"]).is_file(), f"{page_path}: missing share image"
    print("Public paths, responsive blog covers and article share metadata checked.")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
