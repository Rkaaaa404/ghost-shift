"""Pure geometry core for the Line 3 shed.

No bpy, no random numbers, no clock: the same calls always give the same meshes.
Axes are three.js world axes: X right, Y up, Z toward the camera, metres.
Each face lists its vertices counter-clockwise seen from outside the solid.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

Vec3 = tuple[float, float, float]

LUMA = (0.2126, 0.7152, 0.0722)
SHADE_FLOOR = 0.6
_AXES = {"x": 0, "y": 1, "z": 2}
_SQUARE = ((-1, -1), (1, -1), (1, 1), (-1, 1))  # cyclic order around a face
_ROUND = 9


@dataclass
class Mesh:
    verts: list[Vec3]
    faces: list[tuple[int, ...]]  # 3 or more indices per face
    colors: list[Vec3] | None  # one linear RGB per face; None means no colour attribute
    uvs: list[list[tuple[float, float]]] | None = None  # per face, per corner (belt only)


# ---------------------------------------------------------------- vectors


def _add(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _sub(a: Vec3, b: Vec3) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _scale(a: Vec3, s: float) -> Vec3:
    return (a[0] * s, a[1] * s, a[2] * s)


def _cross(a: Vec3, b: Vec3) -> Vec3:
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _dot(a: Vec3, b: Vec3) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _length(a: Vec3) -> float:
    return math.sqrt(_dot(a, a))


def _mean(points: list[Vec3]) -> Vec3:
    n = len(points)
    return (
        sum(p[0] for p in points) / n,
        sum(p[1] for p in points) / n,
        sum(p[2] for p in points) / n,
    )


def _at(center: Vec3, offsets: dict[int, float]) -> Vec3:
    return (center[0] + offsets[0], center[1] + offsets[1], center[2] + offsets[2])


def _others(axis: int) -> list[int]:
    return [i for i in range(3) if i != axis]


def _area_vector(poly: list[Vec3]) -> Vec3:
    """Newell area vector: half the sum of p_i x p_(i+1). Its length is the polygon area."""
    total = (0.0, 0.0, 0.0)
    for i, p in enumerate(poly):
        total = _add(total, _cross(p, poly[(i + 1) % len(poly)]))
    return _scale(total, 0.5)


def _outward(poly: list[Vec3], interior: Vec3) -> list[Vec3]:
    """Wind a face of a convex solid so its normal points away from an interior point."""
    if _dot(_area_vector(poly), _sub(_mean(poly), interior)) < 0:
        return poly[::-1]
    return poly


def _solid(polys: list[list[Vec3]], interior: Vec3, color: Vec3 | None) -> Mesh:
    """Assemble convex faces, each with its own vertices, all wound outward."""
    verts: list[Vec3] = []
    faces: list[tuple[int, ...]] = []
    for poly in polys:
        poly = _outward(poly, interior)
        start = len(verts)
        verts.extend(poly)
        faces.append(tuple(range(start, start + len(poly))))
    colors = None if color is None else [color] * len(faces)
    return Mesh(verts, faces, colors)


# ---------------------------------------------------------------- primitives


def srgb_hex(value: int) -> Vec3:
    """Convert a 0xRRGGBB sRGB colour to linear RGB."""
    out: list[float] = []
    for shift in (16, 8, 0):
        c = ((value >> shift) & 0xFF) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2])


def _box_polys(center: Vec3, size: Vec3) -> list[list[Vec3]]:
    h = [s / 2 for s in size]
    polys: list[list[Vec3]] = []
    for a in range(3):
        b, c = _others(a)
        for s in (-1, 1):
            poly = [
                _at(center, {a: s * h[a], b: u * h[b], c: v * h[c]})
                for u, v in _SQUARE
            ]
            polys.append(poly)
    return polys


def box(center: Vec3, size: Vec3, color: Vec3 | None) -> Mesh:
    """Axis-aligned box: 8 corners, 6 quads (12 triangles)."""
    return _solid(_box_polys(center, size), center, color)


def bevel_box(center: Vec3, size: Vec3, bevel: float, color: Vec3 | None) -> Mesh:
    """Box with every edge and corner chamfered by `bevel` metres.

    Built from 24 points on the faces, inset by `bevel` from each cube edge.
    Faces: 6 squares, 12 edge bands (4 vertices each), 8 corner triangles (44 triangles).
    """
    h = [s / 2 for s in size]
    if not 0 < bevel < min(h):
        raise ValueError(f"bevel {bevel} must be above 0 and below half the smallest size")
    ih = [x - bevel for x in h]

    def point(spec: dict[int, tuple[int, bool]]) -> Vec3:
        # spec[axis] = (sign, inset): inset picks the reduced half-size on that axis.
        offsets = {i: spec[i][0] * (ih[i] if spec[i][1] else h[i]) for i in range(3)}
        return _at(center, offsets)

    polys: list[list[Vec3]] = []
    for a in range(3):  # 6 square faces
        b, c = _others(a)
        for s in (-1, 1):
            polys.append(
                [point({a: (s, False), b: (u, True), c: (v, True)}) for u, v in _SQUARE]
            )
    for a in range(3):  # 12 edge bands, one per cube edge
        for b in range(a + 1, 3):
            c = 3 - a - b
            for sa in (-1, 1):
                for sb in (-1, 1):
                    polys.append(
                        [
                            point({a: (sa, False), b: (sb, True), c: (1, True)}),
                            point({a: (sa, False), b: (sb, True), c: (-1, True)}),
                            point({a: (sa, True), b: (sb, False), c: (-1, True)}),
                            point({a: (sa, True), b: (sb, False), c: (1, True)}),
                        ]
                    )
    for sx in (-1, 1):  # 8 corner triangles
        for sy in (-1, 1):
            for sz in (-1, 1):
                signs = (sx, sy, sz)
                polys.append(
                    [point({i: (signs[i], i != f) for i in range(3)}) for f in range(3)]
                )
    return _solid(polys, center, color)


def _ring(center: Vec3, axis: int, along: float, radius: float, segments: int) -> list[Vec3]:
    b, c = _others(axis)
    pts: list[Vec3] = []
    for i in range(segments):
        t = 2 * math.pi * i / segments
        pts.append(_at(center, {axis: along, b: radius * math.cos(t), c: radius * math.sin(t)}))
    return pts


def cyl(
    axis: str,
    center: Vec3,
    radius: float,
    length: float,
    segments: int,
    color: Vec3 | None,
    radius2: float | None = None,
    caps: bool = True,
) -> Mesh:
    """Cylinder (or frustum when radius2 is set) centred on `center`, along `axis`.

    Side: `segments` quads. With caps: two n-gons, so 4n - 4 triangles in total.
    """
    if segments < 3:
        raise ValueError("a cylinder needs at least 3 segments")
    a = _AXES[axis]
    r2 = radius if radius2 is None else radius2
    start = _ring(center, a, -length / 2, radius, segments)
    end = _ring(center, a, length / 2, r2, segments)
    polys: list[list[Vec3]] = []
    for i in range(segments):
        j = (i + 1) % segments
        polys.append([start[i], start[j], end[j], end[i]])
    if caps:
        polys.append(start)
        polys.append(end)
    return _solid(polys, center, color)


def cone_open(
    axis: str,
    apex: Vec3,
    radius: float,
    length: float,
    segments: int,
    color: Vec3 | None,
) -> Mesh:
    """Cone with its tip at `apex` and its open base `length` metres along `axis`.

    A negative length points the cone along the negative axis. One triangle per segment.
    """
    if segments < 3:
        raise ValueError("a cone needs at least 3 segments")
    a = _AXES[axis]
    ring = _ring(apex, a, length, radius, segments)
    polys = [[apex, ring[i], ring[(i + 1) % segments]] for i in range(segments)]
    interior = _at(apex, {a: length / 2, _others(a)[0]: 0.0, _others(a)[1]: 0.0})
    return _solid(polys, interior, color)


def prism(points_xz: list[tuple[float, float]], y0: float, y1: float, color: Vec3 | None) -> Mesh:
    """Extrude a convex polygon given in (x, z) from height y0 to y1."""
    n = len(points_xz)
    bottom = [(x, y0, z) for x, z in points_xz]
    top = [(x, y1, z) for x, z in points_xz]
    polys: list[list[Vec3]] = [bottom, top]
    for i in range(n):
        j = (i + 1) % n
        polys.append([bottom[i], bottom[j], top[j], top[i]])
    cx = sum(x for x, _ in points_xz) / n
    cz = sum(z for _, z in points_xz) / n
    return _solid(polys, (cx, (y0 + y1) / 2, cz), color)


# ---------------------------------------------------------------- operations


def merge(*meshes: Mesh) -> Mesh:
    """Concatenate meshes. Colours must be present on all of them or none of them."""
    if len({m.colors is None for m in meshes}) > 1:
        raise ValueError("merge: either every mesh has colours or none does")
    has_uvs = any(m.uvs is not None for m in meshes)
    verts: list[Vec3] = []
    faces: list[tuple[int, ...]] = []
    colors: list[Vec3] = []
    uvs: list[list[tuple[float, float]]] = []
    for m in meshes:
        offset = len(verts)
        verts.extend(m.verts)
        faces.extend(tuple(i + offset for i in f) for f in m.faces)
        if m.colors is not None:
            colors.extend(m.colors)
        if has_uvs:
            if m.uvs is not None:
                uvs.extend(m.uvs)
            else:
                uvs.extend([(0.0, 0.0)] * len(f) for f in m.faces)
    return Mesh(
        verts,
        faces,
        None if meshes and meshes[0].colors is None else colors,
        uvs if has_uvs else None,
    )


def recolor(mesh: Mesh, color: Vec3 | None) -> Mesh:
    """Copy of `mesh` with one colour on every face (None removes the colour attribute)."""
    colors = None if color is None else [color] * len(mesh.faces)
    return Mesh(list(mesh.verts), list(mesh.faces), colors, mesh.uvs)


def shade(
    mesh: Mesh,
    up: float = 1.0,
    side: float = 1.0,
    down: float = 0.7,
    floor: float | None = None,
) -> Mesh:
    """Bake a light: multiply each face colour by a factor chosen from its normal.

    Faces that point up (normal y > 0.5) get `up`, faces that point down get `down`,
    and the rest get `side`. Every factor is clamped to [floor, 1.0]; floor defaults to 0.6.
    """
    if mesh.colors is None:
        raise ValueError("shade needs face colours")
    lo = SHADE_FLOOR if floor is None else floor
    colors: list[Vec3] = []
    for face, col in zip(mesh.faces, mesh.colors):
        poly = [mesh.verts[i] for i in face]
        n = _area_vector(poly)
        length = _length(n)
        ny = n[1] / length if length > 0 else 0.0
        factor = up if ny > 0.5 else down if ny < -0.5 else side
        factor = min(1.0, max(lo, factor))
        colors.append(_scale(col, factor))
    return Mesh(list(mesh.verts), list(mesh.faces), colors, mesh.uvs)


def planar_uv_top_down(mesh: Mesh, x0: float, x1: float, z0: float, z1: float) -> Mesh:
    """Set UVs from the top view: u = (x - x0) / (x1 - x0), v = (z - z0) / (z1 - z0)."""
    if x1 == x0 or z1 == z0:
        raise ValueError("planar_uv_top_down needs a non-empty x and z range")
    uvs: list[list[tuple[float, float]]] = []
    for face in mesh.faces:
        corners: list[tuple[float, float]] = []
        for i in face:
            x, _, z = mesh.verts[i]
            corners.append(((x - x0) / (x1 - x0), (z - z0) / (z1 - z0)))
        uvs.append(corners)
    return Mesh(list(mesh.verts), list(mesh.faces), mesh.colors, uvs)


# ---------------------------------------------------------------- measures


def triangle_count(mesh: Mesh) -> int:
    return sum(len(f) - 2 for f in mesh.faces)


def bounds(mesh: Mesh) -> tuple[Vec3, Vec3]:
    xs = [v[0] for v in mesh.verts]
    ys = [v[1] for v in mesh.verts]
    zs = [v[2] for v in mesh.verts]
    return ((min(xs), min(ys), min(zs)), (max(xs), max(ys), max(zs)))


def signed_volume(mesh: Mesh) -> float:
    """Volume of a closed mesh; positive when faces wind outward."""
    total = 0.0
    for face in mesh.faces:
        p0 = mesh.verts[face[0]]
        for k in range(1, len(face) - 1):
            total += _dot(p0, _cross(mesh.verts[face[k]], mesh.verts[face[k + 1]]))
    return total / 6.0


def albedo_stats(mesh: Mesh) -> tuple[float, float] | None:
    """(mean, max) of the luminance of the face colours, mean weighted by area.

    Returns None when the mesh has no colours. Luminance uses the Rec. 709 weights on linear RGB.
    """
    if mesh.colors is None:
        return None
    weighted = 0.0
    area_sum = 0.0
    peak = 0.0
    for face, col in zip(mesh.faces, mesh.colors):
        lum = LUMA[0] * col[0] + LUMA[1] * col[1] + LUMA[2] * col[2]
        peak = max(peak, lum)
        area = _length(_area_vector([mesh.verts[i] for i in face]))
        weighted += area * lum
        area_sum += area
    if area_sum <= 0:
        raise ValueError("albedo_stats needs a mesh with area")
    return (weighted / area_sum, peak)


def _key(p: Vec3) -> tuple[float, float, float]:
    return tuple(round(c, _ROUND) + 0.0 for c in p)  # type: ignore[return-value]


def _closed_outward(mesh: Mesh) -> bool:
    """True when every directed edge has exactly one reverse edge (closed, consistently wound)."""
    counts: dict[tuple, int] = {}
    for face in mesh.faces:
        keys = [_key(mesh.verts[i]) for i in face]
        for j, p in enumerate(keys):
            edge = (p, keys[(j + 1) % len(keys)])
            counts[edge] = counts.get(edge, 0) + 1
    return all(n == 1 and counts.get((q, p), 0) == 1 for (p, q), n in counts.items())


def _close(a: float, b: float, tol: float = 1e-6) -> bool:
    return abs(a - b) <= tol


def _close_vec(a: Vec3, b: Vec3, tol: float = 1e-6) -> bool:
    return all(_close(x, y, tol) for x, y in zip(a, b))


# ---------------------------------------------------------------- self-test


def selftest() -> int:
    """Run the geometry checks. Raises AssertionError on the first failure.

    Returns the number of checks that ran.
    """
    ran = 0

    def check(ok: bool, name: str) -> None:
        nonlocal ran
        ran += 1
        if not ok:
            raise AssertionError(f"geom selftest failed: {name}")

    white: Vec3 = (1.0, 1.0, 1.0)

    # box
    b = box((0.0, 0.0, 0.0), (2.0, 3.0, 4.0), white)
    check(triangle_count(b) == 12, "box has 12 triangles")
    check(_close(signed_volume(b), 24.0, 1e-9), "box volume is sx*sy*sz")
    check(_closed_outward(b), "box is closed and wound outward")
    inward = Mesh(b.verts, [tuple(reversed(f)) for f in b.faces], b.colors)
    check(signed_volume(inward) < 0, "box wound inward has negative volume")

    # capped cylinder
    cy = cyl("y", (0.0, 0.0, 0.0), 1.0, 2.0, 8, white)
    check(triangle_count(cy) == 4 * 8 - 4, "capped cylinder has 4n-4 triangles")
    check(_closed_outward(cy), "cylinder is closed and wound outward")
    check(0 < signed_volume(cy) <= math.pi * 1.0 * 1.0 * 2.0, "cylinder volume fits in a true cylinder")

    # open cone
    cone = cone_open("x", (0.0, 0.0, 0.0), 0.6, 3.0, 12, white)
    check(triangle_count(cone) == 12, "open cone has n triangles")
    lo, hi = bounds(cone)
    check(_close(lo[0], 0.0) and _close(hi[0], 3.0), "cone runs from apex to base along its axis")

    # bevel box
    bev = bevel_box((0.0, 0.0, 0.0), (2.0, 2.0, 2.0), 0.1, white)
    check(triangle_count(bev) == 44, "bevel box has 44 triangles")
    check(_closed_outward(bev), "bevel box is closed and wound outward")
    check(0 < signed_volume(bev) < 8.0, "bevel box volume is less than the box")

    # merge
    m2 = merge(b, b)
    check(triangle_count(m2) == 24 and len(m2.verts) == 2 * len(b.verts), "merge adds counts")

    # shade
    sh = shade(box((0.0, 0.0, 0.0), (1.0, 1.0, 1.0), white), up=1.0, side=0.85, down=0.7)
    check(
        all(0.6 <= c[0] <= 1.0 and c[0] == c[1] == c[2] for c in sh.colors),
        "shade factors stay in [0.6, 1.0]",
    )

    # planar UV
    uvb = planar_uv_top_down(box((0.0, 0.0, 0.0), (2.0, 1.0, 4.0), white), -1.0, 1.0, -2.0, 2.0)
    uv_ok = True
    for face, corners in zip(uvb.faces, uvb.uvs):
        for i, (u, v) in zip(face, corners):
            x, _, z = uvb.verts[i]
            uv_ok = uv_ok and _close(u, (x + 1.0) / 2.0, 1e-9) and _close(v, (z + 2.0) / 4.0, 1e-9)
    check(uv_ok, "planar UV is (x - x0) / (x1 - x0) and (z - z0) / (z1 - z0)")

    # albedo and colour
    check(albedo_stats(b) is not None and _close(albedo_stats(b)[0], 1.0, 1e-9), "white box mean albedo is 1")
    check(albedo_stats(b) is not None and _close(albedo_stats(b)[1], 1.0, 1e-9), "white box max albedo is 1")
    check(albedo_stats(recolor(b, None)) is None, "a mesh without colours has no albedo")
    check(_close_vec(srgb_hex(0xFFFFFF), white, 1e-9), "sRGB white is linear 1")
    check(_close_vec(srgb_hex(0x000000), (0.0, 0.0, 0.0), 1e-9), "sRGB black is linear 0")
    check(_close(srgb_hex(0x808080)[0], 0.2158605, 1e-6), "sRGB mid grey is linear 0.2159")

    # bounds
    check(
        _close_vec(bounds(box((1.0, 2.0, 3.0), (1.0, 1.0, 1.0), white))[0], (0.5, 1.5, 2.5)),
        "bounds minimum follows the box centre",
    )

    # prism
    pr = prism([(0.0, 0.0), (2.0, 0.0), (0.0, 2.0)], 0.0, 1.5, white)
    check(triangle_count(pr) == 8, "triangular prism has 8 triangles")
    check(_closed_outward(pr) and _close(signed_volume(pr), 3.0, 1e-9), "prism volume is area times height")

    return ran
