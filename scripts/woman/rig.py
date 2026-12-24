"""Joints inside the limbs, weights, eyelids, mouth and expressions for the woman avatar.

  python scripts/woman/rig.py <work dir of mesh.py> <any earlier character-woman.glb> rigged.glb
  node scripts/retarget-clips.mjs src/renderer/public/models/character-remy.glb rigged.glb \\
    src/renderer/public/models/character-woman.glb 5

The earlier file only gives the list of bones. Expressions are the shapes blink, smile, open and
brows; src/renderer/src/avatar/scene/faceLayer.ts plays them. Needs numpy, scipy and Pillow.
"""
import io, json, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.sparse import coo_matrix
Image.MAX_IMAGE_PIXELS = None
work, old, out = sys.argv[1:4]

def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)

# ---- mesh, in glTF axes (y up, z to the front)
d = np.load(f'{work}/low.npz')
turn = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
place, faces = turn(d['co']).astype(float), d['vi']
corner = np.concatenate([faces.reshape(-1, 1), np.round(d['uv'] * 8192).astype(int), np.round(turn(d['n']) * 50).astype(int)], 1)
_, first, index = np.unique(corner, axis=0, return_index=True, return_inverse=True)
index = index.reshape(-1)
owner = faces.reshape(-1)[first]                    # welded vertex behind each split one
uv = d['uv'][first].astype('f4'); normal = turn(d['n'])[first].astype('f4')
color = np.asarray(Image.open(f'{work}/color.png').convert('RGB'))
size = color.shape[0]
px = np.clip((d['uv'][:, 0] * size).astype(int), 0, size - 1); py = np.clip(((1 - d['uv'][:, 1]) * size).astype(int), 0, size - 1)
rgb = np.zeros((len(place), 3)); count = np.zeros(len(place)); np.add.at(rgb, faces.reshape(-1), color[py, px] / 255.); np.add.at(count, faces.reshape(-1), 1); rgb /= count[:, None]
x, y, z = place.T; side = np.where(x >= 0, 1, -1); ax = abs(x)
light = rgb.mean(1); warm = rgb[:, 0] - rgb[:, 2]
dark = (light < .3) & (warm < .08) & (y < 1.40)                   # jacket and trousers
neighbours = coo_matrix((np.ones(len(faces) * 6), (np.r_[faces[:, 0], faces[:, 1], faces[:, 2], faces[:, 1], faces[:, 2], faces[:, 0]], np.r_[faces[:, 1], faces[:, 2], faces[:, 0], faces[:, 0], faces[:, 1], faces[:, 2]])), shape=(len(place),) * 2).tocsr(); neighbours.data[:] = 1

# ---- joints, inside the limbs
J = {'Hips': (0, .965, -.012), 'Spine': (0, 1.04, -.014), 'Spine1': (0, 1.13, -.018), 'Spine2': (0, 1.215, -.024), 'Neck': (0, 1.325, -.03), 'Head': (0, 1.402, -.012), 'HeadTop_End': (0, 1.6, -.012)}
L = {'Shoulder': (.025, 1.305, -.022), 'Arm': (.135, 1.268, -.022), 'ForeArm': (.342, 1.220, -.044), 'Hand': (.543, 1.207, -.032),
     'UpLeg': (.085, .9, -.012), 'Leg': (.094, .475, -.01), 'Foot': (.1, .085, -.05), 'ToeBase': (.1, .022, .062), 'Toe_End': (.1, .02, .14)}
FINGERS = {'Index': ((.604, 1.204, -.009), (.673, 1.186, -.002)), 'Middle': ((.602, 1.206, -.026), (.684, 1.188, -.027)), 'Ring': ((.600, 1.205, -.043), (.677, 1.186, -.050)), 'Pinky': ((.599, 1.200, -.060), (.659, 1.185, -.071))}
chains = {n: [np.add(a, np.subtract(b, a) * t) for t in (0, .46, .74, 1)] for n, (a, b) in FINGERS.items()}
chains['Thumb'] = [np.array(q) for q in ((.558, 1.190, -.004), (.577, 1.182, .010), (.591, 1.172, .017), (.606, 1.161, .024))]
for n, s in (('Left', 1), ('Right', -1)):
    m = np.array([s, 1, 1])
    for k, v in L.items(): J[n + k] = np.multiply(v, m)
    for k, c in chains.items():
        for i, v in enumerate(c): J[f'{n}Hand{k}{i + 1}'] = v * m

# ---- weights, one part after another
W = {}
def give(name, share):
    W[name] = W.get(name, 0) + share
left = np.where(x >= 0, 1., 0.)
arm = smooth(.112, .178, ax + .35 * np.clip(y - 1.26, -.05, .08)) * smooth(1.10, 1.175, y + .5 * np.clip(ax - .15, 0, .2)) * (y > 1.05)
arm = np.where((y > 1.345) & ~dark, 0, arm)           # hair and neck
elbow = smooth(.300, .384, ax)
leg = smooth(.955, .845, y) * (y < 1.0)
split = np.clip(.5 + x / .05, 0, 1) * np.where(y > .8, 1, 0) + np.where(y > .8, 0, left)   # the seat belongs to both legs
knee = smooth(.55, .40, y)
shoe = (y < .115) & (light > .5)
toe = smooth(.045, .085, z) * shoe
hair = (warm > .04) & (light < .62) & (y > 1.33) & ((ax > .062) | (y > 1.42))
neck = smooth(1.30, 1.35, y) * ~dark * ~hair * (ax < .075)
head = np.where(hair, 1, smooth(1.375, 1.41, y + .35 * np.clip(z - .02, 0, .08)) * ~dark)
clavicle = .55 * smooth(.03, .12, ax) * smooth(1.2, 1.29, y) * (1 - arm) * (1 - np.maximum(neck, head))
trunk = (1 - arm) * (1 - leg) * (1 - np.maximum(neck, head)) - clavicle * (1 - leg)
bands = [('Hips', .9), ('Spine', 1.05), ('Spine1', 1.135), ('Spine2', 1.215)]
b1, b2, b3 = smooth(.985, 1.05, y), smooth(1.075, 1.14, y), smooth(1.155, 1.225, y)
give('Hips', trunk * (1 - b1)); give('Spine', trunk * b1 * (1 - b2)); give('Spine1', trunk * b2 * (1 - b3)); give('Spine2', trunk * b3)
top = np.maximum(neck, head) * (1 - arm)
give('Head', top * head); give('Neck', top * (1 - head))
for n, on in (('Left', left), ('Right', 1 - left)):
    half = split if n == 'Left' else 1 - split
    give(n + 'Shoulder', clavicle * on)
    give(n + 'Arm', arm * on * (1 - elbow)); give(n + 'ForeArm', arm * on * elbow)
    give(n + 'UpLeg', leg * half * (1 - knee)); give(n + 'Leg', leg * half * knee * ~shoe)
    give(n + 'Foot', leg * half * shoe * (1 - toe)); give(n + 'ToeBase', leg * half * toe)
names = list(W); M = np.stack([np.asarray(W[n], float) * np.ones(len(place)) for n in names], 1); M /= M.sum(1, keepdims=True)
# Even it out along the surface; shoes, hair and head stay stiff.
stiff = shoe | hair | (y > 1.42)
degree = np.asarray(neighbours.sum(1)).ravel()
for _ in range(14):
    M = np.where(stiff[:, None], M, .5 * M + .5 * (neighbours @ M) / degree[:, None])

# ---- hands: each finger on its own joints, the sleeve on the forearm
allnames = names + [f'{n}Hand{t}' for n in ('Left', 'Right') for t in [''] + [f'{k}{i}' for k in chains for i in (1, 2, 3)]]
M = np.concatenate([M, np.zeros((len(place), len(allnames) - len(names)))], 1); at = {n: i for i, n in enumerate(allnames)}
for n, s in (('Left', 1), ('Right', -1)):
    start = int(np.argmin(np.linalg.norm(place - J[f'{n}HandMiddle4'], axis=1))); hand = {start}; queue = [start]
    while queue:
        for o in neighbours[queue.pop()].indices:
            if o not in hand and x[o] * s > .52 and not dark[o]: hand.add(o); queue.append(o)
    print(n, len(hand), 'points in the hand')
    for v in hand:
        spot = place[v] * [s, 1, 1]; best = None
        for name, c in chains.items():
            for a, b in zip(c, c[1:]):
                t = np.clip(np.dot(spot - a, b - a) / np.dot(b - a, b - a), 0, 1); gap = np.linalg.norm(spot - a - t * (b - a))
                if best is None or gap < best[0]: best = (gap, name)
        gap, name = best; c = chains[name]; line = (c[3] - c[0]) / np.linalg.norm(c[3] - c[0]); along = np.dot(spot - c[0], line); marks = [np.dot(q - c[0], line) for q in c]
        bent = smooth(0, .02, along) * smooth(.03, .02, gap) if name == 'Thumb' else smooth(-.004, .016, along)
        second, third = smooth(-.006, .006, along - marks[1]), smooth(-.005, .005, along - marks[2]); lower = 1 - smooth(.540, .556, spot[0])
        M[v] = 0; M[v, at[n + 'ForeArm']] = lower; M[v, at[n + 'Hand']] = (1 - lower) * (1 - bent)
        M[v, at[f'{n}Hand{name}1']] = (1 - lower) * bent * (1 - second); M[v, at[f'{n}Hand{name}2']] = (1 - lower) * bent * second * (1 - third); M[v, at[f'{n}Hand{name}3']] = (1 - lower) * bent * second * third

# ---- skeleton from the old file, with the joints moved
data = open(old, 'rb').read(); n = struct.unpack_from('<I', data, 12)[0]; src = json.loads(data[20:20 + n]); nodes = src['nodes']
parent = {c: i for i, node in enumerate(nodes) for c in node.get('children', [])}
bone = {node['name'].split(':')[-1]: i for i, node in enumerate(nodes) if 'name' in node}
def local(node):
    qx, qy, qz, w = node.get('rotation', (0, 0, 0, 1)); m = np.eye(4)
    m[:3, :3] = np.array([[1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * w), 2 * (qx * qz + qy * w)], [2 * (qx * qy + qz * w), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * w)], [2 * (qx * qz - qy * w), 2 * (qy * qz + qx * w), 1 - 2 * (qx * qx + qy * qy)]]) * node.get('scale', (1, 1, 1))
    m[:3, 3] = node.get('translation', (0, 0, 0)); return m
def world(i): return world(parent[i]) @ local(nodes[i]) if i in parent else local(nodes[i])
def depth(i): return 1 + depth(parent[i]) if i in parent else 0
for name in sorted((k for k in J if k in bone), key=lambda k: depth(bone[k])):
    i = bone[name]; nodes[i]['translation'] = (np.linalg.inv(world(parent[i])) @ np.append(J[name], 1))[:3].tolist()
skin = src['skins'][0]; joint = {nodes[i]['name'].split(':')[-1]: k for k, i in enumerate(skin['joints'])}
missing = [k for k in allnames if k not in joint]; print('missing joints', missing)
order = np.argsort(-M, 1)[:, :4]; w4 = np.take_along_axis(M, order, 1); w4[w4 < .004] = 0; w4 /= w4.sum(1, keepdims=True)
j4 = np.array([joint[k] for k in allnames])[order]; j4[w4 == 0] = 0
inverse = np.stack([np.linalg.inv(world(i)).T for i in skin['joints']]).astype('f4')

# ---- textures: fill the gaps between the islands, so nothing dark bleeds in
def filled(img, empty):
    where = ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True); return img[tuple(where)]
def packed(img, size, quality):
    b = io.BytesIO(); Image.fromarray(img).resize((size, size), Image.LANCZOS).save(b, 'JPEG', quality=quality, subsampling=0); return b.getvalue()
empty = color.max(2) < 4
normals = np.asarray(Image.open(f'{work}/normal.png').convert('RGB')).copy(); normals[normals[..., 2] < 150] = (128, 128, 255)
empty2 = np.asarray(Image.fromarray(empty).resize(normals.shape[:2], Image.NEAREST)); normals[empty2] = (128, 128, 255)
rough = np.asarray(Image.open(f'{work}/rough.png').convert('L')); emptyr = np.asarray(Image.fromarray(empty).resize(rough.shape, Image.NEAREST)); rough = filled(rough, emptyr)
orm = np.stack([np.full_like(rough, 255), np.clip(rough, 165, 255), np.zeros_like(rough)], -1)
images = [packed(filled(color, empty), 2048, 92), packed(normals, 2048, 88), packed(orm, 512, 85)]

# ---- write
blob = bytearray(); views = []; accessors = []
def view(raw, target=None):
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), **({'target': target} if target else {})}); blob.extend(raw); return len(views) - 1
def accessor(a, kind, comp, target=None, bounds=False):
    e = {'bufferView': view(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': kind}
    if bounds: e['min'], e['max'] = a.min(0).tolist(), a.max(0).tolist()
    accessors.append(e); return len(accessors) - 1
attributes = {'POSITION': accessor(place[owner].astype('f4'), 'VEC3', 5126, 34962, True), 'NORMAL': accessor(normal, 'VEC3', 5126, 34962), 'TEXCOORD_0': accessor(np.stack([uv[:, 0], 1 - uv[:, 1]], 1).astype('f4'), 'VEC2', 5126, 34962),
              'JOINTS_0': accessor(j4[owner].astype('u1'), 'VEC4', 5121, 34962), 'WEIGHTS_0': accessor(w4[owner].astype('f4'), 'VEC4', 5126, 34962)}
indices = accessor(index.astype('u4'), 'SCALAR', 5125, 34963); ibm = accessor(inverse.reshape(-1, 16), 'MAT4', 5126)
skin['inverseBindMatrices'] = ibm
gltf = {k: src[k] for k in ('asset', 'scene', 'scenes', 'nodes', 'skins')}
gltf['asset'] = {'version': '2.0', 'generator': 'jojo'}
gltf['meshes'] = [{'name': 'Woman', 'primitives': [{'attributes': attributes, 'indices': indices, 'material': 0}]}]
gltf['images'] = [{'bufferView': view(b), 'mimeType': 'image/jpeg', 'name': n} for b, n in zip(images, ('color', 'normal', 'roughness'))]
gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987}]
gltf['textures'] = [{'source': i, 'sampler': 0} for i in range(3)]
gltf['materials'] = [{'name': 'Woman', 'doubleSided': True, 'normalTexture': {'index': 1, 'scale': .8}, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'metallicRoughnessTexture': {'index': 2}}}]
gltf['accessors'], gltf['bufferViews'], gltf['buffers'] = accessors, views, [{'byteLength': len(blob)}]
# ---- the face: shapes the skin can take, eyelids to close, and the inside of the mouth
SHAPES = ['blink', 'smile', 'open', 'brows']
mm = .001
bump = lambda cx, cy, sx, sy: np.exp(-((x / mm - cx) / sx) ** 2 - ((y / mm - cy) / sy) ** 2)
front = smooth(.0, .035, z) * (y > 1.385) * (y < 1.53)
LIP = 1426.2                                          # height of the line between the lips
delta = {k: np.zeros((len(place), 3)) for k in SHAPES}
for s in (1, -1):
    corner_ = bump(22 * s, 1427, 11, 10) * front; cheek = bump(36 * s, 1448, 15, 13) * front
    delta['smile'] += np.stack([s * 3.4 * corner_ + s * .8 * cheek, 5.6 * corner_ + 2.8 * cheek, -1.8 * corner_ + 1.8 * cheek], 1) * mm
    brow = bump(30 * s, 1498, 17, 8) * front
    delta['brows'] += np.stack([0 * brow, 3.0 * brow, 0 * brow], 1) * mm
delta['smile'] += np.stack([0 * x, -1.2 * bump(0, 1424, 11, 7) * front, 0 * x], 1) * mm
OPENING = 7.5
def gap(px):                                         # how far the lower lip drops, along the mouth
    return OPENING * np.clip(1 - (px / 20.5) ** 2, 0, 1) ** .75
below = smooth(LIP + .6, LIP - .6, y / mm)
jaw = below * front * smooth(1383, 1400, y / mm)
lip = gap(np.clip(x / mm, -20.5, 20.5)) * smooth(1404, 1420, y / mm)
chin = 4.6 * np.exp(-((x / mm) / 34) ** 2) * (1 - .15 * smooth(1404, 1420, y / mm))
delta['open'] += np.stack([0 * x, -np.maximum(lip, chin * np.clip(1 - .0 * x, 0, 1) * smooth(24, 14, abs(x / mm) * (y / mm > 1418))) * jaw, -1.2 * jaw * np.exp(-((x / mm) / 30) ** 2)], 1) * mm

tri = place[faces]; ahead = tri[(tri[:, :, 2].mean(1) > .02) & (tri[:, :, 1].min(1) > 1.38) & (tri[:, :, 1].max(1) < 1.53)]
def surface(px, py):
    """Height of the face towards the viewer at a point, in metres."""
    a, b, c = ahead[:, 0], ahead[:, 1], ahead[:, 2]
    det = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1]); det[abs(det) < 1e-12] = 1e-12
    u = ((b[:, 1] - c[:, 1]) * (px - c[:, 0]) + (c[:, 0] - b[:, 0]) * (py - c[:, 1])) / det; v = ((c[:, 1] - a[:, 1]) * (px - c[:, 0]) + (a[:, 0] - c[:, 0]) * (py - c[:, 1])) / det
    ok = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    return float((u * a[:, 2] + v * b[:, 2] + (1 - u - v) * c[:, 2])[ok].max())
part = {'p': [], 'uv': [], 'tri': [], 'blink': [], 'open': []}
def sheet(shut, away, uvbox, shape):
    """A small grid of points: out of sight at rest, in place when the shape is on."""
    rows, cols = shut.shape[:2]; base = len(part['p'])
    for r in range(rows):
        for c in range(cols):
            part['p'].append(away[r, c]); part['uv'].append((uvbox[0] + (uvbox[2] - uvbox[0]) * c / (cols - 1), uvbox[1] + (uvbox[3] - uvbox[1]) * r / (rows - 1)))
            for k in ('blink', 'open'): part[k].append(shut[r, c] - away[r, c] if k == shape else np.zeros(3))
            if r + 1 < rows and c + 1 < cols: i = base + r * cols + c; part['tri'] += [(i, i + cols, i + 1), (i + 1, i + cols, i + cols + 1)]
LIDS = [([(-48.5, 1484), (-43, 1486), (-39, 1488.4), (-35, 1489.9), (-31, 1490.1), (-27, 1489), (-23, 1486.6), (-20, 1483.6), (-17.6, 1480.8)], [(-47.5, 1483), (-43, 1482.4), (-39, 1480.3), (-35, 1479), (-31, 1478.6), (-27, 1478.9), (-23, 1479.8), (-20, 1479.9), (-17.8, 1480.4)]),
        ([(13.6, 1480.8), (19, 1484.3), (23, 1487.9), (27, 1489.6), (31, 1490.2), (35, 1489.4), (39, 1487.6), (43, 1485.3), (48.5, 1483.4)], [(14, 1480.2), (19, 1479.9), (23, 1479.3), (27, 1478.7), (31, 1478.6), (35, 1479.1), (39, 1480.4), (43, 1482.2), (48, 1482.8)])]
for upper, lower in LIDS:
    u, l = np.array(upper), np.array(lower); xs = np.linspace(max(u[0, 0], l[0, 0]), min(u[-1, 0], l[-1, 0]), 19)
    top_, low_ = np.interp(xs, u[:, 0], u[:, 1]) + .5, np.interp(xs, l[:, 0], l[:, 1]) - .3
    shut = np.array([[(px, t + (b - t) * r / 7, 0) for px, t, b in zip(xs, top_, low_)] for r in range(8)]) * mm
    for q in shut.reshape(-1, 3): q[2] = surface(q[0], q[1])
    shut[..., 2] += .0007
    # Rolled up into a line at rest: nothing to see.
    away = np.repeat(shut[:1], 8, 0).copy(); sheet(shut, away, (0, 0, .5, 1), 'blink')
xs = np.linspace(-19.5, 19.5, 21); drop = gap(xs)
rest = np.array([[(px, LIP, 0) for px in xs] for r in range(6)]) * mm
for q in rest.reshape(-1, 3): q[2] = surface(q[0], q[1])
shut = rest.copy(); shut[..., 1] -= drop[None] * np.linspace(0, 1, 6)[:, None] * mm; shut[..., 1] += .0003; shut[..., 2] += .0004 - .0008 * np.linspace(0, 1, 6)[:, None]
rest = np.repeat(shut[:1], 6, 0).copy(); sheet(shut, rest, (.5, 0, 1, 1), 'open')

# skin from her own lid, with lashes along the lower edge; teeth above a dark mouth
near = lambda px, py: np.median(rgb[(abs(x / mm - px) < 7) & (abs(y / mm - py) < 1.6) & (z > .02)], 0) * 255
skinlid = (near(-31, 1492.6) + near(31, 1492.6)) / 2; print('lid colour', skinlid.round())
paint = np.zeros((128, 256, 3)); yy, xx = np.mgrid[0:128, 0:128] / 127.
shade = .60 + .22 * smooth(0, .45, yy) - .10 * smooth(.6, .85, yy) - .10 * abs(2 * xx - 1) ** 3
cheek_ = (near(-30, 1462) + near(30, 1462)) / 2; tone = (.45 * skinlid + .55 * cheek_) * np.array([.93, .95, .98])
# Out of the shadow of the upper lashes, down to the lower ones.
down = smooth(-.05, .42, yy)[..., None]; paint[:, :128] = (np.array([74, 50, 44]) * (1 - down) + tone * down) * (shade + .14)[..., None]
rnd = np.random.default_rng(3); lash = .83 + .05 * np.repeat(rnd.random(64), 2)[None, :] - .03 * np.sin(np.pi * xx)
paint[:, :128] = np.where((yy > lash)[..., None], (44, 30, 28), paint[:, :128])
paint[:, 128:] = np.array([64, 20, 24]) * (1.1 - .5 * yy)[..., None]
teeth = np.exp(-((xx - .5) / .3) ** 6)[..., None] * smooth(.40, .30, yy)[..., None] * smooth(.02, .08, yy)[..., None]; paint[:, 128:] = paint[:, 128:] * (1 - teeth) + np.array([226, 214, 206]) * teeth
from PIL import ImageFilter
b = io.BytesIO(); Image.fromarray(paint.clip(0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(.8)).save(b, 'JPEG', quality=92, subsampling=0)

def sparse(values):
    """A shape moves few points; only those are stored."""
    moved = np.nonzero(np.abs(values).max(1) > 2e-5)[0]
    e = {'componentType': 5126, 'count': len(values), 'type': 'VEC3', 'min': np.minimum(values.min(0), 0).tolist(), 'max': np.maximum(values.max(0), 0).tolist()}
    if len(moved): e['sparse'] = {'count': len(moved), 'indices': {'bufferView': view(moved.astype('u2').tobytes()), 'componentType': 5123}, 'values': {'bufferView': view(values[moved].astype('f4').tobytes())}}
    accessors.append(e); return len(accessors) - 1
prim = gltf['meshes'][0]['primitives'][0]; prim['targets'] = [{'POSITION': sparse(delta[k][owner].astype('f4'))} for k in SHAPES]
q = np.array(part['p'], 'f4'); n = len(q); heads = np.zeros((n, 4), 'u1'); heads[:, 0] = joint['Head']; full = np.zeros((n, 4), 'f4'); full[:, 0] = 1
extra = {'POSITION': accessor(q, 'VEC3', 5126, 34962, True), 'NORMAL': accessor(np.tile(np.array([0, .15, .99], 'f4'), (n, 1)), 'VEC3', 5126, 34962), 'TEXCOORD_0': accessor(np.array(part['uv'], 'f4'), 'VEC2', 5126, 34962), 'JOINTS_0': accessor(heads, 'VEC4', 5121, 34962), 'WEIGHTS_0': accessor(full, 'VEC4', 5126, 34962)}
gltf['images'].append({'bufferView': view(b.getvalue()), 'mimeType': 'image/jpeg', 'name': 'lids and mouth'}); gltf['textures'].append({'source': 3, 'sampler': 0})
gltf['materials'].append({'name': 'Lids and mouth', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 3}, 'metallicFactor': 0, 'roughnessFactor': .75}})
zero = np.zeros((n, 3), 'f4')
gltf['meshes'][0]['primitives'].append({'attributes': extra, 'indices': accessor(np.array(part['tri'], 'u4').reshape(-1), 'SCALAR', 5125, 34963), 'material': 1, 'targets': [{'POSITION': sparse(np.array(part[k], 'f4') if k in part else zero)} for k in SHAPES]})
gltf['meshes'][0]['weights'] = [0] * len(SHAPES); gltf['meshes'][0]['extras'] = {'targetNames': SHAPES}
print('moved points', {k: int((np.abs(delta[k]).max(1) > 2e-5).sum()) for k in SHAPES}, 'lid and mouth points', n)

np.savez(f'{work}/rigged.npz', place=place, owner=owner, faces=faces, uv=uv, index=index)
def write(path):
    while len(blob) % 4: blob.append(0)
    gltf['buffers'][0]['byteLength'] = len(blob); text = json.dumps(gltf, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(text) + len(blob), len(text), 0x4E4F534A) + text + struct.pack('<II', len(blob), 0x004E4942) + blob)
write(out); print('points', len(place), 'split', len(owner), 'triangles', len(faces), 'bytes', 28 + len(blob), 'textures', [len(b) for b in images])
