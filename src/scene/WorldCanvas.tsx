import { useEffect, useRef } from "react";
import * as THREE from "three";
import { soundEngine } from "../audio/soundEngine";
import type { GamePhase } from "../sim/gameState";
import type {
  JumpscareScenario,
  JumpscareTriggerEvent,
} from "../sim/jumpscareDirector";
import { animateHumanoidNPC, createHumanoidNPC } from "./npcBuilder";
import {
  addBreakroomFurniture,
  addCeilingFixture,
  addCounterClutter,
  addDinerBooth,
  addExitSign,
  addKitchenGrillAndHood,
  addPendantLamp,
  addStockedDrinkFridgeContent,
  addTrashBin,
  addWetFloorSign,
  createCheckeredFloorTexture,
  createPosScreenTexture,
  createRoundedBoxGeometry,
} from "./propsBuilder";

export type InteractTarget =
  | "maya"
  | "oldman"
  | "stranger"
  | "fridge"
  | "register"
  | "spare_key"
  | "breaker"
  | "back_door"
  | "front_door"
  | null;

interface WorldCanvasProps {
  phase: GamePhase;
  fridgeOpen: boolean;
  flashlightOn: boolean;
  crouching: boolean;
  talkedToMaya: boolean;
  talkedToOldMan: boolean;
  hasSpareKey: boolean;
  breakerRestored: boolean;
  frontDoorLocked: boolean;
  backDoorLocked: boolean;
  called911: boolean;
  blackoutRemaining: number;
  activeJumpscare: JumpscareScenario | null;
  paused: boolean;
  onTargetChange: (target: InteractTarget, label: string | null) => void;
  onInteract: (target: InteractTarget) => void;
  onZoneEvent: (ev: JumpscareTriggerEvent) => void;
  onMotionSample: (sample: {
    isMoving: boolean;
    isSprinting: boolean;
    isHidden: boolean;
  }) => void;
}

interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const COLLIDERS: BoxCollider[] = [
  // Main counter
  { minX: -4.2, maxX: -0.6, minZ: -3.8, maxZ: -2.4 },
  // Snack aisles
  { minX: 1.4, maxX: 3.6, minZ: -1.8, maxZ: -0.8 },
  { minX: 1.4, maxX: 3.6, minZ: 0.7, maxZ: 1.7 },
  // Drink fridge bank
  { minX: 4.5, maxX: 5.8, minZ: -4.8, maxZ: -1.2 },
  // Dividing wall between Mini-Mart and Breakroom/Hallway (doorway open at z in [-3.4, -1.4])
  { minX: -6.1, maxX: -5.65, minZ: -5.7, maxZ: -3.4 },
  { minX: -6.1, maxX: -5.65, minZ: -1.4, maxZ: 5.1 },
  // Breakroom table
  { minX: -9.6, maxX: -8.0, minZ: -1.8, maxZ: -0.4 },
  // Breakroom lockers
  { minX: -11.4, maxX: -10.6, minZ: -4.6, maxZ: -2.2 },
];

function isBlocked(x: number, z: number): boolean {
  if (x < -11.2 || x > 5.3 || z < -5.3 || z > 4.6) return true;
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
  const inBreakroomCorner = x <= -8.2 && z >= 1.2;
  return behindCounter || behindRack || inBreakroomCorner;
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

export function WorldCanvas(props: WorldCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04070d);
    scene.fog = new THREE.FogExp2(0x050911, 0.058);

    const camera = new THREE.PerspectiveCamera(
      70,
      container.clientWidth / container.clientHeight,
      0.1,
      85
    );
    camera.position.set(-2.5, 1.65, -4.3);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const loader = new THREE.TextureLoader();
    const floorTex = createCheckeredFloorTexture();
    const ceilingTex = makeRepeatedTex(loader, "/assets/ceiling_tiles_tex.jpg", 6, 4);
    const wallTex = makeRepeatedTex(loader, "/assets/concrete_wall_tex.jpg", 4, 2);
    const woodTex = makeRepeatedTex(loader, "/assets/wood_counter_tex.jpg", 2, 1);
    const shelfTex = loader.load("/assets/shelf_snacks_tex.jpg");
    shelfTex.magFilter = THREE.NearestFilter;
    const strangerTex = loader.load("/assets/stranger_tex.jpg");
    strangerTex.magFilter = THREE.NearestFilter;
    const decalTex = loader.load("/assets/prop_decals_tex.jpg");
    decalTex.magFilter = THREE.NearestFilter;

    // --- LIGHTING ---
    const ambient = new THREE.AmbientLight(0x27272a, 0.6);
    scene.add(ambient);

    const ceilingLight1 = new THREE.PointLight(0xffeedd, 22, 16, 1.6);
    ceilingLight1.position.set(-1.5, 3.3, -2.0);
    ceilingLight1.castShadow = true;
    scene.add(ceilingLight1);

    const ceilingLight2 = new THREE.PointLight(0xdbeafe, 18, 16, 1.6);
    ceilingLight2.position.set(2.5, 3.3, 1.5);
    scene.add(ceilingLight2);

    const breakroomLight = new THREE.PointLight(0xfef3c7, 16, 14, 1.6);
    breakroomLight.position.set(-8.8, 3.2, -1.2);
    scene.add(breakroomLight);

    const fixturePanels = [
      addCeilingFixture(scene, -1.5, -1.5),
      addCeilingFixture(scene, 2.5, 1.5),
      addCeilingFixture(scene, -8.8, -1.2),
      addCeilingFixture(scene, -8.8, 2.2),
    ];
    const pendantLights = [
      addPendantLamp(scene, -2.0, -2.4),
      addPendantLamp(scene, -4.4, 1.2),
      addPendantLamp(scene, 1.2, 2.6),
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

    // --- ARCHITECTURE (MAIN STORE + BREAKROOM/HALLWAY) ---
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 });
    const ceilingMat = new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 0.9 });
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.5 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 11.5), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(-3.0, 0, -0.2);
    floor.receiveShadow = true;
    scene.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(18, 11.5), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(-3.0, 3.6, -0.2);
    scene.add(ceiling);

    // Outer walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(18, 3.6, 0.3), wallMat);
    backWall.position.set(-3.0, 1.8, -5.8);
    scene.add(backWall);

    const farLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 11.5), wallMat);
    farLeftWall.position.set(-11.8, 1.8, -0.2);
    scene.add(farLeftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 11.5), wallMat);
    rightWall.position.set(5.9, 1.8, -0.2);
    scene.add(rightWall);

    const breakroomFrontWall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.6, 0.3), wallMat);
    breakroomFrontWall.position.set(-8.8, 1.8, 5.1);
    scene.add(breakroomFrontWall);

    // Partition wall between Mini-Mart and Breakroom/Hallway (open doorway at z: -3.4 to -1.4)
    const divBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 2.3), wallMat);
    divBack.position.set(-5.88, 1.8, -4.55);
    const divFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 6.5), wallMat);
    divFront.position.set(-5.88, 1.8, 1.85);
    const divHeader = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.1, 2.0), wallMat);
    divHeader.position.set(-5.88, 3.05, -2.4);
    scene.add(divBack, divFront, divHeader);

    // Front glass storefront
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.2,
      roughness: 0.1,
    });
    const frontGlassLeft = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 0.1), glassMat);
    frontGlassLeft.position.set(-3.5, 1.6, 5.1);
    const frontGlassRight = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 0.1), glassMat);
    frontGlassRight.position.set(3.5, 1.6, 5.1);
    const frontDoor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.14), glassMat);
    frontDoor.position.set(0, 1.4, 5.1);
    const frontDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.2), metalMat);
    frontDoorFrame.position.set(0, 2.85, 5.1);
    scene.add(frontGlassLeft, frontGlassRight, frontDoor, frontDoorFrame);

    // Counter, POS Register, & CCTV Monitor
    // Counter, POS Register, & CCTV Monitor (smooth rounded geometry + canvas POS UI)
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
    register.castShadow = true;

    const crtCasing = new THREE.Mesh(
      createRoundedBoxGeometry(0.36, 0.3, 0.3, 0.025),
      new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.55 })
    );
    crtCasing.position.set(-2.15, 1.36, -3.05);
    crtCasing.castShadow = true;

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
    cctvMonitor.castShadow = true;
    const cctvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    cctvScreen.position.set(-3.4, 1.21, -3.26);
    cctvScreen.rotation.y = Math.PI;
    scene.add(cctvMonitor, cctvScreen);

    // Bar stools in front of counter
    for (const sx of [-3.1, -1.7]) {
      const stoolPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.12, 0.62, 10),
        metalMat
      );
      stoolPost.position.set(sx, 0.31, -2.1);
      const stoolCushion = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.18, 0.09, 14),
        new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.45 })
      );
      stoolCushion.position.set(sx, 0.65, -2.1);
      stoolCushion.castShadow = true;
      scene.add(stoolPost, stoolCushion);
    }

    addCounterClutter(scene);
    addStockedDrinkFridgeContent(scene);
    addTrashBin(scene, 4.1, 3.8);
    addTrashBin(scene, -6.4, -4.8);
    addWetFloorSign(scene, 0.6, 2.8, 0.25);
    addWetFloorSign(scene, -7.2, 1.4, -0.4);
    addExitSign(scene, 0, 3.1, 4.95);
    addExitSign(scene, -8.8, 2.75, -5.58);
    addBreakroomFurniture(scene, woodMat);
    addDinerBooth(scene, -4.4, 1.4, woodMat);
    addDinerBooth(scene, -4.4, 3.7, woodMat);
    addKitchenGrillAndHood(scene);

    // Invisible player shadow caster so player movement casts real shadows
    const playerShadowBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 1.6, 8),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0 })
    );
    playerShadowBody.castShadow = true;
    scene.add(playerShadowBody);

    // Snack Aisles
    const shelfMat = new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.85 });
    const aisle1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.85), shelfMat);
    aisle1.position.set(2.5, 1.0, -1.3);
    const aisle2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.85), shelfMat);
    aisle2.position.set(2.5, 1.0, 1.2);
    scene.add(aisle1, aisle2);

    // Drink Fridge with hinged door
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

    // --- BREAKROOM & RESTROOM HALLWAY PROPS ---
    // Back Exit Door in Breakroom
    const backDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2.4, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.7 })
    );
    backDoor.position.set(-8.8, 1.2, -5.62);
    scene.add(backDoor);

    // Restroom doors on left hallway wall
    const restroomDoor1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 1.1), woodMat);
    restroomDoor1.position.set(-11.6, 1.15, 0.8);
    const restroomDoor2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 1.1), woodMat);
    restroomDoor2.position.set(-11.6, 1.15, 2.8);
    scene.add(restroomDoor1, restroomDoor2);

    // Breakroom table, chairs, and Spare Key
    const brTable = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 1.2), woodMat);
    brTable.position.set(-8.8, 0.78, -1.1);
    const brTableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.78, 8), metalMat);
    brTableLeg.position.set(-8.8, 0.39, -1.1);
    scene.add(brTable, brTableLeg);

    const spareKey = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.04, 0.1),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.65,
      })
    );
    spareKey.position.set(-8.6, 0.85, -1.0);
    scene.add(spareKey);

    // Employee Lockers
    const lockers = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.2, 2.2), metalMat);
    lockers.position.set(-11.0, 1.1, -3.4);
    scene.add(lockers);

    // Breaker Box on Breakroom wall
    const breakerBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.75, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6 })
    );
    breakerBox.position.set(-6.05, 1.5, -4.4);
    const breakerLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.04),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    breakerLed.position.set(-6.13, 1.72, -4.4);
    scene.add(breakerBox, breakerLed);

    // Yellow Caution Wet Floor Cone
    const wetCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.65, 4),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 })
    );
    wetCone.position.set(-7.1, 0.32, 1.4);
    scene.add(wetCone);

    // Wall Poster / Bulletin Board Decals
    const decalBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 1.1),
      new THREE.MeshStandardMaterial({ map: decalTex, roughness: 0.85 })
    );
    decalBoard.position.set(-7.5, 1.75, -5.62);
    scene.add(decalBoard);

    // --- EXTERIOR: CANOPY, GAS PUMPS, SEDANS & PINES ---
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
        new THREE.BoxGeometry(0.75, 1.6, 0.65),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 })
      );
      pump.position.set(px, 0.8, 9.2);
      scene.add(pump);
    }

    const carGroup = new THREE.Group();
    const carBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.85, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6 })
    );
    carBody.position.y = 0.55;
    const carCabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.65, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4 })
    );
    carCabin.position.set(0, 1.2, -0.2);
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.08), tailMat);
    tailL.position.set(-0.65, 0.65, -2.12);
    const tailR = tailL.clone();
    tailR.position.x = 0.65;
    carGroup.add(carBody, carCabin, tailL, tailR);
    carGroup.position.set(-3.2, 0, 11.2);
    carGroup.rotation.y = 0.25;
    scene.add(carGroup);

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

    // --- 8 ARTICULATED HUMANOID NPCs + JUMPSCARE APPARITION RIG ---
    // NPC 1: Maya (Yellow Shirt + Red Diner Vest)
    const mayaNPC = createHumanoidNPC({
      shirtColor: 0xfacc15,
      vestColor: 0x7f1d1d,
      pantsColor: 0x3f4a3c,
      skinColor: 0xe2b293,
      hairColor: 0x291d18,
      shoeColor: 0x18181b,
      collarColor: 0xfef3c7,
      hairStyle: "sidepart",
    });
    mayaNPC.group.position.set(-1.1, 0, -1.75);
    scene.add(mayaNPC.group);

    // NPC 2: Arthur / Old Man (Light Blue Shirt, Black Slacks)
    const oldManNPC = createHumanoidNPC({
      shirtColor: 0x93c5fd,
      pantsColor: 0x18181b,
      skinColor: 0xdfb195,
      hairColor: 0xcbd5e1,
      shoeColor: 0x78350f,
      collarColor: 0x60a5fa,
      hairStyle: "cropped",
      stubble: true,
    });
    oldManNPC.group.position.set(-6.8, 0, -2.4);
    scene.add(oldManNPC.group);

    // NPC 3: The Stranger (Green Striped Sweater + Gaunt Uncanny Face)
    const strangerNPC = createHumanoidNPC({
      shirtColor: 0x14532d,
      pantsColor: 0x1c1917,
      skinColor: 0xd6b49d,
      hairColor: 0x111827,
      shoeColor: 0x09090b,
      shirtTexture: strangerTex,
      faceTone: "gaunt",
      stubble: true,
      scale: 1.06,
    });
    const strangerFlashlight = new THREE.SpotLight(0xfef08a, 0, 15, Math.PI / 6, 0.5);
    strangerFlashlight.position.set(0.28, 1.35, 0.25);
    const sfTarget = new THREE.Object3D();
    sfTarget.position.set(0, 1.1, 4);
    strangerNPC.group.add(strangerFlashlight, sfTarget);
    strangerFlashlight.target = sfTarget;
    strangerNPC.group.position.set(0, 0, 14);
    strangerNPC.group.visible = false;
    scene.add(strangerNPC.group);

    // NPC 4: Diner Cook working at the back grill
    const cookNPC = createHumanoidNPC({
      shirtColor: 0xe5e7eb,
      pantsColor: 0x27272a,
      skinColor: 0xd6a688,
      hairColor: 0x18181b,
      shoeColor: 0x09090b,
      collarColor: 0xd4d4d8,
      hairStyle: "cropped",
    });
    cookNPC.group.position.set(-3.4, 0, -4.5);
    cookNPC.group.rotation.y = Math.PI;
    scene.add(cookNPC.group);

    // NPC 5: Trucker seated in red diner booth 1
    const truckerNPC = createHumanoidNPC({
      shirtColor: 0x166534,
      pantsColor: 0x1e293b,
      skinColor: 0xd9a88b,
      hairColor: 0x451a03,
      shoeColor: 0x451a03,
      collarColor: 0x15803d,
      stubble: true,
      seated: true,
    });
    truckerNPC.group.position.set(-4.35, -0.18, 2.08);
    truckerNPC.group.rotation.y = Math.PI;
    scene.add(truckerNPC.group);

    // NPC 6: Night Shopper browsing snack aisle
    const shopperNPC = createHumanoidNPC({
      shirtColor: 0x334155,
      pantsColor: 0x365314,
      skinColor: 0xe2b293,
      hairColor: 0x1c1917,
      shoeColor: 0x18181b,
      collarColor: 0x475569,
    });
    shopperNPC.group.position.set(1.0, 0, -1.2);
    shopperNPC.group.rotation.y = Math.PI / 2;
    scene.add(shopperNPC.group);

    // NPC 7: Older Woman Patron seated in diner booth 2
    const patronNPC = createHumanoidNPC({
      shirtColor: 0x312e81,
      vestColor: 0x1e293b,
      pantsColor: 0x18181b,
      skinColor: 0xe5c1a8,
      hairColor: 0xe2e8f0,
      shoeColor: 0x18181b,
      collarColor: 0x9d174d,
      hairStyle: "cropped",
      seated: true,
    });
    patronNPC.group.position.set(-4.35, -0.18, 4.38);
    patronNPC.group.rotation.y = Math.PI;
    scene.add(patronNPC.group);

    // NPC 8: Gas Station Attendant / Customer by front pumps
    const pumpNPC = createHumanoidNPC({
      shirtColor: 0x991b1b,
      pantsColor: 0x1e293b,
      skinColor: 0xd9a88b,
      hairColor: 0x291d18,
      shoeColor: 0x09090b,
      collarColor: 0x7f1d1d,
    });
    pumpNPC.group.position.set(2.2, 0, 7.4);
    pumpNPC.group.rotation.y = Math.PI;
    scene.add(pumpNPC.group);

    // Dedicated Jumpscare Apparition NPC + Red Strobe Light
    const apparitionNPC = createHumanoidNPC({
      shirtColor: 0x14532d,
      pantsColor: 0x09090b,
      skinColor: 0xcbd5e1,
      hairColor: 0x09090b,
      shoeColor: 0x09090b,
      shirtTexture: strangerTex,
      faceTone: "gaunt",
      stubble: true,
      scale: 1.1,
    });
    apparitionNPC.group.visible = false;
    scene.add(apparitionNPC.group);

    const jumpscareLight = new THREE.PointLight(0xef4444, 0, 8, 1.5);
    scene.add(jumpscareLight);

    // --- INPUT & POINTER LOCK ---
    const keys = new Set<string>();
    let yaw = Math.PI;
    let pitch = 0;
    let isDragging = false;
    let stepTimer = 0;
    let heartbeatTimer = 0;

    const onKeyDown = (e: KeyboardEvent) => {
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
        renderer.domElement.requestPointerLock?.();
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
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", onMouseMove);
    renderer.domElement.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("resize", onResize);

    let currentTarget: InteractTarget = null;
    let lastLabel: string | null = null;
    let lastTime = performance.now();
    let animId = 0;

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const tSec = now * 0.001;
      const p = propsRef.current;

      const isBlackout = (p.phase === "blackout" || p.phase === "caught") && !p.breakerRestored;
      ceilingLight1.intensity = isBlackout ? 0 : 22;
      ceilingLight2.intensity = isBlackout ? 0 : 18;
      breakroomLight.intensity = isBlackout ? 0 : 16;
      for (const panel of fixturePanels) {
        (panel.material as THREE.MeshBasicMaterial).color.setHex(
          isBlackout ? 0x18181b : 0xfef3c7
        );
      }
      for (const pLight of pendantLights) {
        pLight.intensity = isBlackout ? 0 : 14;
      }

      // Background ambient NPCs (visible during mundane & visitor)
      const showCrew = p.phase === "mundane" || p.phase === "visitor";
      cookNPC.group.visible = showCrew;
      truckerNPC.group.visible = showCrew;
      patronNPC.group.visible = showCrew;
      shopperNPC.group.visible = p.phase === "mundane";
      pumpNPC.group.visible = p.phase === "mundane";
      if (showCrew) {
        animateHumanoidNPC(cookNPC, tSec, "work");
        animateHumanoidNPC(truckerNPC, tSec, "sit");
        animateHumanoidNPC(patronNPC, tSec, "sit");
        animateHumanoidNPC(shopperNPC, tSec, "idle");
        animateHumanoidNPC(pumpNPC, tSec, "idle");
      }

      // Active Jumpscare Apparition & Strobe + Camera Shake
      if (p.activeJumpscare) {
        apparitionNPC.group.visible = true;
        const jsPos = p.activeJumpscare.apparitionPos;
        if (jsPos === "front_face") {
          const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
          apparitionNPC.group.position
            .copy(camera.position)
            .addScaledVector(fwd, 0.95);
          apparitionNPC.group.position.y = 0;
        } else if (jsPos === "window") {
          apparitionNPC.group.position.set(0.3, 0, 5.75);
        } else if (jsPos === "hallway_door") {
          apparitionNPC.group.position.set(-10.8, 0, 0.8);
        } else if (jsPos === "back_door") {
          apparitionNPC.group.position.set(-8.8, 0, -4.6);
        } else {
          apparitionNPC.group.position.set(-4.35, 0, 1.8);
        }
        apparitionNPC.group.lookAt(camera.position.x, 0, camera.position.z);
        truckerNPC.headGroup.lookAt(camera.position.x, 1.7, camera.position.z);
        jumpscareLight.position.set(
          camera.position.x,
          2.0,
          camera.position.z
        );
        jumpscareLight.intensity = Math.floor(now / 65) % 2 === 0 ? 32 : 4;
      } else {
        apparitionNPC.group.visible = false;
        jumpscareLight.intensity = 0;
      }
      canopyLight.intensity = isBlackout ? 0.6 : 18;
      emergencyLight.intensity = isBlackout ? 2.4 : 0.4;
      flashlight.intensity = p.flashlightOn ? 24 : 0;
      (breakerLed.material as THREE.MeshBasicMaterial).color.setHex(
        p.breakerRestored ? 0x22c55e : 0xef4444
      );

      spareKey.visible = !p.hasSpareKey;

      const targetRot = p.fridgeOpen ? -1.15 : 0;
      fridgeDoorPivot.rotation.y += (targetRot - fridgeDoorPivot.rotation.y) * 0.14;
      fridgeLight.intensity = p.fridgeOpen ? (isBlackout ? 10 : 14) : 0;

      carGroup.visible = p.phase !== "mundane";

      // NPC 1: Maya behavior
      if (p.phase === "mundane" && !p.talkedToMaya) {
        mayaNPC.group.visible = true;
        mayaNPC.group.lookAt(camera.position.x, 0, camera.position.z);
        animateHumanoidNPC(mayaNPC, tSec, "idle");
      } else if (p.phase === "mundane" && p.talkedToMaya && mayaNPC.group.position.z < 10) {
        mayaNPC.group.position.z += 1.6 * dt;
        mayaNPC.group.lookAt(mayaNPC.group.position.x, 0, 12);
        animateHumanoidNPC(mayaNPC, tSec, "walk");
      } else {
        mayaNPC.group.visible = false;
      }

      // NPC 2: Old Man (Arthur) behavior
      if ((p.phase === "mundane" || p.phase === "visitor") && !p.talkedToOldMan) {
        oldManNPC.group.visible = true;
        oldManNPC.group.lookAt(camera.position.x, 0, camera.position.z);
        animateHumanoidNPC(oldManNPC, tSec, "idle");
      } else if (p.talkedToOldMan && p.phase === "mundane" && oldManNPC.group.position.z < 10) {
        oldManNPC.group.position.x += (0 - oldManNPC.group.position.x) * 0.02;
        oldManNPC.group.position.z += 1.4 * dt;
        oldManNPC.group.lookAt(0, 0, 12);
        animateHumanoidNPC(oldManNPC, tSec, "walk");
      } else {
        oldManNPC.group.visible = false;
      }

      // NPC 3: Stranger behavior
      if (p.phase === "visitor") {
        strangerNPC.group.visible = true;
        const moving = strangerNPC.group.position.distanceTo(new THREE.Vector3(-1.8, 0, -1.7)) > 0.2;
        strangerNPC.group.position.lerp(new THREE.Vector3(-1.8, 0, -1.7), 0.05);
        strangerNPC.group.lookAt(camera.position.x, 0, camera.position.z);
        strangerFlashlight.intensity = 0;
        animateHumanoidNPC(strangerNPC, tSec, moving ? "walk" : "idle");
      } else if (p.phase === "blackout") {
        strangerNPC.group.visible = true;
        const sweepX = Math.sin(tSec * 0.75) * 3.2;
        const sweepZ = p.called911 ? 3.0 : 6.0;
        strangerNPC.group.position.lerp(new THREE.Vector3(sweepX, 0, sweepZ), 0.04);
        strangerNPC.group.lookAt(0, 0, -2);
        strangerFlashlight.intensity = 18;
        animateHumanoidNPC(strangerNPC, tSec, "walk");
      } else {
        strangerNPC.group.visible = false;
      }

      // Police sirens
      if ((p.phase === "blackout" && p.called911 && p.blackoutRemaining < 7) || p.phase === "survived") {
        const flash = Math.floor(now / 180) % 2 === 0;
        policeLight.color.setHex(flash ? 0x3b82f6 : 0xef4444);
        policeLight.intensity = 28;
      } else {
        policeLight.intensity = 0;
      }

      // Player Movement
      let isMoving = false;
      let isSprinting = false;
      if (!p.paused && p.phase !== "title" && p.phase !== "survived" && p.phase !== "caught") {
        const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const move = new THREE.Vector3();

        if (keys.has("KeyW") || keys.has("ArrowUp")) move.add(forward);
        if (keys.has("KeyS") || keys.has("ArrowDown")) move.sub(forward);
        if (keys.has("KeyD") || keys.has("ArrowRight")) move.add(right);
        if (keys.has("KeyA") || keys.has("ArrowLeft")) move.sub(right);

        if (move.lengthSq() > 0) {
          isMoving = true;
          isSprinting = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && !p.crouching;
          const speed = p.crouching ? 1.85 : isSprinting ? 4.8 : 3.0;
          move.normalize().multiplyScalar(speed * dt);

          const nextX = camera.position.x + move.x;
          if (!isBlocked(nextX, camera.position.z)) camera.position.x = nextX;
          const nextZ = camera.position.z + move.z;
          if (!isBlocked(camera.position.x, nextZ)) camera.position.z = nextZ;

          stepTimer += dt * (isSprinting ? 2.6 : p.crouching ? 1.0 : 1.7);
          if (stepTimer > 0.65) {
            stepTimer = 0;
            soundEngine.playFootstep(p.crouching);
          }
        }
      }

      const baseHeight = p.crouching ? 0.92 : 1.65;
      const bob = isMoving ? Math.sin(now * (isSprinting ? 0.015 : 0.01)) * 0.035 : 0;
      camera.position.y += (baseHeight + bob - camera.position.y) * 0.18;

      const shakeX = p.activeJumpscare ? (Math.sin(now * 0.09) * 0.035) : 0;
      const shakeY = p.activeJumpscare ? (Math.cos(now * 0.11) * 0.035) : 0;
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw + shakeX;
      camera.rotation.x = pitch + shakeY;
      playerShadowBody.position.set(camera.position.x, 0.85, camera.position.z);

      // Zone-based Jumpscare triggers
      if (p.phase !== "title" && p.phase !== "survived" && p.phase !== "caught") {
        if (camera.position.x < -6.2) {
          p.onZoneEvent("enter_hallway");
        }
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

      // Proximity interact target check
      const pos = camera.position;
      let nextTarget: InteractTarget = null;
      let nextLabel: string | null = null;

      if (mayaNPC.group.visible && !p.talkedToMaya && pos.distanceTo(mayaNPC.group.position) < 2.6) {
        nextTarget = "maya";
        nextLabel = "[E] Talk to Maya";
      } else if (oldManNPC.group.visible && !p.talkedToOldMan && pos.distanceTo(oldManNPC.group.position) < 2.6) {
        nextTarget = "oldman";
        nextLabel = "[E] Talk to Arthur (Traveler)";
      } else if (p.phase === "visitor" && strangerNPC.group.visible && pos.distanceTo(strangerNPC.group.position) < 2.8) {
        nextTarget = "stranger";
        nextLabel = "[E] Talk to Stranger";
      } else if (!p.hasSpareKey && pos.distanceTo(new THREE.Vector3(-8.6, 1.0, -1.0)) < 2.2) {
        nextTarget = "spare_key";
        nextLabel = "[E] Pick up Back Exit Spare Key";
      } else if (p.phase === "blackout" && !p.breakerRestored && pos.distanceTo(new THREE.Vector3(-6.2, 1.4, -4.4)) < 2.2) {
        nextTarget = "breaker";
        nextLabel = p.frontDoorLocked
          ? "[E] Flip Breaker & Trigger Store Alarm!"
          : "Lock Front Door First before flipping Breaker";
      } else if (pos.distanceTo(new THREE.Vector3(4.5, 1.2, -2.5)) < 2.3) {
        nextTarget = "fridge";
        nextLabel = p.fridgeOpen ? "[E] Close & Finish Fridge" : "[E] Open & Restock Fridge";
      } else if (pos.distanceTo(new THREE.Vector3(-2.0, 1.3, -3.1)) < 2.1) {
        nextTarget = "register";
        nextLabel = "[E] Check POS Register";
      } else if (pos.distanceTo(new THREE.Vector3(-8.8, 1.2, -5.2)) < 2.3) {
        nextTarget = "back_door";
        if (p.phase === "blackout" && p.hasSpareKey) {
          nextLabel = "[E] Unlock Back Exit with Spare Key & ESCAPE!";
        } else {
          nextLabel = p.backDoorLocked ? "Back Exit Locked" : "[E] Lock Breakroom Back Exit";
        }
      } else if (pos.distanceTo(new THREE.Vector3(0, 1.4, 4.4)) < 2.4) {
        nextTarget = "front_door";
        nextLabel = p.frontDoorLocked ? "Front Door Locked" : "[E] Lock Front Glass Door";
      }

      if (nextTarget !== currentTarget || nextLabel !== lastLabel) {
        currentTarget = nextTarget;
        lastLabel = nextLabel;
        p.onTargetChange(nextTarget, nextLabel);
      }

      p.onMotionSample({
        isMoving,
        isSprinting,
        isHidden: checkIsHidden(pos.x, pos.z),
      });

      renderer.render(scene, camera);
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
