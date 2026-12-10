"""Build jojo-desktop-mate's shipped full-finger Blender avatar on realistic Michelle."""

from __future__ import annotations

import os
import sys
import tempfile
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_animations as bp

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SOURCE_URL = "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Michelle.glb"
SOURCE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sources", "Michelle.glb")
OUTPUT_PATH = os.path.join(REPO_ROOT, "src", "renderer", "public", "models", "character.glb")

if not os.path.exists(SOURCE_PATH):
    os.makedirs(os.path.dirname(SOURCE_PATH), exist_ok=True)
    urllib.request.urlretrieve(SOURCE_URL, SOURCE_PATH)

bp.SOURCE_PATH = SOURCE_PATH
bp.OUTPUT_PATH = OUTPUT_PATH
bp.CLIPS = bp.FULL_CLIPS

bp.main()
