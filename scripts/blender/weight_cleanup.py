"""
Drop skin weights that point at a bone far away from the vertex.

The woman avatar's weights come from a voxel proxy via nearest-vertex lookup,
which leaves collar vertices bound 100% to the forearm and thumb vertices
missing the hand. Those vertices get dragged across the scene once the arm
moves. A weight is kept only if its bone is about as close to the vertex as
the nearest bone; the rest goes to the remaining groups, then a light smooth.

    blender -b -P scripts/blender/weight_cleanup.py -- in.glb out.glb
"""

from __future__ import annotations

import sys

import bpy
from mathutils import Vector

SLACK = 0.06  # metres a bone may be further away than the nearest one


def bone_segments(arm_obj) -> dict[str, tuple[Vector, Vector]]:
    mw = arm_obj.matrix_world
    segs = {}
    for bone in arm_obj.data.bones:
        head = mw @ bone.head_local
        kids = [mw @ c.head_local for c in bone.children]
        if kids:
            tail = sum(kids, Vector()) / len(kids)
            if (tail - head).length < 1e-4:
                tail = head + (mw.to_3x3() @ (bone.tail_local - bone.head_local)).normalized() * 0.05
        else:
            direction = (mw.to_3x3() @ (bone.tail_local - bone.head_local)).normalized()
            tail = head + direction * 0.05
        segs[bone.name] = (head, tail)
    return segs


def seg_dist(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    t = 0.0 if ab.length_squared < 1e-12 else max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (a + ab * t - p).length


def smooth(mesh_obj, groups: dict, factor: float = 0.5) -> None:
    """Blend each vertex's bone weights halfway toward its edge neighbours' average."""
    verts = mesh_obj.data.vertices
    weights = [{g.group: g.weight for g in v.groups if g.group in groups} for v in verts]
    neighbours: list[list[int]] = [[] for _ in verts]
    for e in mesh_obj.data.edges:
        a, b = e.vertices
        neighbours[a].append(b)
        neighbours[b].append(a)
    for i, ns in enumerate(neighbours):
        if not ns:
            continue
        avg: dict[int, float] = {}
        for n in ns:
            for g, w in weights[n].items():
                avg[g] = avg.get(g, 0.0) + w / len(ns)
        for g in set(avg) | set(weights[i]):
            w = (1 - factor) * weights[i].get(g, 0.0) + factor * avg.get(g, 0.0)
            if w > 1e-3:
                groups[g].add([i], w, "REPLACE")
            elif g in weights[i]:
                groups[g].remove([i])


def clean_weights(mesh_obj, arm_obj, slack: float = SLACK, smooth_repeat: int = 2) -> int:
    segs = bone_segments(arm_obj)
    deform = {b.name for b in arm_obj.data.bones if b.use_deform}
    groups = {vg.index: vg for vg in mesh_obj.vertex_groups if vg.name in segs and vg.name in deform}
    by_name = {vg.name: vg for vg in groups.values()}
    removed = 0
    for v in mesh_obj.data.vertices:
        p = mesh_obj.matrix_world @ v.co
        dists = {name: seg_dist(p, *segs[name]) for name in by_name}
        nearest = min(dists, key=dists.get)
        limit = dists[nearest] + slack
        kept = 0.0
        for g in list(v.groups):
            vg = groups.get(g.group)
            if vg is None or g.weight <= 0:
                continue
            if dists[vg.name] > limit:
                vg.remove([v.index])
                removed += 1
            else:
                kept += g.weight
        if kept < 1e-4:
            by_name[nearest].add([v.index], 1.0, "REPLACE")

    for _ in range(smooth_repeat):
        smooth(mesh_obj, groups)

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.vertex_group_limit_total(group_select_mode="BONE_DEFORM", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="BONE_DEFORM", lock_active=False)
    return removed


if __name__ == "__main__":
    src, dst = sys.argv[sys.argv.index("--") + 1 :][:2]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for obj in [o for o in bpy.data.objects if o.type == "MESH" and o.vertex_groups]:
        print(f"[weights] {obj.name}: dropped {clean_weights(obj, arm)} far-bone weights")
    bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_animations=False)
