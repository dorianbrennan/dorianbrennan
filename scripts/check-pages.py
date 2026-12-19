#!/usr/bin/env python3
"""Catch broken share images, thumbnail links and accidental build-tool exposure."""
import json
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class Page(HTMLParser):
    def __init__(self, path=None):
        super().__init__()
        self.meta = {}
        self.images = []
        if path is not None:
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
    previews = {size["url"] for entries in manifest.values() for width, size in entries.items() if width in {"400", "800", "1440"}}
    def check_blog_image(image, rss=False):
        if not image.get("src"):
            return  # The image viewer fills in its source on demand.
        urls = [image["src"]] + [
            variant.strip().split()[0]
            for variant in image.get("srcset", "").split(",") if variant.strip()
        ]
        for url in urls:
            parsed = urlsplit(url)
            if rss:
                assert parsed.scheme == "https" and parsed.netloc, f"RSS image needs an absolute URL: {url}"
            if parsed.path in previews or parsed.netloc == "dorianbrennan.com":
                assert asset(root, url).is_file(), f"Broken preview: {url}"
            assert parsed.path not in manifest, f"Original used as inline preview: {url}"
        if image.get("data-image-full"):
            assert asset(root, image["data-image-full"]).is_file(), "Missing original image"

    for image in blog.images:
        check_blog_image(image)
    channels = ET.parse(root / "feed.xml").findall("./channel/item")
    assert channels, "No RSS items generated"
    for item in channels:
        body = Page()
        body.feed(item.findtext("description") or "")
        for image in body.images:
            check_blog_image(image, rss=True)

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
