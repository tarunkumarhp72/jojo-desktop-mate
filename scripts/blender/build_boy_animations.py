"""Build jojo-desktop-mate's optional boy avatar from the full-finger Mixamo Soldier rig."""

from __future__ import annotations

import os
import sys
import tempfile
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import build_animations as bp

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SOURCE_URL = "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb"
SOURCE_PATH = os.path.join(tempfile.gettempdir(), "pixelmate-blender", "Soldier.glb")
CLEAN_SOURCE_PATH = os.path.join(tempfile.gettempdir(), "pixelmate-blender", "Soldier-clean.glb")
OUTPUT_PATH = os.path.join(REPO_ROOT, "src", "renderer", "public", "models", "character-boy.glb")

if not os.path.exists(SOURCE_PATH):
    os.makedirs(os.path.dirname(SOURCE_PATH), exist_ok=True)
    urllib.request.urlretrieve(SOURCE_URL, SOURCE_PATH)

# Soldier.glb includes an unrelated helper sphere; keep only character meshes.
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE_PATH)
for obj in list(bpy.data.objects):
    if obj.type == "MESH" and obj.name not in ("vanguard_Mesh", "vanguard_visor"):
        bpy.data.objects.remove(obj, do_unlink=True)
    elif obj.type not in ("MESH", "ARMATURE"):
        bpy.data.objects.remove(obj, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=CLEAN_SOURCE_PATH, export_format="GLB", export_animations=False)

bp.SOURCE_PATH = CLEAN_SOURCE_PATH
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
    ("sitting", 2.0),
    ("waving", 1.8),
]

bp.main()
