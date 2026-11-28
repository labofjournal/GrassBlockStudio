import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BIOMES, type AtmosphereMode, type BiomeId } from '../scene/biomes';
import {
  buildGrassBlockModel,
  type GrassBlockAssembly,
} from '../scene/grassBlockModel';
import {
  createContactShadowTexture,
  createParticleGlowTexture,
} from '../scene/proceduralTextures';
import { soundEngine } from '../scene/soundEffects';

export interface GrassBlockViewportProps {
  biomeId: BiomeId;
  seed: number;
  autoRotate: boolean;
  floating: boolean;
  showFlora: boolean;
  showParticles: boolean;
  atmosphere: AtmosphereMode;
  resetSignal: number;
  bounceSignal: number;
  onBlockTap?: () => void;
}

interface DebrisParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(2.35, 1.82, 2.42);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.04, 0);

// Pre-allocated scratch math objects (zero GC in render loop)
const _scratchVec = new THREE.Vector3();
const _scratchColor = new THREE.Color();
const _scratchDummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function GrassBlockViewport({
  biomeId,
  seed,
  autoRotate,
  floating,
  showFlora,
  showParticles,
  atmosphere,
  resetSignal,
  bounceSignal,
  onBlockTap,
}: GrassBlockViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Live mutable refs so UI changes never tear down WebGLRenderer
  const stateRef = useRef({
    biomeId,
    seed,
    autoRotate,
    floating,
    showFlora,
    showParticles,
    atmosphere,
  });
  stateRef.current = {
    biomeId,
    seed,
    autoRotate,
    floating,
    showFlora,
    showParticles,
    atmosphere,
  };

  const onBlockTapRef = useRef(onBlockTap);
  onBlockTapRef.current = onBlockTap;

  // Imperative handles exposed from the WebGL setup effect
  const sceneHandlesRef = useRef<{
    rebuildBlock: (b: BiomeId, s: number, flora: boolean) => void;
    setFloraVisible: (v: boolean) => void;
    setParticlesVisible: (v: boolean) => void;
    setAtmosphere: (a: AtmosphereMode) => void;
    triggerCameraReset: () => void;
    triggerBounce: (worldPoint?: THREE.Vector3) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    //! 1. WebGLRenderer Configuration
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored,
    );

    //! 2. Scene, Studio Environment Map & Camera
    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.copy(DEFAULT_CAMERA_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.65;
    controls.maxDistance = 6.8;
    controls.minPolarAngle = 0.18;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.autoRotateSpeed = 1.35;

    let cameraResetActive = false;
    controls.addEventListener('start', () => {
      cameraResetActive = false;
    });

    //! 3. 3-Point Studio Lighting Rig
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xd4e8ff, 0x2c2219, 0.55);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.35);
    sunLight.position.set(3.2, 4.9, 2.7);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(
      isSoftwareGl ? 1024 : 2048,
      isSoftwareGl ? 1024 : 2048,
    );
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 14;
    sunLight.shadow.camera.left = -2.2;
    sunLight.shadow.camera.right = 2.2;
    sunLight.shadow.camera.top = 2.2;
    sunLight.shadow.camera.bottom = -2.2;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7fb4ff, 0.68);
    rimLight.position.set(-3.1, 2.1, -3.2);
    scene.add(rimLight);

    //! 4. Grounding Contact Shadow & Shadow Receiver Plane
    const groundY = -0.92;
    const contactTex = createContactShadowTexture();
    const contactGeo = new THREE.PlaneGeometry(2.3, 2.3);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = groundY;
    scene.add(contactShadow);

    const receiverGeo = new THREE.PlaneGeometry(5.5, 5.5);
    const receiverMat = new THREE.ShadowMaterial({ opacity: 0.32 });
    const shadowReceiver = new THREE.Mesh(receiverGeo, receiverMat);
    shadowReceiver.rotation.x = -Math.PI / 2;
    shadowReceiver.position.y = groundY + 0.003;
    shadowReceiver.receiveShadow = true;
    scene.add(shadowReceiver);

    //! 5. Ambient Fireflies / Dust Motes (THREE.Points)
    const fireflyCount = 54;
    const fireflyBasePositions = new Float32Array(fireflyCount * 3);
    const fireflyPositions = new Float32Array(fireflyCount * 3);
    const fireflyPhases = new Float32Array(fireflyCount);
    for (let i = 0; i < fireflyCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.85 + Math.random() * 1.45;
      const px = Math.cos(angle) * radius;
      const py = -0.45 + Math.random() * 1.65;
      const pz = Math.sin(angle) * radius;
      fireflyBasePositions[i * 3] = px;
      fireflyBasePositions[i * 3 + 1] = py;
      fireflyBasePositions[i * 3 + 2] = pz;
      fireflyPositions[i * 3] = px;
      fireflyPositions[i * 3 + 1] = py;
      fireflyPositions[i * 3 + 2] = pz;
      fireflyPhases[i] = Math.random() * Math.PI * 2;
    }

    const fireflyGeo = new THREE.BufferGeometry();
    fireflyGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(fireflyPositions, 3),
    );
    const glowTex = createParticleGlowTexture();
    const fireflyMat = new THREE.PointsMaterial({
      size: 0.095,
      map: glowTex,
      color: new THREE.Color(BIOMES[stateRef.current.biomeId].particleColor),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
    fireflies.visible = stateRef.current.showParticles;
    scene.add(fireflies);

    //! 6. Pooled Voxel Debris Burst System (InstancedMesh, Zero Runtime GC)
    const DEBRIS_POOL_SIZE = 72;
    const debrisGeo = new THREE.BoxGeometry(0.056, 0.056, 0.056);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.04,
    });
    const debrisInstanced = new THREE.InstancedMesh(
      debrisGeo,
      debrisMat,
      DEBRIS_POOL_SIZE,
    );
    debrisInstanced.frustumCulled = false;
    debrisInstanced.castShadow = !isSoftwareGl;
    scene.add(debrisInstanced);

    const debrisPool: DebrisParticle[] = [];
    for (let i = 0; i < DEBRIS_POOL_SIZE; i++) {
      debrisPool.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        color: new THREE.Color('#689c39'),
      });
      _scratchDummy.scale.set(0, 0, 0);
      _scratchDummy.updateMatrix();
      debrisInstanced.setMatrixAt(i, _scratchDummy.matrix);
      debrisInstanced.setColorAt(i, _scratchColor.set('#689c39'));
    }
    debrisInstanced.instanceMatrix.needsUpdate = true;
    if (debrisInstanced.instanceColor) {
      debrisInstanced.instanceColor.needsUpdate = true;
    }

    let debrisCursor = 0;
    const spawnDebrisBurst = (origin: THREE.Vector3) => {
      const biome = BIOMES[stateRef.current.biomeId];
      const count = 18;
      for (let i = 0; i < count; i++) {
        const p = debrisPool[debrisCursor];
        debrisCursor = (debrisCursor + 1) % DEBRIS_POOL_SIZE;
        p.active = true;
        p.pos.copy(origin);
        p.pos.x += (Math.random() - 0.5) * 0.18;
        p.pos.y += (Math.random() - 0.5) * 0.14;
        p.pos.z += (Math.random() - 0.5) * 0.18;

        const angle = Math.random() * Math.PI * 2;
        const speed = 0.75 + Math.random() * 1.45;
        p.vel.set(
          Math.cos(angle) * speed,
          1.35 + Math.random() * 1.85,
          Math.sin(angle) * speed,
        );
        p.rot.set(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI,
        );
        p.rotVel.set(
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
        );
        p.maxLife = 0.75 + Math.random() * 0.45;
        p.life = p.maxLife;

        const useGrass = i % 2 === 0;
        const palette = useGrass ? biome.grassPalette : biome.soilPalette;
        p.color.set(palette[Math.floor(Math.random() * palette.length)]);
      }
    };

    //! 7. Composite Grass Block Assembly & Bounce Spring State
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    let currentAssembly: GrassBlockAssembly | null = null;
    const blockAnchor = new THREE.Group();
    scene.add(blockAnchor);

    let bounceScaleY = 1;
    let bounceVelocityY = 0;
    let tiltRecoilX = 0;
    let tiltRecoilZ = 0;

    const rebuildBlock = (bId: BiomeId, s: number, flora: boolean) => {
      if (currentAssembly) {
        blockAnchor.remove(currentAssembly.group);
        currentAssembly.dispose();
        currentAssembly = null;
      }
      const biome = BIOMES[bId];
      currentAssembly = buildGrassBlockModel(biome, s, maxAnisotropy, flora);
      blockAnchor.add(currentAssembly.group);
      fireflyMat.color.set(biome.particleColor);
    };

    const applyAtmosphere = (mode: AtmosphereMode) => {
      if (mode === 'studio') {
        const studioBg = 0x0c1118;
        scene.background = new THREE.Color(studioBg);
        scene.fog = new THREE.FogExp2(studioBg, 0.068);
        hemiLight.color.setHex(0xd4e8ff);
        hemiLight.groundColor.setHex(0x2c2219);
        hemiLight.intensity = 0.55;
        sunLight.intensity = 1.35;
        rimLight.intensity = 0.68;
        contactMat.opacity = 0.54;
        fireflyMat.blending = THREE.AdditiveBlending;
        fireflyMat.opacity = 0.85;
      } else {
        const skyBg = 0xc5e1f5;
        scene.background = new THREE.Color(skyBg);
        scene.fog = new THREE.FogExp2(skyBg, 0.055);
        hemiLight.color.setHex(0xeaf6ff);
        hemiLight.groundColor.setHex(0x6b5c49);
        hemiLight.intensity = 0.85;
        sunLight.intensity = 1.55;
        rimLight.intensity = 0.42;
        contactMat.opacity = 0.42;
        fireflyMat.blending = THREE.NormalBlending;
        fireflyMat.opacity = 0.7;
      }
      fireflyMat.needsUpdate = true;
    };

    const triggerBounce = (worldPoint?: THREE.Vector3) => {
      bounceScaleY = 0.84;
      bounceVelocityY = 2.9;
      tiltRecoilX = (Math.random() - 0.5) * 0.14;
      tiltRecoilZ = (Math.random() - 0.5) * 0.14;
      if (worldPoint) {
        spawnDebrisBurst(worldPoint);
      } else {
        _scratchVec.set(0, blockAnchor.position.y + 0.35, 0);
        spawnDebrisBurst(_scratchVec);
      }
      soundEngine.playBlockTap();
      onBlockTapRef.current?.();
    };

    applyAtmosphere(stateRef.current.atmosphere);
    rebuildBlock(
      stateRef.current.biomeId,
      stateRef.current.seed,
      stateRef.current.showFlora,
    );

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneHandlesRef.current = {
      rebuildBlock,
      setFloraVisible: (v: boolean) => {
        if (currentAssembly) currentAssembly.floraGroup.visible = v;
      },
      setParticlesVisible: (v: boolean) => {
        fireflies.visible = v;
      },
      setAtmosphere: applyAtmosphere,
      triggerCameraReset: () => {
        cameraResetActive = true;
      },
      triggerBounce,
    };

    //! 8. Raycasting for Click / Tap Interaction (Ignoring Drag Orbits)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let isHoveringBlock = false;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dragDist = Math.hypot(
        e.clientX - pointerDownX,
        e.clientY - pointerDownY,
      );
      if (dragDist > 6 || !currentAssembly) return;

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(currentAssembly.raycastTarget, false);
      if (hits.length > 0) {
        triggerBounce(hits[0].point);
      }
    };

    let lastHoverCheck = 0;
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50 || !currentAssembly) return;
      lastHoverCheck = now;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(currentAssembly.raycastTarget, false);
      const hovering = hits.length > 0;
      if (hovering !== isHoveringBlock) {
        isHoveringBlock = hovering;
        renderer.domElement.style.cursor = hovering ? 'pointer' : 'grab';
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    //! 9. Responsive Resize Handler
    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    //! 10. Animation Loop with Software WebGL Pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const s = stateRef.current;

      // OrbitControls + auto-rotate
      controls.autoRotate = !isSoftwareGl && s.autoRotate;
      if (cameraResetActive) {
        const alpha = 1 - Math.exp(-7 * dt);
        camera.position.lerp(DEFAULT_CAMERA_POS, alpha);
        controls.target.lerp(DEFAULT_TARGET, alpha);
        if (
          camera.position.distanceTo(DEFAULT_CAMERA_POS) < 0.01 &&
          controls.target.distanceTo(DEFAULT_TARGET) < 0.01
        ) {
          camera.position.copy(DEFAULT_CAMERA_POS);
          controls.target.copy(DEFAULT_TARGET);
          cameraResetActive = false;
        }
      }
      controls.update();

      // Floating sinusoid animation on Y + subtle shadow grounding response
      const floatY = s.floating ? Math.sin(elapsed * 1.75) * 0.085 : 0;
      blockAnchor.position.y = floatY;

      const shadowFactor = 1 - floatY * 1.25;
      contactShadow.scale.setScalar(
        THREE.MathUtils.clamp(shadowFactor, 0.85, 1.15),
      );

      // Spring bounce physics (squash & stretch)
      const springForce = (1 - bounceScaleY) * 185;
      bounceVelocityY =
        (bounceVelocityY + springForce * dt) * Math.exp(-11 * dt);
      bounceScaleY += bounceVelocityY * dt;
      const clampedY = THREE.MathUtils.clamp(bounceScaleY, 0.7, 1.32);
      const xzComp = 1 / Math.sqrt(clampedY);
      blockAnchor.scale.set(xzComp, clampedY, xzComp);

      // Recoil tilt decay
      tiltRecoilX = THREE.MathUtils.damp(tiltRecoilX, 0, 10, dt);
      tiltRecoilZ = THREE.MathUtils.damp(tiltRecoilZ, 0, 10, dt);
      blockAnchor.rotation.x = tiltRecoilX;
      blockAnchor.rotation.z =
        tiltRecoilZ + (s.floating ? Math.sin(elapsed * 1.1) * 0.018 : 0);

      // Ambient firefly drift (in-place TypedArray update, zero GC)
      if (fireflies.visible) {
        const posAttr = fireflyGeo.attributes
          .position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        for (let i = 0; i < fireflyCount; i++) {
          const ph = fireflyPhases[i];
          const bx = fireflyBasePositions[i * 3];
          const by = fireflyBasePositions[i * 3 + 1];
          const bz = fireflyBasePositions[i * 3 + 2];
          arr[i * 3] = bx + Math.sin(elapsed * 0.65 + ph) * 0.14;
          arr[i * 3 + 1] = by + Math.cos(elapsed * 0.85 + ph * 1.3) * 0.12;
          arr[i * 3 + 2] = bz + Math.sin(elapsed * 0.55 + ph * 0.7) * 0.14;
        }
        posAttr.needsUpdate = true;
        fireflies.rotation.y = elapsed * 0.045;
      }

      // Debris particle physics update
      let debrisDirty = false;
      for (let i = 0; i < DEBRIS_POOL_SIZE; i++) {
        const p = debrisPool[i];
        if (!p.active) continue;
        debrisDirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          _scratchDummy.scale.set(0, 0, 0);
          _scratchDummy.updateMatrix();
          debrisInstanced.setMatrixAt(i, _scratchDummy.matrix);
          continue;
        }
        p.vel.y -= 7.8 * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y < groundY + 0.03) {
          p.pos.y = groundY + 0.03;
          p.vel.y = Math.abs(p.vel.y) * 0.36;
          p.vel.x *= 0.72;
          p.vel.z *= 0.72;
        }
        p.rot.x += p.rotVel.x * dt;
        p.rot.y += p.rotVel.y * dt;
        p.rot.z += p.rotVel.z * dt;

        const lifeRatio = THREE.MathUtils.clamp(p.life / p.maxLife, 0, 1);
        const sVal = lifeRatio < 0.3 ? lifeRatio / 0.3 : 1;
        _scratchDummy.position.copy(p.pos);
        _scratchDummy.rotation.copy(p.rot);
        _scratchDummy.scale.setScalar(sVal);
        _scratchDummy.updateMatrix();
        debrisInstanced.setMatrixAt(i, _scratchDummy.matrix);
        debrisInstanced.setColorAt(i, p.color);
      }
      if (debrisDirty) {
        debrisInstanced.instanceMatrix.needsUpdate = true;
        if (debrisInstanced.instanceColor) {
          debrisInstanced.instanceColor.needsUpdate = true;
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost,
      );
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored,
      );

      if (currentAssembly) currentAssembly.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      contactTex.dispose();
      receiverGeo.dispose();
      receiverMat.dispose();
      fireflyGeo.dispose();
      fireflyMat.dispose();
      glowTex.dispose();
      debrisGeo.dispose();
      debrisMat.dispose();
      envTex.dispose();
      controls.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneHandlesRef.current = null;
    };
  }, []);

  // Reactive updates routed cleanly to Three.js scene without re-mounting canvas
  useEffect(() => {
    sceneHandlesRef.current?.rebuildBlock(biomeId, seed, showFlora);
  }, [biomeId, seed]);

  useEffect(() => {
    sceneHandlesRef.current?.setFloraVisible(showFlora);
  }, [showFlora]);

  useEffect(() => {
    sceneHandlesRef.current?.setParticlesVisible(showParticles);
  }, [showParticles]);

  useEffect(() => {
    sceneHandlesRef.current?.setAtmosphere(atmosphere);
  }, [atmosphere]);

  useEffect(() => {
    if (resetSignal > 0) {
      sceneHandlesRef.current?.triggerCameraReset();
    }
  }, [resetSignal]);

  useEffect(() => {
    if (bounceSignal > 0) {
      sceneHandlesRef.current?.triggerBounce();
    }
  }, [bounceSignal]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0c1118] text-slate-200 p-6">
          <div className="max-w-md text-center space-y-2">
            <h2 className="font-display text-xl font-semibold">
              WebGL Context Unavailable
            </h2>
            <p className="text-sm text-slate-400">
              Hardware acceleration or WebGL2 is required to render the 3D Grass
              Block. Reload the page to restore the 3D viewport.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
