"""Build the Line 3 shed: 19 draw groups, one GLB and one manifest.

Run through art/build.ps1 with headless Blender 5.3. Tests and CI never run this file.
Task 2.2 ports the legacy src/scene/geometry/builders.ts shapes (the baseline). Later art
tasks replace the baseline builders group by group.

Coordinates: builders work in three.js world axes (X right, Y up, Z toward the camera,
metres). Blender is Z-up, so each vertex is converted once with (x, y, z) -> (x, -z, y).
"""

from __future__ import annotations

import argparse
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402  (only available inside Blender)
import geom  # noqa: E402

Vec3 = tuple[float, float, float]

SCHEMA = 1
GENERATOR = "art/blender/build_line3.py"
GLB_RELATIVE = "public/models/line3.glb"
MAX_TOTAL_TRIANGLES = 8000
ZERO: Vec3 = (0.0, 0.0, 0.0)

# 1. Constants ------------------------------------------------------------------

GROUPS = (
    "floor",
    "walls",
    "ceiling",
    "tubes",
    "conveyor",
    "belt",
    "encoder",
    "motor",
    "bearing",
    "drive",
    "booth",
    "plc",
    "desk",
    "clipboard",
    "clipboardInk",
    "wallNote",
    "noteInk",
    "beaconLamp",
    "beaconCones",
)

BUDGET = {
    "floor": 300,
    "walls": 900,
    "ceiling": 900,
    "tubes": 120,
    "conveyor": 1100,
    "belt": 120,
    "encoder": 120,
    "motor": 650,
    "bearing": 250,
    "drive": 500,
    "booth": 1000,
    "plc": 450,
    "desk": 350,
    "clipboard": 100,
    "clipboardInk": 40,
    "wallNote": 40,
    "noteInk": 40,
    "beaconLamp": 120,
    "beaconCones": 24,
}

# Group origins (S5). Every other group sits at the world origin.
PIVOT: dict[str, Vec3] = {
    "encoder": (-3.7, 0.83, 0.58),  # wheel axis
    "beaconLamp": (5.2, 2.8, -4.5),  # lamp centre (BEACON_LAMP_AT)
    "beaconCones": (5.2, 2.8, -4.5),  # cone apex at the lamp
}

# sRGB hex per colour. Legacy values from look.ts COLORS, except motor (see build_motor).
PALETTE = {
    "floor": 0x1C1E1F,
    "walls": 0x25282A,
    "ceiling": 0x1A1C1E,
    "tubes": 0x303436,
    "conveyor": 0x6A7A86,
    "encoder": 0xC8D0D4,
    "motor": 0x7CB4D4,
    "bearing": 0xD0C88A,
    "drive": 0x9CB4C8,
    "booth": 0x3A3F43,
    "plc": 0xA8C8A0,
    "desk": 0x4A3F36,
    "clipboard": 0xD8C898,
    "ink": 0x101214,
    "wallNote": 0xE0D8A8,
    "wallNoteFold": 0xB8B088,
    "beaconBase": 0x30363A,
    "floorSeam": 0x141617,
    "drain": 0x2A2D2F,
    "walkway": 0x33383A,
    "wainscot": 0x1E2123,
    "pipe": 0x4A5257,
    "fuse": 0x5A4E3E,
    "vent": 0x15171A,
    "roof": 0x141618,
    "fan": 0x4E5E68,
    "louvre": 0x56656F,
    "rack": 0x7E9878,
}

# Groups without vertex colours: the belt takes its stripe texture, the cones use a material.
NO_COLOR_GROUPS = ("belt", "beaconCones")
SELECTABLE_GROUPS = ("drive", "motor", "bearing", "plc", "clipboard", "wallNote", "encoder")
BACKGROUND_GROUPS = ("floor", "walls", "ceiling")
SELECTABLE_MIN_MEAN = 0.37  # SELECTABLE_MIN_ALBEDO (0.35) plus a safety margin
BACKGROUND_MAX_MEAN = 0.07  # BACKGROUND_MAX_ALBEDO (0.08) minus a safety margin

# Layout_Envelope: world (min, max) per group, from design.md.
ENVELOPE: dict[str, tuple[Vec3, Vec3]] = {
    "floor": ((-8.6, -0.3, -7.6), (8.6, 0.05, 5.1)),
    "walls": ((-8.6, 0.0, -7.6), (8.6, 6.2, 5.1)),
    "ceiling": ((-8.6, 4.1, -7.6), (8.6, 6.2, 5.1)),
    "tubes": ((-3.0, 4.0, -0.4), (2.5, 4.4, 0.4)),
    "conveyor": ((-4.3, 0.0, -1.0), (2.4, 1.3, 0.9)),
    "belt": ((-4.1, 0.75, -0.4), (2.1, 0.95, 0.6)),
    "encoder": ((-3.9, 0.65, 0.45), (-3.5, 1.0, 0.7)),
    "motor": ((1.55, 0.4, -2.1), (2.45, 1.45, -0.9)),
    "bearing": ((1.7, 0.55, -0.9), (2.3, 1.15, -0.4)),
    "drive": ((2.7, 0.0, -1.7), (3.5, 1.55, -1.1)),
    "booth": ((3.3, 0.0, -6.2), (7.3, 3.0, -2.8)),
    "plc": ((3.7, 0.1, -5.95), (4.7, 1.95, -5.2)),
    "desk": ((4.5, 0.1, -4.4), (6.3, 0.85, -3.5)),
    "clipboard": ((5.1, 0.78, -4.15), (5.7, 1.35, -3.75)),
    "clipboardInk": ((5.2, 0.885, -3.9), (5.6, 1.2, -3.8)),
    "wallNote": ((3.55, 1.3, -3.02), (4.05, 1.9, -2.93)),
    "noteInk": ((3.6, 1.4, -2.99), (4.0, 1.8, -2.93)),
    "beaconLamp": ((5.03, 2.65, -4.67), (5.37, 2.95, -4.33)),
    "beaconCones": ((2.2, 2.15, -5.15), (8.2, 3.45, -3.85)),
}

# 2. Group builders (world coordinates; origin subtracted at export) ------------


def rgb(name: str) -> Vec3:
    return geom.srgb_hex(PALETTE[name])


def bx(size: Vec3, at: Vec3, color) -> geom.Mesh:
    """Box given as legacy (size, centre) so the numbers read like builders.ts."""
    return geom.box(at, size, color)


def form_lines(left: float, rows: list[tuple[float, float]], z: float, color) -> geom.Mesh:
    """Printed form lines: solid bars 8 cm tall and 1 cm thick, all starting at x = left.

    rows holds (y centre, length) per line. Equal heights and no offsets, so they read as
    printed rules and not as handwriting.
    """
    return geom.merge(
        *[bx((length, 0.08, 0.01), (left + length / 2, y, z), color) for y, length in rows]
    )


BAKE = {"up": 1.0, "side": 0.85, "down": 0.7}  # baked light for background groups (design Art rules)


def build_floor() -> geom.Mesh:
    # Slab with its top on y = 0 (legacy plane x +-8, z -7..5). Panel seams every 2 m, a drain
    # grate 2 cm proud, and two plain walkway bands. Everything above the slab is at most 4 cm.
    seam = rgb("floorSeam")
    parts = [geom.box((0.0, -0.1, -1.0), (16.0, 0.2, 12.0), rgb("floor"))]
    for x in (-6.0, -4.0, -2.0, 0.0, 2.0, 4.0, 6.0):
        parts.append(geom.box((x, 0.002, -1.0), (0.08, 0.004, 12.0), seam))
    for z in (-5.0, -3.0, -1.0, 1.0, 3.0):
        parts.append(geom.box((0.0, 0.002, z), (16.0, 0.004, 0.08), seam))
    parts.append(geom.box((5.0, 0.01, 2.5), (0.5, 0.02, 0.5), rgb("drain")))
    parts.append(geom.box((0.0, 0.002, 2.6), (14.0, 0.004, 0.8), rgb("walkway")))
    parts.append(geom.box((0.0, 0.002, 4.2), (14.0, 0.004, 0.8), rgb("walkway")))
    return geom.shade(geom.merge(*parts), **BAKE)


def build_walls() -> geom.Mesh:
    # Slabs outside the inner planes x = +-8 and z = -7 (0.2 m thick). Legacy planes y 0..6.
    # Relief stays within 0.1 m of the inner planes. The right wall stays flat for z > 1.
    c = rgb("walls")
    parts = [
        geom.box((0.0, 3.0, -7.1), (16.4, 6.0, 0.2), c),
        geom.box((-8.1, 3.0, -1.0), (0.2, 6.0, 12.0), c),
        geom.box((8.1, 3.0, -1.0), (0.2, 6.0, 12.0), c),
        # Wainscot: a darker band 1.2 m high on the back and left walls.
        geom.box((0.0, 0.6, -6.97), (16.0, 1.2, 0.06), rgb("wainscot")),
        geom.box((-7.97, 0.6, -1.0), (0.06, 1.2, 12.0), rgb("wainscot")),
    ]
    # Pilasters every 4 m: on the back wall (x) and on the left wall (z).
    for x in (-6.0, -2.0, 2.0, 6.0):
        parts.append(geom.box((x, 3.0, -6.96), (0.3, 6.0, 0.08), c))
    for z in (-5.0, -1.0, 3.0):
        parts.append(geom.box((-7.96, 3.0, z), (0.08, 6.0, 0.3), c))
    # Two pipe runs on the back wall, a fuse box and a vent grille on the left wall.
    parts.append(geom.cyl("x", (0.0, 2.6, -6.88), 0.05, 16.0, 8, rgb("pipe")))
    parts.append(geom.cyl("x", (0.0, 3.3, -6.88), 0.05, 16.0, 8, rgb("pipe")))
    parts.append(geom.box((-7.94, 1.8, 1.5), (0.1, 0.5, 0.4), rgb("fuse")))
    parts.append(geom.box((-7.95, 4.6, -3.0), (0.08, 0.5, 0.6), rgb("vent")))
    return geom.shade(geom.merge(*parts), **BAKE)


def build_ceiling() -> geom.Mesh:
    # Legacy beams (y 4.7 to 4.9) and fixture housings (x -2 and 1.5). Added: trusses between
    # the beams, a duct, a cable tray and a roof deck. Nothing below y 4.7 except the housings.
    c = rgb("ceiling")
    dark = rgb("roof")
    parts = [
        bx((16.0, 0.2, 0.25), (0.0, 4.8, -2.0), c),
        bx((16.0, 0.2, 0.25), (0.0, 4.8, 2.0), c),
        bx((0.25, 0.2, 12.0), (-4.0, 4.8, -1.0), c),
        bx((0.25, 0.2, 12.0), (4.0, 4.8, -1.0), c),
        bx((1.4, 0.12, 0.3), (-2.0, 4.3, 0.0), c),
        bx((1.4, 0.12, 0.3), (1.5, 4.3, 0.0), c),
    ]
    for x in (-3.0, -1.0, 1.0, 3.0):
        parts.append(bx((0.12, 0.2, 12.0), (x, 4.8, -1.0), c))
    parts.append(bx((16.0, 0.4, 0.5), (0.0, 5.5, -5.5), dark))  # duct, sits on the deck
    parts.append(bx((16.0, 0.06, 0.4), (0.0, 4.75, -6.5), dark))  # cable tray along the back
    parts.append(bx((16.6, 0.1, 12.0), (0.0, 5.25, -1.0), dark))  # roof deck, y 5.2 to 5.3
    return geom.shade(geom.merge(*parts), **BAKE)


def build_tubes() -> geom.Mesh:
    c = rgb("tubes")
    return geom.merge(
        bx((1.2, 0.05, 0.12), (-2.0, 4.2, 0.0), c),
        bx((1.2, 0.05, 0.12), (1.5, 4.2, 0.0), c),
    )


def build_conveyor() -> geom.Mesh:
    c = rgb("conveyor")
    parts = [
        # side rails, each with a lower flange
        bx((6.2, 0.12, 0.05), (-1.0, 0.72, -0.36), c),
        bx((6.2, 0.12, 0.05), (-1.0, 0.72, 0.56), c),
        bx((6.2, 0.06, 0.1), (-1.0, 0.63, -0.36), c),
        bx((6.2, 0.06, 0.1), (-1.0, 0.63, 0.56), c),
        # guide rail along the front edge and four brackets
        bx((5.6, 0.04, 0.03), (-1.0, 1.02, 0.64), c),
        bx((0.03, 0.16, 0.08), (-3.0, 0.92, 0.6), c),
        bx((0.03, 0.16, 0.08), (-1.8, 0.92, 0.6), c),
        bx((0.03, 0.16, 0.08), (-0.6, 0.92, 0.6), c),
        bx((0.03, 0.16, 0.08), (0.6, 0.92, 0.6), c),
        # bracket that holds the encoder, under its wheel axis
        bx((0.1, 0.22, 0.06), (-3.7, 0.72, 0.62), c),
    ]
    for x in (-3.5, -0.5, 1.6):  # three leg pairs, each with a foot plate
        for z in (-0.36, 0.56):
            parts.append(bx((0.06, 0.66, 0.06), (x, 0.33, z), c))
            parts.append(bx((0.14, 0.02, 0.14), (x, 0.01, z), c))
        parts.append(bx((0.05, 0.05, 0.92), (x, 0.3, 0.1), c))  # cross brace under the belt
    # head and tail rollers with end caps, drive shaft toward the motor
    for x in (2.0, -4.0):
        parts.append(geom.cyl("z", (x, 0.85, 0.1), 0.08, 0.9, 8, c))
        parts.append(geom.cyl("z", (x, 0.85, -0.38), 0.1, 0.03, 8, c))
        parts.append(geom.cyl("z", (x, 0.85, 0.58), 0.1, 0.03, 8, c))
    parts.append(geom.cyl("z", (2.0, 0.85, -0.62), 0.04, 0.6, 6, c))
    return geom.merge(*parts)


def build_belt() -> geom.Mesh:
    # Top face at y 0.9, edges chamfered 3 cm. UV from the top view: u along x over -4..2,
    # v along z over -0.3..0.5.
    mesh = geom.bevel_box((-1.0, 0.85, 0.1), (6.0, 0.1, 0.8), 0.03, None)
    return geom.planar_uv_top_down(mesh, -4.0, 2.0, -0.3, 0.5)


def build_encoder() -> geom.Mesh:
    # Wheel on its axis plus a centred cross arm, so the bounds stay centred on the pivot.
    c = rgb("encoder")
    axis = PIVOT["encoder"]
    return geom.merge(
        geom.cyl("z", axis, 0.12, 0.04, 12, c),
        geom.box(axis, (0.22, 0.07, 0.06), c),
        geom.box(axis, (0.07, 0.22, 0.06), c),
    )


def build_motor() -> geom.Mesh:
    # Barrel on the z axis (legacy centre (2.0, 0.9, -1.4), radius 0.32). Base colour 0x7cb4d4
    # (see PALETTE); it stays above the 0.37 selectable floor even with the fan cover darkened.
    c = rgb("motor")
    parts = [geom.cyl("z", (2.0, 0.9, -1.4), 0.32, 0.9, 12, c)]
    for z in (-1.15, -1.4, -1.65):  # three cooling rings, 10 cm thick
        parts.append(geom.cyl("z", (2.0, 0.9, z), 0.34, 0.1, 12, c))
    parts.append(geom.cyl("z", (2.0, 0.9, -1.85), 0.26, 0.1, 12, c))  # end bell, far end
    parts.append(geom.cyl("z", (2.0, 0.9, -2.0), 0.3, 0.08, 12, rgb("fan")))  # fan cover
    parts.append(geom.bevel_box((2.0, 0.55, -1.4), (0.7, 0.12, 0.7), 0.03, c))  # foot plate
    parts.append(geom.bevel_box((1.72, 0.6, -1.4), (0.1, 0.12, 0.2), 0.02, c))  # lug, left
    parts.append(geom.bevel_box((2.28, 0.6, -1.4), (0.1, 0.12, 0.2), 0.02, c))  # lug, right
    parts.append(geom.bevel_box((2.0, 1.33, -1.2), (0.36, 0.22, 0.4), 0.03, c))  # terminal box
    return geom.merge(*parts)


def build_bearing() -> geom.Mesh:
    # Pillow block on the shaft at (2.0, 0.9, -0.65): base plate with bolt pads, housing, two collars.
    c = rgb("bearing")
    parts = [
        geom.bevel_box((2.0, 0.6, -0.65), (0.5, 0.1, 0.4), 0.02, c),
        geom.bevel_box((2.0, 0.8, -0.65), (0.38, 0.3, 0.34), 0.03, c),
        geom.cyl("z", (2.0, 0.9, -0.45), 0.22, 0.05, 10, c),
        geom.cyl("z", (2.0, 0.9, -0.85), 0.22, 0.05, 10, c),
    ]
    for x in (1.8, 2.2):  # bolt pads on the base plate, 10 cm square
        for z in (-0.5, -0.78):
            parts.append(geom.box((x, 0.67, z), (0.1, 0.04, 0.1), c))
    return geom.merge(*parts)


def build_drive() -> geom.Mesh:
    # Cabinet 0.6 x 1.4 x 0.4 at (3.1, 0.7, -1.4). Its silhouette is the louvred door and the
    # conduit stub on top; the PLC cabinet has rack panels and a taller door instead.
    c = rgb("drive")
    parts = [
        geom.bevel_box((3.1, 0.7, -1.4), (0.6, 1.4, 0.4), 0.03, c),
        geom.box((3.1, 0.7, -1.19), (0.5, 1.26, 0.02), c),  # door, 2 cm proud of the front
        geom.box((3.28, 0.7, -1.14), (0.05, 0.2, 0.04), c),  # handle
        geom.cyl("y", (3.1, 1.475, -1.4), 0.045, 0.15, 8, c),  # conduit stub on top
    ]
    for y in (0.9, 1.0, 1.1, 1.2):  # four louvre slats, 9 cm tall, on the upper door
        parts.append(geom.box((3.1, y, -1.17), (0.36, 0.09, 0.03), rgb("louvre")))
    return geom.merge(*parts)


def build_booth() -> geom.Mesh:
    c = rgb("booth")
    return geom.merge(
        bx((3.5, 0.15, 3.0), (5.25, 0.075, -4.5), c),
        bx((3.5, 2.5, 0.1), (5.25, 1.25, -5.95), c),
        bx((0.1, 2.5, 3.0), (6.95, 1.25, -4.5), c),
        bx((3.7, 0.1, 3.2), (5.25, 2.55, -4.5), c),
        bx((0.6, 2.4, 0.1), (3.8, 1.2, -3.05), c),
        bx((0.6, 2.4, 0.1), (6.7, 1.2, -3.05), c),
        bx((2.3, 0.35, 0.1), (5.25, 0.325, -3.05), c),
        bx((2.3, 0.2, 0.1), (5.25, 2.4, -3.05), c),
        bx((0.3, 0.15, 0.3), (5.2, 2.7, -4.5), c),
        # plain shelf in the back-right corner: two boards and two brackets, nothing on it
        geom.box((6.4, 1.2, -5.6), (0.9, 0.04, 0.35), c),
        geom.box((6.4, 1.6, -5.6), (0.9, 0.04, 0.35), c),
        geom.box((6.0, 1.4, -5.85), (0.04, 0.44, 0.1), c),
        geom.box((6.8, 1.4, -5.85), (0.04, 0.44, 0.1), c),
    )


def build_plc() -> geom.Mesh:
    # Cabinet 0.8 x 1.7 x 0.6 at (4.2, 1.0, -5.6). Its silhouette is a taller door with five
    # rack-unit panels. No lamps: the cabinet shows no status.
    c = rgb("plc")
    parts = [
        geom.bevel_box((4.2, 1.0, -5.6), (0.8, 1.7, 0.6), 0.04, c),
        geom.box((4.2, 1.0, -5.29), (0.72, 1.6, 0.02), c),  # tall door, proud of the front
        geom.box((4.5, 0.35, -5.25), (0.04, 0.22, 0.03), c),  # handle
    ]
    for y in (0.5, 0.75, 1.0, 1.25, 1.5):  # rack-unit panels, 20 cm tall
        parts.append(geom.box((4.2, y, -5.27), (0.6, 0.2, 0.02), rgb("rack")))
    return geom.merge(*parts)


def build_desk() -> geom.Mesh:
    # Top at y 0.75 to 0.8, four legs, a drawer front with a plain handle, and a stool pushed
    # under the desk: a seat on a post with a base disc, no backrest.
    c = rgb("desk")
    parts = [geom.box((5.4, 0.775, -3.95), (1.6, 0.05, 0.8), c)]
    for x in (4.65, 6.15):
        for z in (-4.3, -3.6):
            parts.append(geom.box((x, 0.46, z), (0.06, 0.62, 0.06), c))
    parts.append(geom.box((5.0, 0.66, -3.56), (0.6, 0.12, 0.03), c))  # drawer front
    parts.append(geom.box((5.0, 0.66, -3.53), (0.14, 0.02, 0.02), rgb("ink")))  # plain handle
    parts.append(geom.box((5.4, 0.45, -3.9), (0.36, 0.06, 0.36), c))  # stool seat
    parts.append(geom.cyl("y", (5.4, 0.28, -3.9), 0.03, 0.28, 8, c))  # stool post
    parts.append(geom.cyl("y", (5.4, 0.12, -3.9), 0.15, 0.04, 8, c))  # stool base disc
    return geom.merge(*parts)


def build_clipboard() -> geom.Mesh:
    # Board stood at z -3.9 facing +z. The clip sits on top; a base plate and an upright
    # behind the board hold it up, reaching back to z -4.15.
    c = rgb("clipboard")
    return geom.merge(
        bx((0.45, 0.45, 0.03), (5.4, 1.025, -3.9), c),
        bx((0.14, 0.05, 0.05), (5.4, 1.26, -3.9), c),
        bx((0.3, 0.02, 0.23), (5.4, 0.81, -4.035), c),
        bx((0.05, 0.3, 0.04), (5.4, 0.97, -3.935), c),
    )


def build_clipboard_ink() -> geom.Mesh:
    # Three form lines on the board front (z -3.885 to -3.875), left-aligned at x 5.24.
    return form_lines(5.24, [(0.925, 0.32), (1.0425, 0.32), (1.16, 0.22)], -3.88, rgb("ink"))


def build_wall_note() -> geom.Mesh:
    # Paper with its top-right corner folded down onto the face: a plain triangle, 2 mm proud.
    paper = bx((0.4, 0.5, 0.03), (3.8, 1.6, -2.985), rgb("wallNote"))
    fold = geom.Mesh(
        [(3.84, 1.85, -2.968), (4.0, 1.69, -2.968), (4.0, 1.85, -2.968)],
        [(0, 1, 2)],
        [rgb("wallNoteFold")],
    )
    return geom.merge(paper, fold)


def build_note_ink() -> geom.Mesh:
    # Three form lines proud of the paper face (z -2.968 to -2.958), left-aligned at x 3.66.
    return form_lines(3.66, [(1.44, 0.28), (1.60, 0.28), (1.76, 0.20)], -2.963, rgb("ink"))


def build_beacon_lamp() -> geom.Mesh:
    # Short cylinder centred on the lamp origin, with a thin dark ring at its middle.
    centre = PIVOT["beaconLamp"]
    return geom.merge(
        geom.cyl("y", centre, 0.14, 0.24, 12, rgb("beaconBase")),
        geom.cyl("y", centre, 0.15, 0.04, 12, rgb("ink")),
    )


def build_beacon_cones() -> geom.Mesh:
    # Two open 12-segment cones, apex at the lamp, 3 m along +x and -x. No colours.
    apex = PIVOT["beaconCones"]
    return geom.merge(
        geom.cone_open("x", apex, 0.6, 3.0, 12, None),
        geom.cone_open("x", apex, 0.6, -3.0, 12, None),
    )


BUILDERS = {
    "floor": build_floor,
    "walls": build_walls,
    "ceiling": build_ceiling,
    "tubes": build_tubes,
    "conveyor": build_conveyor,
    "belt": build_belt,
    "encoder": build_encoder,
    "motor": build_motor,
    "bearing": build_bearing,
    "drive": build_drive,
    "booth": build_booth,
    "plc": build_plc,
    "desk": build_desk,
    "clipboard": build_clipboard,
    "clipboardInk": build_clipboard_ink,
    "wallNote": build_wall_note,
    "noteInk": build_note_ink,
    "beaconLamp": build_beacon_lamp,
    "beaconCones": build_beacon_cones,
}


def origin_of(name: str) -> Vec3:
    return PIVOT.get(name, ZERO)


def build_all() -> dict[str, geom.Mesh]:
    if set(BUILDERS) != set(GROUPS):
        raise RuntimeError("BUILDERS keys differ from GROUPS")
    return {name: BUILDERS[name]() for name in GROUPS}


# 4. Self-checks (before export) ----------------------------------------------------


def self_checks(meshes: dict[str, geom.Mesh]) -> None:
    problems: list[str] = []
    total = 0
    for name in GROUPS:
        mesh = meshes[name]
        tris = geom.triangle_count(mesh)
        total += tris
        if tris > BUDGET[name]:
            problems.append(f"{name}: {tris} triangles over budget {BUDGET[name]}")

        lo, hi = geom.bounds(mesh)  # world bounds: builders keep world coordinates
        env_lo, env_hi = ENVELOPE[name]
        for axis in range(3):
            if lo[axis] < env_lo[axis] - 1e-9 or hi[axis] > env_hi[axis] + 1e-9:
                problems.append(
                    f"{name}: bounds {tuple(round(v, 3) for v in lo)}..{tuple(round(v, 3) for v in hi)}"
                    f" leave the Layout_Envelope {env_lo}..{env_hi}"
                )
                break

        has_colors = mesh.colors is not None
        if has_colors == (name in NO_COLOR_GROUPS):
            problems.append(f"{name}: vertex colours present={has_colors}, expected {name not in NO_COLOR_GROUPS}")
        has_uvs = mesh.uvs is not None
        if has_uvs != (name == "belt"):
            problems.append(f"{name}: UVs present={has_uvs}, expected only on belt")

        albedo = geom.albedo_stats(mesh)
        if albedo is not None:
            if name in SELECTABLE_GROUPS and albedo[0] < SELECTABLE_MIN_MEAN:
                problems.append(f"{name}: mean albedo {albedo[0]:.4f} below {SELECTABLE_MIN_MEAN}")
            if name in BACKGROUND_GROUPS and albedo[0] > BACKGROUND_MAX_MEAN:
                problems.append(f"{name}: mean albedo {albedo[0]:.4f} above {BACKGROUND_MAX_MEAN}")

    if total > MAX_TOTAL_TRIANGLES:
        problems.append(f"total {total} triangles over {MAX_TOTAL_TRIANGLES}")
    if problems:
        raise RuntimeError("self-check failed:\n  " + "\n  ".join(problems))


# 5. Blender objects ----------------------------------------------------------------


def to_blender(p: Vec3) -> Vec3:
    """three.js world (x, y, z) to Blender Z-up (x, -z, y). A rotation, so winding is kept."""
    return (p[0], -p[2], p[1])


def sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def build_scene(meshes: dict[str, geom.Mesh]) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    for name in GROUPS:
        mesh = meshes[name]
        origin = origin_of(name)
        data = bpy.data.meshes.new(name)
        local = [to_blender(sub(v, origin)) for v in mesh.verts]
        data.from_pydata(local, [], [list(f) for f in mesh.faces])
        data.update()
        for poly in data.polygons:
            poly.use_smooth = False  # flat shading
        if mesh.colors is not None:
            attr = data.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
            for poly, c in zip(data.polygons, mesh.colors):
                for loop in poly.loop_indices:
                    attr.data[loop].color = (c[0], c[1], c[2], 1.0)
            data.color_attributes.active_color = attr
        if mesh.uvs is not None:
            uv = data.uv_layers.new(name="UVMap")
            for poly, corners in zip(data.polygons, mesh.uvs):
                for loop, (u, v) in zip(poly.loop_indices, corners):
                    uv.data[loop].uv = (u, v)
        obj = bpy.data.objects.new(name, data)
        obj.location = to_blender(origin)
        scene.collection.objects.link(obj)


# 6. Export -------------------------------------------------------------------------

EXPORT_SETTINGS = {
    "export_format": "GLB",
    "export_yup": True,
    "use_selection": False,
    "export_apply": True,
    "export_normals": True,
    "export_texcoords": True,
    "export_materials": "NONE",
    "export_vertex_color": "ACTIVE",
    "export_active_vertex_color_when_no_material": True,
    "export_cameras": False,
    "export_lights": False,
    "export_animations": False,
    "export_skins": False,
    "export_extras": False,
    "export_draco_mesh_compression_enable": False,
    "check_existing": False,
}
REQUIRED_EXPORT = ("export_format", "export_yup", "export_normals", "export_texcoords")


def export_glb(path: str) -> None:
    operator = bpy.ops.export_scene.gltf
    known = {prop.identifier for prop in operator.get_rna_type().properties}
    kwargs = {}
    for key, value in EXPORT_SETTINGS.items():
        if key in known:
            kwargs[key] = value
        elif key in REQUIRED_EXPORT:
            raise RuntimeError(f"exporter lacks required option {key}")
        else:
            print(f"[line3] exporter option not in this Blender, skipped: {key}")
    result = operator(filepath=path, **kwargs)
    if "FINISHED" not in result:
        raise RuntimeError(f"glTF export did not finish: {result}")


# 7. Post-export verification (no bpy: reads the file back) ------------------------

FORBIDDEN_KEYS = (
    "images",
    "textures",
    "samplers",
    "materials",
    "cameras",
    "animations",
    "skins",
    "extensionsUsed",
    "extensionsRequired",
)
JSON_CHUNK = 0x4E4F534A


def read_glb_json(path: str) -> dict:
    with open(path, "rb") as fh:
        data = fh.read()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2 or length != len(data):
        raise RuntimeError("GLB header is not a valid glTF 2.0 container")
    offset = 12
    while offset < len(data):
        chunk_len, chunk_type = struct.unpack_from("<II", data, offset)
        body = data[offset + 8 : offset + 8 + chunk_len]
        if chunk_type == JSON_CHUNK:
            return json.loads(body.decode("utf-8"))
        offset += 8 + chunk_len
    raise RuntimeError("GLB has no JSON chunk")


def verify_glb(doc: dict, meshes: dict[str, geom.Mesh]) -> dict[str, int]:
    """Check the exported file against the authored meshes. Returns vertex count per group."""
    for key in FORBIDDEN_KEYS:
        if key in doc:
            raise RuntimeError(f"GLB JSON must not contain '{key}'")
    nodes = doc.get("nodes", [])
    if sorted(n.get("name", "") for n in nodes) != sorted(GROUPS):
        raise RuntimeError("GLB nodes are not exactly the 19 group names")

    meshes_json = doc["meshes"]
    accessors = doc["accessors"]
    vertex_counts: dict[str, int] = {}
    for node in nodes:
        name = node["name"]
        mesh = meshes[name]
        if "children" in node:
            raise RuntimeError(f"{name}: node has children")
        if node.get("rotation", [0, 0, 0, 1]) != [0, 0, 0, 1]:
            raise RuntimeError(f"{name}: node rotation is not identity")
        if node.get("scale", [1, 1, 1]) != [1, 1, 1]:
            raise RuntimeError(f"{name}: node scale is not unit")
        translation = node.get("translation", [0, 0, 0])
        if any(abs(translation[i] - origin_of(name)[i]) > 1e-5 for i in range(3)):
            raise RuntimeError(f"{name}: node translation {translation} is not the origin")

        primitives = meshes_json[node["mesh"]]["primitives"]
        if len(primitives) != 1:
            raise RuntimeError(f"{name}: expected one primitive, found {len(primitives)}")
        prim = primitives[0]
        attrs = prim["attributes"]
        position = accessors[attrs["POSITION"]]
        vertex_counts[name] = position["count"]

        index_count = accessors[prim["indices"]]["count"] if "indices" in prim else position["count"]
        if index_count % 3 != 0 or index_count // 3 != geom.triangle_count(mesh):
            raise RuntimeError(
                f"{name}: exported {index_count // 3} triangles, authored {geom.triangle_count(mesh)}"
            )
        if ("COLOR_0" in attrs) != (name not in NO_COLOR_GROUPS):
            raise RuntimeError(f"{name}: COLOR_0 presence is wrong")
        if ("TEXCOORD_0" in attrs) != (name == "belt"):
            raise RuntimeError(f"{name}: TEXCOORD_0 presence is wrong")

        lo, hi = geom.bounds(mesh)
        origin = origin_of(name)
        local_lo = sub(lo, origin)
        local_hi = sub(hi, origin)
        for axis in range(3):
            if abs(position["min"][axis] - local_lo[axis]) > 1e-4 or abs(position["max"][axis] - local_hi[axis]) > 1e-4:
                raise RuntimeError(f"{name}: POSITION bounds differ from the authored mesh")
    return vertex_counts


# 8. Manifest -----------------------------------------------------------------------


def plain(value):
    """Round floats to five decimals and turn tuples into lists, recursively."""
    if isinstance(value, float):
        return round(value, 5) + 0.0  # + 0.0 turns -0.0 into 0.0
    if isinstance(value, (tuple, list)):
        return [plain(v) for v in value]
    if isinstance(value, dict):
        return {k: plain(v) for k, v in value.items()}
    return value


def build_manifest(meshes, vertex_counts, glb_bytes: int) -> dict:
    groups = {}
    total_tris = 0
    total_verts = 0
    for name in GROUPS:
        mesh = meshes[name]
        tris = geom.triangle_count(mesh)
        lo, hi = geom.bounds(mesh)
        albedo = geom.albedo_stats(mesh)
        groups[name] = {
            "albedo": None if albedo is None else {"max": albedo[1], "mean": albedo[0]},
            "bounds": {"max": hi, "min": lo},
            "budget": BUDGET[name],
            "origin": origin_of(name),
            "triangles": tris,
            "vertices": vertex_counts[name],
        }
        total_tris += tris
        total_verts += vertex_counts[name]
    return plain(
        {
            "schema": SCHEMA,
            "generator": GENERATOR,
            "blender": bpy.app.version_string,
            "units": "metres, three.js world axes (Y up)",
            "glb": {"file": GLB_RELATIVE, "bytes": glb_bytes},
            "totals": {"groups": len(GROUPS), "triangles": total_tris, "vertices": total_verts},
            "groups": groups,
        }
    )


def write_text(path: str, text: str) -> None:
    folder = os.path.dirname(os.path.abspath(path))
    os.makedirs(folder, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


# Entry point -----------------------------------------------------------------------


def script_args() -> list[str]:
    """Arguments after the `--` separator that Blender passes through to the script."""
    argv = sys.argv
    return argv[argv.index("--") + 1 :] if "--" in argv else []


def run_build(out: str, manifest_path: str) -> None:
    meshes = build_all()
    self_checks(meshes)
    build_scene(meshes)
    write_dir = os.path.dirname(os.path.abspath(out))
    os.makedirs(write_dir, exist_ok=True)
    export_glb(out)
    glb_bytes = os.path.getsize(out)
    doc = read_glb_json(out)
    vertex_counts = verify_glb(doc, meshes)
    manifest = build_manifest(meshes, vertex_counts, glb_bytes)
    write_text(manifest_path, json.dumps(manifest, sort_keys=True, indent=2) + "\n")

    total = 0
    for name in GROUPS:
        tris = geom.triangle_count(meshes[name])
        total += tris
        print(f"[line3] group={name} tris={tris} budget={BUDGET[name]}")
    print(f"[line3] total tris={total} glb_bytes={glb_bytes}")


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Build public/models/line3.glb and its manifest")
    parser.add_argument("--selftest", action="store_true", help="run the geometry checks and exit")
    parser.add_argument("--out", help="GLB output path")
    parser.add_argument("--manifest", help="manifest output path")
    args = parser.parse_args(argv)
    if args.selftest:
        count = geom.selftest()
        print(f"[geom] selftest ok ({count} checks)")
        return 0
    if not args.out or not args.manifest:
        parser.error("--out and --manifest are required for a build")
    run_build(args.out, args.manifest)
    return 0


if __name__ == "__main__":
    sys.exit(main(script_args()))
