#!/usr/bin/env python3
"""Prepare 4 compressed, Cesium + Three.js compatible drone GLB models.

Run with Blender 5.2+ background:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python \
    designs/prototypes/skytrack-mission-studio/scripts/prepare-drone-glbs.py

Outputs (under src/assets/drones/models/):
  - mini-pro-v6.glb
  - dji-matrice-4-series.glb
  - dji-air-2s.glb
  - dji-matrice-t300.glb

Every output GLB uses:
  - glTF 2.0 binary (.glb) with EXT_meshopt_compression for compact geometry
    and high CAD edge fidelity (decoded natively by Cesium and Three.js MeshoptDecoder)
  - Real-world meter scale (1 unit = 1 m)
  - Y-up, +X forward (nose/camera pointing +X), +Z right, centered near (0, 0, 0)
  - 4 articulated rotor nodes named prop1..prop4 (FR, FL, RL, RR) pivoted at
    each motor shaft hub so rotating around local Y spins symmetrically with
    zero physical clipping or wobble.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
APP_ROOT = SCRIPT_DIR.parent
REPO_ROOT = APP_ROOT.parents[2]
OUT_DIR = APP_ROOT / "src/assets/drones/models"

SRC_MINIPRO = (
    REPO_ROOT
    / "designs/3d-assets/MiniProV6_New_PropGuard_PLA_TEXTURED/source/blender/MiniProV6_New_PropGuard_PLA_preview.glb"
)
SRC_MINIPRO_FACE_IDS = (
    REPO_ROOT / "designs/3d-assets/minipro-v6-frontface/blender/static_prop_face_ids.npy"
)
SRC_M4D = Path("/Users/tuan.tg/Documents/3d-drone/DJI_Matrice_4D_Series_with_discs.glb")
SRC_AIR2S = Path("/Users/tuan.tg/Documents/3d-drone/dji_air_2s.glb")
SRC_T300 = Path("/Users/tuan.tg/Documents/3d-drone/dji_matrice_t300.glb")


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mesh_objects() -> list[bpy.types.Object]:
    return [o for o in bpy.data.objects if o.type == "MESH"]


def bake_world_transforms(objs: list[bpy.types.Object]) -> None:
    """Detach from any imported parent hierarchy and bake world matrix into mesh."""
    for obj in objs:
        M = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.data.transform(M)
        obj.matrix_world = Matrix.Identity(4)
        obj.data.update()


def world_bounds(objs: list[bpy.types.Object]) -> tuple[np.ndarray, np.ndarray]:
    bmin = np.array([np.inf, np.inf, np.inf], dtype=np.float64)
    bmax = np.array([-np.inf, -np.inf, -np.inf], dtype=np.float64)
    for obj in objs:
        me = obj.data
        if len(me.vertices) == 0:
            continue
        v = np.empty(len(me.vertices) * 3, dtype=np.float64)
        me.vertices.foreach_get("co", v)
        v = v.reshape(-1, 3)
        M = np.array(obj.matrix_world, dtype=np.float64)
        vw = (M[:3, :3] @ v.T).T + M[:3, 3]
        bmin = np.minimum(bmin, vw.min(0))
        bmax = np.maximum(bmax, vw.max(0))
    return bmin, bmax


def total_polys(objs: list[bpy.types.Object]) -> int:
    return sum(len(o.data.polygons) for o in objs)


def purge_unused_materials(obj: bpy.types.Object) -> None:
    me = obj.data
    if len(me.polygons) == 0 or len(me.materials) <= 1:
        return
    used = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get("material_index", used)
    used_set = sorted(set(int(x) for x in used))
    if len(used_set) == len(me.materials):
        return
    remap = {old_idx: new_idx for new_idx, old_idx in enumerate(used_set)}
    new_mats = [me.materials[i] for i in used_set]
    remapped = np.array([remap[int(x)] for x in used], dtype=np.int32)
    me.materials.clear()
    for m in new_mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", remapped)
    me.update()


def mark_sharp_and_weld(obj: bpy.types.Object, angle_deg: float = 28.0, weld_dist: float = 1e-5) -> None:
    """Weld split CAD vertices (preserving UV seams) and mark sharp creases before decimation."""
    me = obj.data
    if len(me.polygons) < 4:
        return
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.active
    if uv_layer is not None:
        # Mark UV seams so welding never collapses across texture island boundaries.
        for e in bm.edges:
            if len(e.link_faces) == 2:
                uvs_a = {tuple(round(x, 5) for x in l[uv_layer].uv) for l in e.link_loops}
                if len(uvs_a) > 2:
                    e.seam = True
    else:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld_dist)
    bm.edges.ensure_lookup_table()
    thresh = math.radians(angle_deg)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle(0.0) <= thresh
        else:
            e.smooth = False
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(me)
    bm.free()
    me.update()


def planar_dissolve(obj: bpy.types.Object, angle_deg: float = 1.0) -> None:
    """Merge coplanar triangles and re-triangulate so polygon counts reflect true triangle count."""
    if len(obj.data.polygons) < 16:
        return
    mod = obj.modifiers.new("PlanarDissolve", "DECIMATE")
    mod.decimate_type = "DISSOLVE"
    mod.angle_limit = math.radians(angle_deg)
    mod.delimit = {"MATERIAL", "SHARP", "SEAM", "UV"}
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="PlanarDissolve")
    tri = obj.modifiers.new("Triangulate", "TRIANGULATE")
    tri.quad_method = "BEAUTY"
    tri.ngon_method = "BEAUTY"
    bpy.ops.object.modifier_apply(modifier="Triangulate")
    obj.data.update()


def decimate_object(
    obj: bpy.types.Object,
    target_polys: int,
    *,
    preserve_sharp: bool = True,
    dissolve_deg: float = 0.0,
    smooth_angle_deg: float = 30.0,
) -> None:
    cur = len(obj.data.polygons)
    if cur < 64:
        return
    if preserve_sharp:
        mark_sharp_and_weld(obj, angle_deg=smooth_angle_deg)
    if dissolve_deg > 0.0:
        planar_dissolve(obj, angle_deg=dissolve_deg)
    cur = len(obj.data.polygons)
    if cur > target_polys:
        ratio = max(0.004, min(1.0, target_polys / float(cur)))
        mod = obj.modifiers.new("Decimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        if preserve_sharp:
            mod.delimit = {"MATERIAL", "SHARP", "SEAM", "UV"}
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier="Decimate")
        obj.data.update()
    if preserve_sharp:
        apply_smooth_shading([obj], angle_deg=smooth_angle_deg)


def decimate_body_budget(
    body_objs: list[bpy.types.Object],
    total_budget: int,
    min_keep: int = 1200,
    dissolve_deg: float = 0.8,
    smooth_angle_deg: float = 30.0,
) -> None:
    """Decimate a list of body objects proportionally while preserving small structural parts intact."""
    cur_total = total_polys(body_objs)
    if cur_total <= total_budget:
        return
    fixed = sum(len(o.data.polygons) for o in body_objs if len(o.data.polygons) <= min_keep)
    scalable = [o for o in body_objs if len(o.data.polygons) > min_keep]
    scalable_total = sum(len(o.data.polygons) for o in scalable)
    if scalable_total == 0:
        return
    avail = max(1000, total_budget - fixed)
    ratio = min(1.0, avail / float(scalable_total))
    for o in scalable:
        target = max(min_keep, int(round(len(o.data.polygons) * ratio)))
        decimate_object(
            o,
            target,
            preserve_sharp=True,
            dissolve_deg=dissolve_deg,
            smooth_angle_deg=smooth_angle_deg,
        )


def clean_unused_uv_layers(objs: list[bpy.types.Object], keep_names: set[str] | None = None) -> None:
    """Remove unused UV layers to avoid bloated TEXCOORD_* vertex attributes."""
    for obj in objs:
        uvs = obj.data.uv_layers
        if not uvs:
            continue
        if keep_names is None:
            while len(uvs) > 0:
                uvs.remove(uvs[0])
            continue
        for uv in list(uvs):
            if uv.name not in keep_names:
                uvs.remove(uv)


def strip_untextured_uv_layers(objs: list[bpy.types.Object]) -> None:
    """Strip UV layers from objects whose materials do not sample any image texture."""
    for obj in objs:
        if not obj.data.uv_layers:
            continue
        has_image_tex = any(
            m is not None
            and m.use_nodes
            and any(n.type == "TEX_IMAGE" and n.image is not None for n in m.node_tree.nodes)
            for m in obj.data.materials
        )
        if not has_image_tex:
            clean_unused_uv_layers([obj], None)


def apply_smooth_shading(objs: list[bpy.types.Object], angle_deg: float = 35.0) -> None:
    """Apply angle-based smooth shading without creating degenerate topology."""
    for obj in objs:
        if len(obj.data.vertices) < 3:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        try:
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle_deg))
        except Exception:
            bpy.ops.object.shade_smooth()


def resize_images(max_dim: int = 1024) -> None:
    for img in bpy.data.images:
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        w, h = img.size[0], img.size[1]
        if max(w, h) > max_dim:
            scale = max_dim / float(max(w, h))
            nw = max(4, int(round(w * scale)))
            nh = max(4, int(round(h * scale)))
            img.scale(nw, nh)


def split_mesh_by_face_mask(
    obj: bpy.types.Object, mask: np.ndarray, new_name: str
) -> bpy.types.Object | None:
    """Separate selected faces out of `obj` into a new mesh object."""
    if not np.any(mask):
        return None
    me = obj.data
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type="FACE")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    me.polygons.foreach_set("select", mask)
    me.update()
    before = set(bpy.data.objects)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.separate(type="SELECTED")
    bpy.ops.object.mode_set(mode="OBJECT")
    after = set(bpy.data.objects)
    created = list(after - before)
    if not created:
        return None
    new_obj = created[0]
    new_obj.name = new_name
    new_obj.data.name = f"{new_name}_mesh"
    purge_unused_materials(obj)
    purge_unused_materials(new_obj)
    return new_obj


def rotation_from_z_to(normal: Vector) -> Quaternion:
    """Shortest-arc quaternion rotating +Z to `normal`."""
    z = Vector((0.0, 0.0, 1.0))
    n = normal.normalized()
    dot = max(-1.0, min(1.0, z.dot(n)))
    if dot > 0.999999:
        return Quaternion((1.0, 0.0, 0.0, 0.0))
    if dot < -0.999999:
        return Quaternion((0.0, 1.0, 0.0, 0.0))
    return z.rotation_difference(n)


def orient_and_parent(
    root_name: str,
    body_objs: list[bpy.types.Object],
    prop_specs: dict[str, dict],
    center_raw: np.ndarray,
    scale_factor: float,
    yaw_z_deg: float = 90.0,
) -> tuple[bpy.types.Object, dict[str, dict]]:
    """Center, scale to meters, rotate so nose -> +X (Blender), and mount prop1..prop4.

    prop_specs maps 'prop1'..'prop4' -> {'obj': Object, 'hub_raw': np.ndarray, 'normal_raw': np.ndarray}.
    """
    rot_z = Matrix.Rotation(math.radians(yaw_z_deg), 4, "Z")
    t_center = Matrix.Translation(-Vector(center_raw.tolist()))
    m_scale = Matrix.Scale(scale_factor, 4)
    # World transform from raw Blender Z-up -> target Blender Z-up (+X forward, +Z up, meters)
    M_world = rot_z @ m_scale @ t_center

    for o in body_objs:
        o.data.transform(M_world)
        o.matrix_world = Matrix.Identity(4)
        o.data.update()

    # Create single clean root Empty
    root = bpy.data.objects.new(root_name, None)
    bpy.context.scene.collection.objects.link(root)
    root.matrix_world = Matrix.Identity(4)

    for idx, o in enumerate(body_objs):
        o.parent = root
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.matrix_world = Matrix.Identity(4)
        o.name = f"body_{idx}" if len(body_objs) > 1 else "body"

    rot3 = rot_z.to_3x3()
    prop_info = {}
    for pname in ("prop1", "prop2", "prop3", "prop4"):
        spec = prop_specs[pname]
        pobj = spec["obj"]
        hub_raw = Vector(spec["hub_raw"].tolist())
        normal_raw = Vector(spec["normal_raw"].tolist()).normalized()

        hub_target = M_world @ hub_raw
        normal_target = (rot3 @ normal_raw).normalized()
        q_tilt = rotation_from_z_to(normal_target)
        # If nearly vertical (< 0.1 deg), keep exact identity quaternion
        if q_tilt.angle < math.radians(0.1):
            q_tilt = Quaternion((1.0, 0.0, 0.0, 0.0))

        R_tilt = q_tilt.to_matrix().to_4x4()
        M_local = R_tilt.inverted() @ Matrix.Translation(-hub_target) @ M_world

        pobj.data.transform(M_local)
        pobj.data.update()
        pobj.parent = root
        pobj.matrix_parent_inverse = Matrix.Identity(4)
        pobj.name = pname
        pobj.data.name = f"{pname}_mesh"
        pobj.location = hub_target
        pobj.rotation_mode = "QUATERNION"
        pobj.rotation_quaternion = q_tilt
        pobj.scale = (1.0, 1.0, 1.0)

        # Measure local vertex bounds in Blender coords (note glTF Y=Blender Z, glTF Z=-Blender Y)
        v = np.empty(len(pobj.data.vertices) * 3, dtype=np.float64)
        pobj.data.vertices.foreach_get("co", v)
        v = v.reshape(-1, 3)
        prop_info[pname] = {
            "hub_gltf_m": [round(float(hub_target.x), 5), round(float(hub_target.z), 5), round(float(-hub_target.y), 5)],
            "tilt_deg": round(math.degrees(q_tilt.angle), 3),
            "tris": len(pobj.data.polygons),
            "local_radius_m": round(float(np.hypot(v[:, 0], v[:, 1]).max()), 4),
            "local_y_gltf_range_m": [round(float(v[:, 2].min()), 5), round(float(v[:, 2].max()), 5)],
        }

    # Remove any leftover empties from original GLB import
    for o in list(bpy.data.objects):
        if o is not root and o.type == "EMPTY":
            bpy.data.objects.remove(o, do_unlink=True)

    return root, prop_info


def export_clean_glb(out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=False,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_image_quality=85,
        export_unused_images=False,
        export_draco_mesh_compression_enable=False,
        export_meshopt_compression_enable=True,
        export_meshopt_extension="EXT_meshopt_compression",
    )


def fit_plane_normal(pts: np.ndarray) -> np.ndarray:
    c = pts.mean(0)
    _, _, vh = np.linalg.svd(pts - c)
    n = vh[-1]
    if n[2] < 0:
        n = -n
    return n / np.linalg.norm(n)


def welded_components(obj: bpy.types.Object, round_dec: int = 3):
    """Return list of (poly_indices, verts_world) for welded connected components."""
    me = obj.data
    n = len(me.vertices)
    v = np.empty(n * 3, dtype=np.float64)
    me.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3)
    _, inv = np.unique(np.round(v, round_dec), axis=0, return_inverse=True)
    m = int(inv.max()) + 1
    parent = np.arange(m, dtype=np.int32)

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = int(parent[x])
        return x

    poly_roots = np.empty(len(me.polygons), dtype=np.int32)
    for pi, p in enumerate(me.polygons):
        vs = [int(inv[vi]) for vi in p.vertices]
        r0 = find(vs[0])
        for rv in vs[1:]:
            rv = find(rv)
            if rv != r0:
                parent[rv] = r0
        poly_roots[pi] = r0

    for pi in range(len(poly_roots)):
        poly_roots[pi] = find(int(poly_roots[pi]))

    groups: dict[int, list[int]] = {}
    for pi, r in enumerate(poly_roots):
        groups.setdefault(int(r), []).append(pi)
    return v, groups


# ---------------------------------------------------------------------------
# Per-drone builders
# ---------------------------------------------------------------------------

def build_minipro() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(SRC_MINIPRO))
    body = mesh_objects()[0]
    bake_world_transforms([body])
    raw_tris = len(body.data.polygons)

    # Raw Blender Z-up pivots from render_v6_clean_30fps.py & URDF (-Y is front, +X is left)
    # Mapping to FR/FL/RL/RR when -Y becomes +X forward:
    #   FR = (-0.092475, -0.235673) -> prop1
    #   FL = (+0.190368, -0.235673) -> prop2
    #   RL = (+0.190368, +0.047170) -> prop3
    #   RR = (-0.092475, +0.047170) -> prop4
    hubs = {
        "prop1": np.array([-0.092475, -0.235673, 0.130493]),
        "prop2": np.array([+0.190368, -0.235673, 0.130493]),
        "prop3": np.array([+0.190368, +0.047170, 0.130493]),
        "prop4": np.array([-0.092475, +0.047170, 0.130493]),
    }

    face_ids = np.load(SRC_MINIPRO_FACE_IDS)
    n_polys = len(body.data.polygons)
    prop_all_mask = np.zeros(n_polys, dtype=bool)
    prop_all_mask[face_ids] = True

    all_props_obj = split_mesh_by_face_mask(body, prop_all_mask, "all_props")
    assert all_props_obj is not None

    # Split all_props_obj into 4 prop objects by nearest XY hub
    centers = np.empty(len(all_props_obj.data.polygons) * 3, dtype=np.float64)
    all_props_obj.data.polygons.foreach_get("center", centers)
    centers = centers.reshape(-1, 3)

    hub_names = ["prop1", "prop2", "prop3", "prop4"]
    hub_xy = np.array([hubs[k][:2] for k in hub_names])
    dists = ((centers[:, None, :2] - hub_xy[None, :, :]) ** 2).sum(axis=2)
    assign = dists.argmin(axis=1)

    prop_specs = {}
    for idx, pname in enumerate(hub_names[:-1]):
        mask = assign == idx
        pobj = split_mesh_by_face_mask(all_props_obj, mask, pname)
        assert pobj is not None, f"missing faces for {pname}"
        prop_specs[pname] = {
            "obj": pobj,
            "hub_raw": hubs[pname],
            "normal_raw": np.array([0.0, 0.0, 1.0]),
        }
        # Recompute remaining assign on all_props_obj
        centers = np.empty(len(all_props_obj.data.polygons) * 3, dtype=np.float64)
        all_props_obj.data.polygons.foreach_get("center", centers)
        centers = centers.reshape(-1, 3)
        dists = ((centers[:, None, :2] - hub_xy[None, :, :]) ** 2).sum(axis=2)
        assign = dists.argmin(axis=1)

    all_props_obj.name = "prop4"
    purge_unused_materials(all_props_obj)
    prop_specs["prop4"] = {
        "obj": all_props_obj,
        "hub_raw": hubs["prop4"],
        "normal_raw": np.array([0.0, 0.0, 1.0]),
    }

    # Separate body by material so dense internal motor coils/fasteners (2.06M tris)
    # are decimated independently without touching purple prop guards, carbon arms,
    # frame plates, camera rig, Pi enclosure, or landing skids.
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.mesh.separate(type="MATERIAL")
    prop_obj_set = {prop_specs[k]["obj"] for k in hub_names}
    body_parts = [o for o in mesh_objects() if o not in prop_obj_set]

    heavy_motor_mats = {
        "WorldBodyLink:m_7d766e291fdbc8235e0830d8": 3500,   # 1.52M copper coils
        "WorldBodyLink:m_42046eb253c5c51beea26267": 5000,   # 250k stator/housing
        "WorldBodyLink:m_4f05ad26f9cf3dd951ba9ddc": 6500,   # 239k motor bells/bolts
        "WorldBodyLink:m_1b35dcf8249c431ebbdcabfc": 5000,   # 55k green motor rings
        "WorldBodyLink:m_e32d69b531308abddb69e5b9": 10000,  # 31.6k dark brackets/adapters
        "WorldBodyLink:m_093a584b73d38ca64dd9dcf3": 6000,   # 12.5k camera/bracket detail
        "WorldBodyLink:m_7dd72b478537f97a777d77d2": 4500,   # 10.3k flat PCB/plate detail
        "WorldBodyLink:m_e4f5bfb8eb64dded352958c6": 3000,   # 10.3k tiny sensor detail
    }
    for part in body_parts:
        purge_unused_materials(part)
        mname = part.data.materials[0].name if part.data.materials and part.data.materials[0] else ""
        if mname in heavy_motor_mats:
            decimate_object(
                part,
                heavy_motor_mats[mname],
                preserve_sharp=True,
                dissolve_deg=0.0,
                smooth_angle_deg=26.0,
            )

    # Gently decimate each prop from ~18.6k -> ~6.5k while preserving sharp hub/blade edges.
    for pname in hub_names:
        decimate_object(
            prop_specs[pname]["obj"],
            6500,
            preserve_sharp=True,
            dissolve_deg=0.5,
            smooth_angle_deg=26.0,
        )

    strip_untextured_uv_layers(body_parts + [prop_specs[k]["obj"] for k in hub_names])

    bmin, bmax = world_bounds(body_parts + [prop_specs[k]["obj"] for k in hub_names])
    motor_mid_xy = np.mean([hubs[k][:2] for k in hub_names], axis=0)
    center_raw = np.array([motor_mid_xy[0], motor_mid_xy[1], (bmin[2] + bmax[2]) * 0.5])

    _, prop_info = orient_and_parent("MiniPro_V6", body_parts, prop_specs, center_raw, scale_factor=1.0)
    resize_images(512)
    out_path = OUT_DIR / "mini-pro-v6.glb"
    export_clean_glb(out_path)
    return {"id": "mini-pro-v6", "source": str(SRC_MINIPRO), "raw_tris": raw_tris, "out": str(out_path), "props": prop_info}


def build_matrice_4() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(SRC_M4D))
    objs = mesh_objects()
    bake_world_transforms(objs)
    raw_tris = total_polys(objs)

    rotor_obj = [o for o in objs if "Motor" in o.name or "Rotor" in o.data.name][0]
    body_objs = [o for o in objs if o is not rotor_obj]

    # Materials on rotor_obj:
    #   0: DJI_Motor_Can (fixed), 4: DJI_Motor_Top (fixed)
    #   1: DJI_Clamp_Bar, 2: DJI_Screw_Collar, 3: DJI_Screw_Hex, 5: DJI_Blade_Carbon (spin!)
    spin_mat_names = ("DJI_Clamp_Bar", "DJI_Screw_Collar", "DJI_Screw_Hex", "DJI_Blade_Carbon")
    spin_indices = {
        i for i, m in enumerate(rotor_obj.data.materials)
        if m and any(m.name.startswith(prefix) for prefix in spin_mat_names)
    }
    mat_idx = np.empty(len(rotor_obj.data.polygons), dtype=np.int32)
    rotor_obj.data.polygons.foreach_get("material_index", mat_idx)
    spin_mask = np.isin(mat_idx, list(spin_indices))

    all_props_obj = split_mesh_by_face_mask(rotor_obj, spin_mask, "all_props")
    assert all_props_obj is not None
    body_objs.append(rotor_obj)  # stationary motor cans + motor tops

    # Measure exact motor top centers & blade plane normals at the 4 corners
    # In raw Blender Z-up (-Y is front/gimbal, +X is right):
    #   FR: (+, -), FL: (-, -), RL: (-, +), RR: (+, +)
    corner_signs = {
        "prop1": (+1, -1),
        "prop2": (-1, -1),
        "prop3": (-1, +1),
        "prop4": (+1, +1),
    }

    # Motor tops from rotor_obj (stationary) give exact hub XY & Z
    top_mat_idx = [
        i for i, m in enumerate(rotor_obj.data.materials)
        if m and m.name.startswith("DJI_Motor_Top")
    ][0]
    rotor_me = rotor_obj.data
    top_pts_all = np.array([
        rotor_me.vertices[vi].co
        for p in rotor_me.polygons if p.material_index == top_mat_idx
        for vi in p.vertices
    ])

    blade_mat_idx = [
        i for i, m in enumerate(all_props_obj.data.materials)
        if m and m.name.startswith("DJI_Blade_Carbon")
    ][0]
    prop_me = all_props_obj.data
    blade_pts_all = np.array([
        prop_me.vertices[vi].co
        for p in prop_me.polygons if p.material_index == blade_mat_idx
        for vi in p.vertices
    ])

    hubs = {}
    normals = {}
    for pname, (sx, sy) in corner_signs.items():
        tpts = top_pts_all[(top_pts_all[:, 0] * sx > 0) & (top_pts_all[:, 1] * sy > 0)]
        bpts = blade_pts_all[(blade_pts_all[:, 0] * sx > 0) & (blade_pts_all[:, 1] * sy > 0)]
        hub = (tpts.min(0) + tpts.max(0)) * 0.5
        hubs[pname] = hub
        normals[pname] = fit_plane_normal(bpts)

    hub_names = ["prop1", "prop2", "prop3", "prop4"]
    hub_xy = np.array([hubs[k][:2] for k in hub_names])

    prop_specs = {}
    for idx, pname in enumerate(hub_names[:-1]):
        centers = np.empty(len(all_props_obj.data.polygons) * 3, dtype=np.float64)
        all_props_obj.data.polygons.foreach_get("center", centers)
        centers = centers.reshape(-1, 3)
        dists = ((centers[:, None, :2] - hub_xy[None, :, :]) ** 2).sum(axis=2)
        assign = dists.argmin(axis=1)
        pobj = split_mesh_by_face_mask(all_props_obj, assign == idx, pname)
        assert pobj is not None, f"missing faces for {pname}"
        prop_specs[pname] = {
            "obj": pobj,
            "hub_raw": hubs[pname],
            "normal_raw": normals[pname],
        }

    all_props_obj.name = "prop4"
    purge_unused_materials(all_props_obj)
    prop_specs["prop4"] = {
        "obj": all_props_obj,
        "hub_raw": hubs["prop4"],
        "normal_raw": normals["prop4"],
    }

    # Separate M4D_GIMBAL by material so optics stay sharp, and keep props (6.6k each) & vision intact.
    gimbal_objs = [o for o in body_objs if "GIMBAL" in o.name]
    for g in gimbal_objs:
        bpy.ops.object.select_all(action="DESELECT")
        g.select_set(True)
        bpy.context.view_layer.objects.active = g
        bpy.ops.mesh.separate(type="MATERIAL")
    prop_obj_set = {prop_specs[k]["obj"] for k in hub_names}
    body_objs = [o for o in mesh_objects() if o not in prop_obj_set]
    for o in body_objs:
        purge_unused_materials(o)

    # Decimate high-poly body shells (BAT 110k, GIMBAL 245k, MAIN 280k) to ~135k with sharp CAD edges
    decimate_body_budget(body_objs, 135000, min_keep=6000, dissolve_deg=0.0, smooth_angle_deg=26.0)
    strip_untextured_uv_layers(body_objs)

    bmin, bmax = world_bounds(body_objs + [prop_specs[k]["obj"] for k in hub_names])
    motor_mid_xy = np.mean([hubs[k][:2] for k in hub_names], axis=0)
    center_raw = np.array([motor_mid_xy[0], motor_mid_xy[1], (bmin[2] + bmax[2]) * 0.5])

    _, prop_info = orient_and_parent("DJI_Matrice_4_Series", body_objs, prop_specs, center_raw, scale_factor=1.0)
    resize_images(1024)
    out_path = OUT_DIR / "dji-matrice-4-series.glb"
    export_clean_glb(out_path)
    return {"id": "dji-matrice-4-series", "source": str(SRC_M4D), "raw_tris": raw_tris, "out": str(out_path), "props": prop_info}


def join_objects(objs: list[bpy.types.Object], name: str) -> bpy.types.Object:
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    joined.data.name = f"{name}_mesh"
    return joined


def build_air2s() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(SRC_AIR2S))
    objs = mesh_objects()
    bake_world_transforms(objs)
    raw_tris = total_polys(objs)

    # Air2S motor caps & blade pairs in raw Blender Z-up (-Y is front/gimbal, +X is right)
    groups = {
        "prop1": {"motor": "Object_37", "blades": ["Object_43", "Object_76"]},  # FR
        "prop2": {"motor": "Object_34", "blades": ["Object_58", "Object_49"]},  # FL
        "prop3": {"motor": "Object_28", "blades": ["Object_52", "Object_67"]},  # RL
        "prop4": {"motor": "Object_22", "blades": ["Object_46", "Object_79"]},  # RR
    }

    blade_names = {b for g in groups.values() for b in g["blades"]}
    body_objs = [o for o in objs if o.name not in blade_names]

    prop_specs = {}
    for pname, g in groups.items():
        mot = bpy.data.objects[g["motor"]]
        v_mot = np.empty(len(mot.data.vertices) * 3, dtype=np.float64)
        mot.data.vertices.foreach_get("co", v_mot)
        v_mot = v_mot.reshape(-1, 3)

        blade_objs = [bpy.data.objects[b] for b in g["blades"]]
        v_blades = []
        for bo in blade_objs:
            vb = np.empty(len(bo.data.vertices) * 3, dtype=np.float64)
            bo.data.vertices.foreach_get("co", vb)
            v_blades.append(vb.reshape(-1, 3))
        v_blades_all = np.vstack(v_blades)

        # Center hub XY/Z at motor shaft axis center, normal from blade plane
        hub = (v_mot.min(0) + v_mot.max(0)) * 0.5
        normal = fit_plane_normal(v_blades_all)

        pobj = join_objects(blade_objs, pname)
        prop_specs[pname] = {"obj": pobj, "hub_raw": hub, "normal_raw": normal}

    # Keep Air 2S at high fidelity (~118k tris, minimal planar cleanup + EXT_meshopt_compression)
    all_objs = body_objs + [prop_specs[k]["obj"] for k in groups]
    clean_unused_uv_layers(all_objs, {"UVMap", "UVMap.001", "UVMap.002"})
    decimate_body_budget(body_objs, 115000, min_keep=1500, dissolve_deg=0.5, smooth_angle_deg=30.0)

    bmin, bmax = world_bounds(body_objs + [prop_specs[k]["obj"] for k in groups])
    motor_mid_xy = np.mean([prop_specs[k]["hub_raw"][:2] for k in groups], axis=0)
    center_raw = np.array([motor_mid_xy[0], motor_mid_xy[1], (bmin[2] + bmax[2]) * 0.5])

    # Scale 0.001 (mm -> m, ~0.65m span)
    _, prop_info = orient_and_parent("DJI_Air_2S", body_objs, prop_specs, center_raw, scale_factor=0.001)
    resize_images(1024)
    out_path = OUT_DIR / "dji-air-2s.glb"
    export_clean_glb(out_path)
    return {"id": "dji-air-2s", "source": str(SRC_AIR2S), "raw_tris": raw_tris, "out": str(out_path), "props": prop_info}


def build_t300() -> dict:
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=str(SRC_T300))
    objs = mesh_objects()
    bake_world_transforms(objs)
    raw_tris = total_polys(objs)

    # Exact motor hubs from stator cylinders (Object_53/58/41/47) in raw Blender Z-up
    hubs = {
        "prop1": np.array([+3.866, -3.518, 2.742]),  # FR
        "prop2": np.array([-3.706, -3.518, 2.742]),  # FL
        "prop3": np.array([-3.302, +2.825, 2.742]),  # RL
        "prop4": np.array([+3.462, +2.825, 2.742]),  # RR
    }
    hub_names = ["prop1", "prop2", "prop3", "prop4"]
    hub_xy = np.array([hubs[k][:2] for k in hub_names])

    prop_parts: dict[str, list[bpy.types.Object]] = {k: [] for k in hub_names}
    body_objs: list[bpy.types.Object] = []

    for obj in list(objs):
        v, groups = welded_components(obj, round_dec=3)
        me = obj.data
        per_prop_masks = {k: np.zeros(len(me.polygons), dtype=bool) for k in hub_names}
        any_prop = False

        for r, poly_indices in groups.items():
            # Collect vertex bounds for this welded component
            v_indices = list({vi for pi in poly_indices for vi in me.polygons[pi].vertices})
            pts = v[v_indices]
            z_min, z_max = float(pts[:, 2].min()), float(pts[:, 2].max())
            ctr = (pts.min(0) + pts.max(0)) * 0.5
            dists_xy = np.hypot(hub_xy[:, 0] - ctr[0], hub_xy[:, 1] - ctr[1])
            nearest_idx = int(dists_xy.argmin())
            d_ctr = float(dists_xy[nearest_idx])
            hx, hy = hub_xy[nearest_idx]
            r_max = float(np.hypot(pts[:, 0] - hx, pts[:, 1] - hy).max())

            # Spinning lower rotor components sit in z=[2.50..2.765] around each hub:
            # excludes landing gear (z < 0.5), motor stator/arms (z >= 2.770),
            # and motor-ring mounting bolt pads (z==2.764 with d_ctr>0.29 and r_max<0.35).
            is_rotor_part = (
                z_min >= 2.50
                and z_max <= 2.766
                and d_ctr < 2.5
                and not (z_min > 2.760 and d_ctr > 0.29 and r_max < 0.35)
            )
            if is_rotor_part:
                pname = hub_names[nearest_idx]
                per_prop_masks[pname][poly_indices] = True
                any_prop = True

        if not any_prop:
            body_objs.append(obj)
            continue

        for pname in hub_names:
            mask = per_prop_masks[pname]
            if np.any(mask):
                # Recompute mask if earlier split removed polygons
                if len(mask) != len(obj.data.polygons):
                    # Rebuild remaining component assignment only if needed (rarely happens)
                    pass
                part = split_mesh_by_face_mask(obj, mask, f"{obj.name}_{pname}")
                if part is not None:
                    prop_parts[pname].append(part)
                    # Shift remaining masks after polygon removal
                    keep = ~mask
                    for rem in hub_names:
                        per_prop_masks[rem] = per_prop_masks[rem][keep]
        if len(obj.data.polygons) > 0:
            body_objs.append(obj)
        else:
            bpy.data.objects.remove(obj, do_unlink=True)

    prop_specs = {}
    for pname in hub_names:
        assert prop_parts[pname], f"no rotor parts extracted for {pname}"
        pobj = join_objects(prop_parts[pname], pname)
        prop_specs[pname] = {
            "obj": pobj,
            "hub_raw": hubs[pname],
            "normal_raw": np.array([0.0, 0.0, 1.0]),
        }

    # T300 has 0 image textures: drop unused UV layers
    all_t300_objs = body_objs + [prop_specs[k]["obj"] for k in hub_names]
    clean_unused_uv_layers(all_t300_objs, None)

    # Decimate internal Copper motor windings (338k tris) -> ~9k, keep props & small parts intact,
    # and gently optimize remaining large carbon/chassis shells (~145k body tris) with sharp edges.
    for o in body_objs:
        if any(m and m.name == "Copper" for m in o.data.materials):
            decimate_object(o, max(2500, int(len(o.data.polygons) * 0.025)), preserve_sharp=True, dissolve_deg=0.0, smooth_angle_deg=32.0)
    non_copper_body = [o for o in body_objs if not any(m and m.name == "Copper" for m in o.data.materials)]
    decimate_body_budget(non_copper_body, 145000, min_keep=2500, dissolve_deg=0.0, smooth_angle_deg=24.0)

    bmin, bmax = world_bounds(body_objs + [prop_specs[k]["obj"] for k in hub_names])
    motor_mid_xy = np.mean([hubs[k][:2] for k in hub_names], axis=0)
    center_raw = np.array([motor_mid_xy[0], motor_mid_xy[1], (bmin[2] + bmax[2]) * 0.5])

    # Scale 0.095 -> diagonal wheelbase ~0.909m (real M300 RTK = 0.895m), height ~0.464m
    _, prop_info = orient_and_parent("DJI_Matrice_T300", body_objs, prop_specs, center_raw, scale_factor=0.095)
    out_path = OUT_DIR / "dji-matrice-t300.glb"
    export_clean_glb(out_path)
    return {"id": "dji-matrice-t300", "source": str(SRC_T300), "raw_tris": raw_tris, "out": str(out_path), "props": prop_info}


def main() -> int:
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", type=str, default="", help="comma-separated ids to build")
    parser.add_argument("--report", type=Path, default=None, help="optional JSON report output path")
    args = parser.parse_args(argv)

    builders = {
        "mini-pro-v6": build_minipro,
        "dji-matrice-4-series": build_matrice_4,
        "dji-air-2s": build_air2s,
        "dji-matrice-t300": build_t300,
    }
    selected = [s.strip() for s in args.only.split(",") if s.strip()] or list(builders.keys())

    results = []
    for key in selected:
        t0 = time.time()
        res = builders[key]()
        res["elapsed_s"] = round(time.time() - t0, 2)
        res["out_bytes"] = Path(res["out"]).stat().st_size
        res["src_bytes"] = Path(res["source"]).stat().st_size
        results.append(res)
        print(
            f"[DONE] {key}: {res['src_bytes']/1e6:.2f} MB -> {res['out_bytes']/1e6:.2f} MB "
            f"({res['elapsed_s']}s)",
            flush=True,
        )

    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
