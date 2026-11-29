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
  faceCrop?: {
    url: string;
    sx: number;
    sy: number;
    sw: number;
    sh: number;
  };
  seated?: boolean;
  scale?: number;
}

/**
 * Crops a real painted PS2 face from a sprite/texture sheet onto a canvas
 * and maps it cleanly onto the front of a smooth SphereGeometry head.
 */
function createCroppedFaceTexture(crop: NonNullable<NPCOptions["faceCrop"]>): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;

  if (ctx) {
    ctx.fillStyle = "#cfa488";
    ctx.fillRect(0, 0, 256, 256);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const iw = img.width;
      const ih = img.height;
      // Draw skin backdrop, then place the cropped face centered on the front UV (+Z)
      ctx.drawImage(
        img,
        crop.sx * iw,
        crop.sy * ih,
        crop.sw * iw,
        crop.sh * ih,
        56,
        38,
        144,
        180
      );
      tex.needsUpdate = true;
    };
    img.src = crop.url;
  }
  return tex;
}

export function createHumanoidNPC(opts: NPCOptions): ArticulatedNPC {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor,
    roughness: 0.65,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.shirtTexture ? 0xffffff : opts.shirtColor,
    map: opts.shirtTexture ?? null,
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
    roughness: 0.6,
  });

  // Pelvis / Belt
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.165, 0.16, 12),
    pantsMat
  );
  pelvis.position.y = 0.88;
  pelvis.castShadow = true;
  group.add(pelvis);

  // Torso (organic tapered chest)
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.17, 0.54, 12),
    shirtMat
  );
  torso.position.y = 1.22;
  torso.scale.set(1.14, 1, 0.72);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Optional vest / apron
  if (opts.vestColor !== undefined) {
    const vest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.226, 0.176, 0.5, 12),
      new THREE.MeshStandardMaterial({ color: opts.vestColor, roughness: 0.85 })
    );
    vest.position.y = 1.21;
    vest.scale.set(1.14, 1, 0.74);
    vest.castShadow = true;
    group.add(vest);
  }

  // Shoulders
  const shoulders = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 10),
    shirtMat
  );
  shoulders.position.y = 1.44;
  shoulders.scale.set(1.18, 0.36, 0.72);
  shoulders.castShadow = true;
  group.add(shoulders);

  if (opts.collarColor !== undefined) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, 0.07, 10),
      new THREE.MeshStandardMaterial({ color: opts.collarColor, roughness: 0.8 })
    );
    collar.position.y = 1.5;
    group.add(collar);
  }

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.07, 0.12, 10),
    skinMat
  );
  neck.position.y = 1.54;
  group.add(neck);

  // Head Group with UV-mapped real face texture
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.72;

  const headMat = opts.faceCrop
    ? new THREE.MeshStandardMaterial({
        map: createCroppedFaceTexture(opts.faceCrop),
        roughness: 0.62,
      })
    : skinMat;

  // Rotate sphere -90deg Y so UV center (u=0.5) faces +Z (front)
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), headMat);
  cranium.scale.set(0.92, 1.14, 0.98);
  cranium.rotation.y = -Math.PI / 2;
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Hair cap
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.146, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairTop.scale.set(0.94, 1.12, 1.03);
  hairTop.position.set(0, 0.015, -0.02);
  hairTop.castShadow = true;
  headGroup.add(hairTop);

  group.add(headGroup);

  // Articulated Arms
  const makeArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.255, 1.44, 0);
    armGroup.rotation.z = side * 0.13;

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.054, 0.22, 8),
      shirtMat
    );
    sleeve.position.y = -0.1;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const forearmGroup = new THREE.Group();
    forearmGroup.position.y = -0.22;
    forearmGroup.rotation.x = opts.seated ? -0.75 : -0.2;

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.038, 0.28, 8),
      skinMat
    );
    forearm.position.y = -0.14;
    forearm.castShadow = true;
    forearmGroup.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.09, 0.035), skinMat);
    hand.position.y = -0.31;
    forearmGroup.add(hand);

    armGroup.add(forearmGroup);
    return armGroup;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  group.add(leftArm, rightArm);

  // Articulated Legs
  const makeLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.105, 0.84, 0);
    if (opts.seated) {
      legGroup.rotation.x = -Math.PI / 2.2;
    }

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.086, 0.072, 0.4, 8),
      pantsMat
    );
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const calf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.054, 0.38, 8),
      pantsMat
    );
    calf.position.y = -0.58;
    if (opts.seated) {
      calf.rotation.x = Math.PI / 2.2;
      calf.position.set(0, -0.45, 0.18);
    }
    calf.castShadow = true;
    legGroup.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.085, 0.22), shoeMat);
    shoe.position.set(0, opts.seated ? -0.66 : -0.79, opts.seated ? 0.24 : 0.045);
    legGroup.add(shoe);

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
  npc.torso.scale.set(
    1.14 + Math.sin(timeSec * 2.1) * 0.015,
    1,
    0.72 + Math.sin(timeSec * 2.1) * 0.015
  );

  if (mode === "walk") {
    const swing = Math.sin(timeSec * 6.5) * 0.42;
    npc.leftLeg.rotation.x = swing;
    npc.rightLeg.rotation.x = -swing;
    npc.leftArm.rotation.x = -swing * 0.65;
    npc.rightArm.rotation.x = swing * 0.65;
    npc.headGroup.rotation.y = Math.sin(timeSec * 1.2) * 0.06;
  } else if (mode === "work") {
    npc.leftArm.rotation.x = -0.55 + Math.sin(timeSec * 3.5) * 0.15;
    npc.rightArm.rotation.x = -0.55 - Math.sin(timeSec * 3.5) * 0.15;
    npc.headGroup.rotation.x = 0.18;
    npc.headGroup.rotation.y = Math.sin(timeSec * 1.1) * 0.2;
  } else if (mode === "sit") {
    npc.headGroup.rotation.y = Math.sin(timeSec * 0.7) * 0.14;
    npc.leftArm.rotation.x = Math.sin(timeSec * 1.2) * 0.03;
    npc.rightArm.rotation.x = -Math.sin(timeSec * 1.2) * 0.03;
  } else {
    npc.leftLeg.rotation.x *= 0.85;
    npc.rightLeg.rotation.x *= 0.85;
    npc.leftArm.rotation.x = Math.sin(timeSec * 1.4) * 0.035;
    npc.rightArm.rotation.x = -Math.sin(timeSec * 1.4) * 0.035;
    npc.headGroup.rotation.y = Math.sin(timeSec * 0.9) * 0.12;
  }
}
