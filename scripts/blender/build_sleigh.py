"""Build Santa's sleigh with its sack of presents.

    blender -b -P scripts/blender/build_sleigh.py -- out.glb

Uses Santa's units and faces -Y, so he sits in it without any offset.
"""

import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from winter_kit import make_mesh, material, solid, srgb  # noqa: E402

OUT = sys.argv[sys.argv.index("--") + 1]
rng = np.random.default_rng(3)
bpy.ops.wm.read_factory_settings(use_empty=True)

paint = material("Paint", color=srgb("#a80f1c"), rough=0.22)
inside = material("Inside", color=srgb("#5d1016"), rough=0.7)
gold = material("Brass", color=srgb("#e3b04b"), rough=0.2, metal=1.0)
velvet = material("GreenVelvet", color=srgb("#17492f"), rough=0.8)
burlap = material("Sack", color=srgb("#8f6a42"), rough=0.95)
rope = material("Rope", color=srgb("#d9bd86"), rough=0.9)
pine = material("Pine", vertex=True, rough=0.8)
lamp = {name: material("Lamp" + name, color=srgb(c), rough=0.25) for name, c in (("Warm", "#ffc65c"), ("Red", "#ff4a3d"), ("Blue", "#5cb8ff"))}
for mat in lamp.values():
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Emission Color"].default_value = shader.inputs["Base Color"].default_value
    shader.inputs["Emission Strength"].default_value = 1.4


def curve(points, t):
    n = len(points) - 1
    i = min(int(t * n), n - 1)
    u = t * n - i
    p0, p1, p2, p3 = (Vector(points[max(0, min(n, i + k))]) for k in (-1, 0, 1, 2))
    return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u**3)


# Side view as (forward, height): the lower edge and the swept upper edge.
LOWER = [(-1.62, 1.35), (-1.35, 0.98), (-0.5, 0.86), (0.5, 0.84), (1.35, 0.96), (1.86, 1.4), (2.02, 1.95)]
UPPER = [(-2.05, 3.15), (-1.5, 2.86), (-0.7, 2.5), (0.15, 2.2), (1.0, 2.16), (1.72, 2.5), (2.32, 3.0)]


def side_point(s, v, sign, lift=0.0):
    low, high = curve(LOWER, s), curve(UPPER, s)
    p = low.lerp(high, v)
    # The body swells outwards and draws in towards the front.
    half = (0.66 + 0.3 * math.sin(v * math.pi * 0.5)) * (1 - 0.26 * max(0, s - 0.6) ** 1.2 / 0.33)
    return Vector((sign * (half + lift), -p.x, p.y))


def tube(name, path, radius, mat, around=12, closed=False, flat=1.0, taper=False):
    verts, faces, n = [], [], len(path)
    up = Vector((0, 0, 1))
    for i, p in enumerate(path):
        a = path[(i - 1) % n] if closed or i else path[0]
        b = path[(i + 1) % n] if closed or i < n - 1 else path[-1]
        along = (b - a).normalized()
        side = along.cross(up)
        side = side.normalized() if side.length > 0.05 else along.cross(Vector((1, 0, 0))).normalized()
        top = side.cross(along).normalized()
        t = i / max(1, n - 1)
        r = radius * (math.sin(math.pi * min(1, max(0, 0.06 + t * 0.88))) ** 0.6 if taper else 1)
        for k in range(around):
            c = k / around * math.tau
            verts.append(p + side * math.cos(c) * r * flat + top * math.sin(c) * r)
    for i in range(n if closed else n - 1):
        for k in range(around):
            a, b = i * around, ((i + 1) % n) * around
            faces.append((a + k, a + (k + 1) % around, b + (k + 1) % around, b + k))
    if not closed:
        faces += [tuple(range(around))[::-1], tuple((n - 1) * around + k for k in range(around))]
    return make_mesh(name, verts, faces, mat, [[]] * len(verts))


S, V = 72, 18
shell = []
for lift, mat in ((0.0, paint), (-0.055, inside)):
    verts, faces = [], []
    for sign in (-1, 1):
        for i in range(S + 1):
            for j in range(V + 1):
                s = i / S if lift == 0 else 0.025 + 0.95 * i / S
                verts.append(side_point(s, j / V, sign, lift))
    block = (S + 1) * (V + 1)
    at = lambda side, i, j: side * block + i * (V + 1) + j
    for side in (0, 1):
        for i in range(S):
            for j in range(V):
                quad = (at(side, i, j), at(side, i + 1, j), at(side, i + 1, j + 1), at(side, i, j + 1))
                faces.append(quad if (side == 1) == (lift == 0) else quad[::-1])
    for i in range(S):  # Floor
        quad = (at(0, i, 0), at(0, i + 1, 0), at(1, i + 1, 0), at(1, i, 0))
        faces.append(quad if lift == 0 else quad[::-1])
    for end in (0, S):  # Back and dashboard
        for j in range(V):
            quad = (at(0, end, j), at(1, end, j), at(1, end, j + 1), at(0, end, j + 1))
            faces.append(quad if (end == S) == (lift == 0) else quad[::-1])
    obj = make_mesh("Shell", verts, faces, mat, [[]] * len(verts))
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if lift:
        for face in bm.faces:
            face.normal_flip()
        for vert in bm.verts:
            vert.co.z += 0.02 if vert.co.z < 1.2 else 0
    bm.to_mesh(obj.data)
    bm.free()
    shell.append(obj)

# Rolled brass edge all the way round, a second line below it, and one at the floor.
rim = [side_point(s, 1, 1, -0.027) for s in np.linspace(0, 1, 60)]
across = [side_point(1, 1, 1, -0.027).lerp(side_point(1, 1, -1, -0.027), t) + Vector((0, -0.05 * math.sin(t * math.pi), 0.1 * math.sin(t * math.pi))) for t in np.linspace(0, 1, 14)[1:-1]]
other = [side_point(s, 1, -1, -0.027) for s in np.linspace(1, 0, 60)]
back = [side_point(0, 1, -1, -0.027).lerp(side_point(0, 1, 1, -0.027), t) + Vector((0, 0, 0.16 * math.sin(t * math.pi))) for t in np.linspace(0, 1, 14)[1:-1]]
tube("Rim", rim + across + other + back, 0.052, gold, closed=True)
for sign in (-1, 1):
    tube("Line", [side_point(s, 0.8, sign, 0.004) for s in np.linspace(0.03, 0.97, 60)], 0.014, gold, 8)
    tube("Line", [side_point(s, 0.06, sign, 0.004) for s in np.linspace(0.02, 0.98, 60)], 0.024, gold, 8)

# ------------------------------------------------- scrollwork painted in brass


def spiral(cx, cy, turns, size, start, hand):
    for t in np.linspace(0, 1, 34):
        a = start + hand * t * turns * math.tau
        r = size * (1 - t) ** 0.8
        yield cx + math.cos(a) * r * 0.29, cy + math.sin(a) * r


for sign in (-1, 1):
    for mirror in (-1, 1):
        middle = 0.5
        for spot, size, start, hand in ((0.13, 0.24, math.pi, 1), (0.3, 0.17, 0.0, -1)):
            pts = [(middle + mirror * (x - 0.0), y) for x, y in spiral(spot, 0.42, 1.35, size, start, hand)]
            tube("Scroll", [side_point(min(0.97, max(0.03, x)), y, sign, 0.012) for x, y in pts], 0.021, gold, 8, taper=True)
        stem = [(middle + mirror * t, 0.42 + 0.17 * math.sin(t * 15)) for t in np.linspace(0.02, 0.41, 40)]
        tube("Stem", [side_point(x, y, sign, 0.008) for x, y in stem], 0.017, gold, 8, taper=True)

# --------------------------------------------------------------------- runners

RUNNER = [(-2.15, 0.12), (-1.4, 0.06), (0, 0.05), (1.3, 0.06), (2.1, 0.24), (2.62, 0.72), (2.66, 1.18), (2.4, 1.38), (2.16, 1.24), (2.2, 1.04), (2.34, 1.05)]
for sign in (-1, 1):
    path = [Vector((sign * 0.7, -p.x, p.y)) for p in (curve([Vector((*q, 0)) for q in RUNNER], t) for t in np.linspace(0, 1, 90))]
    tube("Runner", path, 0.052, gold, 12, flat=0.8)
    for f, lean in ((-1.2, -0.12), (0.1, 0.0), (1.3, 0.14)):
        top = side_point(0.5 + f * 0.27, 0.0, sign)
        foot = Vector((sign * 0.7, -(f + lean), 0.08))
        for way in (-1, 1):
            bow = [foot.lerp(top, t) + Vector((0, way * 0.17 * math.sin(math.pi * t), 0)) for t in np.linspace(0, 1, 18)]
            tube("Strut", bow, 0.032, gold, 8)
for f in (-1.2, 0.1, 1.3):
    tube("Axle", [Vector((x, -f - 0.02, 0.09)) for x in np.linspace(-0.7, 0.7, 4)], 0.028, gold, 8)

# ------------------------------------------------------------------------ seat


def cushion(name, origin, across_v, up_v, out_v, nx, ny, w, h, puff):
    """Buttoned upholstery: soft diamonds with a dimple at every button."""
    verts, faces, cols, rows = [], [], nx * 8, ny * 8
    for j in range(rows + 1):
        for i in range(cols + 1):
            u, v = i / cols, j / rows
            a, b = u * nx + v * ny, u * nx - v * ny
            soft = (abs(math.sin(a * math.pi)) * abs(math.sin(b * math.pi))) ** 0.4
            edge = min(1, 9 * min(u, 1 - u)) * min(1, 9 * min(v, 1 - v))
            verts.append(origin + across_v * (u - 0.5) * w + up_v * v * h + out_v * (0.05 + puff * soft) * edge**0.5)
    for j in range(rows):
        for i in range(cols):
            a = j * (cols + 1) + i
            faces.append((a, a + 1, a + cols + 2, a + cols + 1))
    obj = make_mesh(name, verts, faces, velvet, [[]] * len(verts))
    return obj


X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
lean = Vector((0, 0.2, 1)).normalized()
forward = Vector((0, -1, 0.2)).normalized()
cushion("Backrest", Vector((0, 0.62, 1.6)), X, lean, forward, 5, 5, 1.62, 1.5, 0.09)
cushion("Seat", Vector((0, 0.66, 1.62)), X, -Y, Z, 5, 4, 1.6, 1.35, 0.06)
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0.0, 1.38)) @ Matrix.Diagonal((1.4, 1.3, 0.5, 1)))
bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0.86, 2.3)) @ Matrix.Rotation(-0.2, 4, "X") @ Matrix.Diagonal((1.6, 0.14, 1.52, 1)))
make_mesh("Bench", [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], inside, [[]] * len(bm.verts))
bm.free()
top = Vector((0, 0.62, 1.6)) + lean * 1.52
tube("SeatRail", [top + X * x + Z * 0.13 * math.cos(x / 0.82 * math.pi / 2) + Y * 0.02 for x in np.linspace(-0.82, 0.82, 24)], 0.05, gold)

# ------------------------------------------------------------ sack and presents

sack = solid(
    [
        ("ball", Vector((0, 1.32, 2.2)), (0.72, 0.42, 0.72)),
        ("ball", Vector((0, 1.34, 2.75)), (0.6, 0.4, 0.55)),
        ("ball", Vector((0.05, 1.36, 3.12)), (0.46, 0.36, 0.3)),
    ],
    0.028, 8, "Sack",
)
for vert in sack.data.vertices:
    p = vert.co
    angle = math.atan2(p.y - 1.34, p.x)
    gather = math.exp(-(((p.z - 3.12) / 0.16) ** 2))
    vert.co += vert.normal * (0.03 * math.sin(angle * 17 + 2 * p.z) * gather + 0.045 * noise.noise(Vector((p.x * 4, p.y * 4, p.z * 1.7))))
sack.data.materials.append(burlap)
for poly in sack.data.polygons:
    poly.use_smooth = True
# The open mouth: a thick turned-over hem.
mouth = [Vector((0.05 + 0.47 * math.cos(a), 1.36 + 0.36 * math.sin(a), 3.27 + 0.03 * math.sin(a * 5))) for a in np.linspace(0, math.tau, 60, endpoint=False)]
tube("Hem", mouth, 0.075, burlap, 10, closed=True)
tube("Tie", [Vector((0.05 + (p.x - 0.05) * 1.08, 1.36 + (p.y - 1.36) * 1.08, 3.11)) for p in mouth], 0.026, rope, 8, closed=True)


def present(centre, size, turn, tilt, wrap, band):
    place = Matrix.Translation(centre) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(tilt, 4, "X")
    x, y, z = size

    def box(scale, mat, bevel):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*scale, 1)))
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES")
        bm.verts.index_update()
        make_mesh("Present", [place @ v.co for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], mat, [[]] * len(bm.verts))
        bm.free()

    box((x, y, z), wrap, 0.012)
    box((x * 0.2, y * 1.02, z * 1.02), band, 0.004)
    box((x * 1.02, y * 0.2, z * 1.02), band, 0.004)
    for side in (-1, 1):
        for depth in (0.0, 0.7):
            loop = []
            for t in np.linspace(0, math.tau, 24, endpoint=False):
                r = 0.11 * (1 - math.cos(t))
                loop.append(place @ Vector((side * r * math.cos(depth), side * r * math.sin(depth) + 0.05 * math.sin(t), z * 0.5 + 0.085 * abs(math.sin(t / 2)) + 0.045 * math.sin(t))))
            tube("Bow", loop, 0.017, band, 6, closed=True, flat=2.0)


wrap = {n: material("Wrap" + n, color=srgb(c), rough=0.35) for n, c in (("Green", "#1d7a4a"), ("Blue", "#2b5fa8"), ("Cream", "#f3e8d2"), ("Red", "#c4202e"))}
present(Vector((-0.17, 1.24, 3.44)), (0.36, 0.34, 0.38), 0.3, 0.1, wrap["Green"], gold)
present(Vector((0.25, 1.3, 3.4)), (0.32, 0.3, 0.42), -0.35, -0.08, wrap["Blue"], wrap["Cream"])
present(Vector((0.05, 1.54, 3.46)), (0.36, 0.26, 0.44), 0.05, -0.14, wrap["Cream"], wrap["Red"])
# A candy cane, striped by alternating short pieces.
cane = [Vector((-0.4, 1.42, 3.2 + 0.5 * t)) for t in np.linspace(0, 1, 14)]
cane += [Vector((-0.4 - 0.11 * (1 - math.cos(a)), 1.42, 3.7 + 0.11 * math.sin(a))) for a in np.linspace(0.2, math.pi * 1.1, 12)]
for i in range(len(cane) - 1):
    tube("Cane", [cane[i], cane[i + 1]], 0.036, wrap["Red"] if i % 2 else wrap["Cream"], 12)

# --------------------------------------------------------------------- garland

verts, faces, normals, colours = [], [], [], []
spots = []
for sign in (-1, 1):
    for i in range(1500):
        s = rng.uniform(0.02, 0.97)
        swag = 0.10 * abs(math.sin(s * math.pi * 5))
        centre = side_point(s, 0.99 - swag, sign, 0.05)
        around = Vector(rng.normal(0, 1, 3)).normalized()
        base = centre + around * 0.035
        way = (around + Vector((sign * 0.4, rng.normal(0, 0.5), -0.1))).normalized()
        length = rng.uniform(0.08, 0.15)
        side = way.cross(Vector(rng.normal(0, 1, 3))).normalized() * 0.011
        k = len(verts)
        verts += [base - side, base + side, base + way * length]
        normals += [around, around, way]
        tint = srgb("#1f5a37") * rng.uniform(0.6, 1.35)
        colours += [tint * 0.7, tint * 0.7, np.clip(tint * 1.25, 0, 1)]
        faces.append((k, k + 1, k + 2))
    for i, s in enumerate(np.linspace(0.05, 0.94, 17)):
        spots.append((side_point(s, 0.98 - 0.10 * abs(math.sin(s * math.pi * 5)), sign, 0.12), list(lamp.values())[i % 3]))
make_mesh("Garland", verts, faces, pine, [[]] * len(verts), normals, colours)
for centre, mat in spots:
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=0.044, matrix=Matrix.Translation(centre) @ Matrix.Diagonal((1, 1, 1.35, 1)))
    make_mesh("Light", [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], mat, [[]] * len(bm.verts))
    bm.free()

# One mesh per material keeps the draw calls low.
groups = {}
for obj in [o for o in bpy.data.objects if o.type == "MESH"]:
    groups.setdefault(obj.data.materials[0].name, []).append(obj)
for name, objects in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    objects[0].name = name
    objects[0].data.name = name

bpy.ops.wm.save_as_mainfile(filepath=OUT.replace(".glb", ".blend"), copy=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_vertex_color="MATERIAL")
print("DONE", OUT)
