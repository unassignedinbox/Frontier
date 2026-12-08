// world.js — terrain, sea, sky, lighting and the static battlefield dressing.
import * as THREE from 'three';
import { terrainHeight, terrainNormal, groundColor, DRAWS, WORLD } from './terrain.js';
import * as MODELS from './models.js';

const GRID_X0 = -900, GRID_X1 = 900, GRID_Z0 = -620, GRID_Z1 = 780;
const CELL = 4.6;

// --- merge helper: bake many small geometries into one (position + normal only)
function mergeParts(parts) {
  let total = 0;
  const geos = parts.map(({ geo, matrix }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    g.deleteAttribute('uv');
    total += g.attributes.position.count;
    return g;
  });
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// collect {geo, matrix} from a built Group
function collect(group) {
  const parts = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (o.isMesh) {
      const matrix = o.matrixWorld.clone();
      parts.push({ geo: o.geometry, matrix, material: o.material });
    }
  });
  return parts;
}

function geometryFromGroup(group) {
  const parts = collect(group);
  return mergeParts(parts);
}

export function buildWorld(scene, tex, M) {
  // ------------------------------------------------------------ sky
  const skyGeo = new THREE.SphereGeometry(4200, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x2b5f92) },
      uMid: { value: new THREE.Color(0x7fa6c6) },
      uHorizon: { value: new THREE.Color(0xa8b8c4) },
      uSun: { value: new THREE.Vector3(-0.45, 0.55, -0.7).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uSun;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.15, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uTop, smoothstep(0.25, 0.95, h));
        // early morning haze over the water
        col = mix(col, vec3(0.78, 0.81, 0.82), pow(1.0 - clamp(h, 0.0, 1.0), 8.0) * 0.5);
        float sun = pow(max(dot(normalize(vDir), normalize(uSun)), 0.0), 260.0);
        col += vec3(1.0, 0.92, 0.78) * sun * 1.6;
        float glow = pow(max(dot(normalize(vDir), normalize(uSun)), 0.0), 8.0);
        col += vec3(1.0, 0.88, 0.70) * glow * 0.22;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  scene.fog = new THREE.Fog(0xbfcacb, 700, 2300);

  // ------------------------------------------------------------ lights
  const hemi = new THREE.HemisphereLight(0xa8c2da, 0x9c8358, 0.5);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe2bd, 2.15);
  sun.position.set(-400, 520, -540);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 120;
  sun.shadow.camera.far = 1400;
  const S = 150;
  sun.shadow.camera.left = -S;
  sun.shadow.camera.right = S;
  sun.shadow.camera.top = S;
  sun.shadow.camera.bottom = -S;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.08;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun);
  scene.add(sun.target);

  // cool bounce from the sea so armour is never a black silhouette
  const fill = new THREE.DirectionalLight(0xa9c6e0, 0.4);
  fill.position.set(120, 180, -600);
  scene.add(fill);

  // ------------------------------------------------------------ terrain mesh
  const nx = Math.round((GRID_X1 - GRID_X0) / CELL) + 1;
  const nz = Math.round((GRID_Z1 - GRID_Z0) / CELL) + 1;
  const verts = nx * nz;
  const pos = new Float32Array(verts * 3);
  const col = new Float32Array(verts * 3);
  const uv = new Float32Array(verts * 2);
  let p = 0;
  for (let j = 0; j < nz; j++) {
    const z = GRID_Z0 + j * CELL;
    for (let i = 0; i < nx; i++) {
      const x = GRID_X0 + i * CELL;
      const h = terrainHeight(x, z);
      pos[p * 3] = x; pos[p * 3 + 1] = h; pos[p * 3 + 2] = z;
      const slope = Math.abs(terrainHeight(x + 2, z) - terrainHeight(x - 2, z)) / 4
        + Math.abs(terrainHeight(x, z + 2) - terrainHeight(x, z - 2)) / 4;
      const c = groundColor(x, z, h, slope);
      col[p * 3] = c[0]; col[p * 3 + 1] = c[1]; col[p * 3 + 2] = c[2];
      uv[p * 2] = x / 26; uv[p * 2 + 1] = z / 26;
      p++;
    }
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  tGeo.setIndex(idx);
  tGeo.computeVertexNormals();

  const detail = tex && tex.detail ? tex.detail : null;
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detail,
    roughness: 0.97,
    metalness: 0.0,
  });
  if (detail) {
    detail.repeat.set(1, 1);
    detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  }
  const terrain = new THREE.Mesh(tGeo, terrainMat);
  terrain.receiveShadow = true;
  terrain.castShadow = false;
  scene.add(terrain);

  // ------------------------------------------------------------ sea
  const seaGeo = new THREE.PlaneGeometry(5200, 5200, 220, 220);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(0x17333c) },
      uMid: { value: new THREE.Color(0x2b5c60) },
      uShallow: { value: new THREE.Color(0x4f877e) },
      uFoam: { value: new THREE.Color(0xe8e6dc) },
      uSunDir: { value: new THREE.Vector3(-0.45, 0.6, -0.66).normalize() },
      uSunColor: { value: new THREE.Color(0xfff0d8) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec3 p = position;
        float w = sin(p.x * 0.055 + uTime * 1.15) * 0.34
                + sin(p.z * 0.042 - uTime * 0.85) * 0.26
                + sin((p.x + p.z) * 0.019 + uTime * 1.6) * 0.42;
        p.y += w * smoothstep(-420.0, 60.0, p.z);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeep, uMid, uShallow, uFoam, uSunDir, uSunColor;
      varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float x = vWorld.x, z = vWorld.z;
        float t = uTime;
        // three crossing swell trains -> analytic normal
        float dx = 0.055 * cos(x * 0.055 + t * 1.15) * 0.34
                 + 0.019 * cos((x + z) * 0.019 + t * 1.6) * 0.42
                 + 0.09  * cos(x * 0.09 - z * 0.03 + t * 2.1) * 0.10;
        float dz = 0.042 * cos(z * 0.042 - t * 0.85) * 0.26
                 + 0.019 * cos((x + z) * 0.019 + t * 1.6) * 0.42
                 - 0.03  * cos(x * 0.09 - z * 0.03 + t * 2.1) * 0.10;
        vec3 n = normalize(vec3(-dx * 3.2, 1.0, -dz * 3.2));

        float shore = 1.0 - smoothstep(0.0, 120.0, -z);
        float shallowBand = smoothstep(0.25, 0.95, shore);
        vec3 col = mix(uDeep, uMid, smoothstep(0.0, 0.7, shore));
        col = mix(col, uShallow, shallowBand * 0.85);

        vec3 V = normalize(cameraPosition - vWorld);
        vec3 L = normalize(uSunDir);
        float diff = max(dot(n, L), 0.0) * 0.5 + 0.5;
        col *= mix(0.86, 1.16, diff);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(n, H), 0.0), 320.0);
        col += uSunColor * spec * 3.0;
        // grazing-angle sky reflection, but subtle
        float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
        col = mix(col, vec3(0.55, 0.68, 0.76), fres * 0.30);

        // breakers rolling in: two noisy bands plus a hard surf line
        float w1 = vnoise(vec2(x * 0.05, z * 0.16 + t * 0.9));
        float w2 = vnoise(vec2(x * 0.09 + 20.0, z * 0.09 - t * 0.6));
        float band = sin(z * 0.12 + t * 2.2 + w1 * 4.0) * 0.5 + 0.5;
        float crest = smoothstep(0.55, 0.98, band) * smoothstep(0.15, 0.75, shore);
        float surf = smoothstep(0.55, 1.0, w2) * smoothstep(0.55, 0.98, shore);
        float foam = clamp(crest * 0.55 + surf * 0.5, 0.0, 1.0);
        foam += smoothstep(0.94, 1.0, shore) * 0.75;
        col = mix(col, uFoam, foam * 0.72);

        // horizon haze
        float haze = smoothstep(220.0, 2200.0, length(cameraPosition - vWorld));
        col = mix(col, vec3(0.66, 0.72, 0.72), haze * 0.55);

        float alpha = mix(0.965, 0.80, shore);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.y = WORLD.waterLevel - 0.05;
  sea.renderOrder = 2;
  scene.add(sea);

  // ------------------------------------------------------------ hinterland (hides the sea behind the bluffs)
  const hinterMat = new THREE.MeshStandardMaterial({ color: 0x7a8158, roughness: 1, fog: true });
  const hinter = new THREE.Mesh(new THREE.PlaneGeometry(8000, 5000, 1, 1), hinterMat);
  hinter.rotation.x = -Math.PI / 2;
  hinter.position.set(0, WORLD.plateau - 0.4, GRID_Z1 + 2400);
  scene.add(hinter);
  // one soft rise inland so the horizon is not perfectly flat
  const ridge = new THREE.Mesh(new THREE.SphereGeometry(900, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hinterMat);
  ridge.scale.set(2.6, 0.045, 1.0);
  ridge.position.set(240, WORLD.plateau - 4, 1750);
  scene.add(ridge);

  // ------------------------------------------------------------ distant land haze / headlands
  const headMat = new THREE.MeshStandardMaterial({ color: 0x6f7460, roughness: 1 });
  for (let i = 0; i < 2; i++) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(260, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), headMat);
    h.scale.set(2.6, 0.32, 1.2);
    h.position.set(i === 0 ? -1750 : 1850, -6, -520 + i * 220);
    h.receiveShadow = false;
    scene.add(h);
  }

  // ------------------------------------------------------------ scrub + rock scatter
  addScrub(scene, M);

  return { terrain, sea, seaMat, sun, hemi, skyMat };
}

function addScrub(scene, M) {
  // dune grass tufts on the crest and plateau
  const tuftGeo = new THREE.ConeGeometry(0.42, 1.05, 4);
  tuftGeo.translate(0, 0.5, 0);
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, vertexColors: false });
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, 7000);
  tufts.frustumCulled = false;
  tufts.castShadow = true;
  const d = new THREE.Object3D();
  const col = new THREE.Color();
  let n = 0;
  let guard = 0;
  while (n < 7000 && guard < 40000) {
    guard++;
    const x = (Math.random() - 0.5) * 1760;
    const z = 232 + Math.random() * 520;
    const h = terrainHeight(x, z);
    const slope = Math.abs(terrainHeight(x + 3, z) - terrainHeight(x - 3, z)) / 6;
    if (slope > 0.45) continue;
    if (h < 6) continue;
    d.position.set(x, h - 0.1, z);
    d.rotation.set(0, Math.random() * 6.28, (Math.random() - 0.5) * 0.2);
    const s = 0.6 + Math.random() * 1.5;
    d.scale.set(s, 0.7 + Math.random() * 1.1, s);
    d.updateMatrix();
    tufts.setMatrixAt(n, d.matrix);
    const g = 0.55 + Math.random() * 0.5;
    col.setRGB(0.20 * g, 0.26 * g, 0.10 * g);
    tufts.setColorAt(n, col);
    n++;
  }
  tufts.count = n;
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  scene.add(tufts);

  // broken rock on the bluff faces
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8c887c, roughness: 0.95, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 900);
  rocks.frustumCulled = false;
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  let rn = 0;
  guard = 0;
  while (rn < 900 && guard < 30000) {
    guard++;
    const x = (Math.random() - 0.5) * 1500;
    const z = 240 + Math.random() * 90;
    const slope = Math.abs(terrainHeight(x + 2, z) - terrainHeight(x - 2, z)) / 4;
    if (slope < 0.45) continue;
    const h = terrainHeight(x, z);
    d.position.set(x, h - 0.2, z);
    d.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const s = 0.5 + Math.random() * 1.9;
    d.scale.set(s, s * (0.5 + Math.random() * 0.6), s);
    d.updateMatrix();
    rocks.setMatrixAt(rn, d.matrix);
    rn++;
  }
  rocks.count = rn;
  rocks.instanceMatrix.needsUpdate = true;
  scene.add(rocks);
}

// ---------------------------------------------------------------- battlefield dressing
export function buildDressing(scene, sim, tex, M) {
  const group = new THREE.Group();
  scene.add(group);

  // merge each obstacle archetype once, then instance it
  const archetypes = [
    { type: 'hedgehog', build: () => MODELS.buildHedgehog(M) },
    { type: 'gate', build: () => MODELS.buildBelgianGate(M) },
    { type: 'stake', build: () => MODELS.buildStake(M) },
    { type: 'ramp', build: () => MODELS.buildRamp(M) },
  ];
  const instanced = {};
  for (const a of archetypes) {
    const list = sim.obstacles.filter((o) => o.type === a.type);
    if (!list.length) continue;
    const proto = a.build();
    const geo = geometryFromGroup(proto);
    const mat = new THREE.MeshStandardMaterial({ color: a.type === 'stake' ? 0x6a5236 : 0x5e4a35, roughness: 0.92, metalness: 0.25 });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.list = list;
    group.add(mesh);
    instanced[a.type] = mesh;
  }

  // ---- concertina wire along the shingle
  const wireList = sim.obstacles.filter((o) => o.type === 'wire');
  const wireGeo = geometryFromGroup(MODELS.buildWireSegment(M));
  const wireMesh = new THREE.InstancedMesh(wireGeo, new THREE.MeshStandardMaterial({ color: 0x6a6a63, roughness: 0.8, metalness: 0.5 }), wireList.length);
  wireMesh.castShadow = true;
  wireMesh.frustumCulled = false;
  wireMesh.userData.list = wireList;
  group.add(wireMesh);

  // ---- mines (hidden until revealed)
  const mineGeo = geometryFromGroup(MODELS.buildMine(M));
  const mineMesh = new THREE.InstancedMesh(mineGeo, new THREE.MeshStandardMaterial({ color: 0x4a4a3c, roughness: 0.9, metalness: 0.3 }), sim.mines.length);
  mineMesh.frustumCulled = false;
  group.add(mineMesh);

  const dummy = new THREE.Object3D();
  const updateObstacles = () => {
    for (const type in instanced) {
      const mesh = instanced[type];
      const list = mesh.userData.list;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        dummy.position.set(o.x, o.y, o.z);
        dummy.rotation.set(0, (o.id * 1.7) % 6.28, 0);
        const s = o.alive ? 1 : 0.0001;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    const wl = wireMesh.userData.list;
    for (let i = 0; i < wl.length; i++) {
      const o = wl[i];
      dummy.position.set(o.x, o.y, o.z);
      dummy.rotation.set(0, Math.PI / 2, 0);
      const s = o.alive ? 1 : 0.0001;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      wireMesh.setMatrixAt(i, dummy.matrix);
    }
    wireMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < sim.mines.length; i++) {
      const m = sim.mines[i];
      dummy.position.set(m.x, terrainHeight(m.x, m.z) + 0.02, m.z);
      dummy.rotation.set(0, i * 0.7, 0);
      const s = m.alive && m.revealed ? 1 : 0.0001;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mineMesh.setMatrixAt(i, dummy.matrix);
    }
    mineMesh.instanceMatrix.needsUpdate = true;
  };
  updateObstacles();

  return { group, updateObstacles };
}

// ---------------------------------------------------------------- infantry
export function buildInfantry(scene, M) {
  const MAX = 420;
  const bodyGeo = new THREE.CapsuleGeometry(0.3, 0.44, 3, 6);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6b6a4e, roughness: 0.95 });
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX);
  bodies.frustumCulled = false;
  bodies.castShadow = true;
  scene.add(bodies);

  const helmetGeo = new THREE.SphereGeometry(0.26, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x4e5540, roughness: 0.85 });
  const helmets = new THREE.InstancedMesh(helmetGeo, helmetMat, MAX);
  helmets.frustumCulled = false;
  scene.add(helmets);

  const dummy = new THREE.Object3D();
  const update = (sim, time) => {
    let n = 0;
    for (const s of sim.infantry) {
      if (s.men <= 0) continue;
      const shown = Math.min(s.men, 32);
      for (let i = 0; i < shown && n < MAX; i++) {
        const row = Math.floor(i / 8), rank = i % 8;
        const jitterX = (rank - 3.5) * 1.5 + Math.sin(i * 2.3) * 0.5;
        const jitterZ = row * 1.6 + Math.cos(i * 1.7) * 0.4;
        const x = s.x + jitterX;
        const z = s.z + jitterZ;
        const y = terrainHeight(x, z);
        const running = s.state === 'advancing' || s.state === 'inland';
        const bob = running ? Math.abs(Math.sin(time * 9 + i)) * 0.12 : 0;
        const lying = !running;
        dummy.position.set(x, y + (lying ? 0.14 : 0.46 + bob), z);
        dummy.rotation.set(lying ? Math.PI / 2.2 : 0, Math.atan2(jitterX, jitterZ) + Math.PI, 0);
        dummy.scale.setScalar(lying ? 0.9 : 1);
        dummy.updateMatrix();
        bodies.setMatrixAt(n, dummy.matrix);
        dummy.position.y += lying ? 0.2 : 0.5;
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        helmets.setMatrixAt(n, dummy.matrix);
        n++;
      }
    }
    for (let i = n; i < MAX; i++) {
      dummy.position.set(0, -500, 0);
      dummy.scale.setScalar(0.001);
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      helmets.setMatrixAt(i, dummy.matrix);
    }
    bodies.count = MAX;
    helmets.count = MAX;
    bodies.instanceMatrix.needsUpdate = true;
    helmets.instanceMatrix.needsUpdate = true;
  };
  return { update };
}

// ---------------------------------------------------------------- landing craft + balloons
export function buildFleet(scene, M) {
  const group = new THREE.Group();
  scene.add(group);
  const craft = [];
  const lanes = [-430, -215, 0, 215, 430];
  lanes.forEach((x, i) => {
    const lct = MODELS.buildLCT(M);
    lct.position.set(x + (i % 2 ? 18 : -14), 0.1, -26 - (i % 3) * 20);
    lct.rotation.y = -Math.PI / 2 + (i % 2 ? 0.06 : -0.05);
    group.add(lct);
    craft.push({ mesh: lct, baseZ: lct.position.z, phase: i * 1.7 });
  });
  // a couple further out, waiting
  for (let i = 0; i < 3; i++) {
    const lct = MODELS.buildLCT(M);
    lct.position.set(-300 + i * 320, 0.1, -300 - i * 60);
    lct.rotation.y = -Math.PI / 2;
    group.add(lct);
  }
  // beached craft: ramps down, tanks already ashore
  [[-150, 6, 0.1], [96, 2, -0.09], [-330, 10, 0.05], [268, 4, -0.04]].forEach(([x, z, r]) => {
    const lct = MODELS.buildLCT(M);
    lct.position.set(x, terrainHeight(x, z) - 1.15, z);
    lct.rotation.set(0.05, -Math.PI / 2 + r, -0.035);
    group.add(lct);
  });
  // the bombardment fleet on the horizon
  [[-520, -760], [-120, -830], [420, -790], [880, -720]].forEach(([x, z], i) => {
    const ship = MODELS.buildDestroyer(M);
    ship.position.set(x, 0, z);
    ship.rotation.y = -Math.PI / 2 + (i - 1.5) * 0.06;
    ship.scale.setScalar(1.1);
    group.add(ship);
  });
  // a wrecked landing craft on the sand
  const wreck = MODELS.buildLCT(M);
  wreck.position.set(-58, terrainHeight(-58, 44) - 0.5, 44);
  wreck.rotation.set(0.09, -Math.PI / 2 + 0.5, 0.16);
  group.add(wreck);
  // barrage balloons
  const balloons = [];
  for (let i = 0; i < 5; i++) {
    const b = MODELS.buildBarrageBalloon(M);
    b.position.set(-700 + i * 340, 150 + (i % 2) * 30, -260 - i * 30);
    group.add(b);
    balloons.push({ mesh: b, y: b.position.y, phase: i });
  }
  const update = (time) => {
    for (const c of craft) {
      c.mesh.position.y = 0.1 + Math.sin(time * 0.7 + c.phase) * 0.12;
      c.mesh.rotation.z = Math.sin(time * 0.5 + c.phase) * 0.012;
    }
    for (const b of balloons) {
      b.mesh.position.y = b.y + Math.sin(time * 0.4 + b.phase) * 2.2;
      b.mesh.rotation.y = Math.sin(time * 0.15 + b.phase) * 0.08;
    }
  };
  return { group, update };
}

// ---------------------------------------------------------------- ground decals (craters)
export function buildCraters(scene, tex) {
  const MAX = 260;
  const geo = new THREE.CircleGeometry(1, 12);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex.crater,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  const dummy = new THREE.Object3D();
  let cursor = 0, count = 0;
  // hide all initial
  for (let i = 0; i < MAX; i++) {
    dummy.position.set(0, -500, 0);
    dummy.scale.setScalar(0.001);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  const add = (x, z, r) => {
    const i = cursor;
    cursor = (cursor + 1) % MAX;
    count = Math.min(MAX, count + 1);
    const n = terrainNormal(x, z);
    dummy.position.set(x, terrainHeight(x, z) + 0.08, z);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(n.x, n.y, n.z));
    dummy.scale.set(r, 1, r);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { mesh, add };
}
