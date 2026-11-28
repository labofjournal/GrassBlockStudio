import { BIOMES, type AtmosphereMode, type BiomeId } from './biomes';

export interface ExportOptions {
  biomeId: BiomeId;
  seed: number;
  autoRotate: boolean;
  floating: boolean;
  showFlora: boolean;
  showParticles: boolean;
  atmosphere: AtmosphereMode;
}

export function buildStandaloneHtml(options: ExportOptions): string {
  const biomesJson = JSON.stringify(BIOMES);
  const initJson = JSON.stringify(options);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>3D Grass Block Generator — Procedural Three.js</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; font-family: system-ui, -apple-system, sans-serif; background: #0c1118; color: #f1f5f9; }
    canvas { display: block; width: 100%; height: 100%; touch-action: none; }
    .hud-title {
      position: fixed; top: 20px; left: 24px; pointer-events: none; z-index: 10;
    }
    .hud-title h1 { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
    .hud-title p { font-size: 12px; opacity: 0.72; margin-top: 2px; }
    .dock {
      position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
      z-index: 10; background: rgba(15, 20, 28, 0.9); border: 1px solid rgba(255,255,255,0.12);
      border-radius: 14px; padding: 10px 14px; display: flex; flex-wrap: wrap; gap: 8px;
      align-items: center; max-width: min(920px, 94vw);
    }
    button {
      background: rgba(255,255,255,0.06); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.1);
      border-radius: 8px; padding: 7px 12px; font-size: 12px; font-weight: 600; cursor: pointer;
      display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
    }
    button:hover { background: rgba(255,255,255,0.12); }
    button.active { background: #10b981; color: #052e16; border-color: #34d399; }
    .swatch { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
    .sep { width: 1px; height: 22px; background: rgba(255,255,255,0.12); margin: 0 2px; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.174.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div class="hud-title">
    <h1>3D Grass Block Generator</h1>
    <p id="metaLabel">16×16 Procedural Voxel · Seed #${options.seed}</p>
  </div>
  <div class="dock" id="controlsDock">
    <button data-biome="classic"><span class="swatch" style="background:#689c39"></span>Classic Plains</button>
    <button data-biome="jungle"><span class="swatch" style="background:#399e2d"></span>Lush Jungle</button>
    <button data-biome="savanna"><span class="swatch" style="background:#a6923c"></span>Savanna Dry</button>
    <button data-biome="snowy"><span class="swatch" style="background:#d8edf5"></span>Snowy Grass</button>
    <span class="sep"></span>
    <button id="btnRotate">Auto-Rotate</button>
    <button id="btnFloat">Float</button>
    <button id="btnFlora">Flora</button>
    <button id="btnParticles">Fireflies</button>
    <button id="btnAtmo">Studio / Sky</button>
    <button id="btnSeed">New Seed</button>
  </div>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    const BIOMES = ${biomesJson};
    const state = ${initJson};

    //! Seeded PRNG
    function createRng(seed) {
      let s = seed >>> 0;
      return () => {
        s |= 0; s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function hexLum(hex) {
      const c = hex.replace('#', '');
      return Math.round(0.299 * parseInt(c.slice(0,2),16) + 0.587 * parseInt(c.slice(2,4),16) + 0.114 * parseInt(c.slice(4,6),16));
    }

    //! Renderer & Scene Setup
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(2.35, 1.85, 2.45);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.6;
    controls.maxDistance = 7;

    //! 3-Point Studio Lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.35);
    const hemi = new THREE.HemisphereLight(0xcbe2ff, 0x2d241c, 0.55);
    const sun = new THREE.DirectionalLight(0xfff5e4, 1.35);
    sun.position.set(3.2, 4.8, 2.8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -2.5; sun.shadow.camera.right = 2.5;
    sun.shadow.camera.top = 2.5; sun.shadow.camera.bottom = -2.5;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;

    const rim = new THREE.DirectionalLight(0x7fb4ff, 0.65);
    rim.position.set(-3.0, 2.2, -3.2);
    scene.add(ambient, hemi, sun, rim);

    //! Shadow Plane
    const shadowGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.36 });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.92;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    function applyAtmosphere() {
      const bg = state.atmosphere === 'studio' ? 0x0c1118 : 0xc6e2f5;
      scene.background = new THREE.Color(bg);
      scene.fog = new THREE.FogExp2(bg, 0.075);
      document.body.style.color = state.atmosphere === 'studio' ? '#f1f5f9' : '#0f172a';
    }

    //! Procedural 16x16 Texture Builder
    function makeTex(canvas, isColor) {
      const t = new THREE.CanvasTexture(canvas);
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    }

    let blockGroup = null;
    let floraGroup = null;

    function buildBlock() {
      if (blockGroup) scene.remove(blockGroup);
      const biome = BIOMES[state.biomeId];
      const rng = createRng(state.seed * 101 + 17);
      blockGroup = new THREE.Group();

      const makeCanvas = () => { const c = document.createElement('canvas'); c.width = 16; c.height = 16; return c; };
      const topC = makeCanvas(), topB = makeCanvas();
      const tCtx = topC.getContext('2d'), tbCtx = topB.getContext('2d');
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const col = biome.grassPalette[Math.floor(rng() * biome.grassPalette.length)];
        tCtx.fillStyle = col; tCtx.fillRect(x, y, 1, 1);
        const lum = hexLum(col);
        tbCtx.fillStyle = \`rgb(\${lum},\${lum},\${lum})\`; tbCtx.fillRect(x, y, 1, 1);
      }

      const botC = makeCanvas(), botB = makeCanvas();
      const bCtx = botC.getContext('2d'), bbCtx = botB.getContext('2d');
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const col = rng() < 0.12 ? biome.stonePalette[0] : biome.soilPalette[Math.floor(rng() * biome.soilPalette.length)];
        bCtx.fillStyle = col; bCtx.fillRect(x, y, 1, 1);
        const lum = hexLum(col);
        bbCtx.fillStyle = \`rgb(\${lum},\${lum},\${lum})\`; bbCtx.fillRect(x, y, 1, 1);
      }

      const makeSide = (idx) => {
        const sc = makeCanvas(), sb = makeCanvas();
        const sCtx = sc.getContext('2d'), sbCtx = sb.getContext('2d');
        const sr = createRng(state.seed * 313 + idx * 97);
        let d = 3 + Math.floor(sr() * 3);
        for (let x = 0; x < 16; x++) {
          const step = sr();
          if (step < 0.3) d = Math.max(3, d - 1); else if (step > 0.7) d = Math.min(5, d + 1);
          for (let y = 0; y < 16; y++) {
            let col;
            if (y < d) col = biome.grassPalette[Math.floor(sr() * biome.grassPalette.length)];
            else if (y === d) col = biome.soilShadowPalette[0];
            else col = sr() < 0.12 ? biome.stonePalette[Math.floor(sr() * biome.stonePalette.length)] : biome.soilPalette[Math.floor(sr() * biome.soilPalette.length)];
            sCtx.fillStyle = col; sCtx.fillRect(x, y, 1, 1);
            const lum = hexLum(col);
            sbCtx.fillStyle = \`rgb(\${lum},\${lum},\${lum})\`; sbCtx.fillRect(x, y, 1, 1);
          }
        }
        return new THREE.MeshStandardMaterial({ map: makeTex(sc, true), bumpMap: makeTex(sb, false), bumpScale: 0.022, roughness: 0.85, metalness: 0.05 });
      };

      const topMat = new THREE.MeshStandardMaterial({ map: makeTex(topC, true), bumpMap: makeTex(topB, false), bumpScale: 0.02, roughness: biome.isSnowy ? 0.45 : 0.78, metalness: 0.05 });
      const botMat = new THREE.MeshStandardMaterial({ map: makeTex(botC, true), bumpMap: makeTex(botB, false), bumpScale: 0.02, roughness: 0.9, metalness: 0.04 });

      const core = new THREE.Mesh(new THREE.BoxGeometry(1, 0.96, 1), [makeSide(0), makeSide(1), topMat, botMat, makeSide(2), makeSide(3)]);
      core.position.y = -0.02;
      core.castShadow = true; core.receiveShadow = true;
      blockGroup.add(core);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.018, 0.14, 1.018), [
        new THREE.MeshStandardMaterial({ color: biome.grassPalette[0], roughness: 0.82 }),
        new THREE.MeshStandardMaterial({ color: biome.grassPalette[0], roughness: 0.82 }),
        topMat,
        topMat,
        new THREE.MeshStandardMaterial({ color: biome.grassPalette[0], roughness: 0.82 }),
        new THREE.MeshStandardMaterial({ color: biome.grassPalette[0], roughness: 0.82 }),
      ]);
      cap.position.y = 0.43;
      cap.castShadow = true; cap.receiveShadow = true;
      blockGroup.add(cap);

      floraGroup = new THREE.Group();
      floraGroup.visible = state.showFlora;
      const bladeGeo = new THREE.BoxGeometry(0.032, 0.14, 0.016);
      bladeGeo.translate(0, 0.07, 0);
      for (let i = 0; i < 24; i++) {
        const blade = new THREE.Mesh(bladeGeo, new THREE.MeshStandardMaterial({ color: biome.tuftColors[i % biome.tuftColors.length], roughness: 0.75 }));
        blade.position.set((rng() - 0.5) * 0.78, 0.498, (rng() - 0.5) * 0.78);
        blade.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI, (rng() - 0.5) * 0.25);
        blade.castShadow = true;
        floraGroup.add(blade);
      }
      blockGroup.add(floraGroup);
      scene.add(blockGroup);
      document.getElementById('metaLabel').textContent = \`16×16 Procedural Voxel · Seed #\${state.seed} · \${biome.name}\`;
    }

    //! Click Bounce & Burst Particles
    const bursts = [];
    const burstGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    let bounceScale = 1, bounceVel = 0;

    function spawnBurst(point) {
      const biome = BIOMES[state.biomeId];
      for (let i = 0; i < 14; i++) {
        const isGrass = i % 2 === 0;
        const palette = isGrass ? biome.grassPalette : biome.soilPalette;
        const m = new THREE.Mesh(burstGeo, new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.85 }));
        m.position.copy(point);
        scene.add(m);
        bursts.push({
          mesh: m,
          vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.2 + Math.random() * 1.8, (Math.random() - 0.5) * 2.4),
          life: 0.9 + Math.random() * 0.4
        });
      }
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    renderer.domElement.addEventListener('pointerdown', (e) => { downPos = { x: e.clientX, y: e.clientY }; });
    renderer.domElement.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(blockGroup.children, true);
      if (hits.length > 0) {
        bounceVel = 2.6;
        bounceScale = 0.86;
        spawnBurst(hits[0].point);
      }
    });

    //! Ambient Fireflies
    const fireflyCount = 48;
    const fPos = new Float32Array(fireflyCount * 3);
    for (let i = 0; i < fireflyCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.0 + Math.random() * 1.5;
      fPos[i*3] = Math.cos(a) * r;
      fPos[i*3+1] = -0.4 + Math.random() * 1.6;
      fPos[i*3+2] = Math.sin(a) * r;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    const fMat = new THREE.PointsMaterial({ size: 0.06, color: BIOMES[state.biomeId].particleColor, transparent: true, opacity: 0.8 });
    const fireflies = new THREE.Points(fGeo, fMat);
    fireflies.visible = state.showParticles;
    scene.add(fireflies);

    //! UI Wiring
    function syncUI() {
      document.querySelectorAll('[data-biome]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.biome === state.biomeId);
      });
      document.getElementById('btnRotate').classList.toggle('active', state.autoRotate);
      document.getElementById('btnFloat').classList.toggle('active', state.floating);
      document.getElementById('btnFlora').classList.toggle('active', state.showFlora);
      document.getElementById('btnParticles').classList.toggle('active', state.showParticles);
      document.getElementById('btnAtmo').classList.toggle('active', state.atmosphere === 'sky');
    }

    document.querySelectorAll('[data-biome]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.biomeId = btn.dataset.biome;
        fMat.color.set(BIOMES[state.biomeId].particleColor);
        buildBlock();
        syncUI();
      });
    });
    document.getElementById('btnRotate').onclick = () => { state.autoRotate = !state.autoRotate; syncUI(); };
    document.getElementById('btnFloat').onclick = () => { state.floating = !state.floating; syncUI(); };
    document.getElementById('btnFlora').onclick = () => { state.showFlora = !state.showFlora; if (floraGroup) floraGroup.visible = state.showFlora; syncUI(); };
    document.getElementById('btnParticles').onclick = () => { state.showParticles = !state.showParticles; fireflies.visible = state.showParticles; syncUI(); };
    document.getElementById('btnAtmo').onclick = () => { state.atmosphere = state.atmosphere === 'studio' ? 'sky' : 'studio'; applyAtmosphere(); syncUI(); };
    document.getElementById('btnSeed').onclick = () => { state.seed = Math.floor(1000 + Math.random() * 9000); buildBlock(); };

    applyAtmosphere();
    buildBlock();
    syncUI();

    //! Animation Loop
    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();

      controls.autoRotate = state.autoRotate;
      controls.autoRotateSpeed = 1.6;
      controls.update();

      if (blockGroup) {
        const floatY = state.floating ? Math.sin(t * 1.8) * 0.08 : 0;
        blockGroup.position.y = floatY;

        // Spring bounce physics
        const force = (1 - bounceScale) * 140;
        bounceVel = (bounceVel + force * dt) * Math.exp(-10 * dt);
        bounceScale += bounceVel * dt;
        const inv = 1 / Math.sqrt(Math.max(0.65, bounceScale));
        blockGroup.scale.set(inv, bounceScale, inv);
      }

      if (fireflies.visible) {
        fireflies.rotation.y = t * 0.08;
      }

      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.vel.y -= 7.5 * dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        b.mesh.rotation.x += dt * 4;
        b.mesh.rotation.z += dt * 3;
        b.life -= dt;
        b.mesh.scale.setScalar(Math.max(0.01, b.life));
        if (b.life <= 0) {
          scene.remove(b.mesh);
          b.mesh.material.dispose();
          bursts.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    }
    animate();

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  </script>
</body>
</html>`;
}
