import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createAbyssExplorerRig,
  createApprenticeBellboyRig,
  createCreatorCharacterRig,
  createGrandmasterRig,
  createRunnerRig,
  createTreasureHunterRig,
  disposePlayerRig,
  ScavengerRig,
} from './models';
import { ShaftTextures } from './textures';
import { CLASS_DEFS, PlayerClassId } from './types';

const portraitCache = new Map<string, string>();

function portraitCacheKey(classId: PlayerClassId, creatorEvil: boolean): string {
  return classId === 'creator' && creatorEvil ? 'creator:evil' : classId;
}

function createMinimalShadowTextures(): { textures: ShaftTextures; dispose: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.75)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const contactShadowMap = new THREE.CanvasTexture(canvas);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  const stub = contactShadowMap;
  const textures: ShaftTextures = {
    diamondPlateMap: stub,
    concreteFloorMap: stub,
    wallPanelMap: stub,
    mineFloorMap: stub,
    mineWallMap: stub,
    hazardStripeMap: stub,
    contactShadowMap,
    particleMap: stub,
    dispose: () => {
      contactShadowMap.dispose();
    },
  };
  return {
    textures,
    dispose: () => contactShadowMap.dispose(),
  };
}

function buildRig(
  classId: PlayerClassId,
  textures: ShaftTextures,
  creatorEvil: boolean,
): ScavengerRig {
  if (classId === 'creator') {
    return createCreatorCharacterRig(textures, false, creatorEvil);
  }
  if (classId === 'rookie') {
    return createApprenticeBellboyRig(textures, false);
  }
  if (classId === 'courier') {
    return createRunnerRig(textures, false);
  }
  if (classId === 'treasure_hunter') {
    return createTreasureHunterRig(textures, false);
  }
  if (classId === 'shadow_stalker') {
    return createAbyssExplorerRig(textures, false);
  }
  return createGrandmasterRig(textures, false);
}

export function renderClassPortraits3D(
  classIds: PlayerClassId[],
  creatorEvil = false,
): Record<PlayerClassId, string> {
  const missing = classIds.filter((id) => !portraitCache.has(portraitCacheKey(id, creatorEvil)));
  if (missing.length > 0) {
    let renderer: THREE.WebGLRenderer | null = null;
    let envTex: THREE.Texture | null = null;
    const shadowTex = createMinimalShadowTextures();

    try {
      const size = 192;
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
      });
      renderer.setSize(size, size, false);
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTex = pmrem.fromScene(roomEnv, 0.04).texture;
      scene.environment = envTex;
      roomEnv.dispose();
      pmrem.dispose();

      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
      keyLight.position.set(2.4, 3.8, 3.4);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
      fillLight.position.set(-2.6, 1.8, 2.2);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xfef08a, 1.35);
      rimLight.position.set(-2.0, 2.4, -2.8);
      scene.add(rimLight);

      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);

      for (const classId of missing) {
        const def = CLASS_DEFS[classId];
        rimLight.color.set(classId === 'creator' && creatorEvil ? 0xff2a2a : def.color);

        const rig = buildRig(classId, shadowTex.textures, creatorEvil);
        rig.group.rotation.y = 0.34;
        rig.leftArm.rotation.x = 0.16;
        rig.rightArm.rotation.x = classId === 'rookie' ? -0.32 : -0.18;
        rig.leftLeg.rotation.x = -0.08;
        rig.rightLeg.rotation.x = 0.08;

        if (
          classId === 'creator' ||
          classId === 'shadow_stalker' ||
          classId === 'vip_chairman'
        ) {
          camera.position.set(0, 1.03, 2.86);
          camera.lookAt(0, 0.93, 0);
        } else {
          camera.position.set(0, 0.98, 2.55);
          camera.lookAt(0, 0.87, 0);
        }

        scene.add(rig.group);
        renderer.render(scene, camera);
        portraitCache.set(
          portraitCacheKey(classId, creatorEvil),
          renderer.domElement.toDataURL('image/png'),
        );
        scene.remove(rig.group);
        disposePlayerRig(rig);
      }
    } catch {
      // Fallback safely if offscreen WebGL context creation fails
    } finally {
      shadowTex.dispose();
      envTex?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
      }
    }
  }

  const out = {} as Record<PlayerClassId, string>;
  for (const id of classIds) {
    const cached = portraitCache.get(portraitCacheKey(id, creatorEvil));
    if (cached) out[id] = cached;
  }
  return out;
}
