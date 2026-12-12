import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorrorAudioEngine } from './audio';
import {
  createFlashlightCookieTexture,
  createPostPipeline,
  createRainSystem,
} from './effects';
import { FirstPersonHands } from './hands';
import { LoreNoteDef, TOWN_LORE_NOTES } from './lore';
import { StalkerEntity } from './stalker';
import { loadSettings, saveSettings } from './storage';
import { createMaterialLibrary, MaterialLibrary } from './textures';
import { GameEngineAPI, GameHudSnapshot, GamePhase } from './types';
import { buildOpenWorld, DoorVisual, WardrobeVisual, WorldData } from './world';

interface ActiveFlare {
  active: boolean;
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  sparks: { sprite: THREE.Sprite; vel: THREE.Vector3; life: number }[];
}

interface ActiveBottle {
  active: boolean;
  shattered: boolean;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  shardLife: number;
  shards: { sprite: THREE.Sprite; vel: THREE.Vector3 }[];
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _toStalker = new THREE.Vector3();
const _skyNight = new THREE.Color(0x06090f);
const _skyLightning = new THREE.Color(0x3a4d68);
const _skyTemp = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createHorrorEngine(
  mountEl: HTMLDivElement,
  onHudUpdate: (snapshot: GameHudSnapshot) => void,
): GameEngineAPI {
  const settings = loadSettings();
  const isSoftwareGl = detectSoftwareWebGL();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    onHudUpdate({
      phase: 'title',
      pointerLocked: false,
      relaysRestored: 0,
      totalRelays: 4,
      relays: [],
      extractionUnlocked: false,
      extractionPos: { x: 0, z: -138 },
      playerX: 0,
      playerZ: 118,
      headingDeg: 0,
      health: 100,
      bleeding: false,
      bandaging: false,
      bandageProgress: 0,
      battery: 100,
      batteriesReserve: 0,
      flashlightOn: true,
      flares: 3,
      bandages: 2,
      bottles: 2,
      stamina: 100,
      breath: 100,
      isHiding: false,
      holdingBreath: false,
      isIndoors: false,
      crouching: false,
      leanDir: 0,
      noiseLevel: 0,
      radioSignal: 0,
      dangerIntensity: 0,
      damageFlash: 0,
      flareFlash: 0,
      lightningFlash: 0,
      promptText: null,
      promptSubtext: null,
      interactProgress: 0,
      statusNotice: null,
      elapsedSeconds: 0,
      bestTimeSeconds: settings.bestTimeSeconds,
      flaresUsed: 0,
      nearDistrict: 'South Town Approach',
      mapOpen: false,
      inventoryOpen: false,
      activeNote: null,
      collectedNotes: [],
      muted: settings.muted,
      sensitivity: settings.sensitivity,
      webglError:
        'WebGL is unavailable in this browser session. Enable hardware acceleration to enter Ashenhollow.',
    });
    return {
      startGame: () => {},
      resumeGame: () => {},
      pauseGame: () => {},
      restartGame: () => {},
      returnToTitle: () => {},
      toggleMute: () => {},
      setSensitivity: () => {},
      toggleMap: () => {},
      toggleInventory: () => {},
      closeNote: () => {},
      openNote: () => {},
      useBandage: () => {},
      useBattery: () => {},
      requestPointerLock: () => {},
      setVirtualMove: () => {},
      setVirtualSprint: () => {},
      setVirtualCrouch: () => {},
      setVirtualInteract: () => {},
      setVirtualJumpOrBreath: () => {},
      setVirtualLean: () => {},
      triggerFlashlight: () => {},
      triggerFlare: () => {},
      triggerBottle: () => {},
      dispose: () => {},
    };
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(
    mountEl.clientWidth || window.innerWidth,
    mountEl.clientHeight || window.innerHeight,
  );

  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.touchAction = 'none';
  mountEl.appendChild(canvas);

  // Scene, fog & studio IBL environment
  const scene = new THREE.Scene();
  scene.background = _skyNight.clone();
  scene.fog = new THREE.FogExp2(0x06090f, 0.022);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.14;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    68,
    (mountEl.clientWidth || window.innerWidth) /
      Math.max(1, mountEl.clientHeight || window.innerHeight),
    0.08,
    520,
  );
  scene.add(camera);

  // Post-processing cinematic pipeline (Bloom + Film Grain + Vignette + Chromatic Aberration)
  const postPipeline = createPostPipeline(renderer, scene, camera, isSoftwareGl);

  // Balanced Stormy Nocturnal Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0x3a5273, 0x0e1312, 0.44);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x7d9ec4, 0.62);
  moonLight.position.set(-84, 118, -148);
  moonLight.castShadow = !isSoftwareGl;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 15;
  moonLight.shadow.camera.far = 380;
  const d = 148;
  moonLight.shadow.camera.left = -d;
  moonLight.shadow.camera.right = d;
  moonLight.shadow.camera.top = d;
  moonLight.shadow.camera.bottom = -d;
  moonLight.shadow.bias = -0.0005;
  moonLight.shadow.normalBias = 0.02;
  scene.add(moonLight);

  // Build PBR Materials, World, Stalker, Hands, Rain & Audio
  const mats: MaterialLibrary = createMaterialLibrary(renderer, isSoftwareGl);
  const world: WorldData = buildOpenWorld(scene, mats, isSoftwareGl);
  const stalker = new StalkerEntity(scene, world);
  const audio = new HorrorAudioEngine(settings.muted);
  const hands = new FirstPersonHands(camera);
  const rainSystem = createRainSystem(scene, isSoftwareGl);

  // Tactical Flashlight Rig (IES Cookie Pattern + Warm Halogen SpotLight + Close Bounce)
  const cookieTex = createFlashlightCookieTexture();
  const flashlight = new THREE.SpotLight(0xfff1d6, 40, 58, Math.PI / 4.2, 0.48, 1.5);
  flashlight.map = cookieTex;
  flashlight.castShadow = !isSoftwareGl;
  flashlight.shadow.mapSize.set(1024, 1024);
  flashlight.shadow.camera.near = 0.35;
  flashlight.shadow.camera.far = 58;
  flashlight.shadow.bias = -0.0004;
  flashlight.shadow.normalBias = 0.02;
  scene.add(flashlight);
  scene.add(flashlight.target);

  const flashlightBounce = new THREE.PointLight(0xd9ccb2, 1.55, 8.0, 1.7);
  scene.add(flashlightBounce);

  // Pooled Emergency Road Flares (max 3 simultaneous)
  const flareGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.3, 8);
  flareGeo.rotateZ(Math.PI / 2);
  const flareMat = new THREE.MeshStandardMaterial({
    color: 0xcc2f24,
    emissive: 0xff3b26,
    emissiveIntensity: 3.2,
    roughness: 0.35,
  });
  const flaresPool: ActiveFlare[] = [];
  for (let i = 0; i < 3; i++) {
    const mesh = new THREE.Mesh(flareGeo, flareMat);
    mesh.visible = false;
    scene.add(mesh);

    const light = new THREE.PointLight(0xff422b, 0, 29, 1.45);
    light.visible = false;
    scene.add(light);

    const sparks: { sprite: THREE.Sprite; vel: THREE.Vector3; life: number }[] = [];
    for (let s = 0; s < 7; s++) {
      const sp = new THREE.Sprite(mats.sparkSprite);
      sp.scale.set(0.22, 0.22, 1);
      sp.visible = false;
      scene.add(sp);
      sparks.push({ sprite: sp, vel: new THREE.Vector3(), life: 0 });
    }

    flaresPool.push({
      active: false,
      mesh,
      light,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 24,
      sparks,
    });
  }

  // Pooled Throwable Distraction Glass Bottles (max 3 simultaneous)
  const bottleBodyGeo = new THREE.CylinderGeometry(0.045, 0.048, 0.2, 8);
  const bottleNeckGeo = new THREE.CylinderGeometry(0.018, 0.04, 0.1, 8);
  const bottleMat = new THREE.MeshStandardMaterial({
    color: 0x457350,
    roughness: 0.2,
    metalness: 0.1,
  });
  const shardSpriteMat = new THREE.SpriteMaterial({
    map: mats.sparkSprite.map,
    color: 0xaee8bd,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  const bottlesPool: ActiveBottle[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const b = new THREE.Mesh(bottleBodyGeo, bottleMat);
    const n = new THREE.Mesh(bottleNeckGeo, bottleMat);
    n.position.y = 0.14;
    g.add(b, n);
    g.visible = false;
    scene.add(g);

    const shards: { sprite: THREE.Sprite; vel: THREE.Vector3 }[] = [];
    for (let s = 0; s < 10; s++) {
      const sp = new THREE.Sprite(shardSpriteMat);
      sp.scale.set(0.14, 0.14, 1);
      sp.visible = false;
      scene.add(sp);
      shards.push({ sprite: sp, vel: new THREE.Vector3() });
    }

    bottlesPool.push({
      active: false,
      shattered: false,
      mesh: g,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      shardLife: 0,
      shards,
    });
  }

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Mutable Simulation State
  let phase: GamePhase = 'title';
  let pointerLocked = false;
  let draggingLook = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let mapOpen = false;
  let inventoryOpen = false;
  let activeNote: LoreNoteDef | null = null;
  let collectedNotes: LoreNoteDef[] = [];
  let muted = settings.muted;
  let sensitivity = settings.sensitivity;
  let bestTimeSeconds = settings.bestTimeSeconds;
  let webglError: string | null = null;

  const playerPos = new THREE.Vector3(0, world.groundHeightAt(0, 118), 118);
  let playerHeightOffset = 0;
  let playerVelY = 0;
  let grounded = true;
  let vaultBoostTimer = 0;
  let yaw = 0;
  let pitch = -0.02;
  let prevYaw = 0;
  let prevPitch = -0.02;
  let flashYaw = 0;
  let flashPitch = -0.02;

  // Survival Stats & Gear
  let health = 100;
  let bleeding = false;
  let bandaging = false;
  let bandageTimer = 0;
  const BANDAGE_DURATION = 2.2;
  let bandages = 2;
  let bottles = 2;
  let batteriesReserve = 0;
  let stamina = 100;
  let exhausted = false;
  let breath = 100;
  let breathGaspCooldown = 0;
  let holdingBreath = false;
  let battery = 100;
  let flashlightOn = true;
  let flares = 3;
  let flaresUsed = 0;

  // Hiding & Posture State
  let hidingWardrobe: WardrobeVisual | null = null;
  let sawPlayerHide = false;
  let crouchBlend = 0;
  let leanDir: -1 | 0 | 1 = 0;
  let leanBlend = 0;
  let walkBobPhase = 0;
  let stepAccum = 0;
  let noiseLevel = 0;
  let radioSignal = 0;
  let dangerIntensity = 0;
  let damageFlash = 0;
  let flareFlash = 0;
  let flareAnim = 0;
  let bottleAnim = 0;
  let cameraShake = 0;
  let hitstopTimer = 0;
  let caughtAnimTimer = 0;

  // Storm Lightning State
  let lightningTimer = 11 + Math.random() * 10;
  let lightningFlash = 0;
  let lightningPulsePhase = 0;
  let thunderDelay = -1;

  // Objective State
  let extractionUnlocked = false;
  let gateOpenBlend = 0;
  let elapsedGameTime = 0;
  let statusNotice: string | null = null;
  let statusNoticeTimer = 0;
  let promptText: string | null = null;
  let promptSubtext: string | null = null;
  let interactProgress = 0;
  let crankingNow = false;
  let relaysRestored = 0;

  // Input Separation: continuous held vs edge-triggered justPressed + mobile virtual inputs
  const held = new Set<string>();
  const justPressed = new Set<string>();
  let virtualMoveX = 0;
  let virtualMoveY = 0;
  let virtualSprint = false;
  let virtualCrouch = false;
  let virtualInteract = false;
  let virtualInteractJustPressed = false;
  let virtualJumpOrBreath = false;
  let virtualJumpJustPressed = false;
  let virtualLean: -1 | 0 | 1 = 0;
  let activeLookTouchId: number | null = null;
  let lastTouchX = 0;
  let lastTouchY = 0;

  const isOverlayOpen = () => mapOpen || inventoryOpen || activeNote !== null;

  const clearVirtualInputs = () => {
    virtualMoveX = 0;
    virtualMoveY = 0;
    virtualSprint = false;
    virtualInteract = false;
    virtualInteractJustPressed = false;
    virtualJumpOrBreath = false;
    virtualJumpJustPressed = false;
    virtualLean = 0;
    activeLookTouchId = null;
  };

  const showNotice = (msg: string, duration = 4.2) => {
    statusNotice = msg;
    statusNoticeTimer = duration;
  };

  const syncDoorCollider = (door: DoorVisual) => {
    if (door.openBlend > 0.45) {
      door.collider.minX = 9999;
      door.collider.maxX = 9999;
      door.collider.minZ = 9999;
      door.collider.maxZ = 9999;
      door.collider.blocksSight = false;
    } else {
      door.collider.minX = door.closedCollider.minX;
      door.collider.maxX = door.closedCollider.maxX;
      door.collider.minZ = door.closedCollider.minZ;
      door.collider.maxZ = door.closedCollider.maxZ;
      door.collider.blocksSight = true;
    }
  };

  const resetRun = () => {
    playerPos.set(0, world.groundHeightAt(0, 118), 118);
    playerHeightOffset = 0;
    playerVelY = 0;
    grounded = true;
    vaultBoostTimer = 0;
    yaw = 0;
    pitch = -0.02;
    prevYaw = 0;
    prevPitch = -0.02;
    flashYaw = 0;
    flashPitch = -0.02;

    health = 100;
    bleeding = false;
    bandaging = false;
    bandageTimer = 0;
    bandages = 2;
    bottles = 2;
    batteriesReserve = 0;
    stamina = 100;
    exhausted = false;
    breath = 100;
    breathGaspCooldown = 0;
    holdingBreath = false;
    battery = 100;
    flashlightOn = true;
    flares = 3;
    flaresUsed = 0;

    hidingWardrobe = null;
    sawPlayerHide = false;
    crouchBlend = 0;
    leanDir = 0;
    leanBlend = 0;
    walkBobPhase = 0;
    stepAccum = 0;
    noiseLevel = 0;
    radioSignal = 0;
    dangerIntensity = 0;
    damageFlash = 0;
    flareFlash = 0;
    flareAnim = 0;
    bottleAnim = 0;
    cameraShake = 0;
    hitstopTimer = 0;
    caughtAnimTimer = 0;
    lightningTimer = 10 + Math.random() * 8;
    lightningFlash = 0;
    thunderDelay = -1;

    extractionUnlocked = false;
    gateOpenBlend = 0;
    elapsedGameTime = 0;
    relaysRestored = 0;
    mapOpen = false;
    inventoryOpen = false;
    activeNote = null;
    collectedNotes = [];
    promptText = null;
    promptSubtext = null;
    interactProgress = 0;
    crankingNow = false;
    clearVirtualInputs();
    virtualCrouch = false;

    // Reset doors
    world.doors.forEach((door) => {
      door.isOpen = false;
      door.openBlend = 0;
      door.hinge.rotation.y = door.closedAngle;
      syncDoorCollider(door);
    });

    // Reset wardrobes
    world.wardrobes.forEach((w) => {
      w.doorOpenBlend = 0;
      w.doorLeft.rotation.y = 0;
      w.doorRight.rotation.y = 0;
    });

    // Reset relays
    world.relays.forEach((r) => {
      r.info.restored = false;
      r.info.progress = 0;
      r.indicatorMat.color.setHex(0xc9352b);
      r.indicatorMat.emissive.setHex(0xd93526);
      r.indicatorMat.emissiveIntensity = 2.2;
      r.lampMat.emissive.setHex(0x000000);
      r.lampMat.emissiveIntensity = 0;
      r.lever.rotation.x = 0.65;
      r.floodLight.color.setHex(0xc9352b);
      r.floodLight.intensity = 1.8;
      r.floodLight.distance = 10;
    });

    // Reset pickups
    world.pickups.forEach((p) => {
      p.info.collected = false;
      p.mesh.visible = true;
    });

    // Reset extraction gate
    world.extractionGateLeft.position.x = 0;
    world.extractionGateRight.position.x = 0;
    world.extractionBeaconLights.forEach((l) => {
      l.color.setHex(0xcc2222);
      l.intensity = 3.5;
      l.distance = 22;
    });
    world.extractionLampMats.forEach((m) => {
      m.color.setHex(0xaa2424);
      m.emissive.setHex(0xcc2222);
      m.emissiveIntensity = 1.8;
    });

    // Clear active flares & bottles
    flaresPool.forEach((f) => {
      f.active = false;
      f.mesh.visible = false;
      f.light.visible = false;
      f.light.intensity = 0;
      f.sparks.forEach((s) => (s.sprite.visible = false));
    });
    bottlesPool.forEach((b) => {
      b.active = false;
      b.shattered = false;
      b.mesh.visible = false;
      b.shards.forEach((s) => (s.sprite.visible = false));
    });

    stalker.reset();
    showNotice('Restore all 4 power relays. Enter houses, close doors, and hide if hunted.', 5.8);
  };

  const throwFlare = () => {
    if (hidingWardrobe) {
      showNotice('Exit the wardrobe before throwing a flare.', 2.2);
      return;
    }
    if (flares <= 0) {
      showNotice('No emergency flares remaining — scavenge houses and landmarks.', 2.5);
      return;
    }
    const slot = flaresPool.find((f) => !f.active) || flaresPool[0];
    flares -= 1;
    flaresUsed += 1;
    flareFlash = 0.85;
    flareAnim = 1.0;
    cameraShake = Math.max(cameraShake, 0.08);
    audio.playFlareIgnite();

    camera.getWorldDirection(_lookDir);
    slot.active = true;
    slot.life = slot.maxLife;
    slot.pos.copy(camera.position).addScaledVector(_lookDir, 0.72);
    slot.vel.copy(_lookDir).multiplyScalar(13.8);
    slot.vel.y += 3.2;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
    slot.light.position.copy(slot.pos);
    slot.light.visible = true;
    slot.light.intensity = 22;

    slot.sparks.forEach((s) => {
      s.sprite.visible = true;
      s.sprite.position.copy(slot.pos);
      s.life = Math.random() * 0.6;
      s.vel.set(
        (Math.random() - 0.5) * 1.6,
        1.4 + Math.random() * 1.8,
        (Math.random() - 0.5) * 1.6,
      );
    });

    const recoiled = stalker.triggerFlareRecoil(slot.pos.x, slot.pos.z, () => {
      audio.playStalkerRecoil();
      showNotice('The flare forced the Stalker back into the storm.', 3.2);
    });
    if (!recoiled) {
      stalker.notifySound(slot.pos.x, slot.pos.z, 46, true);
    }
  };

  const throwBottle = () => {
    if (hidingWardrobe) {
      showNotice('Exit the wardrobe before throwing a distraction bottle.', 2.2);
      return;
    }
    if (bottles <= 0) {
      showNotice('No glass bottles left — search porches and house interiors.', 2.5);
      return;
    }
    const slot = bottlesPool.find((b) => !b.active) || bottlesPool[0];
    bottles -= 1;
    bottleAnim = 1.0;

    camera.getWorldDirection(_lookDir);
    slot.active = true;
    slot.shattered = false;
    slot.shardLife = 0;
    slot.pos.copy(camera.position).addScaledVector(_lookDir, 0.65);
    slot.vel.copy(_lookDir).multiplyScalar(16.2);
    slot.vel.y += 3.8;
    slot.mesh.position.copy(slot.pos);
    slot.mesh.visible = true;
    slot.shards.forEach((s) => (s.sprite.visible = false));
  };

  const startBandage = () => {
    if (bandaging) return;
    if (bandages <= 0) {
      showNotice('No bandages remaining — search houses for first-aid supplies.', 2.6);
      return;
    }
    if (health >= 99 && !bleeding) {
      showNotice('No wounds require bandaging.', 2.2);
      return;
    }
    bandaging = true;
    bandageTimer = BANDAGE_DURATION;
    audio.playBandageWrap();
    showNotice('Wrapping gauze bandage...', 2.2);
  };

  const loadReserveBattery = () => {
    if (batteriesReserve <= 0) {
      showNotice('No spare battery cells in backpack.', 2.4);
      return;
    }
    if (battery >= 98) {
      showNotice('Flashlight battery is already full.', 2.2);
      return;
    }
    batteriesReserve -= 1;
    battery = Math.min(100, battery + 50);
    audio.playPickup();
    showNotice(`Loaded spare battery cell (${Math.round(battery)}%).`, 2.6);
    pushHud();
  };

  const requestLock = () => {
    try {
      if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
        const res = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback drag-to-look remains active
    }
  };

  const exitLock = () => {
    try {
      if (document.pointerLockElement === canvas && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  };

  const pushHud = () => {
    const headingDeg = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
    onHudUpdate({
      phase,
      pointerLocked,
      relaysRestored,
      totalRelays: world.relays.length,
      relays: world.relays.map((r) => ({ ...r.info })),
      extractionUnlocked,
      extractionPos: { x: world.extractionPos.x, z: world.extractionPos.z },
      playerX: playerPos.x,
      playerZ: playerPos.z,
      headingDeg,
      health: Math.round(health),
      bleeding,
      bandaging,
      bandageProgress: bandaging ? 1 - bandageTimer / BANDAGE_DURATION : 0,
      battery: Math.round(battery),
      batteriesReserve,
      flashlightOn: flashlightOn && battery > 0.2,
      flares,
      bandages,
      bottles,
      stamina: Math.round(stamina),
      breath: Math.round(breath),
      isHiding: hidingWardrobe !== null,
      holdingBreath,
      isIndoors: world.isIndoorsAt(playerPos.x, playerPos.z),
      crouching: crouchBlend > 0.45,
      leanDir,
      noiseLevel,
      radioSignal,
      dangerIntensity,
      damageFlash,
      flareFlash,
      lightningFlash,
      promptText,
      promptSubtext,
      interactProgress,
      statusNotice,
      elapsedSeconds: elapsedGameTime,
      bestTimeSeconds,
      flaresUsed,
      nearDistrict: world.districtAt(playerPos.x, playerPos.z),
      mapOpen,
      inventoryOpen,
      activeNote,
      collectedNotes: [...collectedNotes],
      muted,
      sensitivity,
      webglError,
    });
  };

  // Event Listeners
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.code === 'Tab' || e.code === 'Space') && phase === 'playing') {
      e.preventDefault();
    }
    if (!held.has(e.code)) {
      justPressed.add(e.code);
    }
    held.add(e.code);

    if (phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      api.startGame();
    } else if (e.code === 'Escape') {
      if (phase === 'playing') {
        if (activeNote) {
          api.closeNote();
        } else if (inventoryOpen) {
          api.toggleInventory();
        } else if (mapOpen) {
          mapOpen = false;
          pushHud();
        } else {
          api.pauseGame();
        }
      } else if (phase === 'paused') {
        api.resumeGame();
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    held.delete(e.code);
  };

  const onBlur = () => {
    held.clear();
    justPressed.clear();
    draggingLook = false;
    clearVirtualInputs();
  };

  const applyLookDelta = (dx: number, dy: number, factor: number) => {
    if (hidingWardrobe) {
      // Constrain head turn inside slatted wardrobe (±32° yaw, ±22° pitch)
      const desired = yaw - dx * factor;
      let delta = desired - hidingWardrobe.lookYaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      yaw = hidingWardrobe.lookYaw + THREE.MathUtils.clamp(delta, -0.56, 0.56);
      pitch = THREE.MathUtils.clamp(pitch - dy * factor, -0.38, 0.38);
    } else {
      yaw -= dx * factor;
      pitch = THREE.MathUtils.clamp(pitch - dy * factor, -1.25, 1.25);
    }
  };

  const onTouchStart = (e: TouchEvent) => {
    if (phase !== 'playing' || isOverlayOpen()) return;
    audio.init();
    if (activeLookTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      activeLookTouchId = t.identifier;
      lastTouchX = t.clientX;
      lastTouchY = t.clientY;
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (phase !== 'playing' || isOverlayOpen() || activeLookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === activeLookTouchId) {
        const dx = t.clientX - lastTouchX;
        const dy = t.clientY - lastTouchY;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;
        applyLookDelta(dx, dy, 0.0052 * sensitivity);
        break;
      }
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (activeLookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === activeLookTouchId) {
        activeLookTouchId = null;
        break;
      }
    }
  };

  const onMouseMove = (e: MouseEvent) => {
    if (phase !== 'playing' || isOverlayOpen()) return;
    if (document.pointerLockElement === canvas) {
      applyLookDelta(e.movementX, e.movementY, 0.0021 * sensitivity);
    } else if (draggingLook) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      applyLookDelta(dx, dy, 0.0042 * sensitivity);
    }
  };

  const onMouseDown = (e: MouseEvent) => {
    if (phase !== 'playing' || isOverlayOpen()) return;
    audio.init();
    if (e.button === 0) {
      draggingLook = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    } else if (e.button === 2) {
      justPressed.add('MouseRight');
    }
  };

  const onMouseUp = () => {
    draggingLook = false;
  };

  const onContextMenu = (e: MouseEvent) => {
    if (phase === 'playing') e.preventDefault();
  };

  const onPointerLockChange = () => {
    pointerLocked = document.pointerLockElement === canvas;
    pushHud();
  };

  const onResize = () => {
    const w = mountEl.clientWidth || window.innerWidth;
    const h = Math.max(1, mountEl.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    postPipeline.setSize(w, h);
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    webglError = 'Graphics context was temporarily interrupted.';
    pushHud();
  };

  const onContextRestored = () => {
    webglError = null;
    pushHud();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: true });
  canvas.addEventListener('touchend', onTouchEnd, { passive: true });
  canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });
  canvas.addEventListener('contextmenu', onContextMenu);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  window.addEventListener('resize', onResize);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  // Simulation Loop with Software-WebGL Pacing
  let disposed = false;
  let frameId = 0;
  let lastTimestamp = performance.now();
  let totalElapsed = 0;
  let hudAccum = 0;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  const updateWorldAtmosphere = (dt: number, t: number) => {
    // 1. Storm Lightning & Rolling Thunder
    lightningTimer -= dt;
    if (lightningTimer <= 0) {
      lightningTimer = 14 + Math.random() * 16;
      lightningPulsePhase = 0.52;
      thunderDelay = 1.1 + Math.random() * 1.4;
    }
    if (lightningPulsePhase > 0) {
      lightningPulsePhase = Math.max(0, lightningPulsePhase - dt);
      // Double-strike photographic lightning envelope
      const p = 0.52 - lightningPulsePhase;
      const strike1 = p < 0.14 ? Math.sin((p / 0.14) * Math.PI) : 0;
      const strike2 = p > 0.22 && p < 0.44 ? Math.sin(((p - 0.22) / 0.22) * Math.PI) * 0.78 : 0;
      lightningFlash = Math.max(strike1, strike2);
    } else {
      lightningFlash = THREE.MathUtils.damp(lightningFlash, 0, 12, dt);
    }
    if (thunderDelay > 0) {
      thunderDelay -= dt;
      if (thunderDelay <= 0) {
        thunderDelay = -1;
        if (phase === 'playing') {
          audio.playThunder(0.75 + Math.random() * 0.25);
          cameraShake = Math.max(cameraShake, 0.05);
        }
      }
    }

    moonLight.intensity = 0.62 + lightningFlash * 4.4;
    hemiLight.intensity = 0.44 + lightningFlash * 1.35;
    _skyTemp.copy(_skyNight).lerp(_skyLightning, lightningFlash * 0.8);
    (scene.background as THREE.Color).copy(_skyTemp);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_skyTemp);
    }

    // 2. Heavy Rainstorm Streak Particles (masked indoors)
    rainSystem.update(
      dt,
      camera.position.x,
      camera.position.y,
      camera.position.z,
      world.indoorZones,
      lightningFlash,
    );

    // 3. Hinged Wooden Doors Smooth Swing & Collider Sync
    for (let i = 0; i < world.doors.length; i++) {
      const door = world.doors[i];
      const target = door.isOpen ? 1 : 0;
      if (Math.abs(door.openBlend - target) > 0.002) {
        door.openBlend = THREE.MathUtils.damp(door.openBlend, target, 7.5, dt);
        door.hinge.rotation.y = THREE.MathUtils.lerp(
          door.closedAngle,
          door.openAngle,
          door.openBlend,
        );
        syncDoorCollider(door);
      }
    }

    // 4. Wardrobe Twin Doors Smooth Animation
    for (let i = 0; i < world.wardrobes.length; i++) {
      const w = world.wardrobes[i];
      const target = w.doorOpenBlend;
      const desiredAngle = target * 1.35;
      w.doorLeft.rotation.y = THREE.MathUtils.damp(w.doorLeft.rotation.y, -desiredAngle, 9, dt);
      w.doorRight.rotation.y = THREE.MathUtils.damp(w.doorRight.rotation.y, desiredAngle, 9, dt);
      if (w.doorOpenBlend > 0.01 && hidingWardrobe !== w) {
        w.doorOpenBlend = Math.max(0, w.doorOpenBlend - dt * 0.45);
      }
    }

    // 5. Drifting Mist Sprites
    for (let i = 0; i < world.mistSprites.length; i++) {
      const m = world.mistSprites[i];
      m.sprite.position.x = m.baseX + Math.sin(t * m.speed + m.phase) * 4.5;
      m.sprite.position.z = m.baseZ + Math.cos(t * m.speed * 0.8 + m.phase) * 3.8;
    }

    // 6. Sputtering Streetlamp near Town Square
    const flick =
      Math.sin(t * 23.0) * Math.sin(t * 7.3) > 0.62
        ? 0.6 + Math.random() * 1.4
        : 5.2 + Math.sin(t * 4.2) * 0.4;
    world.flickerLampLight.intensity = flick;
    world.flickerLampMat.emissiveIntensity = flick * 0.42;

    // 7. Extraction Gate Sliding Open
    if (extractionUnlocked && gateOpenBlend < 1) {
      gateOpenBlend = Math.min(1, gateOpenBlend + dt * 0.38);
      const slide = THREE.MathUtils.smoothstep(gateOpenBlend, 0, 1) * 4.6;
      world.extractionGateLeft.position.x = -slide;
      world.extractionGateRight.position.x = slide;
    }

    // 8. Active Road Flares Physics & Flicker
    for (let i = 0; i < flaresPool.length; i++) {
      const f = flaresPool[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.mesh.visible = false;
        f.light.visible = false;
        f.light.intensity = 0;
        f.sparks.forEach((s) => (s.sprite.visible = false));
        continue;
      }

      f.vel.y -= 18 * dt;
      f.pos.addScaledVector(f.vel, dt);
      const gy = world.groundHeightAt(f.pos.x, f.pos.z) + 0.08;
      if (f.pos.y <= gy) {
        f.pos.y = gy;
        if (Math.abs(f.vel.y) > 1.2) {
          f.vel.y = -f.vel.y * 0.34;
          f.vel.x *= 0.55;
          f.vel.z *= 0.55;
        } else {
          f.vel.y = 0;
          f.vel.x *= Math.exp(-6 * dt);
          f.vel.z *= Math.exp(-6 * dt);
        }
      }

      f.mesh.position.copy(f.pos);
      if (f.vel.lengthSq() > 0.2) {
        f.mesh.rotation.x += dt * 7;
        f.mesh.rotation.z += dt * 5;
      }

      const fade = Math.min(1, f.life / 3.5);
      const flicker = 0.85 + Math.sin(t * 36 + i * 2.1) * 0.12 + Math.random() * 0.14;
      f.light.position.set(f.pos.x, f.pos.y + 0.4, f.pos.z);
      f.light.intensity = 22 * fade * flicker;

      if (f.life > f.maxLife - 4.0) {
        stalker.triggerFlareRecoil(f.pos.x, f.pos.z, () => {
          audio.playStalkerRecoil();
          showNotice('The flare forced the Stalker back into the storm.', 3.2);
        });
      }

      for (let s = 0; s < f.sparks.length; s++) {
        const sp = f.sparks[s];
        sp.life -= dt;
        if (sp.life <= 0) {
          sp.life = 0.35 + Math.random() * 0.45;
          sp.sprite.position.copy(f.pos);
          sp.vel.set(
            (Math.random() - 0.5) * 1.4,
            1.3 + Math.random() * 1.9,
            (Math.random() - 0.5) * 1.4,
          );
        } else {
          sp.sprite.position.addScaledVector(sp.vel, dt);
          sp.vel.y -= 2.2 * dt;
        }
        sp.sprite.material.opacity = fade * 0.9;
      }
    }

    // 9. Throwable Distraction Glass Bottles Physics & Shatter Burst
    for (let i = 0; i < bottlesPool.length; i++) {
      const b = bottlesPool[i];
      if (!b.active) continue;

      if (!b.shattered) {
        b.vel.y -= 20 * dt;
        b.pos.addScaledVector(b.vel, dt);
        b.mesh.position.copy(b.pos);
        b.mesh.rotation.x += dt * 9;
        b.mesh.rotation.z += dt * 6;

        const gy = world.groundHeightAt(b.pos.x, b.pos.z) + 0.08;
        let hitObstacle = b.pos.y <= gy;
        if (!hitObstacle) {
          for (let c = 0; c < world.boxColliders.length; c++) {
            const box = world.boxColliders[c];
            if (
              b.pos.x > box.minX &&
              b.pos.x < box.maxX &&
              b.pos.z > box.minZ &&
              b.pos.z < box.maxZ &&
              b.pos.y < gy + 3.8
            ) {
              hitObstacle = true;
              break;
            }
          }
        }

        if (hitObstacle) {
          b.shattered = true;
          b.mesh.visible = false;
          b.shardLife = 0.65;
          const distToPlayer = Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z);
          audio.playBottleShatter(distToPlayer);
          // Loud glass shatter lures the Hunter away from you!
          stalker.notifySound(b.pos.x, b.pos.z, 56, true);
          for (let s = 0; s < b.shards.length; s++) {
            const sh = b.shards[s];
            sh.sprite.visible = true;
            sh.sprite.position.copy(b.pos);
            sh.vel.set(
              (Math.random() - 0.5) * 4.5,
              1.6 + Math.random() * 2.8,
              (Math.random() - 0.5) * 4.5,
            );
          }
        }
      } else {
        b.shardLife -= dt;
        if (b.shardLife <= 0) {
          b.active = false;
          b.shards.forEach((s) => (s.sprite.visible = false));
        } else {
          for (let s = 0; s < b.shards.length; s++) {
            const sh = b.shards[s];
            sh.vel.y -= 14 * dt;
            sh.sprite.position.addScaledVector(sh.vel, dt);
          }
        }
      }
    }
  };

  const resolvePlayerCollision = (
    nx: number,
    nz: number,
    allowVaultPass: boolean,
  ): { x: number; z: number; hitVaultable: boolean } => {
    const pRadius = 0.48;
    let x = nx;
    let z = nz;
    let hitVaultable = false;

    for (let i = 0; i < world.boxColliders.length; i++) {
      const b = world.boxColliders[i];
      if (allowVaultPass && b.vaultable) continue;
      const cx = THREE.MathUtils.clamp(x, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
      const dx = x - cx;
      const dz = z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < pRadius * pRadius) {
        if (b.vaultable) hitVaultable = true;
        const d = Math.sqrt(dSq) || 0.0001;
        x = cx + (dx / d) * pRadius;
        z = cz + (dz / d) * pRadius;
      }
    }

    for (let i = 0; i < world.circleColliders.length; i++) {
      const c = world.circleColliders[i];
      if (allowVaultPass && c.vaultable) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      const minDist = pRadius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist) {
        if (c.vaultable) hitVaultable = true;
        const d = Math.sqrt(dSq) || 0.0001;
        x = c.x + (dx / d) * minDist;
        z = c.z + (dz / d) * minDist;
      }
    }

    if (!extractionUnlocked && z < world.extractionPos.z + 1.5 && Math.abs(x) < 6.2) {
      z = world.extractionPos.z + 1.5;
    }

    const r = Math.hypot(x, z);
    if (r > world.playableRadius) {
      x = (x / r) * world.playableRadius;
      z = (z / r) * world.playableRadius;
    }

    return { x, z, hitVaultable };
  };

  const clampLeanCamera = (baseX: number, baseZ: number, offsetX: number, offsetZ: number): [number, number] => {
    // Prevent leaning camera through solid walls
    const testX = baseX + offsetX;
    const testZ = baseZ + offsetZ;
    for (let i = 0; i < world.boxColliders.length; i++) {
      const b = world.boxColliders[i];
      if (b.vaultable) continue;
      const cx = THREE.MathUtils.clamp(testX, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(testZ, b.minZ, b.maxZ);
      const dSq = (testX - cx) * (testX - cx) + (testZ - cz) * (testZ - cz);
      if (dSq < 0.28 * 0.28) {
        return [baseX, baseZ];
      }
    }
    return [testX, testZ];
  };

  const updatePlaying = (dt: number) => {
    if (hitstopTimer > 0) {
      hitstopTimer -= dt;
      return;
    }

    // Pause active simulation while reading a lore note or managing inventory backpack
    if (inventoryOpen || activeNote) {
      if (justPressed.has('KeyI') || justPressed.has('Digit4')) {
        if (activeNote) api.closeNote();
        else api.toggleInventory();
      }
      justPressed.clear();
      virtualInteractJustPressed = false;
      virtualJumpJustPressed = false;
      return;
    }

    elapsedGameTime += dt;
    flareFlash = Math.max(0, flareFlash - dt * 1.9);
    damageFlash = Math.max(0, damageFlash - dt * 1.5);
    flareAnim = Math.max(0, flareAnim - dt * 2.4);
    bottleAnim = Math.max(0, bottleAnim - dt * 2.4);
    cameraShake = Math.max(0, cameraShake - dt * 1.8);
    breathGaspCooldown = Math.max(0, breathGaspCooldown - dt);
    vaultBoostTimer = Math.max(0, vaultBoostTimer - dt);

    if (statusNoticeTimer > 0) {
      statusNoticeTimer -= dt;
      if (statusNoticeTimer <= 0) statusNotice = null;
    }

    // Slow bleeding drain (never drains below 15 HP on its own; keeps pressure high without unfair off-screen death)
    if (bleeding && !bandaging) {
      health = Math.max(15, health - dt * 0.75);
    }

    // Bandaging progress timer
    if (bandaging) {
      bandageTimer -= dt;
      if (bandageTimer <= 0) {
        bandaging = false;
        bandages = Math.max(0, bandages - 1);
        health = Math.min(100, health + 55);
        bleeding = false;
        showNotice(`Wound dressed (${Math.round(health)}% Health).`, 2.8);
        pushHud();
      }
    }

    // Edge-triggered actions
    if (justPressed.has('KeyF') || justPressed.has('MouseLeft')) {
      if (battery > 0.2) {
        flashlightOn = !flashlightOn;
        audio.playFlashlightClick(flashlightOn);
      } else if (batteriesReserve > 0) {
        loadReserveBattery();
        flashlightOn = true;
        audio.playFlashlightClick(true);
      } else {
        flashlightOn = false;
        audio.playFlashlightClick(false);
        showNotice('Flashlight battery depleted — search houses for spare cells.', 2.6);
      }
    }
    if (justPressed.has('KeyG') || justPressed.has('MouseRight') || justPressed.has('Digit2')) {
      throwFlare();
    }
    if (justPressed.has('KeyT') || justPressed.has('Digit3')) {
      throwBottle();
    }
    if (justPressed.has('KeyH') || justPressed.has('Digit1')) {
      startBandage();
    }
    if (justPressed.has('KeyI') || justPressed.has('Digit4')) {
      api.toggleInventory();
      justPressed.clear();
      return;
    }
    if (justPressed.has('Tab')) {
      api.toggleMap();
    }
    if (justPressed.has('KeyM')) {
      api.toggleMute();
    }

    const interactPressedEdge = justPressed.has('KeyE') || virtualInteractJustPressed;
    const jumpPressedEdge = justPressed.has('Space') || virtualJumpJustPressed;
    justPressed.clear();
    virtualInteractJustPressed = false;
    virtualJumpJustPressed = false;

    // Lean-Peek Left (Q) / Right (V)
    if (hidingWardrobe) {
      leanDir = 0;
    } else if (virtualLean !== 0) {
      leanDir = virtualLean;
    } else if (held.has('KeyQ') && !held.has('KeyV')) {
      leanDir = -1;
    } else if (held.has('KeyV') && !held.has('KeyQ')) {
      leanDir = 1;
    } else {
      leanDir = 0;
    }
    leanBlend = THREE.MathUtils.damp(leanBlend, leanDir, 10, dt);

    // Movement, Jump, Vault & Hiding Kinematics
    const wantsCrouch =
      !hidingWardrobe &&
      (virtualCrouch || held.has('KeyC') || held.has('ControlLeft') || held.has('ControlRight'));

    const keyMoveF =
      (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) -
      (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
    const keyMoveR =
      (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) -
      (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
    const moveF = THREE.MathUtils.clamp(keyMoveF + virtualMoveY, -1, 1);
    const moveR = THREE.MathUtils.clamp(keyMoveR + virtualMoveX, -1, 1);
    const isMovingInput =
      !mapOpen && !hidingWardrobe && (Math.abs(moveF) > 0.08 || Math.abs(moveR) > 0.08);

    const wantsSprint =
      isMovingInput &&
      !wantsCrouch &&
      !bandaging &&
      (virtualSprint || held.has('ShiftLeft') || held.has('ShiftRight')) &&
      !exhausted &&
      stamina > 3;

    crouchBlend = THREE.MathUtils.damp(crouchBlend, wantsCrouch ? 1 : 0, 10, dt);

    if (wantsSprint) {
      stamina = Math.max(0, stamina - dt * 21);
      if (stamina <= 0.5) exhausted = true;
    } else {
      stamina = Math.min(100, stamina + dt * (isMovingInput ? 11 : 18));
      if (exhausted && stamina > 28) exhausted = false;
    }

    _forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    _right.set(Math.cos(yaw), 0, -Math.sin(yaw));

    let targetNoise = 0.05;

    if (hidingWardrobe) {
      // Hiding inside slatted wardrobe: hold Space to hold breath!
      const wantsHoldBreath =
        (held.has('Space') || virtualJumpOrBreath) && breathGaspCooldown <= 0 && breath > 1;
      if (wantsHoldBreath) {
        holdingBreath = true;
        breath = Math.max(0, breath - dt * 11.8);
        targetNoise = 0.02;
        if (breath <= 0.5) {
          holdingBreath = false;
          breathGaspCooldown = 3.2;
          audio.playBreathGasp();
          targetNoise = 0.72;
          stalker.notifySound(playerPos.x, playerPos.z, 18, false);
          showNotice('You gasped for air!', 2.2);
        }
      } else {
        holdingBreath = false;
        breath = Math.min(100, breath + dt * 22);
        targetNoise = bleeding ? 0.24 : 0.08;
      }

      playerPos.copy(hidingWardrobe.hidePos);
      playerHeightOffset = 0;
      playerVelY = 0;
      grounded = true;
    } else {
      holdingBreath = false;
      breath = Math.min(100, breath + dt * 28);

      let speed = 4.25;
      if (bandaging) speed = 2.0;
      else if (wantsCrouch) speed = 2.15;
      else if (wantsSprint) speed = 7.1;
      if (bleeding) speed *= 0.9;

      _move.set(0, 0, 0);
      let collidedVaultable = false;
      if (isMovingInput) {
        _move.addScaledVector(_forward, moveF).addScaledVector(_right, moveR);
        if (_move.lengthSq() > 0.001) {
          _move.normalize().multiplyScalar(speed * dt);
          const allowVault = playerHeightOffset > 0.32 || vaultBoostTimer > 0;
          const res = resolvePlayerCollision(
            playerPos.x + _move.x,
            playerPos.z + _move.z,
            allowVault,
          );
          collidedVaultable = res.hitVaultable;
          playerPos.set(res.x, world.groundHeightAt(res.x, res.z), res.z);
        }
      }

      // Jump & Low-Obstacle Vaulting
      if (jumpPressedEdge && grounded && !wantsCrouch && !mapOpen) {
        if (stamina >= 12) {
          grounded = false;
          playerVelY = collidedVaultable ? 8.3 : 7.3;
          stamina = Math.max(0, stamina - 12);
          if (collidedVaultable) {
            vaultBoostTimer = 0.42;
            showNotice('Vaulted obstacle.', 1.4);
          }
        }
      }

      if (!grounded) {
        playerVelY -= 21.5 * dt;
        playerHeightOffset += playerVelY * dt;
        if (playerHeightOffset <= 0) {
          playerHeightOffset = 0;
          const impactSpeed = Math.abs(playerVelY);
          playerVelY = 0;
          grounded = true;
          if (impactSpeed > 4.2) {
            audio.playLandThud(Math.min(1, impactSpeed / 9));
            cameraShake = Math.max(cameraShake, 0.06);
            targetNoise = Math.max(targetNoise, 0.72);
            stalker.notifySound(playerPos.x, playerPos.z, 24, false);
          }
        }
      }

      // Footstep Audio & Surface Acoustic Emission
      if (isMovingInput && grounded) {
        const bobFreq = wantsSprint ? 12.2 : wantsCrouch ? 5.2 : 8.2;
        walkBobPhase += dt * bobFreq;
        stepAccum += dt * (wantsSprint ? 2.85 : wantsCrouch ? 1.15 : 1.85);
        targetNoise = Math.max(targetNoise, wantsSprint ? 0.92 : wantsCrouch ? 0.16 : 0.48);

        if (stepAccum >= 1) {
          stepAccum -= 1;
          const surf = world.surfaceAt(playerPos.x, playerPos.z);
          audio.playFootstep(surf, targetNoise);
          const hearRadius = wantsSprint ? 40 : wantsCrouch ? 5.5 : 17;
          stalker.notifySound(playerPos.x, playerPos.z, hearRadius, wantsSprint);
        }
      } else {
        stepAccum = Math.min(stepAccum, 0.75);
      }
    }

    // =========================================================================
    // INTERACTABLES: EXIT WARDROBE -> PICKUPS -> DOORS -> ENTER WARDROBE -> RELAYS
    // =========================================================================
    promptText = null;
    promptSubtext = null;
    interactProgress = 0;
    crankingNow = false;
    let handledInteract = false;

    if (hidingWardrobe) {
      promptText = 'Press E — Exit Wardrobe';
      promptSubtext = holdingBreath
        ? 'Holding Breath — Stay Dark & Silent'
        : 'Hold Space — Hold Breath (Turn Off Flashlight)';
      if (interactPressedEdge) {
        const w = hidingWardrobe;
        hidingWardrobe = null;
        sawPlayerHide = false;
        w.doorOpenBlend = 0.85;
        playerPos.copy(w.exitPos);
        yaw = w.lookYaw;
        audio.playDoorCreak(true, false);
        handledInteract = true;
      }
    }

    // 1) Pickups (Batteries, Flares, Bandages, Bottles, Lore Notes)
    if (!handledInteract && !hidingWardrobe) {
      for (let i = 0; i < world.pickups.length; i++) {
        const p = world.pickups[i];
        if (p.info.collected) continue;
        const d = Math.hypot(p.info.x - playerPos.x, p.info.z - playerPos.z);
        if (d < 2.55) {
          if (p.info.kind === 'battery') {
            promptText = 'Press E — Take Flashlight Battery';
            promptSubtext = battery < 75 ? '+50% Charge' : 'Store in Backpack';
          } else if (p.info.kind === 'flare') {
            promptText = 'Press E — Take Emergency Flare';
            promptSubtext = '+1 Road Flare';
          } else if (p.info.kind === 'bandage') {
            promptText = 'Press E — Take Medical Bandage';
            promptSubtext = '+1 Gauze Roll (Press 1 or H to heal)';
          } else if (p.info.kind === 'bottle') {
            promptText = 'Press E — Take Glass Bottle';
            promptSubtext = '+1 Distraction Bottle (Press 3 or T)';
          } else if (p.info.kind === 'note') {
            const noteDef = TOWN_LORE_NOTES.find((n) => n.id === p.info.noteId);
            promptText = `Press E — Read "${noteDef ? noteDef.title : 'Note'}"`;
            promptSubtext = 'Town Survivor Note';
          }

          if (interactPressedEdge) {
            p.info.collected = true;
            p.mesh.visible = false;
            if (p.info.kind === 'note') {
              audio.playPaperRustle();
              const noteDef = TOWN_LORE_NOTES.find((n) => n.id === p.info.noteId);
              if (noteDef) {
                if (!collectedNotes.some((n) => n.id === noteDef.id)) {
                  collectedNotes.push(noteDef);
                }
                activeNote = noteDef;
                clearVirtualInputs();
                exitLock();
                pushHud();
              }
            } else {
              audio.playPickup();
              if (p.info.kind === 'battery') {
                if (battery < 75) {
                  battery = Math.min(100, battery + 50);
                  showNotice('Loaded fresh flashlight cell (+50% battery).', 2.6);
                } else {
                  batteriesReserve += 1;
                  showNotice('Stowed spare battery cell in backpack.', 2.6);
                }
              } else if (p.info.kind === 'flare') {
                flares += 1;
                showNotice('Picked up an emergency road flare.', 2.4);
              } else if (p.info.kind === 'bandage') {
                bandages += 1;
                showNotice('Picked up a medical gauze bandage.', 2.4);
              } else if (p.info.kind === 'bottle') {
                bottles += 1;
                showNotice('Picked up a glass distraction bottle.', 2.4);
              }
            }
            handledInteract = true;
          }
          break;
        }
      }
    }

    // 2) Hinged Building Doors
    if (!handledInteract && !hidingWardrobe && !promptText) {
      for (let i = 0; i < world.doors.length; i++) {
        const door = world.doors[i];
        const d = Math.hypot(door.worldPos.x - playerPos.x, door.worldPos.z - playerPos.z);
        if (d < 2.65) {
          promptText = `Press E — ${door.isOpen ? 'Close' : 'Open'} ${door.label}`;
          promptSubtext = door.isOpen
            ? 'Closing slows the Stalker & blocks sight'
            : 'Enter building for cover & supplies';
          if (interactPressedEdge) {
            door.isOpen = !door.isOpen;
            audio.playDoorCreak(door.isOpen, false);
            stalker.notifySound(door.worldPos.x, door.worldPos.z, 18, false);
            handledInteract = true;
          }
          break;
        }
      }
    }

    // 3) Hiding Wardrobes
    if (!handledInteract && !hidingWardrobe && !promptText) {
      for (let i = 0; i < world.wardrobes.length; i++) {
        const w = world.wardrobes[i];
        const d = Math.hypot(w.exitPos.x - playerPos.x, w.exitPos.z - playerPos.z);
        if (d < 2.35) {
          promptText = `Press E — Hide in ${w.label}`;
          promptSubtext = 'Turn off light & hold Space if it checks the room';
          if (interactPressedEdge) {
            sawPlayerHide = stalker.canSeePoint(playerPos.x, playerPos.z, 26);
            hidingWardrobe = w;
            w.doorOpenBlend = 0.75;
            playerPos.copy(w.hidePos);
            yaw = w.lookYaw;
            pitch = 0;
            audio.playDoorCreak(false, false);
            if (sawPlayerHide) {
              showNotice('It saw you slip inside!', 2.6);
            }
            handledInteract = true;
          }
          break;
        }
      }
    }

    // 4) Power Relays (Hold E)
    if (!handledInteract && !hidingWardrobe && !promptText) {
      for (let i = 0; i < world.relays.length; i++) {
        const r = world.relays[i];
        const d = Math.hypot(r.info.x - playerPos.x, r.info.z - playerPos.z);
        if (d < 3.4 && !r.info.restored) {
          promptText = `Hold E — Restore ${r.info.label}`;
          promptSubtext = 'Manual crank emits loud noise';
          interactProgress = r.info.progress;

          if ((held.has('KeyE') || virtualInteract) && !mapOpen) {
            crankingNow = true;
            r.info.progress = Math.min(1, r.info.progress + dt / 4.4);
            interactProgress = r.info.progress;
            r.lever.rotation.x = 0.65 - r.info.progress * 1.45;
            targetNoise = 1.0;
            cameraShake = Math.max(cameraShake, 0.025);

            stalker.notifySound(r.info.x, r.info.z, 58, true);

            if (r.info.progress >= 1) {
              r.info.restored = true;
              relaysRestored += 1;
              r.indicatorMat.color.setHex(0x5ea37c);
              r.indicatorMat.emissive.setHex(0x5ea37c);
              r.indicatorMat.emissiveIntensity = 2.4;
              r.lampMat.color.setHex(0xffd28a);
              r.lampMat.emissive.setHex(0xd98a2b);
              r.lampMat.emissiveIntensity = 2.8;
              r.floodLight.color.setHex(0xd98a2b);
              r.floodLight.intensity = 14;
              r.floodLight.distance = 28;
              r.floodLight.position.y = world.groundHeightAt(r.info.x, r.info.z) + 5.7;

              audio.playRelayPowered();
              hitstopTimer = 0.045;
              cameraShake = 0.16;

              if (relaysRestored >= world.relays.length) {
                extractionUnlocked = true;
                audio.playExtractionSiren();
                world.extractionBeaconLights.forEach((l) => {
                  l.color.setHex(0xd98a2b);
                  l.intensity = 18;
                  l.distance = 44;
                });
                world.extractionLampMats.forEach((m) => {
                  m.color.setHex(0xffd28a);
                  m.emissive.setHex(0xd98a2b);
                  m.emissiveIntensity = 3.2;
                });
                showNotice('All 4 relays online — North Extraction Gate is open!', 6.0);
              } else {
                showNotice(
                  `${r.info.label} restored (${relaysRestored}/${world.relays.length}).`,
                  3.8,
                );
              }
              pushHud();
            }
          }
          break;
        }
      }
    }

    // 5) Extraction Gate Check
    const distToGate = Math.hypot(
      playerPos.x - world.extractionPos.x,
      playerPos.z - world.extractionPos.z,
    );
    if (distToGate < 8.5 && !extractionUnlocked && !promptText) {
      promptText = 'North Extraction Gate Locked';
      promptSubtext = `Restore ${world.relays.length - relaysRestored} remaining power relay${
        world.relays.length - relaysRestored === 1 ? '' : 's'
      }`;
    } else if (extractionUnlocked && playerPos.z < world.extractionPos.z + 0.2 && Math.abs(playerPos.x) < 6.5) {
      phase = 'extracted';
      exitLock();
      if (bestTimeSeconds === null || elapsedGameTime < bestTimeSeconds) {
        bestTimeSeconds = elapsedGameTime;
        saveSettings({ bestTimeSeconds, muted, sensitivity });
      }
      audio.playRelayPowered();
      pushHud();
      return;
    }

    noiseLevel = THREE.MathUtils.damp(noiseLevel, targetNoise, 6.5, dt);

    // Flashlight Battery Drain
    if (flashlightOn && battery > 0) {
      battery = Math.max(0, battery - dt * 1.05);
      if (battery <= 0.05) {
        flashlightOn = false;
        audio.playFlashlightClick(false);
        showNotice(
          batteriesReserve > 0
            ? 'Battery died — press F or open Bag (4) to load spare cell.'
            : 'Flashlight battery died.',
          3.2,
        );
      }
    }

    // Update Realistic Hunter Stalker AI
    const stalkerStatus = stalker.update(
      dt,
      totalElapsed,
      playerPos,
      flashlightOn && battery > 0.2,
      wantsCrouch,
      hidingWardrobe,
      holdingBreath,
      bleeding,
      sawPlayerHide,
      relaysRestored,
      {
        onSpotPlayer: () => {
          audio.playStalkerAlert();
          cameraShake = Math.max(cameraShake, 0.2);
        },
        onOpenDoor: (door, violent) => {
          audio.playDoorCreak(true, violent);
          if (Math.hypot(door.worldPos.x - playerPos.x, door.worldPos.z - playerPos.z) < 26) {
            cameraShake = Math.max(cameraShake, violent ? 0.14 : 0.05);
            showNotice(`Something forced open the ${door.label}!`, 3.2);
          }
        },
        onCheckWardrobe: () => {
          audio.playDoorCreak(false, false);
          showNotice('It is outside the wardrobe — HOLD SPACE & STAY DARK!', 3.2);
        },
        onPullOutOfWardrobe: (w) => {
          hidingWardrobe = null;
          sawPlayerHide = false;
          w.doorOpenBlend = 1.0;
          playerPos.copy(w.exitPos);
          audio.playDoorCreak(true, true);
          showNotice('It tore the wardrobe open!', 2.6);
        },
      },
    );

    // Emergency Radio Static & Danger Intensity
    const targetRadio = THREE.MathUtils.clamp(1 - (stalkerStatus.distance - 5) / 30, 0, 1);
    radioSignal = THREE.MathUtils.damp(radioSignal, targetRadio, 5.5, dt);

    const proxDanger = THREE.MathUtils.clamp(1 - (stalkerStatus.distance - 4) / 34, 0, 1);
    const targetDanger =
      stalkerStatus.chasing || stalkerStatus.inspectingWardrobe
        ? Math.max(0.66, proxDanger)
        : proxDanger * 0.8;
    dangerIntensity = THREE.MathUtils.damp(dangerIntensity, targetDanger, 4.5, dt);

    const isIndoorsNow = world.isIndoorsAt(playerPos.x, playerPos.z);

    _toStalker.set(stalker.position.x - playerPos.x, 0, stalker.position.z - playerPos.z);
    const stalkerPan =
      _toStalker.lengthSq() > 0.01 ? _toStalker.normalize().dot(_right) : 0;

    audio.updateAmbience(
      dt,
      totalElapsed,
      dangerIntensity,
      radioSignal,
      isIndoorsNow,
      bleeding,
      holdingBreath,
      stalkerStatus.distance,
      stalkerPan,
      stalker.isMoving,
      stalkerStatus.chasing,
      crankingNow,
    );

    // Multi-Hit Swipe Damage & Knockback
    if (stalkerStatus.hitPlayer) {
      health = Math.max(0, health - 48);
      bleeding = true;
      bandaging = false;
      damageFlash = 1.0;
      cameraShake = 0.42;
      hitstopTimer = 0.06;
      audio.playCaughtImpact();

      if (health <= 0) {
        phase = 'caught';
        caughtAnimTimer = 0.85;
        exitLock();
        pushHud();
        return;
      } else {
        // Knock player back slightly with a surge of adrenaline stamina to escape & bandage!
        const pushX = playerPos.x - stalker.position.x;
        const pushZ = playerPos.z - stalker.position.z;
        const len = Math.hypot(pushX, pushZ) || 1;
        const res = resolvePlayerCollision(
          playerPos.x + (pushX / len) * 2.1,
          playerPos.z + (pushZ / len) * 2.1,
          false,
        );
        playerPos.set(res.x, world.groundHeightAt(res.x, res.z), res.z);
        stamina = Math.min(100, stamina + 45);
        exhausted = false;
        showNotice('Wounded and bleeding — run and press 1 or H to bandage!', 4.2);
        pushHud();
      }
    }

    // Camera Transform (Eye Height, Jump/Vault, Head Bob, Lean-Peek, Shake)
    const eyeHeight = hidingWardrobe ? 1.56 : THREE.MathUtils.lerp(1.72, 1.1, crouchBlend);
    const bobAmp = isMovingInput && grounded
      ? wantsSprint
        ? 0.085
        : wantsCrouch
          ? 0.024
          : 0.048
      : 0.008;
    const bobY = Math.sin(walkBobPhase) * bobAmp;
    const bobX = Math.cos(walkBobPhase * 0.5) * bobAmp * 0.5;
    const shakeX = (Math.random() - 0.5) * cameraShake * 0.24;
    const shakeY = (Math.random() - 0.5) * cameraShake * 0.24;

    const leanOffsetDist = leanBlend * 0.54;
    const [camX, camZ] = clampLeanCamera(
      playerPos.x + _right.x * bobX,
      playerPos.z + _right.z * bobX,
      _right.x * leanOffsetDist,
      _right.z * leanOffsetDist,
    );

    camera.position.set(
      camX + shakeX,
      playerPos.y + eyeHeight + playerHeightOffset + bobY + shakeY,
      camZ,
    );
    camera.rotation.order = 'YXZ';
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    const targetRoll = -leanBlend * 0.145 - moveR * 0.022;
    camera.rotation.z = THREE.MathUtils.damp(camera.rotation.z, targetRoll, 9, dt);

    const targetFov = hidingWardrobe
      ? 60
      : wantsSprint
        ? 75
        : stalkerStatus.chasing
          ? 72
          : 68;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
      camera.updateProjectionMatrix();
    }

    // Flashlight Smooth Hand Lag + Low Battery & Stalker EM Flicker
    flashYaw = THREE.MathUtils.damp(flashYaw, yaw, 13, dt);
    flashPitch = THREE.MathUtils.damp(flashPitch, pitch, 13, dt);

    let beamMult = flashlightOn && battery > 0.2 ? 1 : 0;
    if (beamMult > 0) {
      if (battery < 18) {
        beamMult *= 0.45 + (battery / 18) * 0.55;
        if (Math.sin(totalElapsed * 29) > 0.86) beamMult *= 0.18;
      }
      if (stalkerStatus.distance < 20) {
        const em = 1 - stalkerStatus.distance / 20;
        if (Math.sin(totalElapsed * 47) * Math.cos(totalElapsed * 19) > 0.72 - em * 0.35) {
          beamMult *= 0.12;
        }
      }
    }

    const dirX = -Math.sin(flashYaw) * Math.cos(flashPitch);
    const dirY = Math.sin(flashPitch);
    const dirZ = -Math.cos(flashYaw) * Math.cos(flashPitch);

    flashlight.position.copy(camera.position).addScaledVector(_right, 0.16);
    flashlight.position.y -= 0.13;
    flashlight.target.position.set(
      flashlight.position.x + dirX * 16,
      flashlight.position.y + dirY * 16,
      flashlight.position.z + dirZ * 16,
    );
    flashlight.target.updateMatrixWorld();
    flashlight.intensity = 40 * beamMult;

    flashlightBounce.position.set(
      flashlight.position.x + dirX * 2.2,
      flashlight.position.y + dirY * 2.2,
      flashlight.position.z + dirZ * 2.2,
    );
    flashlightBounce.intensity = 1.65 * beamMult;

    // Update Detailed 3D First-Person Hands & Volumetric Flashlight Cone
    let yawDelta = yaw - prevYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    const pitchDelta = pitch - prevPitch;
    prevYaw = yaw;
    prevPitch = pitch;

    hands.update({
      dt,
      elapsed: totalElapsed,
      visible: true,
      isMoving: isMovingInput && grounded,
      isSprinting: wantsSprint,
      crouchBlend,
      isHiding: hidingWardrobe !== null,
      beamMult,
      radioSignal,
      bandaging,
      bandageProgress: bandaging ? 1 - bandageTimer / BANDAGE_DURATION : 0,
      flareAnim,
      bottleAnim,
      walkBobPhase,
      swayYaw: yawDelta * 1.3,
      swayPitch: pitchDelta * 1.3,
    });
  };

  const updateTitleCamera = (t: number) => {
    const angle = t * 0.08;
    const cx = -8 + Math.sin(angle) * 26;
    const cz = 54 + Math.cos(angle) * 32;
    const cy = world.groundHeightAt(cx, cz) + 5.2 + Math.sin(t * 0.25) * 0.6;
    camera.position.set(cx, cy, cz);
    camera.lookAt(-6, world.groundHeightAt(-6, -8) + 5.4, -8);

    flashlight.intensity = 0;
    flashlightBounce.intensity = 0;
    hands.update({
      dt: 0.016,
      elapsed: t,
      visible: false,
      isMoving: false,
      isSprinting: false,
      crouchBlend: 0,
      isHiding: false,
      beamMult: 0,
      radioSignal: 0,
      bandaging: false,
      bandageProgress: 0,
      flareAnim: 0,
      bottleAnim: 0,
      walkBobPhase: 0,
      swayYaw: 0,
      swayPitch: 0,
    });
  };

  const updateCaughtCamera = (dt: number) => {
    if (caughtAnimTimer > 0) {
      caughtAnimTimer = Math.max(0, caughtAnimTimer - dt);
      const sx = stalker.position.x;
      const sy = stalker.position.y + 2.15;
      const sz = stalker.position.z;
      camera.lookAt(sx, sy, sz);
      camera.position.x += (Math.random() - 0.5) * 0.14;
      camera.position.y += (Math.random() - 0.5) * 0.14;
    }
  };

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
    lastTimestamp = now;
    totalElapsed += dt;

    if (phase === 'title') {
      updateWorldAtmosphere(dt, totalElapsed);
      updateTitleCamera(totalElapsed);
    } else if (phase === 'playing') {
      if (!inventoryOpen && !activeNote) {
        updateWorldAtmosphere(dt, totalElapsed);
      }
      updatePlaying(dt);
    } else if (phase === 'caught') {
      updateWorldAtmosphere(dt, totalElapsed);
      updateCaughtCamera(dt);
    }

    postPipeline.render(
      totalElapsed,
      phase === 'playing' ? dangerIntensity : 0.08,
      phase === 'playing' ? damageFlash : phase === 'caught' ? 0.65 : 0,
      hidingWardrobe !== null,
      lightningFlash,
    );

    hudAccum += dt;
    if (hudAccum >= 0.075) {
      hudAccum = 0;
      pushHud();
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  const api: GameEngineAPI = {
    startGame: () => {
      audio.init();
      audio.setPaused(false);
      resetRun();
      phase = 'playing';
      pushHud();
    },
    resumeGame: () => {
      if (phase !== 'paused') return;
      phase = 'playing';
      audio.setPaused(false);
      pushHud();
    },
    pauseGame: () => {
      if (phase !== 'playing') return;
      phase = 'paused';
      held.clear();
      justPressed.clear();
      clearVirtualInputs();
      audio.setPaused(true);
      exitLock();
      pushHud();
    },
    restartGame: () => {
      audio.init();
      audio.setPaused(false);
      resetRun();
      phase = 'playing';
      pushHud();
    },
    returnToTitle: () => {
      phase = 'title';
      held.clear();
      justPressed.clear();
      clearVirtualInputs();
      virtualCrouch = false;
      mapOpen = false;
      inventoryOpen = false;
      activeNote = null;
      hidingWardrobe = null;
      audio.setPaused(true);
      exitLock();
      pushHud();
    },
    toggleMute: () => {
      muted = !muted;
      audio.setMuted(muted);
      saveSettings({ bestTimeSeconds, muted, sensitivity });
      pushHud();
    },
    setSensitivity: (val: number) => {
      sensitivity = Math.max(0.3, Math.min(2.5, val));
      saveSettings({ bestTimeSeconds, muted, sensitivity });
      pushHud();
    },
    toggleMap: () => {
      if (phase !== 'playing') return;
      mapOpen = !mapOpen;
      if (mapOpen) {
        inventoryOpen = false;
        activeNote = null;
        clearVirtualInputs();
      }
      pushHud();
    },
    toggleInventory: () => {
      if (phase !== 'playing') return;
      inventoryOpen = !inventoryOpen;
      if (inventoryOpen) {
        mapOpen = false;
        activeNote = null;
        clearVirtualInputs();
      }
      pushHud();
    },
    closeNote: () => {
      if (!activeNote) return;
      activeNote = null;
      pushHud();
    },
    openNote: (noteId: string) => {
      const found = collectedNotes.find((n) => n.id === noteId);
      if (found) {
        audio.playPaperRustle();
        activeNote = found;
        pushHud();
      }
    },
    useBandage: () => {
      if (phase !== 'playing') return;
      audio.init();
      if (inventoryOpen) {
        inventoryOpen = false;
      }
      startBandage();
      pushHud();
    },
    useBattery: () => {
      if (phase !== 'playing') return;
      audio.init();
      loadReserveBattery();
    },
    requestPointerLock: () => {
      if (phase === 'playing' && !isOverlayOpen()) {
        requestLock();
      }
    },
    setVirtualMove: (x: number, y: number) => {
      virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
      virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
    },
    setVirtualSprint: (active: boolean) => {
      virtualSprint = active;
    },
    setVirtualCrouch: (active: boolean) => {
      virtualCrouch = active;
      pushHud();
    },
    setVirtualInteract: (active: boolean) => {
      if (active && !virtualInteract) {
        virtualInteractJustPressed = true;
      }
      virtualInteract = active;
    },
    setVirtualJumpOrBreath: (active: boolean) => {
      if (active && !virtualJumpOrBreath) {
        virtualJumpJustPressed = true;
      }
      virtualJumpOrBreath = active;
    },
    setVirtualLean: (dir: -1 | 0 | 1) => {
      virtualLean = dir;
    },
    triggerFlashlight: () => {
      if (phase !== 'playing' || isOverlayOpen()) return;
      audio.init();
      justPressed.add('KeyF');
    },
    triggerFlare: () => {
      if (phase !== 'playing' || isOverlayOpen()) return;
      audio.init();
      justPressed.add('KeyG');
    },
    triggerBottle: () => {
      if (phase !== 'playing' || isOverlayOpen()) return;
      audio.init();
      justPressed.add('KeyT');
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
      canvas.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      postPipeline.dispose();
      rainSystem.dispose();
      hands.dispose();
      cookieTex.dispose();
      flareGeo.dispose();
      flareMat.dispose();
      bottleBodyGeo.dispose();
      bottleNeckGeo.dispose();
      bottleMat.dispose();
      shardSpriteMat.dispose();
      envTex.dispose();
      stalker.dispose();
      world.dispose();
      mats.dispose();
      audio.dispose();
      renderer.dispose();
      if (canvas.parentElement === mountEl) {
        mountEl.removeChild(canvas);
      }
    },
  };

  pushHud();
  tick();
  return api;
}
