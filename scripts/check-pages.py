#!/usr/bin/env python3
"""Catch broken share images, thumbnail links and accidental build-tool exposure."""
import json
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit


class Page(HTMLParser):
    def __init__(self, path=None):
        super().__init__()
        self.meta = {}
        self.images = []
        self.asset_urls = []
        self.links = []
        self.ids = set()
        if path is not None:
            self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])
        if tag == "meta":
            key = attrs.get("property") or attrs.get("name")
            if key:
                self.meta[key] = attrs.get("content", "")
        elif tag == "img":
            self.images.append(attrs)
        if tag in {"img", "script", "source"}:
            self.asset_urls.extend(attrs[k] for k in ("src", "data-image-full", "data-light", "data-dark", "data-light-full", "data-dark-full", "data-viewer-src") if attrs.get(k))
            self.asset_urls.extend(part.strip().split()[0] for part in attrs.get("srcset", "").split(",") if part.strip())
        elif tag == "link" and attrs.get("rel") in {"stylesheet", "icon", "apple-touch-icon"} and attrs.get("href"):
            self.asset_urls.append(attrs["href"])
        elif tag == "a" and attrs.get("data-viewer-src"):
            self.asset_urls.append(attrs["data-viewer-src"])


def asset(root, url):
    return root / unquote(urlsplit(url).path).lstrip("/")


def check(root):
    # Confirm that the same public entry points and static assets are still shipped.
    for route in ("index.html", "blog/index.html", "stories/index.html", "apps/index.html", "cv/index.html", "feed.xml", "CNAME"):
        assert (root / route).is_file(), f"Required site file missing: {route}"
    for private in ("scripts", "generated_images", ".github", ".git", "_data", "_posts", "_stories", "_includes", "_layouts", "_config.yml"):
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
    for story_path in (root / "stories").rglob("*.html"):
        for image in Page(story_path).images:
            check_blog_image(image)
    for image in Page(root / "apps/index.html").images:
        for key in ("src", "data-light", "data-dark", "data-image-full", "data-light-full", "data-dark-full"):
            if image.get(key):
                assert asset(root, image[key]).is_file(), f"Missing app image: {image[key]}"
    for unused in ("assets/images/photo-light.jpg", "assets/images/photo-dark.jpg", "assets/fonts/source-serif-4-normal-latin.woff2"):
        assert not (root / unused).exists(), f"Obsolete asset exposed: {unused}"
    channels = ET.parse(root / "feed.xml").findall("./channel/item")
    assert channels, "No RSS items generated"
    for item in channels:
        body = Page()
        body.feed(item.findtext("description") or "")
        for image in body.images:
            check_blog_image(image, rss=True)

    pages = {page_path: Page(page_path) for page_path in root.rglob("*.html")}
    local_links = 0
    for page_path, page in pages.items():
        page_url = "https://dorianbrennan.com/" + page_path.relative_to(root).as_posix()
        for ref in page.links:
            parsed = urlsplit(urljoin(page_url, ref))
            if parsed.scheme not in {"http", "https"} or parsed.netloc not in {"dorianbrennan.com", "www.dorianbrennan.com"}:
                continue
            dest = asset(root, parsed.geturl())
            if dest.is_dir():
                dest = dest / "index.html"
            assert dest.is_file(), f"{page_path}: missing local link {ref}"
            if parsed.fragment and dest in pages:
                assert unquote(parsed.fragment) in pages[dest].ids, f"{page_path}: missing local anchor {ref}"
            local_links += 1
        for ref in page.asset_urls:
            parsed = urlsplit(urljoin(page_url, ref))
            if parsed.netloc == "dorianbrennan.com":
                assert asset(root, parsed.geturl()).is_file(), f"{page_path}: missing local asset {ref}"
        if page.meta.get("og:type") != "article":
            continue
        for key in ("og:title", "og:description", "og:url", "og:image"):
            assert page.meta.get(key), f"{page_path}: missing {key}"
        page_url, image_url = (urlsplit(page.meta[key]) for key in ("og:url", "og:image"))
        assert page_url.scheme == "https" and page_url.netloc, f"{page_path}: invalid share URL"
        assert image_url.scheme in {"http", "https"} and image_url.netloc, f"{page_path}: invalid share image URL"
        if image_url.netloc == page_url.netloc:
            assert asset(root, page.meta["og:image"]).is_file(), f"{page_path}: missing share image"
    print(f"Public paths, {local_links} internal links/anchors, responsive blog covers and article share metadata checked.")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
