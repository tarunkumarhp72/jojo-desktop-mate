"""Build Santa on the skeleton of the bundled Remy avatar.

    blender -b -P scripts/blender/build_santa.py -- character-remy.glb out.glb

Keeps the scanned face, eyes and hands. The coat, hat, gloves and belt are
modelled here; the beard, eyebrows and fur trims are real strands of hair.
"""

import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from winter_kit import make_mesh, material, mix, position_map, smoothstep, solid, srgb  # noqa: E402

SOURCE, OUT = sys.argv[sys.argv.index("--") + 1 :][:2]
FPS = 30
rng = np.random.default_rng(12)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SOURCE)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm.animation_data_clear()
for bone in arm.pose.bones:
    bone.matrix_basis = Matrix()
    bone.custom_shape = None
    bone.rotation_mode = "QUATERNION"
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)
PREFIX = "mixamorig:"


def source(name):
    return next(o for o in bpy.data.objects if o.type == "MESH" and o.name.endswith("_" + name))


body, eyes, lashes = source("Body"), source("Eyes"), source("Eyelashes")
for obj in list(bpy.data.objects):
    if obj.type == "MESH" and obj not in (body, eyes, lashes):
        bpy.data.objects.remove(obj)

# ------------------------------------------------------------- face and gloves


def part_of(obj, name, bones, share=0.5):
    """Copy of the faces that belong to some bones."""
    groups = {g.index for g in obj.vertex_groups if any(b in g.name for b in bones)}
    keep = {v.index for v in obj.data.vertices if sum(g.weight for g in v.groups if g.group in groups) > share}
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.scene.collection.objects.link(copy)
    bm = bmesh.new()
    bm.from_mesh(copy.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(v.index in keep for v in f.verts)], context="FACES")
    bm.to_mesh(copy.data)
    bm.free()
    return copy


face = part_of(body, "Face", ["Head", "Neck"])
hands = part_of(body, "Gloves", ["Hand"], 0.35)

HEAD_SCALE = 1.22
PIVOT = Vector((0.01, 0.0, 3.28))


def bump(p, centre, size):
    return math.exp(-((p - Vector(centre)).length_squared) / (2 * size * size))


for vert in face.data.vertices:
    p = vert.co
    move = Vector()
    for side in (-1, 1):
        # Round, smiling cheeks.
        move += Vector((side * 0.026, -0.022, 0.012)) * bump(p, (0.01 + side * 0.1, -0.2, 3.41), 0.042)
        move += Vector((side * 0.03, 0, 0)) * bump(p, (0.01 + side * 0.17, -0.08, 3.36), 0.07)
        move += Vector((side * 0.011, 0.004, 0.012)) * bump(p, (0.01 + side * 0.058, -0.24, 3.335), 0.018)
    tip = Vector((0.01, -0.27, 3.42))
    move += (p - (tip + Vector((0, 0.05, 0)))) * 0.36 * bump(p, tip, 0.034)
    vert.co = p + move

for obj in (face, eyes, lashes):
    for vert in obj.data.vertices:
        vert.co = PIVOT + (vert.co - PIVOT) * HEAD_SCALE


def base_images(obj):
    found = {}
    for node in obj.data.materials[0].node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image:
            key = "normal" if "Normal" in node.image.name else "orm" if "ORM" in node.image.name else "color"
            found[key] = node.image
    return found


def crop(image, lo, hi, size):
    w, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    xs = np.clip(((lo[0] + (hi[0] - lo[0]) * (np.arange(size) + 0.5) / size) * w).astype(int), 0, w - 1)
    ys = np.clip(((lo[1] + (hi[1] - lo[1]) * (np.arange(size) + 0.5) / size) * h).astype(int), 0, h - 1)
    return px[np.ix_(ys, xs)]


def new_image(name, px):
    image = bpy.data.images.new(name, px.shape[1], px.shape[0])
    image.pixels = px.astype(np.float32).ravel()
    image.pack()
    return image


def skin_material():
    """The face gets its own small texture with winter-red cheeks and nose."""
    layer = face.data.uv_layers[0]
    layer.name = "UVMap"
    uv = np.array([loop.uv for loop in layer.data])
    lo, hi = uv.min(0) - 0.002, uv.max(0) + 0.002
    images = base_images(body)
    colour, normal = (crop(images[k], lo, hi, 1024) for k in ("color", "normal"))
    for loop in layer.data:
        loop.uv = ((loop.uv[0] - lo[0]) / (hi[0] - lo[0]), (loop.uv[1] - lo[1]) / (hi[1] - lo[1]))
    where = np.nan_to_num(position_map(face, 1024), nan=99.0)

    def spot(x, y, z, size):
        c = PIVOT + (Vector((x, y, z)) - PIVOT) * HEAD_SCALE
        return np.exp(-((where - np.array(c)) ** 2).sum(-1) / (2 * (size * HEAD_SCALE) ** 2))

    rgb = colour[..., :3].astype(float)
    mean = rgb.reshape(-1, 3).mean(0)
    rgb = np.clip(mean + (rgb - mean) * 1.12, 0, 1) * np.array([1.06, 1.0, 0.97])
    blush = np.clip(spot(-0.1, -0.2, 3.41, 0.035) + spot(0.12, -0.2, 3.41, 0.035) + spot(0.01, -0.29, 3.42, 0.024), 0, 1)
    rgb = rgb * (1 - blush[..., None] * np.array([-0.04, 0.2, 0.18]))
    # The scan has dark hair painted on the temples and brows.
    rest = (where - np.array(PIVOT)) / HEAD_SCALE + np.array(PIVOT)
    hairy = np.maximum(smoothstep(3.52, 3.54, rest[..., 2]), smoothstep(0.125, 0.15, abs(rest[..., 0] - 0.01)))
    dark = smoothstep(0.5, 0.3, rgb.mean(-1))
    rgb = mix(rgb, (0.8, 0.77, 0.73), hairy * dark * 0.95)
    colour[..., :3] = np.clip(rgb, 0, 1)
    colour[..., 3] = 1
    return material("Skin", new_image("santa_face", colour), new_image("santa_face_n", normal), rough=0.55)


face.data.materials[0] = skin_material()

for obj, name, rough in ((eyes, "Eyes", 0.12), (lashes, "Lashes", 0.8)):
    images = base_images(obj)
    if "color" in images:
        images["color"].scale(512, 512)
        if name == "Eyes":
            obj.data.materials[0] = material(name, images["color"], rough=rough)
        else:
            lash = material(name, images["color"], rough=rough)
            tex = next(n for n in lash.node_tree.nodes if n.type == "TEX_IMAGE")
            shader = next(n for n in lash.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            lash.node_tree.links.new(tex.outputs["Alpha"], shader.inputs["Alpha"])
            obj.data.materials[0] = lash
    else:
        # The Remy eyes keep their colour in a texture named after the material.
        print("EYE IMAGES", name, images)

velvet = material("Velvet", color=srgb("#b0111b"), rough=0.8)
velvet_dark = material("Trousers", color=srgb("#8c0d16"), rough=0.85)
leather = material("BlackLeather", color=srgb("#1c1a1a"), rough=0.38)
gold = material("Brass", color=srgb("#e3b04b"), rough=0.2, metal=1.0)
hair_material = material("WhiteHair", vertex=True, rough=0.8)
fleece = material("Fleece", color=srgb("#f1ece2"), rough=0.95)

hands.data.materials[0] = leather
for vert in hands.data.vertices:
    vert.co += vert.normal * 0.016

# ------------------------------------------------------------------------ coat


shapes = [
    ("ball", Vector((0, -0.12, 2.36)), (0.57, 0.52, 0.5)),
    ("ball", Vector((0, 0.0, 2.78)), (0.47, 0.37, 0.36)),
    ("ball", Vector((0, 0.03, 3.05)), (0.27, 0.23, 0.16)),
    ("ball", Vector((0, 0.0, 2.02)), (0.58, 0.54, 0.3)),
]
for s in (-1, 1):
    shapes += [
        ("limb", (s * 0.3, 0.07, 2.95), (s * 0.52, 0.09, 2.98), 0.205, 0.195),
        ("limb", (s * 0.52, 0.09, 2.98), (s * 0.94, 0.1, 3.0), 0.195, 0.168),
        ("limb", (s * 0.94, 0.1, 3.0), (s * 1.4, 0.1, 3.0), 0.168, 0.142),
    ]
coat = solid(shapes, 0.022, 14, "Coat")


def folds(p):
    """Depth of the creases: tight rings on the sleeves, long soft ones on the body."""
    ax = abs(p.x)
    if ax > 0.42:
        elbow = math.exp(-(((ax - 0.94) / 0.13) ** 2))
        cuff = math.exp(-(((ax - 1.34) / 0.12) ** 2))
        shoulder = math.exp(-(((ax - 0.5) / 0.1) ** 2))
        n = noise.noise(Vector((ax * 11, p.y * 3.2, p.z * 3.2 + math.copysign(5, p.x))))
        ridge = 1 - abs(n) * 2.4
        return (0.011 + 0.026 * elbow + 0.022 * cuff + 0.012 * shoulder) * (ridge - 0.45)
    belt = math.exp(-(((p.z - 2.42) / 0.14) ** 2))
    n = noise.noise(Vector((p.x * 7 + 3, p.y * 7, p.z * 2.2)))
    broad = noise.noise(Vector((p.x * 2.6, p.y * 2.6 + 9, p.z * 3.4)))
    return 0.034 * belt * (0.6 - abs(n) * 2.2) + 0.016 * broad


for vert in coat.data.vertices:
    vert.co += vert.normal * folds(vert.co)
smooth = coat.modifiers.new("Smooth", "SMOOTH")
smooth.iterations, smooth.factor = 2, 0.4
bpy.context.view_layer.objects.active = coat
bpy.ops.object.modifier_apply(modifier="Smooth")
decimate = coat.modifiers.new("Decimate", "DECIMATE")
decimate.ratio = 0.55
bpy.ops.object.modifier_apply(modifier="Decimate")

trousers = solid(
    [("ball", Vector((0, 0.0, 1.98)), (0.46, 0.42, 0.25))]
    + [("limb", (s * 0.2, 0.0, 1.95), (s * 0.2, 0.0, 1.1), 0.25, 0.2) for s in (-1, 1)]
    + [("limb", (s * 0.2, 0.0, 1.1), (s * 0.2, 0.05, 0.3), 0.2, 0.17) for s in (-1, 1)],
    0.04, 8, "Trousers",
)


def body_weights(p):
    """Smooth hand-over between neighbouring bones, tuned for a thick coat."""
    side, ax = ("Left" if p.x > 0 else "Right"), abs(p.x)
    arm_share = float(smoothstep(0.3, 0.6, np.array(ax))) * float(smoothstep(2.6, 2.82, np.array(p.z)))
    result = {}
    if arm_share > 0:
        fore = float(smoothstep(0.82, 1.06, np.array(ax)))
        result[side + "Arm"] = arm_share * (1 - fore)
        result[side + "ForeArm"] = arm_share * fore
    levels = [("Hips", 2.1), ("Spine", 2.4), ("Spine1", 2.66), ("Spine2", 2.9)]
    trunk = 1 - arm_share
    if p.z <= levels[0][1]:
        result["Hips"] = trunk
    elif p.z >= levels[-1][1]:
        result["Spine2"] = trunk
    else:
        for (low, zl), (high, zh) in zip(levels, levels[1:]):
            if zl <= p.z < zh:
                t = (p.z - zl) / (zh - zl)
                result[low], result[high] = trunk * (1 - t), trunk * t
    return [(PREFIX + n, w) for n, w in result.items() if w > 0.004]


def leg_weights(p):
    side = "Left" if p.x > 0 else "Right"
    thigh = float(smoothstep(2.05, 1.75, np.array(p.z)))
    shin = float(smoothstep(1.25, 0.95, np.array(p.z)))
    parts = [("Hips", 1 - thigh), (side + "UpLeg", thigh * (1 - shin)), (side + "Leg", thigh * shin)]
    return [(PREFIX + n, w) for n, w in parts if w > 0.004]


def bind(obj, weights_of, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    for vert in obj.data.vertices:
        for bone, weight in weights_of(vert.co):
            group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
            group.add([vert.index], weight, "REPLACE")


bind(coat, body_weights, velvet)
bind(trousers, leg_weights, velvet_dark)


def tree_of(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


coat_tree, face_tree = tree_of(coat), tree_of(face)
HEAD = [(PREFIX + "Head", 1.0)]

# ------------------------------------------------------------- strands of hair


class Hair:
    def __init__(self):
        self.verts, self.faces, self.normals, self.colours, self.weights = [], [], [], [], []

    def strand(self, points, normal, width, colour, weight):
        """A ribbon along points, wide at the root and pointed at the tip."""
        base, last = len(self.verts), len(points) - 1
        for i, at in enumerate(points):
            along = (points[min(i + 1, last)] - points[max(i - 1, 0)]).normalized()
            side = along.cross(normal)
            side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0))
            t = i / last
            half = width * (1 - t**2.2) * (0.75 + 0.5 * math.sin(math.pi * min(1, t + 0.15)))
            shade = np.clip(np.asarray(colour) * (0.8 + 0.24 * t), 0, 1)
            for offset in ((-half, half) if i < last else (0,)):
                self.verts.append(at + side * offset)
                self.normals.append((normal + side * (0.45 if offset > 0 else -0.45 if offset < 0 else 0)).normalized())
                self.colours.append(shade)
                self.weights.append(weight)
        for i in range(last - 1):
            a = base + i * 2
            self.faces.append((a, a + 1, a + 3, a + 2))
        a = base + (last - 1) * 2
        self.faces.append((a, a + 1, a + 2))

    def build(self, name):
        print("HAIR", name, len(self.verts))
        return make_mesh(name, self.verts, self.faces, hair_material, self.weights, self.normals, self.colours)


WHITE = np.array([0.955, 0.945, 0.92])


def tone():
    return WHITE * rng.uniform(0.86, 1.04) * np.array([1, rng.uniform(0.985, 1), rng.uniform(0.95, 1)])


def fluff(hair, base, outwards, count, length, weight_of, jitter=0.75, width=0.006):
    """Short curly fleece over a set of (point, normal) samples."""
    for index in rng.integers(0, len(base), count):
        point, normal = base[index]
        lean = Vector(rng.normal(0, jitter, 3))
        tip = (normal + lean * 0.8).normalized()
        curl = Vector(rng.normal(0, 0.35, 3))
        size = length * rng.uniform(0.6, 1.25)
        points = [point, point + tip * size * 0.55, point + (tip + curl).normalized() * size]
        hair.strand(points, normal, width, tone(), weight_of(point))


def tube_samples(path, radii, closed, around=14):
    """Surface points of a soft roll that follows a path, plus the roll itself."""
    n = len(path)
    rows, samples = [], []
    for i in range(n):
        before = path[(i - 1) % n] if closed or i > 0 else path[0]
        after = path[(i + 1) % n] if closed or i < n - 1 else path[-1]
        along = (after - before).normalized()
        out = radii[i][2]
        out = (out - along * out.dot(along)).normalized()
        up = along.cross(out)
        row = []
        for k in range(around):
            a = k / around * math.tau
            offset = out * math.cos(a) * radii[i][0] + up * math.sin(a) * radii[i][1]
            row.append(path[i] + offset)
            samples.append((path[i] + offset, offset.normalized()))
        rows.append(row)
    verts = [p for row in rows for p in row]
    faces = []
    for i in range(n if closed else n - 1):
        for k in range(around):
            a, b = i * around, ((i + 1) % n) * around
            faces.append((a + k, a + (k + 1) % around, b + (k + 1) % around, b + k))
    return verts, faces, samples


trim_hair, rolls = Hair(), []


def fur_trim(name, path, radii, closed, count, weight_of, length=0.05):
    verts, faces, samples = tube_samples(path, radii, closed)
    rolls.append(make_mesh(name, verts, faces, fleece, [weight_of(v) for v in verts]))
    fluff(trim_hair, samples, None, count, length, weight_of)


def section(tree, centre, normal, steps, lift, start=1.6):
    normal = normal.normalized()
    right = normal.orthogonal().normalized() if abs(normal.z) < 0.5 else Vector((1, 0, 0))
    up = normal.cross(right).normalized()
    right = up.cross(normal).normalized()
    result = []
    for i in range(steps):
        a = i / steps * math.tau
        direction = right * math.cos(a) + up * math.sin(a)
        hit = tree.ray_cast(centre + direction * start, -direction)[0]
        result.append((hit if hit else centre + direction * 0.2) + direction * lift)
    return result


for s in (-1, 1):
    centre = Vector((s * 1.4, 0.1, 3.0))
    ring = [centre + Vector((0, math.cos(a), math.sin(a))) * 0.15 for a in np.linspace(0, math.tau, 40, endpoint=False)]
    side = "Left" if s > 0 else "Right"
    fur_trim("Cuff" + side, ring, [(0.05, 0.085, (p - centre).normalized()) for p in ring], True, 2200,
             lambda _, side=side: [(PREFIX + side + "ForeArm", 1.0)])

# The front edge of the coat, following the belly.
front = []
for z in np.linspace(3.06, 1.98, 34):
    hit = coat_tree.ray_cast(Vector((0.0, -2, z)), Vector((0, 1, 0)))
    front.append((hit[0], hit[1]))
for name, part, count in (("PlacketTop", [f for f in front if f[0].z > 2.46], 1700), ("PlacketEnd", [f for f in front if f[0].z < 2.2], 500)):
    fur_trim(name, [p + n * 0.012 for p, n in part], [(0.034, 0.07, n) for _, n in part], False, count, body_weights, 0.045)
collar_centre = Vector((0, 0.02, 3.13))
ring = [collar_centre + Vector((math.cos(a) * 0.235, math.sin(a) * 0.205, -0.03 * math.sin(a) * -1)) for a in np.linspace(0, math.tau, 48, endpoint=False)]
fur_trim("Collar", ring, [(0.07, 0.06, (p - collar_centre).normalized()) for p in ring], True, 2300, lambda _: [(PREFIX + "Spine2", 1.0)])

# ------------------------------------------------------------------------ belt

belt_centre, belt_normal = Vector((0, -0.1, 2.36)), Vector((0, 0.1, 1))
ring = section(coat_tree, belt_centre, belt_normal, 96, 0.012)
verts, faces = [], []
for point in ring:
    out = (point - belt_centre).normalized()
    for up, lift in ((-0.07, 0), (-0.062, 0.022), (0.062, 0.022), (0.07, 0)):
        near = coat_tree.find_nearest(point + Vector((0, 0, up)))
        verts.append(near[0] + out * (0.012 + lift) if near[0] else point)
for i in range(96):
    for k in range(3):
        faces.append((i * 4 + k, i * 4 + k + 1, ((i + 1) % 96) * 4 + k + 1, ((i + 1) % 96) * 4 + k))
belt = make_mesh("Belt", verts, faces, leather, [body_weights(v) for v in verts])
hit, normal, *_ = coat_tree.ray_cast(Vector((0, -2, 2.33)), Vector((0, 1, 0)))
bm = bmesh.new()
for x, z, w, h in ((0, 0.088, 0.115, 0.018), (0, -0.088, 0.115, 0.018), (0.1, 0, 0.018, 0.1), (-0.1, 0, 0.018, 0.1), (0.03, 0, 0.055, 0.009)):
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((x, 0, z)) @ Matrix.Diagonal((w * 2, 0.034, h * 2, 1)))
bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.006, segments=2, affect="EDGES")
frame = Matrix.Translation(hit + normal * 0.06) @ normal.to_track_quat("-Y", "Z").to_matrix().to_4x4()
bm.verts.index_update()
verts = [frame @ v.co for v in bm.verts]
buckle = make_mesh("Buckle", verts, [[v.index for v in f.verts] for f in bm.faces], gold, [[(PREFIX + "Spine", 1.0)]] * len(verts))
for poly in buckle.data.polygons:
    poly.use_smooth = False
bm.free()

# ------------------------------------------------------------- beard and brows


def on_head(x, y, z):
    return PIVOT + (Vector((x, y, z)) - PIVOT) * HEAD_SCALE


beard = Hair()
mouth = on_head(0.01, -0.25, 3.325)
chin = on_head(0.01, -0.2, 3.25)

# A soft body underneath keeps the beard full; its surface grows hair as well.
volume = solid(
    [
        ("ball", chin + Vector((0, -0.02, -0.1)), (0.2, 0.115, 0.17)),
        ("ball", chin + Vector((0, -0.05, -0.27)), (0.155, 0.095, 0.19)),
        ("ball", chin + Vector((0, -0.045, -0.42)), (0.085, 0.06, 0.12)),
    ]
    + [("limb", tuple(on_head(0.01 + s * 0.2, 0.0, 3.4)), tuple(chin + Vector((s * 0.11, 0, -0.05))), 0.045, 0.1) for s in (-1, 1)],
    0.022, 6, "BeardBody",
)
volume.data.materials.append(fleece)
for poly in volume.data.polygons:
    poly.use_smooth = True
volume.vertex_groups.new(name=HEAD[0][0]).add(list(range(len(volume.data.vertices))), 1.0, "REPLACE")
volume.data.calc_loop_triangles()


def lock(root, normal, length, width, spread=1.0):
    """One long lock: leaves the skin, then falls and waves."""
    out = Vector((normal.x * 0.8 * spread, normal.y * 0.7 - 0.06, 0))
    phase, wave = rng.uniform(0, math.tau), rng.uniform(0.012, 0.024)
    steps = 6
    points = []
    for i in range(steps + 1):
        t = i / steps
        fall = Vector((0, 0, -1)) * length * t
        # Locks gather towards the middle, which gives the beard its point.
        gather = Vector((-(root.x - chin.x) * 0.42 * t * t, 0, 0))
        swing = Vector((math.sin(phase + t * 7), 0.5 * math.cos(phase + t * 7), 0)) * wave * t
        points.append(root + out * 0.11 * math.sin(math.pi * 0.62 * t) + fall + gather + swing + normal * 0.012)
    beard.strand(points, (normal + Vector((0, -0.3, 0.15))).normalized(), width, tone(), HEAD)


tris = list(volume.data.loop_triangles)
areas = np.array([t.area for t in tris])
picked = 0
while picked < 2300:
    tri = tris[rng.choice(len(tris), p=areas / areas.sum())] if picked % 40 == 0 else tris[rng.integers(len(tris))]
    if tri.normal.y > 0.45:
        continue
    r1, r2 = sorted((rng.random(), rng.random()))
    a, b, c = (volume.data.vertices[i].co for i in tri.vertices)
    root = a * r1 + b * (r2 - r1) + c * (1 - r2)
    depth = (root.z - (chin.z - 0.5)) / 0.7
    lock(root, tri.normal.copy(), rng.uniform(0.14, 0.24) * (0.55 + 0.5 * np.clip(depth, 0, 1)), 0.0125)
    picked += 1

for s in (-1, 1):
    # Moustache: locks sweep from under the nose over the mouth and curl up at the ends.
    for _ in range(420):
        t0 = rng.random() ** 1.3
        start = on_head(0.01 + s * (0.004 + 0.062 * t0), 0, 3.372 + 0.004 * rng.normal())
        hit = face_tree.ray_cast(Vector((start.x, -2, start.z)), Vector((0, 1, 0)))
        root = hit[0] + Vector((0, -0.006 - 0.03 * rng.random(), 0))
        size = rng.uniform(0.75, 1.1) * (1 - 0.35 * t0)
        points = []
        for i in range(6):
            t = i / 5
            points.append(root + Vector((s * 0.185 * t * size, -0.034 * math.sin(math.pi * min(1, t * 1.15)) + 0.05 * t * t, (-0.1 * math.sin(math.pi * 0.62 * t) + 0.045 * t**3) * size)))
        beard.strand(points, Vector((s * 0.25, -1, 0.3)).normalized(), 0.0105, tone(), HEAD)
    # Eyebrows.
    for _ in range(150):
        t = rng.random()
        at = on_head(0.01 + s * (0.026 + 0.078 * t), 0, 3.553 + 0.016 * math.sin(math.pi * t) - 0.008 * t + rng.normal(0, 0.0045))
        hit = face_tree.ray_cast(Vector((at.x, -2, at.z)), Vector((0, 1, 0)))
        if not hit[0]:
            continue
        way = Vector((s * 0.9, -0.18, 0.28 - 0.62 * t)).normalized()
        size = rng.uniform(0.035, 0.058)
        beard.strand([hit[0], hit[0] + way * size * 0.5 + Vector((0, -0.013, 0)), hit[0] + way * size + Vector((0, -0.008, -0.006))], Vector((0, -1, 0.3)).normalized(), 0.0065, tone(), HEAD)
    # Side hair that shows below the hat.
    for _ in range(520):
        a = rng.uniform(-0.1, math.pi * 0.52)
        direction = Vector((s * math.cos(a), math.sin(a), 0))
        origin = on_head(0.01, 0.0, rng.uniform(3.4, 3.6))
        hit = face_tree.ray_cast(origin + direction * 1.2, -direction)
        if not hit[0]:
            continue
        root, normal = hit[0] + hit[1] * 0.012, hit[1]
        length, phase = rng.uniform(0.12, 0.22), rng.uniform(0, math.tau)
        points = [root + normal * (0.05 * math.sin(math.pi * 0.7 * t)) + Vector((0.012 * math.sin(phase + 6 * t), 0, -length * t)) for t in np.linspace(0, 1, 5)]
        beard.strand(points, normal, 0.0125, tone(), HEAD)
beard_mesh = beard.build("Beard")

# ------------------------------------------------------------------------- hat

HAT = (0, 0.16, 1)
hat_normal = Vector(HAT).normalized()
hat_centre = on_head(0.01, -0.005, 3.625)
brim = section(face_tree, hat_centre, hat_normal, 56, 0.028)
right = Vector((1, 0, 0))
rx = max(abs((p - hat_centre).x) for p in brim)
forward = hat_normal.cross(right).normalized()
ry = max(abs((p - hat_centre).dot(forward)) for p in brim)
# The hat stands up, folds over and hangs down on Santa's right, towards the user.
spine_points = [
    hat_centre - hat_normal * 0.02,
    hat_centre + Vector((0.0, 0.03, 0.17)),
    hat_centre + Vector((-0.05, 0.08, 0.32)),
    hat_centre + Vector((-0.19, 0.13, 0.4)),
    hat_centre + Vector((-0.35, 0.14, 0.3)),
    hat_centre + Vector((-0.42, 0.12, 0.12)),
]


def spline(points, t):
    n = len(points) - 1
    i = min(int(t * n), n - 1)
    u = t * n - i
    p0, p1, p2, p3 = (points[max(0, min(n, i + k))] for k in (-1, 0, 1, 2))
    return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u**3)


rows, around = 60, 72
verts, faces = [], []
side_axis = Vector((0, 1, 0))
for r in range(rows + 1):
    t = r / rows
    at = spline(spine_points, t)
    along = (spline(spine_points, min(1, t + 0.01)) - spline(spine_points, max(0, t - 0.01))).normalized()
    side_axis = (side_axis - along * side_axis.dot(along)).normalized()
    cross = side_axis.cross(along).normalized()
    shrink = (1 - t) ** 0.85 * 0.93 + 0.07
    for k in range(around):
        a = k / around * math.tau
        crease = 1 + 0.11 * t * (1 - t) * 4 * noise.noise(Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, t * 9)))
        crease += 0.05 * math.sin(t * 34 + math.cos(a) * 2) * math.exp(-(((t - 0.5) / 0.14) ** 2))
        verts.append(at + (cross * math.cos(a) * rx + side_axis * math.sin(a) * ry) * shrink * 1.0 * crease)
for r in range(rows):
    for k in range(around):
        a, b = r * around, (r + 1) * around
        faces.append((a + k, a + (k + 1) % around, b + (k + 1) % around, b + k))
hat = make_mesh("Hat", verts, faces, velvet, [HEAD] * len(verts))
fur_trim("HatBrim", brim, [(0.062, 0.078, (p - hat_centre).normalized()) for p in brim], True, 4600, lambda _: HEAD, 0.055)
pom_centre = spine_points[-1] + Vector((-0.01, 0, -0.06))
pom = []
for _ in range(900):
    d = Vector(rng.normal(0, 1, 3)).normalized()
    pom.append((pom_centre + d * 0.075, d))
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.08, matrix=Matrix.Translation(pom_centre))
rolls.append(make_mesh("Pom", [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], fleece, [HEAD] * len(bm.verts)))
bm.free()
fluff(trim_hair, pom, None, 1700, 0.06, lambda _: HEAD)
trim_mesh = trim_hair.build("Trim")

# ------------------------------------------------------------------------- mug

mug_material, cocoa = material("Mug", color=srgb("#1f6b45"), rough=0.25), material("Cocoa", color=srgb("#5a3220"), rough=0.3)
grip = Vector((-1.665, 0.06, 2.862))
bm = bmesh.new()
turn = Matrix.Rotation(math.radians(90), 4, "X")  # The opening points to the thumb side.
profile = [(0.0, -0.12), (0.1, -0.12), (0.112, -0.1), (0.118, 0.16), (0.111, 0.168), (0.104, 0.16), (0.1, 0.12)]
rows = [[bm.verts.new(grip + turn @ Vector((r * math.cos(a), r * math.sin(a), z))) for a in np.linspace(0, math.tau, 36, endpoint=False)] for r, z in profile[1:]]
for a, b in zip(rows, rows[1:]):
    for k in range(36):
        bm.faces.new((a[k], a[(k + 1) % 36], b[(k + 1) % 36], b[k]))
bm.faces.new(rows[0][::-1])
bm.verts.index_update()
GRIP = [(PREFIX + "RightHand", 1.0)]
mug = make_mesh("Mug", [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], mug_material, [GRIP] * len(bm.verts))
bm.free()
drink = make_mesh("MugDrink", [grip + turn @ Vector((0.101 * math.cos(a), 0.101 * math.sin(a), 0.13)) for a in np.linspace(0, math.tau, 36, endpoint=False)], [list(range(36))], cocoa, [GRIP] * 36)

# --------------------------------------------------------------- finish meshes


def join(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name


join("Fleece", rolls + [volume])
join("Mug", [mug, drink])
bpy.data.objects.remove(body)
for obj in [o for o in bpy.data.objects if o.type == "MESH"]:
    for modifier in list(obj.modifiers):
        obj.modifiers.remove(modifier)
    obj.parent = arm
    obj.matrix_parent_inverse = Matrix()
    obj.modifiers.new("Armature", "ARMATURE").object = arm
    if obj.name in {"Face", "Gloves"} and obj.data.attributes.get("custom_normal"):
        obj.data.attributes.remove(obj.data.attributes["custom_normal"])

# ------------------------------------------------------------------- animation

REST = {b.name.replace(PREFIX, ""): b.matrix_local.copy() for b in arm.data.bones}
PARENT = {b.name.replace(PREFIX, ""): b.parent.name.replace(PREFIX, "") if b.parent else None for b in arm.data.bones}
ORDER = [b.name.replace(PREFIX, "") for b in arm.data.bones]  # Parents come first.
FINGERS = ("Thumb", "Index", "Middle", "Ring", "Pinky")


def spin(axis, degrees):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def about(point, matrix):
    return Matrix.Translation(point) @ matrix @ Matrix.Translation(-point)


def solve(joints, hands_at, curl, thumbs, lift):
    """Pose the skeleton. joints: turns in degrees (x, y, z). hands_at: wrist targets relative to the chest."""
    carry = {}
    for name in ORDER:
        parent = PARENT[name]
        base = carry[parent] if parent else Matrix()
        pivot = REST[name].to_translation()
        turn = Matrix()
        if name in joints:
            x, y, z = joints[name]
            turn = spin("Z", z) @ spin("Y", y) @ spin("X", x)
        side = "Left" if name.startswith("Left") else "Right" if name.startswith("Right") else None
        s = 1 if side == "Left" else -1
        part = name[len(side):] if side else ""
        if part == "Hand" or part.startswith("Hand"):
            if part[4:] and part[4:-1] in FINGERS:
                joint = int(part[-1])
                amount = curl[side]
                if "Thumb" in part:
                    turn = spin("Z", -s * 18 * amount * (joint > 1)) @ spin("Y", s * 16 * amount)
                else:
                    turn = spin("Y", s * (62 if joint < 3 else 45) * amount)
        carry[name] = base @ about(pivot, turn)
        if name == "Hips":
            carry[name] = Matrix.Translation((0, 0, lift)) @ carry[name]
        if part in {"Arm", "ForeArm"}:
            a = carry[name] @ pivot
            if part == "Arm":
                target = carry["Spine2"] @ Vector(hands_at[side][0])
                pole = carry["Spine2"].to_3x3() @ Vector(hands_at[side][1])
                upper = (REST[side + "ForeArm"].to_translation() - pivot).length
                lower = (REST[side + "Hand"].to_translation() - REST[side + "ForeArm"].to_translation()).length
                reach = target - a
                d = min(reach.length, (upper + lower) * 0.995)
                along = reach.normalized()
                bend = (pole - along * pole.dot(along)).normalized()
                cos = (upper**2 + d**2 - lower**2) / (2 * upper * d)
                goal = along * cos + bend * math.sqrt(max(0, 1 - cos * cos))
                solve.elbow = a + goal * upper
                solve.wrist = a + along * d
            else:
                goal = (solve.wrist - a).normalized()
            child = side + ("ForeArm" if part == "Arm" else "Hand")
            now = (carry[name] @ REST[child].to_translation() - a).normalized()
            carry[name] = about(a, now.rotation_difference(goal).to_matrix().to_4x4()) @ carry[name]
            if part == "ForeArm" and thumbs.get(side):
                # Roll the forearm until the thumb points where it should.
                want = carry["Spine2"].to_3x3() @ Vector(thumbs[side])
                have = carry[name].to_3x3() @ Vector((0, -1, 0))
                want, have = (want - goal * want.dot(goal)), (have - goal * have.dot(goal))
                roll = math.atan2(have.cross(want).dot(goal), have.dot(want))
                carry[name] = about(a, Matrix.Rotation(roll, 4, goal)) @ carry[name]
    return carry


def key(carry, frame):
    for name in ORDER:
        parent = PARENT[name]
        rest_local = (REST[parent].inverted() @ REST[name]) if parent else REST[name]
        now = carry[name] @ REST[name]
        local = rest_local.inverted() @ ((carry[parent] @ REST[parent]).inverted() if parent else Matrix()) @ now
        bone = arm.pose.bones[PREFIX + name]
        location, rotation, _ = local.decompose()
        if bone.rotation_quaternion.dot(rotation) < 0:
            rotation = -rotation
        bone.rotation_quaternion = rotation
        bone.keyframe_insert("rotation_quaternion", frame=frame)
        if name == "Hips":
            bone.location = location
            bone.keyframe_insert("location", frame=frame)


SEATED = {side + part: value for side in ("Left", "Right") for part, value in (("UpLeg", (-82, 0, 0)), ("Leg", (74, 0, 0)))}
w = lambda t, times=1, lag=0: math.sin((t * times - lag) * math.tau)
LEFT_REIN = ((0.24, -0.78, 2.62), (0.9, 0.2, -0.7))
RIGHT_REIN = ((-0.24, -0.78, 2.62), (-0.9, 0.2, -0.7))
UP = (0, 0, 1)


def drive(t):
    tug = 0.035 * w(t, 2)
    joints = {**SEATED, "Spine": (4 + 1.5 * w(t, 2), 0, 0), "Spine1": (2, 0, -4), "Neck": (-2, 0, -4), "Head": (-3 - 1.5 * w(t, 2, 0.1), 0, -10)}
    left, right = LEFT_REIN, RIGHT_REIN
    hands_at = {"Left": ((left[0][0], left[0][1] + tug, left[0][2] + tug), left[1]), "Right": ((right[0][0], right[0][1] - tug, right[0][2] + tug), right[1])}
    return solve(joints, hands_at, {"Left": 1, "Right": 1}, {"Left": UP, "Right": UP}, 0.018 * w(t, 2, 0.05))


def turned(t, extra=None):
    """Sitting still, turned to the user on his right."""
    joints = {
        **SEATED,
        "Spine": (1 + 0.7 * w(t, 2), 0, -16),
        "Spine1": (0, 0, -15),
        "Spine2": (0.6 * w(t, 2, 0.1), 0, -10),
        "Neck": (0, 0, -14),
        "Head": (1.5 * w(t, 1), 2.5 * w(t, 1, 0.2), -20 + 4 * w(t, 1, 0.4)),
    }
    joints.update(extra or {})
    return joints


LEFT_REST = ((0.4, -0.74, 2.6), (0.9, 0.2, -0.7))


def sit(t):
    breath = 0.008 * w(t, 2)
    hands_at = {"Left": LEFT_REST, "Right": ((-0.42, -0.6, 2.36 + breath), (-1, 0.4, -0.3))}
    return solve(turned(t), hands_at, {"Left": 1, "Right": 0.45}, {"Left": UP, "Right": (0.6, -0.4, 0.6)}, breath)


def wave(t):
    swing = w(t, 2)
    hands_at = {"Left": LEFT_REST, "Right": ((-0.98 + 0.06 * swing, 0.12 + 0.13 * swing, 3.42 - 0.02 * abs(swing)), (-0.6, 0.35, -0.9))}
    extra = {"Head": (-2, 5 * w(t, 1), -20), "Spine2": (0, 3 * w(t, 2, 0.1), -10), "RightHand": (0, 0, 0)}
    return solve(turned(t, extra), hands_at, {"Left": 1, "Right": 0.12}, {"Left": UP, "Right": (1, 0, 0.1)}, 0.01 * w(t, 2))


def sip(t):
    # Lowered, up to the moustache, hold, and back down.
    up = float(smoothstep(0.14, 0.3, np.array(t)) * smoothstep(0.72, 0.58, np.array(t)))
    low, high = Vector((-0.5, -0.74, 2.74)), Vector((-0.36, -0.76, 3.16))
    tilt = 26 * float(smoothstep(0.28, 0.4, np.array(t)) * smoothstep(0.64, 0.54, np.array(t)))
    at = low.lerp(high, up)
    extra = {"Head": (-7 * up, 0, -20 + 10 * up), "Neck": (0, 0, -14 + 8 * up)}
    lean = math.radians(tilt)
    thumb = (0.35 * up, math.sin(lean) * 0.9, math.cos(lean))
    return solve(turned(t, extra), {"Left": LEFT_REST, "Right": (tuple(at), (-1, -0.15, -0.35))}, {"Left": 1, "Right": 0.62}, {"Left": UP, "Right": thumb}, 0.006 * w(t, 2))


def record(name, frames, motion):
    arm.animation_data_create()
    action = bpy.data.actions.new(name)
    arm.animation_data.action = action
    for bone in arm.pose.bones:
        bone.matrix_basis = Matrix()
    for frame in range(frames + 1):
        key(motion(frame / frames), frame)
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, action).name = name
    track.mute = True
    arm.animation_data.action = None


bpy.context.scene.render.fps = FPS
record("drive", 40, drive)
record("sit", 150, sit)
record("wave", 44, wave)
record("drink", 150, sip)
for bone in arm.pose.bones:
    bone.matrix_basis = Matrix()
for name in ("Icosphere",):
    if name in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[name])

bpy.ops.wm.save_as_mainfile(filepath=OUT.replace(".glb", ".blend"), copy=True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format="GLB", export_image_format="WEBP", export_image_quality=88,
    export_animation_mode="NLA_TRACKS", export_vertex_color="MATERIAL",
)
print("DONE", OUT)
