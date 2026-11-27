# Art

Developer tooling for the Line 3 shed. Blender writes `public/models/line3.glb` and `art/blender/line3.manifest.json`. The game never runs Blender, and tests, CI and `npm run build` never start it. Only the artist needs Blender 5.3.

## How to run

From the repository root:

```powershell
powershell -NoProfile -File art/build.ps1                 # rebuild the GLB and manifest
powershell -NoProfile -File art/build.ps1 -Preview        # also write the preview PNGs
powershell -NoProfile -File art/build.ps1 -Preview -Closeups   # plus one close-up per witness group
powershell -NoProfile -File art/build.ps1 -SelfTest       # geometry checks only
powershell -NoProfile -File art/build.ps1 -BlenderExe "D:\Tools\blender.exe"
```

The wrapper looks for Blender at `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`, or at `$env:BLENDER_EXE` when set. It runs the Asset_Script (`blender/build_line3.py`) headless and stops with a non-zero exit code when Blender fails or a self-check fails.

The Asset_Script writes only the two files it is given (`--out`, `--manifest`). It prints one `[line3] group=<name> tris=<n> budget=<n>` line per group and one `[line3] total tris=<n> glb_bytes=<n>` line.

## Determinism

The build uses no random numbers, clock, host or absolute path. Two rebuilds give byte-identical files. To check, hash the GLB and the manifest, rebuild, and hash again:

```powershell
$a = Get-FileHash public/models/line3.glb, art/blender/line3.manifest.json -Algorithm SHA256
powershell -NoProfile -File art/build.ps1
$b = Get-FileHash public/models/line3.glb, art/blender/line3.manifest.json -Algorithm SHA256
Compare-Object $a.Hash $b.Hash    # no output means identical
```

## Rules

- **Never edit the GLB by hand.** Change `blender/build_line3.py` (or `geom.py`), run `build.ps1`, and commit the regenerated `public/models/line3.glb` and manifest together.
- **Content rules.** No people or body-shaped objects, no debris on or against the belt or guide rail, no text, numbers, arrows, hazard stripes, gauges or status-coloured lamps. The automated tests in `src/scene/assets/` enforce the zones and budgets.
- **Detail size.** No feature smaller than 6 cm. Coloured strips and patches are at least 8 cm wide, or they flicker under vertex snapping.
- **Budgets.** Each group has a triangle budget in `build_line3.py`. The total stays under 8,000.
- **Previews.** `build.ps1 -Preview` writes PNGs to `art/previews/` (git-ignored). Previews show the shapes, not the game's fog, dim light or dither.

## Preview checklist

Open each preview and answer yes or no to each question. A "no" means the art is not done.

1. Seven witness parts are each identifiable by shape alone (drive cabinet, motor, belt with wheel, PLC cabinet, bearing block, wall note, clipboard).
2. The whole line is centred and nothing solid cuts off or hides a witness part. The beacon cones are a translucent light sweep, so they are judged only on hiding no witness part.
3. No person, body part, clothing or helmet shape appears anywhere.
4. Nothing sits on or against the belt or guide rail except the rail and its four brackets.
5. No letter, number, symbol, arrow, hazard stripe, dial or gauge appears.
6. Nothing in the booth looks like a status light (red, green or amber lamps).
7. The lower third of the 427 × 240 image reads as a floor and machines, not as noise.

Check `investigation_427x240.png` and `investigation_x3.png` first, then the close-up of each group you changed.

## Adding a group

1. Add a `build_<group>()` function to `blender/build_line3.py` that returns a mesh in world coordinates (Y up, metres). If the group has its own origin, add it to `PIVOT`.
2. Add the group name to `GROUPS`, its triangle budget to `BUDGET`, its colour to `PALETTE`, and to `SELECTABLE_GROUPS` or `BACKGROUND_GROUPS` when it fits one of them.
3. Add the same name to `GEOMETRY_GROUPS` in `src/scene/assets/groups.ts`, and to `WITNESS_GROUPS` if a witness uses it.
4. Run `build.ps1 -Preview -Closeups`, check the previews, then run `npx vitest run src/scene`. The manifest, content and look tests check the new group.

## Vendoring a CC0 kit (optional)

A third-party kit is optional. When one is used:

- It must be CC0. Put its files under `art/vendor/<kit>/` with its licence file.
- The user supplies the files. Nothing is downloaded during a build or an agent run.
- The Asset_Script imports the kit from that path only.
- Its meshes are recoloured into the palette, reduced to the group budgets, flat shaded, and must pass the same checks as the rest of the art.
- `art/CREDITS.md` lists each file with its source, author, URL and licence. The README Credits section links to it.

No kit is vendored at present.

## Confirmed exporter settings

Probed with Blender 5.3.0 (`blender.exe -b --factory-startup`, task 1.1). Every option in `design.md` (Exporter settings) exists in 5.3, so none was dropped.

| Option                                                                                  | Value used | Result                                                                                                        |
| --------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------- |
| `export_format`                                                                         | `'GLB'`    | Confirmed. One file, 2112 bytes for the probe cube.                                                           |
| `export_yup`                                                                            | `True`     | Confirmed. Object location (1, -3, 2) became node translation [1, 2, 3].                                      |
| `use_selection`                                                                         | `False`    | Confirmed as present. The probe scene held one object.                                                        |
| `export_apply`                                                                          | `True`     | Confirmed as present.                                                                                         |
| `export_normals`                                                                        | `True`     | Confirmed. Flat faces give identical normals per triangle.                                                    |
| `export_texcoords`                                                                      | `True`     | Confirmed. `TEXCOORD_0` written.                                                                              |
| `export_materials`                                                                      | `'NONE'`   | Confirmed. Enum items: `EXPORT`, `PLACEHOLDER`, `VIEWPORT`, `NONE`. No materials, images or textures written. |
| `export_vertex_color`                                                                   | `'ACTIVE'` | Confirmed. Enum items: `MATERIAL`, `ACTIVE`, `NAME`, `NONE`. `COLOR_0` written with no material.              |
| `export_active_vertex_color_when_no_material`                                           | `True`     | Confirmed as present in 5.3.                                                                                  |
| `export_cameras`, `export_lights`, `export_animations`, `export_skins`, `export_extras` | `False`    | Confirmed as present.                                                                                         |
| `export_draco_mesh_compression_enable`                                                  | `False`    | Confirmed as present.                                                                                         |
| `check_existing`                                                                        | `False`    | Confirmed as present.                                                                                         |

### Changed facts

- **`COLOR_0` is not float.** `design.md` F3 expects float linear values. The exporter writes `COLOR_0` as `VEC4`, `componentType` 5123 (UNSIGNED_SHORT), `normalized: true`. Values are quantised to 1/65535, so 0.2 reads back as 13107 (0.200004), and 0.5 as 32768 (0.500008). Alpha is 1.0. Readers must treat the attribute as normalised integers. Linear values are unchanged, so Albedo_Stats keep their meaning within 0.001.
- **Importer names the colour attribute `Color`.** `design.md` F6 holds: the glTF importer restores `COLOR_0` as a colour attribute, shown with domain `CORNER` and type `BYTE_COLOR`. The name is `Color`, not the `Col` the probe created.
- **Cube winding and normals.** The six unique normals are the six axis directions, so the faces wind outward (F4 and F5 hold).
