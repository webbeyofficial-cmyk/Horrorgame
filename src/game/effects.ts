import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { IndoorZone } from './types';

export interface PostPipeline {
  render: (
    time: number,
    danger: number,
    damageFlash: number,
    isHiding: boolean,
    lightning: number,
  ) => void;
  setSize: (w: number, h: number) => void;
  dispose: () => void;
}

const HorrorCinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uDanger: { value: 0 },
    uDamage: { value: 0 },
    uHiding: { value: 0 },
    uLightning: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uDanger;
    uniform float uDamage;
    uniform float uHiding;
    uniform float uLightning;
    varying vec2 vUv;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Subtle optical chromatic aberration ramping with terror & impact
      float ca = 0.0009 + uDanger * 0.0038 + uDamage * 0.0085;
      vec2 offset = centered * ca * dist * 2.2;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 col = vec3(r, g, b);

      // Subtle wounded desaturation + cool midnight shadow grade
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, vec3(luma) * vec3(0.92, 0.96, 1.04), 0.14 + uDamage * 0.25);

      // Lightning crisp cold flash lift
      col += vec3(0.08, 0.11, 0.16) * uLightning;

      // Photographic 35mm night film grain
      float grain = (hash(vUv * vec2(960.0, 540.0) + fract(uTime * 17.3)) - 0.5) * (0.045 + uDanger * 0.035);
      col += grain;

      // Optical lens vignette (tightens gently when peering out of wardrobe slats)
      float vigStart = mix(0.46, 0.30, uHiding);
      float vigEnd = mix(1.06, 0.78, uHiding);
      float vig = smoothstep(vigEnd, vigStart, dist);
      col *= mix(0.32, 1.0, vig);

      // Subtle arterial crimson edge pulse on damage
      col.r += uDamage * smoothstep(0.28, 0.85, dist) * 0.42;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  isSoftwareGl: boolean,
): PostPipeline {
  if (isSoftwareGl) {
    return {
      render: () => {
        renderer.render(scene, camera);
      },
      setSize: () => {},
      dispose: () => {},
    };
  }

  const size = new THREE.Vector2();
  renderer.getSize(size);
  const composer = new EffectComposer(renderer);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, size.x * 0.5), Math.max(1, size.y * 0.5)),
    0.42, // restrained photographic bloom strength
    0.58, // soft misty radius
    0.76, // only flares, bulbs, relays, lightning bloom
  );
  composer.addPass(bloomPass);

  const cinemaPass = new ShaderPass(HorrorCinemaShader);
  composer.addPass(cinemaPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    render: (time, danger, damageFlash, isHiding, lightning) => {
      cinemaPass.uniforms.uTime.value = time;
      cinemaPass.uniforms.uDanger.value = danger;
      cinemaPass.uniforms.uDamage.value = damageFlash;
      cinemaPass.uniforms.uHiding.value = isHiding ? 1 : 0;
      cinemaPass.uniforms.uLightning.value = lightning;
      composer.render();
    },
    setSize: (w, h) => {
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, w * 0.5), Math.max(1, h * 0.5));
    },
    dispose: () => {
      composer.dispose();
    },
  };
}

/**
 * Generates an authentic IES-like radial flashlight cookie texture (bright warm center hotspot,
 * subtle lens refraction ring, and organic falloff).
 */
export function createFlashlightCookieTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(255, 252, 244, 1.0)');
  grad.addColorStop(0.24, 'rgba(255, 245, 224, 0.94)');
  grad.addColorStop(0.46, 'rgba(225, 214, 194, 0.58)');
  grad.addColorStop(0.68, 'rgba(232, 224, 210, 0.44)');
  grad.addColorStop(0.84, 'rgba(145, 148, 152, 0.16)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface VolumetricBeam {
  mesh: THREE.Mesh;
  update: (time: number, intensity: number) => void;
  dispose: () => void;
}

/**
 * Custom GLSL volumetric light-cone cutting visibly through misty storm air.
 */
export function createVolumetricBeam(): VolumetricBeam {
  const length = 18;
  const geo = new THREE.CylinderGeometry(0.045, 3.25, length, 24, 1, true);
  // Orient cylinder tip at local origin and expand along -Z (camera forward)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -length * 0.5);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uColor: { value: new THREE.Color(0xfff0d4) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        // vUv.y = 1 near lens, 0 at far end of cone
        float axial = pow(vUv.y, 1.85) * smoothstep(1.0, 0.88, vUv.y);
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.55);

        // Subtle scrolling atmospheric rain/mist dust wisps inside beam
        float mist = 0.82 + 0.18 * sin(vUv.y * 14.0 - uTime * 2.4 + sin(vUv.x * 12.56 + uTime * 0.9));
        float alpha = axial * edge * mist * 0.165 * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;

  return {
    mesh,
    update: (time, intensity) => {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uIntensity.value = intensity;
      mesh.visible = intensity > 0.02;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

export interface RainSystem {
  lines: THREE.LineSegments;
  update: (
    dt: number,
    centerX: number,
    centerY: number,
    centerZ: number,
    indoorZones: IndoorZone[],
    lightningFlash: number,
  ) => void;
  dispose: () => void;
}

export function createRainSystem(scene: THREE.Scene, isSoftwareGl: boolean): RainSystem {
  const dropCount = isSoftwareGl ? 700 : 1650;
  const positions = new Float32Array(dropCount * 6);
  const speeds = new Float32Array(dropCount);
  const spread = 38;
  const height = 22;

  for (let i = 0; i < dropCount; i++) {
    const x = (Math.random() - 0.5) * spread;
    const y = Math.random() * height;
    const z = (Math.random() - 0.5) * spread;
    speeds[i] = 17 + Math.random() * 8;
    const idx = i * 6;
    positions[idx] = x;
    positions[idx + 1] = y;
    positions[idx + 2] = z;
    positions[idx + 3] = x + 0.16;
    positions[idx + 4] = y - 0.72;
    positions[idx + 5] = z + 0.08;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.LineBasicMaterial({
    color: 0x9ab0c9,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  scene.add(lines);

  return {
    lines,
    update: (dt, cx, cy, cz, indoorZones, lightningFlash) => {
      const attr = geo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const half = spread * 0.5;
      const minY = cy - 4;
      const maxY = cy + height - 4;

      mat.opacity = 0.26 + lightningFlash * 0.34;

      for (let i = 0; i < dropCount; i++) {
        const idx = i * 6;
        let x = arr[idx] + dt * 2.2;
        let y = arr[idx + 1] - speeds[i] * dt;
        let z = arr[idx + 2] + dt * 1.1;

        if (y < minY) {
          y = maxY - Math.random() * 2;
          x = cx + (Math.random() - 0.5) * spread;
          z = cz + (Math.random() - 0.5) * spread;
        }
        // Keep rain volume centered on player
        if (x - cx > half) x -= spread;
        else if (x - cx < -half) x += spread;
        if (z - cz > half) z -= spread;
        else if (z - cz < -half) z += spread;

        // Hide drops falling inside any roofed enterable building
        let insideRoof = false;
        for (let zIdx = 0; zIdx < indoorZones.length; zIdx++) {
          const iz = indoorZones[zIdx];
          if (x > iz.minX && x < iz.maxX && z > iz.minZ && z < iz.maxZ && y < iz.ceilingY) {
            insideRoof = true;
            break;
          }
        }

        arr[idx] = x;
        arr[idx + 1] = y;
        arr[idx + 2] = z;
        if (insideRoof) {
          // Collapse streak length to zero indoors
          arr[idx + 3] = x;
          arr[idx + 4] = y;
          arr[idx + 5] = z;
        } else {
          arr[idx + 3] = x + 0.14;
          arr[idx + 4] = y - 0.78;
          arr[idx + 5] = z + 0.07;
        }
      }
      attr.needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      scene.remove(lines);
    },
  };
}
