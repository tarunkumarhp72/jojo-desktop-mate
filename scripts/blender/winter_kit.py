"""Shared helpers for the Christmas models."""

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector


def smoothstep(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (np.asarray(b, float) - a) * t[..., None]


def srgb(hex_color):
    return np.array([int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)])


def position_map(obj, size):
    """Rest position of every texel, by filling each triangle in UV space."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers["UVMap"].data
    out = np.full((size, size, 3), np.nan)
    for tri in mesh.loop_triangles:
        a, b, c = (np.array(uv[i].uv) * size for i in tri.loops)
        pa, pb, pc = (np.array(mesh.vertices[i].co) for i in tri.vertices)
        lo = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1
        hi = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
        lo, hi = np.clip(lo, 0, size - 1), np.clip(hi, 0, size - 1)
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9:
            continue
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5)
        u = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / det
        v = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / det
        inside = (u > -0.15) & (v > -0.15) & (u + v < 1.15)
        ys, xs = np.nonzero(inside)
        uu, vv = u[inside][:, None], v[inside][:, None]
        out[ys + lo[1], xs + lo[0]] = pa + uu * (pb - pa) + vv * (pc - pa)
    return out


def box_blur(img, radius):
    for axis in (0, 1):
        pad = [(0, 0), (0, 0)]
        pad[axis] = (radius + 1, radius)
        total = np.cumsum(np.pad(img, pad, mode="edge"), axis=axis)
        n = img.shape[axis]
        window = 2 * radius + 1
        img = (np.take(total, np.arange(window, n + window), axis) - np.take(total, np.arange(n), axis)) / window
    return img


def material(name, base=None, normal=None, color=None, rough=0.8, metal=0.0, vertex=False, strength=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    if color is not None:
        shader.inputs["Base Color"].default_value = (*[c**2.2 for c in color], 1)
    if base:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = base
        links.new(tex.outputs[0], shader.inputs["Base Color"])
    if vertex:
        attribute = nodes.new("ShaderNodeVertexColor")
        attribute.layer_name = "Color"
        links.new(attribute.outputs[0], shader.inputs["Base Color"])
    if normal:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = normal
        tex.image.colorspace_settings.name = "Non-Color"
        node = nodes.new("ShaderNodeNormalMap")
        node.inputs["Strength"].default_value = strength
        links.new(tex.outputs[0], node.inputs["Color"])
        links.new(node.outputs[0], shader.inputs["Normal"])
    return mat


def make_mesh(name, verts, faces, mat, weights, normals=None, colours=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.use_smooth = True
    if colours is not None:
        layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        flat = np.ones((len(verts), 4), dtype=np.float32)
        flat[:, :3] = np.asarray(colours) ** 2.2
        layer.data.foreach_set("color", flat.ravel())
    if normals is not None:
        mesh.normals_split_custom_set_from_vertices(normals)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    groups = {}
    for i, weight in enumerate(weights):
        for bone, w in weight:
            if bone not in groups:
                groups[bone] = obj.vertex_groups.new(name=bone)
            groups[bone].add([i], w, "REPLACE")
    return obj


def solid(shapes, voxel, smooth, name):
    """Melt ellipsoids and tapered limbs into one smooth surface."""
    bm = bmesh.new()
    for shape in shapes:
        if shape[0] == "ball":
            _, centre, radii = shape
            matrix = Matrix.Translation(centre) @ Matrix.Diagonal((*radii, 1))
            bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=24, radius=1, matrix=matrix)
        else:
            _, a, b, ra, rb = shape
            a, b = Vector(a), Vector(b)
            turn = (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
            bmesh.ops.create_cone(
                bm, cap_ends=True, segments=36, radius1=ra, radius2=rb, depth=(b - a).length,
                matrix=Matrix.Translation((a + b) / 2) @ turn,
            )
            for at, r in ((a, ra), (b, rb)):
                bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=r, matrix=Matrix.Translation(at))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new("Remesh", "REMESH")
    modifier.mode, modifier.voxel_size = "VOXEL", voxel
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    modifier = obj.modifiers.new("Smooth", "SMOOTH")
    modifier.iterations, modifier.factor = smooth, 0.5
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj
