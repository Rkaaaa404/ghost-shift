import * as THREE from "three";
import {
  CHASE_CORRIDOR_CENTER_X,
  CHASE_CORRIDOR_HALF_W,
  CHASE_CORRIDOR_LENGTH,
  type ChaseObstacleSpec,
} from "../sim/gameState";
import { loadRiggedFirstPersonArms, type RiggedFirstPersonArms } from "./gltfLoader";
import { createRoundedBoxGeometry } from "./propsBuilder";

export interface ActiveChaseObstacle {
  mesh: THREE.Group;
  x: number;
  z: number;
  y: number;
  vy: number;
  halfW: number;
  halfD: number;
  landed: boolean;
  targetRotX: number;
  targetRotZ: number;
}

export interface ChaseCorridorRig {
  group: THREE.Group;
  lights: THREE.PointLight[];
  chaser: THREE.Group;
  exitPoliceLight: THREE.PointLight;
}

/**
 * Builds the 68m Long Way horror corridor wing centered at x = CHASE_CORRIDOR_CENTER_X (-30),
 * lined with receding wooden/metal doors, ceiling beams, exit beacon & jumpsuit chaser.
 */
export function buildChaseCorridor(
  scene: THREE.Scene,
  floorMat: THREE.Material,
  ceilingMat: THREE.Material,
  wallMat: THREE.Material
): ChaseCorridorRig {
  const cx = CHASE_CORRIDOR_CENTER_X;
  const len = CHASE_CORRIDOR_LENGTH;
  const halfW = CHASE_CORRIDOR_HALF_W;
  const h = 3.5;

  const group = new THREE.Group();

  let corridorFloorMat = floorMat;
  if (floorMat instanceof THREE.MeshStandardMaterial && floorMat.map) {
    const chaseFloorTex = floorMat.map.clone();
    chaseFloorTex.wrapS = THREE.RepeatWrapping;
    chaseFloorTex.wrapT = THREE.RepeatWrapping;
    chaseFloorTex.repeat.set(1.5, 18);
    chaseFloorTex.magFilter = THREE.NearestFilter;
    chaseFloorTex.needsUpdate = true;
    corridorFloorMat = new THREE.MeshStandardMaterial({
      map: chaseFloorTex,
      roughness: 0.84,
    });
  }

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2 + 0.4, len + 8), corridorFloorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0, -len / 2 + 2);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2 + 0.4, len + 8), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(cx, h, -len / 2 + 2);
  group.add(ceiling);

  const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, len + 8), wallMat);
  wallL.position.set(cx - halfW - 0.14, h / 2, -len / 2 + 2);
  const wallR = wallL.clone();
  wallR.position.x = cx + halfW + 0.14;
  const startWall = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.6, h, 0.3), wallMat);
  startWall.position.set(cx, h / 2, 4.0);
  const endWall = startWall.clone();
  endWall.position.z = -len - 1.5;
  group.add(wallL, wallR, startWall, endWall);

  // Receding doors + doorway frames + ceiling lintel beams every 4.8m
  const doorWoodMat = new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.78 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.85 });
  const knobMat = new THREE.MeshStandardMaterial({ color: 0xa1a1aa, metalness: 0.6, roughness: 0.35 });

  for (let z = -2; z >= -len + 4; z -= 4.8) {
    // Ceiling transverse frame / doorway arch like the monochrome hallway reference
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.28, 0.24), frameMat);
    topBeam.position.set(cx, h - 0.14, z);
    const pilL = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.22), frameMat);
    pilL.position.set(cx - halfW + 0.09, h / 2, z);
    const pilR = pilL.clone();
    pilR.position.x = cx + halfW - 0.09;
    group.add(topBeam, pilL, pilR);

    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 1.15), doorWoodMat);
      door.position.set(cx + side * (halfW - 0.03), 1.18, z - 2.2);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.48, 1.3), frameMat);
      trim.position.set(cx + side * (halfW - 0.01), 1.24, z - 2.2);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), knobMat);
      knob.position.set(cx + side * (halfW - 0.11), 1.05, z - 1.78);
      group.add(trim, door, knob);
    }
  }

  // Flickering overhead hallway bulbs
  const lights: THREE.PointLight[] = [];
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xe4e4e7 });
  for (let z = -4; z >= -len + 6; z -= 11) {
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.25), bulbMat);
    bulb.position.set(cx, h - 0.05, z);
    group.add(bulb);
    const pt = new THREE.PointLight(0xd4d4d8, 7.2, 16.5, 1.8);
    pt.position.set(cx, h - 0.28, z);
    group.add(pt);
    lights.push(pt);
  }

  // Far end glowing EXIT doorway & police siren beacon at z = -66
  const exitDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.5, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x052e16, roughness: 0.6 })
  );
  exitDoor.position.set(cx, 1.25, -len + 2.2);
  const exitSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.24, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  exitSign.position.set(cx, 2.75, -len + 2.35);
  const exitPoliceLight = new THREE.PointLight(0x3b82f6, 18, 22, 1.4);
  exitPoliceLight.position.set(cx, 2.2, -len + 4.0);
  group.add(exitDoor, exitSign, exitPoliceLight);

  // Real 3D horror chaser mount point (populated with rigged readyplayer.glb horrorEntity in WorldCanvas)
  const chaser = new THREE.Group();
  const chaserGlow = new THREE.PointLight(0xef4444, 4.2, 7.5, 1.5);
  chaserGlow.position.set(0, 1.65, 0.45);
  chaser.add(chaserGlow);
  chaser.position.set(cx, 0, 14);
  group.add(chaser);

  scene.add(group);
  return { group, lights, chaser, exitPoliceLight };
}

export interface FirstPersonHandsRig {
  root: THREE.Group;
  update: (
    timeMs: number,
    isMoving: boolean,
    isSprinting: boolean,
    exhausted: boolean,
    showLeftArm: boolean,
    opts?: { externalSway?: boolean }
  ) => void;
}

/**
 * Loads real sculpted, bone-rigged 3D first-person arms & articulated hands from readyplayer.glb
 * mounted to the player camera (zero primitive cylinder/box/capsule hands).
 */
export function buildFirstPersonChaseHands(): FirstPersonHandsRig {
  const root = new THREE.Group();
  let rigged: RiggedFirstPersonArms | null = null;

  loadRiggedFirstPersonArms((loaded) => {
    rigged = loaded;
    root.add(loaded.root);
  });

  return {
    root,
    update: (timeMs, isMoving, isSprinting, exhausted, showLeftArm, opts) => {
      rigged?.updateMotion(timeMs, isMoving, isSprinting, exhausted, showLeftArm, opts);
    },
  };
}

/** Builds a detailed multi-part 3D falling furniture obstacle matching ChaseObstacleSpec. */
export function createChaseFurnitureMesh(spec: ChaseObstacleSpec): THREE.Group {
  const g = new THREE.Group();
  const w = spec.halfW * 2;
  const d = spec.halfD * 2;

  if (spec.kind === "cabinet" || spec.kind === "locker") {
    const color = spec.kind === "cabinet" ? 0x334155 : 0x475569;
    const body = new THREE.Mesh(
      createRoundedBoxGeometry(w, 1.45, d, 0.05),
      new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.25 })
    );
    body.position.y = 0.72;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.85, 1.2, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
    );
    door.position.set(0, 0.72, d * 0.51);
    const vent = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.55, 0.14, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x09090b })
    );
    vent.position.set(0, 1.15, d * 0.52);
    g.add(body, door, vent);
  } else if (spec.kind === "table") {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b3e23, roughness: 0.85 });
    const top = new THREE.Mesh(createRoundedBoxGeometry(w, 0.12, d, 0.03), wood);
    top.position.y = 0.82;
    for (const lx of [-w * 0.42, w * 0.42]) {
      for (const lz of [-d * 0.38, d * 0.38]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), wood);
        leg.position.set(lx, 0.4, lz);
        g.add(leg);
      }
    }
    const crate = new THREE.Mesh(
      createRoundedBoxGeometry(0.55, 0.45, 0.55, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 })
    );
    crate.position.set(0.12, 1.1, 0);
    g.add(top, crate);
  } else {
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.9 });
    const bot = new THREE.Mesh(createRoundedBoxGeometry(w, 0.85, d, 0.04), crateMat);
    bot.position.y = 0.43;
    const top = new THREE.Mesh(
      createRoundedBoxGeometry(w * 0.65, 0.65, d * 0.7, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.88 })
    );
    top.position.set(-0.1, 1.15, 0);
    top.rotation.y = 0.25;
    g.add(bot, top);
  }
  return g;
}

/** Checks AABB corridor wall + fallen furniture collision for crisp lane weaving. */
export function isChaseBlocked(
  x: number,
  z: number,
  obstacles: ActiveChaseObstacle[]
): boolean {
  const minX = CHASE_CORRIDOR_CENTER_X - CHASE_CORRIDOR_HALF_W + 0.36;
  const maxX = CHASE_CORRIDOR_CENTER_X + CHASE_CORRIDOR_HALF_W - 0.36;
  if (x < minX || x > maxX || z > 2.2 || z < -CHASE_CORRIDOR_LENGTH + 2.0) {
    return true;
  }
  const pr = 0.32;
  for (const obs of obstacles) {
    if (obs.y > 1.55) continue; // still high overhead before crashing down
    if (
      x + pr > obs.x - obs.halfW &&
      x - pr < obs.x + obs.halfW &&
      z + pr > obs.z - obs.halfD &&
      z - pr < obs.z + obs.halfD
    ) {
      return true;
    }
  }
  return false;
}
