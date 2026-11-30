import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.querySelector('#scene');
const sceneError = document.querySelector('#scene-error');
const previewMode = new URLSearchParams(location.search).has('preview');
document.body.classList.toggle('preview', previewMode);

const forms = [
  { name: 'ROUND TABLET', color: 0xf3ead4, shape: 'round' },
  { name: 'CAPLET', color: 0xe4b29b, shape: 'capsule' },
  { name: 'STAR TABLET', color: 0xe8d282, shape: 'star' },
  { name: 'HEX TABLET', color: 0xb7d3c5, shape: 'hex' },
  { name: 'BLOOM TABLET', color: 0xc3c3e5, shape: 'flower' },
  { name: 'HEART TABLET', color: 0xd99f9a, shape: 'heart' }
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

class DissolveAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.noise = null;
    this.fizzGain = null;
    this.enabled = false;
    this.fizzActive = false;
    this.fizzCommandEnabled = false;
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
  }
  async toggle() {
    this.enabled = !this.enabled;
    await this.initialize();
    if (!this.context) { this.enabled = false; return false; }
    await this.context.resume();
    this.master.gain.setTargetAtTime(this.enabled ? 0.38 : 0, this.context.currentTime, 0.08);
    this.fizzCommandEnabled = false;
    this.fizz(this.fizzActive);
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
  fizz(active) {
    const changed = this.fizzActive !== active;
    this.fizzActive = active;
    if (!this.enabled || !this.context || !this.fizzGain) { this.fizzCommandEnabled = false; return; }
    if (!changed && this.fizzCommandEnabled) return;
    this.fizzGain.gain.setTargetAtTime(active ? 0.13 : 0.0001, this.context.currentTime, active ? 0.12 : 0.32);
    this.fizzCommandEnabled = true;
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
    if (this.context) this.context.close();
  }
}

function makeShape(kind) {
  const shape = new THREE.Shape();
  if (kind === 'round') {
    shape.absellipse(0, 0, 0.19, 0.19, 0, Math.PI * 2, false, 0);
  } else if (kind === 'capsule') {
    const r = 0.12;
    const half = 0.13;
    shape.moveTo(-half, -r);
    shape.lineTo(half, -r);
    shape.absarc(half, 0, r, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-half, r);
    shape.absarc(-half, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    shape.closePath();
  } else if (kind === 'heart') {
    shape.moveTo(0, -0.2);
    shape.bezierCurveTo(-0.14, -0.08, -0.25, 0.02, -0.25, 0.13);
    shape.bezierCurveTo(-0.25, 0.31, -0.04, 0.32, 0, 0.16);
    shape.bezierCurveTo(0.04, 0.32, 0.25, 0.31, 0.25, 0.13);
    shape.bezierCurveTo(0.25, 0.02, 0.14, -0.08, 0, -0.2);
  } else {
    const points = [];
    const count = kind === 'star' ? 10 : kind === 'flower' ? 20 : 6;
    for (let i = 0; i < count; i++) {
      let radius = 0.22;
      if (kind === 'star' && i % 2) radius = 0.105;
      if (kind === 'flower' && i % 2) radius = 0.155;
      const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
      points.push(new THREE.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius));
    }
    shape.setFromPoints(points);
    shape.closePath();
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.11, steps: 1, bevelEnabled: true, bevelSegments: 4, bevelThickness: 0.025, bevelSize: 0.026, curveSegments: 16 });
  geometry.center();
  return geometry;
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
  const glassMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf5ffff, metalness: 0, roughness: 0.035, transmission: 0.97, thickness: 0.36, ior: 1.48, clearcoat: 1, clearcoatRoughness: 0.018, envMapIntensity: 1.45, side: THREE.DoubleSide });
  const glass = new THREE.Mesh(glassGeometry, glassMaterial);
  glass.castShadow = true;
  glass.receiveShadow = true;
  glass.renderOrder = 2;
  root.add(glass);
  const rimMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf5ffff, metalness: 0, roughness: 0.025, transmission: 0.98, thickness: 0.42, ior: 1.48, clearcoat: 1, clearcoatRoughness: 0.015, envMapIntensity: 1.6 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(kind.topRadius + 0.006, 0.023, 12, 128), rimMaterial);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = top - 0.04;
  rim.castShadow = true;
  root.add(rim);
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(kind.bottomRadius + 0.025, 0.016, 10, 128), rimMaterial);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = bottom + 0.06;
  root.add(baseRing);

  const waterMaterial = new THREE.MeshPhysicalMaterial({ color: 0x9bd8dc, roughness: 0.075, metalness: 0, transmission: 0.92, thickness: 0.95, ior: 1.333, attenuationColor: new THREE.Color(0x77c8ce), attenuationDistance: 2.25, clearcoat: 0.4, clearcoatRoughness: 0.06, envMapIntensity: 0.7 });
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
  const pillMaterial = new THREE.MeshPhysicalMaterial({ color: form.color, roughness: 0.32, metalness: 0.015, clearcoat: 0.24, clearcoatRoughness: 0.34, transparent: true, opacity: 1 });
  const pill = new THREE.Mesh(makeShape(form.shape), pillMaterial);
  pill.rotation.x = Math.PI / 2;
  pill.castShadow = true;
  pill.receiveShadow = true;
  pillRoot.add(pill);
  pillRoot.position.set(0, top + 0.42, 0);
  pillRoot.visible = true;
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
  const cup = { root, glass, water, waterMaterial, surface, surfaceMaterial, waterY, waterTopRadius, top, bottom, kind, pillRoot, pill, pillMaterial, form, bubbles, droplets, dye, ripple, bubbleClock: 0, dyeClock: 0 };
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
  cup.form = fresh.form;
  cup.bubbles = fresh.bubbles;
  cup.droplets = fresh.droplets;
  cup.dye = fresh.dye;
  cup.ripple = fresh.ripple;
  cup.bubbleClock = 0;
  cup.dyeClock = 0;
}

function startSplash(cup, sound) {
  cup.surfaceMaterial.uniforms.uImpact.value = 1;
  cup.ripple.visible = true;
  cup.ripple.scale.setScalar(0.3);
  cup.ripple.material.opacity = 0.66;
  cup.ripple.userData.age = 0;
  cup.droplets.forEach((drop) => {
    if (drop.active) return;
    drop.active = true;
    drop.age = 0;
    drop.life = 0.35 + Math.random() * 0.36;
    drop.x = (Math.random() - 0.5) * 0.22;
    drop.y = cup.waterY + 0.025;
    drop.z = (Math.random() - 0.5) * 0.22;
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.25 + Math.random() * 0.55;
    drop.vx = Math.cos(angle) * speed;
    drop.vy = 0.56 + Math.random() * 0.8;
    drop.vz = Math.sin(angle) * speed;
    drop.mesh.visible = true;
  });
  sound.chime();
  sound.splash();
}

function updateCup(cup, time, dt, sound) {
  const dropAt = 0.95;
  const fallDuration = 0.9;
  const impactAt = dropAt + fallDuration;
  const sinkDuration = 0.58;
  const dissolveAt = impactAt + sinkDuration;
  const dissolveDuration = 3.15;
  const dissolveProgress = THREE.MathUtils.clamp((time - dissolveAt) / dissolveDuration, 0, 1);
  const fall = THREE.MathUtils.clamp((time - dropAt) / fallDuration, 0, 1);
  const landingY = cup.waterY + 0.12;
  let fizzing = false;

  if (time < dropAt) {
    cup.pillRoot.visible = true;
    cup.pillRoot.position.y = cup.top + 0.42 + Math.sin(time * 2.2) * 0.035;
    cup.pillRoot.rotation.z = Math.sin(time * 1.4) * 0.055;
    cup.pillRoot.rotation.y = Math.sin(time * 1.8) * 0.12;
  } else if (time < impactAt) {
    cup.pillRoot.visible = true;
    const easedFall = fall * fall;
    cup.pillRoot.position.y = THREE.MathUtils.lerp(cup.top + 0.42, landingY, easedFall);
    cup.pillRoot.rotation.z = Math.sin(fall * Math.PI * 2.7) * 0.2;
    cup.pillRoot.rotation.y += dt * 0.9;
  } else if (time < dissolveAt) {
    if (!cup.root.userData.splashed) {
      startSplash(cup, sound);
      cup.root.userData.splashed = true;
    }
    cup.pillRoot.visible = true;
    const sink = THREE.MathUtils.clamp((time - impactAt) / sinkDuration, 0, 1);
    const easedSink = sink * sink * (3 - 2 * sink);
    cup.pillRoot.position.y = THREE.MathUtils.lerp(cup.waterY - 0.035, cup.waterY - 0.48, easedSink);
    cup.pillRoot.rotation.z *= Math.exp(-dt * 2.3);
    cup.pillRoot.rotation.y += dt * 0.32;
  } else if (time < dissolveAt + dissolveDuration) {
    fizzing = true;
    if (!cup.pillRoot.userData.dissolving) {
      cup.pillRoot.userData.dissolving = true;
      cup.bubbleClock = 0;
      cup.dyeClock = 0;
    }
    cup.pillRoot.visible = dissolveProgress < 0.995;
    const ease = dissolveProgress * dissolveProgress * (3 - 2 * dissolveProgress);
    cup.pillRoot.position.y = cup.waterY - 0.48 + Math.sin(time * 2.2) * 0.012;
    cup.pillRoot.scale.setScalar(1 - ease * 0.82);
    cup.pillMaterial.opacity = Math.max(0, 1 - ease * 1.05);
    cup.pillRoot.rotation.y += dt * 0.7;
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
      cup.bubbleClock = 0.075 + Math.random() * 0.11;
      if (Math.random() < 0.24) sound.bubble();
    }
    cup.dyeClock -= dt;
    if (cup.dyeClock <= 0) {
      cup.dye.emit(cup.pillRoot.position, cup.form.color, 2 + Math.floor(Math.random() * 2));
      cup.dyeClock = 0.055;
    }
  } else {
    cup.pillRoot.visible = false;
  }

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

  const cups = [buildCup(0, 0), buildCup(1, 1)];
  cups[0].root.position.x = BASE_X;
  cups[1].root.position.x = BASE_X + 4.4;
  scene.add(cups[0].root, cups[1].root);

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
    spare.root.userData.splashed = false;
    batchNumber.textContent = String(lap + 1).padStart(2, '0');
    medicineLabel.textContent = active.form.name;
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
      updateCup(active, phase, dt, audio);
      audio.fizz(phase >= 2.43 && phase < 6.6);
    } else {
      const u = THREE.MathUtils.clamp((phase - SWAP_START) / (LAP_DURATION - SWAP_START), 0, 1);
      const ease = u * u * (3 - 2 * u);
      active.root.position.x = BASE_X - 4.4 * ease;
      incoming.root.position.x = BASE_X + 4.4 * (1 - ease);
      incoming.root.position.y = Math.sin(ease * Math.PI) * 0.055;
      updateCup(active, phase, dt, audio);
      audio.fizz(false);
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
