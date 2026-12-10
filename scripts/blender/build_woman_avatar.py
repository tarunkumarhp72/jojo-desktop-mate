"""Build jojo-desktop-mate's Woman_01 avatar from `new-avatar-content - 2/Woman_01.fbx`."""

from __future__ import annotations

import math
import os
import sys
import tempfile
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
import build_animations as bp
from weight_cleanup import clean_weights

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FBX_PATH = os.path.join(REPO_ROOT, "new-avatar-content - 2", "Woman_01.fbx")
TEX_ZIP = os.path.join(REPO_ROOT, "new-avatar-content - 2", "Woman_01.fbm.zip")
SOURCES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sources")
MICHELLE_PATH = os.path.join(SOURCES, "Michelle.glb")
WORK_DIR = os.path.join(tempfile.gettempdir(), "woman01-build")
CLEAN_SOURCE_PATH = os.path.join(SOURCES, "Woman_01-rigged.glb")
OUTPUT_PATH = os.path.join(REPO_ROOT, "src", "renderer", "public", "models", "character-woman.glb")

os.makedirs(WORK_DIR, exist_ok=True)
with zipfile.ZipFile(TEX_ZIP, "r") as zf:
    zf.extractall(WORK_DIR)

tex_dir = os.path.join(WORK_DIR, "Woman_01.fbm")
basecolor_path = os.path.join(tex_dir, "Woman_01_basecolor.jpg")
normal_path = os.path.join(tex_dir, "Woman_01_normal.jpg")
roughness_path = os.path.join(tex_dir, "Woman_01_roughness.jpg")

bpy.ops.wm.read_factory_settings(use_empty=True)

# 1. Import Mixamo armature from Michelle.glb (remove Michelle mesh, keep skeleton)
bpy.ops.import_scene.gltf(filepath=MICHELLE_PATH)
arm_obj = None
for obj in list(bpy.data.objects):
    if obj.type == "ARMATURE":
        arm_obj = obj
    else:
        bpy.data.objects.remove(obj, do_unlink=True)

if arm_obj is None:
    raise RuntimeError("No armature found in Michelle.glb")

bpy.context.view_layer.update()
arm_bones_z = [(arm_obj.matrix_world @ b.head_local).z for b in arm_obj.data.bones] + [
    (arm_obj.matrix_world @ b.tail_local).z for b in arm_obj.data.bones
]
arm_z_min, arm_z_max = min(arm_bones_z), max(arm_bones_z)
arm_h = arm_z_max - arm_z_min
print("ARMATURE world Z:", round(arm_z_min, 3), round(arm_z_max, 3), "scale:", arm_obj.scale[:])

# 2. Import Woman_01.fbx, orient facing -Y (Blender forward), scale to 1.78m, decimate
bpy.ops.import_scene.fbx(filepath=FBX_PATH)
woman = bpy.data.objects["Woman_01"]

# Woman_01 in FBX is already upright (Z: 0..1) and rotated +90 deg around Z (arm span along Y); rotate -90 deg on Z to face -Y
woman.rotation_euler = (math.radians(90), 0.0, math.radians(-90))
bpy.context.view_layer.objects.active = woman
woman.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

xs = [v.co.x for v in woman.data.vertices]
ys = [v.co.y for v in woman.data.vertices]
zs = [v.co.z for v in woman.data.vertices]
h = max(zs) - min(zs)
scale_f = 1.66 / h if h > 1e-5 else 1.0
cx = (min(xs) + max(xs)) / 2.0
cy = (min(ys) + max(ys)) / 2.0
z0 = min(zs)
for v in woman.data.vertices:
    v.co.x = (v.co.x - cx) * scale_f
    v.co.y = (v.co.y - cy) * scale_f
    v.co.z = (v.co.z - z0) * scale_f
woman.data.update()

# Decimate to ~22k tris for fast real-time desktop rendering
dec = woman.modifiers.new(name="Decimate", type="DECIMATE")
dec.ratio = 0.025
bpy.context.view_layer.objects.active = woman
bpy.ops.object.modifier_apply(modifier=dec.name)

# 3. Wire textures (resize to 1024px so GLB stays lightweight)
mat = woman.data.materials[0] if woman.data.materials else bpy.data.materials.new("Woman_01")
mat.use_nodes = True
nodes = mat.node_tree.nodes
links = mat.node_tree.links
nodes.clear()
out = nodes.new("ShaderNodeOutputMaterial")
bsdf = nodes.new("ShaderNodeBsdfPrincipled")
links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

def load_tex(path: str, colorspace: str):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = colorspace
    if img.size[0] > 1024 or img.size[1] > 1024:
        img.scale(1024, 1024)
    img.pack()
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    return tex

t_col = load_tex(basecolor_path, "sRGB")
links.new(t_col.outputs["Color"], bsdf.inputs["Base Color"])
t_rough = load_tex(roughness_path, "Non-Color")
links.new(t_rough.outputs["Color"], bsdf.inputs["Roughness"])
t_norm = load_tex(normal_path, "Non-Color")
norm_node = nodes.new("ShaderNodeNormalMap")
links.new(t_norm.outputs["Color"], norm_node.inputs["Color"])
links.new(norm_node.outputs["Normal"], bsdf.inputs["Normal"])

# 4. Build a clean-length copy of the armature (arm_heat) + watertight Voxel Remesh proxy
# so Blender's Bone Heat Weighting sees anatomical bone lengths instead of 24m glTF leaf tails.
arm_heat = arm_obj.copy()
arm_heat.data = arm_obj.data.copy()
arm_heat.name = "Armature_Heat"
bpy.context.collection.objects.link(arm_heat)

bpy.context.view_layer.objects.active = arm_heat
bpy.ops.object.select_all(action="DESELECT")
arm_heat.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for eb in arm_heat.data.edit_bones:
    if len(eb.children) == 1:
        eb.tail = eb.children[0].head.copy()
    elif len(eb.children) > 1:
        avg = sum((c.head for c in eb.children), Vector((0.0, 0.0, 0.0))) / len(eb.children)
        if (avg - eb.head).length > 1e-3:
            eb.tail = avg
    else:
        if eb.length > 8.0:
            eb.length = 5.0  # 5cm in arm_obj 0.01 scale
bpy.ops.object.mode_set(mode="OBJECT")

proxy = woman.copy()
proxy.data = woman.data.copy()
proxy.name = "Woman_01_Proxy"
bpy.context.collection.objects.link(proxy)

remesh = proxy.modifiers.new(name="VoxelRemesh", type="REMESH")
remesh.mode = "VOXEL"
remesh.voxel_size = 0.012
bpy.context.view_layer.objects.active = proxy
bpy.ops.object.select_all(action="DESELECT")
proxy.select_set(True)
bpy.ops.object.modifier_apply(modifier=remesh.name)

bpy.ops.object.select_all(action="DESELECT")
proxy.select_set(True)
arm_heat.select_set(True)
bpy.context.view_layer.objects.active = arm_heat
bpy.ops.object.parent_set(type="ARMATURE_AUTO", keep_transform=True)

# Create matching vertex groups on Woman_01 and transfer weights from proxy in world space via KDTree
from mathutils.kdtree import KDTree

for vg in proxy.vertex_groups:
    if vg.name not in woman.vertex_groups:
        woman.vertex_groups.new(name=vg.name)

proxy_vg_names = {vg.index: vg.name for vg in proxy.vertex_groups}
woman_vgs = {vg.name: vg for vg in woman.vertex_groups}

weighted_proxy_verts = [
    (i, proxy.matrix_world @ v.co)
    for i, v in enumerate(proxy.data.vertices)
    if sum(g.weight for g in v.groups) > 1e-4
]
kd = KDTree(len(weighted_proxy_verts))
for k, (_, co) in enumerate(weighted_proxy_verts):
    kd.insert(co, k)
kd.balance()

for v in woman.data.vertices:
    _, k, _ = kd.find(woman.matrix_world @ v.co)
    p_idx = weighted_proxy_verts[k][0]
    for g in proxy.data.vertices[p_idx].groups:
        if g.weight > 1e-4:
            woman_vgs[proxy_vg_names[g.group]].add([v.index], g.weight, "REPLACE")

bpy.data.objects.remove(proxy, do_unlink=True)
bpy.data.objects.remove(arm_heat, do_unlink=True)

bpy.context.view_layer.objects.active = woman
bpy.ops.object.select_all(action="DESELECT")
woman.select_set(True)
bpy.ops.object.vertex_group_limit_total(limit=4)
bpy.ops.object.vertex_group_normalize_all(lock_active=False)

# Nearest-vertex transfer leaves some collar/thumb vertices on far-away bones.
print(f"Dropped {clean_weights(woman, arm_obj)} far-bone weights")

# Parent Woman_01 to the original untouched arm_obj using the transferred weights
woman.parent = arm_obj
woman.matrix_parent_inverse = arm_obj.matrix_world.inverted()
arm_mod = woman.modifiers.new(name="Armature", type="ARMATURE")
arm_mod.object = arm_obj

non_empty_vg = len([vg for vg in woman.vertex_groups])
weighted_verts = sum(1 for v in woman.data.vertices if len(v.groups) > 0)
print(f"Skinning complete: {non_empty_vg} vertex groups, {weighted_verts}/{len(woman.data.vertices)} weighted verts")

bpy.ops.export_scene.gltf(filepath=CLEAN_SOURCE_PATH, export_format="GLB", export_animations=False)

# 5. Bake all 10 companion animations onto Woman_01
bp.SOURCE_PATH = CLEAN_SOURCE_PATH
bp.OUTPUT_PATH = OUTPUT_PATH
bp.CLIPS = bp.FULL_CLIPS
bp.main()
