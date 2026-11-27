"""Render preview PNGs of public/models/line3.glb from the game's own camera presets.

Run through art/build.ps1 (-Preview, -Closeups) with headless Blender 5.3. The camera
presets are read from src/scene/look.ts, so the framing cannot drift from the game.

Workbench is not the game's look: no fog, no dim light, no dither. The previews show
shapes, vertex colours and framing. The browser check (task 7.2) judges the real look.
"""

from __future__ import annotations

import argparse
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402  (only available inside Blender)
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402

import build_line3 as asset  # noqa: E402

PRESET_NAMES = ("investigation", "cold-open")
MAIN_SIZE = (427, 240)  # the game's low-resolution render target
UPSCALE = 3  # investigation_x3.png repeats each pixel 3 x 3
NOTEBOOK_CLOSED_SIZE = (320, 240)  # 4:3, the 1024 x 768 window case
CLOSEUP_SIZE = (640, 360)
CLOSEUP_GROUPS = (
    "motor",
    "drive",
    "plc",
    "booth",
    "desk",
    "clipboard",
    "wallNote",
    "conveyor",
    "beaconLamp",
)
CLOSEUP_FILL = 0.65  # the group's vertical extent fills this share of the frame height (60 to 70%)
BACKGROUND = (0.02, 0.024, 0.027)


# Look parser -----------------------------------------------------------------------


def _fmt(values) -> str:
    return "[" + ", ".join(f"{v:g}" for v in values) + "]"


def _vec(body: str, key: str, preset: str) -> tuple[float, float, float]:
    match = re.search(key + r"\s*:\s*\[([^\]]*)\]", body)
    if not match:
        raise RuntimeError(f"look.ts: preset '{preset}' has no '{key}' array")
    values = [float(v) for v in match.group(1).split(",") if v.strip()]
    if len(values) != 3 or not all(math.isfinite(v) for v in values):
        raise RuntimeError(f"look.ts: preset '{preset}' {key} is not three finite numbers")
    return (values[0], values[1], values[2])


def parse_presets(text: str) -> dict[str, dict]:
    """Read CAMERA_PRESETS from look.ts. Fails loudly if the format changes."""
    start = text.find("CAMERA_PRESETS")
    if start < 0:
        raise RuntimeError("look.ts: CAMERA_PRESETS not found")
    end = text.find("as const", start)
    block = text[start : end if end > start else len(text)]
    presets: dict[str, dict] = {}
    for name in PRESET_NAMES:
        match = re.search(r"['\"]?" + re.escape(name) + r"['\"]?\s*:\s*\{(.*?)\}", block, re.S)
        if not match:
            raise RuntimeError(f"look.ts: preset '{name}' not found")
        body = match.group(1)
        fov_match = re.search(r"fov\s*:\s*([-+0-9.eE]+)", body)
        if not fov_match:
            raise RuntimeError(f"look.ts: preset '{name}' has no fov")
        fov = float(fov_match.group(1))
        if not math.isfinite(fov):
            raise RuntimeError(f"look.ts: preset '{name}' fov is not finite")
        presets[name] = {
            "position": _vec(body, "position", name),
            "target": _vec(body, "target", name),
            "fov": fov,
        }
        print(
            f"[preview] {name} position={_fmt(presets[name]['position'])} "
            f"target={_fmt(presets[name]['target'])} fov={fov:g}"
        )
    return presets


# Scene ----------------------------------------------------------------------------


def load_scene(glb: str) -> dict:
    """Import the GLB into an empty scene. Falls back to the Asset_Script builders if the
    importer drops vertex colours (design F6). Returns the mesh objects by group name."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    objects = {o.name: o for o in bpy.context.scene.objects if o.type == "MESH"}
    if set(objects) != set(asset.GROUPS):
        raise RuntimeError(f"imported objects are not the 19 groups: {sorted(objects)}")

    expected = [n for n in asset.GROUPS if n not in asset.NO_COLOR_GROUPS]
    dropped = [n for n in expected if not objects[n].data.color_attributes]
    print(
        f"[preview] imported {len(objects)} groups; colour attributes on "
        f"{len(expected) - len(dropped)} of {len(expected)} colour groups; dropped={dropped}"
    )
    if dropped:
        print("[preview] fallback: importer dropped vertex colours, building the objects with build_line3")
        asset.build_scene(asset.build_all())
        objects = {o.name: o for o in bpy.context.scene.objects if o.type == "MESH"}
    return objects


def setup_workbench(flat: bool) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    shading = scene.display.shading
    shading.light = "FLAT" if flat else "STUDIO"
    shading.color_type = "VERTEX"
    shading.background_type = "WORLD"
    shading.show_object_outline = False
    scene.display.render_aa = "OFF"
    scene.view_settings.view_transform = "Standard"
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    world = bpy.data.worlds.new("preview-world")
    world.color = BACKGROUND
    scene.world = world


def make_camera() -> bpy.types.Object:
    scene = bpy.context.scene
    data = bpy.data.cameras.new("preview-camera")
    data.sensor_fit = "VERTICAL"  # three's fov is the vertical angle
    cam = bpy.data.objects.new("preview-camera", data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def aim(cam, position, target, fov_deg: float) -> None:
    loc = Vector(asset.to_blender(position))
    tgt = Vector(asset.to_blender(target))
    cam.location = loc
    cam.rotation_euler = (tgt - loc).to_track_quat("-Z", "Y").to_euler()
    cam.data.angle_y = math.radians(fov_deg)
    back = math.degrees(cam.data.angle_y)
    if abs(back - fov_deg) > 1e-4:
        raise RuntimeError(f"camera vertical fov {back} does not match look.ts fov {fov_deg}")


def group_corners_world(obj) -> list[Vector]:
    return [obj.matrix_world @ Vector(c) for c in obj.bound_box]


def closeup_distance(corners: list[Vector], centre: Vector, rotation, fov_deg: float) -> float:
    """Distance at which the group's extent fills CLOSEUP_FILL of the frame height.

    The camera looks at the centre along a fixed direction, so its up and right axes do not
    depend on the distance. The group's extent along those axes is therefore a constant, and
    the distance follows from the vertical half-angle. The horizontal limit keeps the group
    inside the frame width too.
    """
    up = rotation @ Vector((0.0, 1.0, 0.0))
    right = rotation @ Vector((1.0, 0.0, 0.0))
    half_v = max(abs((c - centre).dot(up)) for c in corners)
    half_h = max(abs((c - centre).dot(right)) for c in corners)
    tan_v = math.tan(math.radians(fov_deg) / 2.0)
    aspect = CLOSEUP_SIZE[0] / CLOSEUP_SIZE[1]
    dist_v = half_v / (CLOSEUP_FILL * tan_v)
    dist_h = half_h / (0.9 * tan_v * aspect)
    return max(dist_v, dist_h)


# Output ---------------------------------------------------------------------------


def render_still(path: str, size: tuple[int, int]) -> None:
    scene = bpy.context.scene
    width, height = size
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if not os.path.isfile(path):
        raise RuntimeError(f"render did not write {path}")
    print(f"[preview] wrote {os.path.basename(path)} {width}x{height} bytes={os.path.getsize(path)}")


def upscale_nearest(src: str, dst: str, factor: int) -> None:
    """Repeat each source pixel factor x factor times, so the enlargement has hard pixels."""
    img = bpy.data.images.load(src, check_existing=False)
    try:
        img.colorspace_settings.name = "Non-Color"  # pass the stored bytes through unchanged
        width, height = img.size
        pixels = np.empty(width * height * 4, dtype=np.float32)
        img.pixels.foreach_get(pixels)
        grid = pixels.reshape(height, width, 4)
        big = np.repeat(np.repeat(grid, factor, axis=0), factor, axis=1)
        out = bpy.data.images.new("preview-x3", width=width * factor, height=height * factor, alpha=True)
        try:
            out.colorspace_settings.name = "Non-Color"
            out.pixels.foreach_set(big.ravel())
            out.filepath_raw = dst
            out.file_format = "PNG"
            out.save()
        finally:
            bpy.data.images.remove(out)
    finally:
        bpy.data.images.remove(img)
    if not os.path.isfile(dst):
        raise RuntimeError(f"upscale did not write {dst}")
    print(
        f"[preview] wrote {os.path.basename(dst)} {width * factor}x{height * factor} "
        f"bytes={os.path.getsize(dst)} (nearest-neighbour x{factor} of {width}x{height})"
    )


def render_closeups(cam, objects: dict, presets: dict, out_dir: str) -> None:
    inv = presets["investigation"]
    fov = inv["fov"]
    view_dir = (Vector(asset.to_blender(inv["position"])) - Vector(asset.to_blender(inv["target"]))).normalized()
    try:
        for name in CLOSEUP_GROUPS:
            for other_name, other in objects.items():
                other.hide_render = other_name != name  # show the group alone
            corners = group_corners_world(objects[name])
            centre = sum(corners, Vector((0.0, 0.0, 0.0))) / len(corners)
            # The rotation depends only on the view direction, so compute it from a unit distance.
            rotation = (centre - (centre + view_dir)).to_track_quat("-Z", "Y")
            distance = closeup_distance(corners, centre, rotation, fov)
            cam.location = centre + view_dir * distance
            cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
            cam.data.angle_y = math.radians(fov)
            print(f"[preview] closeup {name} distance={distance:.3f} m fov={fov:g}")
            render_still(os.path.join(out_dir, f"closeup-{name}.png"), CLOSEUP_SIZE)
    finally:
        for other in objects.values():
            other.hide_render = False


def script_args() -> list[str]:
    argv = sys.argv
    return argv[argv.index("--") + 1 :] if "--" in argv else []


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Render Line 3 preview PNGs from the game camera presets")
    parser.add_argument("--glb", required=True, help="GLB to preview")
    parser.add_argument("--look", required=True, help="src/scene/look.ts")
    parser.add_argument("--out", required=True, help="output folder for the PNGs")
    parser.add_argument("--closeups", action="store_true", help="also render the close-ups")
    parser.add_argument("--flat", action="store_true", help="flat Workbench light instead of studio")
    args = parser.parse_args(argv)
    # Blender resolves relative render paths against the drive root, so use absolute paths.
    args.glb = os.path.abspath(args.glb)
    args.look = os.path.abspath(args.look)
    args.out = os.path.abspath(args.out)
    print(f"[preview] blender {bpy.app.version_string}")
    with open(args.look, encoding="utf-8") as fh:
        presets = parse_presets(fh.read())

    objects = load_scene(args.glb)
    setup_workbench(args.flat)
    cam = make_camera()
    os.makedirs(args.out, exist_ok=True)

    inv = presets["investigation"]
    aim(cam, inv["position"], inv["target"], inv["fov"])
    main_path = os.path.join(args.out, f"investigation_{MAIN_SIZE[0]}x{MAIN_SIZE[1]}.png")
    render_still(main_path, MAIN_SIZE)
    upscale_nearest(
        main_path,
        os.path.join(args.out, "investigation_x3.png"),
        UPSCALE,
    )
    render_still(
        os.path.join(args.out, f"investigation_{NOTEBOOK_CLOSED_SIZE[0]}x{NOTEBOOK_CLOSED_SIZE[1]}.png"),
        NOTEBOOK_CLOSED_SIZE,
    )

    co = presets["cold-open"]
    aim(cam, co["position"], co["target"], co["fov"])
    render_still(os.path.join(args.out, f"cold-open_{MAIN_SIZE[0]}x{MAIN_SIZE[1]}.png"), MAIN_SIZE)

    if args.closeups:
        render_closeups(cam, objects, presets, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main(script_args()))
