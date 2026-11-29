import * as THREE from "three";

/**
 * Modular 3D prop builders to make every room feel dense, grounded, and lived-in
 * like Fears to Fathom (fluorescent panels, baseboards, cluttered counters,
 * stocked fridges, breakroom cabinets, hallway chairs, restroom sinks & cones).
 */

export function addCeilingFixture(
  scene: THREE.Scene,
  x: number,
  z: number,
  color = 0xfef3c7
): THREE.Mesh {
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.06, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.6 })
  );
  frame.position.set(x, 3.56, z);

  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.26, 0.56),
    new THREE.MeshBasicMaterial({ color })
  );
  panel.rotation.x = Math.PI / 2;
  panel.position.set(x, 3.52, z);
  scene.add(frame, panel);
  return panel;
}

export function addExitSign(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number,
  rotY = 0
): void {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.2, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xdc2626 })
  );
  box.position.set(x, y, z);
  box.rotation.y = rotY;
  scene.add(box);
}

export function addWetFloorSign(
  scene: THREE.Scene,
  x: number,
  z: number,
  rotY = 0.3
): void {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const front = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.03), mat);
  front.rotation.x = -0.22;
  front.position.set(0, 0.3, 0.07);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.03), mat);
  back.rotation.x = 0.22;
  back.position.set(0, 0.3, -0.07);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x18181b })
  );
  label.position.set(0, 0.36, 0.088);
  label.rotation.x = -0.22;
  group.add(front, back, label);
  group.position.set(x, 0, z);
  group.rotation.y = rotY;
  scene.add(group);
}

export function addTrashBin(scene: THREE.Scene, x: number, z: number): void {
  const bin = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.68, 0.36),
    new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.8 })
  );
  bin.position.set(x, 0.34, z);
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.06, 0.39),
    new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.4 })
  );
  rim.position.set(x, 0.67, z);
  scene.add(bin, rim);
}

export function addCounterClutter(scene: THREE.Scene): void {
  // Retro beige keyboard on counter
  const keyboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.035, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.7 })
  );
  keyboard.position.set(-2.75, 1.07, -3.0);
  keyboard.rotation.y = 0.1;

  // Orange snack bag + stacked boxes
  const chipBag = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.09, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 })
  );
  chipBag.position.set(-1.35, 1.1, -2.85);
  chipBag.rotation.y = -0.3;

  // Green spray cleaner bottle
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, 0.26, 8),
    new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.35 })
  );
  bottle.position.set(-0.95, 1.18, -3.2);
  const nozzle = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.05, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  nozzle.position.set(-0.94, 1.33, -3.2);

  // Stacked candy/cigarette cartons
  const cartonMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 });
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.16), cartonMat);
    c.position.set(-1.05, 1.08 + i * 0.062, -2.75);
    c.rotation.y = i * 0.08;
    scene.add(c);
  }

  // Cardboard boxes under/near counter
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const box1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.5), boxMat);
  box1.position.set(-4.7, 0.24, -4.9);
  const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.45), boxMat);
  box2.position.set(-4.6, 0.68, -4.85);
  box2.rotation.y = 0.25;

  scene.add(keyboard, chipBag, bottle, nozzle, box1, box2);
}

export function addStockedDrinkFridgeContent(scene: THREE.Scene): void {
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.5 });
  const canColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x7c3aed];

  for (let row = 0; row < 4; row++) {
    const y = 0.45 + row * 0.45;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 2.7), shelfMat);
    shelf.position.set(5.05, y, -3.0);
    scene.add(shelf);

    for (let col = 0; col < 7; col++) {
      const z = -4.1 + col * 0.36;
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.18, 6),
        new THREE.MeshStandardMaterial({
          color: canColors[(row + col) % canColors.length],
          roughness: 0.35,
        })
      );
      can.position.set(4.88, y + 0.11, z);
      scene.add(can);
    }
  }
}

export function addBreakroomFurniture(
  scene: THREE.Scene,
  woodMat: THREE.Material
): void {
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.55 });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.75 });

  // Breakroom Kitchenette Cabinets along left/back wall
  const lowerCab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.65), cabinetMat);
  lowerCab.position.set(-9.4, 0.45, -5.3);
  const upperCab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 0.45), cabinetMat);
  upperCab.position.set(-9.4, 2.25, -5.4);
  const microwave = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.34, 0.4),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.4 })
  );
  microwave.position.set(-8.6, 1.07, -5.3);
  const coffeeMaker = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.38, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 })
  );
  coffeeMaker.position.set(-9.6, 1.09, -5.3);

  // Tall olive-green breakroom fridge
  const brFridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 2.05, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x4d6b57, roughness: 0.6 })
  );
  brFridge.position.set(-11.2, 1.025, -5.0);

  // Wall Clock
  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.5 })
  );
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(-7.6, 2.3, -5.62);

  // 2 Chairs around breakroom table
  for (const [cx, cz, rot] of [
    [-8.8, -1.95, 0],
    [-7.85, -1.1, -Math.PI / 2],
  ] as const) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.46), woodMat);
    seat.position.set(cx, 0.46, cz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.05), woodMat);
    back.position.set(cx, 0.72, cz - 0.21);
    back.rotation.y = rot;
    scene.add(seat, back);
  }

  // Tall 4-drawer Filing Cabinets + warm desk lamp
  const filing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.6, 0.65), metalMat);
  filing.position.set(-11.2, 0.8, -1.6);
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 0.26, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lampShade.position.set(-11.2, 1.85, -1.6);

  // Hallway Waiting Chairs (back-to-back row)
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const cz = 0.6 + i * 0.75;
    const cL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), chairMat);
    cL.position.set(-8.6, 0.35, cz);
    const cR = cL.clone();
    cR.position.x = -8.1;
    scene.add(cL, cR);
  }

  // Restroom Sinks + Mirrors on hallway wall
  const porcMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.25 });
  for (const sz of [1.1, 2.5]) {
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.55), porcMat);
    sink.position.set(-11.4, 0.88, sz);
    const mirror = new THREE.Mesh(
      new THREE.PlaneGeometry(0.05, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 })
    );
    mirror.position.set(-11.63, 1.55, sz);
    scene.add(sink, mirror);
  }

  scene.add(
    lowerCab,
    upperCab,
    microwave,
    coffeeMaker,
    brFridge,
    clockFace,
    filing,
    lampShade
  );
}

export function createCheckeredFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#cfc6b4";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#1c1917";
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 6);
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

export function addPendantLamp(
  scene: THREE.Scene,
  x: number,
  z: number
): THREE.PointLight {
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.9, 6),
    new THREE.MeshBasicMaterial({ color: 0x18181b })
  );
  cord.position.set(x, 3.15, z);

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.18, 12, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      side: THREE.DoubleSide,
      roughness: 0.4,
    })
  );
  shade.position.set(x, 2.7, z);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  bulb.position.set(x, 2.64, z);

  const light = new THREE.PointLight(0xfde68a, 14, 11, 1.7);
  light.position.set(x, 2.55, z);
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);

  scene.add(cord, shade, bulb, light);
  return light;
}

export function addDinerBooth(
  scene: THREE.Scene,
  x: number,
  z: number,
  woodMat: THREE.Material
): void {
  const vinylMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.35 });

  // Two opposing red vinyl benches
  for (const dz of [-0.72, 0.72]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.52), vinylMat);
    seat.position.set(x, 0.21, z + dz);
    seat.castShadow = true;
    seat.receiveShadow = true;

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 0.14), vinylMat);
    back.position.set(x, 0.7, z + (dz < 0 ? -0.92 : 0.92));
    back.castShadow = true;
    scene.add(seat, back);
  }

  // Table + chrome edge + mug
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.78), woodMat);
  tableTop.position.set(x, 0.76, z);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.74, 8), trimMat);
  leg.position.set(x, 0.37, z);
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.04, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.3 })
  );
  mug.position.set(x + 0.3, 0.84, z + 0.15);
  scene.add(tableTop, leg, mug);
}

export function addKitchenGrillAndHood(scene: THREE.Scene): void {
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x71717a,
    metalness: 0.6,
    roughness: 0.35,
  });
  const grill = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.75), steelMat);
  grill.position.set(-3.4, 0.45, -5.2);
  grill.castShadow = true;

  const hood = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.55, 4), steelMat);
  hood.rotation.y = Math.PI / 4;
  hood.position.set(-3.4, 2.55, -5.15);

  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 8), steelMat);
  flue.position.set(-3.4, 3.15, -5.15);
  scene.add(grill, hood, flue);
}
