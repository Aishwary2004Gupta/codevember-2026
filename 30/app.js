import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.querySelector('#scene');
const sceneError = document.querySelector('#scene-error');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const previewMode = new URLSearchParams(location.search).has('preview');
document.body.classList.toggle('preview', previewMode);

const OBJECT_Y = -0.02;
const WATER_TOP = 3.5;
const CYCLE_DURATION = 11.4;
const REVEAL_DURATION = 1.1;
const DISSOLVE_START = 1.45;
const DISSOLVE_DURATION = 8.35;
const SHARD_COUNT = 1120;
const FORM_DEFS = [
  { name: 'SKULL', material: 'CHALK · CALCITE', asset: 'skull.obj', color: 0xe2d6bd, roughness: 0.37, metalness: 0.02, clearcoat: 0.28 },
  { name: 'DONUT', material: 'GLAZE · CARAMEL', type: 'donut', color: 0xb96d39, roughness: 0.19, metalness: 0.04, clearcoat: 0.94 },
  { name: 'ASTRONAUT', material: 'CERAMIC · TITANIUM', asset: 'astronaut.obj', color: 0xa9c8cb, roughness: 0.23, metalness: 0.48, clearcoat: 0.88 },
  { name: 'HAND', material: 'PORCELAIN · CLAY', asset: 'hand.obj', color: 0xd8b6a0, roughness: 0.28, metalness: 0.02, clearcoat: 0.52 },
  { name: 'METEOR', material: 'BASALT · MINERAL', type: 'rock', color: 0x8caaa8, roughness: 0.61, metalness: 0.16, clearcoat: 0.14 },
  { name: 'DUCK', material: 'SALT · PINK HALITE', asset: 'duck.obj', color: 0xd77883, roughness: 0.34, metalness: 0.02, clearcoat: 0.42 }
];

class DissolveAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
    this.waterGain = null;
    this.fizzGain = null;
    this.noise = null;
    this.fizzActive = false;
  }
  async initialize() {
    if (this.context) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    this.context = new AudioContextClass();
    this.master = this.context.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.context.destination);
    this.noise = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * 0.45;
    this.waterGain = this.makeNoiseLoop('lowpass', 1500, 0.0001);
    this.fizzGain = this.makeNoiseLoop('highpass', 1300, 0.0001);
  }
  makeNoiseLoop(filterType, frequency, initialGain) {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    const gain = this.context.createGain();
    gain.gain.value = initialGain;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    return gain;
  }
  async toggle() {
    await this.initialize();
    if (!this.context) return false;
    this.enabled = !this.enabled;
    await this.context.resume();
    this.master.gain.setTargetAtTime(this.enabled ? 0.42 : 0, this.context.currentTime, 0.08);
    this.waterGain.gain.setTargetAtTime(this.enabled ? 0.055 : 0.0001, this.context.currentTime, 0.14);
    this.fizzGain.gain.setTargetAtTime(this.enabled && this.fizzActive ? 0.1 : 0.0001, this.context.currentTime, 0.16);
    return this.enabled;
  }
  fizz(active) {
    this.fizzActive = active;
    if (!this.enabled || !this.context) return;
    this.fizzGain.gain.setTargetAtTime(active ? 0.1 : 0.0001, this.context.currentTime, active ? 0.1 : 0.26);
  }
  splash() {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const noise = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    noise.buffer = this.noise;
    filter.type = 'bandpass';
    filter.frequency.value = 850 + Math.random() * 800;
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(now);
    noise.stop(now + 0.39);
  }
  bubble() {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(520 + Math.random() * 540, now);
    oscillator.frequency.exponentialRampToValueAtTime(260 + Math.random() * 160, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.018, now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.17);
  }
  dispose() {
    if (this.context) this.context.close();
  }
}

function parseOBJ(text, targetHeight = 1.38, maxWidth = 1.34) {
  const vertices = [];
  const faces = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('v ')) {
      const values = line.split(/\s+/).slice(1, 4).map(Number);
      if (values.length === 3 && values.every(Number.isFinite)) vertices.push(values);
    } else if (line.startsWith('f ')) {
      const ids = line.split(/\s+/).slice(1).map((part) => {
        const id = Number.parseInt(part.split('/')[0], 10);
        return id < 0 ? vertices.length + id : id - 1;
      }).filter((id) => id >= 0 && id < vertices.length);
      for (let i = 1; i < ids.length - 1; i++) faces.push([ids[0], ids[i], ids[i + 1]]);
    }
  }
  if (!vertices.length || !faces.length) throw new Error('OBJ model has no triangle geometry.');
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const point of vertices) for (let axis = 0; axis < 3; axis++) {
    min[axis] = Math.min(min[axis], point[axis]);
    max[axis] = Math.max(max[axis], point[axis]);
  }
  const originalHeight = Math.max(max[1] - min[1], 0.00001);
  const originalWidth = Math.max(max[0] - min[0], max[2] - min[2], 0.00001);
  const scale = Math.min(targetHeight / originalHeight, maxWidth / originalWidth);
  const smoothNormals = new Float64Array(vertices.length * 3);
  for (const [ia, ib, ic] of faces) {
    const a = vertices[ia], b = vertices[ib], c = vertices[ic];
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    for (const id of [ia, ib, ic]) for (let axis = 0; axis < 3; axis++) smoothNormals[id * 3 + axis] += n[axis];
  }
  const positions = new Float32Array(faces.length * 9);
  const normals = new Float32Array(faces.length * 9);
  let cursor = 0;
  for (const face of faces) for (const id of face) {
    const p = vertices[id];
    positions.set([(p[0] - (min[0] + max[0]) * 0.5) * scale, (p[1] - (min[1] + max[1]) * 0.5) * scale, (p[2] - (min[2] + max[2]) * 0.5) * scale], cursor);
    const nx = smoothNormals[id * 3], ny = smoothNormals[id * 3 + 1], nz = smoothNormals[id * 3 + 2];
    const length = Math.hypot(nx, ny, nz) || 1;
    normals.set([nx / length, ny / length, nz / length], cursor);
    cursor += 3;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeDonut() {
  const geometry = new THREE.TorusGeometry(0.47, 0.22, 44, 128);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeRock() {
  const geometry = new THREE.IcosahedronGeometry(0.68, 4);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const n = 1 + 0.11 * Math.sin(x * 13.7 + Math.sin(z * 9.2)) + 0.055 * Math.sin(y * 21 + z * 16);
    position.setXYZ(i, x * n * 0.96, y * n * 0.88, z * n);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function fieldAt(x, y, z, top) {
  const noise = Math.sin(x * 11.4 + Math.sin(y * 10.2 + z * 13.7)) * 0.018
    + Math.sin(x * 26.3 + z * 19.1 + y * 7.5) * 0.008;
  return Math.hypot(x, z) * 0.76 + Math.max(0, top - y) * 0.44 + noise;
}

function sampleSurface(geometry, top, count = SHARD_COUNT) {
  const position = geometry.getAttribute('position');
  const triangles = [];
  let totalArea = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    const area = ab.subVectors(b, a).cross(ac.subVectors(c, a)).length() * 0.5;
    if (area <= 1e-9) continue;
    totalArea += area;
    triangles.push({ a: a.clone(), b: b.clone(), c: c.clone(), area, cumulative: totalArea });
  }
  if (!triangles.length) return [];
  const result = [];
  for (let i = 0; i < count; i++) {
    const target = Math.random() * totalArea;
    let low = 0, high = triangles.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (triangles[middle].cumulative < target) low = middle + 1;
      else high = middle;
    }
    const tri = triangles[low];
    const r1 = Math.sqrt(Math.random()), r2 = Math.random();
    const point = tri.a.clone().multiplyScalar(1 - r1)
      .addScaledVector(tri.b, r1 * (1 - r2))
      .addScaledVector(tri.c, r1 * r2);
    result.push({ point, field: fieldAt(point.x, point.y, point.z, top), spawned: false });
  }
  result.sort((left, right) => left.field - right.field);
  return result;
}

function createErosionMaterial(form, top, span) {
  const material = new THREE.MeshPhysicalMaterial({
    color: form.color,
    roughness: form.roughness,
    metalness: form.metalness,
    clearcoat: form.clearcoat,
    clearcoatRoughness: Math.max(0.04, form.roughness * 0.42),
    sheen: form.id === 'skull' || form.id === 'hand' ? 0.2 : 0.08,
    sheenColor: new THREE.Color(form.color).lerp(new THREE.Color(0xffffff), 0.48),
    envMapIntensity: 1.25,
    side: THREE.DoubleSide
  });
  const uniforms = { front: { value: span }, top: { value: OBJECT_Y + top }, span: { value: span } };
  material.userData.erosionUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uErodeFront = uniforms.front;
    shader.uniforms.uErodeTop = uniforms.top;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vErodeWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvErodeWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vErodeWorld;\nuniform float uErodeFront;\nuniform float uErodeTop;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float erosionNoise = sin(vErodeWorld.x * 11.4 + sin(vErodeWorld.y * 10.2 + vErodeWorld.z * 13.7)) * 0.018
          + sin(vErodeWorld.x * 26.3 + vErodeWorld.z * 19.1 + vErodeWorld.y * 7.5) * 0.008;
        float erosionField = length(vErodeWorld.xz) * 0.76 + max(0.0, uErodeTop - vErodeWorld.y) * 0.44 + erosionNoise;
        float erosionEdge = erosionField - uErodeFront;
        if (erosionEdge < 0.0) discard;
        float wetEdge = 1.0 - smoothstep(0.012, 0.085, erosionEdge);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.93, 0.98), wetEdge * 0.96);
        diffuseColor.rgb *= 1.0 - wetEdge * 0.12;`);
    material.userData.shader = shader;
  };
  material.customProgramCacheKey = () => 'day30-surface-erosion-v1';
  return { material, uniforms };
}

async function loadForm(form) {
  let geometry;
  if (form.type === 'donut') geometry = makeDonut();
  else if (form.type === 'rock') geometry = makeRock();
  else {
    const url = new URL(`./assets/${form.asset}`, import.meta.url);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load ${form.asset}`);
    geometry = parseOBJ(await response.text());
  }
  if (geometry.index) geometry = geometry.toNonIndexed();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const bounds = geometry.boundingBox;
  const top = bounds.max.y;
  const width = Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x), Math.abs(bounds.min.z), Math.abs(bounds.max.z));
  const height = bounds.max.y - bounds.min.y;
  const radial = Math.hypot(Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x)), Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z)));
  const span = radial * 0.76 + height * 0.44 + 0.055;
  const { material, uniforms } = createErosionMaterial(form, top, span);
  const model = new THREE.Mesh(geometry, material);
  model.castShadow = true;
  model.receiveShadow = true;
  model.position.y = OBJECT_Y;
  model.visible = false;
  const samples = sampleSurface(geometry, top);
  return { ...form, geometry, model, top, height, width, span, uniforms, samples, sampleCursor: 0 };
}

function createBackdrop(scene) {
  const material = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `
      varying vec2 vUv;
      void main(){
        float h=vUv.y;
        vec3 low=vec3(0.012,0.034,0.042);
        vec3 high=vec3(0.062,0.145,0.16);
        vec3 color=mix(low,high,smoothstep(0.0,0.92,h));
        float glow=exp(-length((vUv-vec2(.5,.61))*vec2(2.2,1.35))*3.2);
        float veil=sin(vUv.y*7.0+vUv.x*2.4)*0.018;
        color+=vec3(.11,.18,.19)*glow*.5;
        color+=veil;
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), material);
  wall.position.set(0, 1.3, -3.5);
  wall.renderOrder = -10;
  scene.add(wall);
}

function createGround(scene) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshPhysicalMaterial({ color: 0x0e2228, roughness: 0.38, metalness: 0.2, clearcoat: 0.28 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.92;
  ground.receiveShadow = true;
  scene.add(ground);
  const dais = new THREE.Mesh(
    new THREE.CylinderGeometry(1.34, 1.42, 0.12, 128),
    new THREE.MeshPhysicalMaterial({ color: 0x172f34, roughness: 0.27, metalness: 0.36, clearcoat: 0.45 })
  );
  dais.position.y = -0.94;
  dais.receiveShadow = true;
  dais.castShadow = true;
  scene.add(dais);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.31, 0.018, 10, 128),
    new THREE.MeshStandardMaterial({ color: 0x72cbd0, metalness: 0.66, roughness: 0.23 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.87;
  scene.add(rim);
  const waterMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uDye: { value: new THREE.Color(0x74d3d5) }, uAmount: { value: 0 } },
    vertexShader: `uniform float uTime; varying vec2 vUv; varying float vRipple; void main(){vUv=uv; vec3 p=position; float r=length(p.xy); float wave=sin(r*48.0-uTime*3.2)*.004+sin(r*26.0-uTime*2.1)*.006; p.z+=wave; vRipple=wave; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDye;
      uniform float uAmount;
      varying vec2 vUv;
      varying float vRipple;
      void main(){
        float r=length(vUv-vec2(.5))*2.0;
        float ring=pow(max(0.0,sin(r*62.0-uTime*4.0)),18.0);
        float edge=1.0-smoothstep(.91,1.0,r);
        vec3 base=vec3(.10,.34,.37);
        vec3 color=mix(base,uDye,uAmount*.38);
        color=mix(color,vec3(.67,.91,.90),ring*.36);
        float alpha=(.6+ring*.2)*edge;
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.31, 128), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.868;
  water.renderOrder = 2;
  scene.add(water);
  const rings = Array.from({ length: 3 }, (_, index) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.009, 8, 96), new THREE.MeshBasicMaterial({ color: 0xb5f7f7, transparent: true, opacity: 0, depthWrite: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -0.85 + index * 0.002, 0);
    ring.userData.phase = index * 0.34;
    scene.add(ring);
    return ring;
  });
  return { waterMaterial, rings };
}

function streamMaterial(color, alpha) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uAlpha: { value: alpha }, uTint: { value: new THREE.Color(color) } },
    vertexShader: `uniform float uTime; varying vec2 vUv; void main(){vUv=uv; vec3 p=position; p.x+=sin(uv.y*8.0-uTime*2.0+uv.x*6.0)*.012; p.z+=cos(uv.y*6.0-uTime*2.6+uv.x*4.0)*.009; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
    fragmentShader: `
      uniform float uTime;
      uniform float uAlpha;
      uniform vec3 uTint;
      varying vec2 vUv;
      void main(){
        float strand=pow(max(0.0,sin(vUv.x*54.0+sin(vUv.y*5.0-uTime*1.8)*3.0)),10.0);
        float turbulence=.5+.5*sin(vUv.y*18.0-uTime*7.0+sin(vUv.x*10.0)*2.0);
        float pulse=.5+.5*sin(vUv.y*9.0-uTime*10.0+sin(vUv.y*3.0-vUv.x*7.0));
        float edge=1.0-smoothstep(.29,.5,abs(vUv.x-.5));
        float alpha=edge*uAlpha*(.15+strand*.28+turbulence*.15+pulse*.13);
        vec3 tint=mix(uTint,vec3(1.0),strand*.66+pulse*.3);
        gl_FragColor=vec4(tint,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

function createWaterfall(scene) {
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.06, 1, 32, 18, true), streamMaterial(0x6cc5d0, 0.3));
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.025, 1, 24, 16, true), streamMaterial(0xe7ffff, 0.5));
  outer.position.x = 0;
  core.position.x = 0;
  outer.renderOrder = 3;
  core.renderOrder = 4;
  scene.add(outer, core);
  const beadGeometry = new THREE.SphereGeometry(0.031, 14, 12);
  const beadMaterial = new THREE.MeshPhysicalMaterial({ color: 0xc7f9fa, roughness: 0.035, metalness: 0, transmission: 0.72, thickness: 0.06, ior: 1.04, clearcoat: 1, transparent: true, opacity: 0.86, depthWrite: false });
  const beads = Array.from({ length: 13 }, (_, index) => {
    const bead = new THREE.Mesh(beadGeometry, beadMaterial);
    bead.userData.phase = index / 13;
    scene.add(bead);
    return bead;
  });
  const splashGeometry = new THREE.SphereGeometry(0.024, 12, 10);
  const splashMaterial = new THREE.MeshPhysicalMaterial({ color: 0xc5faff, roughness: 0.045, metalness: 0, transmission: 0.52, thickness: 0.09, ior: 1.05, clearcoat: 1, transparent: true, opacity: 0.92, depthWrite: false });
  const splashDrops = Array.from({ length: 96 }, () => {
    const mesh = new THREE.Mesh(splashGeometry, splashMaterial);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, active: false, age: 0, life: 1.1, velocity: new THREE.Vector3() };
  });
  let splashClock = 0;
  let previousImpact = 0;
  const direction = new THREE.Vector3(0, 1, 0);
  const update = (form, time, dt, audio, pool) => {
    const dissolve = THREE.MathUtils.clamp((time - DISSOLVE_START) / DISSOLVE_DURATION, 0, 1);
    const impactY = THREE.MathUtils.lerp(OBJECT_Y + form.top + 0.015, -0.82, dissolve);
    const length = Math.max(0.2, WATER_TOP - impactY);
    [outer, core].forEach((mesh) => {
      mesh.position.set(0, impactY + length / 2, 0);
      mesh.scale.y = length;
      mesh.material.uniforms.uTime.value = time;
    });
    beads.forEach((bead, index) => {
      const travel = (time * 1.45 + bead.userData.phase) % 1;
      bead.position.set(0, WATER_TOP - travel * length, Math.sin(time * 12 + index) * 0.018);
      bead.scale.setScalar(0.62 + 0.28 * Math.sin(time * 8 + index));
    });

    const rebuild = time < REVEAL_DURATION ? 1 - THREE.MathUtils.smoothstep(time, 0, REVEAL_DURATION) : 0;
    const front = time < REVEAL_DURATION ? form.span * (1 - rebuild) : dissolve * form.span;
    if (time >= DISSOLVE_START && time < DISSOLVE_START + DISSOLVE_DURATION) {
      splashClock -= dt;
      if (splashClock <= 0) {
        let emitted = 0;
        for (const drop of splashDrops) {
          if (drop.active) continue;
          drop.active = true;
          drop.age = 0;
          drop.life = 0.72 + Math.random() * 0.65;
          const angle = Math.random() * Math.PI * 2;
          const radius = Math.random() * 0.15;
          drop.mesh.position.set(Math.cos(angle) * radius, impactY + (Math.random() - 0.5) * 0.04, Math.sin(angle) * radius);
          drop.velocity.set(Math.cos(angle) * (0.35 + Math.random() * 0.68), 0.38 + Math.random() * 0.76, Math.sin(angle) * (0.35 + Math.random() * 0.68));
          drop.mesh.scale.setScalar(0.58 + Math.random() * 0.9);
          drop.mesh.visible = true;
          emitted++;
          if (emitted >= 5) break;
        }
        splashClock = 0.11 + Math.random() * 0.08;
        audio.splash();
      }
    }
    splashDrops.forEach((drop) => {
      if (!drop.active) return;
      drop.age += dt;
      drop.velocity.y -= 1.55 * dt;
      drop.mesh.position.addScaledVector(drop.velocity, dt);
      const fade = Math.max(0, 1 - drop.age / drop.life);
      drop.mesh.scale.setScalar(Math.max(0.02, fade));
      drop.mesh.material.opacity = fade * 0.92;
      if (drop.age >= drop.life) { drop.active = false; drop.mesh.visible = false; }
    });
    pool.waterMaterial.uniforms.uTime.value = time;
    pool.waterMaterial.uniforms.uDye.value.setHex(form.color);
    pool.waterMaterial.uniforms.uAmount.value = dissolve;
    pool.rings.forEach((ring, index) => {
      const p = (time * 0.43 + ring.userData.phase) % 1;
      ring.scale.setScalar(0.35 + p * 4.5);
      ring.material.opacity = (1 - p) * 0.27;
    });
    return { dissolve, front, impactY };
  };
  return { update };
}

function createFragmentField(scene, form) {
  const count = form.samples.length;
  const geometry = new THREE.TetrahedronGeometry(0.022, 0);
  const material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.06, clearcoat: 0.4, vertexColors: false });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = count;
  scene.add(mesh);
  const items = Array.from({ length: count }, () => ({ active: false, age: 0, life: 1.55, position: new THREE.Vector3(), velocity: new THREE.Vector3(), rotation: new THREE.Quaternion(), axis: new THREE.Vector3(), size: 0.5 }));
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(0, -40, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0)));
  const seedParticles = (model, cursor, front) => {
    model.updateMatrixWorld(true);
    while (cursor < form.samples.length && form.samples[cursor].field <= front) {
      const sample = form.samples[cursor];
      sample.spawned = true;
      const item = items[cursor];
      item.active = true;
      item.age = 0;
      item.life = 1.25 + Math.random() * 0.72;
      item.position.copy(sample.point).applyMatrix4(model.matrixWorld);
      const radial = new THREE.Vector3(item.position.x, 0, item.position.z).normalize();
      item.velocity.set(radial.x * (0.12 + Math.random() * 0.28), -0.22 - Math.random() * 0.45, radial.z * (0.12 + Math.random() * 0.28));
      item.velocity.x += (Math.random() - 0.5) * 0.3;
      item.velocity.z += (Math.random() - 0.5) * 0.3;
      item.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      item.size = 0.48 + Math.random() * 1.2;
      color.set(form.color).lerp(new THREE.Color(0xcafaff), 0.2 + Math.random() * 0.4);
      mesh.setColorAt(cursor, color);
      cursor++;
    }
    return cursor;
  };
  const update = (model, cursor, front, dt) => {
    for (let i = 0; i < count; i++) {
      const item = items[i];
      if (!item.active) continue;
      item.age += dt;
      item.velocity.y -= 0.72 * dt;
      item.position.addScaledVector(item.velocity, dt);
      item.rotation.setFromAxisAngle(item.axis, item.age * (2.2 + item.size));
      const fade = Math.max(0, 1 - item.age / item.life);
      const s = item.size * (0.25 + fade * 0.75);
      scale.set(0.7 * s, 1.6 * s, 0.48 * s);
      matrix.compose(item.position, item.rotation, scale);
      mesh.setMatrixAt(i, matrix);
      if (item.age >= item.life || item.position.y < -1.02) {
        item.active = false;
        matrix.compose(new THREE.Vector3(0, -40, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0));
        mesh.setMatrixAt(i, matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return seedParticles(model, cursor, front);
  };
  const reset = () => {
    for (let i = 0; i < count; i++) {
      items[i].active = false;
      form.samples[i].spawned = false;
      mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(0, -40, 0), new THREE.Quaternion(), new THREE.Vector3(0, 0, 0)));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return 0;
  };
  return { update, reset, mesh };
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const bg = new THREE.Color('#082027');
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, 14, 34);
  createBackdrop(scene);

  const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 70);
  const focus = new THREE.Vector3(0, 0.04, 0);
  let distance = 5.15;
  let orbit = 0.13;
  let elevation = 0.2;
  const look = () => {
    const horizontal = Math.cos(elevation) * distance;
    camera.position.set(focus.x + Math.sin(orbit) * horizontal, focus.y + Math.sin(elevation) * distance, focus.z + Math.cos(orbit) * horizontal);
    camera.lookAt(focus);
  };

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material && !Array.isArray(object.material)) object.material.dispose();
  });
  pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xe3fbff, 0x263b36, 1.35));
  const key = new THREE.DirectionalLight(0xe0f8ff, 3.4);
  key.position.set(-3.5, 7, 4.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -3.8;
  key.shadow.camera.right = 3.8;
  key.shadow.camera.top = 4.8;
  key.shadow.camera.bottom = -3.5;
  key.shadow.bias = -0.00015;
  key.shadow.normalBias = 0.03;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x78e1e8, 3.8);
  rim.position.set(4, 3.4, -4.5);
  scene.add(rim);
  const warmFill = new THREE.PointLight(0xe7b990, 1.6, 7, 2);
  warmFill.position.set(-2.8, 1.1, 3.8);
  scene.add(warmFill);
  const pool = createGround(scene);

  const forms = await Promise.all(FORM_DEFS.map(loadForm));
  const fragments = forms.map((form) => createFragmentField(scene, form));
  const activeObject = new THREE.Group();
  activeObject.position.set(0, OBJECT_Y, 0);
  scene.add(activeObject);
  forms.forEach((form) => {
    form.model.position.y = 0;
    activeObject.add(form.model);
  });
  const waterfall = createWaterfall(scene);
  const audio = new DissolveAudio();
  const soundButton = document.querySelector('#sound-toggle');
  const soundLabel = document.querySelector('#sound-label');
  soundButton.addEventListener('click', async () => {
    const enabled = await audio.toggle();
    soundButton.setAttribute('aria-pressed', String(enabled));
    soundButton.setAttribute('aria-label', enabled ? 'Turn sound off' : 'Turn sound on');
    soundLabel.textContent = enabled ? 'SOUND ON' : 'SOUND OFF';
  });

  const batchNumber = document.querySelector('#batch-number');
  const formLabel = document.querySelector('#medicine-label');
  const materialLabel = document.querySelector('#material-label');
  let activeIndex = -1;
  let fragmentCursor = 0;
  const selectForm = (index) => {
    if (activeIndex === index) return;
    activeIndex = index;
    forms.forEach((form, i) => { form.model.visible = i === index; });
    fragmentCursor = fragments[index].reset();
    batchNumber.textContent = `${String(index + 1).padStart(2, '0')} / ${String(forms.length).padStart(2, '0')}`;
    formLabel.textContent = forms[index].name;
    materialLabel.textContent = forms[index].material;
  };
  selectForm(0);

  let pointer = null;
  canvas.addEventListener('pointerdown', (event) => {
    pointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    orbit -= (event.clientX - pointer.x) * 0.005;
    elevation = THREE.MathUtils.clamp(elevation + (event.clientY - pointer.y) * 0.004, 0.02, 0.62);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  const stopDrag = () => { pointer = null; canvas.style.cursor = 'grab'; };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    distance = THREE.MathUtils.clamp(distance + event.deltaY * 0.005, 3.7, 8.4);
  }, { passive: false });
  canvas.style.cursor = 'grab';

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = innerWidth < 700 ? 39 : 34;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.25 : 1.7));
    look();
  };
  addEventListener('resize', resize);
  resize();
  const clock = new THREE.Clock();
  let previousTime = 0;
  let lastBubble = 0;
  let currentLap = -1;
  const bubbleGeometry = new THREE.SphereGeometry(0.025, 12, 10);
  const bubbles = Array.from({ length: 44 }, () => {
    const bubble = new THREE.Mesh(bubbleGeometry, new THREE.MeshPhysicalMaterial({ color: 0xc9ffff, roughness: 0.035, transmission: 0.56, thickness: 0.07, ior: 1.04, clearcoat: 1, transparent: true, opacity: 0.7, depthWrite: false }));
    bubble.visible = false;
    scene.add(bubble);
    return { mesh: bubble, active: false, age: 0, life: 1.3, velocity: new THREE.Vector3() };
  });
  let bubbleCursor = 0;
  const animate = () => {
    const absolute = clock.getElapsedTime();
    const dt = Math.min(absolute - previousTime, 0.04);
    previousTime = absolute;
    const lap = Math.floor(absolute / CYCLE_DURATION);
    const phase = absolute % CYCLE_DURATION;
    const index = lap % forms.length;
    if (lap !== currentLap) {
      currentLap = lap;
      selectForm(index);
      lastBubble = phase;
    }
    const form = forms[index];
    const fragmentSystem = fragments[index];
    const rebuild = THREE.MathUtils.clamp(phase / REVEAL_DURATION, 0, 1);
    const dissolve = THREE.MathUtils.clamp((phase - DISSOLVE_START) / DISSOLVE_DURATION, 0, 1);
    const front = phase < REVEAL_DURATION ? form.span * (1 - THREE.MathUtils.smoothstep(rebuild, 0, 1)) : dissolve * form.span;
    form.uniforms.front.value = front;
    form.uniforms.top.value = OBJECT_Y + form.top;
    activeObject.rotation.y = phase * 0.16;
    activeObject.rotation.x = Math.sin(absolute * 0.31) * 0.018;
    activeObject.rotation.z = Math.sin(absolute * 0.24 + index) * 0.012;
    activeObject.updateMatrixWorld(true);

    const activity = waterfall.update(form, phase, dt, audio, pool);
    if (phase >= DISSOLVE_START && phase < DISSOLVE_START + DISSOLVE_DURATION) {
      fragmentCursor = fragmentSystem.update(activeObject, fragmentCursor, activity.front, dt);
      if (phase - lastBubble > 0.075) {
        lastBubble = phase;
        const bubble = bubbles[bubbleCursor++ % bubbles.length];
        bubble.active = true;
        bubble.age = 0;
        bubble.life = 0.8 + Math.random() * 0.9;
        bubble.mesh.position.set((Math.random() - 0.5) * 0.62, OBJECT_Y + form.top - Math.random() * form.height, (Math.random() - 0.5) * 0.52);
        bubble.velocity.set((Math.random() - 0.5) * 0.12, 0.22 + Math.random() * 0.28, (Math.random() - 0.5) * 0.12);
        bubble.mesh.visible = true;
        if (Math.random() < 0.22) audio.bubble();
      }
      audio.fizz(true);
    } else {
      audio.fizz(false);
    }
    bubbles.forEach((bubble) => {
      if (!bubble.active) return;
      bubble.age += dt;
      bubble.velocity.y += 0.12 * dt;
      bubble.mesh.position.addScaledVector(bubble.velocity, dt);
      const fade = Math.max(0, 1 - bubble.age / bubble.life);
      bubble.mesh.material.opacity = 0.68 * fade;
      bubble.mesh.scale.setScalar(0.45 + fade * 0.6);
      if (bubble.age >= bubble.life || bubble.mesh.position.y > 1.5) { bubble.active = false; bubble.mesh.visible = false; }
    });

    const orbitSway = pointer ? 0 : Math.sin(absolute * 0.14) * 0.012;
    if (!reducedMotion) {
      orbit += orbitSway * dt;
      look();
    } else {
      look();
    }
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
} catch (error) {
  console.error(error);
  sceneError.hidden = false;
}
