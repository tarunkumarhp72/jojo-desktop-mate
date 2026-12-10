"""Build jojo-desktop-mate's 4K Remy avatar with crisp PBR materials and masculine animations."""

from __future__ import annotations

import os
import re
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import build_animations as bp

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FBX_PATH = os.path.join(REPO_ROOT, "character.fbx")
SOURCE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sources", "Remy.glb")
TEX_DIR = os.path.join(tempfile.gettempdir(), "pixelmate-blender", "remy-tex")
CLEAN_SOURCE_PATH = os.path.join(tempfile.gettempdir(), "pixelmate-blender", "Remy-4k-clean.glb")
OUTPUT_PATH = os.path.join(REPO_ROOT, "src", "renderer", "public", "models", "character-remy.glb")


def extract_fbx_pngs(fbx_path: str, out_dir: str) -> dict[str, str]:
    """Extract lossless embedded Mixamo PNG textures (including Opacity & Gloss) from FBX."""
    os.makedirs(out_dir, exist_ok=True)
    data = open(fbx_path, "rb").read()
    sig = b"\x89PNG\r\n\x1a\n"
    iend = b"IEND\xaeB\x60\x82"
    pos = 0
    extracted: dict[str, str] = {}
    while True:
        i = data.find(sig, pos)
        if i == -1:
            break
        j = data.find(iend, i)
        if j == -1:
            break
        chunk = data[i : j + 8]
        ctx = data[max(0, i - 400) : i].decode("latin1", "ignore")
        names = re.findall(r"Remy_[\w]+\.png", ctx)
        if names:
            name = names[-1]
            dest = os.path.join(out_dir, name)
            with open(dest, "wb") as f:
                f.write(chunk)
            extracted[name] = dest
        pos = j + 8
    return extracted


def _pixels_rgba(img: bpy.types.Image) -> np.ndarray:
    w, h = img.size
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    return arr.reshape((h, w, 4))


def _image_from_rgba(name: str, rgba: np.ndarray, colorspace: str) -> bpy.types.Image:
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).astype(np.float32).ravel())
    img.pack()
    return img


def _upscale_2x_crisp(img: bpy.types.Image, sharpen: float = 0.25) -> None:
    """Scale 2x and apply subtle unsharp masking in numpy so textures stay crisp at 4K/2K."""
    w, h = img.size
    img.scale(w * 2, h * 2)
    if sharpen <= 0.0:
        return
    arr = _pixels_rgba(img)
    rgb = arr[:, :, :3]
    padded = np.pad(rgb, ((1, 1), (1, 1), (0, 0)), mode="edge")
    blur = (
        padded[:-2, 1:-1]
        + padded[2:, 1:-1]
        + padded[1:-1, :-2]
        + padded[1:-1, 2:]
        + 4.0 * rgb
    ) / 8.0
    arr[:, :, :3] = np.clip(rgb + sharpen * (rgb - blur), 0.0, 1.0)
    img.pixels.foreach_set(arr.ravel())


def build_roughness_image(
    name: str,
    gloss_path: str,
    rough_min: float,
    rough_max: float,
    upscale_2x: bool = False,
) -> bpy.types.Image:
    raw = bpy.data.images.load(gloss_path)
    raw.colorspace_settings.name = "Non-Color"
    if upscale_2x:
        raw.scale(raw.size[0] * 2, raw.size[1] * 2)
    arr = _pixels_rgba(raw)
    # Mixamo gloss -> PBR roughness: higher gloss means lower roughness.
    rough = np.clip(1.0 - arr[:, :, 0], rough_min, rough_max)
    out = np.zeros_like(arr)
    out[:, :, 0] = 1.0  # R (unused/AO)
    out[:, :, 1] = rough  # G (glTF roughness channel)
    out[:, :, 2] = 0.0  # B (glTF metallic = 0)
    out[:, :, 3] = 1.0
    bpy.data.images.remove(raw)
    return _image_from_rgba(name, out, "Non-Color")


def build_masked_diffuse(
    name: str,
    diffuse_path: str,
    opacity_path: str,
    upscale_2x: bool = False,
) -> bpy.types.Image:
    diff = bpy.data.images.load(diffuse_path)
    diff.colorspace_settings.name = "sRGB"
    opac = bpy.data.images.load(opacity_path)
    opac.colorspace_settings.name = "Non-Color"
    if upscale_2x:
        _upscale_2x_crisp(diff, sharpen=0.25)
        opac.scale(opac.size[0] * 2, opac.size[1] * 2)
    d_arr = _pixels_rgba(diff)
    o_arr = _pixels_rgba(opac)
    d_arr[:, :, 3] = o_arr[:, :, 0]
    bpy.data.images.remove(diff)
    bpy.data.images.remove(opac)
    return _image_from_rgba(name, d_arr, "sRGB")


def build_pbr_material(
    mat_name: str,
    diffuse_img: bpy.types.Image,
    rough_img: bpy.types.Image,
    normal_path: str,
    *,
    upscale_normal_2x: bool = False,
    alpha_mask: bool = False,
    alpha_cutoff: float = 0.35,
    double_sided: bool = False,
    normal_strength: float = 0.75,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(mat_name) or bpy.data.materials.new(mat_name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    if alpha_mask:
        mat.blend_method = "CLIP"
        mat.alpha_threshold = alpha_cutoff
    else:
        mat.blend_method = "OPAQUE"

    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 0.0
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_col = nt.nodes.new("ShaderNodeTexImage")
    tex_col.image = diffuse_img
    nt.links.new(tex_col.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha_mask:
        nt.links.new(tex_col.outputs["Alpha"], bsdf.inputs["Alpha"])

    # Separate RGB from ORM image so glTF exporter reads Green -> Roughness, Blue -> Metallic (0).
    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    tex_orm.image = rough_img
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    norm_img = bpy.data.images.load(normal_path)
    norm_img.colorspace_settings.name = "Non-Color"
    if upscale_normal_2x:
        norm_img.scale(norm_img.size[0] * 2, norm_img.size[1] * 2)
    norm_img.pack()
    tex_norm = nt.nodes.new("ShaderNodeTexImage")
    tex_norm.image = norm_img
    norm_node = nt.nodes.new("ShaderNodeNormalMap")
    norm_node.inputs["Strength"].default_value = normal_strength
    nt.links.new(tex_norm.outputs["Color"], norm_node.inputs["Color"])
    nt.links.new(norm_node.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def main() -> None:
    if not os.path.exists(FBX_PATH):
        raise FileNotFoundError(FBX_PATH)
    if not os.path.exists(SOURCE_PATH):
        raise FileNotFoundError(SOURCE_PATH)

    tex = extract_fbx_pngs(FBX_PATH, TEX_DIR)
    print(f"[remy] extracted {len(tex)} lossless textures from {os.path.basename(FBX_PATH)}")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SOURCE_PATH)

    for obj in list(bpy.data.objects):
        if obj.type not in ("MESH", "ARMATURE") or obj.name == "Icosphere":
            bpy.data.objects.remove(obj, do_unlink=True)

    # Clear imported fbx2gltf materials & images; rebuild with lossless 4K/2K PBR + Opacity.
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)

    body_diff = bpy.data.images.load(tex["Remy_Body_Diffuse.png"])
    body_diff.colorspace_settings.name = "sRGB"
    _upscale_2x_crisp(body_diff, sharpen=0.25)  # 2048 -> 4096 (4K)
    # Slightly tone down bright fair-skin diffuse so studio rim/fill lights preserve facial definition.
    b_arr = _pixels_rgba(body_diff)
    b_arr[:, :, :3] = np.clip(b_arr[:, :, :3] * 0.86, 0.0, 1.0)
    body_diff.pixels.foreach_set(b_arr.ravel())
    body_diff.pack()

    body_orm = build_roughness_image("Remy_Body_ORM", tex["Remy_Body_Gloss.png"], 0.68, 0.88, upscale_2x=True)
    eyelash_diff = build_masked_diffuse(
        "Remy_Eyelash_RGBA", tex["Remy_Body_Diffuse.png"], tex["Remy_Body_Opacity.png"], upscale_2x=False
    )
    eyelash_orm = build_roughness_image("Remy_Eyelash_ORM", tex["Remy_Body_Gloss.png"], 0.65, 0.85, upscale_2x=False)

    hair_diff = build_masked_diffuse(
        "Remy_Hair_RGBA", tex["Remy_Hair_Diffuse.png"], tex["Remy_Hair_Opacity.png"], upscale_2x=True
    )
    hair_orm = build_roughness_image("Remy_Hair_ORM", tex["Remy_Hair_Gloss.png"], 0.55, 0.82, upscale_2x=True)

    top_diff = bpy.data.images.load(tex["Remy_Top_Diffuse.png"])
    top_diff.colorspace_settings.name = "sRGB"
    _upscale_2x_crisp(top_diff, sharpen=0.25)  # 1024 -> 2048
    top_diff.pack()
    top_orm = build_roughness_image("Remy_Top_ORM", tex["Remy_Top_Gloss.png"], 0.75, 0.94, upscale_2x=True)

    bottom_diff = bpy.data.images.load(tex["Remy_Bottom_Diffuse.png"])
    bottom_diff.colorspace_settings.name = "sRGB"
    _upscale_2x_crisp(bottom_diff, sharpen=0.25)  # 1024 -> 2048
    bottom_diff.pack()
    bottom_orm = build_roughness_image("Remy_Bottom_ORM", tex["Remy_Bottom_Gloss.png"], 0.72, 0.92, upscale_2x=True)

    shoes_diff = bpy.data.images.load(tex["Remy_Shoes_Diffuse.png"])
    shoes_diff.colorspace_settings.name = "sRGB"
    _upscale_2x_crisp(shoes_diff, sharpen=0.25)  # 1024 -> 2048
    shoes_diff.pack()
    shoes_orm = build_roughness_image("Remy_Shoes_ORM", tex["Remy_Shoes_Gloss.png"], 0.45, 0.82, upscale_2x=True)

    mats = {
        "Bodymat": build_pbr_material("Bodymat", body_diff, body_orm, tex["Remy_Body_Normal.png"], upscale_normal_2x=True, normal_strength=0.65),
        "Eyelashmat": build_pbr_material("Eyelashmat", eyelash_diff, eyelash_orm, tex["Remy_Body_Normal.png"], alpha_mask=True, alpha_cutoff=0.45, double_sided=True, normal_strength=0.35),
        "Hairmat": build_pbr_material("Hairmat", hair_diff, hair_orm, tex["Remy_Hair_Normal.png"], upscale_normal_2x=True, alpha_mask=True, alpha_cutoff=0.35, double_sided=True, normal_strength=0.6),
        "Topmat": build_pbr_material("Topmat", top_diff, top_orm, tex["Remy_Top_Normal.png"], upscale_normal_2x=True, normal_strength=0.7),
        "Bottommat": build_pbr_material("Bottommat", bottom_diff, bottom_orm, tex["Remy_Bottom_Normal.png"], upscale_normal_2x=True, normal_strength=0.75),
        "Shoesmat": build_pbr_material("Shoesmat", shoes_diff, shoes_orm, tex["Remy_Shoes_Normal.png"], upscale_normal_2x=True, normal_strength=0.75),
        "Eyesmat": build_pbr_material("Eyesmat", body_diff, build_roughness_image("Remy_Eyes_ORM", tex["Remy_Body_Gloss.png"], 0.08, 0.16, upscale_2x=False), tex["Remy_Body_Normal.png"], normal_strength=0.25),
    }

    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        for idx, slot in enumerate(obj.material_slots):
            if obj.name == "Eyes":
                obj.data.materials[idx] = mats["Eyesmat"]
            elif slot.material and slot.material.name in mats:
                obj.data.materials[idx] = mats[slot.material.name]

    os.makedirs(os.path.dirname(CLEAN_SOURCE_PATH), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=CLEAN_SOURCE_PATH,
        export_format="GLB",
        export_animations=False,
        export_image_format="WEBP",
        export_image_quality=92,
    )

    # Bake all 11 companion animations with masculine posture & stride.
    bp.MALE_STYLE = True
    bp.SOURCE_PATH = CLEAN_SOURCE_PATH
    bp.OUTPUT_PATH = OUTPUT_PATH
    bp.CLIPS = bp.FULL_CLIPS

    # Patch export_image_format inside bp.main() via scene render settings or re-export WEBP:
    # bp.main() calls export_scene.gltf with default AUTO; let's re-write OUTPUT_PATH with WEBP if needed
    # or override export via a small wrapper? Actually let's check how fast & small AUTO vs WEBP is!
    bp.main()

    # Re-pack final GLB with WebP textures so 4K/2K stays fast and compact (~8-12 MB).
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=OUTPUT_PATH)
    tmp_out = OUTPUT_PATH + ".webp.glb"
    bpy.ops.export_scene.gltf(
        filepath=tmp_out,
        export_format="GLB",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_nla_strips=False,
        export_bake_animation=False,
        export_optimize_animation_size=False,
        export_apply=False,
        export_image_format="WEBP",
        export_image_quality=92,
    )
    shutil.move(tmp_out, OUTPUT_PATH)
    print(f"[remy] final 4K WebP GLB: {OUTPUT_PATH} ({os.path.getsize(OUTPUT_PATH)} bytes)")


if __name__ == "__main__":
    main()
