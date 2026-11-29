import * as THREE from "three";

/**
 * Smooth, sculpted 3D props (LatheGeometry, ExtrudeGeometry with bevels, Torus, Tube)
 * to eliminate blocky cube artifacts and match Fears to Fathom / Chilla's Art detail.
 */

export function createRoundedBoxGeometry(
  w: number,
  h: number,
  d: number,
  radius = 0.04,
  bevelSegments = 2
): THREE.ExtrudeGeometry {
  const hw = w / 2 - radius;
  const hd = d / 2 - radius;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd - radius);
  shape.lineTo(hw, -hd - radius);
  shape.quadraticCurveTo(hw + radius, -hd - radius, hw + radius, -hd);
  shape.lineTo(hw + radius, hd);
  shape.quadraticCurveTo(hw + radius, hd + radius, hw, hd + radius);
  shape.lineTo(-hw, hd + radius);
  shape.quadraticCurveTo(-hw - radius, hd + radius, -hw - radius, hd);
  shape.lineTo(-hw - radius, -hd);
  shape.quadraticCurveTo(-hw - radius, -hd - radius, -hw, -hd - radius);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h - radius * 2,
    bevelEnabled: true,
    bevelThickness: radius,
    bevelSize: radius,
    bevelSegments,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

export function createPosScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  if (ctx) {
    ctx.fillStyle = "#041c14";
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = "#10b981";
    ctx.font = "bold 16px monospace";
    ctx.fillText("MILE 47 POS v2.4", 16, 28);
    ctx.fillStyle = "#34d399";
    ctx.font = "13px monospace";
    ctx.fillText("REG #01  SHIFT: NIGHT", 16, 52);
    ctx.fillText("---------------------", 16, 70);
    ctx.fillText("CHIPS ............ $2.25", 16, 92);
    ctx.fillText("COLDPOP .......... $1.25", 16, 112);
    ctx.fillText("---------------------", 16, 132);
    ctx.fillStyle = "#fde047";
    ctx.fillText("DRAWER BAL:  $142.50", 16, 158);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createKeyboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  if (ctx) {
    ctx.fillStyle = "#d6d3d1";
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = "#57534e";
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 15; c++) {
        ctx.fillRect(10 + c * 16, 10 + r * 16, 12, 12);
      }
    }
  }
  tex.needsUpdate = true;
  return tex;
}

export function addCeilingFixture(
  scene: THREE.Scene,
  x: number,
  z: number,
  color = 0xfef3c7
): THREE.Mesh {
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.06, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.55 })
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
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 120, 56);
    ctx.fillStyle = "#ef4444";
    ctx.font = "bold 36px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EXIT", 64, 45);
  }
  const tex = new THREE.CanvasTexture(canvas);
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.22, 0.08),
    new THREE.MeshBasicMaterial({ map: tex })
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
  const mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const panelGeo = createRoundedBoxGeometry(0.32, 0.62, 0.025, 0.01, 1);
  const front = new THREE.Mesh(panelGeo, mat);
  front.rotation.x = -0.22;
  front.position.set(0, 0.3, 0.07);
  front.castShadow = true;
  const back = new THREE.Mesh(panelGeo, mat);
  back.rotation.x = 0.22;
  back.position.set(0, 0.3, -0.07);
  back.castShadow = true;
  group.add(front, back);
  group.position.set(x, 0, z);
  group.rotation.y = rotY;
  scene.add(group);
}

export function addTrashBin(scene: THREE.Scene, x: number, z: number): void {
  const bin = new THREE.Mesh(
    createRoundedBoxGeometry(0.42, 0.68, 0.36, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.75 })
  );
  bin.position.set(x, 0.34, z);
  bin.castShadow = true;
  const rim = new THREE.Mesh(
    createRoundedBoxGeometry(0.45, 0.07, 0.39, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.35 })
  );
  rim.position.set(x, 0.68, z);
  scene.add(bin, rim);
}

export function addCeramicMug(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number,
  color = 0xe5e7eb
): void {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.28 });
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.04, 0.1, 12),
    mat
  );
  body.position.set(x, y + 0.05, z);
  body.castShadow = true;

  const coffee = new THREE.Mesh(
    new THREE.CircleGeometry(0.04, 12),
    new THREE.MeshStandardMaterial({ color: 0x291709, roughness: 0.15 })
  );
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.set(x, y + 0.095, z);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.028, 0.008, 6, 12, Math.PI),
    mat
  );
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(x + 0.045, y + 0.05, z);
  scene.add(body, coffee, handle);
}

export function addCondimentBottles(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number
): void {
  const profile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.032, 0),
    new THREE.Vector2(0.034, 0.12),
    new THREE.Vector2(0.015, 0.16),
    new THREE.Vector2(0.004, 0.2),
  ];
  const geo = new THREE.LatheGeometry(profile, 10);

  const ketchup = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35 })
  );
  ketchup.position.set(x, y, z);
  ketchup.castShadow = true;

  const mustard = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35 })
  );
  mustard.position.set(x + 0.09, y, z + 0.04);
  mustard.castShadow = true;

  // Chrome Napkin Dispenser
  const dispenser = new THREE.Mesh(
    createRoundedBoxGeometry(0.11, 0.14, 0.09, 0.015),
    new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.7, roughness: 0.25 })
  );
  dispenser.position.set(x - 0.12, y + 0.07, z + 0.02);
  dispenser.castShadow = true;

  scene.add(ketchup, mustard, dispenser);
}

export function addPlateWithFood(
  scene: THREE.Scene,
  x: number,
  y: number,
  z: number
): void {
  const plateProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.11, 0.006),
    new THREE.Vector2(0.15, 0.024),
    new THREE.Vector2(0.145, 0.028),
  ];
  const plate = new THREE.Mesh(
    new THREE.LatheGeometry(plateProfile, 16),
    new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.22 })
  );
  plate.position.set(x, y, z);
  plate.castShadow = true;

  // Stack of golden pancakes + butter pat
  const pancakeMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 });
  for (let i = 0; i < 3; i++) {
    const cake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.09, 0.018, 12),
      pancakeMat
    );
    cake.position.set(x, y + 0.02 + i * 0.019, z);
    scene.add(cake);
  }
  const butter = new THREE.Mesh(
    createRoundedBoxGeometry(0.032, 0.014, 0.032, 0.004),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 })
  );
  butter.position.set(x, y + 0.075, z);
  scene.add(plate, butter);
}

export function addCounterClutter(scene: THREE.Scene): void {
  // Keyboard with keycaps texture
  const kb = new THREE.Mesh(
    createRoundedBoxGeometry(0.48, 0.03, 0.18, 0.008),
    new THREE.MeshStandardMaterial({ map: createKeyboardTexture(), roughness: 0.65 })
  );
  kb.position.set(-2.75, 1.065, -3.0);
  kb.rotation.y = 0.08;
  kb.castShadow = true;

  // Pillow-shaped glossy chip bag
  const chipBag = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.32 })
  );
  chipBag.scale.set(0.95, 0.38, 1.35);
  chipBag.position.set(-1.35, 1.1, -2.85);
  chipBag.rotation.y = -0.3;
  chipBag.castShadow = true;

  // Rounded spray cleaner bottle
  const sprayProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.055, 0),
    new THREE.Vector2(0.058, 0.15),
    new THREE.Vector2(0.022, 0.22),
    new THREE.Vector2(0.022, 0.26),
  ];
  const bottle = new THREE.Mesh(
    new THREE.LatheGeometry(sprayProfile, 12),
    new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.35 })
  );
  bottle.position.set(-0.95, 1.05, -3.2);
  bottle.castShadow = true;

  const nozzle = new THREE.Mesh(
    createRoundedBoxGeometry(0.11, 0.045, 0.04, 0.008),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  nozzle.position.set(-0.94, 1.31, -3.2);

  // Ceramic mug & coffee cup on counter
  addCeramicMug(scene, -3.05, 1.05, -2.8, 0xfef3c7);

  // Stacked beveled candy cartons
  const cartonMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(
      createRoundedBoxGeometry(0.24, 0.055, 0.15, 0.008),
      cartonMat
    );
    c.position.set(-1.05, 1.078 + i * 0.056, -2.75);
    c.rotation.y = i * 0.08;
    c.castShadow = true;
    scene.add(c);
  }

  // Cardboard storage boxes
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
  const box1 = new THREE.Mesh(createRoundedBoxGeometry(0.55, 0.48, 0.5, 0.02), boxMat);
  box1.position.set(-4.7, 0.24, -4.9);
  box1.castShadow = true;
  const box2 = new THREE.Mesh(createRoundedBoxGeometry(0.44, 0.38, 0.44, 0.02), boxMat);
  box2.position.set(-4.6, 0.66, -4.85);
  box2.rotation.y = 0.25;
  box2.castShadow = true;

  scene.add(kb, chipBag, bottle, nozzle, box1, box2);
}

export function addStockedDrinkFridgeContent(scene: THREE.Scene): void {
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.45 });
  const canColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xf59e0b, 0x7c3aed];

  for (let row = 0; row < 4; row++) {
    const y = 0.45 + row * 0.45;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.035, 2.7), shelfMat);
    shelf.position.set(5.05, y, -3.0);
    scene.add(shelf);

    for (let col = 0; col < 7; col++) {
      const z = -4.1 + col * 0.36;
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.18, 10),
        new THREE.MeshStandardMaterial({
          color: canColors[(row + col) % canColors.length],
          roughness: 0.3,
          metalness: 0.2,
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
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.45 });
  const cabinetMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.72 });

  const lowerCab = new THREE.Mesh(
    createRoundedBoxGeometry(2.6, 0.9, 0.65, 0.025),
    cabinetMat
  );
  lowerCab.position.set(-9.4, 0.45, -5.3);
  lowerCab.castShadow = true;

  const upperCab = new THREE.Mesh(
    createRoundedBoxGeometry(2.4, 0.75, 0.45, 0.02),
    cabinetMat
  );
  upperCab.position.set(-9.4, 2.25, -5.4);

  const microwave = new THREE.Mesh(
    createRoundedBoxGeometry(0.55, 0.34, 0.4, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35 })
  );
  microwave.position.set(-8.6, 1.07, -5.3);

  const coffeeMaker = new THREE.Mesh(
    createRoundedBoxGeometry(0.3, 0.38, 0.28, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45 })
  );
  coffeeMaker.position.set(-9.6, 1.09, -5.3);

  const brFridge = new THREE.Mesh(
    createRoundedBoxGeometry(0.85, 2.05, 0.8, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x4d6b57, roughness: 0.55 })
  );
  brFridge.position.set(-11.2, 1.025, -5.0);
  brFridge.castShadow = true;

  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.45 })
  );
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(-7.6, 2.3, -5.62);

  for (const [cx, cz, rot] of [
    [-8.8, -1.95, 0],
    [-7.85, -1.1, -Math.PI / 2],
  ] as const) {
    const seat = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.05, 0.46, 0.015), woodMat);
    seat.position.set(cx, 0.46, cz);
    const back = new THREE.Mesh(createRoundedBoxGeometry(0.46, 0.48, 0.05, 0.015), woodMat);
    back.position.set(cx, 0.72, cz - 0.21);
    back.rotation.y = rot;
    scene.add(seat, back);
  }

  const filing = new THREE.Mesh(createRoundedBoxGeometry(0.65, 1.6, 0.65, 0.025), metalMat);
  filing.position.set(-11.2, 0.8, -1.6);
  filing.castShadow = true;

  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 0.26, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lampShade.position.set(-11.2, 1.85, -1.6);

  const chairMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.55 });
  for (let i = 0; i < 3; i++) {
    const cz = 0.6 + i * 0.75;
    const cL = new THREE.Mesh(createRoundedBoxGeometry(0.42, 0.42, 0.42, 0.05), chairMat);
    cL.position.set(-8.6, 0.35, cz);
    const cR = cL.clone();
    cR.position.x = -8.1;
    scene.add(cL, cR);
  }

  const porcMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.2 });
  for (const sz of [1.1, 2.5]) {
    const sink = new THREE.Mesh(createRoundedBoxGeometry(0.45, 0.22, 0.55, 0.06), porcMat);
    sink.position.set(-11.4, 0.88, sz);
    const mirror = new THREE.Mesh(
      new THREE.PlaneGeometry(0.05, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.15 })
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
    new THREE.ConeGeometry(0.28, 0.18, 16, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      side: THREE.DoubleSide,
      roughness: 0.4,
    })
  );
  shade.position.set(x, 2.7, z);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  bulb.position.set(x, 2.64, z);

  const light = new THREE.PointLight(0xfde68a, 14, 11, 1.7);
  light.position.set(x, 2.55, z);
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  light.shadow.bias = -0.002;

  scene.add(cord, shade, bulb, light);
  return light;
}

export function addDinerBooth(
  scene: THREE.Scene,
  x: number,
  z: number,
  woodMat: THREE.Material
): void {
  const vinylMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    metalness: 0.5,
    roughness: 0.3,
  });

  const seatGeo = createRoundedBoxGeometry(1.52, 0.42, 0.54, 0.08, 3);
  const backGeo = createRoundedBoxGeometry(1.52, 0.68, 0.16, 0.06, 3);

  for (const dz of [-0.72, 0.72]) {
    const seat = new THREE.Mesh(seatGeo, vinylMat);
    seat.position.set(x, 0.21, z + dz);
    seat.castShadow = true;
    seat.receiveShadow = true;

    const back = new THREE.Mesh(backGeo, vinylMat);
    back.position.set(x, 0.68, z + (dz < 0 ? -0.92 : 0.92));
    back.castShadow = true;
    back.receiveShadow = true;
    scene.add(seat, back);
  }

  // Smooth beveled diner table + chrome base + tableware (NO cubes!)
  const tableTop = new THREE.Mesh(
    createRoundedBoxGeometry(1.48, 0.06, 0.82, 0.025, 2),
    woodMat
  );
  tableTop.position.set(x, 0.76, z);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;

  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.74, 12), trimMat);
  leg.position.set(x, 0.37, z);
  leg.castShadow = true;

  scene.add(tableTop, leg);
  addPlateWithFood(scene, x - 0.18, 0.79, z + 0.14);
  addCeramicMug(scene, x + 0.26, 0.79, z + 0.16, 0xf4f4f5);
  addCeramicMug(scene, x - 0.32, 0.79, z - 0.18, 0xd6d3d1);
  addCondimentBottles(scene, x + 0.38, 0.79, z - 0.12);
}

export function addKitchenGrillAndHood(scene: THREE.Scene): void {
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x71717a,
    metalness: 0.65,
    roughness: 0.32,
  });
  const grill = new THREE.Mesh(createRoundedBoxGeometry(1.6, 0.9, 0.75, 0.03), steelMat);
  grill.position.set(-3.4, 0.45, -5.2);
  grill.castShadow = true;

  const hood = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.55, 4), steelMat);
  hood.rotation.y = Math.PI / 4;
  hood.position.set(-3.4, 2.55, -5.15);

  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 12), steelMat);
  flue.position.set(-3.4, 3.15, -5.15);
  scene.add(grill, hood, flue);
}
