"""
Rebuild every bundled avatar's companion clips from cached source rigs.

    blender -b -P scripts/blender/build_all_avatars.py -- girl boy woman xbot boy-casual

Sources live in scripts/blender/sources/:
  girl        Michelle.glb            (Mixamo character, as downloaded by build_full_animations.py)
  boy         Soldier-clean.glb       (prepared by build_boy_animations.py)
  woman       Woman_01-rigged.glb     (skinned by build_woman_avatar.py, weights cleaned by weight_cleanup.py)
  xbot        the shipped GLB itself; its original mocap clips are kept
  boy-casual  new-avatar-content/glb/Breathing Idle.glb -> BlenderExtras.glb,
              then `node scripts/build-avatar.mjs src/renderer/public/models/character-boy-casual.glb`

The robot is not rebuilt: its rig does not survive a Blender round trip, so its
drink/stretch/eye-break gestures come from the runtime overlay (boneOverlay.ts).
"""

from __future__ import annotations

import os
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_animations as bp

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODELS = os.path.join(REPO_ROOT, "src", "renderer", "public", "models")
SOURCES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sources")
CACHE = os.path.join(tempfile.gettempdir(), "pixelmate-blender")

XBOT_KEEP = {"agree", "headShake", "idle", "run", "walk", "sad_pose", "sneak_pose"}


def snapshot(path: str) -> str:
    """Copy a shipped GLB aside so it can be both source and output."""
    out = os.path.join(CACHE, "src-" + os.path.basename(path))
    os.makedirs(CACHE, exist_ok=True)
    shutil.copyfile(path, out)
    return out


def build(avatar: str) -> None:
    bp.KEEP_SOURCE_ACTIONS = set()
    bp.MALE_STYLE = (avatar == "remy")
    bp.CLIPS = list(bp.FULL_CLIPS)
    bp._rest_cache.clear()

    if avatar == "remy":
        bp.SOURCE_PATH = os.path.join(SOURCES, "Remy.glb")
        bp.OUTPUT_PATH = os.path.join(MODELS, "character-remy.glb")
    elif avatar == "girl":
        bp.SOURCE_PATH = os.path.join(SOURCES, "Michelle.glb")
        bp.OUTPUT_PATH = os.path.join(MODELS, "character.glb")
    elif avatar == "boy":
        bp.SOURCE_PATH = os.path.join(SOURCES, "Soldier-clean.glb")
        bp.OUTPUT_PATH = os.path.join(MODELS, "character-boy.glb")
    elif avatar == "woman":
        bp.SOURCE_PATH = os.path.join(SOURCES, "Woman_01-rigged.glb")
        bp.OUTPUT_PATH = os.path.join(MODELS, "character-woman.glb")
    elif avatar == "xbot":
        bp.SOURCE_PATH = snapshot(os.path.join(MODELS, "character-xbot.glb"))
        bp.OUTPUT_PATH = os.path.join(MODELS, "character-xbot.glb")
        bp.KEEP_SOURCE_ACTIONS = XBOT_KEEP
        # idle/walking/talking come from the original Xbot mocap.
        bp.CLIPS = [c for c in bp.FULL_CLIPS if c[0] not in ("idle", "walking", "talking")]
    elif avatar == "boy-casual":
        bp.SOURCE_PATH = os.path.join(REPO_ROOT, "new-avatar-content", "glb", "Breathing Idle.glb")
        bp.OUTPUT_PATH = os.path.join(REPO_ROOT, "new-avatar-content", "glb", "BlenderExtras.glb")
        bp.CLIPS = [c for c in bp.FULL_CLIPS if c[0] not in ("idle", "walking")]
    else:
        raise SystemExit(f"unknown avatar {avatar!r}")

    print(f"[build] {avatar}: {bp.SOURCE_PATH} -> {bp.OUTPUT_PATH}")
    bp.main()


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    for name in args or ["girl", "boy", "woman", "xbot", "boy-casual"]:
        build(name)
