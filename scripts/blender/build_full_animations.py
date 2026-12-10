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
SOURCE_PATH = os.path.join(tempfile.gettempdir(), "pixelmate-blender", "Michelle.glb")
OUTPUT_PATH = os.path.join(REPO_ROOT, "src", "renderer", "public", "models", "character.glb")

if not os.path.exists(SOURCE_PATH):
    os.makedirs(os.path.dirname(SOURCE_PATH), exist_ok=True)
    urllib.request.urlretrieve(SOURCE_URL, SOURCE_PATH)

bp.SOURCE_PATH = SOURCE_PATH
bp.OUTPUT_PATH = OUTPUT_PATH
bp.CLIPS = [
    ("idle", 4.0),
    ("walking", 1.0),
    ("drinking", 5.0),
    ("stretching", 3.5),
    ("standing", 2.5),
    ("talking", 3.0),
    ("happy", 1.6),
    ("thinking", 4.0),
    ("sitting", 3.5),
    ("waving", 1.8),
]

bp.main()
