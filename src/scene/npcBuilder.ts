import * as THREE from "three";

export interface ArticulatedNPC {
  group: THREE.Group;
  torso: THREE.Mesh;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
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
  shirtTexture?: THREE.Texture;
  scale?: number;
}

/**
 * Builds an organic PS2/Fears-to-Fathom low-poly humanoid NPC:
 * rounded sculpted head with nose/ears/brow/hair, sloped shoulders,
 * bent elbows, tapered limbs, belt, collar, and natural stance.
 */
export function createHumanoidNPC(opts: NPCOptions): ArticulatedNPC {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor,
    roughness: 0.68,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.shirtTexture ? 0xffffff : opts.shirtColor,
    map: opts.shirtTexture ?? null,
    roughness: 0.85,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: opts.pantsColor,
    roughness: 0.9,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor,
    roughness: 0.92,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: opts.shoeColor,
    roughness: 0.6,
  });

  // Pelvis / Belt
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.165, 0.16, 10),
    pantsMat
  );
  pelvis.position.y = 0.88;
  group.add(pelvis);

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.045, 10),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 })
  );
  belt.position.y = 0.94;
  group.add(belt);

  // Torso (organic tapered chest)
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.17, 0.52, 10),
    shirtMat
  );
  torso.position.y = 1.21;
  torso.scale.set(1.12, 1, 0.72);
  torso.castShadow = true;
  group.add(torso);

  // Collar / Shoulders cap
  const shoulders = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    shirtMat
  );
  shoulders.position.y = 1.43;
  shoulders.scale.set(1.18, 0.36, 0.72);
  group.add(shoulders);

  if (opts.collarColor !== undefined) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.06, 8),
      new THREE.MeshStandardMaterial({ color: opts.collarColor, roughness: 0.8 })
    );
    collar.position.y = 1.49;
    group.add(collar);
  }

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.068, 0.12, 8),
    skinMat
  );
  neck.position.y = 1.53;
  group.add(neck);

  // Organic Head Group
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.71;

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.135, 12, 10),
    skinMat
  );
  cranium.scale.set(0.92, 1.15, 0.98);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Jaw / Chin
  const jaw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.068, 0.11, 8),
    skinMat
  );
  jaw.position.set(0, -0.075, 0.02);
  headGroup.add(jaw);

  // Nose
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.024, 0.06, 5),
    skinMat
  );
  nose.rotation.x = Math.PI / 2.2;
  nose.position.set(0, -0.01, 0.135);
  headGroup.add(nose);

  // Ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), skinMat);
    ear.scale.set(0.45, 1.1, 0.7);
    ear.position.set(side * 0.122, -0.01, 0);
    headGroup.add(ear);
  }

  // Hair cap (rounded back + top)
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.142, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairTop.scale.set(0.94, 1.12, 1.02);
  hairTop.position.set(0, 0.015, -0.015);
  headGroup.add(hairTop);

  // Eyes + Eyebrows + Mouth
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xe5e7eb });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  for (const side of [-1, 1]) {
    const eyeBg = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), scleraMat);
    eyeBg.scale.set(1.2, 0.75, 0.45);
    eyeBg.position.set(side * 0.048, 0.022, 0.118);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), pupilMat);
    pupil.position.set(side * 0.048, 0.022, 0.125);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.015), hairMat);
    brow.position.set(side * 0.048, 0.048, 0.122);
    headGroup.add(eyeBg, pupil, brow);
  }
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.012, 0.015),
    new THREE.MeshBasicMaterial({ color: 0x7c2d12 })
  );
  mouth.position.set(0, -0.068, 0.112);
  headGroup.add(mouth);

  group.add(headGroup);

  // Articulated Arms (upper arm + elbow + forearm + hand)
  const makeArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.255, 1.43, 0);
    armGroup.rotation.z = side * 0.14; // Natural relaxed outward hang

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.054, 0.22, 8),
      shirtMat
    );
    sleeve.position.y = -0.1;
    armGroup.add(sleeve);

    const forearmGroup = new THREE.Group();
    forearmGroup.position.y = -0.22;
    forearmGroup.rotation.x = -0.18; // Natural slight elbow bend

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.038, 0.28, 8),
      skinMat
    );
    forearm.position.y = -0.14;
    forearmGroup.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.035), skinMat);
    hand.position.y = -0.31;
    forearmGroup.add(hand);

    armGroup.add(forearmGroup);
    return { armGroup, forearmGroup };
  };

  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  group.add(lArm.armGroup, rArm.armGroup);

  // Articulated Legs (thigh + calf + shoe)
  const makeLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.105, 0.84, 0);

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
    calf.castShadow = true;
    legGroup.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.085, 0.22), shoeMat);
    shoe.position.set(0, -0.79, 0.045);
    legGroup.add(shoe);

    return legGroup;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  if (opts.scale) {
    group.scale.setScalar(opts.scale);
  }

  return {
    group,
    torso,
    headGroup,
    leftArm: lArm.armGroup,
    rightArm: rArm.armGroup,
    leftForearm: lArm.forearmGroup,
    rightForearm: rArm.forearmGroup,
    leftLeg,
    rightLeg,
  };
}

export function animateHumanoidNPC(
  npc: ArticulatedNPC,
  timeSec: number,
  isWalking: boolean
): void {
  // Subtle breathing
  npc.torso.scale.set(
    1.12 + Math.sin(timeSec * 2.2) * 0.015,
    1,
    0.72 + Math.sin(timeSec * 2.2) * 0.015
  );

  if (isWalking) {
    const swing = Math.sin(timeSec * 6.5) * 0.42;
    npc.leftLeg.rotation.x = swing;
    npc.rightLeg.rotation.x = -swing;
    npc.leftArm.rotation.x = -swing * 0.65;
    npc.rightArm.rotation.x = swing * 0.65;
    npc.headGroup.rotation.y = Math.sin(timeSec * 1.2) * 0.06;
  } else {
    npc.leftLeg.rotation.x *= 0.85;
    npc.rightLeg.rotation.x *= 0.85;
    npc.leftArm.rotation.x = Math.sin(timeSec * 1.4) * 0.035;
    npc.rightArm.rotation.x = -Math.sin(timeSec * 1.4) * 0.035;
    npc.headGroup.rotation.y = Math.sin(timeSec * 0.9) * 0.12;
  }
}
