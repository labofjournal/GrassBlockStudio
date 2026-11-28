import * as THREE from 'three';
import type { BiomeDefinition } from './biomes';
import {
  createRng,
  generateBlockTextures,
  type BlockTextureBundle,
} from './proceduralTextures';

export interface GrassBlockAssembly {
  group: THREE.Group;
  floraGroup: THREE.Group;
  raycastTarget: THREE.Mesh;
  textures: BlockTextureBundle;
  dispose: () => void;
}

//! Composite 6-Part Procedural Grass Block Model (THREE.Group)
export function buildGrassBlockModel(
  biome: BiomeDefinition,
  seed: number,
  maxAnisotropy: number,
  showFlora: boolean,
): GrassBlockAssembly {
  const group = new THREE.Group();
  group.name = 'GrassBlockAssembly';

  const textures = generateBlockTextures(biome, seed, maxAnisotropy);
  const rng = createRng(seed * 577 + 31);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  // ------------------------------------------------------------------
  // 1. Primary Silhouette: Core Earth / Soil Body (1.0 x 0.94 x 1.0)
  // BoxGeometry face order: +X (0), -X (1), +Y (2), -Y (3), +Z (4), -Z (5)
  // ------------------------------------------------------------------
  const coreGeo = new THREE.BoxGeometry(1, 0.94, 1);
  disposableGeometries.push(coreGeo);

  const makeSoilMat = (
    colorMap: THREE.CanvasTexture,
    bumpMap: THREE.CanvasTexture,
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.024,
      roughness: 0.88,
      metalness: 0.04,
    });
    disposableMaterials.push(mat);
    return mat;
  };

  const coreMaterials = [
    makeSoilMat(textures.sides[0].colorMap, textures.sides[0].bumpMap), // +X
    makeSoilMat(textures.sides[1].colorMap, textures.sides[1].bumpMap), // -X
    makeSoilMat(textures.topColor, textures.topBump), // +Y (hidden under turf cap)
    makeSoilMat(textures.bottomColor, textures.bottomBump), // -Y
    makeSoilMat(textures.sides[2].colorMap, textures.sides[2].bumpMap), // +Z
    makeSoilMat(textures.sides[3].colorMap, textures.sides[3].bumpMap), // -Z
  ];

  const coreMesh = new THREE.Mesh(coreGeo, coreMaterials);
  coreMesh.position.y = -0.03;
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  coreMesh.layers.enable(1);
  group.add(coreMesh);

  // ------------------------------------------------------------------
  // 2. Secondary Silhouette: Thick Sod / Turf Cap (with Snow Gloss Variant)
  // Slightly wider (1.018) to form a crisp voxel overhang rim
  // ------------------------------------------------------------------
  const capGeo = new THREE.BoxGeometry(1.018, 0.145, 1.018);
  disposableGeometries.push(capGeo);

  const turfTopMat = biome.isSnowy
    ? new THREE.MeshPhysicalMaterial({
        map: textures.topColor,
        bumpMap: textures.topBump,
        bumpScale: 0.022,
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.38,
        clearcoatRoughness: 0.28,
      })
    : new THREE.MeshStandardMaterial({
        map: textures.topColor,
        bumpMap: textures.topBump,
        bumpScale: 0.02,
        roughness: 0.78,
        metalness: 0.05,
      });
  disposableMaterials.push(turfTopMat);

  const turfSideMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(biome.grassPalette[0]),
    bumpMap: textures.topBump,
    bumpScale: 0.014,
    roughness: biome.isSnowy ? 0.48 : 0.82,
    metalness: 0.05,
  });
  disposableMaterials.push(turfSideMat);

  const capMaterials = [
    turfSideMat,
    turfSideMat,
    turfTopMat,
    turfSideMat,
    turfSideMat,
    turfSideMat,
  ];
  const capMesh = new THREE.Mesh(capGeo, capMaterials);
  capMesh.position.y = 0.43;
  capMesh.castShadow = true;
  capMesh.receiveShadow = true;
  capMesh.layers.enable(1);
  group.add(capMesh);

  // ------------------------------------------------------------------
  // 3. Secondary Detail: 3D Stepped Pixel Overhang Teeth (InstancedMesh)
  // Adds real physical voxel relief along all 4 sides matching texture
  // ------------------------------------------------------------------
  const toothUnitGeo = new THREE.BoxGeometry(1 / 16, 1 / 16, 0.018);
  disposableGeometries.push(toothUnitGeo);

  const toothMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: biome.isSnowy ? 0.46 : 0.76,
    metalness: 0.05,
  });
  disposableMaterials.push(toothMat);

  const toothTransforms: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  const dummy = new THREE.Object3D();

  const addSideTeeth = (
    sideIdx: number,
    axis: 'px' | 'nx' | 'pz' | 'nz',
  ) => {
    const profile = textures.sides[sideIdx].overhangProfile;
    for (let col = 0; col < 16; col++) {
      const depth = profile[col];
      // Add extra relief teeth where overhang dips below row 3
      const extraRows = Math.max(0, depth - 2);
      for (let r = 0; r < extraRows; r++) {
        const u = (col + 0.5) / 16 - 0.5;
        const y = 0.5 - (r + 2.5) / 16;
        dummy.rotation.set(0, 0, 0);
        if (axis === 'pz') {
          dummy.position.set(u, y, 0.506);
        } else if (axis === 'nz') {
          dummy.position.set(-u, y, -0.506);
          dummy.rotation.y = Math.PI;
        } else if (axis === 'px') {
          dummy.position.set(0.506, y, -u);
          dummy.rotation.y = Math.PI / 2;
        } else {
          dummy.position.set(-0.506, y, u);
          dummy.rotation.y = -Math.PI / 2;
        }
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        const shadeHex =
          r === extraRows - 1
            ? biome.grassDarkEdge
            : biome.grassPalette[Math.floor(rng() * biome.grassPalette.length)];
        toothTransforms.push({
          matrix: dummy.matrix.clone(),
          color: new THREE.Color(shadeHex),
        });
      }
    }
  };

  addSideTeeth(0, 'px');
  addSideTeeth(1, 'nx');
  addSideTeeth(2, 'pz');
  addSideTeeth(3, 'nz');

  if (toothTransforms.length > 0) {
    const teethMesh = new THREE.InstancedMesh(
      toothUnitGeo,
      toothMat,
      toothTransforms.length,
    );
    toothTransforms.forEach((item, idx) => {
      teethMesh.setMatrixAt(idx, item.matrix);
      teethMesh.setColorAt(idx, item.color);
    });
    teethMesh.instanceMatrix.needsUpdate = true;
    if (teethMesh.instanceColor) teethMesh.instanceColor.needsUpdate = true;
    teethMesh.computeBoundingSphere();
    teethMesh.castShadow = true;
    teethMesh.receiveShadow = true;
    teethMesh.layers.enable(1);
    group.add(teethMesh);
  }

  // ------------------------------------------------------------------
  // 4. Accent Detail: Exposed 3D Stone & Pebble Nuggets on Dirt Faces
  // Contrasting material roughness (0.52, metalness 0.16) vs soil (0.88)
  // ------------------------------------------------------------------
  const pebbleGeo = new THREE.BoxGeometry(1 / 14, 1 / 14, 0.032);
  disposableGeometries.push(pebbleGeo);

  const pebbleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.16,
  });
  disposableMaterials.push(pebbleMat);

  const pebbleCount = 8;
  const pebblesMesh = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
  const faces: Array<'px' | 'nx' | 'pz' | 'nz'> = ['px', 'nx', 'pz', 'nz'];
  for (let i = 0; i < pebbleCount; i++) {
    const face = faces[i % 4];
    const u = (rng() - 0.5) * 0.72;
    const y = -0.34 + rng() * 0.42;
    dummy.rotation.set(0, 0, 0);
    if (face === 'pz') dummy.position.set(u, y, 0.502);
    else if (face === 'nz') {
      dummy.position.set(u, y, -0.502);
      dummy.rotation.y = Math.PI;
    } else if (face === 'px') {
      dummy.position.set(0.502, y, u);
      dummy.rotation.y = Math.PI / 2;
    } else {
      dummy.position.set(-0.502, y, u);
      dummy.rotation.y = -Math.PI / 2;
    }
    const sx = 0.85 + rng() * 0.65;
    const sy = 0.75 + rng() * 0.55;
    dummy.scale.set(sx, sy, 1);
    dummy.updateMatrix();
    pebblesMesh.setMatrixAt(i, dummy.matrix);
    pebblesMesh.setColorAt(
      i,
      new THREE.Color(
        biome.stonePalette[Math.floor(rng() * biome.stonePalette.length)],
      ),
    );
  }
  pebblesMesh.instanceMatrix.needsUpdate = true;
  if (pebblesMesh.instanceColor) pebblesMesh.instanceColor.needsUpdate = true;
  pebblesMesh.computeBoundingSphere();
  pebblesMesh.castShadow = true;
  pebblesMesh.receiveShadow = true;
  pebblesMesh.layers.enable(1);
  group.add(pebblesMesh);

  // ------------------------------------------------------------------
  // 5 & 6. Surface Flora Group (Toggleable):
  //   - Instanced 3D Voxel Grass Tufts (with ±15% scale & tint variation)
  //   - Multi-Part 3D Pixel Wildflowers (Stem + 4-Petal Crown + Stamen)
  // ------------------------------------------------------------------
  const floraGroup = new THREE.Group();
  floraGroup.name = 'SurfaceFlora';
  floraGroup.visible = showFlora;

  const topSurfaceY = 0.502;

  // 5a. Voxel Grass Tufts (InstancedMesh)
  const bladeGeo = new THREE.BoxGeometry(0.032, 0.14, 0.016);
  bladeGeo.translate(0, 0.07, 0); // Pivot at bottom-center flush with top face
  disposableGeometries.push(bladeGeo);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.03,
  });
  disposableMaterials.push(bladeMat);

  const tuftClusters = 14;
  const bladesPerTuft = 3;
  const totalBlades = tuftClusters * bladesPerTuft;
  const grassInstanced = new THREE.InstancedMesh(bladeGeo, bladeMat, totalBlades);

  let bladeIdx = 0;
  for (let c = 0; c < tuftClusters; c++) {
    const cx = (rng() - 0.5) * 0.78;
    const cz = (rng() - 0.5) * 0.78;
    const baseRotY = rng() * Math.PI * 2;
    for (let b = 0; b < bladesPerTuft; b++) {
      dummy.position.set(
        cx + (rng() - 0.5) * 0.04,
        topSurfaceY - 0.004,
        cz + (rng() - 0.5) * 0.04,
      );
      dummy.rotation.set(
        (rng() - 0.5) * 0.28,
        baseRotY + (b * Math.PI) / 3,
        (rng() - 0.5) * 0.28,
      );
      const scaleH = 0.85 + rng() * 0.45;
      const scaleW = 0.85 + rng() * 0.3;
      dummy.scale.set(scaleW, scaleH, scaleW);
      dummy.updateMatrix();
      grassInstanced.setMatrixAt(bladeIdx, dummy.matrix);
      grassInstanced.setColorAt(
        bladeIdx,
        new THREE.Color(
          biome.tuftColors[Math.floor(rng() * biome.tuftColors.length)],
        ),
      );
      bladeIdx++;
    }
  }
  grassInstanced.instanceMatrix.needsUpdate = true;
  if (grassInstanced.instanceColor) grassInstanced.instanceColor.needsUpdate = true;
  grassInstanced.computeBoundingSphere();
  grassInstanced.castShadow = true;
  grassInstanced.receiveShadow = true;
  floraGroup.add(grassInstanced);

  // 5b. Multi-Part 3D Pixel Wildflowers (3 to 4 flowers)
  const stemGeo = new THREE.BoxGeometry(0.024, 0.13, 0.024);
  stemGeo.translate(0, 0.065, 0);
  const petalGeo = new THREE.BoxGeometry(0.088, 0.026, 0.036);
  const centerGeo = new THREE.BoxGeometry(0.036, 0.032, 0.036);
  disposableGeometries.push(stemGeo, petalGeo, centerGeo);

  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(biome.stemColor),
    roughness: 0.78,
    metalness: 0.02,
  });
  const centerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(biome.flowerCenter),
    roughness: 0.5,
    metalness: 0.06,
  });
  disposableMaterials.push(stemMat, centerMat);

  const flowerCount = 4;
  for (let f = 0; f < flowerCount; f++) {
    const fx = (rng() - 0.5) * 0.72;
    const fz = (rng() - 0.5) * 0.72;
    const flowerGroup = new THREE.Group();
    flowerGroup.position.set(fx, topSurfaceY - 0.002, fz);
    flowerGroup.rotation.y = rng() * Math.PI;
    const flowerScale = 0.85 + rng() * 0.3;
    flowerGroup.scale.setScalar(flowerScale);

    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.castShadow = true;
    flowerGroup.add(stem);

    const petalColor =
      biome.flowerPetals[f % biome.flowerPetals.length];
    const petalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(petalColor),
      roughness: 0.52,
      metalness: 0.04,
    });
    disposableMaterials.push(petalMat);

    const petalA = new THREE.Mesh(petalGeo, petalMat);
    petalA.position.y = 0.135;
    petalA.castShadow = true;
    flowerGroup.add(petalA);

    const petalB = new THREE.Mesh(petalGeo, petalMat);
    petalB.position.y = 0.135;
    petalB.rotation.y = Math.PI / 2;
    petalB.castShadow = true;
    flowerGroup.add(petalB);

    const stamen = new THREE.Mesh(centerGeo, centerMat);
    stamen.position.y = 0.145;
    stamen.castShadow = true;
    flowerGroup.add(stamen);

    floraGroup.add(flowerGroup);
  }

  group.add(floraGroup);

  // Invisible raycast proxy box on layer 1 for rock-solid click picking
  const proxyGeo = new THREE.BoxGeometry(1.03, 1.03, 1.03);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  disposableGeometries.push(proxyGeo);
  disposableMaterials.push(proxyMat);

  const raycastTarget = new THREE.Mesh(proxyGeo, proxyMat);
  raycastTarget.layers.set(1);
  group.add(raycastTarget);

  return {
    group,
    floraGroup,
    raycastTarget,
    textures,
    dispose: () => {
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      textures.dispose();
    },
  };
}
