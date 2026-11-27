# Art

Developer tooling for the Line 3 shed. Blender writes `public/models/line3.glb`; the game never runs Blender.

## Confirmed exporter settings

Probed with Blender 5.3.0 (`blender.exe -b --factory-startup`, task 1.1). Every option in `design.md` (Exporter settings) exists in 5.3, so none was dropped.

| Option | Value used | Result |
|---|---|---|
| `export_format` | `'GLB'` | Confirmed. One file, 2112 bytes for the probe cube. |
| `export_yup` | `True` | Confirmed. Object location (1, -3, 2) became node translation [1, 2, 3]. |
| `use_selection` | `False` | Confirmed as present. The probe scene held one object. |
| `export_apply` | `True` | Confirmed as present. |
| `export_normals` | `True` | Confirmed. Flat faces give identical normals per triangle. |
| `export_texcoords` | `True` | Confirmed. `TEXCOORD_0` written. |
| `export_materials` | `'NONE'` | Confirmed. Enum items: `EXPORT`, `PLACEHOLDER`, `VIEWPORT`, `NONE`. No materials, images or textures written. |
| `export_vertex_color` | `'ACTIVE'` | Confirmed. Enum items: `MATERIAL`, `ACTIVE`, `NAME`, `NONE`. `COLOR_0` written with no material. |
| `export_active_vertex_color_when_no_material` | `True` | Confirmed as present in 5.3. |
| `export_cameras`, `export_lights`, `export_animations`, `export_skins`, `export_extras` | `False` | Confirmed as present. |
| `export_draco_mesh_compression_enable` | `False` | Confirmed as present. |
| `check_existing` | `False` | Confirmed as present. |

### Changed facts

- **`COLOR_0` is not float.** `design.md` F3 expects float linear values. The exporter writes `COLOR_0` as `VEC4`, `componentType` 5123 (UNSIGNED_SHORT), `normalized: true`. Values are quantised to 1/65535, so 0.2 reads back as 13107 (0.200004), and 0.5 as 32768 (0.500008). Alpha is 1.0. Readers must treat the attribute as normalised integers. Linear values are unchanged, so Albedo_Stats keep their meaning within 0.001.
- **Importer names the colour attribute `Color`.** `design.md` F6 holds: the glTF importer restores `COLOR_0` as a colour attribute, shown with domain `CORNER` and type `BYTE_COLOR`. The name is `Color`, not the `Col` the probe created.
- **Cube winding and normals.** The six unique normals are the six axis directions, so the faces wind outward (F4 and F5 hold).
