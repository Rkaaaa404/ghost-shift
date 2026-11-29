import * as THREE from "three";

export interface ArticulatedNPC {
  group: THREE.Group;
  torso: THREE.Mesh;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
}

export interface NPCOptions {
  shirtColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  shoeColor: number;
  collarColor?: number;
  vestColor?: number;
  shirtTexture?: THREE.Texture;
  faceTone?: "pale" | "warm" | "weathered" | "gaunt";
  hairStyle?: "short" | "sidepart" | "cropped";
  stubble?: boolean;
  seated?: boolean;
  scale?: number;
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  return `rgba(${Math.max(0, Math.min(255, Math.round(r)))},${Math.max(
    0,
    Math.min(255, Math.round(g))
  )},${Math.max(0, Math.min(255, Math.round(b)))},${a})`;
}

/**
 * Generates a seamless 256x256 PS2-era realistic painted face UV texture
 * matched 1:1 to skinColor with natural eye sockets, iris, nose shading,
 * cheekbones, lips, and optional stubble — zero hard seams or borders.
 */
function createRealisticFaceTexture(
  skinColor: number,
  hairColor: number,
  stubble = false,
  gaunt = false
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;

  if (!ctx) return tex;

  const [sr, sg, sb] = hexToRgb(skinColor);
  const [hr, hg, hb] = hexToRgb(hairColor);

  // Seamless full-sphere skin base
  ctx.fillStyle = rgbStr(sr, sg, sb);
  ctx.fillRect(0, 0, 256, 256);

  // Subtle forehead / jaw vertical gradient
  const faceGrad = ctx.createLinearGradient(0, 30, 0, 230);
  faceGrad.addColorStop(0, rgbStr(sr + 10, sg + 8, sb + 6, 0.35));
  faceGrad.addColorStop(0.55, rgbStr(sr, sg, sb, 0));
  faceGrad.addColorStop(1, rgbStr(sr - 34, sg - 36, sb - 32, 0.55));
  ctx.fillStyle = faceGrad;
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;

  // Eye sockets (soft radial shadows)
  for (const ex of [cx - 24, cx + 24]) {
    const socket = ctx.createRadialGradient(ex, 114, 3, ex, 116, gaunt ? 22 : 18);
    socket.addColorStop(0, rgbStr(sr - (gaunt ? 65 : 42), sg - 48, sb - 42, 0.65));
    socket.addColorStop(1, rgbStr(sr, sg, sb, 0));
    ctx.fillStyle = socket;
    ctx.beginPath();
    ctx.arc(ex, 116, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cheekbone / nasolabial subtle shading
  for (const dir of [-1, 1]) {
    const cheek = ctx.createRadialGradient(cx + dir * 32, 146, 2, cx + dir * 32, 146, 20);
    cheek.addColorStop(0, rgbStr(sr + 8, sg - 14, sb - 16, 0.28));
    cheek.addColorStop(1, rgbStr(sr, sg, sb, 0));
    ctx.fillStyle = cheek;
    ctx.beginPath();
    ctx.arc(cx + dir * 32, 146, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose bridge highlight + nostrils shadow
  const noseBridge = ctx.createLinearGradient(cx - 8, 106, cx + 8, 106);
  noseBridge.addColorStop(0, rgbStr(sr - 20, sg - 22, sb - 20, 0.25));
  noseBridge.addColorStop(0.5, rgbStr(sr + 18, sg + 14, sb + 12, 0.45));
  noseBridge.addColorStop(1, rgbStr(sr - 20, sg - 22, sb - 20, 0.25));
  ctx.fillStyle = noseBridge;
  ctx.fillRect(cx - 8, 108, 16, 36);

  ctx.fillStyle = rgbStr(sr - 55, sg - 58, sb - 54, 0.75);
  ctx.beginPath();
  ctx.ellipse(cx - 6, 145, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 6, 145, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Detailed eyes (almond sclera + iris + pupil + upper eyelid shadow)
  for (const ex of [cx - 23, cx + 23]) {
    // Sclera
    ctx.fillStyle = "#e6e2dc";
    ctx.beginPath();
    ctx.ellipse(ex, 114, 10.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    ctx.fillStyle = gaunt ? "#1f2937" : "#3b2f2f";
    ctx.beginPath();
    ctx.arc(ex, 114, 4.4, 0, Math.PI * 2);
    ctx.fill();

    // Pupil + tiny specular highlight
    ctx.fillStyle = "#09090b";
    ctx.beginPath();
    ctx.arc(ex, 114, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.beginPath();
    ctx.arc(ex - 1.2, 112.6, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line
    ctx.strokeStyle = rgbStr(sr - 75, sg - 75, sb - 70, 0.9);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(ex, 114, 11, 5.5, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    // Eyebrow
    ctx.strokeStyle = rgbStr(hr, hg, hb, 0.85);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ex - 12, 101);
    ctx.quadraticCurveTo(ex, 97, ex + 12, 102);
    ctx.stroke();
  }

  // Optional 5-o'clock stubble on jaw
  if (stubble) {
    const stubGrad = ctx.createRadialGradient(cx, 178, 12, cx, 178, 48);
    stubGrad.addColorStop(0, rgbStr(sr - 42, sg - 42, sb - 38, 0.42));
    stubGrad.addColorStop(1, rgbStr(sr, sg, sb, 0));
    ctx.fillStyle = stubGrad;
    ctx.beginPath();
    ctx.arc(cx, 178, 48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Natural shaded lips
  ctx.fillStyle = rgbStr(sr - 28, sg - 48, sb - 45, 0.85);
  ctx.beginPath();
  ctx.moveTo(cx - 14, 165);
  ctx.quadraticCurveTo(cx, 160, cx + 14, 165);
  ctx.quadraticCurveTo(cx, 171, cx - 14, 165);
  ctx.fill();

  ctx.strokeStyle = rgbStr(sr - 68, sg - 72, sb - 68, 0.75);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 13, 165);
  ctx.quadraticCurveTo(cx, 166.5, cx + 13, 165);
  ctx.stroke();

  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle fabric crease & button placket texture for shirts/jackets.
 */
function createShirtTexture(
  baseColor: number,
  hasButtons = true
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  if (!ctx) return tex;

  const [r, g, b] = hexToRgb(baseColor);
  ctx.fillStyle = rgbStr(r, g, b);
  ctx.fillRect(0, 0, 128, 128);

  // Subtle fabric fold shading
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = rgbStr(r - 18, g - 18, b - 18, 0.16);
    ctx.fillRect(i * 22, 0, 6, 128);
  }
  if (hasButtons) {
    ctx.fillStyle = rgbStr(r - 28, g - 28, b - 28, 0.45);
    ctx.fillRect(62, 0, 4, 128);
    ctx.fillStyle = "#d4d4d8";
    for (let y = 18; y < 115; y += 22) {
      ctx.beginPath();
      ctx.arc(64, y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an organic, seamless PS2/Fears-to-Fathom humanoid NPC using:
 * - LatheGeometry smooth torso & shoulder slope (no protruding discs)
 * - CapsuleGeometry limbs with rounded spherical joints (no cylinder seams)
 * - Seamless UV-mapped realistic face texture on SphereGeometry
 */
export function createHumanoidNPC(opts: NPCOptions): ArticulatedNPC {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor,
    roughness: 0.65,
  });
  const shirtTex = opts.shirtTexture ?? createShirtTexture(opts.shirtColor, opts.collarColor !== undefined);
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.shirtTexture ? 0xffffff : 0xf4f4f5,
    map: shirtTex,
    roughness: 0.85,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: opts.pantsColor,
    roughness: 0.88,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor,
    roughness: 0.9,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: opts.shoeColor,
    roughness: 0.58,
  });

  // Smooth sculpted Lathe torso profile (waist -> chest -> rounded shoulders -> neck opening)
  const torsoProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.165, 0.02),
    new THREE.Vector2(0.16, 0.16),
    new THREE.Vector2(0.205, 0.38),
    new THREE.Vector2(0.225, 0.52),
    new THREE.Vector2(0.185, 0.59),
    new THREE.Vector2(0.08, 0.63),
    new THREE.Vector2(0.01, 0.63),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 16);
  torsoGeo.computeVertexNormals();
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.position.y = 0.88;
  torso.scale.set(1.08, 1, 0.72);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  if (opts.vestColor !== undefined) {
    const vestMat = new THREE.MeshStandardMaterial({
      color: opts.vestColor,
      roughness: 0.84,
    });
    const vest = new THREE.Mesh(torsoGeo, vestMat);
    vest.position.y = 0.88;
    vest.scale.set(1.11, 0.98, 0.75);
    vest.castShadow = true;
    group.add(vest);
  }

  if (opts.collarColor !== undefined) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.088, 0.024, 8, 16),
      new THREE.MeshStandardMaterial({ color: opts.collarColor, roughness: 0.8 })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.5;
    group.add(collar);
  }

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.068, 0.14, 12),
    skinMat
  );
  neck.position.y = 1.54;
  group.add(neck);

  // Seamless UV-mapped Realistic Face Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.71;

  const faceTex = createRealisticFaceTexture(
    opts.skinColor,
    opts.hairColor,
    opts.stubble ?? false,
    opts.faceTone === "gaunt"
  );
  const headMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.62,
  });

  // Sphere rotated so u=0.5 faces +Z
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.138, 22, 18), headMat);
  cranium.scale.set(0.9, 1.15, 0.98);
  cranium.rotation.y = -Math.PI / 2;
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Sculpted Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), skinMat);
    ear.scale.set(0.42, 1.05, 0.65);
    ear.position.set(side * 0.12, -0.01, -0.01);
    headGroup.add(ear);
  }

  // Smooth Hair Crown tilted back so forehead, eyebrows, eyes & nose stay 100% visible
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.143, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.38),
    hairMat
  );
  hairCrown.scale.set(0.93, 1.12, 1.03);
  hairCrown.rotation.x = -0.36;
  hairCrown.position.set(0, 0.022, -0.022);
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  if (opts.hairStyle !== "cropped") {
    // Back-of-skull hair strictly behind the ears (-Z)
    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.141, 14, 10, Math.PI * 0.5, Math.PI, Math.PI * 0.22, Math.PI * 0.52),
      hairMat
    );
    hairBack.scale.set(0.91, 1.12, 1.01);
    hairBack.rotation.y = Math.PI / 2;
    hairBack.position.set(0, 0.0, -0.02);
    headGroup.add(hairBack);
  }

  group.add(headGroup);

  // Seamless Capsule Arms with spherical shoulder & elbow joints
  const makeArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.23, 1.43, 0);
    armGroup.rotation.z = side * 0.15;

    const shoulderBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 10, 8),
      shirtMat
    );
    armGroup.add(shoulderBall);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.052, 0.17, 6, 10),
      shirtMat
    );
    upperArm.position.y = -0.11;
    upperArm.castShadow = true;
    armGroup.add(upperArm);

    const forearmGroup = new THREE.Group();
    forearmGroup.position.y = -0.22;
    forearmGroup.rotation.x = opts.seated ? -0.78 : -0.22;

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.041, 0.21, 6, 10),
      skinMat
    );
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    forearmGroup.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 8, 8),
      skinMat
    );
    hand.scale.set(0.85, 1.25, 0.62);
    hand.position.y = -0.28;
    forearmGroup.add(hand);

    armGroup.add(forearmGroup);
    return armGroup;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  group.add(leftArm, rightArm);

  // Seamless Capsule Legs + Rounded Shoes
  const makeLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.1, 0.88, 0);
    if (opts.seated) {
      legGroup.rotation.x = -Math.PI / 2.2;
    }

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.078, 0.3, 6, 10),
      pantsMat
    );
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const calfGroup = new THREE.Group();
    calfGroup.position.y = -0.4;
    if (opts.seated) {
      calfGroup.rotation.x = Math.PI / 2.2;
    }

    const calf = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.062, 0.28, 6, 10),
      pantsMat
    );
    calf.position.y = -0.19;
    calf.castShadow = true;
    calfGroup.add(calf);

    const shoe = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.052, 0.11, 6, 10),
      shoeMat
    );
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.05, 1, 0.78);
    shoe.position.set(0, -0.41, 0.05);
    calfGroup.add(shoe);

    legGroup.add(calfGroup);
    return legGroup;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  if (opts.scale) {
    group.scale.setScalar(opts.scale);
  }

  return { group, torso, headGroup, leftArm, rightArm, leftLeg, rightLeg };
}

export function animateHumanoidNPC(
  npc: ArticulatedNPC,
  timeSec: number,
  mode: "idle" | "walk" | "sit" | "work"
): void {
  const breathe = Math.sin(timeSec * 2.1) * 0.014;
  npc.torso.scale.set(1.08 + breathe, 1, 0.72 + breathe);

  if (mode === "walk") {
    const swing = Math.sin(timeSec * 6.5) * 0.4;
    npc.leftLeg.rotation.x = swing;
    npc.rightLeg.rotation.x = -swing;
    npc.leftArm.rotation.x = -swing * 0.65;
    npc.rightArm.rotation.x = swing * 0.65;
    npc.headGroup.rotation.y = Math.sin(timeSec * 1.2) * 0.06;
  } else if (mode === "work") {
    npc.leftArm.rotation.x = -0.55 + Math.sin(timeSec * 3.5) * 0.14;
    npc.rightArm.rotation.x = -0.55 - Math.sin(timeSec * 3.5) * 0.14;
    npc.headGroup.rotation.x = 0.16;
    npc.headGroup.rotation.y = Math.sin(timeSec * 1.1) * 0.18;
  } else if (mode === "sit") {
    npc.headGroup.rotation.y = Math.sin(timeSec * 0.7) * 0.12;
    npc.leftArm.rotation.x = -0.25 + Math.sin(timeSec * 1.2) * 0.03;
    npc.rightArm.rotation.x = -0.25 - Math.sin(timeSec * 1.2) * 0.03;
  } else {
    npc.leftLeg.rotation.x *= 0.85;
    npc.rightLeg.rotation.x *= 0.85;
    npc.leftArm.rotation.x = Math.sin(timeSec * 1.4) * 0.035;
    npc.rightArm.rotation.x = -Math.sin(timeSec * 1.4) * 0.035;
    npc.headGroup.rotation.y = Math.sin(timeSec * 0.9) * 0.1;
  }
}
