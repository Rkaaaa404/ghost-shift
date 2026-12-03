import { useEffect, useRef } from "react";
import * as THREE from "three";
import { soundEngine } from "../audio/soundEngine";
import {
  CHASE_CORRIDOR_CENTER_X,
  type GamePhase,
} from "../sim/gameState";
import {
  buildChaseCorridor,
  buildFirstPersonChaseHands,
  createChaseFurnitureMesh,
  isChaseBlocked,
  type ActiveChaseObstacle,
} from "./chaseCorridorBuilder";
import { buildFactoryLine3Wing } from "./factoryBuilder";
import {
  planFallingFurniture,
} from "../sim/gameState";
import type {
  JumpscareScenario,
  JumpscareTriggerEvent,
} from "../sim/jumpscareDirector";
import { NPC_ROSTER, type NpcSpec } from "./characterRig";
import { loadCroppedPropGLB, loadNormalizedGLB, type LoadedGLB } from "./gltfLoader";
import { createPsxPostFX } from "./psxPostFX";
import { applyCollisionFeedback, createPlayerMotion, damp, stepPlayerMotion } from "./playerMotion";
import type { GoalNpc, Vec3 } from "../sim/objectiveGuide";
import { buildGhostTextures, preloadGhostImages, prewarmObject } from "./jumpscarePreload";
import {
  type BoxCollider,
  PROP_COLLIDERS,
  STATIC_PROP_PLACEMENTS,
} from "./propPlacements";
import {
  addCeilingFixture,
  addCounterClutter,
  addDinerBooth,
  addExitSign,
  addStockedDrinkFridgeContent,
  addWetFloorSign,
  createCheckeredFloorTexture,
  createPosScreenTexture,
  createRoundedBoxGeometry,
} from "./propsBuilder";

export type InteractTarget =
  | "maya"
  | "oldman"
  | "foreman"
  | "stranger"
  | "trucker"
  | "booth_guest"
  | "patron"
  | "cook"
  | "shopper"
  | "pump_attendant"
  | "fridge"
  | "register"
  | "cctv"
  | "radio"
  | "coffee"
  | "mirror"
  | "snack_aisle"
  | "fuel_pump"
  | "sedan"
  | "jammed_crate"
  | "motor_housing"
  | "clipboard"
  | "spare_key"
  | "breaker"
  | "scada"
  | "factory_override"
  | "back_door"
  | "back_gate"
  | "front_door"
  | null;

interface WorldCanvasProps {
  phase: GamePhase;
  fridgeOpen: boolean;
  flashlightOn: boolean;
  crouching: boolean;
  talkedToMaya: boolean;
  talkedToOldMan: boolean;
  talkedToForeman: boolean;
  hasSpareKey: boolean;
  hasGateCode: boolean;
  scadaSolved: boolean;
  breakerRestored: boolean;
  frontDoorLocked: boolean;
  backDoorLocked: boolean;
  called911: boolean;
  blackoutRemaining: number;
  activeJumpscare: JumpscareScenario | null;
  staminaExhausted: boolean;
  paused: boolean;
  activeDialogueNpc?: string | null;
  onRenderError?: (message: string | null) => void;
  onTargetChange: (target: InteractTarget, label: string | null) => void;
  onInteract: (target: InteractTarget) => void;
  onZoneEvent: (ev: JumpscareTriggerEvent) => void;
  onChaseSample: (sample: {
    playerZ: number;
    chaserZ: number;
    dt: number;
  }) => void;
  onMotionSample: (sample: {
    isMoving: boolean;
    isSprinting: boolean;
    wantsSprint: boolean;
    isHidden: boolean;
    x?: number;
    z?: number;
    yaw?: number;
  }) => void;
  goalMarker?: { pos: Vec3; urgent: boolean; followNpc?: GoalNpc } | null;
}

const COLLIDERS: BoxCollider[] = [
  // Main Store furniture
  { minX: -4.2, maxX: -0.6, minZ: -3.8, maxZ: -2.4 },
  { minX: 1.4, maxX: 3.6, minZ: -1.8, maxZ: -0.8 },
  { minX: 1.4, maxX: 3.6, minZ: 0.7, maxZ: 1.7 },
  { minX: 4.5, maxX: 5.8, minZ: -4.8, maxZ: -1.2 },
  // Store -> Breakroom divider (door opening z = -3.4..-1.4)
  { minX: -6.1, maxX: -5.65, minZ: -5.7, maxZ: -3.4 },
  { minX: -6.1, maxX: -5.65, minZ: -1.4, maxZ: 5.1 },
  // Breakroom table & fridge
  { minX: -9.6, maxX: -8.0, minZ: -1.8, maxZ: -0.4 },
  { minX: -11.4, maxX: -10.6, minZ: -5.4, maxZ: -4.2 },
  // Breakroom -> Factory Line 3 wall (service doorway open at z = -1.6..+0.4)
  { minX: -12.02, maxX: -11.58, minZ: -5.7, maxZ: -1.6 },
  { minX: -12.02, maxX: -11.58, minZ: 0.4, maxZ: 5.1 },
  // Factory Line 3 Conveyor + Motor + SCADA Desk + Foreman Desk + Pallets
  { minX: -18.2, maxX: -16.6, minZ: -5.0, maxZ: 2.2 },
  { minX: -14.8, maxX: -13.2, minZ: -4.95, maxZ: -3.9 },
  { minX: -15.0, maxX: -13.4, minZ: 3.15, maxZ: 4.05 },
  { minX: -21.9, maxX: -19.9, minZ: -5.0, maxZ: -0.9 },
  { minX: -21.4, maxX: -19.8, minZ: 3.4, maxZ: 4.8 },
  // GLB prop colliders (src/scene/propPlacements.ts)
  ...PROP_COLLIDERS,
];

function isBlocked(x: number, z: number): boolean {
  if (x < -22.9 || x > 5.3 || z < -5.3 || z > 4.6) return true;
  const r = 0.34;
  for (const c of COLLIDERS) {
    if (
      x + r > c.minX &&
      x - r < c.maxX &&
      z + r > c.minZ &&
      z - r < c.maxZ
    ) {
      return true;
    }
  }
  return false;
}

function checkIsHidden(x: number, z: number): boolean {
  const behindCounter = x >= -5.2 && x <= -0.7 && z >= -5.2 && z <= -3.7;
  const behindRack = x >= 1.3 && x <= 3.8 && z >= -0.7 && z <= 0.6;
  const inBreakroomCorner = x <= -8.2 && x >= -11.4 && z >= 1.2;
  const behindFactoryPallets = x <= -18.4 && z >= 1.5;
  return behindCounter || behindRack || inBreakroomCorner || behindFactoryPallets;
}

function makeRepeatedTex(
  loader: THREE.TextureLoader,
  url: string,
  rx: number,
  ry: number
): THREE.Texture {
  const t = loader.load(url);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.magFilter = THREE.NearestFilter;
  return t;
}

interface NPCSlot {
  root: THREE.Group;
  loaded: LoadedGLB | null;
  wpIdx?: number;
  pauseTimer?: number;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * Math.min(1, alpha);
}

function faceToward(obj: THREE.Object3D, tx: number, tz: number, alpha: number): void {
  const dx = tx - obj.position.x;
  const dz = tz - obj.position.z;
  if (dx * dx + dz * dz < 1e-6) return;
  const targetYaw = Math.atan2(dx, dz);
  obj.rotation.y = lerpAngle(obj.rotation.y, targetYaw, alpha);
}

export function WorldCanvas(props: WorldCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020306);
    scene.fog = new THREE.FogExp2(0x020408, 0.088);

    const camera = new THREE.PerspectiveCamera(
      70,
      container.clientWidth / container.clientHeight,
      0.1,
      85
    );
    camera.position.set(-2.5, 1.65, -4.3);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: "high-performance",
      });
    } catch {
      propsRef.current.onRenderError?.(
        "WebGL 3D context could not initialize on this browser/GPU."
      );
      return;
    }
    propsRef.current.onRenderError?.(null);
    // Authentic low-res Fears to Fathom PSX pixel crispness
    renderer.setPixelRatio(0.65);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    const bufSize = renderer.getDrawingBufferSize(new THREE.Vector2());
    const postFx = createPsxPostFX(renderer);
    postFx.setSize(bufSize.x, bufSize.y);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      propsRef.current.onRenderError?.(
        "WebGL context lost — attempting automatic recovery..."
      );
    };
    const onContextRestored = () => {
      propsRef.current.onRenderError?.(null);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

    const loader = new THREE.TextureLoader();
    const floorTex = createCheckeredFloorTexture();
    const ceilingTex = makeRepeatedTex(loader, "/assets/ceiling_tiles_tex.jpg", 6, 4);
    const wallTex = makeRepeatedTex(loader, "/assets/concrete_wall_tex.jpg", 4, 2);
    const woodTex = makeRepeatedTex(loader, "/assets/wood_counter_tex.jpg", 2, 1);
    const shelfTex = loader.load("/assets/shelf_snacks_tex.jpg");
    shelfTex.magFilter = THREE.NearestFilter;
    const decalTex = loader.load("/assets/prop_decals_tex.jpg");
    decalTex.magFilter = THREE.NearestFilter;

    // --- DARK MOODY INDIE HORROR LIGHTING ---
    const ambient = new THREE.AmbientLight(0x18181b, 0.24);
    scene.add(ambient);

    const ceilingLight1 = new THREE.PointLight(0xffdca8, 11, 13, 1.8);
    ceilingLight1.position.set(-1.5, 3.3, -2.0);
    ceilingLight1.castShadow = true;
    ceilingLight1.shadow.mapSize.set(512, 512);
    ceilingLight1.shadow.bias = -0.002;
    ceilingLight1.shadow.normalBias = 0.035;
    scene.add(ceilingLight1);

    const ceilingLight2 = new THREE.PointLight(0xbfd9ff, 8, 12, 1.8);
    ceilingLight2.position.set(2.5, 3.3, 1.5);
    scene.add(ceilingLight2);

    const breakroomLight = new THREE.PointLight(0xfde68a, 9, 12, 1.8);
    breakroomLight.position.set(-8.8, 3.2, -1.2);
    breakroomLight.castShadow = false;
    scene.add(breakroomLight);

    const fixturePanels = [
      addCeilingFixture(scene, -1.5, -1.5),
      addCeilingFixture(scene, 2.5, 1.5),
      addCeilingFixture(scene, -8.8, -1.2),
      addCeilingFixture(scene, -8.8, 2.2),
    ];

    const fridgeLight = new THREE.PointLight(0xfbbf24, 0, 7, 1.8);
    fridgeLight.position.set(4.7, 1.4, -3.0);
    scene.add(fridgeLight);

    const canopyLight = new THREE.PointLight(0xfdba74, 18, 24, 1.5);
    canopyLight.position.set(0, 3.8, 8.5);
    scene.add(canopyLight);

    const emergencyLight = new THREE.PointLight(0xef4444, 0.8, 12, 1.8);
    emergencyLight.position.set(-8.8, 2.8, -5.3);
    scene.add(emergencyLight);

    const policeLight = new THREE.PointLight(0x3b82f6, 0, 30, 1.3);
    policeLight.position.set(-6, 2.5, 13);
    scene.add(policeLight);

    const flashlight = new THREE.SpotLight(0xfffbeb, 0, 24, Math.PI / 5.5, 0.45, 1.3);
    const flashTarget = new THREE.Object3D();
    flashTarget.position.set(0, 0, -1);
    camera.add(flashlight);
    camera.add(flashTarget);
    flashlight.target = flashTarget;
    scene.add(camera);

    // --- ROOM ARCHITECTURE ---
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.82 });
    const ceilingMat = new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 0.9 });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 11.5), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(-3.0, 0, -0.2);
    floor.receiveShadow = true;
    scene.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(18, 11.5), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(-3.0, 3.6, -0.2);
    scene.add(ceiling);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(18, 3.6, 0.3), wallMat);
    backWall.position.set(-3.0, 1.8, -5.8);
    backWall.receiveShadow = true;
    scene.add(backWall);

    // Breakroom -> Factory Line 3 dividing wall with open 2.0m x 2.6m service doorway (z = -1.6..+0.4)
    const divFactoryBack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 4.2), wallMat);
    divFactoryBack.position.set(-11.8, 1.8, -3.7);
    const divFactoryFront = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 4.7), wallMat);
    divFactoryFront.position.set(-11.8, 1.8, 2.75);
    const divFactoryHeader = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.0, 2.0), wallMat);
    divFactoryHeader.position.set(-11.8, 3.1, -0.6);
    scene.add(divFactoryBack, divFactoryFront, divFactoryHeader);

    const factoryRig = buildFactoryLine3Wing(scene, wallMat, ceilingMat);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 11.5), wallMat);
    rightWall.position.set(5.9, 1.8, -0.2);
    scene.add(rightWall);

    const breakroomFrontWall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.6, 0.3), wallMat);
    breakroomFrontWall.position.set(-8.8, 1.8, 5.1);
    scene.add(breakroomFrontWall);

    const divBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 2.3), wallMat);
    divBack.position.set(-5.88, 1.8, -4.55);
    const divFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 6.5), wallMat);
    divFront.position.set(-5.88, 1.8, 1.85);
    const divHeader = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.1, 2.0), wallMat);
    divHeader.position.set(-5.88, 3.05, -2.4);
    scene.add(divBack, divFront, divHeader);

    // --- HIGH-VISIBILITY STOREFRONT GLASS & DOUBLE ENTRANCE DOOR ---
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.24,
      roughness: 0.1,
    });
    const aluminumMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      metalness: 0.72,
      roughness: 0.32,
    });
    const chromeBarMat = new THREE.MeshStandardMaterial({
      color: 0xe4e4e7,
      metalness: 0.85,
      roughness: 0.2,
    });

    const frontGlassLeft = new THREE.Mesh(new THREE.BoxGeometry(4.65, 3.2, 0.1), glassMat);
    frontGlassLeft.position.set(-3.55, 1.6, 5.1);
    const frontGlassRight = new THREE.Mesh(new THREE.BoxGeometry(4.65, 3.2, 0.1), glassMat);
    frontGlassRight.position.set(3.55, 1.6, 5.1);
    const frontDoor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.65, 0.14), glassMat);
    frontDoor.position.set(0, 1.325, 5.1);

    // Heavy door jambs, transom header, center mullion, kickplates & chrome push-bars
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.22), aluminumMat);
    jambL.position.set(-1.22, 1.6, 5.1);
    const jambR = jambL.clone();
    jambR.position.x = 1.22;
    const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.65, 0.2), aluminumMat);
    centerMullion.position.set(0, 1.325, 5.1);
    const frontDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.16, 0.24), aluminumMat);
    frontDoorFrame.position.set(0, 2.68, 5.1);
    const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.28, 0.18), aluminumMat);
    kickPlate.position.set(0, 0.14, 5.1);

    for (const dx of [-0.58, 0.58]) {
      const pushBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.92, 10), chromeBarMat);
      pushBar.rotation.z = Math.PI / 2;
      pushBar.position.set(dx, 1.08, 4.97);
      const handleOut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 10), chromeBarMat);
      handleOut.position.set(dx * 0.28, 1.15, 5.23);
      scene.add(pushBar, handleOut);
    }

    // Deadbolt status LED right on center mullion (red unlocked -> green locked)
    const frontLockLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const frontLockLed = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), frontLockLedMat);
    frontLockLed.position.set(0, 1.38, 4.96);

    // Neon OPEN / LOCKED storefront sign + rubber entrance mat
    const neonCanvas = document.createElement("canvas");
    neonCanvas.width = 256;
    neonCanvas.height = 96;
    const nctx = neonCanvas.getContext("2d");
    if (nctx) {
      nctx.fillStyle = "#09090b";
      nctx.fillRect(0, 0, 256, 96);
      nctx.strokeStyle = "#ef4444";
      nctx.lineWidth = 6;
      nctx.strokeRect(6, 6, 244, 84);
      nctx.fillStyle = "#fca5a5";
      nctx.font = "bold 38px sans-serif";
      nctx.textAlign = "center";
      nctx.fillText("OPEN 24H", 128, 62);
    }
    const neonTex = new THREE.CanvasTexture(neonCanvas);
    const neonSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.34, 0.06),
      new THREE.MeshBasicMaterial({ map: neonTex })
    );
    neonSign.position.set(-2.05, 1.85, 4.98);
    const doorMatMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.025, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.95 })
    );
    doorMatMesh.position.set(0, 0.014, 4.32);

    scene.add(
      frontGlassLeft,
      frontGlassRight,
      frontDoor,
      jambL,
      jambR,
      centerMullion,
      frontDoorFrame,
      kickPlate,
      frontLockLed,
      neonSign,
      doorMatMesh
    );

    // Counter, POS Monitor, CCTV, & Clutter
    const counter = new THREE.Mesh(
      createRoundedBoxGeometry(3.6, 1.05, 1.2, 0.03),
      woodMat
    );
    counter.position.set(-2.4, 0.525, -3.1);
    counter.castShadow = true;
    counter.receiveShadow = true;
    scene.add(counter);

    const register = new THREE.Mesh(
      createRoundedBoxGeometry(0.42, 0.16, 0.36, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.45 })
    );
    register.position.set(-2.15, 1.13, -3.0);
    const crtCasing = new THREE.Mesh(
      createRoundedBoxGeometry(0.36, 0.3, 0.3, 0.025),
      new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.55 })
    );
    crtCasing.position.set(-2.15, 1.36, -3.05);
    const regScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.2),
      new THREE.MeshBasicMaterial({ map: createPosScreenTexture() })
    );
    regScreen.position.set(-2.15, 1.36, -3.21);
    regScreen.rotation.y = Math.PI;
    scene.add(register, crtCasing, regScreen);

    const cctvMonitor = new THREE.Mesh(
      createRoundedBoxGeometry(0.4, 0.32, 0.3, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.5 })
    );
    cctvMonitor.position.set(-3.4, 1.21, -3.1);
    const cctvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    cctvScreen.position.set(-3.4, 1.21, -3.26);
    cctvScreen.rotation.y = Math.PI;
    scene.add(cctvMonitor, cctvScreen);

    addCounterClutter(scene);
    addStockedDrinkFridgeContent(scene);
    addWetFloorSign(scene, 0.6, 2.8, 0.25);
    addWetFloorSign(scene, -7.2, 1.4, -0.4);
    addExitSign(scene, 0, 3.1, 4.95);
    addExitSign(scene, -8.8, 2.75, -5.58);
    addDinerBooth(scene, -4.4, 1.4, woodMat);
    addDinerBooth(scene, -4.4, 3.7, woodMat);

    // Snack Aisles & Glass Drink Fridge
    const shelfMat = new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.85 });
    const aisle1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.85), shelfMat);
    aisle1.position.set(2.5, 1.0, -1.3);
    const aisle2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.85), shelfMat);
    aisle2.position.set(2.5, 1.0, 1.2);
    scene.add(aisle1, aisle2);

    const fridgeBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.4, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4 })
    );
    fridgeBody.position.set(5.2, 1.2, -3.0);
    scene.add(fridgeBody);

    const fridgeDoorPivot = new THREE.Group();
    fridgeDoorPivot.position.set(4.62, 1.2, -1.5);
    const fridgeDoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 2.2, 1.5),
      new THREE.MeshPhysicalMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.45 })
    );
    fridgeDoorMesh.position.set(0, 0, -0.75);
    fridgeDoorPivot.add(fridgeDoorMesh);
    scene.add(fridgeDoorPivot);

    // --- REAL SCULPTED GLB FURNITURE & PROPS (ZERO BLOCKY CUBES) ---
    const placeGLB = (
      url: string,
      height: number,
      x: number,
      y: number,
      z: number,
      rotY = 0,
      onLoaded?: (g: THREE.Group) => void
    ) => {
      loadNormalizedGLB(url, height, (loaded) => {
        loaded.group.position.set(x, y, z);
        loaded.group.rotation.y = rotY;
        scene.add(loaded.group);
        onLoaded?.(loaded.group);
      });
    };

    // Emissive lamp head for streetlights (material "Light"); adds no THREE.Light.
    const applyLampGlow = (g: THREE.Group) => {
      g.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial && mat.name === "Light") {
            mat.emissive.setHex(0xfde68a);
            mat.emissiveIntensity = 1.4;
          }
        }
      });
    };

    // Table-driven GLB props (see src/scene/propPlacements.ts)
    for (const p of STATIC_PROP_PLACEMENTS) {
      if (p.loader === "cropped") {
        loadCroppedPropGLB(p.url, p.height, { maxAbsX: 1.6, maxAbsZ: 1.6 }, (g) => {
          g.position.set(p.x, p.y, p.z);
          g.rotation.y = p.rotY;
          scene.add(g);
        });
      } else {
        placeGLB(p.url, p.height, p.x, p.y, p.z, p.rotY, p.emissiveLamp ? applyLampGlow : undefined);
      }
    }

    // Counter & Mini-Mart GLB props
    placeGLB("/models/coffeemat.glb", 0.52, -3.9, 1.05, -2.95, 0);
    placeGLB("/models/BoomBox.glb", 0.24, -1.45, 1.05, -3.2, 0.35);
    placeGLB("/models/prop_stool.glb", 0.68, -3.1, 0, -2.05, 0);
    placeGLB("/models/prop_stool.glb", 0.68, -1.7, 0, -2.05, 0);
    placeGLB("/models/prop_plant.glb", 1.25, 4.9, 0, 4.3, 0);

    // Breakroom & Restroom Hallway GLB props (cleanly separated — NO sink overlap!)
    placeGLB("/models/prop_fridge.glb", 2.05, -11.1, 0, -4.95, 0);
    placeGLB("/models/prop_table.glb", 0.78, -8.8, 0, -1.1, 0);
    placeGLB("/models/prop_chair.glb", 0.88, -8.8, 0, -1.95, 0);
    placeGLB("/models/prop_chair.glb", 0.88, -7.85, 0, -1.1, -Math.PI / 2);
    placeGLB("/models/prop_couch.glb", 0.9, -7.4, 0, 3.6, Math.PI);
    placeGLB("/models/prop_plant.glb", 1.15, -6.4, 0, 4.4, 0);
    // Framed doors on left & back breakroom walls
    placeGLB("/models/prop_door.glb", 2.25, -8.8, 0, -5.6, 0);
    placeGLB("/models/prop_door.glb", 2.25, -11.6, 0, 2.8, Math.PI / 2);
    // Restroom sinks & mirrors cleanly on the south hallway wall (z = 4.65), away from doors!
    placeGLB("/models/prop_sink.glb", 0.92, -9.6, 0, 4.65, Math.PI);
    placeGLB("/models/prop_sink.glb", 0.92, -10.8, 0, 4.65, Math.PI);
    placeGLB("/models/prop_mirror.glb", 0.72, -9.6, 1.35, 4.92, Math.PI);
    placeGLB("/models/prop_mirror.glb", 0.72, -10.8, 1.35, 4.92, Math.PI);

    // Spare Key & Breaker Box
    const spareKey = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.04, 0.1),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.7,
      })
    );
    spareKey.position.set(-8.6, 0.82, -1.0);
    scene.add(spareKey);

    const breakerBox = new THREE.Mesh(
      createRoundedBoxGeometry(0.55, 0.75, 0.16, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6 })
    );
    breakerBox.position.set(-6.05, 1.5, -4.4);
    const breakerLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.04),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    breakerLed.position.set(-6.13, 1.72, -4.4);
    scene.add(breakerBox, breakerLed);

    const decalBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 1.1),
      new THREE.MeshStandardMaterial({ map: decalTex, roughness: 0.85 })
    );
    decalBoard.position.set(-7.3, 1.75, -5.62);
    scene.add(decalBoard);

    // --- EXTERIOR ---
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(55, 42),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.95 })
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(-2, -0.02, 22);
    scene.add(asphalt);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    canopy.position.set(0, 4.3, 9.5);
    scene.add(canopy);

    for (const px of [-2.4, 2.4]) {
      const pump = new THREE.Mesh(
        createRoundedBoxGeometry(0.75, 1.6, 0.65, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 })
      );
      pump.position.set(px, 0.8, 9.2);
      scene.add(pump);
    }

    const carGroup = new THREE.Group();
    const carBody = new THREE.Mesh(
      createRoundedBoxGeometry(2.0, 0.85, 4.2, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.55 })
    );
    carBody.position.y = 0.55;
    const carCabin = new THREE.Mesh(
      createRoundedBoxGeometry(1.7, 0.65, 2.1, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4 })
    );
    carCabin.position.set(0, 1.15, -0.2);
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.08), tailMat);
    tailL.position.set(-0.65, 0.65, -2.12);
    const tailR = tailL.clone();
    tailR.position.x = 0.65;
    carGroup.add(carBody, carCabin, tailL, tailR);
    carGroup.position.set(-3.2, 0, 11.2);
    carGroup.rotation.y = 0.25;
    scene.add(carGroup);

    const chaseRig = buildChaseCorridor(scene, floorMat, ceilingMat, wallMat);
    chaseRig.group.visible = false;
    const fpHands = buildFirstPersonChaseHands();
    camera.add(fpHands.root);
    fpHands.root.visible = false;
    const chaseObstacles: ActiveChaseObstacle[] = [];
    let chaseSpawnTimer = 0.3;
    let chaseObsSeq = 0;
    let crashShakeTimer = 0;
    let prevPhase: GamePhase | null = null;

    const spawnChaseObstacle = (atZ: number) => {
      const spec = planFallingFurniture(chaseObsSeq++);
      const mesh = createChaseFurnitureMesh(spec);
      const x = CHASE_CORRIDOR_CENTER_X + spec.offsetX;
      mesh.position.set(x, 3.6, atZ);
      chaseRig.group.add(mesh);
      chaseObstacles.push({
        mesh,
        x,
        z: atZ,
        y: 3.6,
        vy: -1.5,
        halfW: spec.halfW,
        halfD: spec.halfD,
        landed: false,
        targetRotX: ((chaseObsSeq % 3) - 1) * 0.14,
        targetRotZ: ((chaseObsSeq % 2 === 0 ? 1 : -1) * 0.18),
      });
    };

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x052e16, roughness: 0.95 });
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI + 0.08;
      const dist = 16 + (i % 3) * 4;
      const tree = new THREE.Mesh(new THREE.ConeGeometry(1.8, 7.5, 6), pineMat);
      tree.position.set(
        Math.cos(angle) * dist,
        3.6,
        6 + Math.sin(angle) * dist * 0.7
      );
      scene.add(tree);
    }

    // --- REAL RIGGED GLB HUMANOID NPCs (VARIED FACES, SMOOTH MOCAP & PROPER BOOTH SEATING) ---
    const npcSlots: NPCSlot[] = [];
    const spawnRiggedNPC = (
      spec: NpcSpec,
      onLoaded?: (loaded: LoadedGLB) => void
    ): NPCSlot => {
      const slot: NPCSlot = { root: new THREE.Group(), loaded: null, wpIdx: 0, pauseTimer: 0 };
      slot.root.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      slot.root.rotation.y = spec.rotY;
      scene.add(slot.root);
      npcSlots.push(slot);
      loadNormalizedGLB(
        spec.url,
        spec.height,
        (loaded) => {
          slot.loaded = loaded;
          loaded.setLookTarget(camera.position);
          slot.root.add(loaded.group);
          onLoaded?.(loaded);
        },
        { isCharacter: true, seated: spec.seated, horrorEntity: spec.horror, appearance: spec.appearance }
      );
      return slot;
    };

    const mayaSlot = spawnRiggedNPC(NPC_ROSTER.maya);
    const oldManSlot = spawnRiggedNPC(NPC_ROSTER.arthur);
    const foremanSlot = spawnRiggedNPC(NPC_ROSTER.ray);
    const strangerSlot = spawnRiggedNPC(NPC_ROSTER.stranger);
    strangerSlot.root.visible = false;
    const strangerFlashlight = new THREE.SpotLight(0xfef08a, 0, 15, Math.PI / 6, 0.5);
    strangerFlashlight.position.set(0.28, 1.35, 0.25);
    strangerFlashlight.intensity = 0;
    const sfTarget = new THREE.Object3D();
    sfTarget.position.set(0, 1.1, 4);
    scene.add(strangerFlashlight, sfTarget);
    strangerFlashlight.target = sfTarget;
    const sfTmp = new THREE.Vector3();
    const sfMoveTarget = new THREE.Vector3();
    const fwd3 = new THREE.Vector3();
    const facePt = new THREE.Vector3();
    const fwdFlat = new THREE.Vector3();
    const APPARITION_FACE_Y = 1.62;

    const cookSlot = spawnRiggedNPC(NPC_ROSTER.sal);
    // Seated cleanly by pelvis/hips directly onto the red vinyl booth benches (y = 0.42, clear of backrests)
    const truckerSlot = spawnRiggedNPC(NPC_ROSTER.trucker);
    const boothGuestSlot = spawnRiggedNPC(NPC_ROSTER.commuter);
    const shopperSlot = spawnRiggedNPC(NPC_ROSTER.marcus);
    const patronSlot = spawnRiggedNPC(NPC_ROSTER.clara);
    const pumpSlot = spawnRiggedNPC(NPC_ROSTER.elena);

    const ghostTexCache = new Map<string, THREE.Texture>();
    const getGhostTex = (url: string): THREE.Texture => {
      const existing = ghostTexCache.get(url);
      if (existing) return existing;
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      ghostTexCache.set(url, tex);
      return tex;
    };

    void preloadGhostImages().then(() => buildGhostTextures(renderer, ghostTexCache));
    const apparitionSlot = spawnRiggedNPC(NPC_ROSTER.apparition, (l) =>
      prewarmObject(renderer, scene, camera, l.group)
    );
    let chaseChaserLoaded: LoadedGLB | null = null;
    loadNormalizedGLB(
      NPC_ROSTER.chaser.url,
      NPC_ROSTER.chaser.height,
      (loaded) => {
        chaseChaserLoaded = loaded;
        chaseRig.chaser.add(loaded.group);
      },
      { isCharacter: true, retargetXbot: true, horrorEntity: true, appearance: NPC_ROSTER.chaser.appearance }
    );
    const apparitionFaceMat = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const apparitionFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.66),
      apparitionFaceMat
    );
    apparitionFace.position.set(0, 1.62, 0.14);
    apparitionSlot.root.add(apparitionFace);
    apparitionSlot.root.visible = false;
    const jumpscareLight = new THREE.PointLight(0xef4444, 0, 8, 1.5);
    scene.add(jumpscareLight);

    const playerShadowBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 1.6, 8),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0 })
    );
    playerShadowBody.castShadow = true;
    scene.add(playerShadowBody);

    // --- GOAL WAYPOINT MARKER (unlit, drawn through walls) ---
    const goalMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    const goalDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), goalMat);
    goalDiamond.scale.y = 1.35;
    const goalChevron = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 4, 1), goalMat);
    goalChevron.rotation.x = Math.PI;
    goalChevron.position.y = -0.17;
    goalDiamond.renderOrder = goalChevron.renderOrder = 999;
    const goalMarker = new THREE.Group();
    goalMarker.add(goalDiamond, goalChevron);
    goalMarker.visible = false;
    scene.add(goalMarker);
    const goalNpcSlots = {
      maya: { slot: mayaSlot, id: "maya" },
      foreman: { slot: foremanSlot, id: "ray" },
      stranger: { slot: strangerSlot, id: "stranger" },
      oldman: { slot: oldManSlot, id: "arthur" },
    } as const;

    // --- INPUT & POINTER LOCK ---
    const keys = new Set<string>();
    let yaw = Math.PI;
    let pitch = 0;
    const camPreset =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("cam")
        : null;
    if (camPreset === "booths") {
      camera.position.set(-1.3, 1.55, 2.2);
      yaw = Math.PI / 2;
      pitch = -0.14;
    } else if (camPreset === "factory") {
      camera.position.set(-13.2, 1.65, -0.5);
      yaw = Math.PI / 2.6;
      pitch = -0.06;
    } else if (camPreset === "kitchen") {
      camera.position.set(-2.5, 1.65, -3.95);
      yaw = 0;
      pitch = -0.2;
    } else if (camPreset === "breakroom") {
      camera.position.set(-7.0, 1.65, -0.6);
      yaw = Math.PI / 2;
      pitch = -0.1;
    } else if (camPreset === "storefront") {
      camera.position.set(0, 1.65, 4.3);
      yaw = Math.PI;
      pitch = 0.05;
    }
    let isDragging = false;
    let motion = createPlayerMotion(camera.position.y);
    let lastBobX = 0;
    let lastBobZ = 0;
    let prevYaw = yaw;
    let prevPitch = pitch;
    const reducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let heartbeatTimer = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      keys.add(e.code);
      if (e.code === "KeyE" && !propsRef.current.paused) {
        propsRef.current.onInteract(currentTarget);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onMouseMove = (e: MouseEvent) => {
      if (propsRef.current.paused) return;
      if (document.pointerLockElement === renderer.domElement || isDragging) {
        yaw -= e.movementX * 0.0022;
        pitch -= e.movementY * 0.0022;
        pitch = Math.max(-Math.PI / 2.3, Math.min(Math.PI / 2.3, pitch));
      }
    };
    const onMouseDown = () => {
      if (propsRef.current.paused) return;
      isDragging = true;
      if (document.pointerLockElement !== renderer.domElement) {
        Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {});
      }
    };
    const onMouseUp = () => {
      isDragging = false;
    };
    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.getDrawingBufferSize(bufSize);
      postFx.setSize(bufSize.x, bufSize.y);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", onMouseMove);
    renderer.domElement.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("resize", onResize);

    let currentTarget: InteractTarget = null;
    let lastLabel: string | null = null;
    let handRaiseAlpha = 0;
    let lastTime = performance.now();
    let animId = 0;

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;
      const tSec = now * 0.001;
      const p = propsRef.current;

      // Detect entry into Long Way Hallway Chase Climax
      if (p.phase === "chase" && prevPhase !== "chase") {
        yaw = 0;
        pitch = 0;
        camera.position.set(CHASE_CORRIDOR_CENTER_X, 1.65, -0.5);
        motion = createPlayerMotion(1.65);
        lastBobX = 0;
        lastBobZ = 0;
        prevYaw = yaw;
        prevPitch = pitch;
        chaseRig.chaser.position.set(CHASE_CORRIDOR_CENTER_X, 0, 14.0);
        for (const oldObs of chaseObstacles) {
          chaseRig.group.remove(oldObs.mesh);
        }
        chaseObstacles.length = 0;
        chaseSpawnTimer = 0.25;
        chaseObsSeq = 0;
        spawnChaseObstacle(-7.5);
        spawnChaseObstacle(-14.5);
        spawnChaseObstacle(-22.0);
      }
      prevPhase = p.phase;
      chaseRig.group.visible = p.phase === "chase" || (p.phase === "caught" && camera.position.x < -20);

      // Update all GLB skeletal animations (including async-retargeted Xbot mocap & 3D horror chaser)
      for (const s of npcSlots) {
        s.loaded?.getMixer()?.update(dt);
      }
      chaseChaserLoaded?.getMixer()?.update(dt);

      const isBlackout =
        (p.phase === "blackout" || p.phase === "caught") && !p.breakerRestored;
      // Subtle atmospheric fluorescent flicker in dark indie style
      const flicker = Math.sin(now * 0.043) > 0.94 ? 0.45 : 1.0;
      ceilingLight1.intensity = isBlackout ? 0 : 11 * flicker;
      ceilingLight2.intensity = isBlackout ? 0 : 8 * flicker;
      breakroomLight.intensity = isBlackout ? 0 : 9;
      canopyLight.intensity = isBlackout ? 0.4 : 11;
      emergencyLight.intensity = isBlackout ? 2.8 : 0.4;
      flashlight.intensity = p.flashlightOn || p.phase === "chase" ? 28 : 0;
      (breakerLed.material as THREE.MeshBasicMaterial).color.setHex(
        p.breakerRestored ? 0x22c55e : 0xef4444
      );
      for (const panel of fixturePanels) {
        (panel.material as THREE.MeshBasicMaterial).color.setHex(
          isBlackout ? 0x18181b : 0xfef3c7
        );
      }

      spareKey.visible = !p.hasSpareKey;
      frontLockLedMat.color.setHex(p.frontDoorLocked ? 0x22c55e : 0xef4444);
      const dampAlpha = (rate: number) => 1 - Math.exp(-rate * dt);
      const targetRot = p.fridgeOpen ? -1.15 : 0;
      fridgeDoorPivot.rotation.y += (targetRot - fridgeDoorPivot.rotation.y) * dampAlpha(9);
      fridgeLight.intensity = p.fridgeOpen ? (isBlackout ? 10 : 14) : 0;
      carGroup.visible = p.phase !== "mundane";

      factoryRig.update(tSec, dt, {
        conveyorRunning: p.phase === "mundane" || p.scadaSolved || p.breakerRestored,
        motorHot: p.phase === "blackout" || p.phase === "visitor",
        blackout: isBlackout,
        breakerRestored: p.breakerRestored,
        scadaSolved: p.scadaSolved,
      });

      // Smooth stateful steering patrol & doorway exit helper (zero wall-clipping or leg freezing)
      const stepSteerAlong = (
        slot: NPCSlot,
        waypoints: Array<[number, number]>,
        speed: number,
        loop: boolean
      ): boolean => {
        const idx = Math.min(slot.wpIdx ?? 0, waypoints.length - 1);
        const [tx, tz] = waypoints[idx];
        const dx = tx - slot.root.position.x;
        const dz = tz - slot.root.position.z;
        const dist = Math.hypot(dx, dz);

        if ((slot.pauseTimer ?? 0) > 0) {
          slot.pauseTimer = Math.max(0, (slot.pauseTimer ?? 0) - dt);
          slot.loaded?.playClip(/idle|stand|breath/i);
          slot.loaded?.updatePose(tSec, "idle", dt);
          return false;
        }

        if (dist < 0.22) {
          if (!loop && idx >= waypoints.length - 1) {
            return true;
          }
          slot.wpIdx = loop ? (idx + 1) % waypoints.length : idx + 1;
          if (loop) {
            slot.pauseTimer = 1.4 + (idx % 2) * 0.8;
            slot.loaded?.playClip(/idle|stand|breath/i);
            slot.loaded?.updatePose(tSec, "idle", dt);
          }
          return false;
        }

        const targetYaw = Math.atan2(dx, dz);
        const yawDiff = Math.atan2(
          Math.sin(targetYaw - slot.root.rotation.y),
          Math.cos(targetYaw - slot.root.rotation.y)
        );
        slot.root.rotation.y = lerpAngle(slot.root.rotation.y, targetYaw, dt * 4.5);

        const turnFactor = Math.max(0.25, Math.cos(Math.min(Math.PI / 2, Math.abs(yawDiff)) * 0.75));
        const arriveFactor = loop ? Math.min(1, dist / 0.55) : 1;
        const step = speed * turnFactor * arriveFactor * dt;
        slot.root.position.x += (dx / dist) * step;
        slot.root.position.z += (dz / dist) * step;

        slot.loaded?.playClip(/walk|run/i);
        slot.loaded?.updatePose(tSec, "walk", dt);
        return false;
      };

      // Ambient & Roaming NPCs
      const showCrew = p.phase === "mundane" || p.phase === "visitor";
      cookSlot.root.visible = showCrew;
      truckerSlot.root.visible = showCrew;
      boothGuestSlot.root.visible = showCrew;
      patronSlot.root.visible = showCrew;
      shopperSlot.root.visible = p.phase === "mundane";
      pumpSlot.root.visible = p.phase === "mundane";
      if (showCrew) {
        if (p.activeDialogueNpc === "cook") {
          faceToward(cookSlot.root, camera.position.x, camera.position.z, dt * 5.0);
          cookSlot.loaded?.playClip(/idle|stand/i);
          cookSlot.loaded?.updatePose(tSec, "idle", dt);
        } else {
          faceToward(cookSlot.root, -3.4, -6.0, dt * 3.5);
          cookSlot.loaded?.updatePose(tSec, "work", dt);
        }
        truckerSlot.loaded?.updatePose(tSec, "sit", dt);
        boothGuestSlot.loaded?.updatePose(tSec, "sit", dt);
        patronSlot.loaded?.updatePose(tSec, "sit", dt);
        if (p.phase === "mundane") {
          if (p.activeDialogueNpc === "shopper") {
            faceToward(shopperSlot.root, camera.position.x, camera.position.z, dt * 5.5);
            shopperSlot.loaded?.playClip(/idle|stand|breath/i);
            shopperSlot.loaded?.updatePose(tSec, "idle", dt);
          } else {
            stepSteerAlong(
              shopperSlot,
              // keep in sync with NPC_PATHS.marcus in propPlacements.ts
              [
                [0.8, -1.3],
                [3.9, -2.5],
                [3.9, 1.2],
                [0.4, 2.2],
                [-0.4, -1.6],
              ],
              1.15,
              true
            );
          }
          if (p.activeDialogueNpc === "pump_attendant") {
            faceToward(pumpSlot.root, camera.position.x, camera.position.z, dt * 5.5);
            pumpSlot.loaded?.playClip(/idle|stand|breath/i);
            pumpSlot.loaded?.updatePose(tSec, "idle", dt);
          } else {
            stepSteerAlong(
              pumpSlot,
              [
                [2.2, 7.2],
                [-2.2, 7.6],
                [-1.5, 9.5],
                [2.4, 9.2],
              ],
              0.95,
              true
            );
          }
        }
      }

      // Ray (Line 3 Night Foreman inside Factory Shed -> exits via Factory doorway to Breakroom Exit)
      if (p.phase === "mundane" && !p.talkedToForeman) {
        foremanSlot.root.visible = true;
        foremanSlot.wpIdx = 0;
        foremanSlot.pauseTimer = 0;
        faceToward(foremanSlot.root, camera.position.x, camera.position.z, dt * 4.5);
        foremanSlot.loaded?.playClip(/idle|agree/i);
        foremanSlot.loaded?.updatePose(tSec, "idle", dt);
      } else if (p.phase === "mundane" && p.talkedToForeman && foremanSlot.root.visible) {
        const done = stepSteerAlong(
          foremanSlot,
          // keep in sync with NPC_PATHS.ray in propPlacements.ts
          [
            [-11.8, -0.6],
            [-8.8, -4.8],
          ],
          1.4,
          false
        );
        if (done) foremanSlot.root.visible = false;
      } else {
        foremanSlot.root.visible = false;
      }

      // Maya (exits cleanly through the glass double front door x=0, z=5.2 -> canopy)
      if (p.phase === "mundane" && !p.talkedToMaya) {
        mayaSlot.root.visible = true;
        mayaSlot.wpIdx = 0;
        mayaSlot.pauseTimer = 0;
        faceToward(mayaSlot.root, camera.position.x, camera.position.z, dt * 5.0);
        mayaSlot.loaded?.playClip(/idle|stand|breath/i);
        mayaSlot.loaded?.updatePose(tSec, "idle", dt);
      } else if (p.phase === "mundane" && p.talkedToMaya && mayaSlot.root.visible) {
        const done = stepSteerAlong(
          mayaSlot,
          // keep in sync with NPC_PATHS.maya in propPlacements.ts
          [
            [0.0, 5.2],
            [0.0, 9.8],
          ],
          1.45,
          false
        );
        if (done) mayaSlot.root.visible = false;
      } else {
        mayaSlot.root.visible = false;
      }

      // Old Man (Arthur — exits cleanly through Store-Breakroom doorway x=-5.8 -> Front Glass Door)
      if ((p.phase === "mundane" || p.phase === "visitor") && !p.talkedToOldMan) {
        oldManSlot.root.visible = true;
        oldManSlot.wpIdx = 0;
        oldManSlot.pauseTimer = 0;
        faceToward(oldManSlot.root, camera.position.x, camera.position.z, dt * 4.5);
        oldManSlot.loaded?.playClip(/idle|stand/i);
        oldManSlot.loaded?.updatePose(tSec, "idle", dt);
      } else if (p.talkedToOldMan && p.phase === "mundane" && oldManSlot.root.visible) {
        const done = stepSteerAlong(
          oldManSlot,
          // keep in sync with NPC_PATHS.arthur in propPlacements.ts
          [
            [-5.8, -2.4],
            [0.0, 5.2],
            [0.0, 9.8],
          ],
          1.35,
          false
        );
        if (done) oldManSlot.root.visible = false;
      } else {
        oldManSlot.root.visible = false;
      }

      // The Stranger
      if (p.phase === "visitor") {
        strangerSlot.root.visible = true;
        if (strangerSlot.root.position.z > 8.5) {
          strangerSlot.root.position.set(0.15, 0, 5.2);
        }
        const target = sfMoveTarget.set(-1.8, 0, -1.7);
        const dist = strangerSlot.root.position.distanceTo(target);
        if (dist > 0.12) {
          const dir = target.clone().sub(strangerSlot.root.position).normalize();
          strangerSlot.root.position.addScaledVector(dir, Math.min(dist, 1.55 * dt));
        }
        faceToward(strangerSlot.root, camera.position.x, camera.position.z, dt * 4.5);
        strangerSlot.loaded?.playClip(dist > 0.2 ? /walk|run/i : /idle|stand/i);
        strangerSlot.loaded?.updatePose(tSec, dist > 0.2 ? "walk" : "idle", dt);
      } else if (p.phase === "blackout") {
        strangerSlot.root.visible = true;
        const sweepX = Math.sin(tSec * 0.65) * 3.2;
        const sweepZ = p.called911 ? 3.0 : 6.0;
        const target = sfMoveTarget.set(sweepX, 0, sweepZ);
        const dist = strangerSlot.root.position.distanceTo(target);
        if (dist > 0.05) {
          const dir = target.clone().sub(strangerSlot.root.position).normalize();
          strangerSlot.root.position.addScaledVector(dir, Math.min(dist, 1.9 * dt));
        }
        faceToward(strangerSlot.root, 0, -2, dt * 3.5);
        strangerSlot.loaded?.playClip(/walk|run/i);
        strangerSlot.loaded?.updatePose(tSec, "walk", dt);
      } else {
        strangerSlot.root.visible = false;
      }
      if ((p.phase === "visitor" || p.phase === "blackout") && strangerSlot.root.visible) {
        strangerSlot.root.updateWorldMatrix(true, false);
        strangerFlashlight.position.copy(strangerSlot.root.localToWorld(sfTmp.set(0.28, 1.35, 0.25)));
        sfTarget.position.copy(strangerSlot.root.localToWorld(sfTmp.set(0, 1.1, 4)));
        strangerFlashlight.intensity = p.phase === "blackout" ? 18 : 0;
      } else {
        strangerFlashlight.intensity = 0;
      }

      // Real 3D Horror Entity Jumpscare Apparition
      if (p.activeJumpscare) {
        apparitionSlot.root.visible = true;
        const jsPos = p.activeJumpscare.apparitionPos;
        const isHallwayJumpsuit = p.activeJumpscare.id === "hallway_jumpsuit";
        if (apparitionFace.userData.lastImg !== p.activeJumpscare.ghostImage) {
          apparitionFaceMat.map = getGhostTex(p.activeJumpscare.ghostImage);
          apparitionFaceMat.needsUpdate = true;
          apparitionFace.userData.lastImg = p.activeJumpscare.ghostImage;
        }
        // Real 3D blackened glowing-eye skull & striped jumpsuit delivers front-face scares without cartoon overlays
        apparitionFace.visible = true;
        fwdFlat.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        const cp = Math.max(-0.35, Math.min(0.35, pitch));
        fwd3.set(-Math.sin(yaw) * Math.cos(cp), Math.sin(cp), -Math.cos(yaw) * Math.cos(cp));
        if (jsPos === "front_face") {
          facePt.copy(camera.position).addScaledVector(fwd3, isHallwayJumpsuit ? 1.15 : 1.05);
          apparitionSlot.root.position.set(facePt.x, facePt.y - APPARITION_FACE_Y, facePt.z);
        } else if (jsPos === "window") {
          apparitionSlot.root.position.set(0.3, 0, 5.75);
        } else if (jsPos === "hallway_door") {
          apparitionSlot.root.position.set(-10.8, 0, 0.8);
        } else if (jsPos === "back_door") {
          apparitionSlot.root.position.set(-8.8, 0, -4.6);
        } else {
          apparitionSlot.root.position.set(-4.35, 0, 1.8);
        }
        apparitionSlot.root.lookAt(camera.position.x, apparitionSlot.root.position.y, camera.position.z);
        apparitionFace.rotation.z = Math.sin(now * 0.05) * 0.14;
        const jitterScale = 1.0 + Math.sin(now * 0.07) * 0.1;
        apparitionFace.scale.set(jitterScale, jitterScale, 1);
        apparitionSlot.loaded?.updatePose(tSec, isHallwayJumpsuit ? "run" : "idle", dt);
        jumpscareLight.position
          .copy(camera.position)
          .addScaledVector(fwdFlat, 0.42);
        jumpscareLight.position.y = 1.62;
        const on = Math.floor(now / 340) % 2 === 0;
        jumpscareLight.color.setHex(on ? 0x991b1b : 0x7f1d1d);
        jumpscareLight.intensity = on ? 6.5 : 3.0;
      } else {
        apparitionSlot.root.visible = false;
        jumpscareLight.intensity = 0;
      }

      // Police sirens
      if (
        (p.phase === "blackout" && p.called911 && p.blackoutRemaining < 7) ||
        p.phase === "survived"
      ) {
        const flash = Math.floor(now / 180) % 2 === 0;
        policeLight.color.setHex(flash ? 0x3b82f6 : 0xef4444);
        policeLight.intensity = 28;
      } else {
        policeLight.intensity = 0;
      }

      // Movement & Collapsing Corridor Chase Mechanics
      let isMoving = false;
      let isSprinting = false;
      const wantsSprint = keys.has("ShiftLeft") || keys.has("ShiftRight");

      // Back to un-bobbed body position so collision and interaction use body coordinates
      camera.position.x -= lastBobX;
      camera.position.z -= lastBobZ;
      const canMove =
        !p.paused && p.phase !== "title" && p.phase !== "survived" && p.phase !== "caught";
      const mf = canMove
        ? +(keys.has("KeyW") || keys.has("ArrowUp")) - +(keys.has("KeyS") || keys.has("ArrowDown"))
        : 0;
      const mr = canMove
        ? +(keys.has("KeyD") || keys.has("ArrowRight")) - +(keys.has("KeyA") || keys.has("ArrowLeft"))
        : 0;
      isMoving = mf !== 0 || mr !== 0;
      isSprinting = isMoving && wantsSprint && !p.crouching && !p.staminaExhausted;
      const frame = stepPlayerMotion(motion, {
        dt,
        yaw,
        moveForward: mf,
        moveRight: mr,
        sprinting: isSprinting,
        crouching: p.crouching,
        chase: p.phase === "chase",
        exhausted: p.staminaExhausted,
        lookYawRate: dt > 0 ? (yaw - prevYaw) / dt : 0,
        lookPitchRate: dt > 0 ? (pitch - prevPitch) / dt : 0,
        reducedMotion,
      });
      prevYaw = yaw;
      prevPitch = pitch;
      const blocked =
        p.phase === "chase"
          ? (x: number, z: number) => isChaseBlocked(x, z, chaseObstacles)
          : isBlocked;
      const nx = camera.position.x + frame.dx;
      const bx = blocked(nx, camera.position.z);
      if (!bx) camera.position.x = nx;
      const nz = camera.position.z + frame.dz;
      const bz = blocked(camera.position.x, nz);
      if (!bz) camera.position.z = nz;
      motion = applyCollisionFeedback(frame.state, bx, bz);
      if (frame.footstep) soundEngine.playFootstep(p.crouching);

      // Dynamic Falling Furniture & Jumpsuit Entity Chase Update
      if (crashShakeTimer > 0) crashShakeTimer = Math.max(0, crashShakeTimer - dt);
      if (p.phase === "chase") {
        chaseSpawnTimer -= dt;
        if (chaseSpawnTimer <= 0 && camera.position.z > -52) {
          chaseSpawnTimer = 0.95;
          const aheadZ = camera.position.z - 12.5;
          const tooClose = chaseObstacles.some((o) => Math.abs(o.z - aheadZ) < 3.6);
          if (!tooClose && aheadZ > -62) {
            spawnChaseObstacle(aheadZ);
          }
        }

        for (const obs of chaseObstacles) {
          if (!obs.landed) {
            obs.vy -= 21 * dt;
            obs.y += obs.vy * dt;
            if (obs.y <= 0) {
              obs.y = 0;
              obs.landed = true;
              crashShakeTimer = 0.28;
              soundEngine.playCrashThud();
              obs.mesh.rotation.x = obs.targetRotX;
              obs.mesh.rotation.z = obs.targetRotZ;
            }
            obs.mesh.position.y = obs.y;
          }
        }

        // Real 3D horror chaser sprints relentlessly down -Z at 4.45 m/s with mocap run + smooth turning
        chaseRig.chaser.position.z -= 4.45 * dt;
        chaseRig.chaser.position.x +=
          (camera.position.x - chaseRig.chaser.position.x) * dampAlpha(3.2);
        faceToward(chaseRig.chaser, camera.position.x, camera.position.z, dt * 8.5);
        chaseChaserLoaded?.updatePose(tSec, "run", dt);

        // Flicker corridor lights & police exit siren
        const exitFlash = Math.floor(now / 160) % 2 === 0;
        chaseRig.exitPoliceLight.color.setHex(exitFlash ? 0x3b82f6 : 0xef4444);
        for (let i = 0; i < chaseRig.lights.length; i++) {
          chaseRig.lights[i].intensity =
            Math.sin(now * 0.03 + i * 2.1) > 0.78 ? 1.8 : 7.2;
        }

        if (chaseRig.chaser.position.z - camera.position.z < 4.5) {
          p.onZoneEvent("chase_lunge");
        }

        heartbeatTimer += dt;
        if (heartbeatTimer > 0.75) {
          heartbeatTimer = 0;
          soundEngine.playHeartbeat();
        }

        p.onChaseSample({
          playerZ: camera.position.z,
          chaserZ: chaseRig.chaser.position.z,
          dt,
        });
      }

      camera.position.y = frame.eyeHeight + frame.bobY;
      lastBobX = Math.cos(yaw) * frame.bobX;
      lastBobZ = -Math.sin(yaw) * frame.bobX;
      camera.position.x += lastBobX;
      camera.position.z += lastBobZ;

      const tremor = crashShakeTimer > 0 ? Math.sin(now * 0.16) * 0.035 : 0;
      const shakeX = (p.activeJumpscare ? Math.sin(now * 0.11) * 0.045 : 0) + tremor;
      const shakeY = (p.activeJumpscare ? Math.cos(now * 0.13) * 0.045 : 0) + tremor;

      // Animate real rigged 3D first-person arms & flashlight with smooth raise/lower blend
      const wantHands =
        (p.phase === "chase" || p.flashlightOn) &&
        p.phase !== "title" &&
        p.phase !== "survived";
      handRaiseAlpha += ((wantHands ? 1 : 0) - handRaiseAlpha) * dampAlpha(12);
      fpHands.root.visible = handRaiseAlpha > 0.03;
      if (fpHands.root.visible) {
        fpHands.root.position.set(frame.arm.x, (1 - handRaiseAlpha) * -0.28 + frame.arm.y, 0);
        fpHands.root.rotation.set(frame.arm.rotX, frame.arm.rotY, frame.arm.rotZ);
        fpHands.update(
          now,
          isMoving,
          isSprinting,
          p.staminaExhausted || Boolean(p.activeJumpscare),
          p.phase === "chase",
          { externalSway: true }
        );
      }
      const targetFov = p.activeJumpscare ? 52 : p.phase === "chase" && isSprinting ? 78 : 70;
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov += (targetFov - camera.fov) * dampAlpha(10);
        camera.updateProjectionMatrix();
      }
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw + shakeX;
      camera.rotation.x = pitch + shakeY + frame.pitchOffset;
      camera.rotation.z = frame.roll;
      playerShadowBody.position.set(camera.position.x, 0.85, camera.position.z);

      if (
        p.phase !== "title" &&
        p.phase !== "chase" &&
        p.phase !== "survived" &&
        p.phase !== "caught"
      ) {
        if (camera.position.x < -6.2) p.onZoneEvent("enter_hallway");
        if (camera.position.distanceTo(new THREE.Vector3(-4.4, 1.5, 1.4)) < 2.2) {
          p.onZoneEvent("near_booth");
        }
      }

      if (p.phase === "blackout" && p.called911) {
        heartbeatTimer += dt;
        if (heartbeatTimer > 1.15) {
          heartbeatTimer = 0;
          soundEngine.playHeartbeat();
        }
      }

      // Interact target check
      const pos = camera.position;
      let nextTarget: InteractTarget = null;
      let nextLabel: string | null = null;

      if (
        mayaSlot.root.visible &&
        !p.talkedToMaya &&
        pos.distanceTo(mayaSlot.root.position) < 2.6
      ) {
        nextTarget = "maya";
        nextLabel = "[E] Talk to Maya";
      } else if (
        foremanSlot.root.visible &&
        !p.talkedToForeman &&
        pos.distanceTo(foremanSlot.root.position) < 2.8
      ) {
        nextTarget = "foreman";
        nextLabel = "[E] Talk to Ray (Line 3 Foreman)";
      } else if (
        oldManSlot.root.visible &&
        !p.talkedToOldMan &&
        pos.distanceTo(oldManSlot.root.position) < 2.6
      ) {
        nextTarget = "oldman";
        nextLabel = "[E] Talk to Arthur (Traveler)";
      } else if (
        p.phase === "visitor" &&
        strangerSlot.root.visible &&
        pos.distanceTo(strangerSlot.root.position) < 2.8
      ) {
        nextTarget = "stranger";
        nextLabel = "[E] Talk to Stranger";
      } else if (pos.distanceTo(new THREE.Vector3(-14.0, 1.2, -3.5)) < 2.4) {
        nextTarget = "scada";
        nextLabel = p.scadaSolved
          ? "[E] View Line 3 SCADA Terminal (VERIFIED)"
          : "[E] Open Line 3 SCADA & Modbus Terminal";
      } else if (
        p.phase === "blackout" &&
        !p.breakerRestored &&
        pos.distanceTo(new THREE.Vector3(-15.8, 1.4, -5.0)) < 2.3
      ) {
        nextTarget = "factory_override";
        nextLabel = !p.frontDoorLocked
          ? "Lock Front Store Door First"
          : !p.scadaSolved
            ? "Solve Line 3 SCADA Root Cause First before Override!"
            : "[E] Flip Factory Floodlight & Siren Override!";
      } else if (
        !p.hasSpareKey &&
        pos.distanceTo(new THREE.Vector3(-8.6, 1.0, -1.0)) < 2.2
      ) {
        nextTarget = "spare_key";
        nextLabel = "[E] Pick up Rear Gate Spare Key";
      } else if (pos.distanceTo(new THREE.Vector3(-22.2, 1.2, 2.8)) < 2.5) {
        nextTarget = "back_gate";
        if (p.phase === "blackout") {
          nextLabel =
            p.hasSpareKey && p.hasGateCode
              ? "[E] Open Loading Gate Keypad (Key ✓ • PIN ✓)"
              : `[E] Inspect Padlock Keypad (Need ${[!p.hasSpareKey && "Spare Key", !p.hasGateCode && "PIN from Arthur/Ray"].filter(Boolean).join(" + ")})`;
        } else {
          nextLabel = "[E] Inspect Loading Gate Padlock (4-digit)";
        }
      } else if (
        p.phase === "blackout" &&
        !p.breakerRestored &&
        pos.distanceTo(new THREE.Vector3(-6.2, 1.4, -4.4)) < 2.2
      ) {
        nextTarget = "breaker";
        nextLabel = "Breaker Dead — Reset via Factory Floodlight Override in Line 3!";
      } else if (pos.distanceTo(new THREE.Vector3(4.5, 1.2, -2.5)) < 2.3) {
        nextTarget = "fridge";
        nextLabel = p.fridgeOpen
          ? "[E] Close & Finish Fridge"
          : "[E] Open & Restock Fridge";
      } else if (pos.distanceTo(new THREE.Vector3(-2.0, 1.3, -3.1)) < 2.1) {
        nextTarget = "register";
        nextLabel = "[E] Check POS Register";
      } else if (pos.distanceTo(new THREE.Vector3(-8.8, 1.2, -5.2)) < 2.3) {
        nextTarget = "back_door";
        nextLabel = p.backDoorLocked
          ? "Breakroom Back Exit Locked"
          : "[E] Lock Breakroom Back Exit";
      } else if (pos.distanceTo(new THREE.Vector3(0, 1.4, 4.4)) < 2.4) {
        nextTarget = "front_door";
        nextLabel = p.frontDoorLocked
          ? "Front Glass Door Locked"
          : "[E] Lock Front Glass Store Door";
      } else if (pos.distanceTo(new THREE.Vector3(-3.4, 1.21, -3.1)) < 1.9) {
        nextTarget = "cctv";
        nextLabel = "[E] Cycle CCTV Monitor Feed";
      } else if (pos.distanceTo(new THREE.Vector3(-1.45, 1.05, -3.2)) < 1.75) {
        nextTarget = "radio";
        nextLabel = "[E] Toggle Counter Radio (Static)";
      } else if (pos.distanceTo(new THREE.Vector3(-3.9, 1.05, -2.95)) < 1.85) {
        nextTarget = "coffee";
        nextLabel = "[E] Pour Hot Coffee (+25 Stamina)";
      } else if (pos.distanceTo(new THREE.Vector3(-14.2, 0.9, 3.6)) < 2.1) {
        nextTarget = "clipboard";
        nextLabel = "[E] Read Foreman Shift Clipboard";
      } else if (pos.distanceTo(new THREE.Vector3(-17.18, 1.1, -0.45)) < 2.2) {
        nextTarget = "jammed_crate";
        nextLabel = "[E] Inspect Jammed Crate on Line 3";
      } else if (pos.distanceTo(new THREE.Vector3(-17.4, 0.9, -4.3)) < 2.3) {
        nextTarget = "motor_housing";
        nextLabel = "[E] Inspect Drive Motor Housing (118°C)";
      } else if (pos.distanceTo(new THREE.Vector3(-10.2, 1.35, 4.6)) < 2.2) {
        nextTarget = "mirror";
        nextLabel = "[E] Look in Restroom Mirror";
      } else if (pos.distanceTo(new THREE.Vector3(2.5, 1.2, -0.05)) < 2.0) {
        nextTarget = "snack_aisle";
        nextLabel = "[E] Check Snack Rack";
      } else if (truckerSlot.root.visible && pos.distanceTo(truckerSlot.root.position) < 2.3) {
        nextTarget = "trucker";
        nextLabel = "[E] Talk to Trucker (Booth 1)";
      } else if (boothGuestSlot.root.visible && pos.distanceTo(boothGuestSlot.root.position) < 2.3) {
        nextTarget = "booth_guest";
        nextLabel = "[E] Talk to Commuter (Booth 1)";
      } else if (patronSlot.root.visible && pos.distanceTo(patronSlot.root.position) < 2.3) {
        nextTarget = "patron";
        nextLabel = "[E] Talk to Clara (Booth 2)";
      } else if (cookSlot.root.visible && pos.distanceTo(cookSlot.root.position) < 2.5) {
        nextTarget = "cook";
        nextLabel = "[E] Talk to Sal (Line Cook)";
      } else if (shopperSlot.root.visible && pos.distanceTo(shopperSlot.root.position) < 2.4) {
        nextTarget = "shopper";
        nextLabel = "[E] Talk to Marcus (Shopper)";
      } else if (pumpSlot.root.visible && pos.distanceTo(pumpSlot.root.position) < 2.5) {
        nextTarget = "pump_attendant";
        nextLabel = "[E] Talk to Elena (Attendant)";
      } else if (carGroup.visible && pos.distanceTo(carGroup.position) < 3.4) {
        nextTarget = "sedan";
        nextLabel = "[E] Inspect Idling Dark Sedan";
      } else if (pos.distanceTo(new THREE.Vector3(-2.4, 1.0, 9.2)) < 2.4) {
        nextTarget = "fuel_pump";
        nextLabel = "[E] Check Highway Fuel Pump #1";
      }

      if (nextTarget !== currentTarget || nextLabel !== lastLabel) {
        currentTarget = nextTarget;
        lastLabel = nextLabel;
        p.onTargetChange(nextTarget, nextLabel);
      }

      {
        const goal = p.goalMarker;
        const hidden =
          !goal ||
          p.paused ||
          Boolean(p.activeJumpscare) ||
          p.phase === "title" ||
          p.phase === "survived" ||
          p.phase === "caught";
        if (goal) {
          const npc = goal.followNpc ? goalNpcSlots[goal.followNpc] : undefined;
          if (npc && npc.slot.root.visible) {
            goalMarker.position.set(
              npc.slot.root.position.x,
              npc.slot.root.position.y + NPC_ROSTER[npc.id].height + 0.45,
              npc.slot.root.position.z
            );
          } else {
            goalMarker.position.set(goal.pos[0], goal.pos[1], goal.pos[2]);
          }
        }
        const bodyX = camera.position.x - lastBobX;
        const bodyZ = camera.position.z - lastBobZ;
        const horizDist = Math.hypot(goalMarker.position.x - bodyX, goalMarker.position.z - bodyZ);
        const sm = Math.min(1, Math.max(0, (horizDist - 1.2) / 0.6));
        const targetOpacity = hidden ? 0 : 0.85 * sm * sm * (3 - 2 * sm);
        goalMat.opacity = damp(goalMat.opacity, targetOpacity, 10, dt);
        goalMarker.visible = goalMat.opacity > 0.01;
        if (goalMarker.visible) {
          if (goal) goalMarker.position.y += 0.06 * Math.sin(2.2 * tSec);
          goalMarker.rotation.y += 1.6 * dt;
          const sc = Math.min(2.5, Math.max(1, horizDist / 6));
          goalMarker.scale.setScalar(sc);
          goalMat.color.setHex(goal?.urgent ? 0xef4444 : 0xfde047);
        }
      }

      p.onMotionSample({
        x: camera.position.x - lastBobX,
        z: camera.position.z - lastBobZ,
        yaw,
        isMoving,
        isSprinting,
        wantsSprint,
        isHidden: checkIsHidden(pos.x, pos.z),
      });

      postFx.render(scene, camera, tSec);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMouseMove);
      renderer.domElement.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      goalDiamond.geometry.dispose();
      goalChevron.geometry.dispose();
      goalMat.dispose();
      postFx.dispose();
      factoryRig.disposeFx();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        cursor: "crosshair",
      }}
    />
  );
}
