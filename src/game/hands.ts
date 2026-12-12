import * as THREE from 'three';
import { createVolumetricBeam, VolumetricBeam } from './effects';

export interface HandsUpdateState {
  dt: number;
  elapsed: number;
  visible: boolean;
  isMoving: boolean;
  isSprinting: boolean;
  crouchBlend: number;
  isHiding: boolean;
  beamMult: number;
  radioSignal: number;
  bandaging: boolean;
  bandageProgress: number;
  flareAnim: number; // 0..1 countdown
  bottleAnim: number; // 0..1 countdown
  walkBobPhase: number;
  swayYaw: number;
  swayPitch: number;
}

export class FirstPersonHands {
  public readonly root: THREE.Group;
  private readonly rightArm: THREE.Group;
  private readonly leftArm: THREE.Group;
  private readonly volumetricBeam: VolumetricBeam;

  private readonly lensMat: THREE.MeshStandardMaterial;
  private readonly radioLedMat: THREE.MeshStandardMaterial;

  private readonly radioGroup: THREE.Group;
  private readonly bandageGroup: THREE.Group;
  private readonly flareGroup: THREE.Group;
  private readonly bottleGroup: THREE.Group;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  private swayX = 0;
  private swayY = 0;
  private hideBlend = 0;
  private leftRaise = 0;

  constructor(camera: THREE.PerspectiveCamera) {
    this.root = new THREE.Group();
    camera.add(this.root);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposableGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposableMats.push(m);
      return m;
    };

    // PBR Materials for clothing, skin, tactical steel, brass, bandage, flare, glass
    const jacketMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d2329,
        roughness: 0.88,
        metalness: 0.04,
      }),
    );
    const cuffMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x13171b,
        roughness: 0.92,
        metalness: 0.05,
      }),
    );
    const skinMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8f7463,
        roughness: 0.72,
        metalness: 0.03,
      }),
    );
    const gloveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1b1d20,
        roughness: 0.78,
        metalness: 0.08,
      }),
    );
    const steelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262b31,
        roughness: 0.42,
        metalness: 0.82,
      }),
    );
    const knurlMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x181b20,
        roughness: 0.65,
        metalness: 0.68,
      }),
    );
    const brassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa68952,
        roughness: 0.36,
        metalness: 0.85,
      }),
    );
    this.lensMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff5dd,
        emissive: 0xffe8ba,
        emissiveIntensity: 3.2,
        roughness: 0.12,
        metalness: 0.05,
      }),
    );
    this.radioLedMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b1818,
        emissive: 0xe63c2e,
        emissiveIntensity: 0.1,
        roughness: 0.25,
      }),
    );
    const bandageMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8d3c8,
        roughness: 0.92,
        metalness: 0.02,
      }),
    );
    const flareBodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa82820,
        roughness: 0.55,
        metalness: 0.12,
      }),
    );
    const flareTipMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff5a36,
        emissive: 0xff3b22,
        emissiveIntensity: 2.8,
        roughness: 0.3,
      }),
    );
    const bottleGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x3f6b49,
        roughness: 0.14,
        metalness: 0.05,
        transmission: 0.35,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.82,
      }),
    );

    // Helper: Build articulated forearm + fingerless tactical glove hand
    const buildForearmHand = (side: -1 | 1): THREE.Group => {
      const arm = new THREE.Group();

      // Weathered field jacket sleeve extending back toward shoulder
      const sleeve = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.052, 0.068, 0.44, 10)),
        jacketMat,
      );
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(side * 0.02, -0.04, 0.26);
      arm.add(sleeve);

      // Ribbed dark cuff
      const cuff = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.048, 0.052, 0.06, 10)),
        cuffMat,
      );
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(side * 0.008, -0.02, 0.04);
      arm.add(cuff);

      // Wrist
      const wrist = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.036, 0.04, 0.07, 10)),
        skinMat,
      );
      wrist.rotation.x = Math.PI / 2;
      wrist.position.set(0, -0.015, -0.015);
      arm.add(wrist);

      // Gloved palm
      const palm = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.072, 0.046, 0.088)),
        gloveMat,
      );
      palm.position.set(0, -0.018, -0.075);
      arm.add(palm);

      // Curled fingers gripping cylinder/object
      const fingerGeo = trackGeo(new THREE.CapsuleGeometry(0.011, 0.032, 4, 6));
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(fingerGeo, skinMat);
        finger.position.set(-side * 0.024, -0.012 + (f - 1.5) * 0.005, -0.062 - f * 0.019);
        finger.rotation.z = side * 1.15;
        finger.rotation.x = 0.25;
        arm.add(finger);
      }

      // Thumb resting along upper side
      const thumb = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(0.012, 0.036, 4, 6)),
        skinMat,
      );
      thumb.position.set(side * 0.026, 0.016, -0.072);
      thumb.rotation.x = Math.PI / 2 - 0.35;
      thumb.rotation.z = -side * 0.35;
      arm.add(thumb);

      return arm;
    };

    // =========================================================================
    // RIGHT ARM: TACTICAL FLASHLIGHT + VOLUMETRIC CONE
    // =========================================================================
    this.rightArm = buildForearmHand(1);
    this.rightArm.position.set(0.25, -0.23, -0.36);

    const flashGroup = new THREE.Group();
    flashGroup.position.set(-0.01, 0.018, -0.085);

    // Knurled battery body
    const body = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.025, 0.024, 0.23, 14)),
      knurlMat,
    );
    body.rotation.x = Math.PI / 2;
    flashGroup.add(body);

    // Tail cap
    const tail = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.026, 0.023, 0.036, 12)),
      steelMat,
    );
    tail.rotation.x = Math.PI / 2;
    tail.position.z = 0.125;
    flashGroup.add(tail);

    // Power button thumb switch
    const btn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.012, 0.024)), brassMat);
    btn.position.set(0, 0.026, -0.035);
    flashGroup.add(btn);

    // Flared tactical bezel head
    const head = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.038, 0.027, 0.068, 16)),
      steelMat,
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.14;
    flashGroup.add(head);

    // Brass heat ring
    const ring = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.034, 0.004, 6, 16)),
      brassMat,
    );
    ring.position.z = -0.12;
    flashGroup.add(ring);

    // Illuminated glass reflector lens
    const lens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.033, 16)), this.lensMat);
    lens.position.z = -0.175;
    lens.rotation.y = Math.PI;
    flashGroup.add(lens);

    // Volumetric mist cone anchored right at the flashlight bezel
    this.volumetricBeam = createVolumetricBeam();
    this.volumetricBeam.mesh.position.set(0, 0, -0.18);
    flashGroup.add(this.volumetricBeam.mesh);

    this.rightArm.add(flashGroup);
    this.root.add(this.rightArm);

    // =========================================================================
    // LEFT ARM: CONTEXTUAL GEAR (EMERGENCY RADIO / BANDAGE / FLARE / BOTTLE)
    // =========================================================================
    this.leftArm = buildForearmHand(-1);
    this.leftArm.position.set(-0.27, -0.34, -0.34);

    // 1. Handheld Emergency Radio (with antenna whip + glowing interference LED)
    this.radioGroup = new THREE.Group();
    this.radioGroup.position.set(0.015, 0.045, -0.085);
    const radioBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.068, 0.132, 0.036)),
      steelMat,
    );
    const radioSpeaker = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.052, 0.048, 0.008)),
      knurlMat,
    );
    radioSpeaker.position.set(0, 0.026, 0.018);
    const radioDial = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.016, 10)),
      brassMat,
    );
    radioDial.position.set(-0.018, 0.072, 0);
    const antenna = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.0025, 0.004, 0.16, 6)),
      knurlMat,
    );
    antenna.position.set(0.022, 0.14, 0);
    const radioLed = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.006, 8, 8)),
      this.radioLedMat,
    );
    radioLed.position.set(0.02, 0.056, 0.019);
    this.radioGroup.add(radioBox, radioSpeaker, radioDial, antenna, radioLed);
    this.leftArm.add(this.radioGroup);

    // 2. Medical Gauze Bandage Roll
    this.bandageGroup = new THREE.Group();
    this.bandageGroup.position.set(0.02, 0.03, -0.09);
    const roll = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.072, 12)),
      bandageMat,
    );
    roll.rotation.z = Math.PI / 2;
    const strip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.068, 0.006, 0.12)),
      bandageMat,
    );
    strip.position.set(0.02, -0.015, -0.04);
    this.bandageGroup.add(roll, strip);
    this.bandageGroup.visible = false;
    this.leftArm.add(this.bandageGroup);

    // 3. Emergency Crimson Road Flare
    this.flareGroup = new THREE.Group();
    this.flareGroup.position.set(0.01, 0.035, -0.09);
    const flareTube = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.22, 10)),
      flareBodyMat,
    );
    flareTube.rotation.x = 0.25;
    const flareTip = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 10)),
      flareTipMat,
    );
    flareTip.position.set(0, 0.115, 0.028);
    flareTip.rotation.x = 0.25;
    this.flareGroup.add(flareTube, flareTip);
    this.flareGroup.visible = false;
    this.leftArm.add(this.flareGroup);

    // 4. Throwable Green Glass Bottle
    this.bottleGroup = new THREE.Group();
    this.bottleGroup.position.set(0.012, 0.045, -0.09);
    const bBody = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.03, 0.032, 0.14, 10)),
      bottleGlassMat,
    );
    const bNeck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.011, 0.028, 0.08, 10)),
      bottleGlassMat,
    );
    bNeck.position.y = 0.105;
    this.bottleGroup.add(bBody, bNeck);
    this.bottleGroup.visible = false;
    this.leftArm.add(this.bottleGroup);
  }

  public update(state: HandsUpdateState): void {
    this.root.visible = state.visible;
    if (!state.visible) {
      this.volumetricBeam.update(state.elapsed, 0);
      return;
    }

    const { dt, elapsed } = state;

    // Smooth camera inertia sway
    this.swayX = THREE.MathUtils.damp(this.swayX, THREE.MathUtils.clamp(state.swayYaw, -0.04, 0.04), 10, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, THREE.MathUtils.clamp(state.swayPitch, -0.035, 0.035), 10, dt);
    this.hideBlend = THREE.MathUtils.damp(this.hideBlend, state.isHiding ? 1 : 0, 8, dt);

    const bobAmp = state.isMoving ? (state.isSprinting ? 0.024 : 0.012) : 0.003;
    const bobX = Math.cos(state.walkBobPhase * 0.5) * bobAmp;
    const bobY = Math.sin(state.walkBobPhase) * bobAmp;
    const breathY = Math.sin(elapsed * 1.9) * 0.0035;

    // Right arm (Flashlight): slightly tucks down when hiding inside wardrobe or sprinting
    const sprintDip = state.isSprinting ? 0.045 : 0;
    const hideDip = this.hideBlend * 0.12;
    this.rightArm.position.set(
      0.245 + bobX - this.swayX - this.hideBlend * 0.05,
      -0.225 + bobY + breathY - this.swayY - sprintDip - hideDip,
      -0.365 + this.hideBlend * 0.07,
    );
    this.rightArm.rotation.set(
      -sprintDip * 3.8 - this.hideBlend * 0.35 + this.swayY * 1.6,
      0.04 + this.swayX * 1.8,
      -0.06 - bobX * 1.8,
    );

    // Update lens emissive glow & volumetric flashlight cone
    this.lensMat.emissiveIntensity = state.beamMult * 3.8;
    this.volumetricBeam.update(elapsed, state.isHiding ? state.beamMult * 0.35 : state.beamMult);

    // Left arm contextual gear selection
    const showBandage = state.bandaging;
    const showFlare = !showBandage && state.flareAnim > 0.01;
    const showBottle = !showBandage && !showFlare && state.bottleAnim > 0.01;
    const showRadio = !showBandage && !showFlare && !showBottle;

    this.bandageGroup.visible = showBandage;
    this.flareGroup.visible = showFlare;
    this.bottleGroup.visible = showBottle;
    this.radioGroup.visible = showRadio;

    // Raise left hand when bandaging, throwing, or receiving emergency radio static
    const radioLift = showRadio ? THREE.MathUtils.clamp(state.radioSignal * 1.15, 0.18, 1.0) : 1.0;
    const targetRaise = state.isHiding && showRadio ? 0.25 : radioLift;
    this.leftRaise = THREE.MathUtils.damp(this.leftRaise, targetRaise, 8, dt);

    let lx = -0.265 - bobX * 0.7 - this.swayX;
    let ly = THREE.MathUtils.lerp(-0.42, -0.245, this.leftRaise) + bobY * 0.8 + breathY - this.swayY;
    let lz = -0.35;
    let rx = 0.08 + this.swayY * 1.4;
    let ry = -0.14 + this.swayX * 1.6;
    let rz = 0.12;

    if (showBandage) {
      // Sweeping gauze-wrap motion across foreground
      const wrapWave = Math.sin(state.bandageProgress * Math.PI * 6);
      lx = -0.07 + wrapWave * 0.09;
      ly = -0.19 + Math.cos(state.bandageProgress * Math.PI * 6) * 0.035;
      lz = -0.31;
      rx = 0.42;
      ry = -0.55;
      rz = -0.35 + wrapWave * 0.25;
    } else if (showFlare) {
      // Quick strike & pitch forward
      const p = 1 - state.flareAnim;
      const lunge = Math.sin(p * Math.PI);
      lx = -0.18 + lunge * 0.06;
      ly = -0.22 + lunge * 0.08;
      lz = -0.36 - lunge * 0.16;
      rx = -lunge * 0.65;
    } else if (showBottle) {
      const p = 1 - state.bottleAnim;
      const lunge = Math.sin(p * Math.PI);
      lx = -0.2 + lunge * 0.08;
      ly = -0.22 + lunge * 0.1;
      lz = -0.35 - lunge * 0.18;
      rx = -lunge * 0.8;
    } else if (showRadio) {
      // Subtle static jitter on the radio LED & hand when Stalker is close
      const pulse =
        state.radioSignal > 0.08
          ? 0.6 + 0.4 * Math.sin(elapsed * (12 + state.radioSignal * 22))
          : 0.12;
      this.radioLedMat.emissiveIntensity = state.radioSignal * 3.6 * pulse + 0.08;
      if (state.radioSignal > 0.35) {
        lx += (Math.random() - 0.5) * 0.004 * state.radioSignal;
        ly += (Math.random() - 0.5) * 0.004 * state.radioSignal;
      }
    }

    this.leftArm.position.set(lx, ly, lz);
    this.leftArm.rotation.set(rx, ry, rz);
  }

  public dispose(): void {
    this.volumetricBeam.dispose();
    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
    this.root.parent?.remove(this.root);
  }
}
