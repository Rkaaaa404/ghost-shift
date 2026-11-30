import * as THREE from "three";
import { createRoundedBoxGeometry } from "./propsBuilder";

export interface FactoryRig {
  group: THREE.Group;
  slats: THREE.Mesh[];
  jammedCrate: THREE.Group;
  motorCoilMat: THREE.MeshStandardMaterial;
  motorLight: THREE.PointLight;
  scadaScreenMat: THREE.MeshBasicMaterial;
  overrideLedMat: THREE.MeshBasicMaterial;
  factoryLights: THREE.PointLight[];
  torqueBeacon: THREE.MeshBasicMaterial;
  update: (timeSec: number, dt: number, opts: {
    conveyorRunning: boolean;
    motorHot: boolean;
    blackout: boolean;
    breakerRestored: boolean;
    scadaSolved: boolean;
  }) => void;
}

function createScadaScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  if (ctx) {
    ctx.fillStyle = "#06120c";
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = "#166534";
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, 244, 180);
    ctx.fillStyle = "#86efac";
    ctx.font = "bold 14px monospace";
    ctx.fillText("GHOST SHIFT // PLC LINE 3", 14, 28);
    ctx.fillStyle = "#ffbf5e";
    ctx.font = "12px monospace";
    ctx.fillText("FC03 40001-40005 ACTIVE", 14, 50);
    ctx.fillStyle = "#f87171";
    ctx.fillText("02:00:05 MOTOR OVERTEMP TRIP", 14, 72);
    ctx.fillStyle = "#6ad8ff";
    ctx.fillText("40003 BELT: 1101 RPM @ 01:56:11", 14, 96);
    ctx.fillText("40004 TORQUE_WARN: UNACKED", 14, 114);
    ctx.fillStyle = "#fde047";
    ctx.fillText("PRESS [E] TO REPLAY & DIAGNOSE", 14, 152);
  }
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the connected Mile 47 Cold-Chain Factory Shed (Line 3) west of the breakroom
 * (x = -23.2 .. -11.8), integrating the Ghost Shift industrial floor directly into the store.
 */
export function buildFactoryLine3Wing(
  scene: THREE.Scene,
  wallMat: THREE.Material,
  ceilingMat: THREE.Material
): FactoryRig {
  const group = new THREE.Group();

  const concreteFloorMat = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.92,
    metalness: 0.08,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3f4652,
    roughness: 0.55,
    metalness: 0.65,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x181b20,
    roughness: 0.68,
    metalness: 0.45,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.6,
  });

  // Floor & Ceiling (x = -23.3 .. -11.7, z = -5.8 .. +5.1)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 11.4), concreteFloorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(-17.5, 0.005, -0.35);
  floor.receiveShadow = true;

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 11.4), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(-17.5, 3.6, -0.35);
  group.add(floor, ceiling);

  // Exterior factory perimeter walls
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 11.5), wallMat);
  westWall.position.set(-23.25, 1.8, -0.2);
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.6, 0.3), wallMat);
  northWall.position.set(-17.5, 1.8, -5.8);
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.6, 0.3), wallMat);
  southWall.position.set(-17.5, 1.8, 5.1);
  group.add(westWall, northWall, southWall);

  // Steel doorway frame connecting Breakroom (x = -11.8) into Factory Shed
  const doorJambN = new THREE.Mesh(new THREE.BoxGeometry(0.38, 2.65, 0.16), steelMat);
  doorJambN.position.set(-11.8, 1.325, -1.58);
  const doorJambS = doorJambN.clone();
  doorJambS.position.z = 0.38;
  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 2.12), hazardYellowMat);
  doorHeader.position.set(-11.8, 2.62, -0.6);
  group.add(doorJambN, doorJambS, doorHeader);

  // Overhead industrial I-beams & sodium lights
  const factoryLights: THREE.PointLight[] = [];
  for (const [lx, lz] of [
    [-14.8, -2.5],
    [-19.8, -2.5],
    [-17.5, 2.6],
  ] as Array<[number, number]>) {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.24, 8), darkIronMat);
    hood.position.set(lx, 3.32, lz);
    const pt = new THREE.PointLight(0xfde68a, 9, 13, 1.7);
    pt.position.set(lx, 3.05, lz);
    group.add(hood, pt);
    factoryLights.push(pt);
  }

  // --- LINE 3 CONVEYOR BELT (Ghost Shift center-piece) ---
  const beltBed = new THREE.Mesh(
    createRoundedBoxGeometry(1.35, 0.24, 6.2, 0.03),
    steelMat
  );
  beltBed.position.set(-17.4, 0.78, -0.9);
  beltBed.castShadow = true;
  beltBed.receiveShadow = true;
  group.add(beltBed);

  for (const lz of [-3.6, -1.8, 0.0, 1.8]) {
    for (const lx of [-17.95, -16.85]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.72, 8), darkIronMat);
      leg.position.set(lx, 0.36, lz);
      group.add(leg);
    }
  }

  const slats: THREE.Mesh[] = [];
  const slatMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.88 });
  for (let i = 0; i < 16; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.22), slatMat);
    slat.position.set(-17.4, 0.92, -3.7 + i * 0.38);
    slat.receiveShadow = true;
    group.add(slat);
    slats.push(slat);
  }

  // Guide rail + jammed crate near guide rail (01:56:10 root cause!)
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 6.1), hazardYellowMat);
  rail.position.set(-16.72, 0.98, -0.9);
  group.add(rail);

  const jammedCrate = new THREE.Group();
  const crateMesh = new THREE.Mesh(
    createRoundedBoxGeometry(0.55, 0.42, 0.48, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
  );
  crateMesh.rotation.y = 0.38;
  crateMesh.castShadow = true;
  const wedgeBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.09, 0.62),
    steelMat
  );
  wedgeBar.rotation.set(0.1, -0.42, 0.2);
  wedgeBar.position.set(0.18, -0.1, 0.1);
  jammedCrate.add(crateMesh, wedgeBar);
  jammedCrate.position.set(-17.18, 1.12, -0.45);
  group.add(jammedCrate);

  // Drive Motor & Stator housing at z = -4.35
  const motorBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.95, 14),
    steelMat
  );
  motorBody.rotation.x = Math.PI / 2;
  motorBody.position.set(-17.4, 0.85, -4.45);
  motorBody.castShadow = true;
  const motorCoilMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xdc2626,
    emissiveIntensity: 0.65,
    roughness: 0.4,
  });
  const motorCoil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.22, 14),
    motorCoilMat
  );
  motorCoil.rotation.x = Math.PI / 2;
  motorCoil.position.set(-17.4, 0.85, -4.2);
  const motorBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 1.1), darkIronMat);
  motorBase.position.set(-17.4, 0.225, -4.45);
  const motorLight = new THREE.PointLight(0xef4444, 2.2, 4.5, 1.8);
  motorLight.position.set(-17.4, 1.35, -4.2);
  group.add(motorBody, motorCoil, motorBase, motorLight);

  // Torque warning strobe beacon above Line 3
  const torqueBeacon = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const beaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.22, 10), torqueBeacon);
  beaconMesh.position.set(-16.75, 1.48, -3.9);
  const beaconPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 8), darkIronMat);
  beaconPost.position.set(-16.75, 1.1, -3.9);
  group.add(beaconPost, beaconMesh);

  // --- SCADA / PLC WIRE-TAP TERMINAL DESK (-14.0, 0, -4.4) ---
  const desk = new THREE.Mesh(createRoundedBoxGeometry(1.5, 0.86, 0.85, 0.03), steelMat);
  desk.position.set(-14.0, 0.43, -4.4);
  desk.castShadow = true;
  const plcCab = new THREE.Mesh(createRoundedBoxGeometry(0.9, 1.65, 0.65, 0.03), darkIronMat);
  plcCab.position.set(-12.95, 0.825, -4.85);
  const scadaCasing = new THREE.Mesh(createRoundedBoxGeometry(0.76, 0.56, 0.42, 0.025), darkIronMat);
  scadaCasing.position.set(-14.0, 1.16, -4.5);
  const scadaScreenMat = new THREE.MeshBasicMaterial({ map: createScadaScreenTexture() });
  const scadaScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.44), scadaScreenMat);
  scadaScreen.position.set(-14.0, 1.16, -4.28);
  group.add(desk, plcCab, scadaCasing, scadaScreen);

  // --- FACTORY FLOODLIGHT OVERRIDE BREAKER PANEL (-15.8, 1.5, -5.58) ---
  const overrideBox = new THREE.Mesh(createRoundedBoxGeometry(0.68, 0.9, 0.2, 0.02), darkIronMat);
  overrideBox.position.set(-15.8, 1.5, -5.56);
  const overrideHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.14), hazardYellowMat);
  overrideHandle.position.set(-15.8, 1.42, -5.42);
  const overrideLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const overrideLed = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), overrideLedMat);
  overrideLed.position.set(-15.62, 1.78, -5.45);
  group.add(overrideBox, overrideHandle, overrideLed);

  // --- REAR LOADING GATE / PINE ESCAPE (-23.0, 0, 2.8) ---
  const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 2.2), hazardYellowMat);
  gateFrame.position.set(-23.02, 1.325, 2.8);
  const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 1.95), steelMat);
  gateDoor.position.set(-22.98, 1.225, 2.8);
  const padlock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.16), hazardYellowMat);
  padlock.position.set(-22.86, 1.08, 2.15);
  const loadingSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.26, 0.9),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  loadingSign.position.set(-22.95, 2.82, 2.8);
  group.add(gateFrame, gateDoor, padlock, loadingSign);

  // Night Foreman Desk & Pallet stacks for rich industrial detail
  const foremanDesk = new THREE.Mesh(createRoundedBoxGeometry(1.4, 0.78, 0.78, 0.03), steelMat);
  foremanDesk.position.set(-14.2, 0.39, 3.6);
  const palletMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  for (const [px, pz] of [
    [-20.8, -4.4],
    [-21.2, -1.6],
    [-20.6, 4.1],
  ] as Array<[number, number]>) {
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.55, 1.1), palletMat);
    pallet.position.set(px, 0.275, pz);
    pallet.castShadow = true;
    const boxTop = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.8), palletMat);
    boxTop.position.set(px + 0.05, 0.81, pz - 0.05);
    group.add(pallet, boxTop);
  }
  group.add(foremanDesk);

  scene.add(group);

  let slatOffset = 0;
  return {
    group,
    slats,
    jammedCrate,
    motorCoilMat,
    motorLight,
    scadaScreenMat,
    overrideLedMat,
    factoryLights,
    torqueBeacon,
    update: (timeSec, dt, opts) => {
      if (opts.conveyorRunning) {
        slatOffset = (slatOffset + dt * 1.45) % 0.38;
        for (let i = 0; i < slats.length; i++) {
          slats[i].position.z = -3.7 + i * 0.38 - slatOffset;
        }
        jammedCrate.visible = false;
      } else {
        jammedCrate.visible = true;
      }

      motorCoilMat.emissiveIntensity = opts.motorHot ? 0.8 + Math.sin(timeSec * 5) * 0.35 : 0.12;
      motorLight.intensity = opts.motorHot ? 2.6 + Math.sin(timeSec * 6) * 0.8 : 0.2;
      torqueBeacon.color.setHex(
        Math.floor(timeSec * 3) % 2 === 0 && !opts.scadaSolved ? 0xf59e0b : 0x451a03
      );
      overrideLedMat.color.setHex(opts.scadaSolved ? 0x22c55e : 0xef4444);

      const isDark = opts.blackout && !opts.breakerRestored;
      for (let i = 0; i < factoryLights.length; i++) {
        factoryLights[i].intensity = isDark
          ? 0.25
          : opts.breakerRestored
          ? 16
          : 8.5 + (Math.sin(timeSec * 12 + i) > 0.92 ? -3.5 : 0);
      }
    },
  };
}
