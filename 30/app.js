import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

const canvas = document.querySelector('#scene');
const sceneError = document.querySelector('#scene-error');
const previewMode = new URLSearchParams(location.search).has('preview');
document.body.classList.toggle('preview', previewMode);

const forms = [
  { name: 'ROUND · CHALK', material: 'POROUS CALCIUM', color: 0xe9b66f, shape: 'round', finish: { roughness: 0.76, metalness: 0, clearcoat: 0.04, sheen: 0.18 } },
  { name: 'CAPLET · GLAZE', material: 'SUGAR SHELL', color: 0xe87865, shape: 'capsule', finish: { roughness: 0.19, metalness: 0, clearcoat: 0.88, sheen: 0.08 } },
  { name: 'STAR · CITRATE', material: 'EFFERVESCENT SALT', color: 0xf2cf52, shape: 'star', finish: { roughness: 0.58, metalness: 0, clearcoat: 0.12, sheen: 0.32 } },
  { name: 'HEX · MINERAL', material: 'CRYSTALLINE SALT', color: 0x55ac96, shape: 'hex', finish: { roughness: 0.22, metalness: 0.12, clearcoat: 0.74, sheen: 0.04 } },
  { name: 'BLOOM · PEARL', material: 'PRESSED SUGAR', color: 0x8173c7, shape: 'flower', finish: { roughness: 0.24, metalness: 0.18, clearcoat: 0.6, sheen: 0.42 } },
  { name: 'HEART · GEL', material: 'GELATIN COAT', color: 0xd86274, shape: 'heart', finish: { roughness: 0.13, metalness: 0, clearcoat: 1, sheen: 0.2 } }
];
const glassKinds = [
  { name: 'FLARED TUMBLER', height: 1.96, bottomRadius: 0.67, topRadius: 0.82, coaster: 0x9f785d },
  { name: 'TALL HIGHBALL', height: 2.12, bottomRadius: 0.70, topRadius: 0.75, coaster: 0x758b88 },
  { name: 'LOW WATER GLASS', height: 1.84, bottomRadius: 0.69, topRadius: 0.85, coaster: 0xb4946d }
];
const BASE_Y = -1;
const WATER_FRACTION = 0.57;
const SWAP_START = 7.3;
const LAP_DURATION = 8.65;
const BASE_X = 0.48;
const POP_DURATION = 0.72;
const POUR_START = 1.05;
const POUR_END = 6.35;
const DISSOLVE_START = 1.8;
const DISSOLVE_DURATION = 4.55;
const DISSOLVED_TINT = new THREE.Color(0x79c5ca);
let medicineGeometries = [];

class DissolveAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.noise = null;
    this.fizzGain = null;
    this.pourGain = null;
    this.enabled = false;
    this.fizzActive = false;
    this.fizzCommandEnabled = false;
    this.pourActive = false;
    this.pourCommandEnabled = false;
  }
  async initialize() {
    if (this.context) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    this.context = new Context();
    this.master = this.context.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.context.destination);
    const buffer = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    this.noise = buffer;
    this.makeFizzLoop();
    this.makePourLoop();
  }
  async toggle() {
    this.enabled = !this.enabled;
    await this.initialize();
    if (!this.context) { this.enabled = false; return false; }
    await this.context.resume();
    this.master.gain.setTargetAtTime(this.enabled ? 0.38 : 0, this.context.currentTime, 0.08);
    this.fizzCommandEnabled = false;
    this.fizz(this.fizzActive);
    this.pourCommandEnabled = false;
    this.pour(this.pourActive);
    return this.enabled;
  }
  makeFizzLoop() {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const high = this.context.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 1100;
    const low = this.context.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 7200;
    this.fizzGain = this.context.createGain();
    this.fizzGain.gain.value = 0.0001;
    source.connect(high).connect(low).connect(this.fizzGain).connect(this.master);
    source.start();
    this.fizzSource = source;
  }
  makePourLoop() {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const low = this.context.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 180;
    const body = this.context.createBiquadFilter();
    body.type = 'bandpass';
    body.frequency.value = 620;
    body.Q.value = 0.42;
    this.pourGain = this.context.createGain();
    this.pourGain.gain.value = 0.0001;
    source.connect(low).connect(body).connect(this.pourGain).connect(this.master);
    source.start();
    this.pourSource = source;
  }
  fizz(active) {
    const changed = this.fizzActive !== active;
    this.fizzActive = active;
    if (!this.enabled || !this.context || !this.fizzGain) { this.fizzCommandEnabled = false; return; }
    if (!changed && this.fizzCommandEnabled) return;
    this.fizzGain.gain.setTargetAtTime(active ? 0.13 : 0.0001, this.context.currentTime, active ? 0.12 : 0.32);
    this.fizzCommandEnabled = true;
  }
  pour(active) {
    const changed = this.pourActive !== active;
    this.pourActive = active;
    if (!this.enabled || !this.context || !this.pourGain) { this.pourCommandEnabled = false; return; }
    if (!changed && this.pourCommandEnabled) return;
    this.pourGain.gain.setTargetAtTime(active ? 0.075 : 0.0001, this.context.currentTime, active ? 0.16 : 0.24);
    this.pourCommandEnabled = true;
  }
  chime() {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    [740, 1110, 1480, 1990].forEach((frequency, index) => {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency * (0.99 + Math.random() * 0.02), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055 / (index + 1), now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15 + index * 0.12);
      oscillator.connect(gain).connect(this.master);
      oscillator.start(now);
      oscillator.stop(now + 1.45);
    });
  }
  splash() {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const low = this.context.createOscillator();
    const lowGain = this.context.createGain();
    low.type = 'sine';
    low.frequency.setValueAtTime(220, now);
    low.frequency.exponentialRampToValueAtTime(74, now + 0.32);
    lowGain.gain.setValueAtTime(0.0001, now);
    lowGain.gain.exponentialRampToValueAtTime(0.16, now + 0.018);
    lowGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    low.connect(lowGain).connect(this.master);
    low.start(now);
    low.stop(now + 0.5);

    const noise = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    noise.buffer = this.noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.3);
    filter.Q.value = 0.65;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.13, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(now);
    noise.stop(now + 0.42);
  }
  bubble() {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(660 + Math.random() * 460, now);
    oscillator.frequency.exponentialRampToValueAtTime(330 + Math.random() * 180, now + 0.1);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.025, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.15);
  }
  dispose() {
    if (this.fizzSource) this.fizzSource.stop();
    if (this.pourSource) this.pourSource.stop();
    if (this.context) this.context.close();
  }
}

async function loadMedicineGeometries() {
  const loader = new OBJLoader();
  return Promise.all(forms.map(async (form) => {
    const url = new URL(`./assets/tablet-${form.shape}.obj`, import.meta.url).href;
    const object = await loader.loadAsync(url);
    let geometry = null;
    object.traverse((child) => { if (!geometry && child.isMesh) geometry = child.geometry.clone(); });
    if (!geometry) throw new Error(`No mesh found in ${form.shape} tablet OBJ`);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    object.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    });
    return geometry;
  }));
}

function makeDyeSystem(root) {
  const count = 150;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const alpha = new Float32Array(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: { uSize: { value: 0.24 } },
    vertexShader: `attribute vec3 color; attribute float aAlpha; uniform float uSize; varying float vAlpha; varying vec3 vColor; void main(){ vAlpha=aAlpha; vColor=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=clamp(uSize*(250.0/max(1.0,-mv.z)),1.0,24.0); gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `
      varying float vAlpha;
      varying vec3 vColor;
      void main(){
        float d=length(gl_PointCoord-vec2(.5));
        float soft=1.0-smoothstep(.16,.5,d);
        gl_FragColor=vec4(vColor,soft*vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  root.add(points);
  const particles = Array.from({ length: count }, () => ({ active: false, age: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, color: new THREE.Color() }));
  const positionAttribute = geometry.getAttribute('position');
  const colorAttribute = geometry.getAttribute('color');
  const alphaAttribute = geometry.getAttribute('aAlpha');
  return {
    particles,
    emit(origin, color, amount = 1) {
      for (let i = 0; i < amount; i++) {
        const particle = particles.find((item) => !item.active);
        if (!particle) break;
        particle.active = true;
        particle.age = 0;
        particle.life = 0.9 + Math.random() * 1.2;
        particle.x = origin.x + (Math.random() - 0.5) * 0.1;
        particle.y = origin.y + (Math.random() - 0.5) * 0.08;
        particle.z = origin.z + (Math.random() - 0.5) * 0.1;
        particle.vx = (Math.random() - 0.5) * 0.24;
        particle.vy = 0.1 + Math.random() * 0.24;
        particle.vz = (Math.random() - 0.5) * 0.24;
        particle.color.set(color).lerp(new THREE.Color(0xfff5dc), Math.random() * 0.4);
      }
    },
    update(dt, waterY) {
      for (let i = 0; i < count; i++) {
        const particle = particles[i];
        if (particle.active) {
          particle.age += dt;
          const swirl = Math.sin(particle.age * 3.2 + i) * 0.05;
          particle.x += (particle.vx + swirl) * dt;
          particle.y += particle.vy * dt;
          particle.z += (particle.vz + Math.cos(particle.age * 2.6 + i) * 0.035) * dt;
          if (particle.age >= particle.life || particle.y > waterY - 0.05 || Math.hypot(particle.x, particle.z) > 0.55) particle.active = false;
        }
        positions[i * 3] = particle.active ? particle.x : 0;
        positions[i * 3 + 1] = particle.active ? particle.y : -5;
        positions[i * 3 + 2] = particle.active ? particle.z : 0;
        colors[i * 3] = particle.color.r;
        colors[i * 3 + 1] = particle.color.g;
        colors[i * 3 + 2] = particle.color.b;
        const life = particle.active ? Math.min(particle.age / 0.15, 1) * Math.min((particle.life - particle.age) / 0.35, 1) : 0;
        alpha[i] = Math.max(0, life) * 0.46;
      }
      positionAttribute.needsUpdate = true;
      colorAttribute.needsUpdate = true;
      alphaAttribute.needsUpdate = true;
    }
  };
}

function buildCup(formIndex, glassIndex) {
  const kind = glassKinds[glassIndex % glassKinds.length];
  const bottom = BASE_Y;
  const top = bottom + kind.height;
  const wall = 0.07;
  const insideBottom = bottom + 0.13;
  const innerBottomRadius = kind.bottomRadius - wall;
  const innerTopRadius = kind.topRadius - wall;
  const innerAt = (y) => THREE.MathUtils.lerp(innerBottomRadius, innerTopRadius, THREE.MathUtils.clamp((y - insideBottom) / (top - 0.09 - insideBottom), 0, 1));
  const waterY = bottom + kind.height * WATER_FRACTION;
  const waterBottom = insideBottom + 0.015;
  const waterHeight = waterY - waterBottom;
  const waterBottomRadius = innerAt(waterBottom) - 0.018;
  const waterTopRadius = innerAt(waterY) - 0.018;
  const root = new THREE.Group();
  root.scale.setScalar(1.04);
  const coasterMat = new THREE.MeshStandardMaterial({ color: kind.coaster, roughness: 0.75 });
  const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.91, 0.94, 0.13, 96), coasterMat);
  coaster.position.y = bottom - 0.065;
  coaster.castShadow = true;
  coaster.receiveShadow = true;
  root.add(coaster);
  const coasterEdge = new THREE.Mesh(new THREE.TorusGeometry(0.91, 0.016, 8, 96), new THREE.MeshStandardMaterial({ color: 0xd1c0a6, metalness: 0.15, roughness: 0.38 }));
  coasterEdge.rotation.x = Math.PI / 2;
  coasterEdge.position.y = bottom - 0.012;
  root.add(coasterEdge);

  const profile = [
    new THREE.Vector2(0, bottom + 0.105),
    new THREE.Vector2(kind.bottomRadius - 0.11, bottom + 0.105),
    new THREE.Vector2(kind.bottomRadius - 0.06, bottom + 0.075),
    new THREE.Vector2(innerBottomRadius, insideBottom),
    new THREE.Vector2(innerAt(top - 0.11), top - 0.11),
    new THREE.Vector2(kind.topRadius - 0.035, top - 0.075),
    new THREE.Vector2(kind.topRadius + 0.005, top - 0.028),
    new THREE.Vector2(kind.topRadius + 0.025, top - 0.045),
    new THREE.Vector2(kind.topRadius - 0.018, top - 0.09),
    new THREE.Vector2(kind.bottomRadius + 0.045, bottom + 0.04),
    new THREE.Vector2(kind.bottomRadius + 0.025, bottom + 0.012),
    new THREE.Vector2(0, bottom + 0.012)
  ];
  const glassGeometry = new THREE.LatheGeometry(profile, 128);
  const glassMaterial = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.025, transmission: 1, thickness: 0.065, ior: 1.22, clearcoat: 1, clearcoatRoughness: 0.012, envMapIntensity: 1.5, side: THREE.DoubleSide });
  const glass = new THREE.Mesh(glassGeometry, glassMaterial);
  glass.castShadow = true;
  glass.receiveShadow = true;
  glass.renderOrder = 2;
  root.add(glass);
  const rimMaterial = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.09, ior: 1.22, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 1.7 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(kind.topRadius + 0.006, 0.023, 12, 128), rimMaterial);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = top - 0.04;
  rim.castShadow = true;
  root.add(rim);
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(kind.bottomRadius + 0.025, 0.016, 10, 128), rimMaterial);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = bottom + 0.06;
  root.add(baseRing);

  const waterMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf5ffff, roughness: 0.055, metalness: 0, transmission: 0.99, thickness: 0.08, ior: 1.12, attenuationColor: new THREE.Color(0xd8f9fb), attenuationDistance: 18, clearcoat: 0.34, clearcoatRoughness: 0.045, envMapIntensity: 0.9 });
  const water = new THREE.Mesh(new THREE.CylinderGeometry(waterTopRadius, waterBottomRadius, waterHeight, 96, 1, false), waterMaterial);
  water.position.y = waterBottom + waterHeight / 2;
  water.receiveShadow = true;
  root.add(water);
  const surfaceMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uImpact: { value: 0 }, uTint: { value: new THREE.Color(0x8dd5d9) } },
    vertexShader: `uniform float uTime; uniform float uImpact; varying vec2 vUv; varying float vWave; void main(){ vUv=uv; vec3 p=position; float r=length(p.xy); float wave=sin(r*39.0-uTime*3.3)*0.004+sin(r*24.0-uTime*2.1)*0.003; wave*=0.4+uImpact; p.z+=wave; vWave=wave; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
    fragmentShader: `
      uniform vec3 uTint;
      uniform float uTime;
      uniform float uImpact;
      varying vec2 vUv;
      varying float vWave;
      void main(){
        float r=length(vUv-vec2(.5))*2.0;
        float ring=sin(r*72.0-uTime*5.2);
        float glint=pow(max(0.0,ring),14.0)*0.12;
        float edge=1.0-smoothstep(.94,1.0,r);
        float a=(.22+glint+uImpact*.10)*edge;
        gl_FragColor=vec4(mix(uTint,vec3(.91,.99,1.0),glint),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const surface = new THREE.Mesh(new THREE.CircleGeometry(waterTopRadius, 128), surfaceMaterial);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = waterY + 0.012;
  surface.renderOrder = 4;
  root.add(surface);
  const rippleMaterial = new THREE.MeshBasicMaterial({ color: 0xe7ffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const ripple = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 8, 72), rippleMaterial);
  ripple.rotation.x = Math.PI / 2;
  ripple.position.y = waterY + 0.018;
  ripple.visible = false;
  ripple.renderOrder = 5;
  root.add(ripple);

  const form = forms[formIndex % forms.length];
  const pillRoot = new THREE.Group();
  const pillColor = new THREE.Color(form.color);
  const pillMaterial = new THREE.MeshPhysicalMaterial({ color: pillColor, emissive: pillColor, emissiveIntensity: 0.045, roughness: form.finish.roughness, metalness: form.finish.metalness, clearcoat: form.finish.clearcoat, clearcoatRoughness: 0.28, sheen: form.finish.sheen, sheenColor: 0xfff4dc, sheenRoughness: 0.52, side: THREE.DoubleSide, transparent: false, depthWrite: true });
  const pill = new THREE.Mesh(medicineGeometries[formIndex % medicineGeometries.length].clone(), pillMaterial);
  pill.rotation.x = Math.PI / 2;
  pill.renderOrder = 0;
  pill.castShadow = true;
  pill.receiveShadow = true;
  pillRoot.add(pill);
  pillRoot.position.set(0, waterY - 0.62, 0);
  pillRoot.scale.setScalar(0.12);
  pillRoot.visible = false;
  root.add(pillRoot);
  const beadsGeo = new THREE.SphereGeometry(0.03, 12, 10);
  const beadMat = new THREE.MeshPhysicalMaterial({ color: 0xeaffff, roughness: 0.05, metalness: 0, transmission: 0.48, thickness: 0.16, ior: 1.16, clearcoat: 1, transparent: true, opacity: 0.58, depthWrite: false });
  const bubbles = Array.from({ length: 42 }, () => {
    const mesh = new THREE.Mesh(beadsGeo, beadMat);
    mesh.visible = false;
    root.add(mesh);
    return { mesh, active: false, age: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  });
  const splashGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const splashMat = new THREE.MeshBasicMaterial({ color: 0xd8ffff, transparent: true, opacity: 0.7, depthWrite: false });
  const droplets = Array.from({ length: 25 }, () => {
    const mesh = new THREE.Mesh(splashGeo, splashMat);
    mesh.visible = false;
    root.add(mesh);
    return { mesh, active: false, age: 0, life: 0.6, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  });
  const dye = makeDyeSystem(root);
  root.position.x = BASE_X;
  root.scale.setScalar(1.04);
  const cup = { root, glass, water, waterMaterial, surface, surfaceMaterial, waterY, waterTopRadius, top, bottom, kind, pillRoot, pill, pillMaterial, pillColor, form, bubbles, droplets, dye, ripple, bubbleClock: 0, dyeClock: 0, splashClock: 0 };
  return cup;
}

function resetCup(cup, formIndex, glassIndex) {
  const parent = cup.root.parent;
  const fresh = buildCup(formIndex, glassIndex);
  const position = cup.root.position.clone();
  if (parent) parent.remove(cup.root);
  cup.root.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material && !Array.isArray(object.material)) object.material.dispose();
  });
  cup.root = fresh.root;
  cup.root.position.copy(position);
  if (parent) parent.add(cup.root);
  cup.glass = fresh.glass;
  cup.water = fresh.water;
  cup.waterMaterial = fresh.waterMaterial;
  cup.surface = fresh.surface;
  cup.surfaceMaterial = fresh.surfaceMaterial;
  cup.waterY = fresh.waterY;
  cup.waterTopRadius = fresh.waterTopRadius;
  cup.top = fresh.top;
  cup.bottom = fresh.bottom;
  cup.kind = fresh.kind;
  cup.pillRoot = fresh.pillRoot;
  cup.pill = fresh.pill;
  cup.pillMaterial = fresh.pillMaterial;
  cup.pillColor = fresh.pillColor;
  cup.form = fresh.form;
  cup.bubbles = fresh.bubbles;
  cup.droplets = fresh.droplets;
  cup.dye = fresh.dye;
  cup.ripple = fresh.ripple;
  cup.bubbleClock = 0;
  cup.dyeClock = 0;
  cup.splashClock = 0;
}

function startSplash(cup, sound, firstPour = false) {
  const center = cup.pillRoot.position;
  cup.surfaceMaterial.uniforms.uImpact.value = 1;
  cup.ripple.visible = true;
  cup.ripple.scale.setScalar(0.3);
  cup.ripple.material.opacity = 0.66;
  cup.ripple.userData.age = 0;
  cup.ripple.position.x = center.x;
  cup.ripple.position.z = center.z;
  cup.droplets.forEach((drop) => {
    if (drop.active) return;
    drop.active = true;
    drop.age = 0;
    drop.life = 0.38 + Math.random() * 0.38;
    drop.x = center.x + (Math.random() - 0.5) * 0.18;
    drop.y = cup.waterY + 0.035;
    drop.z = center.z + (Math.random() - 0.5) * 0.18;
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.3 + Math.random() * 0.75;
    drop.vx = Math.cos(angle) * speed;
    drop.vy = 0.48 + Math.random() * 0.95;
    drop.vz = Math.sin(angle) * speed;
    drop.mesh.visible = true;
  });
  if (firstPour) sound.chime();
  sound.splash();
}

function updateCup(cup, time, dt, sound) {
  const dissolveProgress = THREE.MathUtils.clamp((time - DISSOLVE_START) / DISSOLVE_DURATION, 0, 1);
  const pouring = time >= POUR_START && time < POUR_END;
  const fizzing = time >= DISSOLVE_START && time < POUR_END + 0.25;
  const targetY = cup.waterY - 0.22;
  const pop = THREE.MathUtils.clamp(time / POP_DURATION, 0, 1);
  const popEase = 1 - Math.pow(1 - pop, 3);
  const popBack = 1 + 2.70158 * Math.pow(pop - 1, 3) + 1.70158 * Math.pow(pop - 1, 2);

  if (time < POUR_END + 0.3 && dissolveProgress < 1) {
    cup.pillRoot.visible = pop > 0.015;
    cup.pillRoot.position.y = THREE.MathUtils.lerp(cup.waterY - 0.66, targetY, popEase);
    const orbit = time * 0.56 + (cup.form.shape.length % 4) * 0.55;
    cup.pillRoot.position.x = Math.sin(orbit) * 0.105;
    cup.pillRoot.position.z = Math.cos(orbit) * 0.075;
    cup.pillRoot.scale.setScalar(time < POP_DURATION ? Math.max(0.035, 0.12 + 1.43 * popBack) : 1.55);
    cup.pillRoot.rotation.set(Math.sin(time * 0.52) * 0.045, time * 0.62, Math.cos(time * 0.44) * 0.04);
  } else {
    cup.pillRoot.visible = false;
  }

  if (pouring) {
    cup.splashClock -= dt;
    if (cup.splashClock <= 0) {
      const firstPour = !cup.root.userData.pourStarted;
      cup.root.userData.pourStarted = true;
      startSplash(cup, sound, firstPour);
      cup.splashClock = 0.48 + Math.random() * 0.2;
    }
  }

  if (fizzing) {
    const ease = dissolveProgress * dissolveProgress * (3 - 2 * dissolveProgress);
    cup.pillRoot.scale.setScalar(1.55 * (1 - ease * 0.91));
    cup.pillMaterial.color.copy(cup.pillColor).lerp(DISSOLVED_TINT, ease * 0.9);
    cup.pillMaterial.emissive.copy(cup.pillColor).multiplyScalar(0.045 * (1 - ease));
    cup.pillMaterial.roughness = THREE.MathUtils.lerp(cup.form.finish.roughness, 0.94, ease);
    cup.pillMaterial.metalness = cup.form.finish.metalness * (1 - ease);
    cup.pillMaterial.clearcoat = cup.form.finish.clearcoat * (1 - ease);
    cup.pillMaterial.sheen = cup.form.finish.sheen * (1 - ease);
    cup.bubbleClock -= dt;
    if (cup.bubbleClock <= 0) {
      const bubble = cup.bubbles.find((item) => !item.active);
      if (bubble) {
        bubble.active = true;
        bubble.age = 0;
        bubble.life = 0.9 + Math.random() * 1.1;
        bubble.x = cup.pillRoot.position.x + (Math.random() - 0.5) * 0.18;
        bubble.y = cup.pillRoot.position.y + (Math.random() - 0.5) * 0.09;
        bubble.z = cup.pillRoot.position.z + (Math.random() - 0.5) * 0.18;
        bubble.vx = (Math.random() - 0.5) * 0.12;
        bubble.vz = (Math.random() - 0.5) * 0.12;
        bubble.mesh.scale.setScalar(0.46 + Math.random() * 0.94);
        bubble.mesh.visible = true;
      }
      cup.bubbleClock = 0.07 + Math.random() * 0.1;
      if (Math.random() < 0.26) sound.bubble();
    }
    cup.dyeClock -= dt;
    if (cup.dyeClock <= 0) {
      cup.dye.emit(cup.pillRoot.position, cup.form.color, 2 + Math.floor(Math.random() * 3));
      cup.dyeClock = 0.045;
    }
  }

  sound.pour(pouring);
  sound.fizz(fizzing);
  cup.surfaceMaterial.uniforms.uTime.value = time;
  cup.surfaceMaterial.uniforms.uImpact.value *= Math.exp(-dt * 1.1);
  if (cup.ripple.visible) {
    const age = (cup.ripple.userData.age || 0) + dt;
    cup.ripple.userData.age = age;
    const p = Math.min(age / 1.2, 1);
    cup.ripple.scale.setScalar(0.35 + p * 4.6);
    cup.ripple.material.opacity = 0.66 * (1 - p);
    if (p >= 1) cup.ripple.visible = false;
  }
  cup.bubbles.forEach((bubble) => {
    if (!bubble.active) return;
    bubble.age += dt;
    bubble.y += dt * (0.42 + (1 - bubble.age / bubble.life) * 0.28);
    bubble.x += (bubble.vx + Math.sin(time * 3 + bubble.age * 8) * 0.035) * dt;
    bubble.z += (bubble.vz + Math.cos(time * 2.4 + bubble.age * 7) * 0.032) * dt;
    bubble.mesh.position.set(bubble.x, bubble.y, bubble.z);
    bubble.mesh.material.opacity = 0.58 * Math.min(1, (bubble.life - bubble.age) * 3);
    if (bubble.age >= bubble.life || bubble.y >= cup.waterY - 0.01) {
      bubble.active = false;
      bubble.mesh.visible = false;
    }
  });
  cup.droplets.forEach((drop) => {
    if (!drop.active) return;
    drop.age += dt;
    drop.x += drop.vx * dt;
    drop.y += drop.vy * dt;
    drop.z += drop.vz * dt;
    drop.vy -= 1.9 * dt;
    drop.mesh.position.set(drop.x, drop.y, drop.z);
    const fade = Math.max(0, 1 - drop.age / drop.life);
    drop.mesh.scale.setScalar(Math.max(0.06, fade));
    drop.mesh.material.opacity = fade * 0.7;
    if (drop.age >= drop.life) { drop.active = false; drop.mesh.visible = false; }
  });
  cup.dye.update(dt, cup.waterY);
  return { pouring, strength: pouring ? Math.min(1, (time - POUR_START) * 3, (POUR_END - time) * 2.5) : 0 };
}

function makePourRig(scene) {
  const vessel = new THREE.Group();
  vessel.position.set(1.02, 1.78, 0.05);
  vessel.rotation.set(0.08, 0, -0.48);
  vessel.scale.setScalar(0.74);
  const vesselProfile = [
    new THREE.Vector2(0.075, -0.62), new THREE.Vector2(0.09, -0.53),
    new THREE.Vector2(0.12, -0.43), new THREE.Vector2(0.2, -0.34),
    new THREE.Vector2(0.3, -0.2), new THREE.Vector2(0.31, 0.25),
    new THREE.Vector2(0.28, 0.39), new THREE.Vector2(0, 0.39)
  ];
  const vesselGlass = new THREE.Mesh(
    new THREE.LatheGeometry(vesselProfile, 80),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.025, transmission: 1, thickness: 0.05, ior: 1.2, clearcoat: 1, clearcoatRoughness: 0.015, envMapIntensity: 1.4, side: THREE.DoubleSide })
  );
  vessel.add(vesselGlass);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.014, 10, 48), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, transmission: 1, thickness: 0.07, ior: 1.2, clearcoat: 1 }));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = -0.61;
  vessel.add(lip);
  const reservoir = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.265, 0.36, 56, 1, false),
    new THREE.MeshPhysicalMaterial({ color: 0xb5e9ed, roughness: 0.09, transmission: 0.55, thickness: 0.1, ior: 1.12, clearcoat: 0.35, transparent: true, opacity: 0.55, depthWrite: false })
  );
  reservoir.position.y = -0.015;
  vessel.add(reservoir);
  const spout = new THREE.Object3D();
  spout.position.set(0, -0.63, 0);
  vessel.add(spout);
  scene.add(vessel);

  const outerStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.067, 0.048, 1, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x80dce4, transparent: true, opacity: 0.37, side: THREE.DoubleSide, depthWrite: false })
  );
  const innerStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.023, 0.03, 1, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf1ffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
  );
  outerStream.renderOrder = 6;
  innerStream.renderOrder = 7;
  scene.add(outerStream, innerStream);
  const dropGeometry = new THREE.SphereGeometry(0.03, 12, 8);
  const dropMaterial = new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: 0.85, depthWrite: false });
  const streamDrops = Array.from({ length: 7 }, () => {
    const drop = new THREE.Mesh(dropGeometry, dropMaterial);
    drop.visible = false;
    drop.renderOrder = 8;
    scene.add(drop);
    return drop;
  });
  const axis = new THREE.Vector3(0, 1, 0);
  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const midpoint = new THREE.Vector3();
  return {
    update(cup, time, strength) {
      vessel.updateMatrixWorld(true);
      if (strength <= 0.015) {
        outerStream.visible = false;
        innerStream.visible = false;
        streamDrops.forEach((drop) => { drop.visible = false; });
        reservoir.scale.y = 1;
        return;
      }
      spout.getWorldPosition(start);
      cup.root.updateMatrixWorld(true);
      cup.pillRoot.getWorldPosition(end);
      end.y += 0.11;
      end.x += Math.sin(time * 12.5) * 0.014;
      end.z += Math.cos(time * 10.2) * 0.014;
      direction.subVectors(end, start);
      const length = direction.length();
      direction.normalize();
      midpoint.addVectors(start, end).multiplyScalar(0.5);
      [outerStream, innerStream].forEach((mesh) => {
        mesh.visible = true;
        mesh.position.copy(midpoint);
        mesh.quaternion.setFromUnitVectors(axis, direction);
        mesh.scale.set(1, length, 1);
      });
      const progress = Math.min(1, Math.max(0, (time - POUR_START) / (POUR_END - POUR_START)));
      reservoir.scale.y = 1 - progress * 0.58;
      reservoir.position.y = -0.015 - progress * 0.09;
      streamDrops.forEach((drop, index) => {
        const travel = (time * 1.12 + index / streamDrops.length) % 1;
        drop.position.lerpVectors(start, end, travel);
        drop.position.x += Math.sin(time * 9 + index) * 0.022;
        drop.position.z += Math.cos(time * 8 + index) * 0.018;
        drop.scale.setScalar(0.52 + Math.sin(time * 7 + index) * 0.2);
        drop.visible = true;
      });
    }
  };
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const bg = new THREE.Color('#c9d3d2');
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, 10, 26);
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 60);
  const focus = new THREE.Vector3(0.1, -0.02, 0);
  let distance = 5.75;
  let orbit = 0.48;
  let elevation = 0.43;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material && !Array.isArray(object.material)) object.material.dispose();
  });
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xf3fbf6, 0x5a6d70, 1.65));
  const key = new THREE.DirectionalLight(0xfff5df, 3.4);
  key.position.set(-4, 8, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -4.5;
  key.shadow.camera.right = 4.5;
  key.shadow.camera.top = 5;
  key.shadow.camera.bottom = -4;
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.025;
  scene.add(key);
  const edgeLight = new THREE.DirectionalLight(0xc2f5f8, 2.3);
  edgeLight.position.set(4.5, 3.4, -5);
  scene.add(edgeLight);
  const warmFill = new THREE.PointLight(0xffd7a9, 2.1, 8, 2);
  warmFill.position.set(1.5, 2.6, 3.2);
  scene.add(warmFill);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xc9d3d2, roughness: 0.9, metalness: 0.02 }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -1.15;
  table.receiveShadow = true;
  scene.add(table);

  medicineGeometries = await loadMedicineGeometries();
  const cups = [buildCup(0, 0), buildCup(1, 1)];
  cups[0].root.position.x = BASE_X;
  cups[1].root.position.x = BASE_X + 4.4;
  scene.add(cups[0].root, cups[1].root);
  const pourRig = makePourRig(scene);

  const audio = new DissolveAudio();
  const soundButton = document.querySelector('#sound-toggle');
  const soundLabel = document.querySelector('#sound-label');
  const soundToggle = async () => {
    const enabled = await audio.toggle();
    soundButton.setAttribute('aria-pressed', String(enabled));
    soundButton.setAttribute('aria-label', enabled ? 'Turn sound off' : 'Turn sound on');
    soundLabel.textContent = enabled ? 'SOUND ON' : 'SOUND OFF';
  };
  soundButton.addEventListener('click', soundToggle);

  const batchNumber = document.querySelector('#batch-number');
  const medicineLabel = document.querySelector('#medicine-label');
  const materialLabel = document.querySelector('#material-label');
  const glassLabel = document.querySelector('#glass-label');
  let currentLap = 0;
  const assignLap = (lap) => {
    const activeIndex = lap % 2;
    const spareIndex = 1 - activeIndex;
    const active = cups[activeIndex];
    const spare = cups[spareIndex];
    if (lap > 0) resetCup(active, lap % forms.length, lap % glassKinds.length);
    resetCup(spare, (lap + 1) % forms.length, (lap + 1) % glassKinds.length);
    active.root.position.set(BASE_X, 0, 0);
    spare.root.position.set(BASE_X + 4.4, 0, 0);
    active.root.userData.splashed = false;
    active.root.userData.pourStarted = false;
    spare.root.userData.splashed = false;
    spare.root.userData.pourStarted = false;
    batchNumber.textContent = String(lap + 1).padStart(2, '0');
    medicineLabel.textContent = active.form.name;
    materialLabel.textContent = active.form.material;
    glassLabel.textContent = active.kind.name;
  };
  assignLap(0);

  let pointer = null;
  canvas.addEventListener('pointerdown', (event) => {
    pointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    orbit -= (event.clientX - pointer.x) * 0.006;
    elevation = THREE.MathUtils.clamp(elevation + (event.clientY - pointer.y) * 0.0045, 0.12, 0.86);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  const stopDrag = () => { pointer = null; canvas.style.cursor = 'grab'; };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    distance = THREE.MathUtils.clamp(distance + event.deltaY * 0.006, 4.1, 9.2);
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') orbit -= 0.12;
    if (event.key === 'ArrowRight') orbit += 0.12;
    if (event.key === 'ArrowUp') elevation = Math.max(0.12, elevation - 0.06);
    if (event.key === 'ArrowDown') elevation = Math.min(0.86, elevation + 0.06);
    if (event.key === '+' || event.key === '=') distance = Math.max(4.1, distance - 0.45);
    if (event.key === '-') distance = Math.min(9.2, distance + 0.45);
  });
  canvas.style.cursor = 'grab';

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = innerWidth < 700 ? 39 : 35;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.3 : 1.65));
  };
  addEventListener('resize', resize);
  resize();
  const clock = new THREE.Clock();
  let elapsed = 0;
  let lastTime = 0;
  const animate = () => {
    const time = clock.getElapsedTime();
    const dt = Math.min(time - lastTime, 0.05);
    lastTime = time;
    elapsed = time;
    const lap = Math.floor(elapsed / LAP_DURATION);
    const phase = elapsed % LAP_DURATION;
    if (lap !== currentLap) {
      currentLap = lap;
      assignLap(lap);
      cups.forEach((cup) => { cup.root.userData.splashed = false; });
    }
    const active = cups[lap % 2];
    const incoming = cups[1 - (lap % 2)];
    if (phase < SWAP_START) {
      active.root.position.x = BASE_X;
      incoming.root.position.x = BASE_X + 4.4;
      const activity = updateCup(active, phase, dt, audio);
      pourRig.update(active, phase, activity.strength);
    } else {
      const u = THREE.MathUtils.clamp((phase - SWAP_START) / (LAP_DURATION - SWAP_START), 0, 1);
      const ease = u * u * (3 - 2 * u);
      active.root.position.x = BASE_X - 4.4 * ease;
      incoming.root.position.x = BASE_X + 4.4 * (1 - ease);
      incoming.root.position.y = Math.sin(ease * Math.PI) * 0.055;
      const activity = updateCup(active, phase, dt, audio);
      pourRig.update(active, phase, activity.strength);
    }

    const orbitSway = pointer ? 0 : Math.sin(time * 0.16) * 0.012;
    const theta = orbit + orbitSway;
    const horizontal = Math.cos(elevation) * distance;
    camera.position.set(focus.x + Math.sin(theta) * horizontal, focus.y + Math.sin(elevation) * distance, focus.z + Math.cos(theta) * horizontal);
    camera.lookAt(focus);
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  };
  animate();
  addEventListener('pagehide', () => {
    audio.dispose();
    renderer.dispose();
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material && !Array.isArray(object.material)) object.material.dispose();
    });
  }, { once: true });
}

try {
  await start();
} catch (cause) {
  console.error(cause);
  sceneError.hidden = false;
}
