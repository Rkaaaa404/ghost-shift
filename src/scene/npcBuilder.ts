import * as THREE from "three";

export interface ArticulatedNPC {
  group: THREE.Group;
  head: THREE.Mesh;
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
  shirtTexture?: THREE.Texture;
  faceTexture?: THREE.Texture;
  scale?: number;
}

/**
 * Builds an articulated PS1/PS2-era low-poly humanoid NPC (inspired by Fears to Fathom)
 * with head, neck, torso, hinged arms, hands, legs, shoes, and hair cap.
 */
export function createHumanoidNPC(opts: NPCOptions): ArticulatedNPC {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor,
    roughness: 0.72,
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
    roughness: 0.95,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: opts.shoeColor,
    roughness: 0.65,
  });

  // Torso (tapered PS2-style chest + waist)
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.19, 0.62, 8),
    shirtMat
  );
  torso.position.y = 1.18;
  torso.castShadow = true;
  group.add(torso);

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.075, 0.12, 6),
    skinMat
  );
  neck.position.y = 1.54;
  group.add(neck);

  // Head (octagonal PSX head + hair cap + eyes)
  const headMat = opts.faceTexture
    ? new THREE.MeshStandardMaterial({ map: opts.faceTexture, roughness: 0.7 })
    : skinMat;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.25), headMat);
  head.position.y = 1.72;
  head.castShadow = true;

  const hairCap = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.1, 0.265), hairMat);
  hairCap.position.set(0, 0.11, -0.01);
  head.add(hairCap);

  // Subtle dark eyes so NPCs always have a clear uncanny gaze
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.025, 0.02), eyeMat);
  eyeL.position.set(-0.055, 0.02, 0.126);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.055;
  head.add(eyeL, eyeR);
  group.add(head);

  // Arms (pivoted at shoulders)
  const makeArm = (side: -1 | 1) => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.28, 1.43, 0);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.058, 0.24, 6),
      shirtMat
    );
    sleeve.position.y = -0.11;
    armGroup.add(sleeve);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.044, 0.34, 6),
      skinMat
    );
    forearm.position.y = -0.38;
    armGroup.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.1, 0.05), skinMat);
    hand.position.y = -0.58;
    armGroup.add(hand);

    return armGroup;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  group.add(leftArm, rightArm);

  // Legs (pivoted at hips)
  const makeLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.11, 0.87, 0);

    const legMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.065, 0.76, 6),
      pantsMat
    );
    legMesh.position.y = -0.38;
    legMesh.castShadow = true;
    legGroup.add(legMesh);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.22), shoeMat);
    shoe.position.set(0, -0.81, 0.04);
    legGroup.add(shoe);

    return legGroup;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  if (opts.scale) {
    group.scale.setScalar(opts.scale);
  }

  return { group, head, leftArm, rightArm, leftLeg, rightLeg };
}

export function animateHumanoidNPC(
  npc: ArticulatedNPC,
  timeSec: number,
  isWalking: boolean
): void {
  if (isWalking) {
    const swing = Math.sin(timeSec * 6.5) * 0.42;
    npc.leftLeg.rotation.x = swing;
    npc.rightLeg.rotation.x = -swing;
    npc.leftArm.rotation.x = -swing * 0.7;
    npc.rightArm.rotation.x = swing * 0.7;
  } else {
    npc.leftLeg.rotation.x *= 0.85;
    npc.rightLeg.rotation.x *= 0.85;
    npc.leftArm.rotation.x = Math.sin(timeSec * 1.6) * 0.03;
    npc.rightArm.rotation.x = -Math.sin(timeSec * 1.6) * 0.03;
  }
}
