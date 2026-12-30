#!/usr/bin/env python3
"""Regression checks for non-destructive metadata removal and automatic staging."""
import importlib.util
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts/image-privacy.py"
spec = importlib.util.spec_from_file_location("image_privacy", SCRIPT)
plugin = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plugin)
jpg = ROOT / "assets/images/portrait-light.jpg"
png = ROOT / "favicon-32x32.png"
webp = ROOT / "assets/images/apps/gather-dark.webp"
jpeg = jpg.read_bytes()
png_bytes = png.read_bytes()
webp_bytes = webp.read_bytes()
payload = b"synthetic private metadata"
segment = b"\xff\xfe" + (len(payload)+2).to_bytes(2,"big") + payload
assert plugin.clean_bytes(jpg, jpeg[:2]+segment+jpeg[2:]) == jpeg
# PNG text can occur immediately before IEND (not only in the header).
text = b"tEXt" + b"Note\0" + payload
chunk = (len(text)-4).to_bytes(4,"big") + text + struct.pack(">I",zlib.crc32(text))
assert plugin.clean_bytes(png,png_bytes[:-12]+chunk+png_bytes[-12:]) == png_bytes
# Additional XMP chunk: RIFF size changes, pixel stream stays identical.
chunk = b"XMP " + len(payload).to_bytes(4,"little") + payload + (b"\0" if len(payload)%2 else b"")
dirty_webp = webp_bytes[:4]+(len(webp_bytes)+len(chunk)-8).to_bytes(4,"little")+webp_bytes[8:]+chunk
assert plugin.clean_bytes(webp,dirty_webp) == webp_bytes
# Refuse orientation-bearing images that would rotate when EXIF is stripped.
exif = b"Exif\0\0II\x2a\0\x08\0\0\0\x01\0" + struct.pack("<HHIHHI",274,3,1,6,0,0)
try:
    plugin.clean_bytes(jpg,jpeg[:2]+b"\xff\xe1"+(len(exif)+2).to_bytes(2,"big")+exif+jpeg[2:])
    raise AssertionError("Non-default orientation not caught")
except ValueError:
    pass
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    (root/"scripts").mkdir()
    shutil.copy(SCRIPT, root/"scripts/image-privacy.py")
    def git(*args):
        return subprocess.check_output(["git","-C",str(root),*args])
    git("init","-q")
    f=root/"new.jpg"
    f.write_bytes(jpeg[:2]+segment+jpeg[2:])
    git("add","new.jpg")
    subprocess.check_call([sys.executable,str(root/"scripts/image-privacy.py"),"--clean-staged"])
    assert f.read_bytes() == jpeg and git("show",":new.jpg") == jpeg
    # Never overwrite a worktree version different from the staged version.
    f.write_bytes(jpeg[:2]+segment+jpeg[2:])
    result=subprocess.run([sys.executable,str(root/"scripts/image-privacy.py"),"--clean-staged"],capture_output=True)
    assert result.returncode != 0 and f.read_bytes() != jpeg and git("show",":new.jpg") == jpeg
print("Image privacy regressions: JPEG, PNG, WebP, orientation, staged cleaning and partial-stage protection passed.")
