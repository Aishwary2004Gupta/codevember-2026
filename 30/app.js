import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const canvas = document.querySelector('#scene');
const sceneError = document.querySelector('#scene-error');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const previewMode = new URLSearchParams(location.search).has('preview');
document.body.classList.toggle('preview', previewMode);

const OBJECT_Y = -0.04;
const WATER_TOP = 1.25;
const CYCLE_DURATION = 10.4;
const REVEAL_DURATION = 0.68;
const DROP_START = 0.92;
const DROP_DURATION = 1.08;
const DISSOLVE_START = DROP_START + DROP_DURATION;
const DISSOLVE_DURATION = 7.45;
const SHARD_COUNT = 920;
const FORM_DEFS = [
  { name: 'SKULL', material: 'OPAL · CHROME', asset: 'skull.obj', color: 0xdce6ed, roughness: 0.11, metalness: 0.54, clearcoat: 1 },
  { name: 'DONUT', material: 'GLAZED · IRIDESCENT', type: 'donut', color: 0xc6a5ff, roughness: 0.14, metalness: 0.62, clearcoat: 1 },
  { name: 'ASTRONAUT', material: 'BLUE TITANIUM', asset: 'astronaut.obj', color: 0x83d4e8, roughness: 0.13, metalness: 0.76, clearcoat: 1 },
  { name: 'HAND', material: 'ROSE QUARTZ · GLASS', asset: 'hand.obj', color: 0xe5a9c5, roughness: 0.12, metalness: 0.54, clearcoat: 1 },
  { name: 'DUCK', material: 'PEARL · CHROME', asset: 'duck.obj', color: 0xf2b9a4, roughness: 0.16, metalness: 0.61, clearcoat: 1 },
  { name: 'TEAPOT', material: 'ROSE · GLAZED CERAMIC', asset: 'teapot.obj', color: 0xe9a58f, roughness: 0.13, metalness: 0.35, clearcoat: 1 },
  { name: 'SUZANNE', material: 'BLUE · PRISMATIC', asset: 'suzanne.obj', color: 0x99bafa, roughness: 0.12, metalness: 0.58, clearcoat: 1 }
];

class DissolveAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = false;
    this.waterGain = null;
    this.fizzGain = null;
    this.noise = null;
    this.waterActive = false;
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
    this.fizzGain = this.makeNoiseLoop('highpass', 1750, 0.0001);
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
    this.waterGain.gain.setTargetAtTime(this.enabled && this.waterActive ? 0.035 : 0.0001, this.context.currentTime, 0.14);
    this.fizzGain.gain.setTargetAtTime(this.enabled && this.fizzActive ? 0.095 : 0.0001, this.context.currentTime, 0.06);
    return this.enabled;
  }
  fizz(active) {
    this.fizzActive = active;
    if (!this.enabled || !this.context) return;
    this.fizzGain.gain.setTargetAtTime(active ? 0.095 : 0.0001, this.context.currentTime, active ? 0.08 : 0.025);
  }
  water(active) {
    if (active === this.waterActive) return;
    this.waterActive = active;
    if (!this.enabled || !this.context) return;
    this.waterGain.gain.setTargetAtTime(active ? 0.035 : 0.0001, this.context.currentTime, active ? 0.08 : 0.18);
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
    oscillator.frequency.exponentialRampToValueAtTime(260 + Math.random() * 160, now + 0.07);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.018, now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.12);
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
  const scale = Math.min(1.58 / originalHeight, 1.58 / originalWidth);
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
    sheen: form.name === 'SKULL' || form.name === 'HAND' ? 0.22 : 0.12,
    sheenColor: new THREE.Color(form.color).lerp(new THREE.Color(0xffffff), 0.48),
    envMapIntensity: 1.8,
    iridescence: ['DONUT', 'SKULL', 'SUZANNE'].includes(form.name) ? 0.55 : 0.16,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [180, 520],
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
        diffuseColor.rgb *= 1.0 - wetEdge * 0.12;
        float edgeLine = smoothstep(0.0, 0.007, erosionEdge) * (1.0 - smoothstep(0.007, 0.034, erosionEdge));
        totalEmissiveRadiance += vec3(0.38, 0.95, 1.0) * (edgeLine * 0.85 + wetEdge * 0.06);`);
    material.userData.shader = shader;
  };
  material.customProgramCacheKey = () => 'day30-surface-erosion-v2';
  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depthMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uErodeFront = uniforms.front;
    shader.uniforms.uErodeTop = uniforms.top;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vErodeWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvErodeWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vErodeWorld;\nuniform float uErodeFront;\nuniform float uErodeTop;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float shadowNoise = sin(vErodeWorld.x * 11.4 + sin(vErodeWorld.y * 10.2 + vErodeWorld.z * 13.7)) * 0.018
          + sin(vErodeWorld.x * 26.3 + vErodeWorld.z * 19.1 + vErodeWorld.y * 7.5) * 0.008;
        float shadowField = length(vErodeWorld.xz) * 0.76 + max(0.0, uErodeTop - vErodeWorld.y) * 0.44 + shadowNoise;
        if (shadowField < uErodeFront) discard;`);
  };
  depthMaterial.customProgramCacheKey = () => 'day30-surface-erosion-shadow-v1';
  return { material, depthMaterial, uniforms };
}

async function loadForm(form) {
  let geometry;
  if (form.type === 'donut') geometry = makeDonut();
  else if (form.type === 'rock') geometry = makeRock();
  else {
    let response = await fetch(new URL(`./assets/${form.asset}`, import.meta.url)).catch(() => null);
    if (!response || !response.ok) response = await fetch(new URL(`./${form.asset}`, import.meta.url));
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
  const { material, depthMaterial, uniforms } = createErosionMaterial(form, top, span);
  const model = new THREE.Mesh(geometry, material);
  model.customDepthMaterial = depthMaterial;
  model.castShadow = true;
  model.receiveShadow = true;
  model.position.y = OBJECT_Y;
  model.visible = false;
  const samples = sampleSurface(geometry, top);
  return { ...form, geometry, model, top, height, width, span, uniforms, samples, sampleCursor: 0 };
}

function createBackdrop(scene) {
  const uniforms = {
    wallLowColor: { value: new THREE.Color(0xb3aa9d) },
    wallHighColor: { value: new THREE.Color(0xf4f1e9) },
    wallGlowColor: { value: new THREE.Color(0x786a56) }
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 wallLowColor;
      uniform vec3 wallHighColor;
      uniform vec3 wallGlowColor;
      void main(){
        float h=vUv.y;
        vec3 color=mix(wallLowColor,wallHighColor,smoothstep(0.0,0.92,h));
        float glow=exp(-length((vUv-vec2(.51,.58))*vec2(2.0,1.25))*3.0);
        float veil=sin(vUv.y*5.0+vUv.x*2.0)*0.008;
        color+=wallGlowColor*glow*.34;
        color+=veil;
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), material);
  wall.position.set(0, 1.5, -4.2);
  wall.renderOrder = -10;
  scene.add(wall);

  const shadowMaterial = new THREE.ShadowMaterial({ color: 0x392f27, opacity: 0.46 });
  const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), shadowMaterial);
  shadowCatcher.position.set(0, 1.5, -4.16);
  shadowCatcher.receiveShadow = true;
  shadowCatcher.renderOrder = -9;
  scene.add(shadowCatcher);

  const stripMaterial = new THREE.MeshBasicMaterial({ color: 0xffedcf, toneMapped: false });
  const stripGeometry = new THREE.BoxGeometry(0.018, 4.85, 0.025);
  [-2.76, 3.36].forEach((x) => {
    const strip = new THREE.Mesh(stripGeometry, stripMaterial);
    strip.position.set(x, 1.35, -3.99);
    scene.add(strip);
  });
  return { uniforms, shadowMaterial, stripMaterial };
}

function createGround(scene) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.MeshPhysicalMaterial({ color: 0xe0d8ca, roughness: 0.34, metalness: 0.08, clearcoat: 0.28, clearcoatRoughness: 0.32 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.16;
  ground.receiveShadow = false;
  scene.add(ground);
  const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xa99f90, transparent: true, opacity: 0.24 });
  [-2.25, 2.25].forEach((x) => {
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.003, 9), lineMaterial);
    inlay.position.set(x, -1.155, -1.2);
    scene.add(inlay);
  });
  return { material: ground.material, lineMaterial };
}

function createWaterDrop(scene) {
  const dropProfile = new THREE.CatmullRomCurve3([
    [0, -0.34], [0.1, -0.33], [0.2, -0.28], [0.27, -0.18], [0.31, -0.04],
    [0.3, 0.09], [0.25, 0.22], [0.18, 0.33], [0.1, 0.41], [0.035, 0.46], [0, 0.47]
  ].map(([radius, y]) => new THREE.Vector3(radius, y, 0))).getPoints(48).map((point) => new THREE.Vector2(point.x, point.y - 0.065));
  const dropGeometry = new THREE.LatheGeometry(dropProfile, 96);
  dropGeometry.computeVertexNormals();
  const dropMaterial = new THREE.MeshPhysicalMaterial({ color: 0xf8fcff, roughness: 0.006, metalness: 0, transmission: 0.98, thickness: 0.62, ior: 1.333, attenuationColor: 0xc6e8f4, attenuationDistance: 1.55, clearcoat: 1, clearcoatRoughness: 0.006, envMapIntensity: 2.7 });
  const drop = new THREE.Group();
  const dropCore = new THREE.Mesh(dropGeometry, dropMaterial);
  dropCore.renderOrder = 8;
  dropCore.castShadow = true;
  const dropEdgeUniforms = {
    rimTint: { value: new THREE.Color(0x618d9e) },
    rimHighlight: { value: new THREE.Color(0xffffff) }
  };
  const dropEdgeMaterial = new THREE.ShaderMaterial({
    uniforms: dropEdgeUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    toneMapped: false,
    vertexShader: `varying vec3 vDropNormal; varying vec3 vDropView; void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);vDropNormal=normalize(normalMatrix*normal);vDropView=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec3 vDropNormal; varying vec3 vDropView; uniform vec3 rimTint; uniform vec3 rimHighlight; void main(){float fresnel=pow(1.0-max(dot(normalize(vDropNormal),normalize(vDropView)),0.0),2.15);vec3 color=mix(rimTint,rimHighlight,fresnel);float alpha=.045+fresnel*.42;gl_FragColor=vec4(color,alpha);}`
  });
  const dropEdge = new THREE.Mesh(dropGeometry, dropEdgeMaterial);
  dropEdge.scale.setScalar(1.018);
  dropEdge.renderOrder = 9;
  drop.add(dropCore, dropEdge);
  drop.visible = false;
  scene.add(drop);
  const setDarkMode = (dark) => {
    dropMaterial.color.setHex(dark ? 0x54b9ed : 0xf8fcff);
    dropMaterial.attenuationColor.setHex(dark ? 0x5bc5f6 : 0xc6e8f4);
    dropEdgeUniforms.rimTint.value.setHex(dark ? 0x2388c5 : 0x618d9e);
    dropEdgeUniforms.rimHighlight.value.setHex(dark ? 0x9bdfff : 0xffffff);
  };

  const splashGeometry = new THREE.SphereGeometry(0.027, 14, 12);
  const splashMaterial = new THREE.MeshPhysicalMaterial({ color: 0xd8f3ff, roughness: 0.018, transmission: 0.82, thickness: 0.16, ior: 1.33, clearcoat: 1, transparent: true, opacity: 0.9, depthWrite: false });
  const splashDrops = Array.from({ length: 42 }, () => {
    const mesh = new THREE.Mesh(splashGeometry, splashMaterial);
    mesh.visible = false;
    mesh.renderOrder = 7;
    scene.add(mesh);
    return { mesh, active: false, age: 0, life: 0.9, velocity: new THREE.Vector3() };
  });
  const ripples = Array.from({ length: 3 }, (_, index) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.007, 8, 64), new THREE.MeshBasicMaterial({ color: 0xc8edff, transparent: true, opacity: 0, depthWrite: false }));
    mesh.rotation.x = Math.PI / 2;
    mesh.renderOrder = 6;
    mesh.userData.delay = index * 0.16;
    scene.add(mesh);
    return mesh;
  });
  const splashCrown = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.026, 12, 88),
    new THREE.MeshPhysicalMaterial({ color: 0xbce7f3, roughness: 0.035, metalness: 0.02, transmission: 0.48, thickness: 0.18, ior: 1.333, clearcoat: 1, transparent: true, opacity: 0, depthWrite: false })
  );
  splashCrown.rotation.x = Math.PI / 2;
  splashCrown.renderOrder = 7;
  scene.add(splashCrown);
  let lastPhase = -1;
  let impactY = 0;
  let impactTime = -10;
  const update = (form, time, dt, audio) => {
    const dissolve = THREE.MathUtils.clamp((time - DISSOLVE_START) / DISSOLVE_DURATION, 0, 1);
    impactY = OBJECT_Y + form.top + 0.035;
    const dropActive = time >= DROP_START && time < DISSOLVE_START;
    drop.visible = dropActive;
    if (dropActive) {
      const fall = THREE.MathUtils.clamp((time - DROP_START) / DROP_DURATION, 0, 1);
      const travel = fall * fall * (0.3 + 0.7 * fall);
      drop.position.set(0, THREE.MathUtils.lerp(WATER_TOP, impactY + 0.12, travel), 0);
      const impactSquash = THREE.MathUtils.smoothstep(travel, 0.86, 1);
      const width = 0.88 + travel * 0.08 + impactSquash * 0.18;
      drop.scale.set(width * (1 - fall * 0.05), 0.96 + fall * 0.1 - impactSquash * 0.2, width * (1 - fall * 0.05));
      drop.rotation.set(Math.sin(time * 6.1) * 0.025, 0, Math.sin(time * 8.3) * 0.035);
    } else {
      drop.scale.setScalar(0.001);
    }
    audio.water(dropActive);

    if (lastPhase >= 0 && time < lastPhase) {
      splashDrops.forEach((item) => { item.active = false; item.mesh.visible = false; });
      splashCrown.material.opacity = 0;
      splashCrown.visible = false;
      ripples.forEach((ring) => { ring.visible = false; ring.material.opacity = 0; });
      impactTime = -10;
    }
    if (time >= DISSOLVE_START && lastPhase < DISSOLVE_START) {
      impactTime = time;
      for (const item of splashDrops) {
        const angle = Math.random() * Math.PI * 2;
        const radialSpeed = 0.28 + Math.random() * 1.05;
        item.active = true;
        item.age = 0;
        item.life = 0.52 + Math.random() * 0.58;
        item.mesh.position.set(Math.cos(angle) * (0.05 + Math.random() * 0.1), impactY + (Math.random() - 0.5) * 0.06, Math.sin(angle) * (0.05 + Math.random() * 0.1));
        item.velocity.set(Math.cos(angle) * radialSpeed, 0.3 + Math.random() * 1.22, Math.sin(angle) * radialSpeed);
        item.mesh.scale.set(0.55 + Math.random() * 0.4, 0.95 + Math.random() * 0.8, 0.55 + Math.random() * 0.4);
        item.mesh.visible = true;
      }
      splashCrown.position.set(0, impactY + 0.035, 0);
      splashCrown.scale.setScalar(0.46);
      splashCrown.material.opacity = 0.72;
      splashCrown.visible = true;
      audio.splash();
    }
    lastPhase = time;

    const sinceImpact = time - impactTime;
    const crownAge = sinceImpact;
    if (crownAge >= 0 && crownAge < 0.48) {
      const p = crownAge / 0.48;
      splashCrown.visible = true;
      splashCrown.scale.setScalar(0.46 + p * 1.6);
      splashCrown.position.y = impactY + 0.035 + Math.sin(p * Math.PI) * 0.035;
      splashCrown.material.opacity = (1 - p) * 0.72;
    } else {
      splashCrown.visible = false;
      splashCrown.material.opacity = 0;
    }
    ripples.forEach((ring) => {
      const age = sinceImpact - ring.userData.delay;
      const active = age >= 0 && age < 0.72;
      ring.visible = active;
      if (active) {
        const p = age / 0.72;
        ring.position.set(0, impactY - 0.035 + ring.userData.delay * 0.008, 0);
        ring.scale.setScalar(0.35 + p * 3.8);
        ring.material.opacity = (1 - p) * 0.52;
      }
    });
    splashDrops.forEach((item) => {
      if (!item.active) return;
      item.age += dt;
      item.velocity.y -= 1.85 * dt;
      item.mesh.position.addScaledVector(item.velocity, dt);
      const fade = Math.max(0, 1 - item.age / item.life);
      const dropletStretch = Math.max(0.55, 1 - item.age * 0.2);
      item.mesh.scale.set(dropletStretch * fade, (1.15 - Math.min(item.age, 0.5) * 0.55) * fade, dropletStretch * fade);
      item.mesh.material.opacity = 0.9 * fade;
      if (item.age >= item.life) { item.active = false; item.mesh.visible = false; }
    });
    const appearing = time < REVEAL_DURATION;
    const easedDissolve = dissolve * 0.55 + dissolve * dissolve * (3 - 2 * dissolve) * 0.45;
    const front = appearing ? form.span * (1 - THREE.MathUtils.smoothstep(time, 0, REVEAL_DURATION)) : easedDissolve * form.span;
    return { dissolve, front, impactY, dropActive, impacted: time >= DISSOLVE_START };
  };
  return { update, setDarkMode };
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
  const items = Array.from({ length: count }, () => ({ active: false, age: 0, life: 0.9, position: new THREE.Vector3(), velocity: new THREE.Vector3(), rotation: new THREE.Quaternion(), axis: new THREE.Vector3(), size: 0.5 }));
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
      item.life = 0.58 + Math.random() * 0.46;
      item.position.copy(sample.point).applyMatrix4(model.matrixWorld);
      const radial = new THREE.Vector3(item.position.x, 0, item.position.z).normalize();
      item.velocity.set(radial.x * (0.12 + Math.random() * 0.28), -0.22 - Math.random() * 0.45, radial.z * (0.12 + Math.random() * 0.28));
      item.velocity.x += (Math.random() - 0.5) * 0.3;
      item.velocity.z += (Math.random() - 0.5) * 0.3;
      item.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      item.size = 0.48 + Math.random() * 1.2;
      color.set(form.color).lerp(new THREE.Color(0x786d69), 0.24 + Math.random() * 0.3);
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
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const bg = new THREE.Color('#eee9df');
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, 14, 34);
  const backdrop = createBackdrop(scene);

  const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 70);
  const focus = new THREE.Vector3(0, 0.04, 0);
  let distance = 5.15;
  let orbit = 0.13;
  let elevation = 0.2;
  let smoothOrbit = orbit, smoothElevation = elevation, smoothDistance = distance;
  const look = () => {
    const horizontal = Math.cos(smoothElevation) * smoothDistance;
    camera.position.set(focus.x + Math.sin(smoothOrbit) * horizontal, focus.y + Math.sin(smoothElevation) * smoothDistance, focus.z + Math.cos(smoothOrbit) * horizontal);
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
  const hemisphere = new THREE.HemisphereLight(0xfff8eb, 0x847968, 1.5);
  scene.add(hemisphere);
  const key = new THREE.DirectionalLight(0xfff4e4, 3.8);
  key.position.set(-3.5, 7, 4.6);
  scene.add(key);
  const wallKey = new THREE.DirectionalLight(0xffead9, 1.8);
  wallKey.position.set(-2.1, 0.72, 4.2);
  wallKey.castShadow = true;
  wallKey.shadow.mapSize.set(2048, 2048);
  wallKey.shadow.camera.left = -5.2;
  wallKey.shadow.camera.right = 5.2;
  wallKey.shadow.camera.top = 5.8;
  wallKey.shadow.camera.bottom = -4.8;
  wallKey.shadow.bias = -0.00015;
  wallKey.shadow.normalBias = 0.03;
  wallKey.shadow.radius = 3.5;
  scene.add(wallKey);
  const rim = new THREE.DirectionalLight(0xffd5ad, 3.4);
  rim.position.set(4, 3.4, -4.5);
  scene.add(rim);
  const violetFill = new THREE.PointLight(0xf2d9d3, 1.3, 8, 2);
  violetFill.position.set(-2.8, 1.1, 3.8);
  scene.add(violetFill);
  const edgeFill = new THREE.PointLight(0xd5e4f2, 1.15, 8, 2);
  edgeFill.position.set(3.2, 0.5, 2.6);
  scene.add(edgeFill);
  const ground = createGround(scene);
  const dropSystem = createWaterDrop(scene);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.24, 0.6, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finishPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.2 }, uGrain: { value: 0.022 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVignette, uGrain; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        float v = smoothstep(0.9, 0.2, length((vUv - 0.5) * vec2(1.0, 0.86)));
        c.rgb *= mix(1.0 - uVignette, 1.0, v);
        c.rgb += (hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 91.0) - 0.5) * uGrain;
        gl_FragColor = c;
      }`
  });
  composer.addPass(finishPass);

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 256;
  const shadowCtx = shadowCanvas.getContext('2d');
  const shadowGradient = shadowCtx.createRadialGradient(128, 128, 0, 128, 128, 128);
  shadowGradient.addColorStop(0, 'rgba(0,0,0,1)');
  shadowGradient.addColorStop(0.45, 'rgba(0,0,0,0.45)');
  shadowGradient.addColorStop(1, 'rgba(0,0,0,0)');
  shadowCtx.fillStyle = shadowGradient;
  shadowCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 2.7),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, opacity: 0.3, color: 0x2a221b })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = -1.152;
  contactShadow.renderOrder = -5;
  scene.add(contactShadow);

  const themeToggle = document.querySelector('#theme-toggle');
  const themeLabel = document.querySelector('#theme-label');
  const palette = {
    light: {
      background: '#eee9df', wallLow: 0xb3aa9d, wallHigh: 0xf4f1e9, glow: 0x786a56,
      floor: 0xded7cc, inlay: 0xa99f90, shadow: 0x392f27, shadowOpacity: 0.46,
      hemi: 0xfff8eb, hemiGround: 0x847968, hemiIntensity: 1.5,
      key: 0xfff4e4, keyIntensity: 3.8, rim: 0xffd5ad, rimIntensity: 3.4,
      wallKey: 0xffead9, wallKeyIntensity: 1.8,
      violet: 0xf2d9d3, violetIntensity: 1.3, edge: 0xd5e4f2, edgeIntensity: 1.15,
      strip: 0xffedcf
    },
    dark: {
      background: '#050505', wallLow: 0x080808, wallHigh: 0x151515, glow: 0x38312d,
      floor: 0x101010, inlay: 0x303030, shadow: 0x000000, shadowOpacity: 0.52,
      hemi: 0xd2d0cd, hemiGround: 0x181818, hemiIntensity: 1.28,
      key: 0xe8e4df, keyIntensity: 4.1, rim: 0xd8c7bb, rimIntensity: 3.6,
      wallKey: 0xd6ccc4, wallKeyIntensity: 1.95,
      violet: 0xc4b7b0, violetIntensity: 1.75, edge: 0xc5d1d4, edgeIntensity: 1.45,
      strip: 0xe7caa4
    }
  };
  const setTheme = (dark) => {
    const colors = dark ? palette.dark : palette.light;
    document.body.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    dropSystem.setDarkMode(dark);
    scene.background.set(colors.background);
    scene.fog.color.set(colors.background);
    backdrop.uniforms.wallLowColor.value.setHex(colors.wallLow);
    backdrop.uniforms.wallHighColor.value.setHex(colors.wallHigh);
    backdrop.uniforms.wallGlowColor.value.setHex(colors.glow);
    backdrop.shadowMaterial.color.setHex(colors.shadow);
    backdrop.shadowMaterial.opacity = colors.shadowOpacity;
    backdrop.stripMaterial.color.setHex(colors.strip);
    ground.material.color.setHex(colors.floor);
    ground.lineMaterial.color.setHex(colors.inlay);
    hemisphere.color.setHex(colors.hemi);
    hemisphere.groundColor.setHex(colors.hemiGround);
    hemisphere.intensity = colors.hemiIntensity;
    key.color.setHex(colors.key);
    key.intensity = colors.keyIntensity;
    wallKey.color.setHex(colors.wallKey);
    wallKey.intensity = colors.wallKeyIntensity;
    rim.color.setHex(colors.rim);
    rim.intensity = colors.rimIntensity;
    violetFill.color.setHex(colors.violet);
    violetFill.intensity = colors.violetIntensity;
    edgeFill.color.setHex(colors.edge);
    edgeFill.intensity = colors.edgeIntensity;
    bloom.strength = dark ? 0.5 : 0.24;
    bloom.threshold = dark ? 0.82 : 1.0;
    finishPass.uniforms.uVignette.value = dark ? 0.3 : 0.2;
    themeToggle.setAttribute('aria-pressed', String(dark));
    themeToggle.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    themeLabel.textContent = dark ? 'LIGHT MODE' : 'DARK MODE';
  };
  let darkMode = false;
  try { darkMode = localStorage.getItem('dissolve-theme') === 'dark'; } catch { /* Storage may be disabled. */ }
  themeToggle.addEventListener('click', () => {
    darkMode = !darkMode;
    setTheme(darkMode);
    try { localStorage.setItem('dissolve-theme', darkMode ? 'dark' : 'light'); } catch { /* Storage may be disabled. */ }
  });
  setTheme(darkMode);

  const forms = await Promise.all(FORM_DEFS.map(loadForm));
  const fragments = forms.map((form) => createFragmentField(scene, form));
  const activeObject = new THREE.Group();
  activeObject.position.set(0, OBJECT_Y, 0);
  scene.add(activeObject);
  forms.forEach((form) => {
    form.model.position.y = 0;
    activeObject.add(form.model);
  });
  const audio = new DissolveAudio();
  const soundButton = document.querySelector('#sound-toggle');
  const soundLabel = document.querySelector('#sound-label');
  soundButton.addEventListener('click', async () => {
    const enabled = await audio.toggle();
    soundButton.setAttribute('aria-pressed', String(enabled));
    soundButton.setAttribute('aria-label', enabled ? 'Turn sound off' : 'Turn sound on');
    soundLabel.textContent = enabled ? 'SOUND ON' : 'SOUND OFF';
  });

  const batchNumber = document.querySelector('#form-number');
  const formLabel = document.querySelector('#form-name');
  const materialLabel = document.querySelector('#form-material');
  const momentLabel = document.querySelector('#moment-label');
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
    distance = THREE.MathUtils.clamp(distance + THREE.MathUtils.clamp(event.deltaY, -120, 120) * 0.004, 3.7, 8.4);
  }, { passive: false });
  canvas.style.cursor = 'grab';

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = innerWidth < 700 ? 39 : 34;
    camera.updateProjectionMatrix();
    const ratio = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 2);
    renderer.setPixelRatio(ratio);
    composer.setPixelRatio(ratio);
    composer.setSize(innerWidth, innerHeight);
    look();
  };
  addEventListener('resize', resize);
  resize();
  const clock = new THREE.Clock();
  let previousTime = 0;
  let lastBubble = 0;
  let currentLap = -1;
  let clearedLap = -1;
  const bubbleGeometry = new THREE.SphereGeometry(0.025, 12, 10);
  const bubbles = Array.from({ length: 44 }, () => {
    const bubble = new THREE.Mesh(bubbleGeometry, new THREE.MeshPhysicalMaterial({ color: 0x9dd5e3, roughness: 0.035, transmission: 0.72, thickness: 0.12, ior: 1.33, clearcoat: 1, transparent: true, opacity: 0.76, depthWrite: false }));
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
      fragments.forEach((fragment, formIndex) => { if (formIndex !== index) fragment.reset(); });
      bubbles.forEach((bubble) => { bubble.active = false; bubble.mesh.visible = false; });
      selectForm(index);
      lastBubble = phase;
    }
    const form = forms[index];
    const fragmentSystem = fragments[index];
    form.uniforms.top.value = OBJECT_Y + form.top;
    activeObject.rotation.y = phase * 0.16;
    activeObject.rotation.x = Math.sin(absolute * 0.31) * 0.018;
    activeObject.rotation.z = Math.sin(absolute * 0.24 + index) * 0.012;
    activeObject.updateMatrixWorld(true);

    const activity = dropSystem.update(form, phase, dt, audio);
    form.uniforms.front.value = activity.front;
    if (momentLabel) {
      if (phase < DROP_START) momentLabel.textContent = phase < REVEAL_DURATION ? 'FORMING IN THE AIR' : 'WAITING FOR A DROP';
      else if (phase < DISSOLVE_START) momentLabel.textContent = 'A DROP IS FALLING';
      else if (activity.dissolve < 0.94) momentLabel.textContent = 'WATER / SURFACE REACTION';
      else momentLabel.textContent = 'NEXT FORM APPROACHING';
    }
    if (phase >= DISSOLVE_START && phase < DISSOLVE_START + DISSOLVE_DURATION) {
      fragmentCursor = fragmentSystem.update(activeObject, fragmentCursor, activity.front, dt);
      audio.fizz(true);
      const dissolveEnd = DISSOLVE_START + DISSOLVE_DURATION;
      if (phase - lastBubble > 0.2 && phase < dissolveEnd - 0.14) {
        lastBubble = phase;
        const bubble = bubbles[bubbleCursor++ % bubbles.length];
        bubble.active = true;
        bubble.age = 0;
        bubble.life = 0.8 + Math.random() * 0.9;
        bubble.mesh.position.set((Math.random() - 0.5) * 0.62, OBJECT_Y + form.top - Math.random() * form.height, (Math.random() - 0.5) * 0.52);
        bubble.velocity.set((Math.random() - 0.5) * 0.12, 0.22 + Math.random() * 0.28, (Math.random() - 0.5) * 0.12);
        bubble.mesh.visible = true;
        audio.bubble();
      }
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

    if (phase >= DISSOLVE_START + DISSOLVE_DURATION && clearedLap !== lap) {
      clearedLap = lap;
      fragmentCursor = fragmentSystem.reset();
      bubbles.forEach((bubble) => { bubble.active = false; bubble.mesh.visible = false; });
    }

    const orbitSway = pointer ? 0 : Math.sin(absolute * 0.14) * 0.012;
    if (!reducedMotion) orbit += orbitSway * dt;
    const follow = 1 - Math.exp(-dt * 7);
    smoothOrbit += (orbit - smoothOrbit) * follow;
    smoothElevation += (elevation - smoothElevation) * follow;
    smoothDistance += (distance - smoothDistance) * (1 - Math.exp(-dt * 5));
    look();
    const dissolveEase = THREE.MathUtils.smoothstep(activity.dissolve, 0, 1);
    contactShadow.material.opacity = (darkMode ? 0.55 : 0.34) * (1 - dissolveEase * 0.75) * THREE.MathUtils.smoothstep(phase, 0, REVEAL_DURATION);
    contactShadow.scale.setScalar(1 + dissolveEase * 0.35);
    finishPass.uniforms.uTime.value = absolute;
    composer.render();
    requestAnimationFrame(animate);
  };
  animate();
  addEventListener('pagehide', () => {
    audio.dispose();
    renderer.dispose();
    scene.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material && !Array.isArray(object.material)) object.material.dispose();
      if (object.customDepthMaterial) object.customDepthMaterial.dispose();
    });
  }, { once: true });
}

try {
  await start();
} catch (error) {
  console.error(error);
  sceneError.hidden = false;
}