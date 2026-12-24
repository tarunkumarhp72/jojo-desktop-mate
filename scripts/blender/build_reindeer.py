"""Build the sleigh's reindeer from the CC0 model "Old Deer Male" by Čestmír Dammer.

Source: https://opengameart.org/content/old-deer-male (deer1.blend)

    blender -b --disable-autoexec deer1.blend -P scripts/blender/build_reindeer.py -- out.glb

Recolours the coat, adds real hair and a fitted harness, and animates a gallop
and a resting pose on the original skeleton.
"""

import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from winter_kit import box_blur, make_mesh, material, mix, position_map, smoothstep, srgb  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1]
FPS = 30
random.seed(4)
rng = np.random.default_rng(4)

arm = bpy.data.objects["Armature"]
for obj in list(bpy.data.objects):
    if obj.type not in {"MESH", "ARMATURE"} or obj.name.startswith("Plane"):
        bpy.data.objects.remove(obj)
body, head, horns, eyes = (bpy.data.objects[n] for n in ("Body", "Head", "Horns", "Eyes"))

arm.animation_data_clear()
for bone in arm.pose.bones:
    for constraint in list(bone.constraints):
        bone.constraints.remove(constraint)
    bone.matrix_basis = Matrix()
    bone.rotation_mode = "QUATERNION"
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
bpy.context.view_layer.update()


def apply_modifier(obj, modifier):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)


for obj, levels in ((body, 2), (head, 1), (horns, 1), (eyes, 1)):
    modifier = obj.modifiers.new("Smooth", "SUBSURF")
    modifier.levels = levels
    while obj.modifiers[0].name != "Smooth":
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_move_up(modifier="Smooth")
    apply_modifier(obj, modifier)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.transform(obj.matrix_world)
    obj.matrix_parent_inverse = Matrix()
    obj.parent = None
    obj.matrix_world = Matrix()

# ------------------------------------------------------------------ coat colour


BACK, FLANK, BELLY = srgb("#6a5343"), srgb("#947b64"), srgb("#d3c6b2")
MANE, LEG, HOOF, SOCK = srgb("#ddd3c2"), srgb("#4d3c32"), srgb("#1b1715"), srgb("#cbbfae")
FACE, MUZZLE = srgb("#75604f"), srgb("#c9bba8")


def coat(p):
    """Colour of the coat at rest-pose positions (metres-ish model units, front is -Y)."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    c = np.broadcast_to(FLANK, p.shape).copy()
    c = mix(c, BACK, smoothstep(3.1, 3.55, z))
    c = mix(c, BELLY, smoothstep(2.35, 2.0, z) * smoothstep(-0.9, -0.3, y) * smoothstep(1.6, 0.9, y))
    c = mix(c, BELLY, smoothstep(1.95, 2.3, y) * smoothstep(2.6, 2.9, z))
    c = mix(c, LEG, smoothstep(1.95, 1.35, z))
    neck = smoothstep(-0.75, -1.3, y + 0.25 * (z - 3.2)) * smoothstep(1.85, 2.35, z)
    c = mix(c, MANE, neck * 0.96)
    c = mix(c, SOCK, smoothstep(0.42, 0.34, z) * smoothstep(0.2, 0.27, z) * 0.8)
    c = mix(c, HOOF, smoothstep(0.24, 0.17, z))
    return c


def face_coat(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    c = np.broadcast_to(FACE, p.shape).copy()
    c = mix(c, MANE, smoothstep(-2.35, -2.0, y) * smoothstep(4.75, 4.5, z) * 0.95)
    c = mix(c, MUZZLE, smoothstep(-3.1, -3.35, y) * 0.9)
    c = mix(c, MUZZLE, smoothstep(4.52, 4.38, z) * 0.7)
    return c


def recolour(image, obj, colours, contrast):
    size = image.size[0]
    px = np.array(image.pixels[:], dtype=float).reshape(size, size, 4)
    lum = px[..., :3] @ np.array([0.3, 0.59, 0.11]) + 0.02
    # Keep only the hair detail of the photo; the colour comes from the coat map.
    detail = np.clip(lum / box_blur(lum, 12), 0.45, 1.9) ** contrast
    where = position_map(obj, size)
    known = ~np.isnan(where[..., 0])
    colour = colours(np.nan_to_num(where)) * detail[..., None]
    grain = 1 + (rng.random((size, size, 1)) - 0.5) * 0.1
    px[..., :3] = np.where(known[..., None], np.clip(colour * grain, 0, 1), BACK)
    px[..., 3] = 1
    result = bpy.data.images.new(image.name + "_coat", size, size)
    result.pixels = px.ravel()
    result.pack()
    return result


images = bpy.data.images
coat_image = recolour(images["body"], body, coat, 0.8)
face_image = recolour(images["head"], head, face_coat, 0.7)
MATERIALS = {
    "Body": material("Coat", coat_image, images["deer-body-normal.png"], rough=0.85),
    "Head": material("Face", face_image, images["deer-head-normal.png"], rough=0.75),
    "Antlers": material("Antler", images["deer-antlers.png"], images["deer-antlers-normal.png"], rough=0.6),
    "Eye": material("Eye", color=(0.05, 0.03, 0.02), rough=0.06),
}
for obj in (body, head, horns, eyes):
    names = [m.name for m in obj.data.materials]
    for i, name in enumerate(names):
        obj.data.materials[i] = MATERIALS[name]
    for layer in list(obj.data.uv_layers):
        if layer.name != "UVMap":
            obj.data.uv_layers.remove(layer)

# --------------------------------------------------- weights for added geometry

surfaces = []
for obj in (body, head):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    layer = bm.verts.layers.deform.active
    names = [g.name for g in obj.vertex_groups]
    surfaces.append((BVHTree.FromBMesh(bm), bm, layer, names))


def weights_at(point):
    best = None
    for tree, bm, layer, names in surfaces:
        hit = tree.find_nearest(point)
        if hit[0] is not None and (best is None or hit[3] < best[0]):
            best = (hit[3], hit[2], bm, layer, names)
    _, index, bm, layer, names = best
    total = {}
    for vert in bm.faces[index].verts:
        near = 1 / ((vert.co - point).length + 0.02)
        for group, weight in vert[layer].items():
            if weight > 0.01 and not names[group].startswith("IK"):
                total[names[group]] = total.get(names[group], 0) + weight * near
    top = sorted(total.items(), key=lambda item: -item[1])[:4]
    norm = sum(w for _, w in top) or 1
    return [(n, w / norm) for n, w in top]


# ------------------------------------------------------------------------- hair


def grow_hair():
    verts, faces, normals, colours, weights = [], [], [], [], []

    def strand(root, normal, flow, length, width, colour, weight):
        side = normal.cross(flow)
        if side.length < 1e-4:
            return
        side.normalize()
        base = len(verts)
        rows = 2
        sideways = side * rng.normal(0, 0.18)
        for row in range(rows + 1):
            t = row / rows
            # Leaves the skin at an angle, then lies down along the flow.
            at = root - normal * 0.01 + (flow + sideways) * length * t + normal * length * (0.42 * t - 0.3 * t * t)
            at.z -= length * 0.22 * t * t
            half = width * (1 - t) ** 0.7
            shade = np.clip(colour * (0.8 + 0.32 * t), 0, 1)
            for offset in ((-half, half) if row < rows else (0,)):
                verts.append(at + side * offset)
                normals.append((normal + flow * 0.15).normalized())
                colours.append(shade)
                weights.append(weight)
        for row in range(rows - 1):
            a = base + row * 2
            faces.append((a, a + 1, a + 3, a + 2))
        a = base + (rows - 1) * 2
        faces.append((a, a + 1, a + 2))

    for (tree, bm, layer, names), colours_of, share in ((surfaces[0], coat, 1.0), (surfaces[1], face_coat, 0.0)):
        if not share:
            continue
        areas = np.array([f.calc_area() for f in bm.faces])
        centres = np.array([f.calc_center_median() for f in bm.faces])
        y, z = centres[:, 1], centres[:, 2]
        mane = smoothstep(-0.85, -1.3, y + 0.25 * (z - 3.2)) * smoothstep(1.9, 2.4, z)
        rump = smoothstep(2.0, 2.3, y) * smoothstep(2.6, 3.0, z)
        trunk = smoothstep(1.7, 2.2, z)
        density = areas * (0.35 * trunk + 2.6 * mane + 1.6 * rump)
        chosen = rng.choice(len(areas), size=11000, p=density / density.sum())
        for index in chosen:
            face = bm.faces[index]
            u, v = sorted((rng.random(), rng.random()))
            a, b, c = (vert.co for vert in face.verts)
            root = a * u + b * (v - u) + c * (1 - v)
            normal = face.normal
            # Hair runs backwards over the trunk and down on the neck.
            m = mane[index]
            flow = Vector((0, 1 - 0.75 * m, -0.25 - 0.9 * m))
            flow = (flow - normal * flow.dot(normal)).normalized()
            throat = m * smoothstep(0.25, -0.5, np.array(normal.z)) 
            length = (0.13 + 0.2 * m + 0.32 * float(throat) + 0.16 * rump[index]) * rng.uniform(0.7, 1.25)
            colour = colours_of(np.array(root)) * rng.uniform(0.86, 1.16)
            strand(root.copy(), normal, flow, length, 0.016 + 0.007 * m, colour, weights_at(root))
    print("HAIR", len(verts))
    return make_mesh("Hair", verts, faces, material("Hair", vertex=True, rough=0.9), weights, normals, colours)


hair = grow_hair()

# ---------------------------------------------------------------------- harness

leather = material("Leather", color=srgb("#a3151d"), rough=0.42)
gold = material("Brass", color=srgb("#e3b04b"), rough=0.22, metal=1.0)


def ring_points(centre, normal, lift, steps=72):
    """Outline of the body where a plane cuts it."""
    normal = normal.normalized()
    right = Vector((1, 0, 0))
    up = normal.cross(right).normalized()
    if up.z < 0:
        up = -up
    result = []
    for i in range(steps):
        angle = i / steps * math.tau
        direction = right * math.cos(angle) + up * math.sin(angle)
        hits = [h for h in (s[0].ray_cast(centre, direction) for s in surfaces[:1]) if h[0]]
        point = hits[0][0] if hits else centre + direction * 0.5
        result.append((point, direction))
    # The hair lifts the strap a little; smoothing keeps leather from kinking.
    distance = np.array([(p - centre).length for p, _ in result]) + lift
    for _ in range(3):
        distance = np.maximum(distance, (np.roll(distance, 1) + distance * 2 + np.roll(distance, -1)) / 4)
    return [centre + d * r for (_, d), r in zip(result, distance)], normal


def strap(name, centre, normal, width, lift=0.045, thick=0.035):
    points, normal = ring_points(centre, normal, lift)
    verts, faces = [], []
    profile = [(-1, 0), (-0.85, 1), (0.85, 1), (1, 0), (0.85, -0.6), (-0.85, -0.6)]
    n, m = len(points), len(profile)
    for point in points:
        out = (point - centre).normalized()
        for across, height in profile:
            verts.append(point + normal * across * width + out * height * thick)
    for i in range(n):
        for j in range(m):
            faces.append((i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j))
    ring_weights = [weights_at(p) for p in points]
    obj = make_mesh(name, verts, faces, leather, [ring_weights[i // m] for i in range(n * m)])
    obj.data.calc_loop_triangles()
    return obj, points


def ball(name, centre, radius, mat, weight, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=radius)
    verts = [Vector(v.co[i] * scale[i] for i in range(3)) + centre for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return make_mesh(name, verts, faces, mat, [weight] * len(verts))


neck_way = Vector((0, -0.8, 0.6))
collar, collar_points = strap("Collar", Vector((0, -1.22, 3.28)), neck_way, 0.085, lift=0.12)
girth, girth_points = strap("Girth", Vector((0, -0.32, 2.85)), Vector((0, 1, 0.08)), 0.075)
bells = []
for i in range(0, 72, 6):
    # Bells sit on the front of the collar, all the way round except the withers.
    point = collar_points[i]
    if 12 < i < 24:
        continue
    out = (point - Vector((0, -1.22, 3.28))).normalized()
    bells.append(ball(f"Bell{i}", point + out * 0.075 + neck_way * 0.03, 0.062, gold, weights_at(point)))
for i in (0, 36):
    bells.append(ball(f"Ring{i}", girth_points[i], 0.085, gold, weights_at(girth_points[i]), (0.5, 1, 1)))

bone_head = [("Head", 1.0)]
muzzle_front = min((v.co for v in head.data.vertices), key=lambda co: co.y)
print("MUZZLE", tuple(muzzle_front))
nose = ball("Nose", Vector((0, muzzle_front.y + 0.05, muzzle_front.z + 0.06)), 0.1, material("Nose", color=(0.06, 0.045, 0.04), rough=0.2), bone_head, (1.2, 0.8, 0.85))

parts = {"Harness": [collar, girth], "Bells": bells}
for name, objects in parts.items():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name

for obj in [o for o in bpy.data.objects if o.type == "MESH"]:
    for modifier in list(obj.modifiers):
        obj.modifiers.remove(modifier)
    for group in list(obj.vertex_groups):
        if group.name.startswith("IK"):
            obj.vertex_groups.remove(group)
    obj.parent = arm
    obj.matrix_parent_inverse = arm.matrix_world.inverted()
    obj.modifiers.new("Armature", "ARMATURE").object = arm

# ------------------------------------------------------------------- animation

REST = {b.name: b.matrix_local.copy() for b in arm.data.bones}
ORDER = ["Hip", "Backbone", "Backbone.001", "Backbone.002", "Head", "Head_L.001", "Head_R.001"] + [
    f"{leg}_{side}{part}" for leg in ("Frontleg", "Backleg") for side in "LR" for part in ("", ".001", ".002")
]


def pose(angles, lift, frame):
    """Turn each joint about the sideways axis (degrees, positive swings a leg backwards)."""
    done = {}
    for name in ORDER:
        bone = arm.data.bones[name]
        carry = done[bone.parent.name] @ REST[bone.parent.name].inverted() if bone.parent and bone.parent.name in done else Matrix()
        rest = REST[name]
        pivot = rest.to_translation()
        turn = angles.get(name, 0)
        if not isinstance(turn, tuple):
            turn = (turn, 0, 0)
        spin = Matrix()
        for angle, axis in zip(turn, "XYZ"):
            spin = Matrix.Rotation(math.radians(angle), 4, axis) @ spin
        done[name] = carry @ Matrix.Translation(pivot) @ spin @ Matrix.Translation(-pivot) @ rest
        if name == "Hip":
            done[name] = Matrix.Translation((0, 0, lift)) @ done[name]
        parent = bone.parent
        if parent and parent.name in done:
            local = (REST[parent.name].inverted() @ rest).inverted() @ done[parent.name].inverted() @ done[name]
        else:
            local = rest.inverted() @ done[name]
        pose_bone = arm.pose.bones[name]
        location, rotation, _ = local.decompose()
        previous = pose_bone.rotation_quaternion.copy()
        pose_bone.rotation_quaternion = -rotation if previous.dot(rotation) < 0 else rotation
        pose_bone.keyframe_insert("rotation_quaternion", frame=frame)
        if name == "Hip":
            pose_bone.location = location
            pose_bone.keyframe_insert("location", frame=frame)


def cycle(keys, phase):
    """Smooth loop through (phase, value) keys."""
    phase %= 1
    n = len(keys)
    for i in range(n):
        p1, v1 = keys[i]
        p2, v2 = keys[(i + 1) % n]
        if i == n - 1:
            p2 += 1
        q = phase if phase >= keys[0][0] else phase + 1
        if p1 <= q < p2:
            p0, v0 = keys[i - 1]
            p3, v3 = keys[(i + 2) % n]
            p0 -= 1 if i == 0 else 0
            p3 += 1 if i + 2 >= n else 0
            h = p2 - p1
            t = (q - p1) / h
            m1 = (v2 - v0) / (p2 - p0) * h
            m2 = (v3 - v1) / (p3 - p1) * h
            return (2 * t**3 - 3 * t**2 + 1) * v1 + (t**3 - 2 * t**2 + t) * m1 + (3 * t**2 - 2 * t**3) * v2 + (t**3 - t**2) * m2
    return keys[0][1]


# One stride: 0 reach and land, 0.15 under the body, 0.3 push off, then fold and swing forward.
FRONT = {
    "": [(0, -30), (0.15, -4), (0.3, 27), (0.45, 22), (0.6, -10), (0.8, -40)],
    ".001": [(0, 0), (0.15, -2), (0.3, 6), (0.45, 62), (0.6, 88), (0.8, 30)],
    ".002": [(0, -8), (0.15, -18), (0.3, 12), (0.45, 48), (0.6, 52), (0.8, 10)],
}
HIND = {
    "": [(0, -34), (0.15, -10), (0.3, 24), (0.45, 20), (0.6, -14), (0.8, -42)],
    ".001": [(0, 6), (0.15, 0), (0.3, 14), (0.45, -26), (0.6, -40), (0.8, -12)],
    ".002": [(0, -6), (0.15, -16), (0.3, 18), (0.45, 46), (0.6, 44), (0.8, 6)],
}
LEGS = [("Backleg_L", HIND, 0.0), ("Backleg_R", HIND, 0.09), ("Frontleg_L", FRONT, 0.42), ("Frontleg_R", FRONT, 0.53)]


def gallop(phase):
    angles = {}
    for leg, keys, lag in LEGS:
        for part, table in keys.items():
            angles[leg + part] = cycle(table, phase - lag)
    wave = lambda lag: math.sin((phase - lag) * math.tau)
    # The back rounds as the hind legs come under and opens as they push.
    angles["Hip"] = 7 * wave(0.02)
    angles["Backbone"] = -8 * wave(0.05)
    angles["Backbone.001"] = -3 * wave(0.12)
    angles["Backbone.002"] = 8 + 6 * wave(0.18)
    angles["Head"] = -6 - 5 * wave(0.24)
    angles["Head_L.001"] = angles["Head_R.001"] = 8 * wave(0.3)
    return angles, 0.13 * wave(0.3)


def rest(phase):
    wave = lambda times, lag=0: math.sin((phase * times - lag) * math.tau)
    flick = max(0, wave(5)) ** 6 * 30
    return {
        "Hip": 0,
        "Backbone": 0.5 * wave(3),
        "Backbone.002": (3 * wave(1) + 1.2 * wave(3), 0, 9 * wave(1, 0.15)),
        "Head": (3 * wave(2, 0.2), 0, 13 * wave(1, 0.2)),
        "Head_L.001": (0, 0, flick),
        "Head_R.001": (0, 0, -flick * wave(1)),
    }, 0.012 * wave(3)


def record(name, frames, motion):
    arm.animation_data_create()
    action = bpy.data.actions.new(name)
    arm.animation_data.action = action
    for bone in arm.pose.bones:
        bone.matrix_basis = Matrix()
    for frame in range(frames + 1):
        angles, lift = motion(frame / frames)
        pose(angles, lift, frame)
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, action).name = name
    track.mute = True
    arm.animation_data.action = None
    return action


bpy.context.scene.render.fps = FPS
record("gallop", 20, gallop)
record("rest", 240, rest)
for bone in arm.pose.bones:
    bone.matrix_basis = Matrix()

bpy.ops.wm.save_as_mainfile(filepath=OUT.replace(".glb", ".blend"), copy=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_image_format="WEBP",
    export_image_quality=85,
    export_animation_mode="NLA_TRACKS",
    export_apply=False,
    export_vertex_color="MATERIAL",
    export_def_bones=False,
)
print("DONE", OUT)
