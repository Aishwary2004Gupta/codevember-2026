import * as THREE from 'three';

const canvas = document.querySelector('#scene');
const error = document.querySelector('#scene-error');
const previewMode = new URLSearchParams(location.search).has('preview');
document.body.classList.toggle('preview', previewMode);

try {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const sky = new THREE.Color('#d9d7cf');
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 23, 43);
  const camera = new THREE.PerspectiveCamera(37, innerWidth / innerHeight, 0.1, 90);
  const target = new THREE.Vector3(0, 0.1, 0);
  let orbit = 0.56;
  let tilt = 0.76;
  let distance = 24;

  scene.add(new THREE.HemisphereLight(0xf7f1e5, 0x687269, 2.15));
  const sun = new THREE.DirectionalLight(0xffeed7, 3.25);
  sun.position.set(-8, 16, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -10;
  sun.shadow.camera.right = 10;
  sun.shadow.camera.top = 10;
  sun.shadow.camera.bottom = -10;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.035;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xd9e1dc, 1.1);
  fill.position.set(7, 8, -9);
  scene.add(fill);

  const rand = (() => { let s = 13013; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const size = 17;
  const cellSize = 0.56;
  const span = size * cellSize;
  const startX = -span / 2 + cellSize / 2;
  const startZ = -span / 2 + cellSize / 2;
  const wallHeight = 0.92;
  const baseY = 0.065;
  const cells = Array.from({ length: size * size }, () => ({ seen: false, walls: [true, true, true, true] }));
  const dirs = [
    { dx: 0, dz: -1, wall: 0, opposite: 2 },
    { dx: 1, dz: 0, wall: 1, opposite: 3 },
    { dx: 0, dz: 1, wall: 2, opposite: 0 },
    { dx: -1, dz: 0, wall: 3, opposite: 1 }
  ];
  const id = (x, z) => z * size + x;
  const stack = [[0, 0]];
  cells[0].seen = true;
  while (stack.length) {
    const [x, z] = stack[stack.length - 1];
    const options = dirs.map((dir, i) => ({ dir, i, x: x + dir.dx, z: z + dir.dz })).filter((next) => next.x >= 0 && next.z >= 0 && next.x < size && next.z < size && !cells[id(next.x, next.z)].seen);
    if (!options.length) { stack.pop(); continue; }
    const next = options[Math.floor(rand() * options.length)];
    cells[id(x, z)].walls[next.dir.wall] = false;
    cells[id(next.x, next.z)].walls[next.dir.opposite] = false;
    cells[id(next.x, next.z)].seen = true;
    stack.push([next.x, next.z]);
  }
  cells[0].walls[0] = false;
  cells[id(size - 1, size - 1)].walls[2] = false;

  const plinthMaterial = new THREE.MeshStandardMaterial({ color: 0x505951, roughness: 0.55, metalness: 0.13 });
  const insetMaterial = new THREE.MeshStandardMaterial({ color: 0xc8c4b8, roughness: 0.8 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(span + 1.15, 0.42, span + 1.15), plinthMaterial);
  base.position.y = -0.22;
  base.castShadow = true;
  base.receiveShadow = true;
  scene.add(base);
  const inset = new THREE.Mesh(new THREE.BoxGeometry(span + 1.02, 0.045, span + 1.02), insetMaterial);
  inset.position.y = -0.005;
  inset.receiveShadow = true;
  scene.add(inset);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xd9d7cf, roughness: 0.98 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.45;
  ground.receiveShadow = true;
  scene.add(ground);

  const tileGeo = new THREE.BoxGeometry(cellSize - 0.018, 0.085, cellSize - 0.018);
  const tileMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.015 });
  const tiles = new THREE.InstancedMesh(tileGeo, tileMat, size * size);
  const dummy = new THREE.Object3D();
  const shade = new THREE.Color();
  let tileIndex = 0;
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    dummy.position.set(startX + x * cellSize, 0.0225, startZ + z * cellSize);
    dummy.updateMatrix();
    tiles.setMatrixAt(tileIndex, dummy.matrix);
    shade.setHSL(0.105 + rand() * 0.018, 0.09 + rand() * 0.04, 0.66 + rand() * 0.075);
    tiles.setColorAt(tileIndex++, shade);
  }
  tiles.castShadow = false;
  tiles.receiveShadow = true;
  scene.add(tiles);

  const horizontal = [];
  const vertical = [];
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const cell = cells[id(x, z)];
    const wx = startX + x * cellSize;
    const wz = startZ + z * cellSize;
    if (cell.walls[0]) horizontal.push([wx, wz - cellSize / 2]);
    if (cell.walls[3]) vertical.push([wx - cellSize / 2, wz]);
    if (x === size - 1 && cell.walls[1]) vertical.push([wx + cellSize / 2, wz]);
    if (z === size - 1 && cell.walls[2]) horizontal.push([wx, wz + cellSize / 2]);
  }
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.035 });
  const mossMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const createWallRun = (positions, isHorizontal) => {
    const geo = new THREE.BoxGeometry(isHorizontal ? cellSize + 0.012 : 0.13, wallHeight, isHorizontal ? 0.13 : cellSize + 0.012);
    const capGeo = new THREE.BoxGeometry(isHorizontal ? cellSize + 0.012 : 0.15, 0.045, isHorizontal ? 0.15 : cellSize + 0.012);
    const mesh = new THREE.InstancedMesh(geo, wallMat, positions.length);
    const caps = new THREE.InstancedMesh(capGeo, mossMat, positions.length);
    positions.forEach(([x, z], index) => {
      dummy.position.set(x, baseY + wallHeight / 2, z);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      const tone = 0.66 + rand() * 0.075;
      shade.setHSL(0.095 + rand() * 0.024, 0.1, tone);
      mesh.setColorAt(index, shade);
      dummy.position.y = baseY + wallHeight + 0.0225;
      dummy.updateMatrix();
      caps.setMatrixAt(index, dummy.matrix);
      shade.setHSL(0.25 + rand() * 0.025, 0.14 + rand() * 0.08, 0.47 + rand() * 0.14);
      caps.setColorAt(index, shade);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    caps.castShadow = true;
    caps.receiveShadow = true;
    scene.add(mesh, caps);
  };
  createWallRun(horizontal, true);
  createWallRun(vertical, false);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x9b7652, roughness: 0.34, metalness: 0.68 });
  const trimY = 0.02;
  const edge = span / 2 + 0.38;
  const trims = [
    [span + 0.34, 0.022, 0.035, 0, trimY, -edge], [span + 0.34, 0.022, 0.035, 0, trimY, edge],
    [0.035, 0.022, span + 0.34, -edge, trimY, 0], [0.035, 0.022, span + 0.34, edge, trimY, 0]
  ];
  trims.forEach(([w, h, d, x, y, z]) => {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
    trim.position.set(x, y, z);
    trim.castShadow = true;
    scene.add(trim);
  });

  const route = [];
  const visited = new Set();
  const queue = [[0, 0]];
  const previous = new Map([[id(0, 0), null]]);
  while (queue.length) {
    const [x, z] = queue.shift();
    const here = id(x, z);
    if (x === size - 1 && z === size - 1) break;
    dirs.forEach((dir) => {
      const nx = x + dir.dx;
      const nz = z + dir.dz;
      if (nx < 0 || nz < 0 || nx >= size || nz >= size || cells[here].walls[dir.wall]) return;
      const nextId = id(nx, nz);
      if (previous.has(nextId)) return;
      previous.set(nextId, here);
      queue.push([nx, nz]);
    });
  }
  let cursor = id(size - 1, size - 1);
  while (cursor !== null) {
    route.push([cursor % size, Math.floor(cursor / size)]);
    cursor = previous.get(cursor);
  }
  route.reverse();
  const routePoints = route.map(([x, z]) => new THREE.Vector3(startX + x * cellSize, 0.118, startZ + z * cellSize));
  const trailGeometry = new THREE.BufferGeometry().setFromPoints(routePoints);
  const trail = new THREE.Line(trailGeometry, new THREE.LineBasicMaterial({ color: 0xd5894f, transparent: true, opacity: 0.58, depthWrite: false }));
  trail.frustumCulled = false;
  trail.visible = false;
  scene.add(trail);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffdb9c, emissive: 0xf09845, emissiveIntensity: 2.1, roughness: 0.22 }));
  bead.position.copy(routePoints[0]);
  bead.castShadow = true;
  scene.add(bead);
  const glow = new THREE.PointLight(0xe7a35d, 8, 2.2, 2);
  glow.position.copy(routePoints[0]);
  scene.add(glow);
  const marker = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 32), new THREE.MeshBasicMaterial({ color: 0xc27c4b, transparent: true, opacity: 0.82 }));
  marker.rotation.x = Math.PI / 2;
  marker.position.copy(routePoints[0]);
  marker.position.y = 0.12;
  scene.add(marker);
  const exitMark = marker.clone();
  exitMark.position.copy(routePoints[routePoints.length - 1]);
  exitMark.position.y = 0.12;
  exitMark.material = marker.material.clone();
  exitMark.material.color.setHex(0x809175);
  scene.add(exitMark);

  const updateCamera = (time = 0) => {
    const sway = previewMode ? 0 : Math.sin(time * 0.13) * 0.025;
    const theta = orbit + sway;
    const horizontal = Math.sin(tilt) * distance;
    camera.position.set(target.x + Math.sin(theta) * horizontal, target.y + Math.cos(tilt) * distance, target.z + Math.cos(theta) * horizontal);
    camera.lookAt(target);
  };
  updateCamera();

  const resize = () => {
    const width = innerWidth;
    const height = innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < 700 ? 43 : 37;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, width < 700 ? 1.35 : 1.7));
  };
  addEventListener('resize', resize);
  resize();

  let pointer = null;
  canvas.addEventListener('pointerdown', (event) => {
    pointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    orbit -= (event.clientX - pointer.x) * 0.006;
    tilt = THREE.MathUtils.clamp(tilt + (event.clientY - pointer.y) * 0.0045, 0.43, 1.18);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });
  const finishDrag = () => { pointer = null; };
  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    distance = THREE.MathUtils.clamp(distance + event.deltaY * 0.012, 16, 34);
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') orbit -= 0.12;
    if (event.key === 'ArrowRight') orbit += 0.12;
    if (event.key === 'ArrowUp') tilt = Math.max(0.43, tilt - 0.06);
    if (event.key === 'ArrowDown') tilt = Math.min(1.18, tilt + 0.06);
    if (event.key === '+' || event.key === '=') distance = Math.max(16, distance - 1.2);
    if (event.key === '-') distance = Math.min(34, distance + 1.2);
  });

  const clock = new THREE.Clock();
  const animate = () => {
    const time = clock.getElapsedTime();
    updateCamera(time);
    const lap = 21.5;
    const phase = time % (lap + 2) / lap;
    const progress = Math.min(phase, 1);
    const routePosition = progress * (routePoints.length - 1);
    const segment = Math.min(Math.floor(routePosition), routePoints.length - 2);
    bead.position.lerpVectors(routePoints[segment], routePoints[segment + 1], routePosition - segment);
    bead.position.y = 0.145 + Math.sin(time * 5.4) * 0.018;
    glow.position.copy(bead.position);
    glow.intensity = 6.5 + Math.sin(time * 4.2) * 1.2;
    marker.position.x = bead.position.x;
    marker.position.z = bead.position.z;
    marker.scale.setScalar(1 + (Math.sin(time * 4) + 1) * 0.12);
    trail.visible = time % (lap + 2) > 0.35;
    trailGeometry.setDrawRange(0, Math.min(routePoints.length, Math.floor(progress * (routePoints.length - 1)) + 1));
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  };
  animate();
  addEventListener('pagehide', () => { renderer.dispose(); trailGeometry.dispose(); }, { once: true });
} catch (cause) {
  console.error(cause);
  error.hidden = false;
}
