import { useEffect, useRef } from "react";
import * as THREE from "three";
import { soundEngine } from "../audio/soundEngine";
import type { GamePhase } from "../sim/gameState";

export type InteractTarget =
  | "fridge"
  | "register"
  | "back_door"
  | "front_door"
  | "stranger"
  | null;

interface WorldCanvasProps {
  phase: GamePhase;
  fridgeOpen: boolean;
  flashlightOn: boolean;
  crouching: boolean;
  frontDoorLocked: boolean;
  backDoorLocked: boolean;
  called911: boolean;
  blackoutRemaining: number;
  paused: boolean;
  onTargetChange: (target: InteractTarget, label: string | null) => void;
  onInteract: (target: InteractTarget) => void;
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

// Store interior colliders (counter, shelves, fridge)
const COLLIDERS: BoxCollider[] = [
  // Main counter (L-shape front)
  { minX: -4.2, maxX: -0.6, minZ: -3.8, maxZ: -2.4 },
  // Snack aisle 1
  { minX: 1.4, maxX: 3.6, minZ: -1.6, maxZ: -0.6 },
  // Snack aisle 2
  { minX: 1.4, maxX: 3.6, minZ: 1.0, maxZ: 2.0 },
  // Fridge bank on right wall
  { minX: 4.5, maxX: 5.8, minZ: -4.8, maxZ: -1.2 },
];

function isBlocked(x: number, z: number): boolean {
  // Outer walls
  if (x < -5.3 || x > 5.3 || z < -5.2 || z > 4.6) return true;
  const r = 0.35;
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

// Hidden zones: behind counter (x < -0.5, z < -3.8) or behind aisle 1/2
function checkIsHidden(x: number, z: number): boolean {
  const behindCounter = x >= -5.2 && x <= -0.7 && z >= -5.2 && z <= -3.7;
  const behindRack = x >= 1.3 && x <= 3.8 && z >= -0.5 && z <= 0.9;
  return behindCounter || behindRack;
}

export function WorldCanvas({
  phase,
  fridgeOpen,
  flashlightOn,
  crouching,
  frontDoorLocked,
  backDoorLocked,
  called911,
  blackoutRemaining,
  paused,
  onTargetChange,
  onInteract,
  onMotionSample,
}: WorldCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Keep latest props in refs for the 60fps Three.js loop
  const propsRef = useRef({
    phase,
    fridgeOpen,
    flashlightOn,
    crouching,
    frontDoorLocked,
    backDoorLocked,
    called911,
    blackoutRemaining,
    paused,
    onTargetChange,
    onInteract,
    onMotionSample,
  });
  propsRef.current = {
    phase,
    fridgeOpen,
    flashlightOn,
    crouching,
    frontDoorLocked,
    backDoorLocked,
    called911,
    blackoutRemaining,
    paused,
    onTargetChange,
    onInteract,
    onMotionSample,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04070d);
    scene.fog = new THREE.FogExp2(0x050911, 0.065);

    const camera = new THREE.PerspectiveCamera(
      70,
      container.clientWidth / container.clientHeight,
      0.1,
      80
    );
    // Start behind the counter facing the front glass & aisles
    camera.position.set(-2.5, 1.65, -4.3);

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    // Retro PSX lower internal pixel ratio for authentic VHS crispness
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    container.appendChild(renderer.domElement);

    const texLoader = new THREE.TextureLoader();
    const shelfTex = texLoader.load("/assets/shelf_snacks_tex.jpg");
    shelfTex.magFilter = THREE.NearestFilter;
    const strangerTex = texLoader.load("/assets/stranger_tex.jpg");
    strangerTex.magFilter = THREE.NearestFilter;

    // --- LIGHTING ---
    const ambient = new THREE.AmbientLight(0x1f2937, 0.55);
    scene.add(ambient);

    const ceilingLight1 = new THREE.PointLight(0xffeedd, 22, 16, 1.6);
    ceilingLight1.position.set(-1.5, 3.3, -2.0);
    ceilingLight1.castShadow = true;
    scene.add(ceilingLight1);

    const ceilingLight2 = new THREE.PointLight(0xdbeafe, 18, 16, 1.6);
    ceilingLight2.position.set(2.5, 3.3, 1.5);
    scene.add(ceilingLight2);

    const fridgeLight = new THREE.PointLight(0xfbbf24, 0, 7, 1.8);
    fridgeLight.position.set(4.7, 1.4, -3.0);
    scene.add(fridgeLight);

    const canopyLight = new THREE.PointLight(0xfdba74, 16, 22, 1.5);
    canopyLight.position.set(0, 3.8, 8.5);
    scene.add(canopyLight);

    const emergencyLight = new THREE.PointLight(0xef4444, 0.8, 10, 1.8);
    emergencyLight.position.set(-4.8, 2.7, -5.2);
    scene.add(emergencyLight);

    const policeLight = new THREE.PointLight(0x3b82f6, 0, 30, 1.3);
    policeLight.position.set(-6, 2.5, 13);
    scene.add(policeLight);

    // Player flashlight
    const flashlight = new THREE.SpotLight(0xfffbeb, 0, 22, Math.PI / 5.5, 0.45, 1.3);
    flashlight.position.set(0, 0, 0);
    const flashTarget = new THREE.Object3D();
    flashTarget.position.set(0, 0, -1);
    camera.add(flashlight);
    camera.add(flashTarget);
    flashlight.target = flashTarget;
    scene.add(camera);

    // --- STORE ARCHITECTURE ---
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x3f362c, roughness: 0.9 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a2723, roughness: 0.85 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.5 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 11), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(12, 11), wallMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 3.6;
    scene.add(ceiling);

    // Back wall, Left wall, Right wall
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12, 3.6, 0.3), wallMat);
    backWall.position.set(0, 1.8, -5.6);
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 11), wallMat);
    leftWall.position.set(-5.9, 1.8, -0.1);
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.6, 11), wallMat);
    rightWall.position.set(5.9, 1.8, -0.1);
    scene.add(rightWall);

    // Front glass storefront
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.18,
      roughness: 0.1,
    });
    const frontGlassLeft = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 0.1), glassMat);
    frontGlassLeft.position.set(-3.5, 1.6, 5.1);
    scene.add(frontGlassLeft);

    const frontGlassRight = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 0.1), glassMat);
    frontGlassRight.position.set(3.5, 1.6, 5.1);
    scene.add(frontGlassRight);

    // Front Glass Door (center)
    const frontDoor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.14), glassMat);
    frontDoor.position.set(0, 1.4, 5.1);
    scene.add(frontDoor);

    const frontDoorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.12, 0.2),
      metalMat
    );
    frontDoorFrame.position.set(0, 2.85, 5.1);
    scene.add(frontDoorFrame);

    // Back Storage Door
    const backDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2.4, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.7 })
    );
    backDoor.position.set(-4.6, 1.2, -5.42);
    scene.add(backDoor);

    // Counter & POS Register
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.05, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 })
    );
    counter.position.set(-2.4, 0.525, -3.1);
    counter.castShadow = true;
    counter.receiveShadow = true;
    scene.add(counter);

    const register = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.35, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.5 })
    );
    register.position.set(-2.0, 1.22, -3.0);
    scene.add(register);

    const regScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.28, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x064e3b,
        emissive: 0x10b981,
        emissiveIntensity: 0.5,
      })
    );
    regScreen.position.set(-2.0, 1.45, -3.15);
    scene.add(regScreen);

    // Snack Aisles with generated texture
    const shelfMat = new THREE.MeshStandardMaterial({
      map: shelfTex,
      roughness: 0.85,
    });
    const aisle1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.85), shelfMat);
    aisle1.position.set(2.5, 1.0, -1.1);
    aisle1.castShadow = true;
    scene.add(aisle1);

    const aisle2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.85), shelfMat);
    aisle2.position.set(2.5, 1.0, 1.5);
    aisle2.castShadow = true;
    scene.add(aisle2);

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
      new THREE.MeshPhysicalMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.45,
      })
    );
    fridgeDoorMesh.position.set(0, 0, -0.75);
    fridgeDoorPivot.add(fridgeDoorMesh);
    scene.add(fridgeDoorPivot);

    // --- EXTERIOR: GAS STATION CANOPY, PINES & CREEPY SEDAN ---
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 40),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.95 })
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(0, -0.02, 22);
    scene.add(asphalt);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    canopy.position.set(0, 4.3, 9.5);
    scene.add(canopy);

    // Sedan car with taillights
    const carGroup = new THREE.Group();
    const carBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.85, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.6 })
    );
    carBody.position.y = 0.55;
    carGroup.add(carBody);
    const carCabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.65, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4 })
    );
    carCabin.position.set(0, 1.2, -0.2);
    carGroup.add(carCabin);

    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.08), tailMat);
    tailL.position.set(-0.65, 0.65, -2.12);
    const tailR = tailL.clone();
    tailR.position.x = 0.65;
    carGroup.add(tailL, tailR);
    carGroup.position.set(-2.5, 0, 10.5);
    carGroup.rotation.y = 0.25;
    scene.add(carGroup);

    // Dark pine trees around the highway
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x052e16, roughness: 0.95 });
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI + 0.1;
      const dist = 16 + (i % 3) * 4;
      const tree = new THREE.Mesh(new THREE.ConeGeometry(1.8, 7.5, 6), pineMat);
      tree.position.set(
        Math.cos(angle) * dist,
        3.6,
        6 + Math.sin(angle) * dist * 0.7
      );
      scene.add(tree);
    }

    // --- UNCANNY STRANGER NPC (Green Striped Sweater) ---
    const strangerGroup = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.95, 0.42),
      new THREE.MeshStandardMaterial({ map: strangerTex, roughness: 0.85 })
    );
    torso.position.y = 1.25;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.44, 0.38),
      new THREE.MeshStandardMaterial({ map: strangerTex, roughness: 0.75 })
    );
    head.position.y = 1.98;
    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.8, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 })
    );
    legs.position.y = 0.4;
    const strangerFlashlight = new THREE.SpotLight(0xfef08a, 0, 14, Math.PI / 6, 0.5);
    strangerFlashlight.position.set(0.3, 1.3, 0.3);
    const sfTarget = new THREE.Object3D();
    sfTarget.position.set(0, 1.1, 4);
    strangerGroup.add(torso, head, legs, strangerFlashlight, sfTarget);
    strangerFlashlight.target = sfTarget;
    strangerGroup.position.set(0, 0, 14);
    strangerGroup.visible = false;
    scene.add(strangerGroup);

    // --- INPUT & POINTER LOCK ---
    const keys = new Set<string>();
    let yaw = Math.PI; // Facing +Z (toward counter front & glass door)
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

      const p = propsRef.current;

      // Update lighting by phase
      const isBlackout = p.phase === "blackout" || p.phase === "caught";
      ceilingLight1.intensity = isBlackout ? 0 : 22;
      ceilingLight2.intensity = isBlackout ? 0 : 18;
      canopyLight.intensity = isBlackout ? 0.6 : 16;
      emergencyLight.intensity = isBlackout ? 2.2 : 0.4;
      flashlight.intensity = p.flashlightOn ? 24 : 0;

      // Fridge door & warm interior light
      const targetRot = p.fridgeOpen ? -1.15 : 0;
      fridgeDoorPivot.rotation.y += (targetRot - fridgeDoorPivot.rotation.y) * 0.14;
      fridgeLight.intensity = p.fridgeOpen ? (isBlackout ? 10 : 14) : 0;

      // Car visibility
      carGroup.visible = p.phase !== "mundane";

      // Stranger NPC positioning
      if (p.phase === "visitor") {
        strangerGroup.visible = true;
        strangerGroup.position.lerp(new THREE.Vector3(-1.8, 0, -1.7), 0.06);
        strangerGroup.lookAt(camera.position.x, 0, camera.position.z);
        strangerFlashlight.intensity = 0;
      } else if (p.phase === "blackout") {
        strangerGroup.visible = true;
        const sweepX = Math.sin(now * 0.0008) * 3.2;
        const sweepZ = p.called911 ? 3.2 : 6.2;
        strangerGroup.position.lerp(new THREE.Vector3(sweepX, 0, sweepZ), 0.04);
        strangerGroup.lookAt(0, 0, -2);
        strangerFlashlight.intensity = 18;
      } else {
        strangerGroup.visible = false;
      }

      // Police sirens in final 6 seconds
      if (p.phase === "blackout" && p.called911 && p.blackoutRemaining < 7) {
        const flash = Math.floor(now / 180) % 2 === 0;
        policeLight.color.setHex(flash ? 0x3b82f6 : 0xef4444);
        policeLight.intensity = 28;
      } else if (p.phase === "survived") {
        const flash = Math.floor(now / 220) % 2 === 0;
        policeLight.color.setHex(flash ? 0x3b82f6 : 0xef4444);
        policeLight.intensity = 22;
      } else {
        policeLight.intensity = 0;
      }

      // Movement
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
          isSprinting =
            (keys.has("ShiftLeft") || keys.has("ShiftRight")) && !p.crouching;
          const speed = p.crouching ? 1.85 : isSprinting ? 4.8 : 3.0;
          move.normalize().multiplyScalar(speed * dt);

          const nextX = camera.position.x + move.x;
          if (!isBlocked(nextX, camera.position.z)) {
            camera.position.x = nextX;
          }
          const nextZ = camera.position.z + move.z;
          if (!isBlocked(camera.position.x, nextZ)) {
            camera.position.z = nextZ;
          }

          stepTimer += dt * (isSprinting ? 2.6 : p.crouching ? 1.0 : 1.7);
          if (stepTimer > 0.65) {
            stepTimer = 0;
            soundEngine.playFootstep(p.crouching);
          }
        }
      }

      // Smooth crouch + subtle headbob
      const baseHeight = p.crouching ? 0.92 : 1.65;
      const bob = isMoving ? Math.sin(now * (isSprinting ? 0.015 : 0.01)) * 0.035 : 0;
      camera.position.y += (baseHeight + bob - camera.position.y) * 0.18;

      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      // Heartbeat cue during blackout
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

      if (pos.distanceTo(new THREE.Vector3(4.5, 1.2, -2.5)) < 2.3) {
        nextTarget = "fridge";
        nextLabel = p.fridgeOpen ? "[E] Close & Finish Fridge" : "[E] Open & Restock Fridge";
      } else if (pos.distanceTo(new THREE.Vector3(-2.0, 1.3, -3.1)) < 2.1) {
        nextTarget = "register";
        nextLabel = "[E] Check POS Register";
      } else if (pos.distanceTo(new THREE.Vector3(-4.6, 1.2, -5.0)) < 2.2) {
        nextTarget = "back_door";
        nextLabel = p.backDoorLocked ? "Back Door Locked" : "[E] Lock Back Storage Door";
      } else if (pos.distanceTo(new THREE.Vector3(0, 1.4, 4.4)) < 2.4) {
        nextTarget = "front_door";
        nextLabel = p.frontDoorLocked ? "Front Door Locked" : "[E] Lock Front Glass Door";
      } else if (
        p.phase === "visitor" &&
        pos.distanceTo(strangerGroup.position) < 2.8
      ) {
        nextTarget = "stranger";
        nextLabel = "[E] Talk to Stranger";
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
