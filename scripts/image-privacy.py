#!/usr/bin/env python3
"""Remove identifying image metadata without recompressing pixel data.

Keep decoding/colour information (ICC, JFIF, Adobe transform, transparency,
animation) but never EXIF, XMP, IPTC, comments or textual metadata.
"""
import argparse
import os
from pathlib import Path
import struct
import subprocess
import sys

FORMATS = {".jpg", ".jpeg", ".png", ".webp"}
OTHER_IMAGES = {".gif", ".avif", ".heic", ".heif", ".tif", ".tiff", ".svg", ".bmp", ".ico"}
SKIP = {".git", ".venv", "node_modules", "vendor", "__pycache__"}


def check_orientation(data):
    if data.startswith(b"Exif\0\0"):
        data = data[6:]
    if len(data) < 8 or data[:2] not in (b"II", b"MM"):
        return
    order = "<" if data[:2] == b"II" else ">"
    offset = struct.unpack_from(order + "I", data, 4)[0]
    if offset + 2 > len(data):
        raise ValueError("Malformed EXIF orientation; normalise image first")
    count = struct.unpack_from(order + "H", data, offset)[0]
    for i in range(count):
        tag, kind, number = struct.unpack_from(order + "HHI", data, offset + 2 + 12*i)
        if tag == 274:
            value = struct.unpack_from(order + "H", data, offset + 10 + 12*i)[0]
            if kind != 3 or number != 1 or value != 1:
                raise ValueError("Non-default EXIF orientation; rotate pixels losslessly before cleaning")


def jpeg(data):
    if not data.startswith(b"\xff\xd8"):
        raise ValueError("Invalid JPEG")
    out = bytearray(data[:2])
    p = 2
    while p < len(data):
        start = p
        if data[p] != 255:
            raise ValueError("Invalid JPEG marker")
        while p < len(data) and data[p] == 255:
            p += 1
        marker = data[p]
        p += 1
        if marker == 0xd9:
            out.extend(data[start:p])
            return bytes(out)  # Ignore trailing bytes.
        if marker == 0x01 or 0xd0 <= marker <= 0xd7:
            out.extend(data[start:p])
            continue
        size = int.from_bytes(data[p:p+2], "big")
        if size < 2 or p + size > len(data):
            raise ValueError("Invalid JPEG segment")
        end = p + size
        payload = data[p+2:end]
        if marker == 0xe1 and payload.startswith(b"Exif\0\0"):
            check_orientation(payload)
        # JFIF and Adobe colour transform are decoder-critical. Keep ICC
        # colour profiles; remove every other APP marker and comments.
        keep = not (0xe0 <= marker <= 0xef or marker == 0xfe)
        keep |= marker == 0xe0 and payload.startswith(b"JFIF\0")
        keep |= marker == 0xe2 and payload.startswith(b"ICC_PROFILE\0")
        keep |= marker == 0xee and payload.startswith(b"Adobe")
        if keep:
            out.extend(data[start:end])
        p = end
        if marker == 0xda:
            # Scan entropy until a real marker. Preserve stuffed bytes and
            # restart markers, including all progressive scans, exactly.
            scan = p
            while True:
                k = data.find(b"\xff", p)
                if k < 0:
                    raise ValueError("Missing JPEG EOI")
                q = k + 1
                while q < len(data) and data[q] == 255:
                    q += 1
                if q >= len(data):
                    raise ValueError("Truncated JPEG")
                if data[q] == 0 or 0xd0 <= data[q] <= 0xd7:
                    p = q + 1
                else:
                    out.extend(data[scan:k])
                    p = k
                    break
    raise ValueError("Missing JPEG end")


PNG_KEEP = {b"IHDR", b"PLTE", b"IDAT", b"IEND", b"tRNS", b"cHRM", b"gAMA",
            b"iCCP", b"sRGB", b"sBIT", b"bKGD", b"pHYs", b"acTL", b"fcTL",
            b"fdAT", b"cICP", b"mDCv", b"cLLi"}


def png(data):
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Invalid PNG")
    out = bytearray(data[:8])
    p = 8
    while p + 12 <= len(data):
        n = int.from_bytes(data[p:p+4], "big")
        kind = data[p+4:p+8]
        end = p + 12 + n
        if end > len(data):
            raise ValueError("Truncated PNG")
        if kind == b"eXIf":
            check_orientation(data[p+8:end-4])
        if kind in PNG_KEEP or not (kind[0] & 32):
            out.extend(data[p:end])
        p = end
        if kind == b"IEND":
            return bytes(out)
    raise ValueError("Missing PNG end")


def webp(data):
    if not (data.startswith(b"RIFF") and data[8:12] == b"WEBP"):
        raise ValueError("Invalid WebP")
    end = int.from_bytes(data[4:8], "little") + 8
    if end > len(data):
        raise ValueError("Truncated WebP")
    p = 12
    out = bytearray(b"WEBP")
    while p + 8 <= end:
        kind = data[p:p+4]
        n = int.from_bytes(data[p+4:p+8], "little")
        k = p + 8 + n + (n & 1)
        if k > end:
            raise ValueError("Truncated WebP chunk")
        if kind == b"EXIF":
            check_orientation(data[p+8:p+8+n])
        if kind in {b"VP8 ", b"VP8L", b"VP8X", b"ALPH", b"ICCP", b"ANIM", b"ANMF"}:
            chunk = bytearray(data[p:k])
            if kind == b"VP8X":
                chunk[8] &= ~0x0c  # EXIF and XMP feature flags
            out.extend(chunk)
        p = k
    if p != end:
        raise ValueError("Invalid WebP chunk")
    return b"RIFF" + len(out).to_bytes(4, "little") + out


def clean_bytes(path, data):
    ext = path.suffix.lower()
    if ext in FORMATS and data.startswith(b"\xff\xd8"):
        return jpeg(data)
    if ext in FORMATS and data.startswith(b"\x89PNG\r\n\x1a\n"):
        return png(data)
    if ext in FORMATS and data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return webp(data)
    raise ValueError("Unsupported image format; convert to JPEG, PNG or WebP before publishing")


def image_paths(root):
    for current, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP and not d.startswith(".")]
        for name in files:
            path = Path(current) / name
            if path.suffix.lower() in FORMATS | OTHER_IMAGES:
                yield path


def clean_staged():
    """Clean the exact staged image bytes; refuse partially staged changes."""
    root = Path(__file__).resolve().parents[1]
    def git(*args):
        return subprocess.check_output(["git", "-C", str(root), *args])
    paths = [Path(os.fsdecode(p)) for p in git(
        "diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR").split(b"\0") if p]
    changes = []
    for relative in paths:
        if relative.suffix.lower() not in FORMATS | OTHER_IMAGES:
            continue
        path = root / relative
        if path.is_symlink():
            raise ValueError(f"{relative}: image must not be a symlink")
        original = git("show", ":" + str(relative))
        if path.read_bytes() != original:
            raise ValueError(f"{relative}: stage the complete image before cleaning")
        updated = clean_bytes(path, original)
        if updated != original:
            changes.append((path, relative, updated))
    for path, relative, updated in changes:
        temporary = path.with_name(path.name + ".privacy-tmp")
        temporary.write_bytes(updated)
        os.chmod(temporary, path.stat().st_mode & 0o777)
        os.replace(temporary, path)
        subprocess.check_call(["git", "-C", str(root), "add", "--", str(relative)])
        print(f"Removed metadata before commit: {relative}")
    print(f"Staged image privacy check: {len(changes)} automatically cleaned")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--clean", action="store_true")
    mode.add_argument("--clean-staged", action="store_true")
    parser.add_argument("root", nargs="?", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    if args.clean_staged:
        try:
            return clean_staged()
        except (ValueError, OSError, IndexError, struct.error, subprocess.CalledProcessError) as e:
            print(f"Image privacy check failed: {e}", file=sys.stderr)
            return 1
    changes = []
    failures = []
    total = 0
    for path in sorted(image_paths(args.root)):
        total += 1
        try:
            original = path.read_bytes()
            result = clean_bytes(path, original)
            if clean_bytes(path, result) != result:
                raise ValueError("Metadata clean is not idempotent")
            if original != result:
                changes.append((path, result, len(original)))
        except (ValueError, struct.error, IndexError, OSError) as e:
            failures.append((path, str(e)))
    for path, error in failures:
        print(f"{path.relative_to(args.root)}: {error}", file=sys.stderr)
    if failures:
        return 1
    for path, result, size in changes:
        print(f"{path.relative_to(args.root)}: remove {size-len(result)} metadata bytes")
        if args.clean:
            temporary = path.with_name(path.name + ".privacy-tmp")
            temporary.write_bytes(result)
            os.chmod(temporary, path.stat().st_mode & 0o777)
            os.replace(temporary, path)
    print(f"Checked {total} images; {'cleaned' if args.clean else 'requiring cleanup'}: {len(changes)}")
    return int(args.check and bool(changes))


if __name__ == "__main__":
    sys.exit(main())
