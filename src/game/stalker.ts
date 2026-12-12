import * as THREE from 'three';
import { ColliderBox, StalkerState } from './types';
import { DoorVisual, WardrobeVisual, WorldData } from './world';

const _toPlayer = new THREE.Vector3();
const _moveDir = new THREE.Vector3();

function segmentIntersectsBox2D(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  box: ColliderBox,
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dz = z2 - z1;

  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-6) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };

  if (
    clip(-dx, x1 - box.minX) &&
    clip(dx, box.maxX - x1) &&
    clip(-dz, z1 - box.minZ) &&
    clip(dz, box.maxZ - z1)
  ) {
    return t0 <= t1;
  }
  return false;
}

export interface StalkerCallbacks {
  onSpotPlayer: () => void;
  onOpenDoor: (door: DoorVisual, violent: boolean) => void;
  onCheckWardrobe: (wardrobe: WardrobeVisual) => void;
  onPullOutOfWardrobe: (wardrobe: WardrobeVisual) => void;
}

export interface StalkerUpdateResult {
  distance: number;
  hitPlayer: boolean;
  chasing: boolean;
  inspectingWardrobe: boolean;
}

export class StalkerEntity {
  public readonly group: THREE.Group;
  public readonly position = new THREE.Vector3();
  public state: StalkerState = 'PATROL';
  public alertLevel = 0;
  public isMoving = false;
  public yaw = 0;

  private readonly world: WorldData;
  private readonly headPivot: THREE.Group;
  private readonly leftArm: THREE.Group;
  private readonly rightArm: THREE.Group;
  private readonly leftLeg: THREE.Group;
  private readonly rightLeg: THREE.Group;
  private readonly torso: THREE.Group;
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  private targetPos = new THREE.Vector3();
  private waypointIdx = 0;
  private stateTimer = 0;
  private stunTimer = 0;
  private gaitPhase = 0;
  private lastKnownPlayerPos = new THREE.Vector3();
  private flareRecoilCooldown = 0;
  private attackCooldown = 0;
  private swipeAnim = 0;

  // Door-opening & wardrobe-inspection state
  private pendingDoor: DoorVisual | null = null;
  private doorRattleTimer = 0;
  private inspectingTarget: WardrobeVisual | null = null;
  private inspectTimer = 0;
  private announcedInspect = false;
  private wardrobeIgnoreCooldown = 0;

  constructor(scene: THREE.Scene, world: WorldData) {
    this.world = world;
    this.group = new THREE.Group();

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposableGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposableMats.push(m);
      return m;
    };

    const skinMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b3d3a,
        roughness: 0.84,
        metalness: 0.08,
      }),
    );
    const shroudMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x121417,
        roughness: 0.94,
        metalness: 0.04,
      }),
    );
    const boneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x767972,
        roughness: 0.72,
        metalness: 0.06,
      }),
    );
    const eyeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd4e2f0,
        emissive: 0xaac4de,
        emissiveIntensity: 1.5,
        roughness: 0.15,
      }),
    );

    // 1. Pelvis / tattered lower cloak
    const pelvis = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.34, 0.52, 8)), shroudMat);
    pelvis.position.y = 1.15;
    pelvis.castShadow = true;
    this.group.add(pelvis);

    // 2. Articulated hunched torso & protruding spine ribs
    this.torso = new THREE.Group();
    this.torso.position.set(0, 1.38, 0);
    const chest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.2, 0.92, 8)), shroudMat);
    chest.position.y = 0.44;
    chest.rotation.x = 0.22;
    chest.castShadow = true;
    this.torso.add(chest);

    const shoulders = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.22, 0.34)), shroudMat);
    shoulders.position.set(0, 0.88, 0.1);
    shoulders.castShadow = true;
    this.torso.add(shoulders);

    for (let i = 0; i < 4; i++) {
      const vertebra = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 6, 6)), boneMat);
      vertebra.position.set(0, 0.22 + i * 0.2, -0.14 + i * 0.03);
      this.torso.add(vertebra);
    }

    // 3. Elongated crooked neck & sunken skull head
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.96, 0.14);
    const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 0.28, 7)), skinMat);
    neck.position.set(0, 0.12, 0.04);
    neck.rotation.x = 0.28;
    const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.21, 12, 10)), boneMat);
    skull.scale.set(0.86, 1.22, 0.98);
    skull.position.set(0, 0.34, 0.09);
    skull.castShadow = true;
    const jaw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.16, 0.18)), skinMat);
    jaw.position.set(0, 0.17, 0.13);

    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.028, 6, 6));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.065, 0.36, 0.26);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.065, 0.36, 0.26);

    this.headPivot.add(neck, skull, jaw, eyeL, eyeR);
    this.torso.add(this.headPivot);

    // 4. Unnaturally long dragging arms with clawed hands
    const buildArm = (side: -1 | 1): THREE.Group => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.44, 0.84, 0.08);
      const upper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.055, 0.72, 7)), shroudMat);
      upper.position.y = -0.34;
      upper.castShadow = true;
      const forearm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.038, 0.78, 7)), skinMat);
      forearm.position.set(0, -1.02, 0.08);
      forearm.rotation.x = -0.22;
      const claw = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.065, 0.28, 5)), boneMat);
      claw.position.set(0, -1.48, 0.16);
      claw.rotation.x = Math.PI - 0.25;
      arm.add(upper, forearm, claw);
      return arm;
    };

    this.leftArm = buildArm(-1);
    this.rightArm = buildArm(1);
    this.torso.add(this.leftArm, this.rightArm);
    this.group.add(this.torso);

    // 5. Tall gaunt articulated legs
    const buildLeg = (side: -1 | 1): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.18, 1.12, 0);
      const thigh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.065, 0.62, 7)), shroudMat);
      thigh.position.y = -0.3;
      thigh.castShadow = true;
      const shin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.045, 0.62, 7)), skinMat);
      shin.position.set(0, -0.84, -0.02);
      leg.add(thigh, shin);
      return leg;
    };

    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);
    this.group.add(this.leftLeg, this.rightLeg);

    scene.add(this.group);
    this.reset();
  }

  public reset(): void {
    const startX = -16;
    const startZ = -48;
    this.position.set(startX, this.world.groundHeightAt(startX, startZ), startZ);
    this.group.position.copy(this.position);
    this.state = 'PATROL';
    this.alertLevel = 0;
    this.stunTimer = 0;
    this.stateTimer = 0;
    this.flareRecoilCooldown = 0;
    this.attackCooldown = 0;
    this.swipeAnim = 0;
    this.pendingDoor = null;
    this.doorRattleTimer = 0;
    this.inspectingTarget = null;
    this.inspectTimer = 0;
    this.announcedInspect = false;
    this.wardrobeIgnoreCooldown = 0;
    this.waypointIdx = 3;
    this.targetPos.copy(this.world.waypoints[this.waypointIdx]);
  }

  public canSeePoint(x: number, z: number, range = 28): boolean {
    if (this.state === 'STUNNED') return false;
    const dist = Math.hypot(x - this.position.x, z - this.position.z);
    if (dist > range) return false;
    return this.hasLineOfSight(x, z);
  }

  public notifySound(x: number, z: number, hearingRadius: number, isLoudEvent = false): void {
    if (this.state === 'STUNNED') return;
    const dist = Math.hypot(x - this.position.x, z - this.position.z);
    if (dist > hearingRadius) return;

    const strength = 1 - dist / hearingRadius;
    this.alertLevel = Math.min(1, this.alertLevel + strength * (isLoudEvent ? 0.72 : 0.34));

    if (this.state !== 'CHASE' && this.state !== 'CHECK_HIDING') {
      this.targetPos.set(x, this.world.groundHeightAt(x, z), z);
      this.lastKnownPlayerPos.copy(this.targetPos);
      this.state = isLoudEvent || strength > 0.38 ? 'INVESTIGATE' : 'STALK';
      this.stateTimer = isLoudEvent ? 14.5 : 9.0;
    } else if (this.state === 'CHASE' && isLoudEvent && dist < 24) {
      this.targetPos.set(x, this.world.groundHeightAt(x, z), z);
    } else if (this.state === 'CHECK_HIDING' && isLoudEvent && dist > 5) {
      // A loud distraction bottle outside can pull the Stalker away from checking a wardrobe!
      this.inspectingTarget = null;
      this.announcedInspect = false;
      this.targetPos.set(x, this.world.groundHeightAt(x, z), z);
      this.state = 'INVESTIGATE';
      this.stateTimer = 14.0;
    }
  }

  public triggerFlareRecoil(flareX: number, flareZ: number, onRecoilAudio: () => void): boolean {
    if (this.flareRecoilCooldown > 0) return false;
    const dist = Math.hypot(flareX - this.position.x, flareZ - this.position.z);
    if (dist < 10.5) {
      this.state = 'STUNNED';
      this.stunTimer = 4.8;
      this.flareRecoilCooldown = 6.5;
      this.alertLevel = 0.25;
      this.pendingDoor = null;
      this.inspectingTarget = null;
      this.announcedInspect = false;
      const awayX = this.position.x + (this.position.x - flareX) * 2.5;
      const awayZ = this.position.z + (this.position.z - flareZ) * 2.5;
      this.targetPos.set(
        THREE.MathUtils.clamp(awayX, -156, 156),
        this.world.groundHeightAt(awayX, awayZ),
        THREE.MathUtils.clamp(awayZ, -156, 156),
      );
      onRecoilAudio();
      return true;
    }
    return false;
  }

  private hasLineOfSight(px: number, pz: number): boolean {
    for (let i = 0; i < this.world.boxColliders.length; i++) {
      const box = this.world.boxColliders[i];
      if (!box.blocksSight) continue;
      if (segmentIntersectsBox2D(this.position.x, this.position.z, px, pz, box)) {
        return false;
      }
    }
    return true;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerFlashlightOn: boolean,
    playerCrouching: boolean,
    playerHidingWardrobe: WardrobeVisual | null,
    playerHoldingBreath: boolean,
    playerBleeding: boolean,
    sawPlayerHide: boolean,
    relaysRestored: number,
    callbacks: StalkerCallbacks,
  ): StalkerUpdateResult {
    this.flareRecoilCooldown = Math.max(0, this.flareRecoilCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.swipeAnim = Math.max(0, this.swipeAnim - dt);
    this.wardrobeIgnoreCooldown = Math.max(0, this.wardrobeIgnoreCooldown - dt);

    _toPlayer.set(playerPos.x - this.position.x, 0, playerPos.z - this.position.z);
    const distToPlayer = _toPlayer.length();
    const speedRamp = 1 + relaysRestored * 0.055;

    let hitPlayer = false;

    // Vision detection (blocked completely when player is concealed inside wardrobe)
    const sightRange = playerFlashlightOn ? 33 : playerCrouching ? 10.5 : 17.5;
    const canSeePlayer =
      !playerHidingWardrobe &&
      distToPlayer < sightRange &&
      this.hasLineOfSight(playerPos.x, playerPos.z);

    if (this.state === 'STUNNED') {
      this.stunTimer -= dt;
      if (this.stunTimer <= 0) {
        this.state = 'PATROL';
        this.pickNextPatrolWaypoint(playerPos, relaysRestored);
      }
    } else if (playerHidingWardrobe && this.wardrobeIgnoreCooldown <= 0) {
      // Check whether Stalker decides to inspect the player's hiding wardrobe
      const distToWardrobe = Math.hypot(
        playerHidingWardrobe.exitPos.x - this.position.x,
        playerHidingWardrobe.exitPos.z - this.position.z,
      );
      const noisyInside =
        playerFlashlightOn ||
        (!playerHoldingBreath && (playerBleeding || distToWardrobe < 6.2));
      const shouldInspect =
        sawPlayerHide ||
        (distToWardrobe < 10.5 && (noisyInside || this.state === 'CHASE' || this.state === 'INVESTIGATE'));

      if (this.state !== 'CHECK_HIDING' && shouldInspect) {
        this.state = 'CHECK_HIDING';
        this.inspectingTarget = playerHidingWardrobe;
        this.inspectTimer = 0;
        this.announcedInspect = false;
        this.targetPos.copy(playerHidingWardrobe.exitPos);
      }
    } else if (!playerHidingWardrobe && this.state === 'CHECK_HIDING') {
      this.inspectingTarget = null;
      this.announcedInspect = false;
      this.state = canSeePlayer ? 'CHASE' : 'INVESTIGATE';
      this.stateTimer = 7.0;
    }

    // Standard state machine transitions (outside STUNNED & CHECK_HIDING)
    if (this.state !== 'STUNNED' && this.state !== 'CHECK_HIDING') {
      if (canSeePlayer) {
        const wasChasing = this.state === 'CHASE';
        this.lastKnownPlayerPos.copy(playerPos);
        this.targetPos.copy(playerPos);
        this.alertLevel = Math.min(1, this.alertLevel + dt * (distToPlayer < 14 ? 2.2 : 1.05));
        if (this.alertLevel >= 0.45 || distToPlayer < 13.5) {
          this.state = 'CHASE';
          this.stateTimer = 7.5;
          if (!wasChasing) {
            callbacks.onSpotPlayer();
          }
        } else {
          this.state = 'STALK';
          this.stateTimer = 6.0;
        }
      } else {
        this.alertLevel = Math.max(0, this.alertLevel - dt * 0.14);
        this.stateTimer -= dt;
        if (this.state === 'CHASE') {
          if (this.stateTimer <= 0 || this.position.distanceTo(this.lastKnownPlayerPos) < 2.2) {
            this.state = 'INVESTIGATE';
            this.stateTimer = 6.5;
          }
        } else if ((this.state === 'INVESTIGATE' || this.state === 'STALK') && this.stateTimer <= 0) {
          this.state = 'PATROL';
          this.pickNextPatrolWaypoint(playerPos, relaysRestored);
        }
      }
    }

    // Handle Door-Opening Interception if a closed door sits directly along Stalker's path
    if (this.pendingDoor) {
      this.isMoving = false;
      this.doorRattleTimer -= dt;
      const toDoorX = this.pendingDoor.worldPos.x - this.position.x;
      const toDoorZ = this.pendingDoor.worldPos.z - this.position.z;
      this.yaw = Math.atan2(toDoorX, toDoorZ);
      if (this.doorRattleTimer <= 0) {
        const door = this.pendingDoor;
        this.pendingDoor = null;
        if (!door.isOpen) {
          door.isOpen = true;
          callbacks.onOpenDoor(door, this.state === 'CHASE' || this.state === 'CHECK_HIDING');
        }
      }
    } else {
      // Choose movement speed by state
      let moveSpeed = 2.85 * speedRamp;
      if (this.state === 'STALK') moveSpeed = 3.45 * speedRamp;
      else if (this.state === 'INVESTIGATE') moveSpeed = 4.05 * speedRamp;
      else if (this.state === 'CHECK_HIDING') moveSpeed = 3.65 * speedRamp;
      else if (this.state === 'CHASE') moveSpeed = 5.45 * speedRamp;
      else if (this.state === 'STUNNED') moveSpeed = this.stunTimer > 2.6 ? 0 : 4.2;

      _moveDir.set(this.targetPos.x - this.position.x, 0, this.targetPos.z - this.position.z);
      const targetDist = _moveDir.length();

      // Detect nearby closed doors blocking the way
      if (this.state !== 'STUNNED' && targetDist > 1.2) {
        for (let i = 0; i < this.world.doors.length; i++) {
          const door = this.world.doors[i];
          if (door.isOpen) continue;
          const dDoor = Math.hypot(door.worldPos.x - this.position.x, door.worldPos.z - this.position.z);
          if (dDoor < 2.25) {
            this.pendingDoor = door;
            this.doorRattleTimer = this.state === 'CHASE' ? 0.55 : 0.85;
            break;
          }
        }
      }

      if (!this.pendingDoor && targetDist > 1.05 && moveSpeed > 0.05) {
        this.isMoving = true;
        _moveDir.divideScalar(targetDist);

        const step = Math.min(targetDist, moveSpeed * dt);
        let nextX = this.position.x + _moveDir.x * step;
        let nextZ = this.position.z + _moveDir.z * step;

        const radius = 0.56;
        for (let i = 0; i < this.world.boxColliders.length; i++) {
          const b = this.world.boxColliders[i];
          const closestX = THREE.MathUtils.clamp(nextX, b.minX, b.maxX);
          const closestZ = THREE.MathUtils.clamp(nextZ, b.minZ, b.maxZ);
          const dx = nextX - closestX;
          const dz = nextZ - closestZ;
          const dSq = dx * dx + dz * dz;
          if (dSq < radius * radius) {
            const d = Math.sqrt(dSq) || 0.001;
            nextX = closestX + (dx / d) * radius;
            nextZ = closestZ + (dz / d) * radius;
          }
        }

        const r = Math.hypot(nextX, nextZ);
        if (r > this.world.playableRadius - 3) {
          nextX = (nextX / r) * (this.world.playableRadius - 3);
          nextZ = (nextZ / r) * (this.world.playableRadius - 3);
        }

        this.position.set(nextX, this.world.groundHeightAt(nextX, nextZ), nextZ);

        const desiredYaw = Math.atan2(_moveDir.x, _moveDir.z);
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * (1 - Math.exp(-7 * dt));
      } else if (!this.pendingDoor) {
        this.isMoving = false;
        if (this.state === 'CHECK_HIDING' && this.inspectingTarget && playerHidingWardrobe) {
          // Standing right outside the wardrobe slats — peering closely!
          const w = this.inspectingTarget;
          if (!this.announcedInspect) {
            this.announcedInspect = true;
            callbacks.onCheckWardrobe(w);
          }
          const lookX = w.worldPos.x - this.position.x;
          const lookZ = w.worldPos.z - this.position.z;
          this.yaw = Math.atan2(lookX, lookZ);
          this.inspectTimer += dt;

          const busted =
            sawPlayerHide ||
            (this.inspectTimer > 0.6 && (!playerHoldingBreath || playerFlashlightOn));

          if (busted && this.attackCooldown <= 0) {
            // Pulls player out of wardrobe and strikes!
            this.attackCooldown = 2.8;
            this.swipeAnim = 0.55;
            hitPlayer = true;
            callbacks.onPullOutOfWardrobe(w);
            this.inspectingTarget = null;
            this.announcedInspect = false;
            this.state = 'CHASE';
            this.stateTimer = 7.5;
          } else if (this.inspectTimer >= 2.75) {
            // Player held their breath in silence — Stalker moves on!
            this.inspectingTarget = null;
            this.announcedInspect = false;
            this.wardrobeIgnoreCooldown = 8.5;
            this.state = 'PATROL';
            this.pickNextPatrolWaypoint(playerPos, relaysRestored);
          }
        } else if (this.state === 'PATROL') {
          this.pickNextPatrolWaypoint(playerPos, relaysRestored);
        } else if (this.state === 'INVESTIGATE' && this.stateTimer < 3.5) {
          this.yaw += Math.sin(elapsed * 1.4) * dt * 0.9;
        }
      }
    }

    // Multi-hit melee swipe attack in open space
    if (
      !hitPlayer &&
      !playerHidingWardrobe &&
      this.state !== 'STUNNED' &&
      this.attackCooldown <= 0 &&
      distToPlayer < 1.85 &&
      canSeePlayer
    ) {
      hitPlayer = true;
      this.attackCooldown = 2.85;
      this.swipeAnim = 0.55;
    }

    // Apply world transform & procedural unnerving animation
    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    if (this.swipeAnim > 0) {
      const p = 1 - this.swipeAnim / 0.55;
      const slash = Math.sin(p * Math.PI);
      this.rightArm.rotation.x = -2.2 * slash;
      this.rightArm.rotation.z = 0.45 * slash;
      this.leftArm.rotation.x = -1.6 * slash;
      this.torso.rotation.x = 0.42 * slash;
    } else if (this.pendingDoor) {
      // Claw rattling against closed door
      this.rightArm.rotation.x = -1.35 + Math.sin(elapsed * 22) * 0.25;
      this.leftArm.rotation.x = -0.7;
      this.torso.rotation.x = 0.22;
      this.headPivot.rotation.z = Math.sin(elapsed * 9) * 0.16;
    } else if (this.state === 'CHECK_HIDING' && !this.isMoving) {
      // Hunched peering closely at wardrobe slats
      this.leftLeg.rotation.x *= 0.9;
      this.rightLeg.rotation.x *= 0.9;
      this.torso.rotation.x = 0.36;
      this.leftArm.rotation.x = -0.95 + Math.sin(elapsed * 2.5) * 0.12;
      this.rightArm.rotation.x = -1.1 + Math.cos(elapsed * 2.3) * 0.12;
      this.headPivot.rotation.z = Math.sin(elapsed * 3.1) * 0.26;
    } else if (this.isMoving) {
      this.gaitPhase += dt * (this.state === 'CHASE' ? 11.5 : 5.4);
      const s = Math.sin(this.gaitPhase);
      const c = Math.cos(this.gaitPhase);
      this.leftLeg.rotation.x = s * 0.58;
      this.rightLeg.rotation.x = -s * 0.58;
      this.leftArm.rotation.x = this.state === 'CHASE' ? -0.9 + s * 0.45 : -s * 0.35;
      this.rightArm.rotation.x = this.state === 'CHASE' ? -0.9 - s * 0.45 : s * 0.35;
      this.rightArm.rotation.z = 0;
      this.torso.position.y = 1.38 + Math.abs(c) * 0.06;
      this.torso.rotation.z = s * 0.08;
      this.torso.rotation.x = this.state === 'CHASE' ? 0.34 : 0.14;
      this.headPivot.rotation.z =
        Math.sin(elapsed * 2.1) * 0.18 + (this.state === 'CHASE' ? Math.sin(elapsed * 18) * 0.08 : 0);
    } else {
      this.leftLeg.rotation.x *= 0.9;
      this.rightLeg.rotation.x *= 0.9;
      this.rightArm.rotation.z = 0;
      if (this.state === 'STUNNED') {
        this.leftArm.rotation.x = -2.1 + Math.sin(elapsed * 14) * 0.2;
        this.rightArm.rotation.x = -2.1 - Math.sin(elapsed * 14) * 0.2;
        this.torso.rotation.x = -0.18;
      } else {
        this.leftArm.rotation.x = Math.sin(elapsed * 1.3) * 0.08;
        this.rightArm.rotation.x = -Math.sin(elapsed * 1.3) * 0.08;
        this.torso.rotation.x = 0.12 + Math.sin(elapsed * 1.8) * 0.04;
      }
      this.headPivot.rotation.z = Math.sin(elapsed * 1.1) * 0.24;
    }

    return {
      distance: distToPlayer,
      hitPlayer,
      chasing: this.state === 'CHASE',
      inspectingWardrobe: this.state === 'CHECK_HIDING' && !this.isMoving,
    };
  }

  private pickNextPatrolWaypoint(playerPos: THREE.Vector3, relaysRestored: number): void {
    const wps = this.world.waypoints;
    const candidates: number[] = [];
    for (let i = 0; i < wps.length; i++) {
      if (i === this.waypointIdx) continue;
      const dToSelf = wps[i].distanceTo(this.position);
      if (dToSelf > 18 && dToSelf < 128) {
        candidates.push(i);
      }
    }
    if (candidates.length === 0) {
      this.waypointIdx = (this.waypointIdx + 1) % wps.length;
    } else if (Math.random() < 0.35 + relaysRestored * 0.12) {
      candidates.sort((a, b) => {
        const da = Math.abs(wps[a].distanceTo(playerPos) - 34);
        const db = Math.abs(wps[b].distanceTo(playerPos) - 34);
        return da - db;
      });
      this.waypointIdx = candidates[Math.floor(Math.random() * Math.min(3, candidates.length))];
    } else {
      this.waypointIdx = candidates[Math.floor(Math.random() * candidates.length)];
    }
    this.targetPos.copy(wps[this.waypointIdx]);
  }

  public dispose(): void {
    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.group.parent?.remove(this.group);
  }
}
