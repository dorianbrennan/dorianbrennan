#!/usr/bin/env python3
"""Generate responsive cover and inline image variants with Jekyll metadata."""

import hashlib
import json
import re
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

from PIL import Image, ImageOps
import yaml

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "assets/images/blog/previews"
MANIFEST = ROOT / "_data/blog_previews.json"
WIDTHS = (400, 800, 1440)
PREVIEW_VERSION = 2
RASTER = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"}


# Inline images opt in through the article-image include.
INLINE_IMAGE = re.compile(r'{%\s*include\s+article-image\.html\s+src="([^"]+)"')

def sources():
    for post in sorted([*(ROOT / "_posts").rglob("*"), *(ROOT / "_stories").rglob("*")]):
        if post.suffix.lower() not in {".md", ".markdown", ".html"}:
            continue
        with post.open(encoding="utf-8-sig") as handle:
            if handle.readline().strip() != "---":
                continue
            front_matter = []
            for line in handle:
                if line.strip() in {"---", "..."}:
                    break
                front_matter.append(line)
            body = handle.read()
        metadata = yaml.safe_load("".join(front_matter)) or {}
        source = metadata.get("image")
        if isinstance(source, str):
            yield source
        yield from INLINE_IMAGE.findall(body)


def source_file(source):
    parsed = urlsplit(source)
    if parsed.scheme or parsed.netloc or not parsed.path.startswith("/assets/"):
        return None
    path = (ROOT / unquote(parsed.path).lstrip("/")).resolve()
    if (ROOT / "assets").resolve() not in path.parents or path.suffix.lower() not in RASTER:
        return None
    if not path.is_file():
        print(f"Warning: cover not found: {source}")
        return None
    return path


def resize(path, source_hash):
    sizes = {}
    key = hashlib.sha256(f"{path.relative_to(ROOT)}:{source_hash}".encode()).hexdigest()[:16]
    with Image.open(path) as original:
        # Don't flatten animated covers. Leave the template's original-image fallback.
        if getattr(original, "is_animated", False):
            return sizes
        image = ImageOps.exif_transpose(original)
        preserve_alpha = "A" in image.getbands() or "transparency" in image.info
        profile = image.info.get("icc_profile") if image.mode in {"RGB", "RGBA"} else None
        image = image.convert("RGBA" if preserve_alpha else "RGB")
        colour = {"icc_profile": profile} if profile else {}
        for target in WIDTHS:
            if any(size["width"] == image.width for size in sizes.values()):
                break
            preview = image.copy()
            if preview.width > target:
                preview = preview.resize(
                    (target, max(1, round(preview.height * target / preview.width))),
                    Image.Resampling.LANCZOS,
                )
            ext = "webp" if preserve_alpha else "jpg"
            destination = DEST / f"{key}-{target}.{ext}"
            if preserve_alpha:
                preview.save(destination, quality=83, method=6, **colour)
            else:
                preview.save(destination, quality=82, optimize=True, progressive=True, **colour)
            sizes[str(target)] = {
                "url": "/" + quote(destination.relative_to(ROOT).as_posix()),
                "width": preview.width,
                "height": preview.height,
            }
    return sizes


def main():
    import subprocess
    import sys
    subprocess.run([sys.executable, str(ROOT / "scripts/image-privacy.py"), "--clean"], check=True)
    DEST.mkdir(parents=True, exist_ok=True)
    existing = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    generated = {}
    for source in sorted(set(sources())):
        path = source_file(source)
        if not path:
            continue
        source_hash = hashlib.sha256(path.read_bytes()).hexdigest()
        previous = existing.get(source, {})
        variants_exist = all(
            (DEST / Path(unquote(entry["url"])).name).is_file()
            for name, entry in previous.items() if name in {str(width) for width in WIDTHS}
        )
        if previous.get("400") and previous.get("source_sha256") == source_hash and previous.get("preview_version") == PREVIEW_VERSION and variants_exist:
            generated[source] = previous
            continue
        sizes = resize(path, source_hash)
        if sizes:
            generated[source] = {**sizes, "source_sha256": source_hash, "preview_version": PREVIEW_VERSION}
    MANIFEST.write_text(json.dumps(generated, indent=2) + "\n")


if __name__ == "__main__":
    main()
