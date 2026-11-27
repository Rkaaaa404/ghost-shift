import {
  AdditiveBlending,
  AmbientLight,
  Color,
  DoubleSide,
  EdgesGeometry,
  Fog,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  PointLight,
  SpotLight,
} from 'three';
import type {
  BufferGeometry,
  DataTexture,
  Material,
  MeshLambertMaterial,
  WebGLRenderTarget,
} from 'three';
import type { AnimatorFrame } from './animator';
import type { Line3Parts } from './assets/line3';
import {
  GEOMETRY_GROUPS,
  VERTEX_COLOR_GROUPS,
  type GeometryGroup,
} from './assets/groups';
import { buildBeltTexture, buildOverlayGeometries } from './geometry/overlays';
import {
  AMBIENT_BASE,
  AMBIENT_SWING,
  BEACON_AMBER,
  BEACON_CONE_OPACITY,
  BEACON_LAMP_AT,
  BEACON_SPOT_ANGLE,
  BEACON_SPOT_INTENSITY,
  BEACON_SPOT_PENUMBRA,
  CAMERA_FAR,
  CAMERA_NEAR,
  CLEAR_COLOR,
  FOG,
  LIGHT_GAIN,
  MOTOR_AMBER,
  MOTOR_LIGHT_AT,
  MOTOR_LIGHT_DISTANCE,
  MOTOR_LIGHT_INTENSITY,
  OUTLINE_COLOR,
  OVERHEAD_AT,
  OVERHEAD_INTENSITY,
  MARKER_COLOR,
  SELECTABLE_EMISSIVE_FLOOR,
} from './look';
import { makePsxMaterial, psxUniforms } from './materials/psx-material';
import { makePostScene, type PostScene } from './materials/upscale';
import type { Witness } from './model';
import { internalSize } from './pipeline/internal-size';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

interface Disposable {
  dispose(): void;
}

export interface SceneResources {
  /** Everything drawn into the low-resolution target: meshes, lights, outline, marker. */
  root: Group;
  /** Invisible raycast boxes, one per witness. Mounted by `CanvasContent`, not part of `root`. */
  proxies: Record<Witness, Mesh>;
  parts: Record<GeometryGroup, Mesh>;
  lights: {
    ambient: AmbientLight;
    overhead: PointLight;
    beaconSpot: SpotLight;
    motor: PointLight;
  };
  outline: LineSegments;
  marker: Mesh;
  fog: Fog;
  clearColor: Color;
  target: WebGLRenderTarget;
  post: PostScene;
  beltTexture: DataTexture;
  /** Internal size of the render target. */
  size: { w: number; h: number };
  /** Every geometry, material, texture, the render target and the post quad's parts. */
  registry: Disposable[];
}

const AMBER = new Color(MOTOR_AMBER);
const BEACON = new Color(BEACON_AMBER);
const TUBE_WHITE = new Color(0.8, 0.9, 1.0);
const SELECTABLE_GROUPS: readonly GeometryGroup[] = [
  'belt',
  'encoder',
  'motor',
  'bearing',
  'drive',
  'plc',
  'clipboard',
  'wallNote',
];

function selectableEmissive(): Color {
  const f = SELECTABLE_EMISSIVE_FLOOR;
  return new Color(f, f, f);
}

export function buildSceneResources(
  makeTarget: (w: number, h: number) => WebGLRenderTarget,
  loaded: Line3Parts,
): SceneResources {
  const registry: Disposable[] = [];
  const track = <T extends Disposable>(item: T): T => {
    registry.push(item);
    return item;
  };
  // Clones of the loaded parts, so the loader's copies are never uploaded or disposed (S6).
  const groups = {} as Record<GeometryGroup, BufferGeometry>;
  for (const name of GEOMETRY_GROUPS) groups[name] = track(loaded[name].geometry.clone());
  const geo = { groups, ...buildOverlayGeometries() };
  for (const g of Object.values(geo.proxies)) track(g);
  track(geo.outlineBox);
  track(geo.marker);
  const beltTexture = track(buildBeltTexture());

  // Colour groups take their colour from the vertices of the GLB; the belt takes its stripe texture.
  const material = (
    group: GeometryGroup,
    extra: { map?: DataTexture } = {},
  ): MeshLambertMaterial =>
    track(
      makePsxMaterial({
        color: 0xffffff,
        vertexColors: VERTEX_COLOR_GROUPS.includes(group),
        ...(extra.map ? { map: extra.map } : {}),
        emissive: SELECTABLE_GROUPS.includes(group) ? selectableEmissive() : new Color(0, 0, 0),
      }),
    );

  const materials: Record<GeometryGroup, Material> = {
    floor: material('floor'),
    walls: material('walls'),
    ceiling: material('ceiling'),
    tubes: material('tubes'),
    conveyor: material('conveyor'),
    belt: material('belt', { map: beltTexture }),
    encoder: material('encoder'),
    motor: material('motor'),
    bearing: material('bearing'),
    drive: material('drive'),
    booth: material('booth'),
    plc: material('plc'),
    desk: material('desk'),
    clipboard: material('clipboard'),
    clipboardInk: material('clipboardInk'),
    wallNote: material('wallNote'),
    noteInk: material('noteInk'),
    beaconLamp: material('beaconLamp'),
    beaconCones: track(
      new MeshBasicMaterial({
        color: BEACON_AMBER,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      }),
    ),
  };

  const root = new Group();
  const parts = {} as Record<GeometryGroup, Mesh>;
  for (const name of Object.keys(geo.groups) as GeometryGroup[]) {
    const mesh = new Mesh(geo.groups[name], materials[name]);
    mesh.name = name;
    parts[name] = mesh;
    root.add(mesh);
  }
  parts.beaconCones.visible = false;
  parts.clipboardInk.visible = false;
  parts.noteInk.visible = false;
  for (const name of GEOMETRY_GROUPS) parts[name].position.set(...loaded[name].origin);

  const outline = new LineSegments(
    track(new EdgesGeometry(geo.outlineBox)),
    track(
      new LineBasicMaterial({
        color: OUTLINE_COLOR,
        fog: false,
        depthTest: false,
      }),
    ),
  );
  outline.renderOrder = 10;
  outline.visible = false;
  root.add(outline);

  const marker = new Mesh(
    geo.marker,
    track(
      makePsxMaterial({
        color: 0x000000,
        emissive: new Color(MARKER_COLOR),
      }),
    ),
  );
  marker.visible = false;
  root.add(marker);

  // Four lights, no shadows. Only intensity changes afterwards; a light is never added or hidden (8.6).
  const ambient = new AmbientLight(0xffffff, AMBIENT_BASE);
  const overhead = new PointLight(0xdfeaff, 0, 0, 1);
  overhead.position.set(...OVERHEAD_AT);
  const beaconSpot = new SpotLight(
    BEACON,
    0,
    12,
    BEACON_SPOT_ANGLE,
    BEACON_SPOT_PENUMBRA,
    1,
  );
  beaconSpot.position.set(...BEACON_LAMP_AT);
  const beaconTarget = new Object3D();
  beaconSpot.target = beaconTarget;
  const motorLight = new PointLight(AMBER, 0, MOTOR_LIGHT_DISTANCE, 1);
  motorLight.position.set(...MOTOR_LIGHT_AT);
  root.add(ambient, overhead, beaconSpot, beaconTarget, motorLight);

  const proxyMaterial = track(new MeshBasicMaterial({ visible: false }));
  const proxies = {} as Record<Witness, Mesh>;
  for (const w of PART_ORDER) {
    const mesh = new Mesh(geo.proxies[w], proxyMaterial);
    mesh.position.set(...WITNESS_PARTS[w].hitBox.center);
    mesh.name = `proxy-${w}`;
    mesh.userData.witness = w;
    proxies[w] = mesh;
  }

  const size = { w: 427, h: 240 };
  const target = track(makeTarget(size.w, size.h));
  const post = makePostScene(target.texture);
  track(post.quad.geometry);
  track(post.quad.material);

  return {
    root,
    proxies,
    parts,
    lights: { ambient, overhead, beaconSpot, motor: motorLight },
    outline,
    marker,
    fog: new Fog(FOG.color, FOG.near, FOG.far),
    clearColor: new Color(CLEAR_COLOR),
    target,
    post,
    beltTexture,
    size,
    registry,
  };
}

/**
 * Only uniforms, intensities, transforms and `visible` change here: no geometry or material is created
 * and no `needsUpdate` is set, so three never recompiles (8.6).
 */
export function applyFrame(
  res: SceneResources,
  frame: AnimatorFrame,
  camera: PerspectiveCamera,
  outline: Witness | null = null,
): void {
  const { sample, levels } = frame;
  const evidence = sample.evidence;
  const floor = SELECTABLE_EMISSIVE_FLOOR;

  // Belt: the stripe moves toward the motor end (+x); the wheel turns with it.
  res.beltTexture.offset.x = (1 - sample.beltPhase) % 1;
  res.parts.encoder.rotation.z = -sample.beltPhase * 2 * Math.PI;

  // Motor glow: amber emissive on top of the selectable floor, plus the motor point light.
  const motorMat = res.parts.motor.material as MeshLambertMaterial;
  motorMat.emissive.setRGB(
    floor + AMBER.r * levels.glow,
    floor + AMBER.g * levels.glow,
    floor + AMBER.b * levels.glow,
  );
  res.lights.motor.intensity = MOTOR_LIGHT_INTENSITY * LIGHT_GAIN * levels.glow;

  // Overhead lights and tubes.
  const overheadLevel = levels.lights * sample.flicker;
  res.lights.ambient.intensity = AMBIENT_BASE + AMBIENT_SWING * levels.lights;
  res.lights.overhead.intensity =
    OVERHEAD_INTENSITY * LIGHT_GAIN * overheadLevel;
  (res.parts.tubes.material as MeshLambertMaterial).emissive
    .copy(TUBE_WHITE)
    .multiplyScalar(overheadLevel);

  // Beacon: lamp, spot, and the two rotating cones.
  const lamp = levels.beacon * sample.lampSweep;
  (res.parts.beaconLamp.material as MeshLambertMaterial).emissive
    .copy(BEACON)
    .multiplyScalar(lamp);
  res.lights.beaconSpot.intensity =
    BEACON_SPOT_INTENSITY * LIGHT_GAIN * levels.beacon;
  const spot = res.lights.beaconSpot;
  spot.target.position.set(
    spot.position.x + Math.cos(sample.beaconAngle) * 4,
    spot.position.y - 0.6,
    spot.position.z + Math.sin(sample.beaconAngle) * 4,
  );
  res.parts.beaconCones.visible = levels.beacon > 0;
  res.parts.beaconCones.rotation.y = -sample.beaconAngle;
  (res.parts.beaconCones.material as MeshBasicMaterial).opacity =
    BEACON_CONE_OPACITY * levels.beacon;

  // Notes.
  res.parts.clipboardInk.visible = evidence.notes.nightWatch === 'written';
  res.parts.noteInk.visible = evidence.notes.dayShift === 'written';

  // Focus outline (box edges) and selected marker (pyramid) are separate shapes (7.4).
  if (outline === null) {
    res.outline.visible = false;
  } else {
    const { center, size } = WITNESS_PARTS[outline].hitBox;
    res.outline.position.set(...center);
    res.outline.scale.set(size[0] + 0.04, size[1] + 0.04, size[2] + 0.04);
    res.outline.visible = true;
  }
  if (evidence.selectedPart === null) {
    res.marker.visible = false;
  } else {
    res.marker.position.set(...WITNESS_PARTS[evidence.selectedPart].markerAt);
    res.marker.visible = true;
  }

  // Camera: preset pose, then the shake as a whole-pixel view offset.
  const pose = frame.camera;
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
  camera.fov = pose.fov;
  camera.near = CAMERA_NEAR;
  camera.far = CAMERA_FAR;
  if (sample.shake.x !== 0 || sample.shake.y !== 0) {
    camera.setViewOffset(
      res.size.w,
      res.size.h,
      sample.shake.x,
      sample.shake.y,
      res.size.w,
      res.size.h,
    );
  } else {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
}

/** Resizes the render target and the size uniforms in place; nothing is created (8.6). */
export function resizeResources(
  res: SceneResources,
  cssW: number,
  cssH: number,
): void {
  const { w, h } = internalSize(cssW, cssH);
  res.size = { w, h };
  res.target.setSize(w, h);
  psxUniforms.uSnapRes.value.set(w, h);
  res.post.quad.material.uniforms.uRes.value.set(w, h);
}

/** Disposes every registered geometry, material, texture and the render target. */
export function disposeAll(res: SceneResources): void {
  for (const item of res.registry) item.dispose();
}
