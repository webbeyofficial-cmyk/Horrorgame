import * as THREE from 'three';
import { TOWN_LORE_NOTES } from './lore';
import { MaterialLibrary } from './textures';
import {
  ColliderBox,
  ColliderCircle,
  IndoorZone,
  LandmarkInfo,
  PickupInfo,
  PickupKind,
  RelayInfo,
} from './types';

export interface RelayVisual {
  info: RelayInfo;
  group: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshStandardMaterial;
  lever: THREE.Object3D;
  floodLight: THREE.PointLight;
}

export interface PickupVisual {
  info: PickupInfo;
  mesh: THREE.Group;
}

export interface DoorVisual {
  id: string;
  label: string;
  hinge: THREE.Group;
  worldPos: THREE.Vector3;
  isOpen: boolean;
  openBlend: number;
  closedAngle: number;
  openAngle: number;
  collider: ColliderBox;
  closedCollider: ColliderBox;
}

export interface WardrobeVisual {
  id: string;
  label: string;
  group: THREE.Group;
  doorLeft: THREE.Group;
  doorRight: THREE.Group;
  worldPos: THREE.Vector3;
  hidePos: THREE.Vector3;
  exitPos: THREE.Vector3;
  lookYaw: number;
  doorOpenBlend: number;
}

export interface WorldData {
  root: THREE.Group;
  groundHeightAt: (x: number, z: number) => number;
  surfaceAt: (x: number, z: number) => 'dirt' | 'asphalt' | 'stone' | 'wood';
  districtAt: (x: number, z: number) => string;
  isIndoorsAt: (x: number, z: number) => boolean;
  boxColliders: ColliderBox[];
  circleColliders: ColliderCircle[];
  indoorZones: IndoorZone[];
  doors: DoorVisual[];
  wardrobes: WardrobeVisual[];
  relays: RelayVisual[];
  pickups: PickupVisual[];
  landmarks: LandmarkInfo[];
  waypoints: THREE.Vector3[];
  mistSprites: { sprite: THREE.Sprite; baseX: number; baseZ: number; phase: number; speed: number }[];
  extractionPos: THREE.Vector3;
  extractionGateLeft: THREE.Object3D;
  extractionGateRight: THREE.Object3D;
  extractionBeaconLights: THREE.PointLight[];
  extractionLampMats: THREE.MeshStandardMaterial[];
  flickerLampLight: THREE.PointLight;
  flickerLampMat: THREE.MeshStandardMaterial;
  playableRadius: number;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Road network centerlines shared by terrain grading, surface lookup, road mesh builder, and tree clearance
const WEST_LOOP_POINTS: [number, number][] = [
  [-4, -18],
  [-22, -20],
  [-44, -24],
  [-70, -34],
  [-96, -42],
  [-116, -24],
  [-122, 12],
  [-112, 48],
  [-82, 74],
  [-42, 84],
  [-6, 86],
];

const EAST_LOGGING_WEST_POINTS: [number, number][] = [
  [4, -12],
  [20, -12],
  [33, -12],
];

const EAST_LOGGING_EAST_POINTS: [number, number][] = [
  [46, -12],
  [66, -16],
  [90, -22],
  [114, -26],
  [140, -34],
];

const SE_RIDGE_POINTS: [number, number][] = [
  [4, 34],
  [26, 35],
  [46, 38],
  [76, 48],
  [106, 62],
  [130, 78],
];

function distToPolyline2D(x: number, z: number, pts: [number, number][]): number {
  let minSq = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / lenSq)) : 0;
    const dx = x - (ax + abx * t);
    const dz = z - (az + abz * t);
    const dSq = dx * dx + dz * dz;
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

function minDistToSideRoad(x: number, z: number): number {
  return Math.min(
    distToPolyline2D(x, z, WEST_LOOP_POINTS),
    distToPolyline2D(x, z, EAST_LOGGING_WEST_POINTS),
    distToPolyline2D(x, z, EAST_LOGGING_EAST_POINTS),
    distToPolyline2D(x, z, SE_RIDGE_POINTS),
  );
}

export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const mainRoadDist = z > -162 && z < 162 ? Math.abs(x) : Math.hypot(x, z > 0 ? z - 162 : z + 162);
  const sideRoadDist = minDistToSideRoad(x, z);

  const roadFlatten =
    Math.exp(-Math.pow(mainRoadDist / 11.5, 2)) +
    Math.exp(-Math.pow(sideRoadDist / 8.5, 2)) * 0.92 +
    // Flatten enterable building footprints so interior wood floors sit perfectly level
    (x > -24 && x < -8 && z > 34 && z < 50 ? 1 : 0) +
    (x > 8 && x < 24 && z > 14 && z < 30 ? 1 : 0) +
    (x > -23 && x < -7 && z > -42 && z < -26 ? 1 : 0) +
    // West Ranger Cabin (-104, -54) & East Logging Cabin (110, -38)
    (x > -114 && x < -94 && z > -64 && z < -44 ? 1 : 0) +
    (x > 100 && x < 120 && z > -48 && z < -28 ? 1 : 0);
  const flatFactor = Math.max(0, 1 - Math.min(1, roadFlatten));

  let h =
    (Math.sin(x * 0.026) * Math.cos(z * 0.024) * 1.45 +
      Math.sin((x - z) * 0.014) * 0.95) *
    flatFactor;

  // Chapel sits on a slight level knoll
  const chapelDist = Math.hypot(x + 44, z + 26);
  if (chapelDist < 28) {
    h += Math.cos((chapelDist / 28) * Math.PI * 0.5) * 1.35;
  }

  // Creek bed running along eastern flank across the full valley
  const creekCenter = 39 + Math.sin(z * 0.032) * 5.2;
  const creekDx = Math.abs(x - creekCenter);
  const nearBridge = Math.abs(z + 12) < 7.2;
  if (creekDx < 6.8 && !nearBridge) {
    const dip = Math.cos((creekDx / 6.8) * Math.PI * 0.5);
    h -= dip * 1.55;
  }

  // Surrounding mountain valley rim beyond r = 168m
  if (dist > 168) {
    const ridgeT = Math.min(1, (dist - 168) / 112);
    const crag =
      Math.sin(x * 0.055) * Math.cos(z * 0.05) * 4.6 +
      Math.sin(x * 0.028 - z * 0.032) * 6.5;
    h += ridgeT * ridgeT * 36 + ridgeT * crag;
  }

  return h;
}

export function surfaceAt(x: number, z: number): 'dirt' | 'asphalt' | 'stone' | 'wood' {
  if (x > -51 && x < -37 && z > -36 && z < -16) return 'stone';
  if (x > -21 && x < -10 && z > 36 && z < 48) return 'wood';
  if (x > 10 && x < 21 && z > 16 && z < 28) return 'wood';
  if (x > -20 && x < -10 && z > -39 && z < -29) return 'wood';
  if (x > -109 && x < -99 && z > -59.5 && z < -48.5) return 'wood';
  if (x > 105 && x < 115 && z > -43.5 && z < -32.5) return 'wood';
  if (x > 33 && x < 46 && z > -16 && z < -8) return 'wood';
  if (x > 48 && x < 64 && z > -26 && z < -10) return 'wood';
  if (Math.abs(x) < 6.8 && z > -154 && z < 156) return 'asphalt';
  if (minDistToSideRoad(x, z) < 3.6) return 'asphalt';
  if (Math.hypot(x, z) < 13) return 'stone';
  return 'dirt';
}

export function districtAt(x: number, z: number): string {
  if (x > -20.5 && x < -10.5 && z > 36.2 && z < 47.8) return 'General Store (Indoors)';
  if (x > 11.2 && x < 20.8 && z > 16.5 && z < 27.5) return 'Boarding House (Indoors)';
  if (x > -19.5 && x < -10.5 && z > -38.8 && z < -29.2) return 'Caretaker Cottage (Indoors)';
  if (x > -108.5 && x < -99.5 && z > -59 && z < -49) return 'West Ranger Cabin (Indoors)';
  if (x > 105.5 && x < 114.5 && z > -43 && z < -33) return 'East Logging Cabin (Indoors)';
  if (x > -50 && x < -38 && z > -35 && z < -17) return "St. Jude's Chapel (Indoors)";
  if (z < -95 && Math.abs(x) < 38) return 'North Extraction Causeway';
  if (x < -76 && z < 65) return 'West Pine Forest Loop';
  if (x > 78 && z < 10) return 'East Logging Woods';
  if (x > 72 && z >= 10) return 'South-East Ridge Trail';
  if (x < -22 && z < -4) return "St. Jude's Chapel & Graveyard";
  if (x > 32 && z < 8) return 'Old Sawmill & Creek';
  if (x > 24 && z > 20) return 'Water Tower & Substation';
  if (Math.hypot(x, z) < 18) return 'Town Square';
  if (Math.abs(x) < 34 && z >= 10 && z < 68) return 'Main Street';
  if (z >= 68) return 'South Pine Highway';
  return 'Ashenhollow Valley';
}

function makeWelcomeSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#25211c';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#4c463d';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = '#adb4bc';
  ctx.font = '600 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ASHENHOLLOW', 256, 86);
  ctx.fillStyle = '#7e848c';
  ctx.font = '500 22px sans-serif';
  ctx.fillText('POP. 412  ·  EST. 1894', 256, 134);
  ctx.fillStyle = 'rgba(12, 14, 12, 0.35)';
  ctx.fillRect(0, 140, 512, 52);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildOpenWorld(
  scene: THREE.Scene,
  mats: MaterialLibrary,
  isSoftwareGl: boolean,
): WorldData {
  const root = new THREE.Group();
  scene.add(root);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  const boxColliders: ColliderBox[] = [];
  const circleColliders: ColliderCircle[] = [];
  const indoorZones: IndoorZone[] = [];
  const doors: DoorVisual[] = [];
  const wardrobes: WardrobeVisual[] = [];
  const relays: RelayVisual[] = [];
  const pickups: PickupVisual[] = [];
  const mistSprites: {
    sprite: THREE.Sprite;
    baseX: number;
    baseZ: number;
    phase: number;
    speed: number;
  }[] = [];

  const rand = seededRand(8472);

  // 1. Stormy Sky Dome & Cloud-Shrouded Moon (Expanded Valley Scale)
  const skyMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(480, 24, 16)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x05080e, side: THREE.BackSide, fog: false })),
  );
  root.add(skyMesh);

  const moonGroup = new THREE.Group();
  const moonMesh = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(15, 24)),
    trackMat(
      new THREE.MeshBasicMaterial({ color: 0xb9cce2, transparent: true, opacity: 0.62, fog: false }),
    ),
  );
  const moonHalo = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(46, 24)),
    trackMat(
      new THREE.MeshBasicMaterial({ color: 0x3b5370, transparent: true, opacity: 0.16, fog: false }),
    ),
  );
  moonHalo.position.z = -0.2;
  moonGroup.add(moonMesh, moonHalo);
  moonGroup.position.set(-125, 168, -285);
  moonGroup.lookAt(0, 0, 0);
  root.add(moonGroup);

  // 2. Expanded Seamless Valley Terrain (640m x 640m)
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(640, 640, 156, 156));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    posAttr.setY(i, groundHeightAt(posAttr.getX(i), posAttr.getZ(i)));
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, mats.ground);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // 3. Dark Creek Water Surface across Expanded Valley
  const creekGeo = trackGeo(new THREE.PlaneGeometry(15, 360, 12, 48));
  creekGeo.rotateX(-Math.PI / 2);
  const cPos = creekGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const z = cPos.getZ(i);
    cPos.setX(i, cPos.getX(i) + 39 + Math.sin(z * 0.032) * 5.2);
  }
  creekGeo.computeVertexNormals();
  const creekMesh = new THREE.Mesh(creekGeo, mats.water);
  creekMesh.position.y = -0.72;
  root.add(creekMesh);

  // 4. Realistic Multi-Layer Wet Asphalt Roads, Sloped Gravel Shoulders, Concrete Curbs, Guardrails & Power Lines
  const buildRealisticRoad = (opts: {
    points: [number, number][];
    width: number;
    shoulderWidth: number;
    isMainHighway: boolean;
    sampleStep?: number;
  }) => {
    const { points, width, shoulderWidth, isMainHighway, sampleStep = 2.6 } = opts;
    const curvePts = points.map(([px, pz]) => new THREE.Vector3(px, 0, pz));
    const curve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.45);
    const approxLen = curve.getLength();
    const numSamples = Math.max(8, Math.ceil(approxLen / sampleStep));
    const samples = curve.getSpacedPoints(numSamples);

    const halfW = width * 0.5;
    const crownProfile = [-1, -0.5, 0, 0.5, 1];
    const crownHeights = [0.038, 0.072, 0.092, 0.072, 0.038];

    // 4a. Crowned Wet Asphalt Surface Ribbon (5 verts wide for natural camber)
    const roadPositions: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    // 4b. Sloped Crushed Gravel Shoulders blending smoothly into valley soil
    const shPositions: number[] = [];
    const shUvs: number[] = [];
    const shIndices: number[] = [];

    let cumDist = 0;
    const rightVecs: THREE.Vector3[] = [];
    for (let i = 0; i < samples.length; i++) {
      const curr = samples[i];
      if (i > 0) cumDist += curr.distanceTo(samples[i - 1]);
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(samples.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      const rx = -tz / tLen;
      const rz = tx / tLen;
      rightVecs.push(new THREE.Vector3(rx, 0, rz));

      const vCoord = cumDist / 9.2;

      for (let c = 0; c < crownProfile.length; c++) {
        const lat = crownProfile[c] * halfW;
        const wx = curr.x + rx * lat;
        const wz = curr.z + rz * lat;
        const wy = groundHeightAt(wx, wz) + crownHeights[c];
        roadPositions.push(wx, wy, wz);
        roadUvs.push((crownProfile[c] + 1) * 0.5, vCoord);
      }

      // Left shoulder (outer -> inner) & Right shoulder (inner -> outer)
      const sOffsets = [
        -(halfW + shoulderWidth),
        -(halfW - 0.14),
        halfW - 0.14,
        halfW + shoulderWidth,
      ];
      const sHeights = [-0.055, 0.032, 0.032, -0.055];
      const sU = [0, 1, 0, 1];
      for (let s = 0; s < 4; s++) {
        const wx = curr.x + rx * sOffsets[s];
        const wz = curr.z + rz * sOffsets[s];
        const wy = groundHeightAt(wx, wz) + sHeights[s];
        shPositions.push(wx, wy, wz);
        shUvs.push(sU[s], cumDist / 5.5);
      }

      if (i > 0) {
        const prevRow = (i - 1) * 5;
        const currRow = i * 5;
        for (let c = 0; c < 4; c++) {
          roadIndices.push(prevRow + c, currRow + c, currRow + c + 1);
          roadIndices.push(prevRow + c, currRow + c + 1, prevRow + c + 1);
        }

        const prevSh = (i - 1) * 4;
        const currSh = i * 4;
        // Left shoulder strip (0..1)
        shIndices.push(prevSh, currSh, currSh + 1);
        shIndices.push(prevSh, currSh + 1, prevSh + 1);
        // Right shoulder strip (2..3)
        shIndices.push(prevSh + 2, currSh + 2, currSh + 3);
        shIndices.push(prevSh + 2, currSh + 3, prevSh + 3);
      }
    }

    const roadGeo = trackGeo(new THREE.BufferGeometry());
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();
    const roadMesh = new THREE.Mesh(roadGeo, isMainHighway ? mats.asphalt : mats.asphaltSideRoad);
    roadMesh.receiveShadow = true;
    root.add(roadMesh);

    const shGeo = trackGeo(new THREE.BufferGeometry());
    shGeo.setAttribute('position', new THREE.Float32BufferAttribute(shPositions, 3));
    shGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shUvs, 2));
    shGeo.setIndex(shIndices);
    shGeo.computeVertexNormals();
    const shMesh = new THREE.Mesh(shGeo, mats.gravelShoulder);
    shMesh.receiveShadow = true;
    root.add(shMesh);

    return { samples, rightVecs };
  };

  // Main Valley Highway (310m straight north-south spine)
  buildRealisticRoad({
    points: [
      [0, 156],
      [0, 80],
      [0, 0],
      [0, -80],
      [0, -154],
    ],
    width: 10.4,
    shoulderWidth: 2.1,
    isMainHighway: true,
    sampleStep: 3.0,
  });

  // Curved West Chapel & Pine Forest Loop Road
  const westLoopRoad = buildRealisticRoad({
    points: WEST_LOOP_POINTS,
    width: 6.4,
    shoulderWidth: 1.6,
    isMainHighway: false,
    sampleStep: 2.8,
  });

  // East Creek & Logging Yard Road (split around walkable timber bridge)
  buildRealisticRoad({
    points: EAST_LOGGING_WEST_POINTS,
    width: 6.0,
    shoulderWidth: 1.4,
    isMainHighway: false,
    sampleStep: 2.5,
  });
  buildRealisticRoad({
    points: EAST_LOGGING_EAST_POINTS,
    width: 6.0,
    shoulderWidth: 1.5,
    isMainHighway: false,
    sampleStep: 2.8,
  });

  // South-East Water Tower & Ridge Road
  buildRealisticRoad({
    points: SE_RIDGE_POINTS,
    width: 5.8,
    shoulderWidth: 1.4,
    isMainHighway: false,
    sampleStep: 2.8,
  });

  // Raised weathered concrete town curbs along Main Street (leaving intersections & Town Square open)
  const buildCurbRun = (sideX: number, zStart: number, zEnd: number) => {
    const len = Math.abs(zEnd - zStart);
    const cz = (zStart + zEnd) * 0.5;
    const curb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 0.24, len)),
      mats.concreteCurb,
    );
    curb.position.set(sideX, groundHeightAt(sideX, cz) + 0.11, cz);
    curb.receiveShadow = true;
    root.add(curb);
  };
  buildCurbRun(-5.4, 15, 62);
  buildCurbRun(5.4, 40, 62);
  buildCurbRun(5.4, 15, 29);
  buildCurbRun(-5.4, -64, -24);
  buildCurbRun(5.4, -64, -18);

  // Highway Steel W-Beam Guardrails with Timber Posts & Reflective Studs on North & South Approaches
  const reflectorAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd99634,
      emissive: 0xa86414,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    }),
  );
  const buildGuardrailRun = (sideX: number, zStart: number, zEnd: number) => {
    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    const len = maxZ - minZ;
    const midZ = (minZ + maxZ) * 0.5;
    const midY = groundHeightAt(sideX, midZ);

    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.3, len)),
      mats.paintedSteel,
    );
    rail.position.set(sideX + (sideX < 0 ? 0.1 : -0.1), midY + 0.68, midZ);
    rail.castShadow = !isSoftwareGl;
    root.add(rail);

    const postGeoG = trackGeo(new THREE.BoxGeometry(0.18, 1.05, 0.18));
    const reflGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.12, 0.14));
    for (let pz = minZ; pz <= maxZ; pz += 4.2) {
      const py = groundHeightAt(sideX, pz);
      const post = new THREE.Mesh(postGeoG, mats.darkWood);
      post.position.set(sideX, py + 0.46, pz);
      root.add(post);
      if (Math.round(pz) % 8 === 0) {
        const refl = new THREE.Mesh(reflGeo, reflectorAmberMat);
        refl.position.set(sideX + (sideX < 0 ? 0.18 : -0.18), py + 0.72, pz);
        root.add(refl);
      }
    }
    boxColliders.push({
      minX: sideX - 0.32,
      maxX: sideX + 0.32,
      minZ,
      maxZ,
      blocksSight: false,
      vaultable: true,
    });
  };
  buildGuardrailRun(-6.3, 96, 144);
  buildGuardrailRun(6.3, 74, 144);
  buildGuardrailRun(-6.3, -132, -78);
  buildGuardrailRun(6.3, -132, -78);

  // Subtle roadside reflector guideposts along outer bends of the West Pine Forest Loop
  const guidePostGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.15, 0.14));
  const guideReflGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.14, 0.16));
  for (let i = 10; i < westLoopRoad.samples.length - 4; i += 6) {
    const pt = westLoopRoad.samples[i];
    const rv = westLoopRoad.rightVecs[i];
    const gx = pt.x - rv.x * 4.2;
    const gz = pt.z - rv.z * 4.2;
    const gy = groundHeightAt(gx, gz);
    const gp = new THREE.Mesh(guidePostGeo, mats.darkWood);
    gp.position.set(gx, gy + 0.52, gz);
    const gr = new THREE.Mesh(guideReflGeo, reflectorAmberMat);
    gr.position.set(gx, gy + 0.94, gz);
    root.add(gp, gr);
  }

  // Timber Roadside Utility Poles & Overhead Sagging Power Cables along Main Valley Highway
  const utilPoleGeo = trackGeo(new THREE.CylinderGeometry(0.13, 0.21, 9.6, 8));
  const crossArmGeo = trackGeo(new THREE.BoxGeometry(2.3, 0.18, 0.18));
  const insulatorGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 6));
  const cableMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0b0e14 }));
  const utilPoleZs = [142, 118, 94, 70, 46, 22, -22, -48, -74, -100, -126];
  const utilPoleX = -8.6;

  utilPoleZs.forEach((pz, idx) => {
    const py = groundHeightAt(utilPoleX, pz);
    const pg = new THREE.Group();
    const pole = new THREE.Mesh(utilPoleGeo, mats.darkWood);
    pole.position.y = 4.7;
    pole.castShadow = !isSoftwareGl;
    const arm = new THREE.Mesh(crossArmGeo, mats.darkWood);
    arm.position.set(0, 8.85, 0);
    const insL = new THREE.Mesh(insulatorGeo, mats.graveStone);
    insL.position.set(-0.92, 9.0, 0);
    const insR = new THREE.Mesh(insulatorGeo, mats.graveStone);
    insR.position.set(0.92, 9.0, 0);
    pg.add(pole, arm, insL, insR);
    pg.position.set(utilPoleX, py, pz);
    root.add(pg);
    circleColliders.push({ x: utilPoleX, z: pz, radius: 0.34, blocksSight: false });

    if (idx > 0) {
      const prevZ = utilPoleZs[idx - 1];
      const prevY = groundHeightAt(utilPoleX, prevZ);
      for (const wireOffX of [-0.92, 0.92]) {
        const p0 = new THREE.Vector3(utilPoleX + wireOffX, prevY + 9.02, prevZ);
        const p2 = new THREE.Vector3(utilPoleX + wireOffX, py + 9.02, pz);
        const midY = (p0.y + p2.y) * 0.5 - (Math.abs(pz - prevZ) > 30 ? 1.85 : 1.05);
        const p1 = new THREE.Vector3(utilPoleX + wireOffX, midY, (prevZ + pz) * 0.5);
        const wCurve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
        const wGeo = trackGeo(new THREE.TubeGeometry(wCurve, 10, 0.025, 4, false));
        root.add(new THREE.Mesh(wGeo, cableMat));
      }
    }
  });

  // Rain-slicked reflective street puddles across highway & forest backroads
  const puddleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b121c,
      roughness: 0.06,
      metalness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.92,
      transparent: true,
      opacity: 0.74,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const puddleCoords: [number, number, number, number][] = [
    [-2.2, 126, 3.6, 2.2],
    [1.8, 106, 3.1, 2.0],
    [-1.9, 82, 3.4, 2.1],
    [-1.8, 54, 3.1, 1.9],
    [1.6, 38, 2.8, 2.2],
    [-2.4, 18, 3.6, 2.1],
    [2.1, 6, 3.2, 2.4],
    [-1.4, -15, 2.9, 1.8],
    [1.9, -42, 3.5, 2.0],
    [-2.0, -64, 3.3, 2.3],
    [2.1, -92, 3.8, 2.2],
    [-2.2, -118, 3.5, 2.1],
    [-18, -20, 2.8, 1.8],
    [-34, -22, 2.6, 1.9],
    [-82, -38, 3.2, 2.0],
    [-119, 4, 3.0, 2.2],
    [-104, 58, 3.4, 1.9],
    [-44, 83, 3.2, 1.8],
    [18, 34, 2.9, 1.7],
    [82, -20, 3.1, 1.9],
    [112, -26, 2.9, 1.8],
    [76, 48, 3.0, 1.8],
  ];
  const puddleGeo = trackGeo(new THREE.CircleGeometry(1, 16));
  puddleGeo.rotateX(-Math.PI / 2);
  puddleCoords.forEach(([px, pz, sx, sz]) => {
    const p = new THREE.Mesh(puddleGeo, puddleMat);
    p.scale.set(sx, 1, sz);
    p.position.set(px, groundHeightAt(px, pz) + 0.088, pz);
    p.rotation.y = rand() * Math.PI;
    root.add(p);
  });

  // Helper: Add Hinged Openable Wooden Door
  const addHingedDoor = (
    id: string,
    label: string,
    hingeX: number,
    hingeY: number,
    hingeZ: number,
    width: number,
    height: number,
    baseRotY: number,
    swingDelta: number,
    collider: ColliderBox,
  ) => {
    const hinge = new THREE.Group();
    hinge.position.set(hingeX, hingeY, hingeZ);
    hinge.rotation.y = baseRotY;

    const panel = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width, height, 0.14)),
      mats.darkWood,
    );
    panel.position.set(width * 0.5, height * 0.5, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;

    // Brass handle & iron hinge brackets
    const handleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8f7a4b, roughness: 0.35, metalness: 0.85 }),
    );
    const knobF = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 8, 8)), handleMat);
    knobF.position.set(width - 0.18, 1.05, 0.11);
    const knobB = knobF.clone();
    knobB.position.z = -0.11;

    const brace = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width - 0.12, 0.1, 0.18)),
      mats.wroughtIron,
    );
    brace.position.set(width * 0.5, 0.42, 0);
    const brace2 = brace.clone();
    brace2.position.y = height - 0.45;

    hinge.add(panel, knobF, knobB, brace, brace2);
    root.add(hinge);

    const doorCollider: ColliderBox = { ...collider, doorId: id, blocksSight: true };
    boxColliders.push(doorCollider);

    const centerX = (collider.minX + collider.maxX) * 0.5;
    const centerZ = (collider.minZ + collider.maxZ) * 0.5;

    doors.push({
      id,
      label,
      hinge,
      worldPos: new THREE.Vector3(centerX, hingeY + 1.2, centerZ),
      isOpen: false,
      openBlend: 0,
      closedAngle: baseRotY,
      openAngle: baseRotY + swingDelta,
      collider: doorCollider,
      closedCollider: { ...doorCollider },
    });
  };

  // Helper: Add Interactive Hiding Wardrobe (Slatted wooden locker you can step inside!)
  const addWardrobe = (
    id: string,
    label: string,
    wx: number,
    wy: number,
    wz: number,
    facingYaw: number, // direction wardrobe doors open toward (0 = +Z, PI/2 = +X, -PI/2 = -X, PI = -Z)
  ) => {
    const g = new THREE.Group();
    g.position.set(wx, wy, wz);
    g.rotation.y = facingYaw;

    const w = 1.48;
    const h = 2.42;
    const d = 1.1;

    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.1)), mats.darkWood);
    back.position.set(0, h / 2, -d / 2);
    const sideL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, h, d)), mats.darkWood);
    sideL.position.set(-w / 2, h / 2, 0);
    const sideR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, h, d)), mats.darkWood);
    sideR.position.set(w / 2, h / 2, 0);
    const top = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.12, 0.14, d + 0.12)), mats.darkWood);
    top.position.set(0, h, 0);
    const bottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.12, d)), mats.darkWood);
    bottom.position.set(0, 0.06, 0);

    // Twin slatted doors with eye-level viewing gaps so hiding feels claustrophobic & real!
    const buildSlattedDoor = (isLeft: boolean): THREE.Group => {
      const dg = new THREE.Group();
      dg.position.set(isLeft ? -w / 2 + 0.05 : w / 2 - 0.05, 0.12, d / 2 - 0.04);
      const dw = w / 2 - 0.08;
      const offsetX = isLeft ? dw / 2 : -dw / 2;

      const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(dw, 1.15, 0.07)), mats.weatheredWood);
      lower.position.set(offsetX, 0.58, 0);
      const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(dw, 0.45, 0.07)), mats.weatheredWood);
      upper.position.set(offsetX, 1.98, 0);
      dg.add(lower, upper);

      // Slats at eye height with horizontal sight slits
      for (let s = 0; s < 4; s++) {
        const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(dw, 0.07, 0.06)), mats.weatheredWood);
        slat.position.set(offsetX, 1.24 + s * 0.14, 0);
        dg.add(slat);
      }
      return dg;
    };

    const doorLeft = buildSlattedDoor(true);
    const doorRight = buildSlattedDoor(false);

    g.add(back, sideL, sideR, top, bottom, doorLeft, doorRight);
    root.add(g);

    // Forward vector of wardrobe in world space (+Z rotated by facingYaw)
    const fx = Math.sin(facingYaw);
    const fz = Math.cos(facingYaw);

    const hidePos = new THREE.Vector3(wx + fx * 0.05, wy, wz + fz * 0.05);
    const exitPos = new THREE.Vector3(wx + fx * 1.42, wy, wz + fz * 1.42);
    // Camera yaw = 0 faces -Z; compute yaw facing (fx, fz)
    const lookYaw = Math.atan2(-fx, -fz);

    wardrobes.push({
      id,
      label,
      group: g,
      doorLeft,
      doorRight,
      worldPos: new THREE.Vector3(wx, wy + 1.2, wz),
      hidePos,
      exitPos,
      lookYaw,
      doorOpenBlend: 0,
    });

    circleColliders.push({ x: wx, z: wz, radius: 0.72, blocksSight: false });
  };

  // Helper: Build Fully Enterable Town House with Interior Furniture, Door, Ceiling & Wardrobe
  const buildEnterableHouse = (opts: {
    id: string;
    name: string;
    cx: number;
    cz: number;
    w: number; // X width
    d: number; // Z depth
    h: number;
    doorSide: 'east' | 'west';
    useStone: boolean;
    hasLantern?: boolean;
  }) => {
    const { id, name, cx, cz, w, d, h, doorSide, useStone, hasLantern } = opts;
    const by = groundHeightAt(cx, cz);
    const g = new THREE.Group();
    g.position.set(cx, by, cz);
    const wallT = 0.42;
    const wallMat = useStone ? mats.chapelStone : mats.weatheredWood;

    // Floor & ceiling
    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.24, d)), mats.darkWood);
    floor.position.y = 0.12;
    floor.receiveShadow = true;
    const ceiling = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.24, d)), mats.darkWood);
    ceiling.position.y = h + 0.12;
    g.add(floor, ceiling);

    // Pitched slate roof over ceiling
    const rShape = new THREE.Shape();
    rShape.moveTo(-w * 0.56, 0);
    rShape.lineTo(w * 0.56, 0);
    rShape.lineTo(0, h * 0.45);
    rShape.closePath();
    const rGeo = trackGeo(new THREE.ExtrudeGeometry(rShape, { depth: d + 0.9, bevelEnabled: false }));
    rGeo.translate(0, h + 0.22, -(d + 0.9) / 2);
    const roof = new THREE.Mesh(rGeo, mats.slateRoof);
    roof.castShadow = true;
    g.add(roof);

    // North & South solid walls
    const northWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, wallT)), wallMat);
    northWall.position.set(0, h / 2 + 0.18, -d / 2 + wallT / 2);
    northWall.castShadow = true;
    northWall.receiveShadow = true;
    const southWall = northWall.clone();
    southWall.position.z = d / 2 - wallT / 2;
    g.add(northWall, southWall);

    // Solid rear wall opposite doorway
    const backSideX = doorSide === 'east' ? -w / 2 + wallT / 2 : w / 2 - wallT / 2;
    const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, h, d)), wallMat);
    backWall.position.set(backSideX, h / 2 + 0.18, 0);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    // Doorway wall split around a 1.6m wide, 2.45m tall doorway centered at local z = 0
    const frontSideX = doorSide === 'east' ? w / 2 - wallT / 2 : -w / 2 + wallT / 2;
    const segLen = (d - 1.65) / 2;
    const frontN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, h, segLen)), wallMat);
    frontN.position.set(frontSideX, h / 2 + 0.18, -(1.65 / 2 + segLen / 2));
    frontN.castShadow = true;
    const frontS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, h, segLen)), wallMat);
    frontS.position.set(frontSideX, h / 2 + 0.18, 1.65 / 2 + segLen / 2);
    frontS.castShadow = true;
    const lintelH = h - 2.45;
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, lintelH, 1.75)), wallMat);
    lintel.position.set(frontSideX, 2.45 + lintelH / 2 + 0.18, 0);
    g.add(frontN, frontS, lintel);

    // Front Porch overhang
    const porchDir = doorSide === 'east' ? 1 : -1;
    const awning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.14, d - 0.6)), mats.rustedMetal);
    awning.position.set(porchDir * (w / 2 + 0.95), 3.15, 0);
    awning.rotation.z = -porchDir * 0.12;
    g.add(awning);

    // Interior furniture: Wooden table, overturned chair, shelves
    const table = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 0.12, 1.05)), mats.weatheredWood);
    table.position.set(-porchDir * 0.6, 0.92, -0.3);
    table.receiveShadow = true;
    for (const [lx, lz] of [
      [-0.72, -0.4],
      [0.72, -0.4],
      [-0.72, 0.4],
      [0.72, 0.4],
    ]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.85, 0.1)), mats.darkWood);
      leg.position.set(-porchDir * 0.6 + lx, 0.48, -0.3 + lz);
      g.add(leg);
    }
    const shelf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 2.1, 0.55)), mats.darkWood);
    shelf.position.set(0, 1.2, -d / 2 + 0.7);
    const chair = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.95, 0.62)), mats.darkWood);
    chair.position.set(porchDir * 0.5, 0.52, 2.1);
    chair.rotation.set(0.9, 0.4, 0.35);
    g.add(table, shelf, chair);

    // Optional dim flickering oil lantern inside for atmospheric interior warmth
    if (hasLantern) {
      const lanternMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffc978,
          emissive: 0xd98026,
          emissiveIntensity: 2.2,
          roughness: 0.25,
        }),
      );
      const lantern = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.28, 8)), lanternMat);
      lantern.position.set(-porchDir * 1.1, 1.12, -0.5);
      g.add(lantern);
      const lLight = new THREE.PointLight(0xd9842c, 3.2, 11, 1.8);
      lLight.position.set(cx - porchDir * 1.1, by + 1.5, cz - 0.5);
      root.add(lLight);
    }

    root.add(g);

    // Wall colliders (preserving exact doorway gap!)
    boxColliders.push(
      { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz - d / 2 + wallT + 0.12, blocksSight: true },
      { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz + d / 2 - wallT - 0.12, maxZ: cz + d / 2, blocksSight: true },
      {
        minX: cx + backSideX - wallT / 2 - 0.08,
        maxX: cx + backSideX + wallT / 2 + 0.08,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        blocksSight: true,
      },
      {
        minX: cx + frontSideX - wallT / 2 - 0.08,
        maxX: cx + frontSideX + wallT / 2 + 0.08,
        minZ: cz - d / 2,
        maxZ: cz - 0.85,
        blocksSight: true,
      },
      {
        minX: cx + frontSideX - wallT / 2 - 0.08,
        maxX: cx + frontSideX + wallT / 2 + 0.08,
        minZ: cz + 0.85,
        maxZ: cz + d / 2,
        blocksSight: true,
      },
    );

    // Register Indoor Roof Zone (blocks rain & muffles wind/rain audio)
    indoorZones.push({
      id,
      name,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      ceilingY: by + h + 0.5,
    });

    // Hinged Openable Door inside the doorway gap
    const doorWorldX = cx + frontSideX;
    addHingedDoor(
      `door-${id}`,
      `${name} Door`,
      doorWorldX,
      by + 0.22,
      cz - 0.8,
      1.58,
      2.4,
      -Math.PI / 2,
      doorSide === 'east' ? -Math.PI * 0.56 : Math.PI * 0.56,
      {
        minX: doorWorldX - 0.35,
        maxX: doorWorldX + 0.35,
        minZ: cz - 0.85,
        maxZ: cz + 0.85,
        blocksSight: true,
      },
    );

    // Hiding Wardrobe tucked in the rear-south interior corner facing into the room
    const wardX = cx + (doorSide === 'east' ? -w / 2 + 1.05 : w / 2 - 1.05);
    const wardZ = cz + d / 2 - 1.4;
    addWardrobe(
      `wardrobe-${id}`,
      `${name} Wardrobe`,
      wardX,
      by + 0.24,
      wardZ,
      doorSide === 'east' ? Math.PI / 2 : -Math.PI / 2,
    );
  };

  // Build 3 Enterable Main Street Houses
  buildEnterableHouse({
    id: 'general-store',
    name: 'General Store',
    cx: -15.5,
    cz: 42,
    w: 9.2,
    d: 11.2,
    h: 4.4,
    doorSide: 'east',
    useStone: false,
    hasLantern: true,
  });

  buildEnterableHouse({
    id: 'boarding-house',
    name: 'Boarding House',
    cx: 16.0,
    cz: 22,
    w: 9.2,
    d: 10.6,
    h: 4.5,
    doorSide: 'west',
    useStone: false,
    hasLantern: true,
  });

  buildEnterableHouse({
    id: 'caretaker-cottage',
    name: 'Caretaker Cottage',
    cx: -15.0,
    cz: -34,
    w: 8.4,
    d: 9.2,
    h: 4.1,
    doorSide: 'east',
    useStone: false,
    hasLantern: false,
  });

  // Two Outlying Forest Cabins along the Expanded West & East Backroads
  buildEnterableHouse({
    id: 'west-ranger-cabin',
    name: 'West Ranger Cabin',
    cx: -104,
    cz: -54,
    w: 8.6,
    d: 9.8,
    h: 4.1,
    doorSide: 'east',
    useStone: false,
    hasLantern: true,
  });

  buildEnterableHouse({
    id: 'east-logging-cabin',
    name: 'East Logging Cabin',
    cx: 110,
    cz: -38,
    w: 8.8,
    d: 9.6,
    h: 4.1,
    doorSide: 'west',
    useStone: false,
    hasLantern: true,
  });

  // Additional background closed town structures for dense ghost-town street silhouettes
  const buildClosedFacade = (cx: number, cz: number, w: number, h: number, d: number, rotY: number) => {
    const g = new THREE.Group();
    const by = groundHeightAt(cx, cz);
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mats.chapelStone);
    body.position.y = h / 2 + 0.3;
    body.castShadow = true;
    body.receiveShadow = true;
    const rShape = new THREE.Shape();
    rShape.moveTo(-w * 0.56, 0);
    rShape.lineTo(w * 0.56, 0);
    rShape.lineTo(0, h * 0.4);
    rShape.closePath();
    const rGeo = trackGeo(new THREE.ExtrudeGeometry(rShape, { depth: d + 0.8, bevelEnabled: false }));
    rGeo.translate(0, h + 0.3, -(d + 0.8) / 2);
    const roof = new THREE.Mesh(rGeo, mats.slateRoof);
    roof.castShadow = true;
    g.add(body, roof);
    g.position.set(cx, by, cz);
    g.rotation.y = rotY;
    root.add(g);

    const halfX = Math.abs(Math.cos(rotY)) * (w / 2) + Math.abs(Math.sin(rotY)) * (d / 2) + 0.4;
    const halfZ = Math.abs(Math.sin(rotY)) * (w / 2) + Math.abs(Math.cos(rotY)) * (d / 2) + 0.4;
    boxColliders.push({
      minX: cx - halfX,
      maxX: cx + halfX,
      minZ: cz - halfZ,
      maxZ: cz + halfZ,
      blocksSight: true,
    });
  };
  buildClosedFacade(-16.0, 21, 9.6, 6.2, 8.4, Math.PI / 2);
  buildClosedFacade(15.5, 44, 10.2, 5.8, 8.2, -Math.PI / 2);
  buildClosedFacade(15.8, -36, 9.8, 5.4, 7.8, -Math.PI / 2);

  // 5. Town Square Plaza & Fountain (0, 0)
  const plazaGroup = new THREE.Group();
  const plazaY = groundHeightAt(0, 0);
  const plazaBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(12.2, 12.6, 0.16, 12)),
    mats.chapelStone,
  );
  plazaBase.position.y = 0.08;
  plazaBase.receiveShadow = true;
  const basinOuter = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(3.4, 3.7, 0.95, 10)),
    mats.chapelStone,
  );
  basinOuter.position.y = 0.55;
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  const basinRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(3.35, 0.22, 8, 10)),
    mats.graveStone,
  );
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 1.02;
  const pedestal = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.65, 0.95, 2.3, 8)),
    mats.chapelStone,
  );
  pedestal.position.y = 1.45;
  const upperBowl = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.55, 0.55, 0.55, 10)),
    mats.graveStone,
  );
  upperBowl.position.y = 2.65;
  const finial = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 0.9, 8)), mats.graveStone);
  finial.position.y = 3.25;
  plazaGroup.add(plazaBase, basinOuter, basinRim, pedestal, upperBowl, finial);
  plazaGroup.position.set(0, plazaY, 0);
  root.add(plazaGroup);
  circleColliders.push({ x: 0, z: 0, radius: 3.9, blocksSight: false, vaultable: true });

  // 6. Welcome Sign at South Town Approach (-7.6, 66)
  const signTex = makeWelcomeSignTexture();
  disposableTex.push(signTex);
  const signMat = trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.85 }));
  const signGroup = new THREE.Group();
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 3.2, 8));
  const postL = new THREE.Mesh(postGeo, mats.darkWood);
  postL.position.set(-1.55, 1.5, 0);
  const postR = new THREE.Mesh(postGeo, mats.darkWood);
  postR.position.set(1.55, 1.5, 0);
  const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 1.35, 0.14)), [
    mats.darkWood,
    mats.darkWood,
    mats.darkWood,
    mats.darkWood,
    signMat,
    mats.darkWood,
  ]);
  board.position.set(0, 2.35, 0);
  board.castShadow = true;
  const signCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.85, 0.16, 0.34)), mats.slateRoof);
  signCap.position.set(0, 3.08, 0);
  signGroup.add(postL, postR, board, signCap);
  signGroup.position.set(-8.2, groundHeightAt(-8.2, 102), 102);
  signGroup.rotation.y = 0.22;
  root.add(signGroup);
  circleColliders.push({ x: -8.2, z: 102, radius: 1.4, blocksSight: false });

  // 7. Streetlamps along Main Street (1 sputtering amber lamp)
  let flickerLampLight!: THREE.PointLight;
  let flickerLampMat!: THREE.MeshStandardMaterial;
  const lampPositions: [number, number, boolean][] = [
    [-6.2, 46, false],
    [6.2, 26, false],
    [-6.2, 8, true],
    [6.2, -16, false],
    [-6.2, -42, false],
    [6.2, -62, false],
  ];
  lampPositions.forEach(([lx, lz, hasFlicker], idx) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.22, 0.32, 0.9, 8)),
      mats.wroughtIron,
    );
    base.position.y = 0.45;
    const pole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 5.6, 8)),
      mats.wroughtIron,
    );
    pole.position.y = 3.2;
    pole.castShadow = true;
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.08, 0.08)), mats.wroughtIron);
    arm.position.set(lx < 0 ? 0.55 : -0.55, 5.85, 0);
    const hood = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.36, 0.34, 6)), mats.wroughtIron);
    hood.position.set(lx < 0 ? 1.05 : -1.05, 5.75, 0);
    const bulbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: hasFlicker ? 0xd99648 : 0x2a2f35,
        emissive: hasFlicker ? 0xd98a2b : 0x000000,
        emissiveIntensity: hasFlicker ? 2.4 : 0,
        roughness: 0.3,
      }),
    );
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 8, 8)), bulbMat);
    bulb.position.set(lx < 0 ? 1.05 : -1.05, 5.52, 0);
    g.add(base, pole, arm, hood, bulb);
    if (idx === 1 || idx === 4) g.rotation.z = idx === 1 ? 0.09 : -0.07;
    const ly = groundHeightAt(lx, lz);
    g.position.set(lx, ly, lz);
    root.add(g);
    circleColliders.push({ x: lx, z: lz, radius: 0.4, blocksSight: false });

    if (hasFlicker) {
      flickerLampMat = bulbMat;
      flickerLampLight = new THREE.PointLight(0xd98a2b, 5.8, 21, 1.8);
      flickerLampLight.position.set(lx + 1.05, ly + 5.2, lz);
      root.add(flickerLampLight);
    }
  });

  // 8. ST. JUDE'S OLD CHAPEL & GRAVEYARD (-44, -26) — Enterable + Openable Oak Door + 2 Hiding Wardrobes
  const chapelX = -44;
  const chapelZ = -26;
  const chapelY = groundHeightAt(chapelX, chapelZ);
  const chapel = new THREE.Group();
  chapel.position.set(chapelX, chapelY, chapelZ);

  const naveFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.4, 0.32, 18.6)), mats.chapelStone);
  naveFloor.position.y = 0.14;
  naveFloor.receiveShadow = true;
  chapel.add(naveFloor);

  const wallH = 6.4;
  const wallT = 0.65;
  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.2, wallH, wallT)), mats.chapelStone);
  backWall.position.set(0, wallH / 2 + 0.15, -9.0);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, wallH, 18.2)), mats.chapelStone);
  leftWall.position.set(-5.8, wallH / 2 + 0.15, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  const rightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, wallH, 18.2)), mats.chapelStone);
  rightWall.position.set(5.8, wallH / 2 + 0.15, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;

  const frontLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, wallH, wallT)), mats.chapelStone);
  frontLeft.position.set(-3.7, wallH / 2 + 0.15, 9.0);
  frontLeft.castShadow = true;
  const frontRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, wallH, wallT)), mats.chapelStone);
  frontRight.position.set(3.7, wallH / 2 + 0.15, 9.0);
  frontRight.castShadow = true;
  const frontLintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 3.2, wallT + 0.12)), mats.chapelStone);
  frontLintel.position.set(0, 4.95, 9.0);
  frontLintel.castShadow = true;

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-6.6, 0);
  gableShape.lineTo(6.6, 0);
  gableShape.lineTo(0, 5.2);
  gableShape.closePath();
  const roofGeo = trackGeo(new THREE.ExtrudeGeometry(gableShape, { depth: 19.6, bevelEnabled: false }));
  roofGeo.translate(0, 6.4, -9.8);
  const roofMesh = new THREE.Mesh(roofGeo, mats.slateRoof);
  roofMesh.castShadow = true;
  chapel.add(roofMesh);

  const towerBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 12.2, 4.8)), mats.chapelStone);
  towerBase.position.set(0, 12.2, 7.2);
  towerBase.castShadow = true;
  const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.6, 7.2, 4)), mats.slateRoof);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, 21.8, 7.2);
  spire.castShadow = true;
  const crossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 2.1, 0.18)), mats.wroughtIron);
  crossV.position.set(0, 26.1, 7.2);
  const crossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.25, 0.18, 0.18)), mats.wroughtIron);
  crossH.position.set(0, 26.45, 7.2);

  for (let row = 0; row < 4; row++) {
    for (const side of [-2.8, 2.8]) {
      const pew = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.95, 0.72)), mats.darkWood);
      pew.position.set(side, 0.72, 3.6 - row * 2.5);
      pew.castShadow = true;
      pew.receiveShadow = true;
      chapel.add(pew);
    }
  }
  const altar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 1.25, 1.3)), mats.graveStone);
  altar.position.set(0, 0.86, -6.9);
  altar.castShadow = true;

  // Sanctuary candle light on altar
  const candleLight = new THREE.PointLight(0xd98a36, 2.8, 12, 1.8);
  candleLight.position.set(chapelX + 1.1, chapelY + 1.9, chapelZ - 6.8);
  root.add(candleLight);

  const stainedWindow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.2, 3.6)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x354d69,
        emissive: 0x1c2c3f,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      }),
    ),
  );
  stainedWindow.position.set(0, 3.9, -8.62);

  chapel.add(
    backWall,
    leftWall,
    rightWall,
    frontLeft,
    frontRight,
    frontLintel,
    towerBase,
    spire,
    crossV,
    crossH,
    altar,
    stainedWindow,
  );
  root.add(chapel);

  boxColliders.push(
    { minX: chapelX - 6.3, maxX: chapelX + 6.3, minZ: chapelZ - 9.5, maxZ: chapelZ - 8.4, blocksSight: true },
    { minX: chapelX - 6.3, maxX: chapelX - 5.3, minZ: chapelZ - 9.3, maxZ: chapelZ + 9.3, blocksSight: true },
    { minX: chapelX + 5.3, maxX: chapelX + 6.3, minZ: chapelZ - 9.3, maxZ: chapelZ + 9.3, blocksSight: true },
    { minX: chapelX - 6.3, maxX: chapelX - 1.3, minZ: chapelZ + 8.5, maxZ: chapelZ + 9.5, blocksSight: true },
    { minX: chapelX + 1.3, maxX: chapelX + 6.3, minZ: chapelZ + 8.5, maxZ: chapelZ + 9.5, blocksSight: true },
  );

  indoorZones.push({
    id: 'chapel',
    name: "St. Jude's Chapel",
    minX: chapelX - 5.9,
    maxX: chapelX + 5.9,
    minZ: chapelZ - 9.1,
    maxZ: chapelZ + 9.1,
    ceilingY: chapelY + 7.2,
  });

  // Heavy Openable Chapel Entrance Door
  addHingedDoor(
    'door-chapel',
    "St. Jude's Oak Door",
    chapelX - 1.25,
    chapelY + 0.28,
    chapelZ + 8.95,
    2.45,
    3.1,
    0,
    Math.PI * 0.58,
    {
      minX: chapelX - 1.3,
      maxX: chapelX + 1.3,
      minZ: chapelZ + 8.55,
      maxZ: chapelZ + 9.4,
      blocksSight: true,
    },
  );

  // Two Hiding Confessionals / Wardrobes inside St. Jude's Chapel
  addWardrobe('wardrobe-chapel-l', 'Chapel West Confessional', chapelX - 4.7, chapelY + 0.3, chapelZ - 6.4, Math.PI / 2);
  addWardrobe('wardrobe-chapel-r', 'Chapel East Vestry Wardrobe', chapelX + 4.7, chapelY + 0.3, chapelZ - 6.4, -Math.PI / 2);

  // 9. Vaultable Low Stone Wall beside Chapel Yard + Fallen Log near Sawmill
  const lowWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.5, 0.95, 0.55)), mats.chapelStone);
  lowWall.position.set(-28, groundHeightAt(-28, -14) + 0.45, -14);
  lowWall.castShadow = true;
  root.add(lowWall);
  boxColliders.push({
    minX: -33.8,
    maxX: -22.2,
    minZ: -14.4,
    maxZ: -13.6,
    blocksSight: false,
    vaultable: true,
  });

  // 10. Abandoned Rusted Pickup Truck on Main Street (3.2, 29)
  const truck = new THREE.Group();
  const tx = 3.2;
  const tz = 29;
  const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.55, 4.9)), mats.rustedMetal);
  chassis.position.y = 0.72;
  chassis.castShadow = true;
  const hood = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.98, 0.58, 1.65)), mats.rustedMetal);
  hood.position.set(0, 1.15, 1.48);
  const cab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.92, 1.05, 1.55)), mats.rustedMetal);
  cab.position.set(0, 1.55, -0.05);
  cab.castShadow = true;
  const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.74, 0.72, 0.08)), mats.windowGlass);
  windshield.position.set(0, 1.62, 0.72);
  windshield.rotation.x = -0.22;
  const bedSideL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.65, 1.9)), mats.rustedMetal);
  bedSideL.position.set(-0.96, 1.25, -1.52);
  const bedSideR = bedSideL.clone();
  bedSideR.position.x = 0.96;
  const bumper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.24, 0.22)), mats.wroughtIron);
  bumper.position.set(0, 0.56, 2.52);
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12));
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.92 }));
  [
    [-1.02, 0.42, 1.45],
    [1.02, 0.42, 1.45],
    [-1.02, 0.42, -1.55],
    [1.02, 0.42, -1.55],
  ].forEach(([wx, wy, wz]) => {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(wx, wy, wz);
    truck.add(wheel);
  });
  truck.add(chassis, hood, cab, windshield, bedSideL, bedSideR, bumper);
  truck.position.set(tx, groundHeightAt(tx, tz), tz);
  truck.rotation.y = -0.32;
  root.add(truck);
  boxColliders.push({ minX: tx - 1.5, maxX: tx + 1.5, minZ: tz - 2.6, maxZ: tz + 2.6, blocksSight: false });

  // 11. Old Sawmill & Walkable Wooden Creek Bridge
  const bridge = new THREE.Group();
  const bridgeY = groundHeightAt(34, -12);
  const bridgeDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 0.32, 4.8)), mats.weatheredWood);
  bridgeDeck.position.y = 0.16;
  bridgeDeck.receiveShadow = true;
  bridge.add(bridgeDeck);
  for (const rz of [-2.25, 2.25]) {
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 0.16, 0.14)), mats.darkWood);
    rail.position.set(0, 1.2, rz);
    bridge.add(rail);
    for (let px = -6.5; px <= 6.5; px += 3.25) {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.35, 0.18)), mats.darkWood);
      post.position.set(px, 0.65, rz);
      bridge.add(post);
    }
  }
  bridge.position.set(39.5, bridgeY, -12);
  root.add(bridge);

  const mill = new THREE.Group();
  const millX = 55;
  const millZ = -18;
  const millY = groundHeightAt(millX, millZ);
  const millFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13, 0.4, 11)), mats.darkWood);
  millFloor.position.y = 0.2;
  millFloor.receiveShadow = true;
  const millRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.2, 0.28, 12.2)), mats.rustedMetal);
  millRoof.position.y = 5.4;
  millRoof.rotation.z = 0.12;
  millRoof.castShadow = true;
  mill.add(millFloor, millRoof);
  [
    [-5.8, -4.8],
    [5.8, -4.8],
    [-5.8, 4.8],
    [5.8, 4.8],
    [0, -4.8],
  ].forEach(([px, pz]) => {
    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 5.4, 0.36)), mats.darkWood);
    beam.position.set(px, 2.7, pz);
    beam.castShadow = true;
    mill.add(beam);
  });
  const logGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.4, 6.2, 8));
  logGeo.rotateZ(Math.PI / 2);
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c < 3 - row; c++) {
      const log = new THREE.Mesh(logGeo, mats.pineBark);
      log.position.set(1.5, 0.6 + row * 0.68, -2.5 + c * 0.8 + row * 0.4);
      mill.add(log);
    }
  }
  mill.position.set(millX, millY, millZ);
  root.add(mill);
  boxColliders.push({
    minX: millX - 2.2,
    maxX: millX + 5.2,
    minZ: millZ - 4.0,
    maxZ: millZ - 0.6,
    blocksSight: true,
    vaultable: true,
  });
  indoorZones.push({
    id: 'sawmill',
    name: 'Old Sawmill Shed',
    minX: millX - 6.5,
    maxX: millX + 6.5,
    minZ: millZ - 5.5,
    maxZ: millZ + 5.5,
    ceilingY: millY + 5.6,
  });

  // 12. Steel Lattice Water Tower (46, 40)
  const tower = new THREE.Group();
  const wtX = 46;
  const wtZ = 40;
  const wtY = groundHeightAt(wtX, wtZ);
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 14.5, 6));
  [
    [-2.5, -2.5],
    [2.5, -2.5],
    [-2.5, 2.5],
    [2.5, 2.5],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, mats.paintedSteel);
    leg.position.set(lx * 0.85, 7.1, lz * 0.85);
    leg.rotation.z = lx > 0 ? 0.08 : -0.08;
    leg.rotation.x = lz > 0 ? -0.08 : 0.08;
    leg.castShadow = true;
    tower.add(leg);
    circleColliders.push({ x: wtX + lx, z: wtZ + lz, radius: 0.45, blocksSight: false });
  });
  [4.5, 9.2, 13.6].forEach((ry) => {
    const ring = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.7 - ry * 0.05, 0.09, 6, 8)),
      mats.paintedSteel,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    tower.add(ring);
  });
  const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.3, 3.3, 4.8, 14)), mats.rustedMetal);
  tank.position.y = 16.4;
  tank.castShadow = true;
  const tankCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.6, 2.4, 14)), mats.slateRoof);
  tankCap.position.y = 20.0;
  const centralPipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 14.2, 8)), mats.rustedMetal);
  centralPipe.position.y = 7.1;
  tower.add(tank, tankCap, centralPipe);
  tower.position.set(wtX, wtY, wtZ);
  root.add(tower);
  circleColliders.push({ x: wtX, z: wtZ, radius: 0.75, blocksSight: false });

  // 13. North Extraction Gate (0, -138)
  const extractionPos = new THREE.Vector3(0, groundHeightAt(0, -138), -138);
  const gateGroup = new THREE.Group();
  gateGroup.position.copy(extractionPos);

  const pylonGeo = trackGeo(new THREE.BoxGeometry(1.1, 6.2, 1.1));
  const pylonL = new THREE.Mesh(pylonGeo, mats.paintedSteel);
  pylonL.position.set(-5.8, 3.1, 0);
  pylonL.castShadow = true;
  const pylonR = new THREE.Mesh(pylonGeo, mats.paintedSteel);
  pylonR.position.set(5.8, 3.1, 0);
  pylonR.castShadow = true;
  const gantry = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.2, 0.85, 1.2)), mats.paintedSteel);
  gantry.position.set(0, 6.1, 0);

  const extractionGateLeft = new THREE.Group();
  const gateLeafGeo = trackGeo(new THREE.BoxGeometry(5.1, 3.2, 0.28));
  const leafL = new THREE.Mesh(gateLeafGeo, mats.wroughtIron);
  leafL.position.set(-2.6, 1.7, 0);
  extractionGateLeft.add(leafL);

  const extractionGateRight = new THREE.Group();
  const leafR = new THREE.Mesh(gateLeafGeo, mats.wroughtIron);
  leafR.position.set(2.6, 1.7, 0);
  extractionGateRight.add(leafR);

  const booth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 3.1, 2.8)), mats.rustedMetal);
  booth.position.set(8.2, 1.55, 1.4);
  booth.castShadow = true;

  const extractionBeaconLights: THREE.PointLight[] = [];
  const extractionLampMats: THREE.MeshStandardMaterial[] = [];
  [-3.8, 3.8].forEach((bx) => {
    const lMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xaa2424,
        emissive: 0xcc2222,
        emissiveIntensity: 1.8,
        roughness: 0.25,
      }),
    );
    extractionLampMats.push(lMat);
    const bulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.35, 0.35)), lMat);
    bulb.position.set(bx, 5.55, 0.55);
    gateGroup.add(bulb);
    const light = new THREE.PointLight(0xcc2222, 3.8, 28, 1.5);
    light.position.set(extractionPos.x + bx, extractionPos.y + 5.3, extractionPos.z + 1.2);
    root.add(light);
    extractionBeaconLights.push(light);
  });

  gateGroup.add(pylonL, pylonR, gantry, extractionGateLeft, extractionGateRight, booth);
  root.add(gateGroup);
  boxColliders.push(
    { minX: -12, maxX: -5.0, minZ: extractionPos.z - 1.5, maxZ: extractionPos.z + 1.5, blocksSight: true },
    { minX: 5.0, maxX: 12, minZ: extractionPos.z - 1.5, maxZ: extractionPos.z + 1.5, blocksSight: true },
  );

  // 14. Four Industrial Power Relays
  const relayConfigs: Omit<RelayInfo, 'restored' | 'progress'>[] = [
    { id: 'relay-chapel', label: 'Chapel Courtyard Relay', district: "St. Jude's Chapel", x: -30, z: -26 },
    { id: 'relay-main', label: 'Main Street Substation', district: 'Main Street', x: -24, z: 34 },
    { id: 'relay-sawmill', label: 'Sawmill Yard Relay', district: 'Old Sawmill', x: 56, z: -26 },
    { id: 'relay-tower', label: 'Water Tower Relay', district: 'Water Tower', x: 43, z: 48 },
  ];

  relayConfigs.forEach((cfg) => {
    const g = new THREE.Group();
    const ry = groundHeightAt(cfg.x, cfg.z);

    const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.28, 2.2)), mats.chapelStone);
    pad.position.y = 0.14;
    const cabinet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 2.1, 1.25)), mats.paintedSteel);
    cabinet.position.y = 1.3;
    cabinet.castShadow = true;
    const roofCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.92, 0.16, 1.42)), mats.rustedMetal);
    roofCap.position.y = 2.4;

    for (const cx of [-0.45, 0.45]) {
      const coil = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 8)), mats.graveStone);
      coil.position.set(cx, 2.75, 0);
      g.add(coil);
    }

    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.1, 4.8, 8)), mats.wroughtIron);
    mast.position.set(0.65, 3.8, -0.35);
    const lampMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x30343a, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.25 }),
    );
    const lampHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.34, 0.38)), lampMat);
    lampHead.position.set(0.65, 6.15, -0.15);

    const indicatorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc9352b,
        emissive: 0xd93526,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      }),
    );
    const led = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 10, 10)), indicatorMat);
    led.position.set(-0.48, 1.85, 0.65);

    const lever = new THREE.Group();
    lever.position.set(0.32, 1.38, 0.66);
    const leverRod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.56, 6)), mats.wroughtIron);
    leverRod.position.y = 0.24;
    const leverGrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.08, 0.08)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x992e25, roughness: 0.5 })),
    );
    leverGrip.position.y = 0.52;
    lever.add(leverRod, leverGrip);
    lever.rotation.x = 0.65;

    g.add(pad, cabinet, roofCap, mast, lampHead, led, lever);
    g.position.set(cfg.x, ry, cfg.z);
    root.add(g);

    const floodLight = new THREE.PointLight(0xc9352b, 1.8, 10, 1.8);
    floodLight.position.set(cfg.x, ry + 2.2, cfg.z + 0.8);
    root.add(floodLight);

    boxColliders.push({
      minX: cfg.x - 1.15,
      maxX: cfg.x + 1.15,
      minZ: cfg.z - 0.9,
      maxZ: cfg.z + 0.9,
      blocksSight: false,
    });

    relays.push({
      info: { ...cfg, restored: false, progress: 0 },
      group: g,
      indicatorMat,
      lampMat,
      lever,
      floodLight,
    });
  });

  // 15. Scavengeable Supplies: Batteries, Flares, Bandages, Glass Bottles & 6 Lore Notes
  const pickupConfigs: { id: string; kind: PickupKind; x: number; z: number; yOffset?: number; noteId?: string }[] = [
    // Inside General Store
    { id: 'pick-band-1', kind: 'bandage', x: -16.2, z: 40.2, yOffset: 0.28 },
    { id: 'pick-bot-1', kind: 'bottle', x: -14.2, z: 43.4, yOffset: 0.28 },
    { id: 'pick-bat-1', kind: 'battery', x: -17.5, z: 38.8, yOffset: 0.28 },
    // Inside Boarding House
    { id: 'pick-band-2', kind: 'bandage', x: 14.8, z: 20.4, yOffset: 0.28 },
    { id: 'pick-bot-2', kind: 'bottle', x: 17.0, z: 23.8, yOffset: 0.28 },
    // Inside Caretaker Cottage
    { id: 'pick-band-3', kind: 'bandage', x: -16.5, z: -32.2, yOffset: 0.28 },
    { id: 'pick-flare-1', kind: 'flare', x: -13.6, z: -35.8, yOffset: 0.28 },
    // Inside St. Jude's Chapel
    { id: 'pick-bat-2', kind: 'battery', x: -42.5, z: -31.8, yOffset: 0.35 },
    { id: 'pick-band-4', kind: 'bandage', x: -46.8, z: -30.5, yOffset: 0.35 },
    { id: 'pick-flare-2', kind: 'flare', x: -41.0, z: -20.0, yOffset: 0.35 },
    // Outdoor Landmarks & Streets
    { id: 'pick-bot-3', kind: 'bottle', x: -5.4, z: 50.0, yOffset: 0.06 },
    { id: 'pick-bot-4', kind: 'bottle', x: 5.5, z: 14.0, yOffset: 0.06 },
    { id: 'pick-flare-3', kind: 'flare', x: 52.0, z: -15.0, yOffset: 0.42 },
    { id: 'pick-bat-3', kind: 'battery', x: 48.0, z: 37.0, yOffset: 0.06 },
    { id: 'pick-flare-4', kind: 'flare', x: -2.6, z: -4.2, yOffset: 0.16 },
    { id: 'pick-bot-5', kind: 'bottle', x: 42.5, z: 43.0, yOffset: 0.06 },
    // Inside West Ranger Cabin
    { id: 'pick-band-5', kind: 'bandage', x: -105.6, z: -55.8, yOffset: 0.28 },
    { id: 'pick-bat-4', kind: 'battery', x: -102.8, z: -52.2, yOffset: 0.28 },
    { id: 'pick-bot-6', kind: 'bottle', x: -104.2, z: -57.2, yOffset: 0.28 },
    // Inside East Logging Cabin
    { id: 'pick-band-6', kind: 'bandage', x: 111.4, z: -39.6, yOffset: 0.28 },
    { id: 'pick-flare-5', kind: 'flare', x: 108.6, z: -36.2, yOffset: 0.28 },
    { id: 'pick-bot-7', kind: 'bottle', x: 110.5, z: -41.0, yOffset: 0.28 },
    ...TOWN_LORE_NOTES.map((n) => ({
      id: `pick-${n.id}`,
      kind: 'note' as PickupKind,
      x: n.x,
      z: n.z,
      yOffset: n.yOffset ?? 0.3,
      noteId: n.id,
    })),
  ];

  const batteryBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29838,
      emissive: 0x3b2c0a,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.65,
    }),
  );
  const flareBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xba3125,
      emissive: 0x3e0c08,
      emissiveIntensity: 0.5,
      roughness: 0.45,
      metalness: 0.25,
    }),
  );
  const bandageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8dfd4,
      emissive: 0x1c2620,
      emissiveIntensity: 0.35,
      roughness: 0.85,
    }),
  );
  const bandageBandMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa62a24, roughness: 0.65 }));
  const bottleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3f6e49,
      emissive: 0x0d1c10,
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
    }),
  );
  const noteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdcd2bc,
      emissive: 0x383225,
      emissiveIntensity: 0.48,
      roughness: 0.9,
    }),
  );
  const capMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.4, metalness: 0.7 }),
  );

  pickupConfigs.forEach((cfg) => {
    const g = new THREE.Group();
    if (cfg.kind === 'battery') {
      const cell = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.32, 10)), batteryBodyMat);
      cell.position.y = 0.2;
      const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8)), capMat);
      cap.position.y = 0.38;
      g.add(cell, cap);
    } else if (cfg.kind === 'flare') {
      const tube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.4, 10)), flareBodyMat);
      tube.rotation.z = Math.PI / 2.2;
      tube.position.y = 0.12;
      const tip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10)), capMat);
      tip.rotation.z = Math.PI / 2.2;
      tip.position.set(0.18, 0.14, 0);
      g.add(tube, tip);
    } else if (cfg.kind === 'bandage') {
      const roll = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 12)), bandageMat);
      roll.rotation.x = Math.PI / 2;
      roll.position.y = 0.14;
      const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.125, 0.125, 0.05, 12)), bandageBandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.14;
      g.add(roll, band);
    } else if (cfg.kind === 'bottle') {
      const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.078, 0.24, 10)), bottleMat);
      body.position.y = 0.13;
      const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.05, 0.14, 8)), bottleMat);
      neck.position.y = 0.3;
      g.add(body, neck);
    } else {
      const sheet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.015, 0.42)), noteMat);
      sheet.position.y = 0.03;
      sheet.rotation.y = 0.25;
      g.add(sheet);
    }

    const py = groundHeightAt(cfg.x, cfg.z) + (cfg.yOffset ?? 0.05);
    g.position.set(cfg.x, py, cfg.z);
    root.add(g);

    pickups.push({
      info: { id: cfg.id, kind: cfg.kind, x: cfg.x, z: cfg.z, collected: false, noteId: cfg.noteId },
      mesh: g,
    });
  });

  // 16. Instanced Graveyard Headstones
  const graveCount = 38;
  const graveGeo = trackGeo(new THREE.BoxGeometry(0.75, 1.35, 0.22));
  graveGeo.translate(0, 0.65, 0);
  const graveInst = new THREE.InstancedMesh(graveGeo, mats.graveStone, graveCount);
  graveInst.castShadow = true;
  graveInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let gi = 0;
  for (let row = 0; row < 5 && gi < graveCount; row++) {
    for (let col = 0; col < 8 && gi < graveCount; col++) {
      const gx = -64 + col * 3.1 + (rand() - 0.5) * 0.9;
      const gz = -48 + row * 4.2 + (rand() - 0.5) * 1.1;
      if (gx > -52 && gx < -36 && gz > -38 && gz < -15) continue;
      dummy.position.set(gx, groundHeightAt(gx, gz) - 0.05, gz);
      dummy.rotation.set((rand() - 0.5) * 0.22, (rand() - 0.5) * 0.45, (rand() - 0.5) * 0.18);
      dummy.scale.set(0.85 + rand() * 0.35, 0.78 + rand() * 0.55, 0.9 + rand() * 0.3);
      dummy.updateMatrix();
      graveInst.setMatrixAt(gi, dummy.matrix);
      tint.setRGB(0.85 + rand() * 0.2, 0.87 + rand() * 0.18, 0.85 + rand() * 0.2);
      graveInst.setColorAt(gi, tint);
      gi++;
    }
  }
  graveInst.count = gi;
  graveInst.instanceMatrix.needsUpdate = true;
  if (graveInst.instanceColor) graveInst.instanceColor.needsUpdate = true;
  graveInst.computeBoundingSphere();
  root.add(graveInst);

  // 17. Hyper-Realistic Procedural Pacific Northwest Conifers, Skeletal Dead Trees & Woodland Ferns
  const createConiferTrunkGeo = (): THREE.BufferGeometry => {
    const geo = new THREE.CylinderGeometry(0.11, 0.44, 11.4, 9, 6);
    geo.translate(0, 5.7, 0);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const vx = pa.getX(i);
      const vy = pa.getY(i);
      const vz = pa.getZ(i);
      const ang = Math.atan2(vz, vx);
      // Organic root flare buttresses near ground
      const rootT = Math.max(0, 1 - vy / 2.2);
      const flare = 1 + rootT * rootT * (0.38 + 0.26 * Math.cos(ang * 5));
      // Slight organic trunk bend
      const bendX = Math.sin(vy * 0.32) * 0.09;
      const bendZ = Math.cos(vy * 0.26) * 0.07;
      pa.setXYZ(i, vx * flare + bendX, vy, vz * flare + bendZ);
    }
    geo.computeVertexNormals();
    return trackGeo(geo);
  };

  // Multi-ring scalloped drooping bough skirt geometry mapped to alpha-cutout pine needle fronds
  const createPineBoughTierGeo = (
    radius: number,
    height: number,
    yBase: number,
    lobes: number,
    droop: number,
    rotOffset: number,
  ): THREE.BufferGeometry => {
    const radialSegs = 28;
    const rings = 3; // 0 = apex, 1 = mid arch, 2 = lower-mid, 3 = outer scalloped drooping fringe
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let r = 0; r <= rings; r++) {
      const ringT = r / rings;
      for (let s = 0; s <= radialSegs; s++) {
        const u = s / radialSegs;
        const theta = u * Math.PI * 2 + rotOffset;
        const lobeWave = 0.72 + 0.34 * Math.pow(Math.sin(theta * lobes * 0.5), 2);
        const microJagged = 1 + 0.08 * Math.sin(theta * (lobes * 2 + 1));
        const rad = radius * Math.pow(ringT, 0.88) * (1 + (lobeWave * microJagged - 1) * ringT);
        // Arch out slightly then droop downward at bough tips like rain-heavy Douglas fir limbs
        const yArch = height * Math.pow(1 - ringT, 1.18);
        const yDroop = -droop * ringT * ringT * lobeWave;
        const y = yBase + yArch + yDroop;
        positions.push(Math.cos(theta) * rad, y, Math.sin(theta) * rad);
        // v = 0 at outer tips (alpha cutout jagged edge), v = 1 at inner apex
        uvs.push(u, 1 - ringT);
      }
    }

    const rowLen = radialSegs + 1;
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = r * rowLen + s;
        const b = (r + 1) * rowLen + s;
        const c = (r + 1) * rowLen + s + 1;
        const d = r * rowLen + s + 1;
        indices.push(a, b, c, a, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return trackGeo(geo);
  };

  // Merge helper for gnarled multi-branch skeletal dead trees & multi-plane ferns
  const mergeGeos = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
    const posList: number[] = [];
    const normList: number[] = [];
    const uvList: number[] = [];
    const idxList: number[] = [];
    let vertOffset = 0;

    for (const part of parts) {
      const g = part.index ? part : part.clone();
      const pos = g.attributes.position;
      const norm = g.attributes.normal;
      const uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        posList.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        if (norm) normList.push(norm.getX(i), norm.getY(i), norm.getZ(i));
        else normList.push(0, 1, 0);
        if (uv) uvList.push(uv.getX(i), uv.getY(i));
        else uvList.push(0, 0);
      }
      if (g.index) {
        for (let i = 0; i < g.index.count; i++) {
          idxList.push(g.index.getX(i) + vertOffset);
        }
      } else {
        for (let i = 0; i < pos.count; i++) {
          idxList.push(i + vertOffset);
        }
      }
      vertOffset += pos.count;
      part.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(posList, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normList, 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvList, 2));
    merged.setIndex(idxList);
    return trackGeo(merged);
  };

  const createDeadTreeGeo = (): THREE.BufferGeometry => {
    const parts: THREE.BufferGeometry[] = [];
    const addLimb = (
      rTop: number,
      rBot: number,
      len: number,
      x: number,
      y: number,
      z: number,
      rx: number,
      ry: number,
      rz: number,
    ) => {
      const cyl = new THREE.CylinderGeometry(rTop, rBot, len, 6, 1);
      cyl.translate(0, len * 0.5, 0);
      const m = new THREE.Matrix4();
      m.compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
      );
      cyl.applyMatrix4(m);
      parts.push(cyl);
    };
    // Crooked lower & upper trunk
    addLimb(0.24, 0.44, 4.4, 0, 0, 0, 0.05, 0, -0.04);
    addLimb(0.11, 0.24, 4.2, 0.16, 4.2, 0.2, -0.08, 0, 0.11);
    // Four gnarled forked primary boughs
    addLimb(0.05, 0.14, 3.1, 0.08, 3.6, 0.1, 0.45, 0.2, 0.78);
    addLimb(0.045, 0.13, 3.3, 0.05, 4.6, 0.15, -0.52, -0.3, -0.85);
    addLimb(0.04, 0.11, 2.7, -0.08, 5.8, -0.05, 0.68, 0.5, -0.45);
    addLimb(0.035, 0.1, 2.4, -0.22, 6.7, -0.1, -0.42, 0.2, 0.62);
    // Crooked secondary twigs
    addLimb(0.02, 0.055, 1.5, -1.5, 5.1, 0.85, 0.2, 0, 0.35);
    addLimb(0.02, 0.055, 1.6, 1.7, 6.1, -0.9, -0.25, 0, -0.32);
    addLimb(0.018, 0.05, 1.35, -0.5, 7.6, -0.9, 0.3, 0, 0.5);
    return mergeGeos(parts);
  };

  const createFernClusterGeo = (): THREE.BufferGeometry => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) {
      const plane = new THREE.PlaneGeometry(1.85, 1.25, 2, 2);
      plane.translate(0, 0.56, 0);
      plane.rotateY((i * Math.PI) / 3);
      parts.push(plane);
    }
    return mergeGeos(parts);
  };

  const treePositions: { x: number; z: number; scale: number; hScale: number; rot: number }[] = [];
  const isClearForTree = (x: number, z: number): boolean => {
    const r = Math.hypot(x, z);
    if (r < 23) return false;
    // Main Valley Highway + utility poles corridor
    if (Math.abs(x) < 12.2 && z > -162 && z < 162) return false;
    // Curved forest backroads clearance
    if (minDistToSideRoad(x, z) < 7.2) return false;
    // Chapel & Graveyard clearing
    if (x > -66 && x < -24 && z > -54 && z < -8) return false;
    // Main Street houses
    if (x > -28 && x < 28 && z > 8 && z < 56) return false;
    if (x > -26 && x < 26 && z > -46 && z < -22) return false;
    // Sawmill & Creek bridge clearing
    if (x > 29 && x < 69 && z > -35 && z < -2) return false;
    // Water Tower clearing
    if (x > 33 && x < 59 && z > 27 && z < 57) return false;
    // Outlying Forest Cabins clearings
    if (x > -115 && x < -93 && z > -65 && z < -43) return false;
    if (x > 99 && x < 121 && z > -49 && z < -27) return false;
    // Creek channel itself
    const creekX = 39 + Math.sin(z * 0.032) * 5.2;
    if (Math.abs(x - creekX) < 7.5 && Math.abs(z) < 175) return false;
    return true;
  };

  for (let i = 0; i < 1150 && treePositions.length < 840; i++) {
    const angle = rand() * Math.PI * 2;
    // Dense foreground forest + sweeping valley flanks + mountain ridge treeline
    const dist =
      i < 460
        ? 26 + rand() * 118
        : i < 860
          ? 112 + rand() * 64
          : 170 + rand() * 78;
    const tx2 = Math.cos(angle) * dist;
    const tz2 = Math.sin(angle) * dist;
    if (!isClearForTree(tx2, tz2)) continue;
    treePositions.push({
      x: tx2,
      z: tz2,
      scale: 0.78 + rand() * 0.88,
      hScale: 0.88 + rand() * 0.36,
      rot: rand() * Math.PI * 2,
    });
  }

  const trunkGeo = createConiferTrunkGeo();
  const tier1Geo = createPineBoughTierGeo(3.45, 3.25, 2.55, 8, 1.05, 0.0);
  const tier2Geo = createPineBoughTierGeo(2.85, 3.15, 4.7, 7, 0.92, 0.48);
  const tier3Geo = createPineBoughTierGeo(2.22, 2.95, 6.8, 7, 0.78, 1.05);
  const tier4Geo = createPineBoughTierGeo(1.54, 2.65, 8.75, 6, 0.58, 1.72);
  const spireGeo = createPineBoughTierGeo(0.86, 2.55, 10.35, 5, 0.3, 2.35);

  const countTrees = treePositions.length;
  const trunksInst = new THREE.InstancedMesh(trunkGeo, mats.pineBark, countTrees);
  const tier1Inst = new THREE.InstancedMesh(tier1Geo, mats.pineFoliage, countTrees);
  const tier2Inst = new THREE.InstancedMesh(tier2Geo, mats.pineFoliage, countTrees);
  const tier3Inst = new THREE.InstancedMesh(tier3Geo, mats.pineFoliage, countTrees);
  const tier4Inst = new THREE.InstancedMesh(tier4Geo, mats.pineFoliage, countTrees);
  const spireInst = new THREE.InstancedMesh(spireGeo, mats.pineFoliage, countTrees);

  trunksInst.castShadow = !isSoftwareGl;
  tier1Inst.castShadow = !isSoftwareGl;
  tier2Inst.castShadow = !isSoftwareGl;
  trunksInst.receiveShadow = true;

  treePositions.forEach((tp, idx) => {
    const ty = groundHeightAt(tp.x, tp.z) - 0.25;
    dummy.position.set(tp.x, ty, tp.z);
    dummy.rotation.set((rand() - 0.5) * 0.055, tp.rot, (rand() - 0.5) * 0.055);
    dummy.scale.set(tp.scale, tp.scale * tp.hScale, tp.scale);
    dummy.updateMatrix();

    trunksInst.setMatrixAt(idx, dummy.matrix);
    tier1Inst.setMatrixAt(idx, dummy.matrix);
    tier2Inst.setMatrixAt(idx, dummy.matrix);
    tier3Inst.setMatrixAt(idx, dummy.matrix);
    tier4Inst.setMatrixAt(idx, dummy.matrix);
    spireInst.setMatrixAt(idx, dummy.matrix);

    // Rich nocturnal Pacific Northwest spruce/hemlock/fir tint variation
    const shade = 0.72 + rand() * 0.42;
    const blueShift = rand() * 0.08;
    tint.setRGB(shade * 0.86, shade * 1.0, shade * (0.9 + blueShift));
    tier1Inst.setColorAt(idx, tint);
    tier2Inst.setColorAt(idx, tint);
    tier3Inst.setColorAt(idx, tint);
    tier4Inst.setColorAt(idx, tint);
    spireInst.setColorAt(idx, tint);

    if (Math.hypot(tp.x, tp.z) < 174) {
      circleColliders.push({ x: tp.x, z: tp.z, radius: 0.48 * tp.scale, blocksSight: false });
    }
  });
  [trunksInst, tier1Inst, tier2Inst, tier3Inst, tier4Inst, spireInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  });

  // 17b. Gnarled Skeletal Dead Trees around Graveyard, Creek Banks & Foggy Forest Clearings
  const deadTreeGeo = createDeadTreeGeo();
  const deadCount = 68;
  const deadInst = new THREE.InstancedMesh(deadTreeGeo, mats.pineBark, deadCount);
  deadInst.castShadow = !isSoftwareGl;
  let di = 0;
  for (let i = 0; i < 140 && di < deadCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = i < 24 ? 32 + rand() * 55 : 58 + rand() * 112;
    const dx = Math.cos(a) * d;
    const dz = Math.sin(a) * d;
    if (!isClearForTree(dx, dz)) continue;
    const s = 0.85 + rand() * 0.65;
    dummy.position.set(dx, groundHeightAt(dx, dz) - 0.18, dz);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(s, s * (0.9 + rand() * 0.3), s);
    dummy.updateMatrix();
    deadInst.setMatrixAt(di, dummy.matrix);
    if (d < 172) {
      circleColliders.push({ x: dx, z: dz, radius: 0.44 * s, blocksSight: false });
    }
    di++;
  }
  deadInst.count = di;
  deadInst.instanceMatrix.needsUpdate = true;
  deadInst.computeBoundingSphere();
  root.add(deadInst);

  // 17c. Instanced Woodland Ferns & Forest Undergrowth along Roadside Ditches & Tree Lines
  const fernGeo = createFernClusterGeo();
  const fernCount = 280;
  const fernInst = new THREE.InstancedMesh(fernGeo, mats.fernFoliage, fernCount);
  let fi = 0;
  for (let i = 0; i < 420 && fi < fernCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = 18 + rand() * 150;
    const fx = Math.cos(a) * d;
    const fz = Math.sin(a) * d;
    if (Math.abs(fx) < 7.6 && Math.abs(fz) < 156) continue;
    if (minDistToSideRoad(fx, fz) < 4.4) continue;
    if (fx > -24 && fx < 24 && fz > 10 && fz < 52) continue;
    const fs = 0.72 + rand() * 0.95;
    dummy.position.set(fx, groundHeightAt(fx, fz) - 0.06, fz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(fs, fs * (0.85 + rand() * 0.35), fs);
    dummy.updateMatrix();
    fernInst.setMatrixAt(fi, dummy.matrix);
    const sh = 0.75 + rand() * 0.38;
    tint.setRGB(sh * 0.88, sh, sh * 0.85);
    fernInst.setColorAt(fi, tint);
    fi++;
  }
  fernInst.count = fi;
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  fernInst.computeBoundingSphere();
  root.add(fernInst);

  // 18. Instanced Mossy Valley Boulders across Expanded Map
  const rockCount = 175;
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.15, 0));
  const rockInst = new THREE.InstancedMesh(rockGeo, mats.chapelStone, rockCount);
  rockInst.receiveShadow = true;
  let ri = 0;
  for (let i = 0; i < 240 && ri < rockCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = i < 95 ? 24 + rand() * 125 : 138 + rand() * 48;
    const rx = Math.cos(a) * d;
    const rz = Math.sin(a) * d;
    if (Math.abs(rx) < 10.5 && rz > -158 && rz < 158) continue;
    if (minDistToSideRoad(rx, rz) < 6.0) continue;
    if (rx > -114 && rx < -94 && rz > -64 && rz < -44) continue;
    if (rx > 100 && rx < 120 && rz > -48 && rz < -28) continue;
    const s = 0.75 + rand() * 2.25;
    dummy.position.set(rx, groundHeightAt(rx, rz) + s * 0.3, rz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(s * (0.8 + rand() * 0.5), s * 0.65, s * (0.8 + rand() * 0.5));
    dummy.updateMatrix();
    rockInst.setMatrixAt(ri, dummy.matrix);
    if (d < 170) {
      circleColliders.push({ x: rx, z: rz, radius: s * 0.85, blocksSight: false, vaultable: s < 1.3 });
    }
    ri++;
  }
  rockInst.count = ri;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  root.add(rockInst);

  // 19. Drifting Nocturnal Mist Sprites across Expanded Valley
  const mistCount = 96;
  for (let i = 0; i < mistCount; i++) {
    const mx = (rand() - 0.5) * 310;
    const mz = (rand() - 0.5) * 310;
    const sprite = new THREE.Sprite(mats.mistSprite);
    const scale = 14 + rand() * 20;
    sprite.scale.set(scale, scale * 0.42, 1);
    sprite.position.set(mx, groundHeightAt(mx, mz) + 1.6 + rand() * 2.4, mz);
    root.add(sprite);
    mistSprites.push({
      sprite,
      baseX: mx,
      baseZ: mz,
      phase: rand() * Math.PI * 2,
      speed: 0.16 + rand() * 0.2,
    });
  }

  // 20. Open-World + Forest Loop + Interior Doorstep Waypoints for Hunter Stalker
  const waypointCoords: [number, number][] = [
    [0, 108],
    [0, 82],
    [0, 56],
    [0, 38],
    [0, 18],
    [0, -14],
    [0, -38],
    [0, -76],
    [0, -118],
    [-9.2, 42], // Outside General Store door
    [9.8, 22], // Outside Boarding House door
    [-9.2, -34], // Outside Caretaker Cottage door
    [-26, -18],
    [-44, -14], // Outside St. Jude's Chapel door
    [-44, -24], // Inside Chapel nave
    [-72, -34], // West Forest Road
    [-97, -54], // Outside West Ranger Cabin door
    [-120, 8], // West Pine Loop Bend
    [-96, 62], // South-West Forest Loop
    [-40, 84], // South-West Approach
    [22, 12],
    [28, -12],
    [48, -12],
    [54, -28],
    [88, -22], // East Logging Road
    [103, -38], // Outside East Logging Cabin door
    [32, 34],
    [42, 46],
    [82, 50], // SE Ridge Road
    [-26, 40],
  ];
  const waypoints = waypointCoords.map(([wx, wz]) => new THREE.Vector3(wx, groundHeightAt(wx, wz), wz));

  const landmarks: LandmarkInfo[] = [
    { id: 'extraction', name: 'North Extraction Gate', x: 0, z: -138 },
    { id: 'chapel', name: "St. Jude's Chapel", x: -44, z: -26 },
    { id: 'ranger', name: 'West Ranger Cabin', x: -104, z: -54 },
    { id: 'logging', name: 'East Logging Cabin', x: 110, z: -38 },
    { id: 'square', name: 'Town Square', x: 0, z: 0 },
    { id: 'sawmill', name: 'Old Sawmill', x: 55, z: -18 },
    { id: 'tower', name: 'Water Tower', x: 46, z: 40 },
    { id: 'main', name: 'Main Street', x: 0, z: 34 },
  ];

  const isIndoorsAt = (x: number, z: number): boolean => {
    for (let i = 0; i < indoorZones.length; i++) {
      const iz = indoorZones[i];
      if (x > iz.minX && x < iz.maxX && z > iz.minZ && z < iz.maxZ) return true;
    }
    return false;
  };

  return {
    root,
    groundHeightAt,
    surfaceAt,
    districtAt,
    isIndoorsAt,
    boxColliders,
    circleColliders,
    indoorZones,
    doors,
    wardrobes,
    relays,
    pickups,
    landmarks,
    waypoints,
    mistSprites,
    extractionPos,
    extractionGateLeft,
    extractionGateRight,
    extractionBeaconLights,
    extractionLampMats,
    flickerLampLight,
    flickerLampMat,
    playableRadius: 172,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTex.forEach((t) => t.dispose());
      scene.remove(root);
    },
  };
}
