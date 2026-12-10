"""
Rebuild jojo-desktop-mate's Blender-authored animation source clips.

Run headless Blender:
    blender -b -P scripts/blender/build_animations.py

Then run `node scripts/build-avatar.mjs` to merge these clips with jojo-desktop-mate's
original Mixamo idle, walking and sitting onto `character.glb`. Base mesh + rig:
jojo-desktop-mate's original `new-avatar-content/glb/Breathing Idle.glb`. The generated
clips are keyframed per frame (30 fps); no sample animation is reused.

Character frame used by the pose tables: +x = character's left, +y = up,
+z = forward (matches jojo-desktop-mate's `boneOverlay` convention). Blender itself is
Z-up / -Y-forward; `app_to_blender()` converts.
"""

from __future__ import annotations

import math
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
from mathutils import Quaternion, Vector

# ----------------------------------------------------------------------------
# Source model
# ----------------------------------------------------------------------------

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SOURCE_PATH = os.path.join(REPO_ROOT, "new-avatar-content", "glb", "Breathing Idle.glb")
OUTPUT_PATH = os.path.join(REPO_ROOT, "new-avatar-content", "glb", "BlenderExtras.glb")

FPS = 30

# Bone suffixes (Mixamo name minus the `mixamorig:` prefix).
R_ARM = "RightArm"
R_FORE = "RightForeArm"
R_HAND = "RightHand"
L_ARM = "LeftArm"
L_FORE = "LeftForeArm"
L_HAND = "LeftHand"
R_LEG = "RightUpLeg"
R_SHIN = "RightLeg"
R_FOOT = "RightFoot"
L_LEG = "LeftUpLeg"
L_SHIN = "LeftLeg"
L_FOOT = "LeftFoot"
HEAD = "Head"
HIPS = "Hips"
SPINE = "Spine"
SPINE1 = "Spine1"
SPINE2 = "Spine2"
NECK = "Neck"

MALE_STYLE = False

ARMS_DOWN_RIGHT = [-0.13, -0.96, 0.05]
ARMS_DOWN_LEFT = [0.13, -0.96, 0.05]
ARMS_DOWN_RIGHT_FORE = [-0.06, -0.96, 0.12]
ARMS_DOWN_LEFT_FORE = [0.06, -0.96, 0.12]

MALE_ARMS_DOWN_RIGHT = [-0.21, -0.94, 0.07]
MALE_ARMS_DOWN_LEFT = [0.21, -0.94, 0.07]
MALE_ARMS_DOWN_RIGHT_FORE = [-0.11, -0.90, 0.22]
MALE_ARMS_DOWN_LEFT_FORE = [0.11, -0.90, 0.22]


def _arms_down():
    if MALE_STYLE:
        return (
            list(MALE_ARMS_DOWN_RIGHT),
            list(MALE_ARMS_DOWN_RIGHT_FORE),
            list(MALE_ARMS_DOWN_LEFT),
            list(MALE_ARMS_DOWN_LEFT_FORE),
        )
    return (
        list(ARMS_DOWN_RIGHT),
        list(ARMS_DOWN_RIGHT_FORE),
        list(ARMS_DOWN_LEFT),
        list(ARMS_DOWN_LEFT_FORE),
    )

# ----------------------------------------------------------------------------
# Vector helpers (app frame: +x left, +y up, +z forward)
# ----------------------------------------------------------------------------


def v(x: float, y: float, z: float) -> list[float]:
    return [x, y, z]


def add(a, b, k: float = 1.0):
    return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]


def mix(a, b, t: float):
    t = max(0.0, min(1.0, t))
    return [a[i] + (b[i] - a[i]) * t for i in range(3)]


def smooth(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def blend(a, b, t: float):
    return mix(a, b, smooth(t))


# Hips pose location that makes the rig stand on the floor. Zero for rigs whose
# rest pose is already grounded; Mixamo exports with the hips at the origin
# carry the standing height in the animation instead (see main()).
HIPS_BASE_LOCATION = Vector((0.0, 0.0, 0.0))

# Yaw from Blender's -Y forward to the rig's own forward (Soldier faces +Y).
FACING = Quaternion()


def app_to_blender(vec) -> Vector:
    """App (+x left, +y up, +z forward) -> Blender world, in the rig's facing."""
    return FACING @ Vector((vec[0], -vec[2], vec[1]))


def blender_to_app(p: Vector) -> Vector:
    """Blender world -> app frame (character's left/up/forward)."""
    q = FACING.inverted() @ Vector(p)
    return Vector((q.x, q.z, -q.y))


def normalized(vec) -> Vector:
    out = Vector(vec)
    if out.length < 1e-9:
        return Vector((0.0, 0.0, 1.0))
    out.normalize()
    return out


def base_pose() -> dict:
    ra, rf, la, lf = _arms_down()
    return {
        R_ARM: ra,
        R_FORE: rf,
        L_ARM: la,
        L_FORE: lf,
    }


# ----------------------------------------------------------------------------
# Rig access + world-space aiming
# ----------------------------------------------------------------------------

armature = None  # type: bpy.types.Object | None


def find(suffix: str, pose: bool = True):
    if armature is None:
        raise RuntimeError("armature not loaded")
    coll = armature.pose.bones if pose else armature.data.bones
    for bone in coll:
        name = re.sub(r"^mixamorig\d*[:_]?", "", bone.name, flags=re.IGNORECASE)
        name = name.split(":")[-1]
        if name == suffix:
            return bone
    raise RuntimeError(f"bone {suffix!r} not found")


def reset_pose() -> None:
    for pb in armature.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        if pb.parent is None and re.sub(r"^mixamorig\d*[:_]?", "", pb.name, flags=re.IGNORECASE).split(":")[-1] == HIPS:
            pb.location = HIPS_BASE_LOCATION
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()


def aim_world(bone_name: str, child_name: str, target_dir: Vector) -> None:
    """Rotate `bone` in world space so bone->child points along `target_dir`."""
    pb = find(bone_name)
    ch = find(child_name)
    arm_w = armature.matrix_world
    m_world_current = arm_w @ pb.matrix
    p_world = m_world_current.translation.copy()
    q_world = m_world_current.to_quaternion()
    q_pose = pb.rotation_quaternion.copy()

    current_dir = (arm_w @ ch.matrix).translation - p_world
    if current_dir.length < 1e-9:
        return
    current_dir.normalize()
    target = target_dir.normalized()
    delta = current_dir.rotation_difference(target)
    # Blender composes pose quaternions in bone-local space. Convert the
    # world-space `delta` into a bone-local rotation before right-multiplying.
    local_delta = q_world.inverted() @ delta @ q_world
    pb.rotation_quaternion = q_pose @ local_delta
    bpy.context.view_layer.update()


def aim_app(bone_name: str, child_name: str, direction) -> None:
    aim_world(bone_name, child_name, app_to_blender(normalized(direction)))


def two_link_ik(S, T, l1: float, l2: float, pole):
    """Solve upper/forearm *directions* (app frame) for shoulder S, hand T."""
    S = Vector(S); T = Vector(T); pole = Vector(pole)
    d_vec = T - S
    d = d_vec.length
    d_min = abs(l1 - l2) + 1e-6
    d_max = l1 + l2 - 1e-6
    d_clamped = max(d_min, min(d, d_max))
    d_hat = d_vec.normalized() if d > 1e-9 else Vector((0.0, -1.0, 0.0))
    T_eff = S + d_hat * d_clamped
    d = d_clamped
    a = (l1 * l1 - l2 * l2 + d * d) / (2.0 * d)
    h = math.sqrt(max(0.0, l1 * l1 - a * a))
    mid = S + a * d_hat
    pole_vec = pole - mid
    pole_perp = pole_vec - d_hat * pole_vec.dot(d_hat)
    if pole_perp.length < 1e-9:
        pole_perp = Vector((0.0, -1.0, 0.0)) - d_hat * Vector((0.0, -1.0, 0.0)).dot(d_hat)
    pole_perp.normalize()
    elbow = mid + h * pole_perp
    upper = (elbow - S).normalized()
    fore = (T_eff - elbow).normalized()
    return upper, fore


def arm_directions_to_point(target, pole_offset):
    """Directions for R_ARM/R_FORE that put R_HAND at `target` (app world)."""
    arm_w = armature.matrix_world
    shoulder_blender = (arm_w @ find(R_ARM).matrix).translation
    fore_blender = (arm_w @ find(R_FORE).matrix).translation
    hand_blender = (arm_w @ find(R_HAND).matrix).translation
    shoulder = blender_to_app(shoulder_blender)
    upper_len = (fore_blender - shoulder_blender).length
    fore_len = (hand_blender - fore_blender).length
    return two_link_ik(shoulder, Vector(target), upper_len, fore_len, shoulder + Vector(pole_offset))[:2]


def find_optional(suffix: str):
    try:
        return find(suffix)
    except RuntimeError:
        return None


def set_finger_pose(grip: bool = False, relaxed: bool = True) -> None:
    """Shape five fingers; silently skipped on simplified finger-less rigs."""
    if not relaxed and not grip:
        return
    curl = 1.55 if grip else (0.42 if MALE_STYLE else 0.18)
    for side in ("Right", "Left"):
        prefix = side + "Hand"
        for finger in ("Index", "Middle", "Ring", "Pinky"):
            first = find_optional(prefix + finger + "1")
            if not first:
                continue
            # Local +X curls Mixamo fingers inward into the palm.
            first.rotation_quaternion = Quaternion(Vector((1.0, 0.0, 0.0)), curl * 0.60)
            for suffix, factor in (("2", 0.72), ("3", 0.58), ("4", 0.30)):
                pb = find_optional(prefix + finger + suffix)
                if pb:
                    pb.rotation_quaternion = Quaternion(Vector((1.0, 0.0, 0.0)), curl * factor)

        thumb1 = find_optional(prefix + "Thumb1")
        if thumb1:
            thumb_amt = 0.85 if grip else 0.12
            thumb_axis = Vector((0.45, 0.0, 0.89)).normalized()
            thumb1.rotation_quaternion = Quaternion(thumb_axis, thumb_amt * 0.65)
            for suffix, factor in (("2", 0.55), ("3", 0.45), ("4", 0.20)):
                pb = find_optional(prefix + "Thumb" + suffix)
                if pb:
                    pb.rotation_quaternion = Quaternion(Vector((1.0, 0.0, 0.0)), thumb_amt * factor)

    bpy.context.view_layer.update()


def set_hips(down: float = 0.0, lateral_left: float = 0.0, up: float = 0.0) -> None:
    """Shift hips: `down` metres toward floor, `lateral_left`, `up`, in world."""
    hips = find(HIPS)
    # Mixamo hips pose axes in this rig: local.x->world.x, local.y->world.up,
    # local.z->world.-forward. Vertical is local.y; lateral is local.x.
    # Pose translation is in *armature* units; source armature scale = 0.01.
    scale = armature.matrix_world.to_scale().x
    pose_units_per_metre = 1.0 / scale if scale > 1e-6 else 1.0
    hips.location = HIPS_BASE_LOCATION.copy()
    hips.location.x += lateral_left * pose_units_per_metre
    hips.location.y += (up - down) * pose_units_per_metre
    bpy.context.view_layer.update()


def idle_pose(t: float, dur: float, amp: float = 1.0) -> dict:
    phase = 2.0 * math.pi * (t % dur) / dur
    pose = base_pose()
    pose[R_ARM][0] -= 0.012 * amp * math.sin(phase)
    pose[L_ARM][0] += 0.012 * amp * math.sin(phase)
    pose[R_ARM][2] += 0.018 * amp * math.sin(phase + 0.4)
    pose[L_ARM][2] += 0.018 * amp * math.sin(phase + 0.9)
    pose[R_FORE][1] += 0.02 * amp * math.sin(phase + 0.3)
    pose[L_FORE][1] += 0.02 * amp * math.sin(phase + 1.0)
    return pose


def head_tilt(amount_x: float = 0.0, amount_z: float = 0.0, yaw: float = 0.0) -> None:
    """Small local head pitch/roll/yaw on top of rest orientation."""
    head = find(HEAD)
    from mathutils import Quaternion

    # Small world-space pitch (x), roll (y), and yaw (z) around head origin,
    # applied in bone-local space (Blender pose quaternion = rest * local_delta).
    q_world = (armature.matrix_world @ head.matrix).to_quaternion()
    q_pose = head.rotation_quaternion.copy()
    pitch = Quaternion(FACING @ Vector((1.0, 0.0, 0.0)), amount_x * 0.08)
    roll = Quaternion(FACING @ Vector((0.0, -1.0, 0.0)), amount_z * 0.06)
    turn = Quaternion(Vector((0.0, 0.0, 1.0)), yaw)
    world_delta = turn @ roll @ pitch
    local_delta = q_world.inverted() @ world_delta @ q_world
    head.rotation_quaternion = q_pose @ local_delta
    bpy.context.view_layer.update()


# ----------------------------------------------------------------------------
# Clip pose samplers (app-frame directions per bone)
# ----------------------------------------------------------------------------

# Every clip a full companion avatar ships. Retargeted clips take their length
# from the motion file; the number here is only used for keyframed ones.
FULL_CLIPS: list[tuple[str, float]] = [
    ("idle", 4.0),
    ("walking", 1.0),
    ("drinking", 6.0),
    ("stretching", 8.0),
    ("standing", 4.2),
    ("marching", 3.6),
    ("talking", 3.0),
    ("happy", 1.6),
    ("thinking", 8.0),
    ("sitting", 6.0),
    ("waving", 1.8),
]

CLIPS: list[tuple[str, float]] = [
    ("drinking", 5.0),
    ("stretching", 3.5),
    ("standing", 2.5),
    ("talking", 3.0),
    ("happy", 1.6),
    ("thinking", 4.0),
    ("waving", 1.8),
]


def pose_idle(t: float, dur: float) -> tuple[dict, dict]:
    phase = 2.0 * math.pi * t / dur
    pose = idle_pose(t, dur, amp=0.55 if MALE_STYLE else 1.0)
    if MALE_STYLE:
        pose[R_LEG] = v(-0.06, -0.98, 0.02)
        pose[R_SHIN] = v(-0.04, -0.98, 0.02)
        pose[L_LEG] = v(0.06, -0.98, 0.02)
        pose[L_SHIN] = v(0.04, -0.98, 0.02)
    extras = {"hips_down": 0.0, "hips_lateral": 0.0, "hips_up": (0.007 if MALE_STYLE else 0.012) * math.sin(phase)}
    return pose, extras


def pose_walking(t: float, dur: float) -> tuple[dict, dict]:
    phase = 2.0 * math.pi * t / dur
    swing = math.sin(phase)
    cos = math.cos(phase)
    pose = base_pose()

    # Legs: right leg forward on +swing; left leg opposite phase.
    thigh_x = 0.02 if MALE_STYLE else 0.10
    shin_x = 0.02 if MALE_STYLE else 0.08
    stride = 0.34 if MALE_STYLE else 0.30
    right_thigh = v(-thigh_x, -0.86, stride * swing)
    left_thigh = v(thigh_x, -0.86, -stride * swing)
    knee_r = max(0.0, -cos) * 0.45 + 0.12
    knee_l = max(0.0, cos) * 0.45 + 0.12
    right_shin = v(-shin_x, -0.95, knee_r * 0.35)
    left_shin = v(shin_x, -0.95, knee_l * 0.35)
    pose[R_LEG] = right_thigh
    pose[R_SHIN] = right_shin
    pose[L_LEG] = left_thigh
    pose[L_SHIN] = left_shin
    pose[R_FOOT] = v(0.0, -1.0, 0.12 * swing)
    pose[L_FOOT] = v(0.0, -1.0, -0.12 * swing)

    # Arms swing opposite the same-side leg, shoulders relaxed.
    arm_x = 0.21 if MALE_STYLE else 0.14
    fore_x = 0.10 if MALE_STYLE else 0.06
    pose[R_ARM] = v(-arm_x, -0.88, -stride * swing)
    pose[R_FORE] = v(-fore_x, -0.80, 0.24 - 0.12 * swing)
    pose[L_ARM] = v(arm_x, -0.88, stride * swing)
    pose[L_FORE] = v(fore_x, -0.80, 0.24 + 0.12 * swing)

    extras = {
        "hips_down": 0.0,
        "hips_lateral": (0.003 if MALE_STYLE else 0.012) * swing,
        "hips_up": 0.024 * abs(math.sin(phase * 2.0)),
    }
    return pose, extras


def pose_drinking(t: float, dur: float) -> tuple[dict, dict]:
    # Key times in seconds; reach -> raise in front of chest -> sip -> lower -> return.
    k_rest = v(-0.13, -0.96, 0.05)
    k_fore_rest = v(-0.06, -0.96, 0.12)
    # Reach forward-right to pick up the glass without twisting behind the back.
    k_reach_arm = v(-0.22, -0.78, 0.38)
    k_reach_fore = v(-0.08, -0.35, 0.88)
    # Elbow stays forward-down in front of chest; forearm angles up & inward toward mouth.
    k_sip_arm = v(-0.20, -0.10, 0.92)
    k_sip_fore = v(0.28, 0.88, 0.36)
    k_sip_fore_tilt = v(0.24, 0.82, 0.50)

    if t < 1.0:  # reach
        u = t / 1.0
        arm = blend(k_rest, k_reach_arm, u)
        fore = blend(k_fore_rest, k_reach_fore, u)
        head = 0.0
    elif t < 1.45:  # pick up & raise
        u = (t - 1.0) / 0.45
        arm = blend(k_reach_arm, k_sip_arm, u)
        fore = blend(k_reach_fore, k_sip_fore, u)
        head = -0.1 * smooth(u)
    elif t < 1.75:  # hold at mouth, slight head lean in
        u = (t - 1.45) / 0.30
        arm = k_sip_arm
        fore = blend(k_sip_fore, k_sip_fore_tilt, math.sin(math.pi * u) * 0.5 + 0.5 * u)
        head = -0.35
    elif t < 2.45:  # sip: tilt forearm/glass + head back slightly
        u = (t - 1.75) / 0.70
        sip = math.sin(math.pi * u)
        arm = k_sip_arm
        fore = blend(k_sip_fore, k_sip_fore_tilt, sip)
        head = -0.35 - 0.35 * sip
    elif t < 3.05:  # lower slightly, glass still held
        u = (t - 2.45) / 0.60
        arm = k_sip_arm
        fore = blend(k_sip_fore_tilt, k_sip_fore, u)
        head = -0.35 * (1.0 - u)
    elif t < 3.9:  # return glass to side
        u = (t - 3.05) / 0.85
        arm = blend(k_sip_arm, k_reach_arm, u)
        fore = blend(k_sip_fore, k_reach_fore, u)
        head = 0.0
    else:  # release & relax
        u = (t - 3.9) / (dur - 3.9)
        arm = blend(k_reach_arm, k_rest, u)
        fore = blend(k_reach_fore, k_fore_rest, u)
        head = 0.0

    pose = idle_pose(t, dur, amp=0.25)
    pose[R_ARM] = arm
    pose[R_FORE] = fore
    # Keep left arm relaxed cleanly at the side so it never clips wider jackets.
    pose[L_ARM] = list(ARMS_DOWN_LEFT)
    pose[L_FORE] = list(ARMS_DOWN_LEFT_FORE)
    return pose, {
        "hips_down": 0.0,
        "hips_lateral": 0.0,
        "hips_up": 0.0,
        "head_x": head,
        "head_z": 0.0,
        "right_arm_ik_mouth": False,
        "finger_grip": 0.8 <= t <= 3.05,
    }


def pose_stretching(t: float, dur: float) -> tuple[dict, dict]:
    phase = t / dur
    if phase < 0.28:
        u = smooth(phase / 0.28)
    elif phase < 0.72:
        u = 1.0
    elif phase < 1.0:
        u = smooth(1.0 - (phase - 0.72) / 0.28)
    else:
        u = 0.0

    pose = idle_pose(t, dur, amp=0.35)
    rest_r = list(ARMS_DOWN_RIGHT)
    rest_l = list(ARMS_DOWN_LEFT)
    rest_rf = list(ARMS_DOWN_RIGHT_FORE)
    rest_lf = list(ARMS_DOWN_LEFT_FORE)
    over_r = v(-0.14, 1.0, 0.08)
    over_l = v(0.14, 1.0, 0.08)
    pose[R_ARM] = blend(rest_r, over_r, u)
    pose[L_ARM] = blend(rest_l, over_l, u)
    pose[R_FORE] = blend(rest_rf, over_r, u)
    pose[L_FORE] = blend(rest_lf, over_l, u)

    # Mid-hold: gentle side sway; hold arms slightly inward.
    sway = math.sin(t * 1.4) * 0.12 * u
    pose[R_ARM][0] += sway
    pose[L_ARM][0] += sway
    return pose, {"hips_down": 0.0, "hips_lateral": sway * 0.03, "hips_up": 0.03 * u, "head_x": -0.2 * u, "head_z": sway * 0.5}


def pose_standing(t: float, dur: float) -> tuple[dict, dict]:
    phase = 2.0 * math.pi * t / dur
    rise = smooth(min(1.0, t / (dur * 0.45)))
    lower = smooth(max(0.0, (t - dur * 0.72) / (dur * 0.28)))
    up = rise * (1.0 - lower)
    pose = idle_pose(t, dur, amp=0.4)
    pose[R_ARM] = blend(ARMS_DOWN_RIGHT, v(-0.48, -0.45, 0.28), up)
    pose[L_ARM] = blend(ARMS_DOWN_LEFT, v(0.48, -0.45, 0.28), up)
    pose[R_FORE] = blend(ARMS_DOWN_RIGHT_FORE, v(-0.22, -0.15, 0.48), up)
    pose[L_FORE] = blend(ARMS_DOWN_LEFT_FORE, v(0.22, -0.15, 0.48), up)

    crouch = (1.0 - rise) * 0.5 + lower * 0.5
    pose[R_LEG] = v(-0.09, -0.94, 0.12 * crouch)
    pose[R_SHIN] = v(-0.08, -0.94, 0.24 * crouch)
    pose[L_LEG] = v(0.09, -0.94, 0.12 * crouch)
    pose[L_SHIN] = v(0.08, -0.94, 0.24 * crouch)
    return pose, {"hips_down": 0.10 * crouch, "hips_lateral": 0.015 * math.sin(phase * 0.5), "hips_up": 0.02 * up}


def pose_talking(t: float, dur: float) -> tuple[dict, dict]:
    a = math.sin(2.0 * math.pi * 3.1 * t / dur * dur / dur + 1.3)  # freq ~3.1
    a = math.sin(3.1 * t + 1.3)
    b = math.sin(2.3 * t + 0.4)
    pose = idle_pose(t, dur, amp=0.3)
    pose[R_ARM] = v(-0.28, -0.80, 0.30)
    pose[R_FORE] = v(-0.25 + 0.20 * a, 0.20 + 0.15 * a, 0.95)
    pose[L_ARM] = v(0.30, -0.82, 0.24)
    pose[L_FORE] = v(0.25 + 0.20 * b, 0.05 + 0.15 * b, 0.95)
    return pose, {"hips_down": 0.0, "hips_lateral": 0.006 * b, "hips_up": 0.0, "head_x": 0.06 * b, "head_z": 0.05 * a + 0.05}


def pose_happy(t: float, dur: float) -> tuple[dict, dict]:
    pump = math.sin(2.0 * math.pi * t / dur * 1.0 * (dur / 1.6))  # placeholder
    # Two quick pumps per clip; sin(2π t / (dur/2)).
    pump = math.sin(4.0 * math.pi * t / dur)
    pose = idle_pose(t, dur, amp=0.3)
    pose[R_ARM] = v(-0.55, 0.85 + 0.14 * pump, 0.12)
    pose[R_FORE] = v(-0.45, 0.95, 0.10)
    pose[L_ARM] = v(0.55, 0.85 - 0.14 * pump, 0.12)
    pose[L_FORE] = v(0.45, 0.95, 0.10)
    return pose, {"hips_down": 0.0, "hips_lateral": 0.0, "hips_up": 0.04 * abs(pump), "head_x": -0.1 + 0.05 * pump, "head_z": 0.04 * pump}


def pose_thinking(t: float, dur: float) -> tuple[dict, dict]:
    # Eye-break / looking far away: right hand shades brow in front of face while scanning left/right.
    scan = math.sin(2.0 * math.pi * t / dur)
    pose = idle_pose(t, dur, amp=0.2)
    pose[R_ARM] = v(-0.24, -0.08, 0.88)
    pose[R_FORE] = v(0.28, 0.84, 0.44)
    pose[L_ARM] = list(ARMS_DOWN_LEFT)
    pose[L_FORE] = list(ARMS_DOWN_LEFT_FORE)
    return pose, {
        "hips_down": 0.0,
        "hips_lateral": 0.0,
        "hips_up": 0.0,
        "head_x": -0.25,
        "head_z": 0.0,
        "head_yaw": 0.34 * scan,
    }


def pose_sitting(t: float, dur: float) -> tuple[dict, dict]:
    # Phase 1: sit down slouched (wrong posture), Phase 2: hold slouch briefly,
    # Phase 3: straighten spine, roll shoulders back, level chin (correct posture),
    # Phase 4: hold upright posture (LoopOnce + clampWhenFinished holds final frame).
    sit_u = smooth(min(1.0, t / 0.65))
    slouch_in = smooth(min(1.0, t / 0.65))
    if t < 1.45:
        correct_u = 0.0
    elif t < 2.45:
        correct_u = smooth((t - 1.45) / 1.0)
    else:
        correct_u = 1.0

    pose = base_pose()

    rest_r = list(ARMS_DOWN_RIGHT)
    rest_l = list(ARMS_DOWN_LEFT)
    rest_rf = list(ARMS_DOWN_RIGHT_FORE)
    rest_lf = list(ARMS_DOWN_LEFT_FORE)

    sit_r = v(-0.12, -0.10, 0.96)
    sit_l = v(0.12, -0.10, 0.96)
    sit_rf = v(-0.06, -0.98, 0.05)
    sit_lf = v(0.06, -0.98, 0.05)

    pose[R_LEG] = blend(v(-0.10, -0.98, 0.05), sit_r, sit_u)
    pose[R_SHIN] = blend(v(-0.08, -0.98, 0.04), sit_rf, sit_u)
    pose[L_LEG] = blend(v(0.10, -0.98, 0.05), sit_l, sit_u)
    pose[L_SHIN] = blend(v(0.08, -0.98, 0.04), sit_lf, sit_u)
    pose[R_FOOT] = v(0.0, -1.0, 0.0)
    pose[L_FOOT] = v(0.0, -1.0, 0.0)

    # Slouched arms droop forward; upright arms pull shoulders back cleanly.
    arm_slouch_r = v(-0.12, -0.84, 0.30)
    arm_slouch_l = v(0.12, -0.84, 0.30)
    arm_good_r = v(-0.18, -0.92, 0.04)
    arm_good_l = v(0.18, -0.92, 0.04)

    fore_slouch_r = v(-0.16, -0.45, 0.42)
    fore_slouch_l = v(0.16, -0.45, 0.42)
    fore_good_r = v(-0.18, -0.62, 0.30)
    fore_good_l = v(0.18, -0.62, 0.30)

    pose[R_ARM] = blend(rest_r, blend(arm_slouch_r, arm_good_r, correct_u), sit_u)
    pose[L_ARM] = blend(rest_l, blend(arm_slouch_l, arm_good_l, correct_u), sit_u)
    pose[R_FORE] = blend(rest_rf, blend(fore_slouch_r, fore_good_r, correct_u), sit_u)
    pose[L_FORE] = blend(rest_lf, blend(fore_slouch_l, fore_good_l, correct_u), sit_u)

    spine_forward = 0.42 * slouch_in * (1.0 - correct_u) - 0.06 * correct_u
    head_x = 0.48 * slouch_in * (1.0 - correct_u) - 0.05 * correct_u

    return pose, {
        "hips_down": 0.42 * sit_u,
        "hips_lateral": 0.0,
        "hips_up": 0.0,
        "spine_forward": spine_forward,
        "head_x": head_x,
    }


def pose_waving(t: float, dur: float) -> tuple[dict, dict]:
    phase = 2.0 * math.pi * t / (dur / 3.0)  # three waves per clip
    enter = smooth(min(1.0, t / 0.35))
    exit_ = smooth(min(1.0, (dur - t) / 0.35))
    presence = enter * exit_
    swing = math.sin(phase)
    pose = idle_pose(t, dur, amp=0.3)
    ra, rf, la, _lf = _arms_down()
    pose[R_ARM] = mix(ra, v(-0.62 if MALE_STYLE else -0.55, 0.55, 0.18), presence)
    pose[R_FORE] = mix(rf, v(-0.25 + 0.32 * swing, 0.95, 0.15), presence)
    pose[L_ARM] = la
    head_tilt_z = 0.05 if MALE_STYLE else 0.15
    hip_sway = 0.002 if MALE_STYLE else 0.008
    return pose, {"hips_down": 0.0, "hips_lateral": hip_sway * swing * presence, "hips_up": 0.0, "head_x": -0.04 * presence, "head_z": head_tilt_z * presence + 0.03 * swing * presence}


POSE_FN = {
    "idle": pose_idle,
    "walking": pose_walking,
    "drinking": pose_drinking,
    "stretching": pose_stretching,
    "standing": pose_standing,
    "talking": pose_talking,
    "happy": pose_happy,
    "thinking": pose_thinking,
    "sitting": pose_sitting,
    "waving": pose_waving,
}


def apply_pose(pose: dict, extras: dict) -> None:
    reset_pose()
    set_finger_pose(grip=bool(extras.get("finger_grip")), relaxed=True)

    # Hips shift first; spine/limbs then follow.
    set_hips(
        down=float(extras.get("hips_down", 0.0)),
        lateral_left=float(extras.get("hips_lateral", 0.0)),
        up=float(extras.get("hips_up", 0.0)),
    )

    # Keep spine upright; slight counter-sway for life, or forward/upright for posture check.
    spine_sway = float(extras.get("hips_lateral", 0.0)) * -0.4
    spine_fwd = float(extras.get("spine_forward", 0.0))
    aim_app(SPINE, SPINE1, v(spine_sway * 0.3, 1.0, 0.02 + spine_fwd * 0.45))
    aim_app(SPINE1, SPINE2, v(spine_sway * 0.2, 1.0, 0.02 + spine_fwd * 0.35))
    aim_app(SPINE2, NECK, v(spine_sway * 0.1, 1.0, -0.01 + spine_fwd * 0.25))

    if R_LEG in pose:
        aim_app(R_LEG, R_SHIN, pose[R_LEG])
    if R_SHIN in pose:
        aim_app(R_SHIN, R_FOOT, pose[R_SHIN])
    if L_LEG in pose:
        aim_app(L_LEG, L_SHIN, pose[L_LEG])
    if L_SHIN in pose:
        aim_app(L_SHIN, L_FOOT, pose[L_SHIN])

    if extras.get("right_arm_ik_mouth"):
        head_world = (armature.matrix_world @ find(HEAD).matrix).translation
        head_pos = blender_to_app(head_world)
        mouth = head_pos + Vector((0.0, -0.05, 0.05))
        upper, fore = arm_directions_to_point(mouth, v(-0.25, -0.30, -0.12))
        aim_app(R_ARM, R_FORE, upper)
        aim_app(R_FORE, R_HAND, fore)
    else:
        aim_app(R_ARM, R_FORE, pose.get(R_ARM, ARMS_DOWN_RIGHT))
        aim_app(R_FORE, R_HAND, pose.get(R_FORE, ARMS_DOWN_RIGHT_FORE))
    aim_app(L_ARM, L_FORE, pose.get(L_ARM, ARMS_DOWN_LEFT))
    aim_app(L_FORE, L_HAND, pose.get(L_FORE, ARMS_DOWN_LEFT_FORE))

    head_x = float(extras.get("head_x", 0.0))
    head_z = float(extras.get("head_z", 0.0))
    head_yaw = float(extras.get("head_yaw", 0.0))
    if abs(head_x) > 1e-4 or abs(head_z) > 1e-4 or abs(head_yaw) > 1e-4:
        head_tilt(head_x, head_z, head_yaw)


# ----------------------------------------------------------------------------
# Motion-capture retarget (Tripo text-to-motion clips in scripts/blender/motions)
# ----------------------------------------------------------------------------
#
# The source skeleton is glTF-native (+x left, +y up, +z forward), which is the
# app frame used above, so its world positions are used as-is. Every target bone
# is aimed along the matching source bone direction, which keeps the pose
# independent of limb lengths and rest poses. Hands, head and hips additionally
# get a twist so palms, gaze and pelvis face the same way as the source.

MOTIONS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "motions")

# name -> (file, source start s, source end s, seconds blended back to the first frame)
MOTION_CLIPS = {
    "drinking": ("drink.glb", 0.0, 5.97, 1.5),
    "stretching": ("stretch.glb", 0.0, 7.0, 1.8),
    "standing": ("standup.glb", 0.0, 4.2, 0.0),
    "marching": ("standup.glb", 4.4, 7.97, 0.6),
    "sitting": ("posture.glb", 0.0, 5.97, 0.0),
    "thinking": ("eyebreak.glb", 0.0, 7.97, 0.6),
}

# Target chain (mixamo suffixes) aimed along a source pair.
RETARGET_CHAINS = [
    ("Spine", "Spine1", "Spine1", "Spine2"),
    ("Spine1", "Spine2", "Spine2", "Chest"),
    ("Spine2", "Neck", "Chest", "Neck1"),
    ("Neck", "Head", "Neck1", "Head"),
    ("LeftShoulder", "LeftArm", "LeftShoulder", "LeftArm"),
    ("LeftArm", "LeftForeArm", "LeftArm", "LeftForeArm"),
    ("LeftForeArm", "LeftHand", "LeftForeArm", "LeftHand"),
    ("RightShoulder", "RightArm", "RightShoulder", "RightArm"),
    ("RightArm", "RightForeArm", "RightArm", "RightForeArm"),
    ("RightForeArm", "RightHand", "RightForeArm", "RightHand"),
    ("LeftUpLeg", "LeftLeg", "LeftLeg", "LeftShin"),
    ("LeftLeg", "LeftFoot", "LeftShin", "LeftFoot"),
    ("LeftFoot", "LeftToeBase", "LeftFoot", "LeftToeBase"),
    ("RightUpLeg", "RightLeg", "RightLeg", "RightShin"),
    ("RightLeg", "RightFoot", "RightShin", "RightFoot"),
    ("RightFoot", "RightToeBase", "RightFoot", "RightToeBase"),
]

# Hands whose position (relative to the head) matters more than arm shape:
# the bottle must reach the mouth, palms must cover the eyes.
MOTION_HAND_IK = {"drinking": ("Right",), "thinking": ("Left", "Right")}

# Source clips to keep in the exported GLB (by action name).
KEEP_SOURCE_ACTIONS: set[str] = set()

_motion_cache: dict = {}


def _rotate_about_left(vec: Vector, angle: float) -> Vector:
    """Pitch an app-frame vector forward (positive angle tips +y toward +z)."""
    return Quaternion(Vector((1.0, 0.0, 0.0)), angle) @ vec


def tweak_posture(frame: dict, t: float) -> dict:
    """Exaggerate the source's mild slouch, then sit tall with knees hip-width."""
    if t < 0.3:
        w = 0.0
    elif t < 1.2:
        w = smooth((t - 0.3) / 0.9)
    elif t < 2.8:
        w = 1.0
    else:
        w = 1.0 - smooth((t - 2.8) / 1.2)
    upright = smooth((t - 2.8) / 1.2) * 0.06
    out = dict(frame)
    for key, deg in ((("Spine1", "Spine2"), 14), (("Spine2", "Chest"), 22), (("Chest", "Neck1"), 26), (("Neck1", "Head"), 30)):
        if key not in frame:
            continue
        out[key] = _rotate_about_left(frame[key], math.radians(deg) * w - upright)
    for key in ("head_up", "head_fwd"):
        out[key] = _rotate_about_left(frame[key], math.radians(24) * w)
    for side in ("Left", "Right"):
        out[(side + "Shoulder", side + "Arm")] = _rotate_about_left(frame[(side + "Shoulder", side + "Arm")], math.radians(20) * w)
    # Knees and feet closer together for slim rigs, natural hip-width stance for male rigs.
    knee_scale = 0.90 if MALE_STYLE else 0.35
    for key in (("LeftLeg", "LeftShin"), ("RightLeg", "RightShin"), ("LeftShin", "LeftFoot"), ("RightShin", "RightFoot")):
        d = Vector(frame[key])
        d.x *= knee_scale
        out[key] = d.normalized()
    return out


def tweak_drinking(frame: dict, t: float) -> dict:
    """The mocap chugs with the head thrown ~60 deg back; keep it to a calm sip."""
    out = dict(frame)
    keep_head = 0.25 if MALE_STYLE else 0.45
    for key, neutral, keep in (
        ("head_up", Vector((0.0, 1.0, 0.0)), keep_head),
        ("head_fwd", Vector((0.0, 0.0, 1.0)), keep_head),
        (("Neck1", "Head"), Vector((0.0, 1.0, 0.0)), 0.45 if MALE_STYLE else 0.6),
        (("Chest", "Neck1"), Vector((0.0, 1.0, 0.0)), 0.55 if MALE_STYLE else 0.7),
    ):
        out[key] = neutral.lerp(Vector(frame[key]), keep).normalized()
    return out


# Source time for each clip time, where a clip re-times its motion.
def _stretch_time(t: float) -> float:
    # Reach up (source 0-2.2 s), then hold the overhead reach while the torso
    # bends side to side; the loop blend lowers the arms through the sides.
    return min(t, 2.2)


MOTION_TIMEMAP = {"stretching": _stretch_time}


def tweak_stretching(frame: dict, t: float) -> dict:
    """Side bend left then right while the arms stay overhead."""
    left = smooth((t - 2.2) / 0.8) - smooth((t - 3.4) / 0.6)
    right = smooth((t - 4.0) / 0.8) - smooth((t - 5.2) / 0.6)
    angle = math.radians(24.0) * (right - left)
    if abs(angle) < 1e-4:
        return frame
    out = dict(frame)
    share = {
        ("Spine1", "Spine2"): 0.3,
        ("Spine2", "Chest"): 0.6,
        ("Chest", "Neck1"): 0.9,
    }
    full = Quaternion(Vector((0.0, 0.0, 1.0)), angle)
    for key, value in frame.items():
        if key in share:
            out[key] = Quaternion(Vector((0.0, 0.0, 1.0)), angle * share[key]) @ Vector(value)
        elif key == "hips_offset" or str(key).endswith("_rel") or key in ("hips_up", "hips_left"):
            continue
        elif isinstance(key, tuple) and ("Leg" in key[0] or "Shin" in key[0] or "Foot" in key[0]):
            continue
        else:
            out[key] = full @ Vector(value)
    return out


MOTION_TWEAKS = {"sitting": tweak_posture, "drinking": tweak_drinking, "stretching": tweak_stretching}


def _vsub(a, b):
    return Vector((a[0] - b[0], a[1] - b[1], a[2] - b[2]))


def load_motion(file: str):
    if file not in _motion_cache:
        from motion_source import Motion, q_rotate

        m = Motion(os.path.join(MOTIONS_DIR, file))
        # Local "up"/"forward" of the source head, taken from its rest pose.
        rest = {}
        for i in m.order:
            p = m.parent[i]
            if p < 0:
                rest[i] = m.rest_r[i]
            else:
                from motion_source import q_mul

                rest[i] = q_mul(rest[p], m.rest_r[i])
        head_rest = rest[m.index["Head"]]
        inv = (head_rest[0], -head_rest[1], -head_rest[2], -head_rest[3])
        m.head_up_local = q_rotate(inv, (0.0, 1.0, 0.0))
        m.head_fwd_local = q_rotate(inv, (0.0, 0.0, 1.0))
        w0 = m.world(0.0)
        m.leg_len = _vsub(w0["LeftLeg"][0], w0["LeftShin"][0]).length + _vsub(w0["LeftShin"][0], w0["LeftFoot"][0]).length
        # Standing hip height above the ankles: hip joint offset + straight leg.
        hip_drop = w0["Hips"][0][1] - (w0["LeftLeg"][0][1] + w0["RightLeg"][0][1]) / 2.0
        m.standing_hips = hip_drop + m.leg_len
        _motion_cache[file] = m
    return _motion_cache[file]


def motion_frame(m, t: float) -> dict:
    """Directions (app frame) for every retargeted bone, plus hips offset/up/left."""
    from motion_source import q_rotate

    w = m.world(t)
    pos = {k: v[0] for k, v in w.items()}
    out = {}
    for _tb, _tc, sa, sb in RETARGET_CHAINS:
        out[(sa, sb)] = _vsub(pos[sb], pos[sa]).normalized()
    head_rot = w["Head"][1]
    out["head_up"] = Vector(q_rotate(head_rot, m.head_up_local))
    out["head_fwd"] = Vector(q_rotate(head_rot, m.head_fwd_local))
    out["hips_up"] = _vsub(pos["Spine1"], pos["Hips"]).normalized()
    out["hips_left"] = _vsub(pos["LeftLeg"], pos["RightLeg"]).normalized()
    for side in ("Left", "Right"):
        out[side + "_hand_rel"] = _vsub(pos[side + "Hand"], pos["Head"]) * (1.0 / m.leg_len)
        out[side + "_mid"] = _vsub(pos[side + "HandMiddleEnd"], pos[side + "Hand"]).normalized()
        out[side + "_thumb"] = _vsub(pos[side + "HandThumbEnd"], pos[side + "Hand"]).normalized()
    # Hips relative to the point between the ankles, minus the standing height:
    # zero when standing tall, negative y when seated, so feet stay planted.
    ankles = (Vector(pos["LeftFoot"]) + Vector(pos["RightFoot"])) * 0.5
    rel = Vector(pos["Hips"]) - ankles
    rel.y -= m.standing_hips
    out["hips_offset"] = rel * (1.0 / m.leg_len)
    return out


def mix_frames(a: dict, b: dict, u: float) -> dict:
    if u <= 0.0:
        return a
    out = {}
    for k, va in a.items():
        vb = b[k]
        mixed = va.lerp(vb, u)
        out[k] = mixed if (k == "hips_offset" or str(k).endswith("_rel")) else (mixed.normalized() if mixed.length > 1e-6 else vb)
    return out


def twist_to(bone_name: str, axis_app, current_world: Vector, target_app) -> None:
    """Rotate `bone` about `axis_app` so `current_world` lines up with `target_app` in that plane."""
    pb = find(bone_name)
    axis = app_to_blender(normalized(axis_app))
    target = app_to_blender(normalized(target_app))
    cur = current_world - axis * current_world.dot(axis)
    tgt = target - axis * target.dot(axis)
    if cur.length < 1e-6 or tgt.length < 1e-6:
        return
    cur.normalize()
    tgt.normalize()
    angle = math.atan2(axis.dot(cur.cross(tgt)), cur.dot(tgt))
    q_world = (armature.matrix_world @ pb.matrix).to_quaternion()
    delta = Quaternion(axis, angle)
    pb.rotation_quaternion = pb.rotation_quaternion @ (q_world.inverted() @ delta @ q_world)
    bpy.context.view_layer.update()


def world_head(suffix: str) -> Vector:
    return (armature.matrix_world @ find(suffix).matrix).translation.copy()


_rest_cache: dict = {}


def target_rest() -> dict:
    """Rest-pose measurements of the target rig (cached per armature)."""
    key = armature.name + str(id(armature.data))
    if key not in _rest_cache:
        reset_pose()
        hips = world_head(HIPS)
        leg = (world_head("LeftUpLeg") - world_head("LeftLeg")).length + (world_head("LeftLeg") - world_head("LeftFoot")).length
        ankles = (world_head("LeftFoot") + world_head("RightFoot")) * 0.5
        hip_drop = hips.z - (world_head("LeftUpLeg").z + world_head("RightUpLeg").z) / 2.0
        # Standing reference: hips straight above the ankles at full leg length.
        hips = Vector((ankles.x, ankles.y, ankles.z + hip_drop + leg))
        # Local forward of the head bone at rest (character faces Blender -Y).
        head = find(HEAD)
        q = (armature.matrix_world @ head.matrix).to_quaternion()
        _rest_cache[key] = {
            "hips": hips,
            "leg_len": leg,
            "head_fwd_local": q.inverted() @ (FACING @ Vector((0.0, -1.0, 0.0))),
            "head_world_rot": q.copy(),
        }
    return _rest_cache[key]


def hand_ik(side: str, target_world: Vector) -> None:
    """Two-bone IK of `side` arm to a world point, keeping the current elbow side."""
    arm, fore, hand = side + "Arm", side + "ForeArm", side + "Hand"
    s_w, e_w, h_w = world_head(arm), world_head(fore), world_head(hand)
    shoulder = blender_to_app(s_w)
    elbow = blender_to_app(e_w)
    target = blender_to_app(target_world)
    upper, lower = two_link_ik(shoulder, target, (e_w - s_w).length, (h_w - e_w).length, elbow + (elbow - shoulder) * 0.2)
    aim_app(arm, fore, upper)
    aim_app(fore, hand, lower)


def orient_hand(frame: dict, side: str) -> None:
    hand = side + "Hand"
    if find_optional(hand + "Middle1") is None:
        return
    aim_app(hand, hand + "Middle1", frame[side + "_mid"])
    thumb = find_optional(hand + "Thumb4") or find_optional(hand + "Thumb3") or find_optional(hand + "Thumb2")
    if thumb is None:
        return
    # Match the palm normal (middle x thumb) rather than the thumb itself.
    cur_mid = world_head(hand + "Middle1") - world_head(hand)
    cur_thumb = (armature.matrix_world @ thumb.matrix).translation - world_head(hand)
    src_normal = frame[side + "_mid"].cross(frame[side + "_thumb"])
    twist_to(hand, frame[side + "_mid"], cur_mid.cross(cur_thumb), src_normal)


def apply_motion(frame: dict, grip: bool = False, ik_hands=(), mouth_hand: str | None = None) -> None:
    rest = target_rest()
    reset_pose()
    set_finger_pose(grip=grip, relaxed=True)

    # Hips: place in world, then orient pelvis (up = toward spine, twist by leg line).
    hips = find(HIPS)
    offset = app_to_blender(frame["hips_offset"]) * rest["leg_len"]
    world_target = rest["hips"] + offset
    arm_space = armature.matrix_world.inverted() @ world_target
    m = hips.matrix.copy()
    m.translation = arm_space
    hips.matrix = m
    bpy.context.view_layer.update()
    aim_app(HIPS, SPINE, frame["hips_up"])
    twist_to(HIPS, frame["hips_up"], world_head("LeftUpLeg") - world_head("RightUpLeg"), frame["hips_left"])

    for tb, tc, sa, sb in RETARGET_CHAINS:
        if find_optional(tb) is None or find_optional(tc) is None:
            continue
        aim_app(tb, tc, frame[(sa, sb)])
        if tb in ("LeftForeArm", "RightForeArm"):
            orient_hand(frame, "Left" if tb.startswith("Left") else "Right")

    # Head: apply the source head's rotation away from upright to this rig's own
    # rest head orientation (head bones are tilted differently per rig).
    head = find(HEAD)
    up = Vector(frame["head_up"]).normalized()
    fwd = Vector(frame["head_fwd"])
    fwd = (fwd - up * fwd.dot(up)).normalized()
    left = up.cross(fwd)
    basis = [app_to_blender(left), app_to_blender(up), app_to_blender(fwd)]
    rest_basis = [app_to_blender(Vector((1.0, 0.0, 0.0))), app_to_blender(Vector((0.0, 1.0, 0.0))), app_to_blender(Vector((0.0, 0.0, 1.0)))]
    from mathutils import Matrix

    m_now = Matrix((basis[0], basis[1], basis[2])).transposed()
    m_rest = Matrix((rest_basis[0], rest_basis[1], rest_basis[2])).transposed()
    delta = (m_now @ m_rest.inverted()).to_quaternion()
    world_q = delta @ rest["head_world_rot"]
    head_world = armature.matrix_world @ head.matrix
    loc, _rot, scl = head_world.decompose()
    head.matrix = armature.matrix_world.inverted() @ Matrix.LocRotScale(loc, world_q, scl)
    bpy.context.view_layer.update()

    for side in ik_hands:
        target = world_head(HEAD) + app_to_blender(frame[side + "_hand_rel"]) * rest["leg_len"]
        if mouth_hand == side:
            # Mocap proportions put the fist at the brow; pull it to just in front
            # of the mouth as it nears the face so the bottle meets the lips.
            if find_optional("HeadTop_End") is not None:
                head_len = (world_head("HeadTop_End") - world_head(HEAD)).length
            else:
                head_len = 0.25 * rest["leg_len"]
            up = app_to_blender(frame["head_up"]).normalized()
            fwd = app_to_blender(frame["head_fwd"]).normalized()
            mouth = world_head(HEAD) + up * (0.05 * head_len) + fwd * (0.62 * head_len)
            near = 1.0 - smooth((frame[side + "_hand_rel"].length - 0.22) / 0.25)
            target = target.lerp(mouth - up * (0.1 * head_len), near)
        hand_ik(side, target)
        orient_hand(frame, side)


def make_motion_clip(name: str) -> float:
    file, start, end, loop_blend = MOTION_CLIPS[name]
    m = load_motion(file)
    end = min(end, m.duration)
    duration = end - start
    first = motion_frame(m, start)
    frames = max(2, int(round(duration * FPS)))
    remap = MOTION_TIMEMAP.get(name, lambda x: x)
    for i in range(frames + 1):
        t = min(i / FPS, duration)
        frame = motion_frame(m, start + remap(t))
        if loop_blend > 0.0:
            frame = mix_frames(frame, first, smooth((t - (duration - loop_blend)) / loop_blend))
        if name in MOTION_TWEAKS:
            frame = MOTION_TWEAKS[name](frame, t)
        apply_motion(frame, grip=(name == "drinking"), ik_hands=MOTION_HAND_IK.get(name, ()), mouth_hand="Right" if name == "drinking" else None)
        insert_frame(i + 1)
    return duration


def insert_frame(frame: int) -> None:
    hips = find(HIPS)
    for pb in armature.pose.bones:
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        if pb == hips:
            pb.keyframe_insert(data_path="location", frame=frame)


# ----------------------------------------------------------------------------
# Drinking with a real pick-up: the right hand reaches for a bottle standing on
# a side table, closes its fingers round it, brings the cap to the lips, puts it
# back and lets go. The app keeps the bottle on the table outside the hold window
# and in the fist inside it, so these times and offsets are mirrored in
# GltfCharacter.tsx (DRINK_ATTACH / DRINK_RELEASE / bottle geometry).
# ----------------------------------------------------------------------------

DRINK_DURATION = 7.0
DRINK_ATTACH = 1.45
DRINK_RELEASE = 5.45
FIST_TO_CAP = 0.133  # app metres from fist centre to cap tip (0.02 fist->origin + 0.113 origin->cap)
FIST_TO_ORIGIN = 0.02
BOTTLE_RADIUS = 0.031
FIST_ALONG = 0.7  # fist centre: this far from wrist to middle knuckle...
PALM_OFFSET = 0.42  # ...then this many hand lengths off the palm, so the bottle rests against it
_wrap: dict = {}  # finger bone -> closed-on-bottle angle, solved once per rig
_curl_sign: dict = {}  # finger -> +1/-1: which direction closes it toward the palm
_curl_axis: dict = {}  # finger -> local rotation axis (X or Z depending on bone roll)
KNUCKLE = "RightHandMiddle1"  # wrist->knuckle reference; mitten hands only have Index
_palm_local = Vector((0.0, 0.0, 1.0))  # palm normal in hand-bone space (mitten hands)
APP_HEIGHT = 1.78  # the app scales every avatar to this height


def model_height() -> float:
    zs = []
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            zs += [(obj.matrix_world @ Vector(c)).z for c in obj.bound_box]
    return (max(zs) - min(zs)) if zs else APP_HEIGHT


def _app_axes():
    return app_to_blender((0.0, 1.0, 0.0)), app_to_blender((0.0, 0.0, 1.0)), app_to_blender((1.0, 0.0, 0.0))


def mouth_in_head_space() -> Vector | None:
    """Lip point in the head bone's bind space, found from the head-weighted face vertices."""
    head_bone = find(HEAD, pose=False)
    bind = armature.matrix_world @ head_bone.matrix_local
    pts = []
    for obj in bpy.data.objects:
        if obj.type != "MESH" or head_bone.name not in obj.vertex_groups:
            continue
        gi = obj.vertex_groups[head_bone.name].index
        for vert in obj.data.vertices:
            for g in vert.groups:
                if g.group == gi and g.weight >= 0.5:
                    pts.append(blender_to_app(obj.matrix_world @ vert.co))
                    break
    if len(pts) < 50:
        return None
    hc = blender_to_app(bind.translation)
    ys = [p.y for p in pts]
    size = max(ys) - min(ys)
    max_z = max(p.z for p in pts)
    strip = [p for p in pts if abs(p.x - hc.x) < 0.12 * size]
    front = [p for p in strip if p.z > hc.z + 0.35 * (max_z - hc.z)]
    chin = min(p.y for p in front)
    lower = [p for p in strip if chin <= p.y <= chin + 0.45 * (max(ys) - chin)]
    nose = max(lower, key=lambda p: p.z)
    mouth_y = chin + 0.55 * (nose.y - chin)
    band = [p for p in strip if abs(p.y - mouth_y) < 0.04 * (nose.y - chin) + 0.002]
    if not band:  # masks/helmets leave gaps: take the face vertices nearest that height
        band = sorted((p for p in strip if p.z > hc.z), key=lambda p: abs(p.y - mouth_y))[:20]
    mouth = Vector((hc.x, mouth_y, max(p.z for p in band)))
    print(f"[drink] chin {chin:.3f} nose {nose.y:.3f}/{nose.z:.3f} mouth {mouth_y:.3f}/{mouth.z:.3f} head {hc.y:.3f}")
    return bind.inverted() @ app_to_blender(mouth)


def set_hand_curl(side: str, g: float) -> None:
    """g: -1 fingers spread open, 0 relaxed, 1 closed round the bottle."""
    prefix = side + "Hand"
    for name, axis, relaxed, opened, factor in _finger_joints(prefix):
        pb = find_optional(name)
        if pb is None:
            continue
        finger = _finger_of(name)
        use_ax = _curl_axis.get(finger, axis) if "Thumb" not in name else axis
        closed = _wrap.get(name, relaxed + (1.37 if "Thumb" not in name else 0.73) * factor)
        angle = relaxed + (closed - relaxed) * g if g >= 0 else relaxed + (relaxed - opened) * g
        pb.rotation_quaternion = Quaternion(use_ax, angle * _curl_sign.get(finger, 1.0))
    bpy.context.view_layer.update()


def _finger_of(name: str) -> str:
    return name.rstrip("0123456789")


def _finger_joints(prefix: str):
    """(bone, curl axis, relaxed angle, spread-open angle, share of a full curl) per finger joint."""
    out = []
    for finger in ("Index", "Middle", "Ring", "Pinky"):
        for suffix, factor in (("1", 0.60), ("2", 0.72), ("3", 0.58), ("4", 0.30)):
            out.append((prefix + finger + suffix, Vector((1.0, 0.0, 0.0)), 0.18 * factor, -0.12 * factor, factor))
    thumb_axis = Vector((0.45, 0.0, 0.89)).normalized()
    out.append((prefix + "Thumb1", thumb_axis, 0.12 * 0.65, 0.0, 0.65))
    for suffix, factor in (("2", 0.55), ("3", 0.45), ("4", 0.20)):
        out.append((prefix + "Thumb" + suffix, Vector((1.0, 0.0, 0.0)), 0.12 * factor, 0.0, factor))
    return out


def solve_wrap(origin: Vector, axis: Vector, radius: float, palm: Vector) -> None:
    """Close each right-hand finger joint, base to tip, until the finger meets the bottle surface."""
    _wrap.clear()
    _curl_sign.clear()
    _curl_axis.clear()
    axis = axis.normalized()

    def dist(p: Vector) -> float:
        v_ = p - origin
        return (v_ - axis * v_.dot(axis)).length

    def tip_of(name: str) -> Vector:
        pb = find(name)
        kids = pb.children
        if kids:
            return (armature.matrix_world @ kids[0].matrix).translation
        return (armature.matrix_world @ pb.matrix) @ Vector((0.0, pb.bone.length, 0.0))

    joints = _finger_joints("RightHand")
    for name, axis_l, relaxed, _opened, factor in joints:
        pb = find_optional(name)
        if pb is None:
            continue
        pb.rotation_quaternion = Quaternion(axis_l, 0.0)
    bpy.context.view_layer.update()
    # Find which local axis (+X/+Z) and sign (+1/-1) bends each finger furthest into the palm.
    for name, axis_l, _relaxed, _opened, _factor in joints:
        if not name.endswith("1") or find_optional(name) is None:
            continue
        pb = find(name)
        before = tip_of(name)
        candidates = (
            [(axis_l, 1.0), (axis_l, -1.0)]
            if "Thumb" in name
            else [(Vector((1.0, 0.0, 0.0)), 1.0), (Vector((1.0, 0.0, 0.0)), -1.0), (Vector((0.0, 0.0, 1.0)), 1.0), (Vector((0.0, 0.0, 1.0)), -1.0)]
        )
        best_ax, best_s, best_dot = axis_l, 1.0, -1e9
        for cand_ax, cand_s in candidates:
            pb.rotation_quaternion = Quaternion(cand_ax, 0.4 * cand_s)
            bpy.context.view_layer.update()
            dot = (tip_of(name) - before).dot(palm)
            if dot > best_dot:
                best_dot, best_ax, best_s = dot, cand_ax, cand_s
        pb.rotation_quaternion = Quaternion(axis_l, 0.0)
        bpy.context.view_layer.update()
        finger = _finger_of(name)
        _curl_axis[finger] = best_ax
        _curl_sign[finger] = best_s
    print("[drink] curl axis/sign " + ", ".join(f"{k[9:]}={'Z' if _curl_axis[k].z > 0.5 and _curl_axis[k].x < 0.1 else 'X'}{_curl_sign[k]:+.0f}" for k in _curl_sign))
    for name, axis_l, relaxed, _opened, factor in joints:
        pb = find_optional(name)
        if pb is None:
            continue
        finger = _finger_of(name)
        use_ax = _curl_axis.get(finger, axis_l) if "Thumb" not in name else axis_l
        pb.rotation_quaternion = Quaternion(use_ax, relaxed * _curl_sign.get(finger, 1.0))
    bpy.context.view_layer.update()
    for name, axis_l, relaxed, _opened, factor in joints:
        pb = find_optional(name)
        if pb is None:
            continue
        finger = _finger_of(name)
        use_ax = _curl_axis.get(finger, axis_l) if "Thumb" not in name else axis_l
        sign = _curl_sign.get(finger, 1.0)
        seg = (tip_of(name) - (armature.matrix_world @ pb.matrix).translation).length
        thickness = 0.35 * seg if "Thumb" not in name else 0.4 * seg
        limit = 1.75 * (factor / 0.72) if "Thumb" not in name else 1.0
        angle = relaxed
        while angle < limit:
            pb.rotation_quaternion = Quaternion(use_ax, (angle + 0.03) * sign)
            bpy.context.view_layer.update()
            if dist(tip_of(name)) < radius + thickness:
                break
            angle += 0.03
        pb.rotation_quaternion = Quaternion(use_ax, angle * sign)
        bpy.context.view_layer.update()
        _wrap[name] = angle
    print("[drink] wrap " + ", ".join(f"{n[9:]}={a:.2f}" for n, a in _wrap.items() if n.endswith("1") or n.endswith("2")))


def _frame_quat(d: Vector, a: Vector) -> Quaternion:
    from mathutils import Matrix
    d = d.normalized()
    a = (a - d * a.dot(d)).normalized()
    return Matrix((d, a, d.cross(a))).transposed().to_quaternion()


def _frame_axes(q: Quaternion):
    m = q.to_matrix()
    return m.col[0].copy(), m.col[1].copy()


def set_hand_frame(d: Vector, a: Vector) -> None:
    """Point wrist->middle knuckle along d and the index->pinky knuckle line along a."""
    aim_world(R_HAND, KNUCKLE, d)
    pb = find(R_HAND)
    if find_optional("RightHandPinky1") is not None:
        knuckles = world_head("RightHandIndex1") - world_head("RightHandPinky1")
    else:
        # Mitten hand: the thumb side is d x palm.
        palm_now = (armature.matrix_world @ pb.matrix).to_quaternion() @ _palm_local
        knuckles = d.normalized().cross(palm_now)
    axis = d.normalized()
    cur = knuckles - axis * knuckles.dot(axis)
    tgt = a - axis * a.dot(axis)
    if cur.length < 1e-6 or tgt.length < 1e-6:
        return
    cur.normalize()
    tgt.normalize()
    angle = math.atan2(axis.dot(cur.cross(tgt)), cur.dot(tgt))
    q_world = (armature.matrix_world @ pb.matrix).to_quaternion()
    pb.rotation_quaternion = pb.rotation_quaternion @ (q_world.inverted() @ Quaternion(axis, angle) @ q_world)
    bpy.context.view_layer.update()


def right_arm_ik(target: Vector, pole: Vector) -> None:
    s_w, e_w, h_w = world_head(R_ARM), world_head(R_FORE), world_head(R_HAND)
    upper, lower = two_link_ik(blender_to_app(s_w), blender_to_app(target), (e_w - s_w).length, (h_w - e_w).length, blender_to_app(pole))
    aim_app(R_ARM, R_FORE, upper)
    aim_app(R_FORE, R_HAND, lower)


def _hermite(keys, t: float) -> Vector:
    """Smooth path through (time, point) keys with matched velocities."""
    if t <= keys[0][0]:
        return keys[0][1].copy()
    if t >= keys[-1][0]:
        return keys[-1][1].copy()
    i = max(j for j in range(len(keys) - 1) if keys[j][0] <= t)
    (t0, p0), (t1, p1) = keys[i], keys[i + 1]

    def tangent(j):
        if j == 0 or j == len(keys) - 1:
            return Vector((0.0, 0.0, 0.0))
        (ta, pa), (tb, pb_) = keys[j - 1], keys[j + 1]
        if (p1 - p0).length < 1e-6:
            return Vector((0.0, 0.0, 0.0))
        return (pb_ - pa) / max(tb - ta, 1e-6)

    m0, m1, h = tangent(i), tangent(i + 1), t1 - t0
    if (p1 - p0).length < 1e-6:
        m0 = m1 = Vector((0.0, 0.0, 0.0))
    u = (t - t0) / h
    h00, h10, h01, h11 = 2 * u**3 - 3 * u**2 + 1, u**3 - 2 * u**2 + u, -2 * u**3 + 3 * u**2, u**3 - u**2
    return p0 * h00 + m0 * (h10 * h) + p1 * h01 + m1 * (h11 * h)


def _stepped(keys, t: float, lerp):
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, a), (t1, b) in zip(keys, keys[1:]):
        if t <= t1:
            return lerp(a, b, smooth((t - t0) / max(t1 - t0, 1e-6)))
    return keys[-1][1]


def _drink_source_time(t: float) -> float:
    """Body motion from the drink capture: still while reaching, lift/sip in sync with the hand."""
    if t < 1.6:
        return 0.6
    if t < 2.55:
        return 0.8 + (t - 1.6) / 0.95 * 1.0
    if t < 4.2:
        return 1.8 + (t - 2.55) / 1.65 * 1.6
    if t < 5.15:
        return 1.8 - (t - 4.2) / 0.95 * 1.0
    return 0.6


def _drink_grip(t: float) -> float:
    for t0, t1, a, b in ((0.0, 0.7, 0, 0), (0.7, 1.2, 0, -1), (1.2, 1.3, -1, -1), (1.3, 1.6, -1, 1), (1.6, 5.3, 1, 1),
                         (5.3, 5.6, 1, -1), (5.6, 6.3, -1, 0), (6.3, 99.0, 0, 0)):
        if t0 <= t < t1:
            return a + (b - a) * smooth((t - t0) / (t1 - t0))
    return 0.0


def make_drink_pickup_clip() -> float:
    m = load_motion("drink.glb")
    s = model_height() / APP_HEIGHT  # Blender metres per app metre
    mouth_local = mouth_in_head_space()
    reset_pose()
    global KNUCKLE, _palm_local
    KNUCKLE = "RightHandMiddle1" if find_optional("RightHandMiddle1") is not None else "RightHandIndex1"
    # Mixamo T-pose rest: palms face down. Keep that palm normal in hand-bone space.
    rest_hand_q = (armature.matrix_world @ find(R_HAND).matrix).to_quaternion()
    _palm_local = rest_hand_q.inverted() @ Vector((0.0, 0.0, -1.0))
    print(f"[drink] knuckle {KNUCKLE}, rest hand dir {tuple(round(c, 2) for c in (world_head(KNUCKLE) - world_head(R_HAND)).normalized())}")
    mid_len = (world_head(KNUCKLE) - world_head(R_HAND)).length
    _wrap.clear()
    frames = int(round(DRINK_DURATION * FPS))
    up, fwd, left = _app_axes()
    down, back, right = -up, -fwd, -left

    def sip_frame(tilt: float):
        a = (-fwd * math.cos(tilt) - up * math.sin(tilt) + left * 0.3).normalized()
        d = (up + fwd * 0.15 + right * 0.25).normalized()
        return _frame_quat(d, a)

    q_hang = _frame_quat((down + fwd * 0.1 + left * 0.05).normalized(), fwd)
    q_grab = _frame_quat((fwd + left * 0.35).normalized(), up)
    q_sip_touch, q_sip = sip_frame(math.radians(12)), sip_frame(math.radians(38))
    q_carry = q_grab.slerp(q_sip_touch, 0.5)

    for i in range(frames + 1):
        t = min(i / FPS, DRINK_DURATION)
        frame = tweak_drinking(motion_frame(m, _drink_source_time(t)), t)
        apply_motion(frame, grip=False)

        shoulder = world_head(R_ARM)
        arm_len = (world_head(R_FORE) - shoulder).length + (world_head(R_HAND) - world_head(R_FORE)).length
        head_m = armature.matrix_world @ find(HEAD).matrix
        lips = head_m @ mouth_local if mouth_local is not None else world_head(HEAD) + fwd * 0.1 * s

        def palm_dir(q):
            d, a = _frame_axes(q)
            return a.cross(d).normalized()

        def fist(q, wrist):
            d, _a = _frame_axes(q)
            return wrist + d * (FIST_ALONG * mid_len) + palm_dir(q) * (PALM_OFFSET * mid_len)

        def at_lips(q):
            _d, a = _frame_axes(q)
            return lips + a * (0.004 * s) - a * (FIST_TO_CAP * s)

        hang = fist(q_hang, shoulder + (down + fwd * 0.06 + right * 0.10).normalized() * (0.96 * arm_len))
        grab = fist(q_grab, shoulder + (down * 0.80 + fwd * 0.45 + right * 0.15).normalized() * (0.90 * arm_len))
        pre = grab - _frame_axes(q_grab)[0] * (0.08 * s) + up * (0.03 * s)
        touch, sip = at_lips(q_sip_touch), at_lips(q_sip)
        carry = grab.lerp(touch, 0.5) + fwd * (0.06 * s)

        keys = [(0.0, hang), (0.45, hang), (1.05, pre), (1.3, grab), (1.6, grab), (2.05, carry), (2.55, touch), (2.95, sip),
                (3.9, sip), (4.25, touch), (4.7, carry), (5.15, grab + up * (0.012 * s)), (5.3, grab), (5.6, grab),
                (5.95, pre), (6.5, hang), (DRINK_DURATION, hang)]
        quats = [(0.0, q_hang), (0.45, q_hang), (1.05, q_grab), (1.6, q_grab), (2.05, q_carry), (2.55, q_sip_touch),
                 (2.95, q_sip), (3.9, q_sip), (4.25, q_sip_touch), (4.7, q_carry), (5.15, q_grab), (5.95, q_grab),
                 (6.5, q_hang), (DRINK_DURATION, q_hang)]
        pole_back = shoulder + (down * 0.3 + back * 0.3 + right * 0.25) * arm_len
        pole_out = shoulder + (down * 0.6 + right * 0.5 + fwd * 0.1) * arm_len
        poles = [(0.0, pole_back), (1.6, pole_back), (2.55, pole_out), (4.25, pole_out), (5.15, pole_back), (DRINK_DURATION, pole_back)]

        f = _hermite(keys, t)
        q = _stepped(quats, t, lambda a, b, u: a.slerp(b, u))
        d, a = _frame_axes(q)
        pole = _stepped(poles, t, lambda a_, b_, u: a_.lerp(b_, u))
        right_arm_ik(f - d * (FIST_ALONG * mid_len) - a.cross(d).normalized() * (PALM_OFFSET * mid_len), pole)
        set_hand_frame(d, a)
        if not _wrap:
            solve_wrap(f + a * (FIST_TO_ORIGIN * s), a, BOTTLE_RADIUS * s, a.cross(d).normalized())
        set_hand_curl("Right", _drink_grip(t))
        insert_frame(i + 1)
    return DRINK_DURATION


def make_clip(name: str, duration: float) -> None:
    action = bpy.data.actions.new(name)
    if armature.animation_data is None:
        armature.animation_data_create()
    armature.animation_data.action = action
    # Blender 4.4+ stores animation in layers/slots; keyframe_insert handles it,
    # but make sure an explicit slot is active when available.
    try:
        if action.slots:
            armature.animation_data.action_slot = action.slots[0]
    except Exception:
        pass

    if name == "drinking" and find_optional("RightHandIndex1"):
        action.name = "drinking_pickup"
        real = make_drink_pickup_clip()
        print(f"[blender] authored drinking_pickup: {real:.2f}s")
        return

    if name in MOTION_CLIPS and os.path.exists(os.path.join(MOTIONS_DIR, MOTION_CLIPS[name][0])):
        real = make_motion_clip(name)
        print(f"[blender] retargeted {name}: {real:.2f}s from {MOTION_CLIPS[name][0]}")
        return

    fn = POSE_FN[name]
    frames = max(2, int(round(duration * FPS)))
    for i in range(frames + 1):
        t = i / FPS
        # Close loops for cyclic clips: sample t=dur instead of t=0 at the end.
        sample_t = t if i < frames else duration
        pose, extras = fn(min(sample_t, duration - 1e-6), duration)
        apply_pose(pose, extras)
        insert_frame(i + 1)

    print(f"[blender] authored {name}: {frames} frames")


def main() -> None:
    global armature

    if not os.path.exists(SOURCE_PATH):
        raise FileNotFoundError(SOURCE_PATH)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Set the frame rate before import so kept source clips keep their timing.
    bpy.context.scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=SOURCE_PATH)

    armature = next(obj for obj in bpy.data.objects if obj.type == "ARMATURE")
    armature.name = "jojo-desktop-mateRig"

    # Drop imported sample animations + NLA; we author our own clips.
    for obj in bpy.data.objects:
        if obj.animation_data:
            obj.animation_data.action = None
            for track in list(obj.animation_data.nla_tracks):
                obj.animation_data.nla_tracks.remove(track)
    global HIPS_BASE_LOCATION
    HIPS_BASE_LOCATION = Vector((0.0, 0.0, 0.0))
    reset_pose()
    rest_ankle = (armature.matrix_world @ find("LeftFoot").matrix).translation.z if find_optional("LeftFoot") else 0.0
    if rest_ankle < 0.0 and bpy.data.actions:
        # Feet below the floor at rest: borrow the standing offset from the source idle.
        armature.animation_data_create()
        armature.animation_data.action = bpy.data.actions[0]
        try:
            if bpy.data.actions[0].slots:
                armature.animation_data.action_slot = bpy.data.actions[0].slots[0]
        except Exception:
            pass
        bpy.context.scene.frame_set(1)
        HIPS_BASE_LOCATION = find(HIPS).location.copy()
        armature.animation_data.action = None
        reset_pose()
        print(f"[blender] rig rest is not grounded; hips base location {tuple(round(c, 3) for c in HIPS_BASE_LOCATION)}")

    authored = {name for name, _ in CLIPS}
    for action in list(bpy.data.actions):
        # Optionally keep the source's own mocap clips (e.g. Xbot's walk/agree).
        if action.name in KEEP_SOURCE_ACTIONS and action.name not in authored:
            action.use_fake_user = True
            continue
        bpy.data.actions.remove(action)

    bpy.context.scene.render.fps = FPS
    global FACING
    FACING = Quaternion()
    reset_pose()
    # Character's left is +x for a rig facing -Y; measure the rig's actual left.
    left = None
    for a, b in (("LeftUpLeg", "RightUpLeg"), ("UpperLeg.L", "UpperLeg.R"), ("LeftArm", "RightArm")):
        if find_optional(a) is not None and find_optional(b) is not None:
            left = (armature.matrix_world @ find(a).matrix).translation - (armature.matrix_world @ find(b).matrix).translation
            break
    if left is not None:
        left.z = 0.0
        if left.length > 1e-6:
            FACING = Vector((1.0, 0.0, 0.0)).rotation_difference(left.normalized())
    print(f"[blender] rig facing yaw {math.degrees(FACING.angle):.0f} deg")

    # Mesh hygiene.
    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        obj.name = obj.name if obj.name.startswith("jojo-desktop-mate") else f"jojo-desktop-mate_{obj.name}"
        for material in obj.data.materials:
            if material:
                material.name = f"jojo-desktop-mate_{material.name}"

    # Remove any helper/prop empties that came with the sample.
    for obj in list(bpy.data.objects):
        if obj.type not in ("MESH", "ARMATURE"):
            bpy.data.objects.remove(obj, do_unlink=True)

    for name, duration in CLIPS:
        make_clip(name, duration)

    armature.animation_data.action = None
    reset_pose()

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    tmp_output = OUTPUT_PATH + ".tmp.glb"
    bpy.ops.export_scene.gltf(
        filepath=tmp_output,
        export_format="GLB",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_nla_strips=False,
        export_bake_animation=False,
        export_optimize_animation_size=False,
        export_apply=False,
    )
    shutil.move(tmp_output, OUTPUT_PATH)
    print(f"[blender] wrote {OUTPUT_PATH} ({os.path.getsize(OUTPUT_PATH)} bytes)")


if __name__ == "__main__":
    main()
