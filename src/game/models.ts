import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ShaftTextures } from './textures';
import { BadgeDefinition, EquippedInventoryItem, FoodMutation, LootType, MUTATION_DEFS, PlayerClassId } from './types';

export interface ElevatorRig {
  group: THREE.Group;
  gateMesh: THREE.Mesh;
  beaconLight: THREE.PointLight;
  beaconMat: THREE.MeshStandardMaterial;
  leverPivot: THREE.Group;
  leverBulbMat: THREE.MeshStandardMaterial;
  hopperFillMesh: THREE.Mesh;
  hopperPadMat: THREE.MeshBasicMaterial;
  cables: THREE.Mesh[];
}

export function createElevatorRig(textures: ShaftTextures): ElevatorRig {
  const group = new THREE.Group();

  const woodDark = new THREE.MeshStandardMaterial({
    color: 0x3b1e13,
    roughness: 0.56,
    metalness: 0.14,
  });
  const brassTrim = new THREE.MeshStandardMaterial({
    color: 0xd4a348,
    roughness: 0.28,
    metalness: 0.86,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.diamondPlateMap,
    roughness: 0.48,
    metalness: 0.25,
  });
  const gateTrimMat = new THREE.MeshStandardMaterial({
    map: textures.hazardStripeMap,
    roughness: 0.42,
    metalness: 0.45,
  });
  const brassCageMat = new THREE.MeshStandardMaterial({
    color: 0xb68635,
    roughness: 0.35,
    metalness: 0.82,
    wireframe: true,
  });

  // 1. Mahogany & crimson-runner hotel elevator floor deck (4.6 x 4.6)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, 4.6), deckMat);
  deck.position.y = -0.12;
  deck.receiveShadow = true;
  group.add(deck);

  // Brass threshold strip at South (+Z) entry
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.04, 0.36), brassTrim);
  threshold.position.set(0, 0.015, 2.08);
  threshold.receiveShadow = true;
  group.add(threshold);

  // Glowing Cash-In Pad inside elevator
  const hopperPadMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const hopperPad = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.25, 28), hopperPadMat);
  hopperPad.rotation.x = -Math.PI / 2;
  hopperPad.position.set(-1.1, 0.03, -0.75);
  group.add(hopperPad);

  // 2. 4 Mahogany corner posts with brass capitals
  const postGeo = new THREE.BoxGeometry(0.24, 3.6, 0.24);
  [
    [-2.18, -2.18],
    [2.18, -2.18],
    [-2.18, 2.18],
    [2.18, 2.18],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, woodDark);
    post.position.set(px, 1.8, pz);
    post.castShadow = true;
    group.add(post);
  });

  // 3. Back/Side brass cage lattice & mahogany wainscoting kickplates
  const backKick = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.95, 0.14), woodDark);
  backKick.position.set(0, 0.475, -2.18);
  group.add(backKick);

  [-2.18, 2.18].forEach((sx) => {
    const sideKick = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 4.3), woodDark);
    sideKick.position.set(sx, 0.475, 0);
    group.add(sideKick);

    const sideGrille = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.3, 6, 4), brassCageMat);
    sideGrille.position.set(sx, 2.15, 0);
    sideGrille.rotation.y = Math.PI / 2;
    group.add(sideGrille);
  });

  const backGrille = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.3, 6, 4), brassCageMat);
  backGrille.position.set(0, 2.15, -2.18);
  group.add(backGrille);

  // 4. Coffered Mahogany Ceiling & Brass Suspension Cables
  const roofFrame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 4.6), woodDark);
  roofFrame.position.y = 3.62;
  roofFrame.castShadow = true;
  group.add(roofFrame);

  const cableGeo = new THREE.CylinderGeometry(0.04, 0.04, 18, 6);
  const cables: THREE.Mesh[] = [];
  [
    [-1.4, -1.4],
    [1.4, -1.4],
    [-1.4, 1.4],
    [1.4, 1.4],
  ].forEach(([cx, cz]) => {
    const cable = new THREE.Mesh(cableGeo, brassTrim);
    cable.position.set(cx, 12.6, cz);
    group.add(cable);
    cables.push(cable);
  });

  // Warm Vintage Hotel Ceiling Chandelier Globe
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffe29a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const beaconDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), beaconMat);
  beaconDome.position.set(0, 3.36, 0);
  group.add(beaconDome);

  const beaconLight = new THREE.PointLight(0xffbe66, 4.8, 20, 1.2);
  beaconLight.position.set(0, 3.15, 0);
  group.add(beaconLight);

  // 5. Sliding Ornate Brass & Mahogany Hotel Gate (South +Z)
  const gateMesh = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.2, 0.1), gateTrimMat);
  gateMesh.position.set(0, 1.15, 2.14);
  gateMesh.castShadow = true;
  group.add(gateMesh);

  // 6. Room-Service Cash-In Counter (Back-Left corner of elevator)
  const hopperGroup = new THREE.Group();
  hopperGroup.position.set(-1.42, 0, -1.52);
  const hopperBody = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.85), woodDark);
  hopperBody.position.y = 0.475;
  hopperBody.castShadow = true;
  hopperGroup.add(hopperBody);

  const hopperRim = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 0.95), brassTrim);
  hopperRim.position.y = 0.98;
  hopperGroup.add(hopperRim);

  const hopperFillMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.88, 0.56, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    }),
  );
  hopperFillMesh.position.set(0, 0.45, 0.44);
  hopperGroup.add(hopperFillMesh);
  group.add(hopperGroup);

  // 7. Antique Brass Floor Lever Console (Back-Right corner of elevator)
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(1.48, 0, -1.52);
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.15, 0.65), woodDark);
  pedestal.position.y = 0.575;
  pedestal.castShadow = true;
  consoleGroup.add(pedestal);

  const leverBulbMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), leverBulbMat);
  bulb.position.set(0, 1.24, -0.15);
  consoleGroup.add(bulb);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, 1.15, 0.08);
  const leverStick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.58, 8), brassTrim);
  leverStick.position.y = 0.29;
  leverPivot.add(leverStick);
  const leverHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), leverBulbMat);
  leverHandle.rotation.z = Math.PI / 2;
  leverHandle.position.y = 0.58;
  leverPivot.add(leverHandle);
  leverPivot.rotation.x = -0.45;
  consoleGroup.add(leverPivot);

  group.add(consoleGroup);

  return {
    group,
    gateMesh,
    beaconLight,
    beaconMat,
    leverPivot,
    leverBulbMat,
    hopperFillMesh,
    hopperPadMat,
    cables,
  };
}

export interface ScavengerRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
  flashlight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  cargoSlots: THREE.Mesh[];
  heldCrucifix?: THREE.Group;
  heldBandage?: THREE.Group;
  pincerJawL?: THREE.Group;
  pincerJawR?: THREE.Group;
}

export function createHeldCrucifixMesh(scale = 1): THREE.Group {
  const grp = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.65,
    roughness: 0.24,
    metalness: 0.82,
  });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.4,
  });
  const vBeam = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.23, 0.024), goldMat);
  vBeam.position.y = 0.04;
  const hBeam = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.036, 0.024), goldMat);
  hBeam.position.y = 0.085;
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), runeMat);
  coreGem.position.set(0, 0.085, 0.014);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.062, 0.006, 6, 20),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  halo.position.set(0, 0.085, -0.006);
  grp.add(vBeam, hBeam, coreGem, halo);
  grp.scale.setScalar(scale);
  return grp;
}

export function createHeldBandageMesh(scale = 1): THREE.Group {
  const grp = new THREE.Group();
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0x0f172a,
    emissiveIntensity: 0.08,
    roughness: 0.82,
    metalness: 0.05,
  });
  const crossMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.75,
    roughness: 0.35,
  });
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.084, 14), clothMat);
  roll.rotation.z = Math.PI / 2;
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.012, 0.078), clothMat);
  strap.position.set(0, -0.026, 0.024);
  const medV = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.044, 0.008), crossMat);
  medV.position.set(0, 0.004, 0.04);
  const medH = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.016, 0.008), crossMat);
  medH.position.set(0, 0.004, 0.04);
  grp.add(roll, strap, medV, medH);
  grp.scale.setScalar(scale);
  return grp;
}

export function setRigEquippedProp(rig: ScavengerRig, item: EquippedInventoryItem): void {
  if (!rig.heldCrucifix && !rig.heldBandage) {
    const crucifix = createHeldCrucifixMesh(1.35);
    crucifix.position.set(0, -0.76, 0.16);
    crucifix.rotation.x = Math.PI * 0.42;
    crucifix.visible = false;
    rig.rightArm.add(crucifix);
    rig.heldCrucifix = crucifix;

    const bandage = createHeldBandageMesh(1.35);
    bandage.position.set(0, -0.74, 0.12);
    bandage.visible = false;
    rig.rightArm.add(bandage);
    rig.heldBandage = bandage;
  }
  if (rig.heldCrucifix) rig.heldCrucifix.visible = item === 'crucifix';
  if (rig.heldBandage) rig.heldBandage.visible = item === 'bandage';
}

export function createScavengerRig(
  textures: ShaftTextures,
  suitColorHex = 0xd97724,
  enableLight = true,
): ScavengerRig {
  const group = new THREE.Group();

  const shGeo = new THREE.PlaneGeometry(1.2, 1.2);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(
    shGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );
  sh.position.y = 0.025;
  group.add(sh);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const suitMat = new THREE.MeshStandardMaterial({
    color: suitColorHex,
    roughness: 0.65,
    metalness: 0.1,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x333c46,
    roughness: 0.38,
    metalness: 0.72,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1c2126,
    roughness: 0.85,
    metalness: 0.2,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.25,
    roughness: 0.12,
    metalness: 0.3,
  });

  const legGeo = new THREE.CapsuleGeometry(0.11, 0.28, 4, 8);
  const bootGeo = new THREE.BoxGeometry(0.22, 0.16, 0.3);

  const leftLeg = new THREE.Mesh(legGeo, suitMat);
  leftLeg.position.set(-0.15, 0.34, 0);
  leftLeg.castShadow = true;
  const lb = new THREE.Mesh(bootGeo, bootMat);
  lb.position.set(0, -0.22, 0.04);
  leftLeg.add(lb);
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, suitMat);
  rightLeg.position.set(0.15, 0.34, 0);
  rightLeg.castShadow = true;
  const rb = new THREE.Mesh(bootGeo, bootMat);
  rb.position.set(0, -0.22, 0.04);
  rightLeg.add(rb);
  bodyPivot.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.58, 0.34), suitMat);
  torso.position.y = 0.78;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.38), armorMat);
  chestPlate.position.y = 0.82;
  bodyPivot.add(chestPlate);

  // Insulated Delivery Backpack + Dynamic Food Box Slots
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.28), armorMat);
  pack.position.set(0, 0.82, -0.28);
  pack.castShadow = true;
  bodyPivot.add(pack);

  const cargoSlots: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.09, 0.2),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2,
      }),
    );
    box.position.set(0, 0.58 + i * 0.105, -0.44);
    box.visible = false;
    bodyPivot.add(box);
    cargoSlots.push(box);
  }

  const head = new THREE.Group();
  head.position.set(0, 1.24, 0);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), suitMat);
  helmet.castShadow = true;
  head.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.16), visorMat);
  visor.position.set(0, 0.02, 0.18);
  head.add(visor);

  const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.14, 8), armorMat);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.22, 0.18);
  head.add(lampHousing);
  bodyPivot.add(head);

  const flashlight = new THREE.SpotLight(0xfff1d6, enableLight ? 20 : 0, 28, Math.PI / 3.8, 0.48, 1.15);
  flashlight.position.set(0, 1.32, 0.25);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.25, 10);
  if (enableLight) {
    group.add(flashlight);
    group.add(flashlightTarget);
  }
  flashlight.target = flashlightTarget;

  const armGeo = new THREE.BoxGeometry(0.18, 0.48, 0.2);
  const armCuffGeo = new THREE.BoxGeometry(0.186, 0.11, 0.206);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.37, 1.0, 0);
  const lam = new THREE.Mesh(armGeo, suitMat);
  lam.position.y = -0.21;
  lam.castShadow = true;
  const lcuff = new THREE.Mesh(armCuffGeo, armorMat);
  lcuff.position.y = -0.39;
  leftArm.add(lam, lcuff);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 1.0, 0);
  const ram = new THREE.Mesh(armGeo, suitMat);
  ram.position.y = -0.21;
  ram.castShadow = true;
  const rcuff = new THREE.Mesh(armCuffGeo, armorMat);
  rcuff.position.y = -0.39;
  rightArm.add(ram, rcuff);
  bodyPivot.add(rightArm);

  return {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    flashlight,
    flashlightTarget,
    cargoSlots,
  };
}

/**
 * Shared Geometry & Material Cache for 5 Distinct 3D Food Models + Mutation Variants
 */
export class FoodAssetCache {
  private templates = new Map<string, THREE.Group>();
  private disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.buildTemplates();
  }

  private track<T extends { dispose: () => void }>(obj: T): T {
    this.disposables.push(obj);
    return obj;
  }

  private buildTemplates(): void {
    const plateMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xc8ced6, metalness: 0.22, roughness: 0.45 }),
    );
    const plateGeo = this.track(new THREE.CylinderGeometry(0.32, 0.26, 0.035, 14));

    // 1. Fresh Apple
    {
      const g = new THREE.Group();
      const bodyGeo = this.track(new THREE.SphereGeometry(0.21, 12, 10));
      const stemGeo = this.track(new THREE.CylinderGeometry(0.02, 0.025, 0.12, 6));
      const leafGeo = this.track(new THREE.SphereGeometry(0.075, 6, 6));
      const appleMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0xba2532, roughness: 0.34, metalness: 0.04 }),
      );
      const stemMat = this.track(new THREE.MeshStandardMaterial({ color: 0x4d301b, roughness: 0.88 }));
      const leafMat = this.track(new THREE.MeshStandardMaterial({ color: 0x3b8c52, roughness: 0.65 }));

      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.y = 0.04;
      const body = new THREE.Mesh(bodyGeo, appleMat);
      body.scale.set(1.05, 0.94, 1.05);
      body.position.y = 0.23;
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 0.46;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.scale.set(1.4, 0.35, 0.8);
      leaf.position.set(0.08, 0.48, 0);
      leaf.rotation.z = 0.4;
      g.add(plate, body, stem, leaf);
      this.templates.set('apple_normal', g);
    }

    // 2. Double Burger
    {
      const g = new THREE.Group();
      const bunMat = this.track(new THREE.MeshStandardMaterial({ color: 0xc28035, roughness: 0.76 }));
      const pattyMat = this.track(new THREE.MeshStandardMaterial({ color: 0x4d2716, roughness: 0.88 }));
      const cheeseMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd9a818, roughness: 0.48 }));
      const lettuceMat = this.track(new THREE.MeshStandardMaterial({ color: 0x3f9c5b, roughness: 0.7 }));

      const botBun = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.25, 0.23, 0.09, 14)),
        bunMat,
      );
      botBun.position.y = 0.1;
      const patty = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 14)),
        pattyMat,
      );
      patty.position.y = 0.18;
      const cheese = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.41, 0.03, 0.41)),
        cheeseMat,
      );
      cheese.position.y = 0.24;
      cheese.rotation.y = 0.35;
      const lettuce = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.19, 0.05, 6, 14)),
        lettuceMat,
      );
      lettuce.rotation.x = Math.PI / 2;
      lettuce.position.y = 0.28;
      const topBun = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.25, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
        bunMat,
      );
      topBun.position.y = 0.29;

      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.y = 0.035;
      g.add(plate, botBun, patty, cheese, lettuce, topBun);
      this.templates.set('burger_normal', g);
    }

    // 3. Pepperoni Pizza
    {
      const g = new THREE.Group();
      const crustMat = this.track(new THREE.MeshStandardMaterial({ color: 0xc28640, roughness: 0.8 }));
      const cheeseMat = this.track(new THREE.MeshStandardMaterial({ color: 0xdfb938, roughness: 0.5 }));
      const pepMat = this.track(new THREE.MeshStandardMaterial({ color: 0xb52121, roughness: 0.6 }));

      const base = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 16)),
        crustMat,
      );
      base.position.y = 0.06;
      const rim = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.33, 0.045, 6, 16)),
        crustMat,
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.09;
      const cheese = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 16)),
        cheeseMat,
      );
      cheese.position.y = 0.095;

      const pepGeo = this.track(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 8));
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        const pep = new THREE.Mesh(pepGeo, pepMat);
        pep.position.set(Math.cos(a) * 0.16, 0.11, Math.sin(a) * 0.16);
        g.add(pep);
      }
      g.add(base, rim, cheese);
      this.templates.set('pizza_normal', g);
    }

    // 4. Roast Chicken Platter
    {
      const g = new THREE.Group();
      const roastMat = this.track(new THREE.MeshStandardMaterial({ color: 0xa85517, roughness: 0.55 }));
      const boneMat = this.track(new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.65 }));

      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.scale.set(1.12, 1, 1.12);
      plate.position.y = 0.04;

      const body = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.22, 12, 10)), roastMat);
      body.scale.set(1.12, 0.82, 1.35);
      body.position.y = 0.2;

      const drumGeo = this.track(new THREE.CapsuleGeometry(0.07, 0.15, 4, 8));
      const boneGeo = this.track(new THREE.CylinderGeometry(0.025, 0.025, 0.11, 6));
      [-1, 1].forEach((side) => {
        const drum = new THREE.Mesh(drumGeo, roastMat);
        drum.position.set(side * 0.2, 0.18, 0.11);
        drum.rotation.z = side * 0.4;
        drum.rotation.x = 0.6;
        g.add(drum);

        const bone = new THREE.Mesh(boneGeo, boneMat);
        bone.position.set(side * 0.25, 0.22, 0.22);
        bone.rotation.x = 0.9;
        g.add(bone);
      });

      g.add(plate, body);
      this.templates.set('chicken_normal', g);
    }

    // 5. Golden Cake
    {
      const g = new THREE.Group();
      const creamMat = this.track(new THREE.MeshStandardMaterial({ color: 0xede2e4, roughness: 0.6 }));
      const goldMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0xc9962c, metalness: 0.55, roughness: 0.38 }),
      );
      const berryMat = this.track(new THREE.MeshStandardMaterial({ color: 0xbe183d, roughness: 0.42 }));
      const flameMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0xfde68a,
          roughness: 0.4,
        }),
      );

      const plate = new THREE.Mesh(plateGeo, goldMat);
      plate.position.y = 0.04;
      const tier1 = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.29, 0.29, 0.2, 16)),
        creamMat,
      );
      tier1.position.y = 0.16;
      const tier2 = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16)),
        creamMat,
      );
      tier2.position.y = 0.34;
      const trim = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.21, 0.028, 6, 16)),
        goldMat,
      );
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.27;

      const candle = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 6)),
        goldMat,
      );
      candle.position.y = 0.48;
      const flame = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.04, 6, 6)), flameMat);
      flame.position.y = 0.57;

      const berryGeo = this.track(new THREE.SphereGeometry(0.04, 6, 6));
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const b = new THREE.Mesh(berryGeo, berryMat);
        b.position.set(Math.cos(a) * 0.14, 0.43, Math.sin(a) * 0.14);
        g.add(b);
      }

      g.add(plate, tier1, tier2, trim, candle, flame);
      this.templates.set('cake_normal', g);
    }

    // 6. Butter Croissant
    {
      const g = new THREE.Group();
      const pastryMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd18a32, roughness: 0.68 }));
      const glazeMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe8ab48, roughness: 0.45 }));

      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.y = 0.035;
      const crescent = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.18, 0.075, 8, 12, Math.PI * 1.28)),
        pastryMat,
      );
      crescent.rotation.x = Math.PI / 2;
      crescent.rotation.z = -Math.PI * 0.14;
      crescent.position.set(0, 0.11, 0.02);
      const centerPuff = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.11, 10, 8)), glazeMat);
      centerPuff.scale.set(1.25, 0.78, 0.95);
      centerPuff.position.set(0, 0.13, -0.14);

      g.add(plate, crescent, centerPuff);
      this.templates.set('croissant_normal', g);
    }

    // 7. Strawberry Glazed Donut
    {
      const g = new THREE.Group();
      const doughMat = this.track(new THREE.MeshStandardMaterial({ color: 0xc98842, roughness: 0.72 }));
      const icingMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe66596, roughness: 0.32 }));
      const sprinkleMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.35 }));

      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.y = 0.035;
      const ring = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.18, 0.085, 10, 18)), doughMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;
      const icing = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.18, 0.075, 8, 18, Math.PI * 2)),
        icingMat,
      );
      icing.rotation.x = Math.PI / 2;
      icing.position.y = 0.145;
      icing.scale.set(1.01, 1.01, 0.7);

      const sprGeo = this.track(new THREE.BoxGeometry(0.045, 0.02, 0.018));
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const spr = new THREE.Mesh(sprGeo, sprinkleMat);
        spr.position.set(Math.cos(a) * 0.18, 0.2, Math.sin(a) * 0.18);
        spr.rotation.y = a + 0.6;
        g.add(spr);
      }
      g.add(plate, ring, icing);
      this.templates.set('donut_normal', g);
    }

    // 8. Club Sandwich
    {
      const g = new THREE.Group();
      const toastMat = this.track(new THREE.MeshStandardMaterial({ color: 0xc98c44, roughness: 0.78 }));
      const hamMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd96b70, roughness: 0.62 }));
      const vegMat = this.track(new THREE.MeshStandardMaterial({ color: 0x4ca64e, roughness: 0.7 }));
      const cheeseMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));

      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.y = 0.035;
      const breadGeo = this.track(new THREE.BoxGeometry(0.36, 0.045, 0.32));
      const fillGeo = this.track(new THREE.BoxGeometry(0.34, 0.032, 0.3));

      const b1 = new THREE.Mesh(breadGeo, toastMat);
      b1.position.y = 0.08;
      const ham = new THREE.Mesh(fillGeo, hamMat);
      ham.position.y = 0.118;
      const veg = new THREE.Mesh(fillGeo, vegMat);
      veg.position.y = 0.15;
      const b2 = new THREE.Mesh(breadGeo, toastMat);
      b2.position.y = 0.188;
      const chz = new THREE.Mesh(fillGeo, cheeseMat);
      chz.position.y = 0.224;
      const b3 = new THREE.Mesh(breadGeo, toastMat);
      b3.position.y = 0.262;
      g.rotation.y = 0.25;
      g.add(plate, b1, ham, veg, b2, chz, b3);
      this.templates.set('sandwich_normal', g);
    }

    // 9. Salmon Sushi Set
    {
      const g = new THREE.Group();
      const boardMat = this.track(new THREE.MeshStandardMaterial({ color: 0x261812, roughness: 0.7 }));
      const riceMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.85 }));
      const salmonMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf4694a, roughness: 0.36 }));
      const noriMat = this.track(new THREE.MeshStandardMaterial({ color: 0x162419, roughness: 0.85 }));

      const board = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.56, 0.05, 0.36)), boardMat);
      board.position.y = 0.04;
      g.add(board);

      const riceGeo = this.track(new THREE.BoxGeometry(0.13, 0.075, 0.22));
      const fishGeo = this.track(new THREE.BoxGeometry(0.145, 0.035, 0.25));
      const bandGeo = this.track(new THREE.BoxGeometry(0.15, 0.105, 0.045));
      [-0.16, 0, 0.16].forEach((ox) => {
        const rice = new THREE.Mesh(riceGeo, riceMat);
        rice.position.set(ox, 0.105, 0);
        const fish = new THREE.Mesh(fishGeo, salmonMat);
        fish.position.set(ox, 0.155, 0);
        const band = new THREE.Mesh(bandGeo, noriMat);
        band.position.set(ox, 0.125, 0);
        g.add(rice, fish, band);
      });
      this.templates.set('sushi_normal', g);
    }

    // 10. Hot Ramen Bowl
    {
      const g = new THREE.Group();
      const bowlMat = this.track(new THREE.MeshStandardMaterial({ color: 0x8f1d24, roughness: 0.35 }));
      const brothMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd99b38, roughness: 0.2 }));
      const noodleMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfce788, roughness: 0.72 }));
      const eggMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
      const yolkMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }));
      const stickMat = this.track(new THREE.MeshStandardMaterial({ color: 0x422614, roughness: 0.65 }));

      const bowl = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.29, 0.16, 0.22, 16)),
        bowlMat,
      );
      bowl.position.y = 0.12;
      const broth = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16)),
        brothMat,
      );
      broth.position.y = 0.21;
      const noodles = new THREE.Mesh(
        this.track(new THREE.TorusGeometry(0.12, 0.045, 6, 14)),
        noodleMat,
      );
      noodles.rotation.x = Math.PI / 2;
      noodles.position.y = 0.23;
      const egg = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.065, 8, 8)), eggMat);
      egg.scale.set(1.1, 0.45, 0.85);
      egg.position.set(0.11, 0.23, 0.06);
      const yolk = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.032, 6, 6)), yolkMat);
      yolk.position.set(0.11, 0.255, 0.06);
      const stickGeo = this.track(new THREE.CylinderGeometry(0.01, 0.015, 0.5, 6));
      const stick1 = new THREE.Mesh(stickGeo, stickMat);
      stick1.rotation.z = Math.PI / 2;
      stick1.rotation.y = 0.18;
      stick1.position.set(0.06, 0.27, -0.08);
      const stick2 = new THREE.Mesh(stickGeo, stickMat);
      stick2.rotation.z = Math.PI / 2;
      stick2.rotation.y = 0.24;
      stick2.position.set(0.06, 0.27, -0.04);

      g.add(bowl, broth, noodles, egg, yolk, stick1, stick2);
      this.templates.set('ramen_normal', g);
    }

    // 11. T-Bone Steak
    {
      const g = new THREE.Group();
      const skilletMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0x1e2229, metalness: 0.65, roughness: 0.55 }),
      );
      const meatMat = this.track(new THREE.MeshStandardMaterial({ color: 0x6e2318, roughness: 0.62 }));
      const searMat = this.track(new THREE.MeshStandardMaterial({ color: 0x3b120b, roughness: 0.8 }));
      const butterMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.35 }));

      const pan = new THREE.Mesh(
        this.track(new THREE.CylinderGeometry(0.34, 0.3, 0.05, 16)),
        skilletMat,
      );
      pan.position.y = 0.045;
      const slab = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 12)), meatMat);
      slab.scale.set(1.22, 1, 0.85);
      slab.position.y = 0.115;
      const grill1 = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.42, 0.015, 0.03)), searMat);
      grill1.position.set(0, 0.165, -0.05);
      grill1.rotation.y = 0.35;
      const grill2 = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.42, 0.015, 0.03)), searMat);
      grill2.position.set(0, 0.165, 0.06);
      grill2.rotation.y = 0.35;
      const butter = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.09, 0.05, 0.09)), butterMat);
      butter.position.set(0.02, 0.185, 0);
      butter.rotation.y = 0.5;

      g.add(pan, slab, grill1, grill2, butter);
      this.templates.set('steak_normal', g);
    }

    // 12. Lobster Platter
    {
      const g = new THREE.Group();
      const shellMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd9381e, roughness: 0.38 }));
      const lemonMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.48 }));

      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.scale.set(1.25, 1, 1.05);
      plate.position.y = 0.04;
      const body = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.11, 0.24, 4, 10)), shellMat);
      body.rotation.z = Math.PI / 2;
      body.position.set(-0.02, 0.14, 0);
      const tail = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.14, 0.045, 0.22)), shellMat);
      tail.position.set(0.24, 0.12, 0);
      const clawGeo = this.track(new THREE.SphereGeometry(0.085, 8, 8));
      [-1, 1].forEach((side) => {
        const claw = new THREE.Mesh(clawGeo, shellMat);
        claw.scale.set(1.4, 0.72, 0.9);
        claw.position.set(-0.24, 0.13, side * 0.14);
        claw.rotation.y = side * 0.45;
        g.add(claw);
      });
      const lemon = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 10)), lemonMat);
      lemon.position.set(0.05, 0.08, 0.2);

      g.add(plate, body, tail, lemon);
      this.templates.set('lobster_normal', g);
    }

    // Build cached mutation variants for all 12 food types
    const mutations: FoodMutation[] = ['golden', 'emerald', 'crimson', 'cosmic'];
    const baseTypes: LootType[] = [
      'apple',
      'croissant',
      'donut',
      'sandwich',
      'burger',
      'sushi',
      'ramen',
      'pizza',
      'steak',
      'chicken',
      'lobster',
      'cake',
    ];
    const tintColor = new THREE.Color();

    for (const m of mutations) {
      const mDef = MUTATION_DEFS[m];
      tintColor.setHex(mDef.tintHex);

      for (const ft of baseTypes) {
        const base = this.templates.get(`${ft}_normal`);
        if (!base) continue;
        const variant = base.clone();
        const matMap = new Map<THREE.Material, THREE.Material>();

        variant.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            let newMat = matMap.get(child.material);
            if (!newMat) {
              const cloned = child.material.clone();
              cloned.color.lerp(tintColor, 0.62);
              cloned.metalness = Math.max(cloned.metalness, mDef.metalness);
              cloned.roughness = mDef.roughness;
              cloned.emissive.setHex(mDef.tintHex);
              cloned.emissiveIntensity = m === 'cosmic' ? 0.18 : 0.08;
              this.track(cloned);
              matMap.set(child.material, cloned);
              newMat = cloned;
            }
            child.material = newMat;
          }
        });
        this.templates.set(`${ft}_${m}`, variant);
      }
    }
  }

  public spawn(type: LootType, mutation: FoodMutation = 'normal'): THREE.Group {
    const tpl = this.templates.get(`${type}_${mutation}`) ?? this.templates.get(`${type}_normal`);
    return tpl ? tpl.clone() : new THREE.Group();
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

export interface DoorRig {
  group: THREE.Group;
  doorPivot: THREE.Group;
  lockMesh: THREE.Mesh | null;
}

export interface DrawerRig {
  group: THREE.Group;
  slideGroup: THREE.Group;
  keyMesh: THREE.Mesh;
  coinMesh: THREE.Group;
}

export interface HidingCabinetRig {
  group: THREE.Group;
  doorPivot: THREE.Group;
}

/**
 * Shared Geometry & Material Cache for Interactive Hotel Doors & Sliding Drawers
 */
export class HotelInteractiveCache {
  private disposables: Array<{ dispose: () => void }> = [];

  private lintelGeo!: THREE.BoxGeometry;
  private handleGeo!: THREE.BoxGeometry;
  private plaqueGeo!: THREE.BoxGeometry;
  private lockGeo!: THREE.BoxGeometry;

  private doorWoodMat!: THREE.MeshStandardMaterial;
  private mineDoorMat!: THREE.MeshStandardMaterial;
  private hiddenDoorWoodMat!: THREE.MeshStandardMaterial;
  private greenDoorWoodMat!: THREE.MeshStandardMaterial;
  private wallLintelMat!: THREE.MeshStandardMaterial;
  private mineLintelMat!: THREE.MeshStandardMaterial;
  private brassMat!: THREE.MeshStandardMaterial;
  private ironMat!: THREE.MeshStandardMaterial;
  private crimsonLockMat!: THREE.MeshStandardMaterial;
  private greenPlaqueMat!: THREE.MeshStandardMaterial;
  private numberMats = new Map<number, THREE.MeshBasicMaterial>();
  private numberGeo!: THREE.BufferGeometry;
  private doorWoodGeo!: THREE.BufferGeometry;

  private cabinetShellGeo!: THREE.BufferGeometry;
  private drawerFaceGeo!: THREE.BoxGeometry;
  private drawerTrayGeo!: THREE.BoxGeometry;
  private knobGeo!: THREE.SphereGeometry;
  private keyShaftGeo!: THREE.BoxGeometry;

  private cabinetWoodMat!: THREE.MeshStandardMaterial;
  private drawerInnerMat!: THREE.MeshStandardMaterial;
  private keyGoldMat!: THREE.MeshStandardMaterial;
  private coinDiscGeo!: THREE.CylinderGeometry;
  private coinCoreGeo!: THREE.CylinderGeometry;
  private coinGoldMat!: THREE.MeshStandardMaterial;
  private coinGemMat!: THREE.MeshStandardMaterial;

  private hideBackGeo!: THREE.BoxGeometry;
  private hideSidesGeo!: THREE.BufferGeometry;
  private hideIronFrameGeo!: THREE.BufferGeometry;
  private hideDoorWoodGeo!: THREE.BufferGeometry;
  private hideWoodMat!: THREE.MeshStandardMaterial;

  constructor(textures: ShaftTextures) {
    const t = <T extends { dispose: () => void }>(obj: T): T => {
      this.disposables.push(obj);
      return obj;
    };
    const mergeAndTrack = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
      const merged = mergeGeometries(parts, false);
      parts.forEach((p) => p.dispose());
      if (!merged) {
        return t(new THREE.BoxGeometry(0.1, 0.1, 0.1));
      }
      return t(merged);
    };

    this.lintelGeo = t(new THREE.BoxGeometry(1.56, 1.0, 0.56));
    const doorSlabTmp = new THREE.BoxGeometry(1.48, 2.55, 0.11);
    doorSlabTmp.translate(0.74, 1.275, 0);
    const doorUpperTmp = new THREE.BoxGeometry(1.06, 0.9, 0.13);
    doorUpperTmp.translate(0.74, 1.85, 0);
    const doorLowerTmp = new THREE.BoxGeometry(1.06, 0.9, 0.13);
    doorLowerTmp.translate(0.74, 0.72, 0);
    this.doorWoodGeo = mergeAndTrack([doorSlabTmp, doorUpperTmp, doorLowerTmp]);

    this.handleGeo = t(new THREE.BoxGeometry(0.16, 0.05, 0.2));
    this.plaqueGeo = t(new THREE.BoxGeometry(0.38, 0.19, 0.14));
    this.lockGeo = t(new THREE.BoxGeometry(0.22, 0.28, 0.22));
    const numFrontTmp = new THREE.PlaneGeometry(0.36, 0.17);
    numFrontTmp.translate(0.74, 1.72, 0.075);
    const numBackTmp = new THREE.PlaneGeometry(0.36, 0.17);
    numBackTmp.rotateY(Math.PI);
    numBackTmp.translate(0.74, 1.72, -0.075);
    this.numberGeo = mergeAndTrack([numFrontTmp, numBackTmp]);

    this.doorWoodMat = t(
      new THREE.MeshStandardMaterial({ color: 0x4b2416, roughness: 0.52, metalness: 0.12 }),
    );
    this.mineDoorMat = t(
      new THREE.MeshStandardMaterial({ color: 0x38281c, roughness: 0.72, metalness: 0.34 }),
    );
    this.hiddenDoorWoodMat = t(
      new THREE.MeshStandardMaterial({ color: 0x5c1824, roughness: 0.42, metalness: 0.2 }),
    );
    this.greenDoorWoodMat = t(
      new THREE.MeshStandardMaterial({
        color: 0x15803d,
        emissive: 0x052e16,
        emissiveIntensity: 0.35,
        roughness: 0.44,
        metalness: 0.16,
      }),
    );
    this.wallLintelMat = t(
      new THREE.MeshStandardMaterial({
        map: textures.wallPanelMap,
        color: 0x6b3a3a,
        roughness: 0.72,
        metalness: 0.14,
      }),
    );
    this.mineLintelMat = t(
      new THREE.MeshStandardMaterial({
        map: textures.mineWallMap,
        color: 0x464e58,
        roughness: 0.85,
        metalness: 0.15,
      }),
    );
    this.brassMat = t(
      new THREE.MeshStandardMaterial({ color: 0xd9a74a, roughness: 0.28, metalness: 0.85 }),
    );
    this.ironMat = t(
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.48, metalness: 0.78 }),
    );
    this.crimsonLockMat = t(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xb45309,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.85,
      }),
    );
    this.greenPlaqueMat = t(
      new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x16a34a,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.72,
      }),
    );

    const cabBodyTmp = new THREE.BoxGeometry(1.5, 0.95, 0.56);
    cabBodyTmp.translate(0, 0.475, 0);
    const cabTopTmp = new THREE.BoxGeometry(1.58, 0.08, 0.62);
    cabTopTmp.translate(0, 0.98, 0);
    const cabLowerTmp = new THREE.BoxGeometry(1.34, 0.28, 0.06);
    cabLowerTmp.translate(0, 0.28, 0.28);
    this.cabinetShellGeo = mergeAndTrack([cabBodyTmp, cabTopTmp, cabLowerTmp]);
    this.drawerFaceGeo = t(new THREE.BoxGeometry(1.34, 0.28, 0.06));
    this.drawerTrayGeo = t(new THREE.BoxGeometry(1.26, 0.1, 0.48));
    this.knobGeo = t(new THREE.SphereGeometry(0.05, 8, 8));
    this.keyShaftGeo = t(new THREE.BoxGeometry(0.24, 0.04, 0.08));

    this.cabinetWoodMat = t(
      new THREE.MeshStandardMaterial({ color: 0x422114, roughness: 0.52, metalness: 0.18 }),
    );
    this.drawerInnerMat = t(
      new THREE.MeshStandardMaterial({ color: 0x26130b, roughness: 0.75, metalness: 0.08 }),
    );
    this.keyGoldMat = t(
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.9,
      }),
    );

    this.coinDiscGeo = t(new THREE.CylinderGeometry(0.2, 0.2, 0.055, 8));
    this.coinCoreGeo = t(new THREE.CylinderGeometry(0.11, 0.11, 0.075, 6));
    this.coinGoldMat = t(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.18,
        metalness: 0.92,
      }),
    );
    this.coinGemMat = t(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0x9333ea,
        emissiveIntensity: 0.75,
        roughness: 0.15,
        metalness: 0.85,
      }),
    );

    // Tall slatted hiding wardrobe/locker shared merged geometries (5 draw calls instead of 18)
    this.hideBackGeo = t(new THREE.BoxGeometry(1.24, 2.16, 0.08));
    const sideL = new THREE.BoxGeometry(0.08, 2.16, 0.72);
    sideL.translate(-0.58, 1.08, 0);
    const sideR = new THREE.BoxGeometry(0.08, 2.16, 0.72);
    sideR.translate(0.58, 1.08, 0);
    this.hideSidesGeo = mergeAndTrack([sideL, sideR]);

    const roofTmp = new THREE.BoxGeometry(1.32, 0.1, 0.8);
    roofTmp.translate(0, 2.18, 0);
    const baseTmp = new THREE.BoxGeometry(1.32, 0.1, 0.8);
    baseTmp.translate(0, 0.05, 0);
    this.hideIronFrameGeo = mergeAndTrack([roofTmp, baseTmp]);

    const doorParts: THREE.BufferGeometry[] = [];
    const stileL = new THREE.BoxGeometry(0.14, 2.02, 0.06);
    stileL.translate(0.08, 1.09, 0);
    doorParts.push(stileL);
    const stileR = new THREE.BoxGeometry(0.14, 2.02, 0.06);
    stileR.translate(1.04, 1.09, 0);
    doorParts.push(stileR);
    for (let s = 0; s < 10; s++) {
      const slat = new THREE.BoxGeometry(0.86, 0.09, 0.035);
      slat.rotateX(0.22);
      slat.translate(0.56, 0.24 + s * 0.185, 0);
      doorParts.push(slat);
    }
    this.hideDoorWoodGeo = mergeAndTrack(doorParts);

    this.hideWoodMat = t(
      new THREE.MeshStandardMaterial({ color: 0x52311e, roughness: 0.6, metalness: 0.14 }),
    );
  }

  private getNumberMat(doorNumber: number): THREE.MeshBasicMaterial {
    const cached = this.numberMats.get(doorNumber);
    if (cached) return cached;

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = doorNumber === 100 ? '#3a1a08' : '#181e26';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = doorNumber === 100 ? '#facc15' : '#d97706';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 120, 56);
    ctx.fillStyle = doorNumber === 100 ? '#fef08a' : '#fbbf24';
    ctx.font = 'bold 36px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(doorNumber).padStart(3, '0'), 64, 34);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    this.disposables.push(tex, mat);
    this.numberMats.set(doorNumber, mat);
    return mat;
  }

  public spawnDoor(
    isHidden: boolean,
    doorNumber?: number,
    isMine = false,
    isGreenDoor = false,
  ): DoorRig {
    const group = new THREE.Group();

    const freezeStatic = (m: THREE.Object3D) => {
      m.updateMatrix();
      m.matrixAutoUpdate = false;
    };

    // Doorway header above door opening (spans -0.75..+0.75 around doorway center)
    const lintel = new THREE.Mesh(
      this.lintelGeo,
      isMine ? this.mineLintelMat : this.wallLintelMat,
    );
    lintel.position.set(0, 3.05, 0);
    lintel.receiveShadow = true;
    freezeStatic(lintel);
    group.add(lintel);

    // Pivot hinged on local -X edge (-0.74)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.74, 0, 0);
    group.add(doorPivot);

    const slabMat = isGreenDoor
      ? this.greenDoorWoodMat
      : isHidden
        ? this.hiddenDoorWoodMat
        : isMine
          ? this.mineDoorMat
          : this.doorWoodMat;
    const slab = new THREE.Mesh(this.doorWoodGeo, slabMat);
    slab.receiveShadow = true;
    freezeStatic(slab);
    doorPivot.add(slab);

    const handle = new THREE.Mesh(this.handleGeo, isMine ? this.ironMat : this.brassMat);
    handle.position.set(1.3, 1.08, 0);
    freezeStatic(handle);
    doorPivot.add(handle);

    const plaque = new THREE.Mesh(
      this.plaqueGeo,
      isGreenDoor
        ? this.greenPlaqueMat
        : isHidden || doorNumber === 100
          ? this.crimsonLockMat
          : isMine
            ? this.ironMat
            : this.brassMat,
    );
    plaque.position.set(0.74, 1.72, 0);
    freezeStatic(plaque);
    doorPivot.add(plaque);

    if (doorNumber !== undefined) {
      const nMat = this.getNumberMat(doorNumber);
      const labels = new THREE.Mesh(this.numberGeo, nMat);
      freezeStatic(labels);
      doorPivot.add(labels);
    }

    let lockMesh: THREE.Mesh | null = null;
    if (isHidden) {
      lockMesh = new THREE.Mesh(this.lockGeo, this.crimsonLockMat);
      lockMesh.position.set(1.24, 1.05, 0);
      freezeStatic(lockMesh);
      doorPivot.add(lockMesh);
    }

    return { group, doorPivot, lockMesh };
  }

  public spawnClassCoin(value = 1): THREE.Group {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(
      this.coinDiscGeo,
      value >= 3 ? this.coinGemMat : this.coinGoldMat,
    );
    disc.rotation.x = Math.PI / 2;
    const core = new THREE.Mesh(
      this.coinCoreGeo,
      value >= 3 ? this.coinGoldMat : this.coinGemMat,
    );
    core.rotation.x = Math.PI / 2;
    g.add(disc, core);
    if (value >= 3) {
      g.scale.setScalar(1.22);
    }
    return g;
  }

  public spawnDrawer(hasKey: boolean, coinCount = 0): DrawerRig {
    const group = new THREE.Group();
    const freezeStatic = (m: THREE.Object3D) => {
      m.updateMatrix();
      m.matrixAutoUpdate = false;
    };

    const shell = new THREE.Mesh(this.cabinetShellGeo, this.cabinetWoodMat);
    shell.receiveShadow = true;
    freezeStatic(shell);
    group.add(shell);

    const lowerKnob = new THREE.Mesh(this.knobGeo, this.brassMat);
    lowerKnob.position.set(0, 0.28, 0.34);
    freezeStatic(lowerKnob);
    group.add(lowerKnob);

    // Interactive upper sliding drawer tray (slides forward along local +Z)
    const slideGroup = new THREE.Group();
    slideGroup.position.set(0, 0.66, 0.05);
    group.add(slideGroup);

    const tray = new THREE.Mesh(this.drawerTrayGeo, this.drawerInnerMat);
    tray.position.set(0, -0.04, 0);
    freezeStatic(tray);
    slideGroup.add(tray);

    const face = new THREE.Mesh(this.drawerFaceGeo, this.cabinetWoodMat);
    face.position.set(0, 0.02, 0.24);
    freezeStatic(face);
    slideGroup.add(face);

    const knob = new THREE.Mesh(this.knobGeo, this.brassMat);
    knob.position.set(0, 0.02, 0.3);
    freezeStatic(knob);
    slideGroup.add(knob);

    const keyMesh = new THREE.Mesh(this.keyShaftGeo, this.keyGoldMat);
    keyMesh.position.set(0, 0.04, 0.06);
    keyMesh.rotation.y = 0.35;
    keyMesh.visible = hasKey;
    freezeStatic(keyMesh);
    slideGroup.add(keyMesh);

    const coinMesh = this.spawnClassCoin(coinCount);
    coinMesh.rotation.x = Math.PI / 2;
    coinMesh.scale.setScalar(0.68);
    coinMesh.position.set(0, 0.04, 0.05);
    coinMesh.visible = coinCount > 0;
    freezeStatic(coinMesh);
    slideGroup.add(coinMesh);

    return { group, slideGroup, keyMesh, coinMesh };
  }

  public spawnHidingCabinet(): HidingCabinetRig {
    const group = new THREE.Group();
    const freezeStatic = (m: THREE.Object3D) => {
      m.updateMatrix();
      m.matrixAutoUpdate = false;
    };

    // Dark interior back, merged wood sides & iron top/base (open space inside for player to hide)
    const back = new THREE.Mesh(this.hideBackGeo, this.drawerInnerMat);
    back.position.set(0, 1.08, -0.32);
    freezeStatic(back);
    group.add(back);

    const sides = new THREE.Mesh(this.hideSidesGeo, this.hideWoodMat);
    sides.receiveShadow = true;
    freezeStatic(sides);
    group.add(sides);

    const ironFrame = new THREE.Mesh(this.hideIronFrameGeo, this.ironMat);
    freezeStatic(ironFrame);
    group.add(ironFrame);

    // Hinged slatted louvre door (merged stiles + 10 slats into 1 draw call)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.56, 0, 0.34);
    group.add(doorPivot);

    const doorWood = new THREE.Mesh(this.hideDoorWoodGeo, this.hideWoodMat);
    freezeStatic(doorWood);
    doorPivot.add(doorWood);

    const handle = new THREE.Mesh(this.handleGeo, this.brassMat);
    handle.position.set(0.98, 1.05, 0.04);
    freezeStatic(handle);
    doorPivot.add(handle);

    return { group, doorPivot };
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.numberMats.clear();
  }
}

export function createEscapeLadder(): THREE.Group {
  const g = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.72,
    roughness: 0.32,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.25,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.7,
    roughness: 0.45,
  });

  const basePad = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.9), baseMat);
  basePad.position.set(0, 0.06, 0);
  g.add(basePad);

  const railGeo = new THREE.CylinderGeometry(0.05, 0.05, 6.2, 8);
  [-0.42, 0.42].forEach((rx) => {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(rx, 3.1, -0.15);
    g.add(rail);
  });

  const rungGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.84, 8);
  for (let i = 0; i < 12; i++) {
    const rung = new THREE.Mesh(rungGeo, i % 3 === 0 ? glowMat : railMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, 0.48 + i * 0.48, -0.15);
    g.add(rung);
  }

  // Skylight exit hatch glow at the top of the escape shaft
  const hatch = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 1.35, 16),
    new THREE.MeshBasicMaterial({ color: 0x93c5fd, side: THREE.DoubleSide }),
  );
  hatch.rotation.x = Math.PI / 2;
  hatch.position.set(0, 6.1, -0.15);
  g.add(hatch);

  return g;
}

export interface OutCartRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  steeringWheel: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  headlightL: THREE.SpotLight;
  headlightR: THREE.SpotLight;
  headlightTarget: THREE.Object3D;
}

export function createOutCartRig(): OutCartRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.42,
  });
  const bodyPaintMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    metalness: 0.36,
    roughness: 0.36,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    metalness: 0.85,
    roughness: 0.25,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x3f2116,
    roughness: 0.82,
    metalness: 0.05,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.9,
    metalness: 0.1,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.28,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.8,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.4,
  });

  // 1. Lower Steel Frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 3.05), chassisMat);
  frame.position.set(0, 0.36, 0);
  frame.castShadow = true;
  bodyPivot.add(frame);

  // 2. Front Hood & Brass Bumper
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 1.05), bodyPaintMat);
  hood.position.set(0, 0.66, -0.95);
  hood.castShadow = true;
  bodyPivot.add(hood);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.16, 0.22), brassMat);
  bumper.position.set(0, 0.42, -1.56);
  bodyPivot.add(bumper);

  // 3. Rear Utility Bed + Cargo Crate
  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.36, 1.1), bodyPaintMat);
  rearDeck.position.set(0, 0.62, 0.92);
  rearDeck.castShadow = true;
  bodyPivot.add(rearDeck);

  const cargoCrate = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 0.72), chassisMat);
  cargoCrate.position.set(0, 1.02, 0.95);
  bodyPivot.add(cargoCrate);

  // 4. Padded Bench Seat & Roll Cage Frame
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.2, 0.62), seatMat);
  bench.position.set(0, 0.54, 0.1);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.56, 0.16), seatMat);
  backrest.position.set(0, 0.88, 0.36);
  bodyPivot.add(bench, backrest);

  const pillarGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.25, 8);
  [
    [-0.72, -0.42],
    [0.72, -0.42],
    [-0.72, 0.42],
    [0.72, 0.42],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(pillarGeo, chassisMat);
    p.position.set(px, 1.28, pz);
    bodyPivot.add(p);
  });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.05), chassisMat);
  roof.position.set(0, 1.9, 0);
  bodyPivot.add(roof);

  // 5. Steering Column & Wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.95, -0.42);
  steeringWheel.rotation.x = 0.55;
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 6, 16), chassisMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 8), brassMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringWheel.add(wheelRing, wheelHub);
  bodyPivot.add(steeringWheel);

  // 6. Headlight & Taillight Lenses + Twin SpotLights
  const lampGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10);
  const lensL = new THREE.Mesh(lampGeo, headlightMat);
  lensL.rotation.x = Math.PI / 2;
  lensL.position.set(-0.56, 0.68, -1.49);
  const lensR = new THREE.Mesh(lampGeo, headlightMat);
  lensR.rotation.x = Math.PI / 2;
  lensR.position.set(0.56, 0.68, -1.49);

  const tailGeo = new THREE.BoxGeometry(0.24, 0.12, 0.08);
  const tailL = new THREE.Mesh(tailGeo, taillightMat);
  tailL.position.set(-0.62, 0.66, 1.49);
  const tailR = new THREE.Mesh(tailGeo, taillightMat);
  tailR.position.set(0.62, 0.66, 1.49);
  bodyPivot.add(lensL, lensR, tailL, tailR);

  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.1, -24);
  group.add(headlightTarget);

  const headlightL = new THREE.SpotLight(0xfff4d2, 26, 48, Math.PI / 4.2, 0.45, 0.9);
  headlightL.position.set(-0.56, 0.72, -1.52);
  headlightL.target = headlightTarget;
  const headlightR = new THREE.SpotLight(0xfff4d2, 26, 48, Math.PI / 4.2, 0.45, 0.9);
  headlightR.position.set(0.56, 0.72, -1.52);
  headlightR.target = headlightTarget;
  group.add(headlightL, headlightR);

  // 7. 4 Rotating Off-Road Wheels (Front 2 Steer)
  const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10);
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];

  const wheelPositions: Array<{ x: number; z: number; front: boolean }> = [
    { x: -0.92, z: -1.02, front: true },
    { x: 0.92, z: -1.02, front: true },
    { x: -0.92, z: 1.02, front: false },
    { x: 0.92, z: 1.02, front: false },
  ];

  wheelPositions.forEach((wp) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wp.x, 0.36, wp.z);
    group.add(steerPivot);
    if (wp.front) frontWheelPivots.push(steerPivot);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.rotation.z = Math.PI / 2;
    spinGroup.add(tire, hub);
    steerPivot.add(spinGroup);
    wheels.push(spinGroup);
  });

  return {
    group,
    bodyPivot,
    steeringWheel,
    wheels,
    frontWheelPivots,
    headlightL,
    headlightR,
    headlightTarget,
  };
}

export interface EscapePlaneRig {
  group: THREE.Group;
  propellers: THREE.Group[];
  beaconLight: THREE.PointLight;
}

export function createEscapePlaneRig(): EscapePlaneRig {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.52,
    roughness: 0.28,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    metalness: 0.35,
    roughness: 0.38,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    metalness: 0.85,
    roughness: 0.22,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.42,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.45,
    metalness: 0.35,
    roughness: 0.14,
  });
  const cabinGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
  });
  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
  });
  const beaconGreenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.8,
  });

  // 1. Main Fuselage + Nose Cone + Tail Cone (oriented facing -Z)
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.05, 9.6, 16), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 2.25, 0);
  fuselage.castShadow = true;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 16), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 2.25, -5.9);
  nose.castShadow = true;
  group.add(nose);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.6, 16), stripeMat);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 2.25, 6.1);
  group.add(tailCone);

  // 2. Crimson Airline Accent Stripe & Cockpit Windshield
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.24, 9.2), stripeMat);
  stripe.position.set(0, 2.1, 0);
  group.add(stripe);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 1.55), glassMat);
  cockpit.position.set(0, 2.86, -4.1);
  cockpit.rotation.x = 0.24;
  group.add(cockpit);

  // Illuminated Cabin Windows
  const winGeo = new THREE.BoxGeometry(2.34, 0.26, 0.32);
  for (let i = 0; i < 6; i++) {
    const win = new THREE.Mesh(winGeo, cabinGlowMat);
    win.position.set(0, 2.52, -2.2 + i * 1.1);
    group.add(win);
  }

  // 3. Swept Main Wings & Tail Stabilizers
  const wingGeo = new THREE.BoxGeometry(13.8, 0.22, 2.35);
  const mainWing = new THREE.Mesh(wingGeo, hullMat);
  mainWing.position.set(0, 2.05, -0.45);
  mainWing.castShadow = true;
  group.add(mainWing);

  const wingTrim = new THREE.Mesh(new THREE.BoxGeometry(13.9, 0.12, 0.45), goldMat);
  wingTrim.position.set(0, 2.05, 0.55);
  group.add(wingTrim);

  const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.55, 1.95), stripeMat);
  vTail.position.set(0, 3.65, 5.45);
  vTail.rotation.x = -0.26;
  group.add(vTail);

  const hTail = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.16, 1.25), hullMat);
  hTail.position.set(0, 2.55, 5.65);
  group.add(hTail);

  // 4. Twin Wing-Mounted Engine Nacelles & 3-Blade Propellers
  const nacelleGeo = new THREE.CylinderGeometry(0.46, 0.38, 1.85, 12);
  const spinnerGeo = new THREE.ConeGeometry(0.24, 0.46, 10);
  const bladeGeo = new THREE.BoxGeometry(0.16, 1.95, 0.04);
  const propellers: THREE.Group[] = [];

  [-2.95, 2.95].forEach((ex) => {
    const nacelle = new THREE.Mesh(nacelleGeo, darkMetalMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(ex, 1.92, -1.45);
    group.add(nacelle);

    const propGroup = new THREE.Group();
    propGroup.position.set(ex, 1.92, -2.42);
    const spinner = new THREE.Mesh(spinnerGeo, goldMat);
    spinner.rotation.x = -Math.PI / 2;
    propGroup.add(spinner);

    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(bladeGeo, darkMetalMat);
      blade.rotation.z = (b * Math.PI) / 3;
      propGroup.add(blade);
    }
    group.add(propGroup);
    propellers.push(propGroup);
  });

  // 5. Wingtip Navigation Beacons + Tricycle Landing Gear + Boarding Stairs
  const tipL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), beaconRedMat);
  tipL.position.set(-6.9, 2.15, -0.45);
  const tipR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), beaconGreenMat);
  tipR.position.set(6.9, 2.15, -0.45);
  group.add(tipL, tipR);

  const strutGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8);
  const gearTireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  [
    [0, -4.3],
    [-1.65, 0.35],
    [1.65, 0.35],
  ].forEach(([gx, gz]) => {
    const strut = new THREE.Mesh(strutGeo, darkMetalMat);
    strut.position.set(gx, 0.92, gz);
    const tire = new THREE.Mesh(gearTireGeo, darkMetalMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(gx, 0.32, gz);
    group.add(strut, tire);
  });

  // Illuminated Boarding Airstair on Left Side
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.34), goldMat);
    step.position.set(-1.55 - (4 - s) * 0.2, 0.25 + s * 0.34, -2.55);
    group.add(step);
  }

  const beaconLight = new THREE.PointLight(0xfbbf24, 14, 24, 1.3);
  beaconLight.position.set(-2.4, 3.2, -2.5);
  group.add(beaconLight);

  return { group, propellers, beaconLight };
}

export interface HelicopterCallerRig {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  antennaBeaconMat: THREE.MeshStandardMaterial;
  beaconLight: THREE.PointLight;
}

export function createHelicopterCallerRig(): HelicopterCallerRig {
  const group = new THREE.Group();

  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x3f4d36,
    roughness: 0.78,
    metalness: 0.16,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.65,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x78350f,
    emissiveIntensity: 0.3,
    roughness: 0.45,
  });
  const radioMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.42,
    metalness: 0.68,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const antennaBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.6,
    roughness: 0.15,
  });

  // Grounded olive supply crate base
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.66, 0.78), crateMat);
  crate.position.set(0, 0.33, 0);
  crate.castShadow = true;
  crate.receiveShadow = true;
  group.add(crate);

  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 0.8), trimMat);
  strapL.position.set(-0.32, 0.33, 0);
  const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 0.8), trimMat);
  strapR.position.set(0.32, 0.33, 0);
  const hazardBand = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.1, 0.8), hazardMat);
  hazardBand.position.set(0, 0.56, 0);
  group.add(strapL, strapR, hazardBand);

  // Rugged tactical Helicopter Caller transceiver sitting on top of the crate
  const radioBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.42), radioMat);
  radioBody.position.set(0, 0.78, 0.02);
  group.add(radioBody);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.26), trimMat);
  bezel.position.set(0, 0.9, 0.04);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.17), screenMat);
  screen.position.set(-0.05, 0.915, 0.04);
  group.add(bezel, screen);

  // Tactile buttons + handset mic
  const dialGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10);
  const dial1 = new THREE.Mesh(dialGeo, hazardMat);
  dial1.position.set(0.16, 0.915, -0.02);
  const dial2 = new THREE.Mesh(dialGeo, trimMat);
  dial2.position.set(0.16, 0.915, 0.09);
  const handset = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.28), trimMat);
  handset.position.set(-0.24, 0.91, 0.03);
  group.add(dial1, dial2, handset);

  // Tall telescoping distress antenna + pulsing tip orb
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 1.42, 8), trimMat);
  mast.position.set(0.2, 1.58, -0.14);
  const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), antennaBeaconMat);
  beaconOrb.position.set(0.2, 2.32, -0.14);
  group.add(mast, beaconOrb);

  // Detached from scene graph so scene PointLight count stays fixed (lit via hotelLightPool)
  const beaconLight = new THREE.PointLight(0x22d3ee, 8.5, 12, 1.4);
  beaconLight.position.set(0.2, 2.38, -0.14);

  return { group, screenMat, antennaBeaconMat, beaconLight };
}

export interface RescueHelicopterRig {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  searchLight: THREE.SpotLight;
  searchTarget: THREE.Object3D;
  beaconLight: THREE.PointLight;
  cockpitLight: THREE.PointLight;
  searchCone: THREE.Mesh;
  doorPivot: THREE.Group;
}

export function createRescueHelicopterRig(): RescueHelicopterRig {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.62,
    roughness: 0.28,
  });
  const cabinWallMat = new THREE.MeshStandardMaterial({
    color: 0x1f2937,
    metalness: 0.42,
    roughness: 0.46,
  });
  const interiorFloorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.2,
    roughness: 0.85,
  });
  const seatFabricMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    metalness: 0.08,
    roughness: 0.82,
  });
  const harnessMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.18,
    roughness: 0.65,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    metalness: 0.38,
    roughness: 0.36,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    metalness: 0.85,
    roughness: 0.22,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.38,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
    metalness: 0.2,
    roughness: 0.08,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const screenGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
  });
  const cabinGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
  });
  const redBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
  });
  const greenBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 2.2,
  });

  // 1. Hollow Enterable Fuselage Cabin (oriented facing -Z; doorway on starboard +X side)
  const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.14, 4.9), hullMat);
  floorDeck.position.set(0, 0.78, 0.2);
  floorDeck.receiveShadow = true;
  const interiorCarpet = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.03, 4.55), interiorFloorMat);
  interiorCarpet.position.set(0, 0.86, 0.22);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.26, 4.4), darkMetalMat);
  belly.position.set(0, 0.62, 0.2);
  group.add(floorDeck, interiorCarpet, belly);

  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.14, 4.9), hullMat);
  roofDeck.position.set(0, 2.68, 0.2);
  roofDeck.castShadow = true;
  const roofLiner = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.05, 4.55), cabinWallMat);
  roofLiner.position.set(0, 2.59, 0.22);
  group.add(roofDeck, roofLiner);

  // Rear bulkhead + Nose cone (nose stays low below windshield console so forward cockpit view is clear)
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.82, 0.16), hullMat);
  rearWall.position.set(0, 1.74, 2.58);
  rearWall.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.72, 1.55), hullMat);
  nose.position.set(0, 1.14, -2.72);
  nose.rotation.x = 0.22;
  nose.castShadow = true;
  group.add(rearWall, nose);

  // Port (-X) side hull + window
  const portLower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.94, 4.9), hullMat);
  portLower.position.set(-1.16, 1.32, 0.2);
  const portUpper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 4.9), hullMat);
  portUpper.position.set(-1.16, 2.5, 0.2);
  const portMidPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.68, 0.36), hullMat);
  portMidPillar.position.set(-1.16, 2.08, -0.15);
  const portRearWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 1.2), hullMat);
  portRearWall.position.set(-1.16, 2.08, 2.05);
  const portWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.64, 3.1), glassMat);
  portWin.position.set(-1.18, 2.08, -0.35);
  group.add(portLower, portUpper, portMidPillar, portRearWall, portWin);

  // Starboard (+X) side hull leaving clear 1.55m boarding doorway at z = -0.90 .. +0.65
  const stbdRearLower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.82, 2.02), hullMat);
  stbdRearLower.position.set(1.16, 1.74, 1.66);
  const stbdFrontLower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.94, 1.36), hullMat);
  stbdFrontLower.position.set(1.16, 1.32, -1.58);
  const stbdFrontPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.24), hullMat);
  stbdFrontPillar.position.set(1.16, 2.18, -1.02);
  const stbdHeader = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.62), hullMat);
  stbdHeader.position.set(1.16, 2.54, -0.12);
  const stbdFrontWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 1.08), glassMat);
  stbdFrontWin.position.set(1.18, 2.1, -1.68);
  const boardStep = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 1.38), goldMat);
  boardStep.position.set(1.32, 0.44, -0.12);
  group.add(stbdRearLower, stbdFrontLower, stbdFrontPillar, stbdHeader, stbdFrontWin, boardStep);

  // Transparent Panoramic Cockpit Windshield + Angled A-Pillars
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.96, 0.06), glassMat);
  windshield.position.set(0, 2.06, -2.26);
  windshield.rotation.x = -0.44;
  [-1.06, 1.06].forEach((ax) => {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.12, 0.14), hullMat);
    aPillar.position.set(ax, 2.08, -2.24);
    aPillar.rotation.x = -0.44;
    group.add(aPillar);
  });
  const cockpitCenterBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.08, 0.1), darkMetalMat);
  cockpitCenterBar.position.set(0, 2.08, -2.25);
  cockpitCenterBar.rotation.x = -0.44;
  group.add(windshield, cockpitCenterBar);

  // Crimson & Gold Livery Trim (split cleanly around the doorway)
  const portStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 4.9), stripeMat);
  portStripe.position.set(-1.24, 1.16, 0.2);
  const portGold = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 4.9), goldMat);
  portGold.position.set(-1.24, 1.32, 0.2);
  const stbdRearStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 2.0), stripeMat);
  stbdRearStripe.position.set(1.24, 1.16, 1.66);
  const stbdFrontStripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 1.34), stripeMat);
  stbdFrontStripe.position.set(1.24, 1.16, -1.58);
  group.add(portStripe, portGold, stbdRearStripe, stbdFrontStripe);

  // Openable Hinged Boarding Door on Starboard (+X) Side (hinged at front z = -0.90)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(1.18, 0.85, -0.9);
  const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.86, 1.54), hullMat);
  doorLower.position.set(0, 0.43, 0.77);
  const doorStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 1.54), stripeMat);
  doorStripe.position.set(0.01, 0.31, 0.77);
  const doorGold = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 1.54), goldMat);
  doorGold.position.set(0.01, 0.45, 0.77);
  const doorPostF = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.74, 0.14), hullMat);
  doorPostF.position.set(0, 1.23, 0.07);
  const doorPostB = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.74, 0.14), hullMat);
  doorPostB.position.set(0, 1.23, 1.47);
  const doorTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 1.54), hullMat);
  doorTopRail.position.set(0, 1.54, 0.77);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 1.26), glassMat);
  doorGlass.position.set(0, 1.2, 0.77);
  const doorHandleExt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.24), goldMat);
  doorHandleExt.position.set(0.07, 0.74, 1.32);
  const doorHandleInt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.22), goldMat);
  doorHandleInt.position.set(-0.06, 0.74, 1.28);
  doorPivot.add(
    doorLower,
    doorStripe,
    doorGold,
    doorPostF,
    doorPostB,
    doorTopRail,
    doorGlass,
    doorHandleExt,
    doorHandleInt,
  );
  group.add(doorPivot);

  // Cockpit Instrument Console + Avionics + Cyclic Stick
  const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.56, 0.56), darkMetalMat);
  consoleBase.position.set(0, 1.15, -1.85);
  const screenLeft = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.05), screenGlowMat);
  screenLeft.position.set(-0.48, 1.34, -1.58);
  screenLeft.rotation.x = -0.35;
  const screenRight = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.05), cabinGlowMat);
  screenRight.position.set(0.48, 1.34, -1.58);
  screenRight.rotation.x = -0.35;
  const cyclic = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.44, 8), darkMetalMat);
  cyclic.position.set(-0.46, 1.08, -1.28);
  cyclic.rotation.x = 0.16;
  group.add(consoleBase, screenLeft, screenRight, cyclic);

  // Two Detailed Helicopter Cabin Seats (Pilot at x = -0.52, Passenger Seat right inside doorway at x = +0.46)
  [-0.52, 0.46].forEach((seatX, idx) => {
    const seatZ = idx === 0 ? -0.78 : -0.44;
    const seatGroup = new THREE.Group();
    seatGroup.position.set(seatX, 0.87, seatZ);

    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.44), darkMetalMat);
    ped.position.set(0, 0.13, 0);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.54), seatFabricMat);
    cushion.position.set(0, 0.31, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.12), seatFabricMat);
    back.position.set(0, 0.67, 0.22);
    back.rotation.x = 0.08;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.11), darkMetalMat);
    headrest.position.set(0, 1.1, 0.26);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.4), darkMetalMat);
    armL.position.set(-0.29, 0.52, 0.02);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.4), darkMetalMat);
    armR.position.set(0.29, 0.52, 0.02);
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.04), harnessMat);
    strapL.position.set(-0.14, 0.68, 0.15);
    strapL.rotation.x = 0.08;
    const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.04), harnessMat);
    strapR.position.set(0.14, 0.68, 0.15);
    strapR.rotation.x = 0.08;

    seatGroup.add(ped, cushion, back, headrest, armL, armR, strapL, strapR);
    group.add(seatGroup);
  });

  // Interior Cabin Dome Light (detached PointLight to keep shader light budget fixed)
  const domeLens = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.22), cabinGlowMat);
  domeLens.position.set(0, 2.55, -0.35);
  const cockpitLight = new THREE.PointLight(0xfef3c7, 3.8, 6.5, 1.4);
  cockpitLight.position.set(0, 2.4, -0.35);
  group.add(domeLens);

  // 2. Twin Tubular Landing Skids
  const skidGeo = new THREE.CylinderGeometry(0.08, 0.08, 5.4, 10);
  const strutGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.85, 8);
  [-1.18, 1.18].forEach((sx) => {
    const skid = new THREE.Mesh(skidGeo, darkMetalMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.1, -0.1);
    group.add(skid);

    [-1.25, 1.15].forEach((sz) => {
      const strut = new THREE.Mesh(strutGeo, darkMetalMat);
      strut.position.set(sx * 0.84, 0.44, sz);
      strut.rotation.z = sx > 0 ? -0.34 : 0.34;
      group.add(strut);
    });
  });

  // 3. Engine Cowling + Spinning 4-Blade Main Rotor
  const cowling = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 2.8), darkMetalMat);
  cowling.position.set(0, 2.96, 0.45);
  const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.85, 10), goldMat);
  intake.rotation.x = Math.PI / 2;
  intake.position.set(0, 2.96, -1.05);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.65, 10), darkMetalMat);
  mast.position.set(0, 3.52, 0.15);
  group.add(cowling, intake, mast);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 3.82, 0.15);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 12), goldMat);
  mainRotor.add(hub);
  const mainBladeGeo = new THREE.BoxGeometry(9.2, 0.045, 0.34);
  const tipGeo = new THREE.BoxGeometry(0.45, 0.052, 0.36);
  for (let b = 0; b < 2; b++) {
    const blade = new THREE.Mesh(mainBladeGeo, darkMetalMat);
    blade.rotation.y = (b * Math.PI) / 2;
    mainRotor.add(blade);
    [-4.38, 4.38].forEach((tx) => {
      const tip = new THREE.Mesh(tipGeo, goldMat);
      const ang = (b * Math.PI) / 2;
      tip.position.set(Math.cos(ang) * tx, 0, -Math.sin(ang) * tx);
      tip.rotation.y = ang;
      mainRotor.add(tip);
    });
  }
  group.add(mainRotor);

  // 4. Tail Boom + Vertical Fin + Spinning Tail Rotor
  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 4.9, 10), hullMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 1.95, 4.85);
  const tailStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.45, 10), goldMat);
  tailStripe.rotation.x = Math.PI / 2;
  tailStripe.position.set(0, 1.95, 5.8);
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.95), stripeMat);
  vFin.position.set(0, 2.55, 7.15);
  vFin.rotation.x = -0.28;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.55), hullMat);
  hStab.position.set(0, 1.95, 6.45);
  group.add(tailBoom, tailStripe, vFin, hStab);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.22, 2.85, 7.35);
  const tailHub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), goldMat);
  tailHub.rotation.z = Math.PI / 2;
  const tailBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.45, 0.14), darkMetalMat);
  const tailBlade2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 1.45), darkMetalMat);
  tailRotor.add(tailHub, tailBlade, tailBlade2);
  group.add(tailRotor);

  // 5. Navigation Beacons & Downward Searchlight
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), redBeaconMat);
  navL.position.set(-1.26, 1.55, -0.8);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), greenBeaconMat);
  navR.position.set(1.26, 1.55, -0.8);
  const tailBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), redBeaconMat);
  tailBeacon.position.set(0, 3.35, 7.25);
  group.add(navL, navR, tailBeacon);

  const searchTarget = new THREE.Object3D();
  searchTarget.position.set(0, -14, -5.5);
  group.add(searchTarget);

  const searchLight = new THREE.SpotLight(0xe0f2fe, 90, 52, Math.PI / 4.2, 0.52, 1.1);
  searchLight.position.set(0, 0.7, -2.55);
  searchLight.target = searchTarget;
  group.add(searchLight);

  const searchConeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const searchCone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 14, 16, 1, true), searchConeMat);
  searchCone.position.set(0, -5.8, -4.1);
  searchCone.rotation.x = 0.22;
  group.add(searchCone);

  const beaconLight = new THREE.PointLight(0xfbbf24, 12, 22, 1.3);
  beaconLight.position.set(0, 2.1, -0.8);

  return {
    group,
    mainRotor,
    tailRotor,
    searchLight,
    searchTarget,
    beaconLight,
    cockpitLight,
    searchCone,
    doorPivot,
  };
}

export interface BreakerLeverRig {
  group: THREE.Group;
  handlePivot: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  beaconLight: THREE.PointLight;
}

export function createBreakerLeverRig(): BreakerLeverRig {
  const group = new THREE.Group();

  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.34,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    metalness: 0.85,
    roughness: 0.25,
  });
  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x090d14,
    metalness: 0.35,
    roughness: 0.7,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.25,
    roughness: 0.42,
  });
  const indicatorMat = new THREE.MeshStandardMaterial({
    color: 0xfca5a5,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  // 1. Grounded Industrial Steel Stand & Breaker Box
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.05, 0.36), cabinetMat);
  pedestal.position.set(0, 0.525, 0);
  pedestal.castShadow = true;
  group.add(pedestal);

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.18, 0.44), cabinetMat);
  box.position.set(0, 1.48, 0);
  box.castShadow = true;
  group.add(box);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.24, 0.08), bezelMat);
  bezel.position.set(0, 1.48, 0.2);
  group.add(bezel);

  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.86, 0.08), darkRecessMat);
  recess.position.set(0, 1.44, 0.23);
  group.add(recess);

  // Top Cable Conduit Pipe
  const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.45, 10), cabinetMat);
  conduit.position.set(0, 2.75, 0);
  group.add(conduit);

  // 3 Indicator Bulbs
  const bulbGeo = new THREE.SphereGeometry(0.065, 10, 8);
  [-0.22, 0, 0.22].forEach((bx) => {
    const bulb = new THREE.Mesh(bulbGeo, indicatorMat);
    bulb.position.set(bx, 1.98, 0.25);
    group.add(bulb);
  });

  // Heavy Hinged Switch Lever Handle (rotates from -0.58 up to +0.72 down)
  const handlePivot = new THREE.Group();
  handlePivot.position.set(0, 1.4, 0.26);
  handlePivot.rotation.x = -0.58;

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.58, 10), bezelMat);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, 0, 0.29);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.34, 10), handleMat);
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0, 0, 0.56);
  handlePivot.add(arm, grip);
  group.add(handlePivot);

  const beaconLight = new THREE.PointLight(0xef4444, 2.8, 4.8, 1.8);
  beaconLight.position.set(0, 2.1, 0.72);

  return { group, handlePivot, indicatorMat, beaconLight };
}

export interface HotelGuestRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  cakePlateGroup: THREE.Group;
}

export function createHotelGuestRig(coatHex: number, hatHex: number): HotelGuestRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const coatMat = new THREE.MeshStandardMaterial({
    color: coatHex,
    roughness: 0.65,
    metalness: 0.12,
  });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.08,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf5d0b5,
    roughness: 0.72,
    metalness: 0.04,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: hatHex,
    roughness: 0.52,
    metalness: 0.2,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.15,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.1,
  });
  const cakeSliceMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.6,
  });
  const berryMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.3,
  });

  // Grounded Boots & Legs
  const legGeo = new THREE.BoxGeometry(0.18, 0.74, 0.2);
  [-0.14, 0.14].forEach((lx) => {
    const leg = new THREE.Mesh(legGeo, trouserMat);
    leg.position.set(lx, 0.37, 0);
    leg.castShadow = true;
    bodyPivot.add(leg);
  });

  // Tailored Torso & Collar Accent
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.32), coatMat);
  torso.position.set(0, 1.07, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.34), plateMat);
  collar.position.set(0, 1.36, 0.01);
  bodyPivot.add(collar);

  // Head + Eyes + Party/Bellboy Cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skinMat);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  bodyPivot.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.028, 6, 6);
  [-0.075, 0.075].forEach((ex) => {
    const eye = new THREE.Mesh(eyeGeo, darkMat);
    eye.position.set(ex, 1.64, 0.185);
    bodyPivot.add(eye);
  });

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 10), hatMat);
  cap.position.set(0, 1.94, 0);
  bodyPivot.add(cap);

  // Articulated Arms
  const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.16);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 1.34, 0);
  const lMesh = new THREE.Mesh(armGeo, coatMat);
  lMesh.position.y = -0.24;
  leftArm.add(lMesh);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 1.34, 0);
  const rMesh = new THREE.Mesh(armGeo, coatMat);
  rMesh.position.y = -0.24;
  rightArm.add(rMesh);
  bodyPivot.add(rightArm);

  // Cake Slice on Plate held in Right Hand (revealed during celebration eating phase)
  const cakePlateGroup = new THREE.Group();
  cakePlateGroup.position.set(0, -0.5, 0.24);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.03, 12), plateMat);
  const slice = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.14), cakeSliceMat);
  slice.position.y = 0.07;
  const berry = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), berryMat);
  berry.position.set(0, 0.14, 0);
  cakePlateGroup.add(plate, slice, berry);
  cakePlateGroup.visible = false;
  rightArm.add(cakePlateGroup);

  return { group, bodyPivot, leftArm, rightArm, cakePlateGroup };
}

export interface CelebrationCakeTableRig {
  group: THREE.Group;
  candleFlames: THREE.Mesh[];
  slicePlates: THREE.Group[];
  tableLight: THREE.PointLight;
}

export function createCelebrationCakeTableRig(): CelebrationCakeTableRig {
  const group = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x3b1e13,
    roughness: 0.62,
    metalness: 0.14,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xf5f0e6,
    roughness: 0.85,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    roughness: 0.25,
    metalness: 0.85,
  });
  const spongeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.58,
    metalness: 0.06,
  });
  const icingMat = new THREE.MeshStandardMaterial({
    color: 0xfff8f1,
    roughness: 0.38,
    metalness: 0.04,
  });
  const berryMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.28,
    metalness: 0.06,
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

  // 1. Pedestal Banquet Table
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 0.14, 16), woodMat);
  base.position.y = 0.07;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.72, 12), woodMat);
  pillar.position.y = 0.45;
  const topCloth = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.46, 0.22, 24), clothMat);
  topCloth.position.y = 0.86;
  topCloth.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.06, 24), brassMat);
  rim.position.y = 0.94;
  group.add(base, pillar, topCloth, rim);

  // 2. Centerpiece Tiered Celebration Cake
  const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.06, 18), brassMat);
  platter.position.y = 1.0;
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.28, 18), icingMat);
  tier1.position.y = 1.17;
  const tier1Band = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.09, 18), spongeMat);
  tier1Band.position.y = 1.15;
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 16), icingMat);
  tier2.position.y = 1.43;
  group.add(platter, tier1, tier1Band, tier2);

  // Strawberries & 5 Lit Candles on Cake
  const candleFlames: THREE.Mesh[] = [];
  const candleGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.18, 8);
  const flameGeo = new THREE.SphereGeometry(0.032, 8, 8);
  const berryGeo = new THREE.SphereGeometry(0.045, 8, 8);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const berry = new THREE.Mesh(berryGeo, berryMat);
    berry.position.set(Math.cos(a) * 0.45, 1.33, Math.sin(a) * 0.45);
    group.add(berry);
  }

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const cx = Math.cos(a) * 0.2;
    const cz = Math.sin(a) * 0.2;
    const candle = new THREE.Mesh(candleGeo, berryMat);
    candle.position.set(cx, 1.64, cz);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(cx, 1.76, cz);
    group.add(candle, flame);
    candleFlames.push(flame);
  }

  // 3. 6 Cake Share Plates arranged around the table perimeter
  const slicePlates: THREE.Group[] = [];
  const plateGeo = new THREE.CylinderGeometry(0.2, 0.15, 0.03, 14);
  const sliceGeo = new THREE.BoxGeometry(0.18, 0.12, 0.16);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const pg = new THREE.Group();
    pg.position.set(Math.cos(a) * 1.05, 0.99, Math.sin(a) * 1.05);
    const p = new THREE.Mesh(plateGeo, icingMat);
    const s = new THREE.Mesh(sliceGeo, spongeMat);
    s.position.y = 0.075;
    s.visible = false;
    s.name = 'slice';
    const topIcing = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.03, 0.165), icingMat);
    topIcing.position.y = 0.14;
    topIcing.visible = false;
    topIcing.name = 'icing';
    pg.add(p, s, topIcing);
    group.add(pg);
    slicePlates.push(pg);
  }

  const tableLight = new THREE.PointLight(0xffd280, 0, 14, 1.4);
  tableLight.position.set(0, 2.8, 0);
  group.add(tableLight);

  return { group, candleFlames, slicePlates, tableLight };
}

export interface ElevatorGearRig {
  group: THREE.Group;
  wheelPivot: THREE.Group;
  beaconLight: THREE.PointLight;
}

export function createElevatorGearRig(): ElevatorGearRig {
  const group = new THREE.Group();
  const wheelPivot = new THREE.Group();
  wheelPivot.position.y = 0.78;
  group.add(wheelPivot);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.24,
    metalness: 0.9,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.78,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Pedestal base sitting flush at y=0
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.08, 16), steelMat);
  basePlate.position.y = 0.04;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.36, 12), steelMat);
  stem.position.y = 0.24;
  group.add(basePlate, stem);

  // Outer cog rim + inner hub + axle
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 10, 20), brassMat);
  const web = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 16), steelMat);
  web.rotation.x = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 12), brassMat);
  hub.rotation.x = Math.PI / 2;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), coreMat);
  wheelPivot.add(rim, web, hub, core);

  // 10 radial gear teeth
  const toothGeo = new THREE.BoxGeometry(0.085, 0.11, 0.09);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const tooth = new THREE.Mesh(toothGeo, brassMat);
    tooth.position.set(Math.cos(a) * 0.39, Math.sin(a) * 0.39, 0);
    tooth.rotation.z = a - Math.PI / 2;
    tooth.castShadow = true;
    wheelPivot.add(tooth);
  }

  const beaconLight = new THREE.PointLight(0xfbbf24, 2.8, 5.2, 1.6);
  beaconLight.position.set(0, 1.05, 0);
  group.add(beaconLight);

  return { group, wheelPivot, beaconLight };
}

export function createFuelCanisterRig(): THREE.Group {
  const group = new THREE.Group();

  const redTankMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.38,
    metalness: 0.28,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.65,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.85,
  });
  const gaugeMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });

  // 1. Primary Jerrycan Body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.26), redTankMat);
  body.position.y = 0.26;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 2. Shoulder Bevel & Top Carry Handle
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.22), redTankMat);
  shoulder.position.y = 0.55;
  const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.075), darkMetalMat);
  handleBar.position.set(-0.04, 0.63, 0);
  const handlePostL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.075), darkMetalMat);
  handlePostL.position.set(-0.12, 0.59, 0);
  const handlePostR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.075), darkMetalMat);
  handlePostR.position.set(0.04, 0.59, 0);
  group.add(shoulder, handleBar, handlePostL, handlePostR);

  // 3. Recessed Side Reinforcement Rib Panels
  [-0.135, 0.135].forEach((sz) => {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.015), darkMetalMat);
    rib.position.set(0, 0.26, sz);
    group.add(rib);
  });

  // 4. Angled Brass Nozzle Spout & Cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.06, 10), brassMat);
  cap.position.set(0.12, 0.6, 0);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.18, 8), brassMat);
  nozzle.position.set(0.18, 0.68, 0);
  nozzle.rotation.z = -0.58;
  group.add(cap, nozzle);

  // 5. Glowing Fuel Gauge Strip on Side
  const gauge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.03), gaugeMat);
  gauge.position.set(0.19, 0.28, 0);
  group.add(gauge);

  return group;
}

/**
 * 3D Creator Character Rig faithfully modeled from the user's attached illustration:
 * - Matte black blocky head with minimalist white '-  -' eyes and '-' mouth
 * - Bright yellow mitre crown with black cross on headband + triangular center peak + splayed wing prongs & struts
 * Bespoke 3D Creator Character Rig ("제작자 전용 캐릭터" — Normal & Evil forms):
 * - Normal: Yellow 3-prong crown, black head with white right-side vertical stripe, sad closed left eye & frown,
 *   red square monocle with cyan '*', neon green 'X' chest/back emblem, cyan piano-gauntlet right arm (-X),
 *   and rainbow-wired bionic cybernetic pincer left arm (+X)
 * - Evil ("사악한 형태"): Crimson red 'X' emblem, crimson red gauntlet frame & pistons,
 *   yellow 'X' left eye, red monocle with yellow '+' crosshair, and jagged white shark-tooth grin
 */
export function createCreatorCharacterRig(
  textures: ShaftTextures,
  enableLight = true,
  evil = false,
): ScavengerRig {
  const group = new THREE.Group();

  const shGeo = new THREE.PlaneGeometry(1.36, 1.36);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(
    shGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    }),
  );
  sh.position.y = 0.025;
  group.add(sh);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const primaryNeonHex = evil ? 0xff1e1e : 0x22ff3b;
  const primaryNeonEmissiveHex = evil ? 0xdc2626 : 0x16a34a;
  const gauntletGlowHex = evil ? 0xff1e1e : 0x22f3ff;
  const gauntletGlowEmissiveHex = evil ? 0xb91c1c : 0x06b6d4;
  const pistonGlowHex = evil ? 0xff2222 : 0x22f3ff;

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0f,
    roughness: 0.56,
    metalness: 0.14,
  });
  const legSeamMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    roughness: 0.55,
    metalness: 0.18,
  });
  const whiteMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });
  const crownGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 0.34,
    roughness: 0.32,
    metalness: 0.2,
  });
  const crownInnerRimMat = new THREE.MeshStandardMaterial({
    color: 0xa1997c,
    roughness: 0.52,
    metalness: 0.15,
  });
  const chestXMat = new THREE.MeshStandardMaterial({
    color: primaryNeonHex,
    emissive: primaryNeonEmissiveHex,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.12,
  });
  const gauntletMat = new THREE.MeshStandardMaterial({
    color: gauntletGlowHex,
    emissive: gauntletGlowEmissiveHex,
    emissiveIntensity: 0.72,
    roughness: 0.28,
    metalness: 0.22,
  });
  const cyanCrackMat = new THREE.MeshBasicMaterial({
    color: 0x22f3ff,
  });
  const redMonocleMat = new THREE.MeshStandardMaterial({
    color: 0xef1a1a,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.15,
  });
  const eyeYellowMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
  });
  const steelLightMat = new THREE.MeshStandardMaterial({
    color: 0x8b939e,
    roughness: 0.34,
    metalness: 0.68,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.38,
    metalness: 0.64,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0x525866,
    roughness: 0.42,
    metalness: 0.56,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.22,
    roughness: 0.4,
    metalness: 0.2,
  });
  const bionicCoreMat = new THREE.MeshStandardMaterial({
    color: evil ? 0xff2222 : 0x38bdf8,
    emissive: evil ? 0xdc2626 : 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.22,
    metalness: 0.2,
  });
  const bionicBlueCoreMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
  });
  const pistonGlowMat = new THREE.MeshStandardMaterial({
    color: pistonGlowHex,
    emissive: pistonGlowHex,
    emissiveIntensity: 0.9,
    roughness: 0.22,
    metalness: 0.2,
  });
  const redWireMat = new THREE.MeshBasicMaterial({
    color: 0xef1d1d,
  });

  // 1. Blocky Black Legs with Grey Seam Trim & Bottom Outline
  const legGeo = new THREE.BoxGeometry(0.27, 0.55, 0.29);
  const legSeamGeo = new THREE.BoxGeometry(0.024, 0.545, 0.302);
  const legRimGeo = new THREE.BoxGeometry(0.282, 0.044, 0.304);

  const buildLeg = (xPos: number): THREE.Mesh => {
    const leg = new THREE.Mesh(legGeo, blackMat);
    leg.position.set(xPos, 0.34, 0);
    leg.castShadow = true;

    const seam = new THREE.Mesh(legSeamGeo, legSeamMat);
    seam.position.set(0, 0, 0);
    leg.add(seam);

    const soleRim = new THREE.Mesh(legRimGeo, legSeamMat);
    soleRim.position.set(0, -0.262, 0);
    leg.add(soleRim);

    return leg;
  };

  const leftLeg = buildLeg(-0.155);
  const rightLeg = buildLeg(0.155);
  bodyPivot.add(leftLeg, rightLeg);

  // 2. Black Blocky Torso + Neon Green / Crimson Red 'X' Emblem + Cyan Shoulder Crack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.58, 0.34), blackMat);
  torso.position.y = 0.87;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const addChestX = (zOffset: number) => {
    const diagGeo = new THREE.BoxGeometry(0.068, 0.68, 0.022);
    const barA = new THREE.Mesh(diagGeo, chestXMat);
    barA.position.set(0, 0.87, zOffset);
    barA.rotation.z = 0.77;
    const barB = new THREE.Mesh(diagGeo, chestXMat);
    barB.position.set(0, 0.87, zOffset);
    barB.rotation.z = -0.77;
    bodyPivot.add(barA, barB);
  };
  addChestX(0.175);
  addChestX(-0.175);

  // Cyan jagged crack at upper +X shoulder socket (matching reference drawing)
  [0.174, -0.174].forEach((cz) => {
    const crack1 = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.11, 0.016), cyanCrackMat);
    crack1.position.set(0.24, 1.07, cz);
    crack1.rotation.z = 0.42;
    const crack2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.085, 0.016), cyanCrackMat);
    crack2.position.set(0.275, 1.01, cz);
    crack2.rotation.z = -0.58;
    bodyPivot.add(crack1, crack2);
  });

  // Cargo Slots on lower back (compatible with Chapter 1 & Chapter 5 carry display)
  const cargoSlots: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.085, 0.18),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2,
      }),
    );
    box.position.set(0, 0.62 + i * 0.1, -0.29);
    box.visible = false;
    bodyPivot.add(box);
    cargoSlots.push(box);
  }

  // 3a. Viewer's Left Arm (-X, leftArm group): Heavy Piano-Claw Gauntlet (Cyan or Red)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.46, 1.11, 0);

  const lCore = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.56, 0.29), blackMat);
  lCore.position.set(0.01, -0.26, 0);
  lCore.castShadow = true;
  leftArm.add(lCore);

  const lTopFrame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.078, 0.32), gauntletMat);
  lTopFrame.position.set(0, 0.035, 0);
  const lOuterSpine = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.61, 0.32), gauntletMat);
  lOuterSpine.position.set(-0.132, -0.26, 0);
  const lBottomFrame = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.078, 0.32), gauntletMat);
  lBottomFrame.position.set(0, -0.555, 0);
  leftArm.add(lTopFrame, lOuterSpine, lBottomFrame);

  // 3 horizontal protruding piano-key claw bars facing inward/front
  [-0.13, -0.265, -0.40].forEach((barY) => {
    const keyBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.068, 0.312), gauntletMat);
    keyBar.position.set(0.065, barY, 0);
    leftArm.add(keyBar);
  });
  bodyPivot.add(leftArm);

  // 3b. Viewer's Right Arm (+X, rightArm group): Bionic Cybernetic Pincer Claw Arm
  const rightArm = new THREE.Group();
  rightArm.position.set(0.43, 1.11, 0);

  // Rainbow wires arcing from torso socket into upper mechanical housing
  const rainbowHexes = [0xff2a2a, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
  rainbowHexes.forEach((hex, idx) => {
    const wMat = new THREE.MeshBasicMaterial({ color: hex });
    const wire = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.014, 0.018), wMat);
    wire.position.set(-0.08, 0.025 + idx * 0.015, (idx - 2) * 0.018);
    wire.rotation.z = 0.42 - idx * 0.14;
    rightArm.add(wire);
  });

  // Metallic upper housing + top side sensor nib
  const upperPod = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.21), steelLightMat);
  upperPod.position.set(0.01, -0.04, 0);
  upperPod.castShadow = true;
  const topNib = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.07), steelDarkMat);
  topNib.position.set(0.10, 0.03, 0);
  topNib.rotation.z = -0.55;
  rightArm.add(upperPod, topNib);

  // Glowing bionic core chamber (Blue/Cyan in Normal, Red+Blue glitch in Evil)
  const coreChamber = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.095, 0.18), bionicCoreMat);
  coreChamber.position.set(0.01, -0.14, 0);
  rightArm.add(coreChamber);

  const glitchDiag = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.13, 0.19),
    evil ? bionicBlueCoreMat : steelDarkMat,
  );
  glitchDiag.position.set(0.01, -0.14, 0);
  glitchDiag.rotation.z = 0.72;
  rightArm.add(glitchDiag);

  // Red curved hydraulic tube along outer +X side
  const hTubeTop = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.018, 0.022), redWireMat);
  hTubeTop.position.set(0.125, -0.05, 0.03);
  const hTubeSide = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.022), redWireMat);
  hTubeSide.position.set(0.155, -0.12, 0.03);
  const hTubeBot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.018, 0.022), redWireMat);
  hTubeBot.position.set(0.125, -0.19, 0.03);
  rightArm.add(hTubeTop, hTubeSide, hTubeBot);

  // Yellow & Black Hazard Collar
  const hazardBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.18), hazardYellowMat);
  hazardBase.position.set(0.01, -0.225, 0);
  rightArm.add(hazardBase);
  [-0.048, 0.0, 0.048].forEach((hx) => {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.079, 0.188), blackMat);
    stripe.position.set(0.01 + hx, -0.225, 0);
    stripe.rotation.z = 0.35;
    rightArm.add(stripe);
  });

  // Heavy dark steel forearm cuff
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.16, 10), steelDarkMat);
  cuff.position.set(0.01, -0.34, 0);
  cuff.castShadow = true;
  const cuffRing = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.022, 0.245), steelLightMat);
  cuffRing.position.set(0.01, -0.34, 0);
  rightArm.add(cuff, cuffRing);

  // Dual Glowing Wrist Pistons (Cyan in Normal, Crimson Red in Evil)
  [-0.046, 0.046].forEach((px) => {
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.10, 0.038), pistonGlowMat);
    rod.position.set(0.01 + px, -0.455, 0);
    rightArm.add(rod);
  });
  const rodCross = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.024, 0.044), pistonGlowMat);
  rodCross.position.set(0.01, -0.445, 0);
  rightArm.add(rodCross);

  // 2-Prong Mechanical Pincer Claw
  const wristHub = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.048, 0.13), steelLightMat);
  wristHub.position.set(0.01, -0.505, 0);
  rightArm.add(wristHub);

  const buildPincerJaw = (side: -1 | 1) => {
    const jawGroup = new THREE.Group();
    jawGroup.position.set(0.01 + side * 0.052, -0.53, 0);
    const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.078), clawMat);
    upperBlade.position.set(side * 0.032, -0.04, 0);
    upperBlade.rotation.z = side * 0.42;
    const tipBlade = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.088, 0.068), clawMat);
    tipBlade.position.set(side * 0.022, -0.105, 0);
    tipBlade.rotation.z = -side * 0.56;
    jawGroup.add(upperBlade, tipBlade);
    return jawGroup;
  };
  const pincerJawL = buildPincerJaw(-1);
  const pincerJawR = buildPincerJaw(1);
  rightArm.add(pincerJawL, pincerJawR);
  bodyPivot.add(rightArm);

  // 4. Black Block Head + Vertical White Stripe + Red Monocle + Mood Face + 3-Prong Crown
  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.30, 0.31), blackMat);
  headBox.castShadow = true;
  head.add(headBox);

  // Vertical white stripe running down the +X side (front, top, back)
  const stripeFront = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.302, 0.012), whiteMat);
  stripeFront.position.set(0.086, 0, 0.154);
  const stripeTop = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.314), whiteMat);
  stripeTop.position.set(0.086, 0.15, 0);
  const stripeBack = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.302, 0.012), whiteMat);
  stripeBack.position.set(0.086, 0, -0.154);
  head.add(stripeFront, stripeTop, stripeBack);

  // Right Eye (+X over white stripe): Red square monocle with cyan '*' (Normal) or yellow '+' (Evil)
  const monocle = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.098, 0.018), redMonocleMat);
  monocle.position.set(0.086, 0.022, 0.161);
  head.add(monocle);

  if (evil) {
    const plusV = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.074, 0.012), eyeYellowMat);
    plusV.position.set(0.086, 0.022, 0.172);
    const plusH = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.02, 0.012), eyeYellowMat);
    plusH.position.set(0.086, 0.022, 0.172);
    head.add(plusV, plusH);
  } else {
    [0, Math.PI / 3, -Math.PI / 3].forEach((rotZ) => {
      const starBar = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.068, 0.012), cyanCrackMat);
      starBar.position.set(0.086, 0.022, 0.172);
      starBar.rotation.z = rotZ;
      head.add(starBar);
    });
  }

  // Left Eye (-X on black face) & Mouth
  if (evil) {
    // Glowing Yellow 'X' eye
    [0.78, -0.78].forEach((rotZ) => {
      const xBar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.092, 0.016), eyeYellowMat);
      xBar.position.set(-0.072, 0.028, 0.162);
      xBar.rotation.z = rotZ;
      head.add(xBar);
    });

    // Jagged White Shark-Tooth Grin
    const mouthCavity = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.072, 0.014), blackMat);
    mouthCavity.position.set(-0.01, -0.072, 0.160);
    const mouthOutlineTop = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.012, 0.016), whiteMat);
    mouthOutlineTop.position.set(-0.01, -0.038, 0.164);
    const mouthOutlineBot = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.012, 0.016), whiteMat);
    mouthOutlineBot.position.set(-0.01, -0.106, 0.164);
    head.add(mouthCavity, mouthOutlineTop, mouthOutlineBot);

    const toothGeo = new THREE.BoxGeometry(0.016, 0.068, 0.014);
    for (let t = 0; t < 5; t++) {
      const tx = -0.085 + t * 0.038;
      const tooth = new THREE.Mesh(toothGeo, whiteMat);
      tooth.position.set(tx, -0.072, 0.165);
      tooth.rotation.z = t % 2 === 0 ? 0.36 : -0.36;
      head.add(tooth);
    }
  } else {
    // Calm closed downward-curved white eye
    const eyeMid = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.015, 0.015), whiteMat);
    eyeMid.position.set(-0.072, 0.016, 0.161);
    const eyeTipL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.015, 0.015), whiteMat);
    eyeTipL.position.set(-0.104, 0.024, 0.161);
    eyeTipL.rotation.z = -0.45;
    const eyeTipR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.015, 0.015), whiteMat);
    eyeTipR.position.set(-0.04, 0.024, 0.161);
    eyeTipR.rotation.z = 0.45;
    head.add(eyeMid, eyeTipL, eyeTipR);

    // Sad downward frown mouth
    const frownMid = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.015), whiteMat);
    frownMid.position.set(-0.028, -0.064, 0.161);
    const frownL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.015), whiteMat);
    frownL.position.set(-0.062, -0.074, 0.161);
    frownL.rotation.z = 0.55;
    const frownR = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.015), whiteMat);
    frownR.position.set(0.006, -0.074, 0.161);
    frownR.rotation.z = -0.55;
    head.add(frownMid, frownL, frownR);
  }

  // Golden Yellow 3-Prong Crown + Subtle Grey Inner Rim
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 0.155, 0);

  const crownInnerBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.055, 0.25),
    crownInnerRimMat,
  );
  crownInnerBand.position.y = 0.028;
  crownGroup.add(crownInnerBand);

  const crownBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.285), crownGoldMat);
  crownBase.position.y = 0.038;
  crownBase.castShadow = true;
  crownGroup.add(crownBase);

  const leftProng = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.14, 0.22), crownGoldMat);
  leftProng.position.set(-0.122, 0.11, 0);
  leftProng.castShadow = true;

  const centerProng = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.20, 0.24), crownGoldMat);
  centerProng.position.set(0, 0.14, 0);
  centerProng.castShadow = true;

  const rightProng = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.14, 0.22), crownGoldMat);
  rightProng.position.set(0.122, 0.11, 0);
  rightProng.castShadow = true;

  crownGroup.add(leftProng, centerProng, rightProng);
  head.add(crownGroup);
  bodyPivot.add(head);

  // 5. Flashlight rig (attached only when enableLight === true)
  const flashlight = new THREE.SpotLight(
    0xfff1d6,
    enableLight ? 20 : 0,
    28,
    Math.PI / 3.8,
    0.48,
    1.15,
  );
  flashlight.position.set(0, 1.32, 0.25);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.25, 10);
  if (enableLight) {
    group.add(flashlight);
    group.add(flashlightTarget);
  }
  flashlight.target = flashlightTarget;

  return {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    flashlight,
    flashlightTarget,
    cargoSlots,
    pincerJawL,
    pincerJawR,
  };
}

function addWryRobloxFace(
  head: THREE.Group,
  featureMat: THREE.Material,
  frontZ: number,
): void {
  // Small vertical oval eyes (centered slightly close together)
  const eyeGeo = new THREE.BoxGeometry(0.028, 0.056, 0.016);
  const leftEye = new THREE.Mesh(eyeGeo, featureMat);
  leftEye.position.set(-0.044, 0.028, frontZ);
  const rightEye = new THREE.Mesh(eyeGeo, featureMat);
  rightEye.position.set(0.044, 0.028, frontZ);

  // Raised slanted eyebrow above right eye (viewer's right)
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.013, 0.016), featureMat);
  brow.position.set(0.058, 0.072, frontZ);
  brow.rotation.z = -0.22;

  // Tiny center-left nose tick mark between eyes
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.016), featureMat);
  nose.position.set(-0.008, -0.002, frontZ);
  nose.rotation.z = 0.45;

  // Short slightly slanted deadpan black mouth
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.015, 0.016), featureMat);
  mouth.position.set(-0.004, -0.064, frontZ);
  mouth.rotation.z = -0.11;

  head.add(leftEye, rightEye, brow, nose, mouth);
}

function buildCollaredCoatTorso(
  bodyPivot: THREE.Group,
  coatMat: THREE.Material,
  blackMat: THREE.Material,
): THREE.Mesh[] {
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.57, 0.33), coatMat);
  torso.position.y = 0.87;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const vNeckShape = new THREE.Shape();
  vNeckShape.moveTo(-0.15, 0.135);
  vNeckShape.lineTo(0.15, 0.135);
  vNeckShape.lineTo(0, -0.055);
  vNeckShape.closePath();
  const vNeckGeo = new THREE.ExtrudeGeometry(vNeckShape, { depth: 0.024, bevelEnabled: false });
  vNeckGeo.center();
  const vNeckFront = new THREE.Mesh(vNeckGeo, blackMat);
  vNeckFront.position.set(0, 1.07, 0.163);
  bodyPivot.add(vNeckFront);

  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.41, 0.018), blackMat);
  placket.position.set(0, 0.79, 0.167);
  bodyPivot.add(placket);

  const btnGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.022, 12);
  btnGeo.rotateX(Math.PI / 2);
  [0.88, 0.72].forEach((by) => {
    const btn = new THREE.Mesh(btnGeo, blackMat);
    btn.position.set(0.05, by, 0.169);
    bodyPivot.add(btn);
  });

  const cargoSlots: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.085, 0.18),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2,
      }),
    );
    box.position.set(0, 0.62 + i * 0.1, -0.28);
    box.visible = false;
    bodyPivot.add(box);
    cargoSlots.push(box);
  }
  return cargoSlots;
}

/**
 * Custom 3D R6 Rig for "견습생" (Apprentice Bellboy / rookie):
 * - White blocky head with deadpan wry expression
 * - Bright red bellboy cap with brim & crisp black lowercase 'h' emblem
 * - Bright red collared hotel coat with black V-neck, placket & 2 buttons
 * - 3-tone R6 blocky arms (Red shoulder -> White middle -> Black hand) + yellow-striped flashlight in right hand
 * - Solid black blocky R6 legs
 */
export function createApprenticeBellboyRig(
  textures: ShaftTextures,
  enableLight = true,
): ScavengerRig {
  const group = new THREE.Group();

  const shGeo = new THREE.PlaneGeometry(1.24, 1.24);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(
    shGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );
  sh.position.y = 0.025;
  group.add(sh);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0f,
    roughness: 0.62,
    metalness: 0.12,
  });
  const blackFaceMat = new THREE.MeshBasicMaterial({ color: 0x09090d });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xf02424,
    roughness: 0.48,
    metalness: 0.08,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xfafafa,
    roughness: 0.45,
    metalness: 0.05,
  });
  const yellowTorchMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.2,
  });
  const torchLensMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // Solid black R6 legs
  const legGeo = new THREE.BoxGeometry(0.25, 0.56, 0.27);
  const leftLeg = new THREE.Mesh(legGeo, blackMat);
  leftLeg.position.set(-0.15, 0.31, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, blackMat);
  rightLeg.position.set(0.15, 0.31, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(leftLeg, rightLeg);

  const cargoSlots = buildCollaredCoatTorso(bodyPivot, redMat, blackMat);

  // 3-Tone R6 Arms: Red Shoulder -> White Middle -> Black Hand
  const buildThreeToneArm = (xPos: number) => {
    const arm = new THREE.Group();
    arm.position.set(xPos, 1.1, 0);

    const upperRed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.25), redMat);
    upperRed.position.y = -0.095;
    upperRed.castShadow = true;

    const midWhite = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.25), whiteMat);
    midWhite.position.y = -0.3;
    midWhite.castShadow = true;

    const cuffBlack = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.14, 0.252), blackMat);
    cuffBlack.position.y = -0.48;
    cuffBlack.castShadow = true;

    arm.add(upperRed, midWhite, cuffBlack);
    bodyPivot.add(arm);
    return arm;
  };

  const leftArm = buildThreeToneArm(-0.42);
  const rightArm = buildThreeToneArm(0.42);

  // Handheld yellow & black flashlight on right hand
  const torchGroup = new THREE.Group();
  torchGroup.position.set(0, -0.51, 0.14);
  torchGroup.rotation.x = Math.PI / 2;
  const torchBody = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.2, 12), yellowTorchMat);
  const torchStripe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.02, 12), blackMat);
  torchStripe1.position.y = -0.015;
  const torchStripe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.02, 12), blackMat);
  torchStripe2.position.y = 0.035;
  const torchLens = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.015, 12), torchLensMat);
  torchLens.position.y = 0.102;
  torchGroup.add(torchBody, torchStripe1, torchStripe2, torchLens);
  rightArm.add(torchGroup);

  // White R6 Head + Expression + Red Bellboy Cap with black 'h'
  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.29, 0.3), whiteMat);
  headBox.castShadow = true;
  head.add(headBox);

  addWryRobloxFace(head, blackFaceMat, 0.153);

  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.15, 0.01);

  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.13, 0.33), redMat);
  capCrown.position.y = 0.065;
  capCrown.castShadow = true;

  const capTopRound = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.045, 0.29), redMat);
  capTopRound.position.y = 0.145;

  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.032, 0.13), redMat);
  capBrim.position.set(0, 0.01, 0.2);
  capBrim.rotation.x = 0.1;

  // Crisp black lowercase 'h' on cap front (+Z)
  const hLeft = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.105, 0.016), blackFaceMat);
  hLeft.position.set(-0.026, 0.072, 0.168);
  const hArch = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.022, 0.016), blackFaceMat);
  hArch.position.set(0.002, 0.068, 0.168);
  const hRight = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.058, 0.016), blackFaceMat);
  hRight.position.set(0.026, 0.048, 0.168);

  capGroup.add(capCrown, capTopRound, capBrim, hLeft, hArch, hRight);
  head.add(capGroup);
  bodyPivot.add(head);

  const flashlight = new THREE.SpotLight(0xfff1d6, enableLight ? 20 : 0, 28, Math.PI / 3.8, 0.48, 1.15);
  flashlight.position.set(0, 1.32, 0.25);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.25, 10);
  if (enableLight) {
    group.add(flashlight);
    group.add(flashlightTarget);
  }
  flashlight.target = flashlightTarget;

  return {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    flashlight,
    flashlightTarget,
    cargoSlots,
  };
}

/**
 * Custom 3D R6 Rig for "러너" (Runner / courier):
 * - White blocky head with deadpan wry expression
 * - Sky-blue/cyan headband with right-side ribbon tail
 * - Sky-blue/cyan collared jacket with black V-neck, placket & 2 buttons
 * - R6 blocky arms with black upper shoulders & pure white lower arms/hands
 * - Solid black blocky R6 legs
 */
export function createRunnerRig(
  textures: ShaftTextures,
  enableLight = true,
): ScavengerRig {
  const group = new THREE.Group();

  const shGeo = new THREE.PlaneGeometry(1.24, 1.24);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(
    shGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );
  sh.position.y = 0.025;
  group.add(sh);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0f,
    roughness: 0.62,
    metalness: 0.12,
  });
  const blackFaceMat = new THREE.MeshBasicMaterial({ color: 0x09090d });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x16a8ff,
    roughness: 0.44,
    metalness: 0.1,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xfafafa,
    roughness: 0.45,
    metalness: 0.05,
  });

  // Solid black R6 legs
  const legGeo = new THREE.BoxGeometry(0.25, 0.56, 0.27);
  const leftLeg = new THREE.Mesh(legGeo, blackMat);
  leftLeg.position.set(-0.15, 0.31, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, blackMat);
  rightLeg.position.set(0.15, 0.31, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(leftLeg, rightLeg);

  const cargoSlots = buildCollaredCoatTorso(bodyPivot, cyanMat, blackMat);

  // R6 Arms: Black Upper Shoulder -> Pure White Lower Arm & Hand
  const buildRunnerArm = (xPos: number) => {
    const arm = new THREE.Group();
    arm.position.set(xPos, 1.1, 0);

    const upperBlack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.19, 0.25), blackMat);
    upperBlack.position.y = -0.095;
    upperBlack.castShadow = true;

    const lowerWhite = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.36, 0.25), whiteMat);
    lowerWhite.position.y = -0.37;
    lowerWhite.castShadow = true;

    arm.add(upperBlack, lowerWhite);
    bodyPivot.add(arm);
    return arm;
  };

  const leftArm = buildRunnerArm(-0.42);
  const rightArm = buildRunnerArm(0.42);

  // White R6 Head + Expression + Sky-Blue Headband with hanging side ribbon
  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.29, 0.3), whiteMat);
  headBox.castShadow = true;
  head.add(headBox);

  addWryRobloxFace(head, blackFaceMat, 0.153);

  const headband = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.088, 0.322), cyanMat);
  headband.position.set(0, 0.088, 0);
  headband.castShadow = true;
  const ribbonTail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.21, 0.09), cyanMat);
  ribbonTail.position.set(0.185, -0.02, -0.02);
  ribbonTail.rotation.z = -0.08;
  ribbonTail.castShadow = true;
  head.add(headband, ribbonTail);

  bodyPivot.add(head);

  const flashlight = new THREE.SpotLight(0xfff1d6, enableLight ? 20 : 0, 28, Math.PI / 3.8, 0.48, 1.15);
  flashlight.position.set(0, 1.32, 0.25);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.25, 10);
  if (enableLight) {
    group.add(flashlight);
    group.add(flashlightTarget);
  }
  flashlight.target = flashlightTarget;

  return {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    flashlight,
    flashlightTarget,
    cargoSlots,
  };
}

/**
 * Custom 3D R6 Rig for "트레저 헌터" (Treasure Hunter / treasure_hunter):
 * - White blocky R6 head with straight black dash mouth
 * - Black dome helmet with bold yellow meridian stripes + dark olive wraparound tactical goggles
 * - Solid black R6 torso with bright yellow upper-left chest pocket badge
 * - R6 blocky arms with bright yellow upper shoulders & pure white lower forearms/hands
 * - Solid black blocky R6 legs
 */
export function createTreasureHunterRig(
  textures: ShaftTextures,
  enableLight = true,
): ScavengerRig {
  const group = new THREE.Group();

  const shGeo = new THREE.PlaneGeometry(1.24, 1.24);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(
    shGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );
  sh.position.y = 0.025;
  group.add(sh);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0f,
    roughness: 0.64,
    metalness: 0.12,
  });
  const blackFaceMat = new THREE.MeshBasicMaterial({ color: 0x09090d });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xfafafa,
    roughness: 0.44,
    metalness: 0.05,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xffe81a,
    emissive: 0xeab308,
    emissiveIntensity: 0.14,
    roughness: 0.36,
    metalness: 0.14,
  });
  const goggleFrameMat = new THREE.MeshStandardMaterial({
    color: 0x111317,
    roughness: 0.42,
    metalness: 0.34,
  });
  const goggleLensMat = new THREE.MeshStandardMaterial({
    color: 0x353c2c,
    roughness: 0.16,
    metalness: 0.3,
  });

  // Solid black R6 legs
  const legGeo = new THREE.BoxGeometry(0.25, 0.56, 0.27);
  const leftLeg = new THREE.Mesh(legGeo, blackMat);
  leftLeg.position.set(-0.15, 0.31, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, blackMat);
  rightLeg.position.set(0.15, 0.31, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(leftLeg, rightLeg);

  // Solid black R6 torso + yellow chest pocket badge
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.57, 0.33), blackMat);
  torso.position.y = 0.87;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const chestBadge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.135, 0.018), yellowMat);
  chestBadge.position.set(0.13, 0.99, 0.168);
  bodyPivot.add(chestBadge);

  const badgeFlapSeam = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.013, 0.01), blackMat);
  badgeFlapSeam.position.set(0.13, 1.022, 0.174);
  bodyPivot.add(badgeFlapSeam);

  // Back cargo slots
  const cargoSlots: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.085, 0.18),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2,
      }),
    );
    box.position.set(0, 0.62 + i * 0.1, -0.28);
    box.visible = false;
    bodyPivot.add(box);
    cargoSlots.push(box);
  }

  // R6 Arms: Yellow Upper Shoulder Sleeve -> White Bare Lower Arm & Hand
  const buildHunterArm = (xPos: number) => {
    const arm = new THREE.Group();
    arm.position.set(xPos, 1.1, 0);

    const upperYellow = new THREE.Mesh(new THREE.BoxGeometry(0.224, 0.2, 0.254), yellowMat);
    upperYellow.position.y = -0.1;
    upperYellow.castShadow = true;

    const lowerWhite = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.35, 0.25), whiteMat);
    lowerWhite.position.y = -0.375;
    lowerWhite.castShadow = true;

    arm.add(upperYellow, lowerWhite);
    bodyPivot.add(arm);
    return arm;
  };

  const leftArm = buildHunterArm(-0.42);
  const rightArm = buildHunterArm(0.42);

  // White R6 Head + Dash Mouth + Yellow/Black Striped Dome Helmet + Olive Tactical Goggles
  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.29, 0.3), whiteMat);
  headBox.castShadow = true;
  head.add(headBox);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.016, 0.016), blackFaceMat);
  mouth.position.set(0.004, -0.068, 0.153);
  mouth.rotation.z = 0.11;
  head.add(mouth);

  // Striped Dome Helmet
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.062, -0.004);
  helmetGroup.scale.set(1.06, 0.96, 1.02);

  const helmetDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.186, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    blackMat,
  );
  helmetDome.castShadow = true;
  helmetGroup.add(helmetDome);

  const helmetRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.192, 0.036, 20),
    blackMat,
  );
  helmetRim.position.y = 0.008;
  helmetGroup.add(helmetRim);

  // Bold yellow dome stripes flanking the black center band
  [-0.92, -0.42, 0.42, 0.92].forEach((tiltAngle) => {
    const stripePivot = new THREE.Group();
    stripePivot.rotation.z = tiltAngle;
    const stripeArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.187, 0.023, 8, 20, Math.PI * 0.98),
      yellowMat,
    );
    stripeArc.rotation.y = Math.PI / 2;
    stripePivot.add(stripeArc);
    helmetGroup.add(stripePivot);
  });
  head.add(helmetGroup);

  // Wraparound Dark Olive Tactical Goggles
  const frameShape = new THREE.Shape();
  frameShape.moveTo(-0.165, 0.056);
  frameShape.lineTo(0.165, 0.056);
  frameShape.lineTo(0.152, -0.034);
  frameShape.lineTo(0.075, -0.048);
  frameShape.lineTo(0.022, -0.014);
  frameShape.lineTo(-0.022, -0.014);
  frameShape.lineTo(-0.075, -0.048);
  frameShape.lineTo(-0.152, -0.034);
  frameShape.closePath();

  const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
    depth: 0.028,
    bevelEnabled: false,
  });
  const goggleFrame = new THREE.Mesh(frameGeo, goggleFrameMat);
  goggleFrame.position.set(0, 0.026, 0.136);
  head.add(goggleFrame);

  const lensShape = new THREE.Shape();
  lensShape.moveTo(-0.144, 0.04);
  lensShape.lineTo(0.144, 0.04);
  lensShape.lineTo(0.133, -0.024);
  lensShape.lineTo(0.074, -0.036);
  lensShape.lineTo(0.026, -0.003);
  lensShape.lineTo(-0.026, -0.003);
  lensShape.lineTo(-0.074, -0.036);
  lensShape.lineTo(-0.133, -0.024);
  lensShape.closePath();

  const lensGeo = new THREE.ExtrudeGeometry(lensShape, {
    depth: 0.012,
    bevelEnabled: false,
  });
  const goggleLens = new THREE.Mesh(lensGeo, goggleLensMat);
  goggleLens.position.set(0, 0.026, 0.156);
  head.add(goggleLens);

  // Side goggle temples wrapping onto head sides
  [-0.165, 0.165].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.044, 0.28), goggleFrameMat);
    strap.position.set(sx, 0.032, 0.015);
    head.add(strap);
  });

  bodyPivot.add(head);

  const flashlight = new THREE.SpotLight(0xfff1d6, enableLight ? 20 : 0, 28, Math.PI / 3.8, 0.48, 1.15);
  flashlight.position.set(0, 1.32, 0.25);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.25, 10);
  if (enableLight) {
    group.add(flashlight);
    group.add(flashlightTarget);
  }
  flashlight.target = flashlightTarget;

  return {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    flashlight,
    flashlightTarget,
    cargoSlots,
  };
}

/**
 * Custom 3D R6 Rig for "심연 탐험가" (Abyss Explorer / shadow_stalker):
 * - Matte black R6 head with crisp white horizontal curved slit/mouth
 * - Pointed lavender-purple wizard hat with yellow-trimmed brim & yellow shield-star crest
 * - Lavender-purple tunic with black V-collar, center vertical stripe & two horizontal yellow stripes
 * - Lavender-purple upper sleeves with 2 yellow cuff stripes + yellow button dot, black lower forearms/hands
 * - Lavender-purple upper legs with yellow vertical trim & V-collar over matte black lower boots
 */
export function createAbyssExplorerRig(
  textures: ShaftTextures,
  enableLight = true,
): ScavengerRig {
  const group = new THREE.Group();

  const shGeo = new THREE.PlaneGeometry(1.24, 1.24);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(
    shGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );
  sh.position.y = 0.025;
  group.add(sh);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const purpleMat = new THREE.MeshStandardMaterial({
    color: 0x8e72e8,
    roughness: 0.52,
    metalness: 0.06,
  });
  const purpleHatMat = new THREE.MeshStandardMaterial({
    color: 0x8265dd,
    roughness: 0.56,
    metalness: 0.06,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0f,
    roughness: 0.66,
    metalness: 0.1,
  });
  const blackClothMat = new THREE.MeshStandardMaterial({
    color: 0x101118,
    roughness: 0.58,
    metalness: 0.08,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xffe81a,
    emissive: 0xd97706,
    emissiveIntensity: 0.16,
    roughness: 0.34,
    metalness: 0.18,
  });
  const whiteFeatureMat = new THREE.MeshBasicMaterial({ color: 0xfafafa });

  // R6 Legs: Lavender upper leg with yellow center/V-trim + matte black lower boots
  const legGeo = new THREE.BoxGeometry(0.25, 0.56, 0.27);
  const bootGeo = new THREE.BoxGeometry(0.258, 0.195, 0.278);
  const thighStripeGeo = new THREE.BoxGeometry(0.02, 0.21, 0.016);
  const vTrimGeo = new THREE.BoxGeometry(0.145, 0.02, 0.018);

  const buildAbyssLeg = (xPos: number): THREE.Mesh => {
    const leg = new THREE.Mesh(legGeo, purpleMat);
    leg.position.set(xPos, 0.31, 0);
    leg.castShadow = true;

    const boot = new THREE.Mesh(bootGeo, blackMat);
    boot.position.set(0, -0.184, 0);
    boot.castShadow = true;
    leg.add(boot);

    const frontLine = new THREE.Mesh(thighStripeGeo, yellowMat);
    frontLine.position.set(0, 0.03, 0.14);
    leg.add(frontLine);

    const vLeft = new THREE.Mesh(vTrimGeo, yellowMat);
    vLeft.position.set(-0.06, -0.055, 0.141);
    vLeft.rotation.z = -0.38;
    const vRight = new THREE.Mesh(vTrimGeo, yellowMat);
    vRight.position.set(0.06, -0.055, 0.141);
    vRight.rotation.z = 0.38;
    leg.add(vLeft, vRight);

    return leg;
  };

  const leftLeg = buildAbyssLeg(-0.15);
  const rightLeg = buildAbyssLeg(0.15);
  bodyPivot.add(leftLeg, rightLeg);

  // Lavender Tunic Torso + Black V-Collar & Vertical Center Line + Two Yellow Horizontal Bands
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.57, 0.33), purpleMat);
  torso.position.y = 0.87;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const vNeckShape = new THREE.Shape();
  vNeckShape.moveTo(-0.14, 0.13);
  vNeckShape.lineTo(0.14, 0.13);
  vNeckShape.lineTo(0, -0.065);
  vNeckShape.closePath();
  const vNeckGeo = new THREE.ExtrudeGeometry(vNeckShape, { depth: 0.024, bevelEnabled: false });
  vNeckGeo.center();
  const vNeckFront = new THREE.Mesh(vNeckGeo, blackClothMat);
  vNeckFront.position.set(0, 1.07, 0.166);
  bodyPivot.add(vNeckFront);

  const bandGeo = new THREE.BoxGeometry(0.592, 0.026, 0.342);
  const upperStripe = new THREE.Mesh(bandGeo, yellowMat);
  upperStripe.position.y = 0.94;
  const lowerStripe = new THREE.Mesh(bandGeo, yellowMat);
  lowerStripe.position.y = 0.77;
  bodyPivot.add(upperStripe, lowerStripe);

  const centerPlacketFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.56, 0.022),
    blackClothMat,
  );
  centerPlacketFront.position.set(0, 0.87, 0.17);
  const centerPlacketBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.56, 0.018),
    blackClothMat,
  );
  centerPlacketBack.position.set(0, 0.87, -0.17);
  bodyPivot.add(centerPlacketFront, centerPlacketBack);

  const cargoSlots: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.085, 0.18),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2,
      }),
    );
    box.position.set(0, 0.62 + i * 0.1, -0.28);
    box.visible = false;
    bodyPivot.add(box);
    cargoSlots.push(box);
  }

  // R6 Arms: Lavender Upper Sleeve (2 Yellow Bands + Yellow Button Dot) -> Black Lower Arm & Hand
  const cuffBandGeo = new THREE.BoxGeometry(0.23, 0.024, 0.26);
  const dotGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.018, 12);
  dotGeo.rotateX(Math.PI / 2);

  const buildAbyssArm = (xPos: number) => {
    const arm = new THREE.Group();
    arm.position.set(xPos, 1.1, 0);

    const upperPurple = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.24, 0.252), purpleMat);
    upperPurple.position.y = -0.12;
    upperPurple.castShadow = true;

    const band1 = new THREE.Mesh(cuffBandGeo, yellowMat);
    band1.position.y = -0.155;
    const band2 = new THREE.Mesh(cuffBandGeo, yellowMat);
    band2.position.y = -0.21;

    const sideSign = xPos < 0 ? -1 : 1;
    const buttonDot = new THREE.Mesh(dotGeo, yellowMat);
    buttonDot.position.set(sideSign * 0.055, -0.072, 0.13);

    const lowerBlack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.31, 0.25), blackMat);
    lowerBlack.position.y = -0.395;
    lowerBlack.castShadow = true;

    arm.add(upperPurple, band1, band2, buttonDot, lowerBlack);
    bodyPivot.add(arm);
    return arm;
  };

  const leftArm = buildAbyssArm(-0.42);
  const rightArm = buildAbyssArm(0.42);

  // Matte Black Head + Crisp White Curved Slit + Pointed Wizard Hat with Yellow Star Crest
  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.29, 0.3), blackMat);
  headBox.castShadow = true;
  head.add(headBox);

  // Slight arched white horizontal line across black face
  const slitCenter = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.016, 0.016), whiteFeatureMat);
  slitCenter.position.set(0, 0.024, 0.153);
  const slitLeft = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.015, 0.016), whiteFeatureMat);
  slitLeft.position.set(-0.036, 0.019, 0.153);
  slitLeft.rotation.z = 0.28;
  const slitRight = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.015, 0.016), whiteFeatureMat);
  slitRight.position.set(0.036, 0.019, 0.153);
  slitRight.rotation.z = -0.28;
  head.add(slitCenter, slitLeft, slitRight);

  // Pointed Purple Wizard Hat
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.145, 0);
  hatGroup.rotation.x = -0.07;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.03, 20), purpleHatMat);
  brim.position.y = 0.015;
  brim.castShadow = true;
  hatGroup.add(brim);

  const brimYellowRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.336, 0.017, 8, 24),
    yellowMat,
  );
  brimYellowRing.rotation.x = Math.PI / 2;
  brimYellowRing.position.y = 0.016;
  hatGroup.add(brimYellowRing);

  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.205, 0.33, 16), purpleHatMat);
  hatCone.position.y = 0.178;
  hatCone.castShadow = true;
  hatGroup.add(hatCone);

  const hatTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 14), purpleHatMat);
  hatTip.position.set(0.052, 0.365, -0.03);
  hatTip.rotation.z = -0.35;
  hatTip.rotation.x = -0.14;
  hatTip.castShadow = true;
  hatGroup.add(hatTip);

  // Yellow Shield Frame + 5-Point Star Emblem on Front Cone (+Z)
  const crestGroup = new THREE.Group();
  crestGroup.position.set(0, 0.165, 0.14);
  crestGroup.rotation.x = -0.49;

  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.082);
  shieldShape.lineTo(-0.08, 0.066);
  shieldShape.lineTo(-0.07, -0.022);
  shieldShape.lineTo(0, -0.084);
  shieldShape.lineTo(0.07, -0.022);
  shieldShape.lineTo(0.08, 0.066);
  shieldShape.closePath();

  const shieldHole = new THREE.Path();
  shieldHole.moveTo(0, 0.065);
  shieldHole.lineTo(0.064, 0.052);
  shieldHole.lineTo(0.055, -0.016);
  shieldHole.lineTo(0, -0.066);
  shieldHole.lineTo(-0.055, -0.016);
  shieldHole.lineTo(-0.064, 0.052);
  shieldHole.closePath();
  shieldShape.holes.push(shieldHole);

  const shieldMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shieldShape, { depth: 0.016, bevelEnabled: false }),
    yellowMat,
  );
  crestGroup.add(shieldMesh);

  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 0.047 : 0.019;
    const sx = Math.cos(angle) * r;
    const sy = Math.sin(angle) * r;
    if (i === 0) starShape.moveTo(sx, sy);
    else starShape.lineTo(sx, sy);
  }
  starShape.closePath();

  const starMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(starShape, { depth: 0.018, bevelEnabled: false }),
    yellowMat,
  );
  starMesh.position.set(0, 0.004, 0.002);
  crestGroup.add(starMesh);

  hatGroup.add(crestGroup);
  head.add(hatGroup);
  bodyPivot.add(head);

  const flashlight = new THREE.SpotLight(0xfff1d6, enableLight ? 20 : 0, 28, Math.PI / 3.8, 0.48, 1.15);
  flashlight.position.set(0, 1.32, 0.25);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.25, 10);
  if (enableLight) {
    group.add(flashlight);
    group.add(flashlightTarget);
  }
  flashlight.target = flashlightTarget;

  return {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    flashlight,
    flashlightTarget,
    cargoSlots,
  };
}

/**
 * Custom 3D R6 Rig for "그랜드 마스터" (Grandmaster / vip_chairman):
 * - Royal red velvet crown framed with golden base rim, crossing gold arches, and top finial
 * - Pure white blocky R6 head
 * - Royal crimson coat with black center placket seam & scalloped white ermine fur collar with black spots
 * - Royal crimson blocky R6 arms topped with golden-yellow shoulder caps
 * - Solid matte black blocky R6 legs
 */
export function createGrandmasterRig(
  textures: ShaftTextures,
  enableLight = true,
): ScavengerRig {
  const group = new THREE.Group();

  const shGeo = new THREE.PlaneGeometry(1.26, 1.26);
  shGeo.rotateX(-Math.PI / 2);
  const sh = new THREE.Mesh(
    shGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.54,
    }),
  );
  sh.position.y = 0.025;
  group.add(sh);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0f,
    roughness: 0.64,
    metalness: 0.12,
  });
  const redCoatMat = new THREE.MeshStandardMaterial({
    color: 0xe11d2a,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.12,
    roughness: 0.52,
    metalness: 0.08,
  });
  const velvetRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.16,
    roughness: 0.72,
    metalness: 0.05,
  });
  const whiteHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfafafa,
    roughness: 0.42,
    metalness: 0.04,
  });
  const furWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xfafafa,
    roughness: 0.86,
    metalness: 0.02,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.24,
    roughness: 0.24,
    metalness: 0.74,
  });

  // 1. Solid Matte Black R6 Legs
  const legGeo = new THREE.BoxGeometry(0.25, 0.56, 0.27);
  const leftLeg = new THREE.Mesh(legGeo, blackMat);
  leftLeg.position.set(-0.15, 0.31, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, blackMat);
  rightLeg.position.set(0.15, 0.31, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(leftLeg, rightLeg);

  // 2. Royal Crimson Torso + Black Center Placket & Hem + White Ermine Fur Collar with Black Spots
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.57, 0.33), redCoatMat);
  torso.position.y = 0.87;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const hemBorder = new THREE.Mesh(new THREE.BoxGeometry(0.59, 0.024, 0.34), blackMat);
  hemBorder.position.set(0, 0.59, 0);
  bodyPivot.add(hemBorder);

  const centerPlacketFront = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.56, 0.02), blackMat);
  centerPlacketFront.position.set(0, 0.87, 0.168);
  const centerPlacketBack = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.56, 0.018), blackMat);
  centerPlacketBack.position.set(0, 0.87, -0.168);
  bodyPivot.add(centerPlacketFront, centerPlacketBack);

  // Scalloped White Ermine Fur Lapels flanking the center seam + tiny black spots
  const furLobeGeo = new THREE.BoxGeometry(0.165, 0.135, 0.055);
  const furShoulderGeo = new THREE.BoxGeometry(0.18, 0.045, 0.355);
  const ermineSpotGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.016, 8);
  ermineSpotGeo.rotateX(Math.PI / 2);

  [-1, 1].forEach((side) => {
    const shoulderFur = new THREE.Mesh(furShoulderGeo, furWhiteMat);
    shoulderFur.position.set(side * 0.165, 1.158, 0);
    shoulderFur.castShadow = true;
    bodyPivot.add(shoulderFur);

    const lobeCoords: Array<[number, number, number]> = [
      [side * 0.175, 1.07, 1.04],
      [side * 0.155, 0.945, 1.0],
      [side * 0.145, 0.82, 0.9],
    ];
    lobeCoords.forEach(([lx, ly, sc]) => {
      const lobe = new THREE.Mesh(furLobeGeo, furWhiteMat);
      lobe.position.set(lx, ly, 0.166);
      lobe.scale.set(sc, sc, 1);
      lobe.castShadow = true;
      bodyPivot.add(lobe);
    });

    // Scattered black ermine dots on the white fur collar
    const spotOffsets: Array<[number, number]> = [
      [side * 0.175, 1.08],
      [side * 0.13, 0.96],
      [side * 0.185, 0.91],
      [side * 0.14, 0.825],
    ];
    spotOffsets.forEach(([sx, sy]) => {
      const spot = new THREE.Mesh(ermineSpotGeo, blackMat);
      spot.position.set(sx, sy, 0.193);
      bodyPivot.add(spot);
    });
  });

  // Back cargo slots (compatible with Chapter 1 & Chapter 5)
  const cargoSlots: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.085, 0.18),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2,
      }),
    );
    box.position.set(0, 0.62 + i * 0.1, -0.28);
    box.visible = false;
    bodyPivot.add(box);
    cargoSlots.push(box);
  }

  // 3. Royal Crimson R6 Arms topped with Golden-Yellow Shoulder Caps
  const buildGrandmasterArm = (xPos: number) => {
    const arm = new THREE.Group();
    arm.position.set(xPos, 1.1, 0);

    const goldShoulderBlock = new THREE.Mesh(new THREE.BoxGeometry(0.228, 0.12, 0.258), goldMat);
    goldShoulderBlock.position.y = -0.055;
    goldShoulderBlock.castShadow = true;

    const goldShoulderCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.112, 0.118, 0.055, 14),
      goldMat,
    );
    goldShoulderCap.position.y = 0.025;
    goldShoulderCap.scale.set(1.0, 1.0, 1.1);
    goldShoulderCap.castShadow = true;

    const redSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.435, 0.252), redCoatMat);
    redSleeve.position.y = -0.332;
    redSleeve.castShadow = true;

    const cuffTrim = new THREE.Mesh(new THREE.BoxGeometry(0.228, 0.02, 0.258), blackMat);
    cuffTrim.position.y = -0.542;

    arm.add(goldShoulderBlock, goldShoulderCap, redSleeve, cuffTrim);
    bodyPivot.add(arm);
    return arm;
  };

  const leftArm = buildGrandmasterArm(-0.42);
  const rightArm = buildGrandmasterArm(0.42);

  // 4. Pure White R6 Head + Royal Red & Gold Crown
  const head = new THREE.Group();
  head.position.set(0, 1.32, 0);

  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.29, 0.3), whiteHeadMat);
  headBox.castShadow = true;
  head.add(headBox);

  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 0.148, 0);

  const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.174, 0.048, 22), goldMat);
  crownBand.position.y = 0.024;
  crownBand.castShadow = true;
  crownGroup.add(crownBand);

  const crownRimTorus = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 8, 24), goldMat);
  crownRimTorus.rotation.x = Math.PI / 2;
  crownRimTorus.position.y = 0.008;
  crownGroup.add(crownRimTorus);

  // Red velvet crown cushion
  const crownVelvet = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    velvetRedMat,
  );
  crownVelvet.position.y = 0.036;
  crownVelvet.scale.set(1.04, 0.88, 1.04);
  crownVelvet.castShadow = true;
  crownGroup.add(crownVelvet);

  // Crossing golden crown arches (front-back & left-right)
  const archX = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.017, 8, 24, Math.PI), goldMat);
  archX.position.y = 0.038;
  crownGroup.add(archX);

  const archZ = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.017, 8, 24, Math.PI), goldMat);
  archZ.rotation.y = Math.PI / 2;
  archZ.position.y = 0.038;
  crownGroup.add(archZ);

  // Golden crown apex finial
  const finialStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.032, 10), goldMat);
  finialStem.position.y = 0.222;
  const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), goldMat);
  finialOrb.position.y = 0.246;
  crownGroup.add(finialStem, finialOrb);

  head.add(crownGroup);
  bodyPivot.add(head);

  const flashlight = new THREE.SpotLight(0xfff1d6, enableLight ? 20 : 0, 28, Math.PI / 3.8, 0.48, 1.15);
  flashlight.position.set(0, 1.32, 0.25);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.25, 10);
  if (enableLight) {
    group.add(flashlight);
    group.add(flashlightTarget);
  }
  flashlight.target = flashlightTarget;

  return {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    head,
    flashlight,
    flashlightTarget,
    cargoSlots,
  };
}

function resolveBadgeCanvasAccent(badge: BadgeDefinition): { fill: string; border: string; text: string } {
  if (badge.id === 'grand_conqueror') {
    return { fill: 'rgba(66, 32, 6, 0.92)', border: '#facc15', text: '#fef08a' };
  }
  switch (badge.chapter) {
    case 1:
      return { fill: 'rgba(69, 26, 3, 0.92)', border: '#f59e0b', text: '#fde68a' };
    case 2:
      return { fill: 'rgba(6, 78, 59, 0.92)', border: '#34d399', text: '#a7f3d0' };
    case 3:
      return { fill: 'rgba(12, 74, 110, 0.92)', border: '#38bdf8', text: '#bae6fd' };
    case 4:
      return { fill: 'rgba(59, 7, 100, 0.92)', border: '#c084fc', text: '#e9d5ff' };
    case 5:
      return { fill: 'rgba(19, 78, 74, 0.92)', border: '#2dd4bf', text: '#99f6e4' };
    case 6:
      return { fill: 'rgba(8, 51, 68, 0.92)', border: '#22d3ee', text: '#a5f3fc' };
    case 7:
      return { fill: 'rgba(54, 83, 20, 0.92)', border: '#a3e635', text: '#d9f99d' };
    case 8:
      return { fill: 'rgba(76, 5, 25, 0.92)', border: '#fb7185', text: '#fecdd3' };
    default:
      return { fill: 'rgba(30, 27, 75, 0.92)', border: '#a78bfa', text: '#ddd6fe' };
  }
}

export function createRemotePlayerNameTag(
  name: string,
  accentColor: string,
  isCreator: boolean,
  badgeDef?: BadgeDefinition | null,
): THREE.Sprite {
  const hasBadge = Boolean(badgeDef);
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = hasBadge ? 148 : 96;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const drawRoundRect = (rx: number, ry: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(rx + r, ry);
    ctx.lineTo(rx + rw - r, ry);
    ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
    ctx.lineTo(rx + rw, ry + rh - r);
    ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
    ctx.lineTo(rx + r, ry + rh);
    ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
    ctx.lineTo(rx, ry + r);
    ctx.quadraticCurveTo(rx, ry, rx + r, ry);
    ctx.closePath();
  };

  if (badgeDef) {
    const palette = resolveBadgeCanvasAccent(badgeDef);
    ctx.fillStyle = palette.fill;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 3.5;
    drawRoundRect(76, 10, 288, 44, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.text;
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(`★ ${badgeDef.name}`, canvas.width / 2, 33, 258);
  }

  const nameY = hasBadge ? 64 : 16;
  ctx.fillStyle = isCreator ? 'rgba(26, 20, 6, 0.92)' : 'rgba(11, 15, 22, 0.88)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 4;
  drawRoundRect(20, nameY, 400, 62, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isCreator ? '#fef08a' : '#f8fafc';
  ctx.font = 'bold 28px sans-serif';
  const label = isCreator ? `👑 ${name}` : name;
  ctx.fillText(label, canvas.width / 2, nameY + 32, 360);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  if (hasBadge) {
    sprite.scale.set(1.88, 0.63, 1);
    sprite.position.set(0, 2.45, 0);
  } else {
    sprite.scale.set(1.75, 0.4, 1);
    sprite.position.set(0, 2.28, 0);
  }
  return sprite;
}

export function disposePlayerRig(rig: ScavengerRig): void {
  rig.group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    } else if (child instanceof THREE.Sprite) {
      child.material.map?.dispose();
      child.material.dispose();
    }
  });
}

export interface FirstPersonArmsRig {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftFingers: THREE.Group;
  rightFingers: THREE.Group;
  rightHandKey: THREE.Group;
  rightHandLootGlow: THREE.Mesh;
  rightHandCrucifix: THREE.Group;
  rightHandCrucifixAura: THREE.Mesh;
  rightHandBandage: THREE.Group;
  leftPincerJawL?: THREE.Group;
  leftPincerJawR?: THREE.Group;
  leftHandKey?: THREE.Group;
  leftHandLootGlow?: THREE.Mesh;
}

export function createFirstPersonArmsRig(
  classId: PlayerClassId,
  suitColorHex = 0xd97724,
  creatorEvil = false,
): FirstPersonArmsRig {
  const group = new THREE.Group();
  const isCreator = classId === 'creator';
  const isRookie = classId === 'rookie';
  const isCourier = classId === 'courier';
  const isTreasureHunter = classId === 'treasure_hunter';
  const isAbyssExplorer = classId === 'shadow_stalker';
  const isGrandmaster = classId === 'vip_chairman';

  const sleeveColor = isCreator
    ? 0x0b0b0f
    : isRookie
      ? 0xf02424
      : isCourier
        ? 0x0b0b0f
        : isTreasureHunter
          ? 0xffe81a
          : isAbyssExplorer
            ? 0x8e72e8
            : isGrandmaster
              ? 0xe11d2a
              : suitColorHex;

  const sleeveMat = new THREE.MeshStandardMaterial({
    color: sleeveColor,
    emissive: isCreator || isCourier ? 0x090b10 : sleeveColor,
    emissiveIntensity: isCreator || isCourier ? 0.22 : 0.14,
    roughness: isCreator || isCourier ? 0.62 : 0.5,
    metalness: 0.1,
  });

  const creatorAccentHex = creatorEvil ? 0xff1e1e : 0x22f3ff;
  const bandColor = isCreator
    ? creatorAccentHex
    : isRookie || isCourier || isTreasureHunter
      ? 0xfafafa
      : isAbyssExplorer
        ? 0x0b0b0f
        : isGrandmaster
          ? 0xfacc15
          : 0x333c46;
  const bandMat = new THREE.MeshStandardMaterial({
    color: bandColor,
    emissive: isCreator
      ? creatorAccentHex
      : isRookie || isCourier || isTreasureHunter
        ? 0x1e293b
        : isGrandmaster
          ? 0xd97706
          : 0x0f172a,
    emissiveIntensity: isCreator
      ? 0.55
      : isRookie || isCourier || isTreasureHunter
        ? 0.25
        : isGrandmaster
          ? 0.22
          : isAbyssExplorer
            ? 0.08
            : 0.12,
    roughness: isGrandmaster ? 0.26 : isCreator || isRookie || isCourier || isTreasureHunter ? 0.35 : 0.48,
    metalness: isGrandmaster ? 0.72 : isCreator ? 0.45 : isRookie || isCourier || isTreasureHunter ? 0.05 : 0.2,
  });

  const handColor =
    isCourier || isTreasureHunter
      ? 0xfafafa
      : isGrandmaster
        ? 0xe11d2a
        : isCreator || isRookie || isAbyssExplorer
          ? 0x0b0b0f
          : 0x1e252e;
  const handMat = new THREE.MeshStandardMaterial({
    color: handColor,
    emissive: isCourier || isTreasureHunter ? 0x1e293b : isGrandmaster ? 0x7f1d1d : 0x000000,
    emissiveIntensity: isCourier || isTreasureHunter ? 0.18 : isGrandmaster ? 0.1 : 0,
    roughness: isCourier || isTreasureHunter ? 0.42 : isGrandmaster ? 0.52 : 0.7,
    metalness: isCourier || isTreasureHunter ? 0.05 : isGrandmaster ? 0.08 : 0.14,
  });

  const yellowAccentMat = new THREE.MeshStandardMaterial({
    color: 0xffe81a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });

  const steelArmMat = new THREE.MeshStandardMaterial({
    color: 0x525866,
    roughness: 0.38,
    metalness: 0.62,
  });

  const keyGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    metalness: 0.85,
    roughness: 0.2,
  });

  const buildSingleArm = (side: -1 | 1) => {
    const armRoot = new THREE.Group();
    armRoot.position.set(side * 0.32, -0.58, -0.34);

    const forearm = new THREE.Group();

    if (isCreator && side === -1) {
      // Creator Left Arm (-X, left side of 1st-person viewport): Exposed Bionic Cybernetic Pincer Claw Arm
      const steelLightFpMat = new THREE.MeshStandardMaterial({
        color: 0x8b939e,
        roughness: 0.32,
        metalness: 0.68,
      });
      const coreChamberFpMat = new THREE.MeshStandardMaterial({
        color: creatorEvil ? 0xff2222 : 0x38bdf8,
        emissive: creatorEvil ? 0xdc2626 : 0x0284c7,
        emissiveIntensity: 0.92,
        roughness: 0.22,
        metalness: 0.2,
      });
      const redTubeFpMat = new THREE.MeshBasicMaterial({ color: 0xef1d1d });

      // Rainbow shoulder-to-elbow wires from inner shoulder side (+X)
      [0xff2a2a, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7].forEach((hex, idx) => {
        const w = new THREE.Mesh(
          new THREE.BoxGeometry(0.012, 0.012, 0.085),
          new THREE.MeshBasicMaterial({ color: hex }),
        );
        w.position.set(0.045 - idx * 0.014, 0.052, -0.045);
        forearm.add(w);
      });

      // Upper grey mechanical pod
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.115, 0.105), steelLightFpMat);
      pod.position.set(0, 0, -0.055);
      forearm.add(pod);

      // Glowing blue/crimson core chamber + glitch diagonal bar
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.095, 0.075), coreChamberFpMat);
      core.position.set(0, 0, -0.145);
      forearm.add(core);
      if (creatorEvil) {
        const blueGlitch = new THREE.Mesh(
          new THREE.BoxGeometry(0.112, 0.022, 0.088),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
        );
        blueGlitch.position.set(0, 0, -0.145);
        blueGlitch.rotation.z = -0.65;
        forearm.add(blueGlitch);
      }

      // Outer red curved hydraulic wire (-X side)
      const wireBar = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.11), redTubeFpMat);
      wireBar.position.set(-0.068, 0.02, -0.11);
      forearm.add(wireBar);

      // Yellow & black hazard stripe collar
      const hazardBand = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.112, 0.056), yellowAccentMat);
      hazardBand.position.set(0, 0, -0.21);
      forearm.add(hazardBand);
      [-0.034, 0, 0.034].forEach((hx) => {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.118, 0.06), sleeveMat);
        stripe.position.set(hx, 0, -0.21);
        stripe.rotation.y = -0.28;
        forearm.add(stripe);
      });

      // Heavy dark steel forearm cuff
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.076, 0.125, 10), steelArmMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, 0, -0.305);
      const cuffRing = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.146, 0.018), steelLightFpMat);
      cuffRing.position.set(0, 0, -0.305);
      forearm.add(cuff, cuffRing);

      // Hand = Dual Glowing Pistons + Wrist Hub + Prominent Curved 2-Prong Pincer Claw
      const hand = new THREE.Group();
      hand.position.set(0, 0, -0.368);

      [-0.034, 0.034].forEach((px) => {
        const piston = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.088), bandMat);
        piston.position.set(px, 0, -0.044);
        hand.add(piston);
      });
      const pistonCross = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.018), bandMat);
      pistonCross.position.set(0, 0, -0.04);
      hand.add(pistonCross);

      const wristHub = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.086, 0.042), steelLightFpMat);
      wristHub.position.set(0, 0, -0.102);
      hand.add(wristHub);

      const fingersGroup = new THREE.Group();
      fingersGroup.position.set(0, 0, -0.122);

      // Large unmistakable curved mechanical pincer jaws pointing forward (-Z)
      const buildFpJaw = (jawSide: -1 | 1) => {
        const jaw = new THREE.Group();
        jaw.position.set(jawSide * 0.044, 0, 0);
        const outerBlade = new THREE.Mesh(
          new THREE.BoxGeometry(0.034, 0.056, 0.098),
          steelArmMat,
        );
        outerBlade.position.set(jawSide * 0.036, 0, -0.044);
        outerBlade.rotation.y = -jawSide * 0.46;
        const innerTip = new THREE.Mesh(
          new THREE.BoxGeometry(0.028, 0.048, 0.095),
          steelLightFpMat,
        );
        innerTip.position.set(jawSide * 0.024, 0, -0.116);
        innerTip.rotation.y = jawSide * 0.58;
        jaw.add(outerBlade, innerTip);
        return jaw;
      };
      const pincerJawL = buildFpJaw(-1);
      const pincerJawR = buildFpJaw(1);
      fingersGroup.add(pincerJawL, pincerJawR);
      hand.add(fingersGroup);

      forearm.add(hand);
      armRoot.add(forearm);
      group.add(armRoot);
      return { armRoot, forearm, hand, fingersGroup, pincerJawL, pincerJawR };
    }

    if (isCreator && side === 1) {
      // Creator Right Arm (+X, right side of 1st-person viewport): Black core + Neon Cyan/Crimson Piano-Claw Gauntlet
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.126, 0.34), sleeveMat);
      core.position.set(-0.01, 0, -0.17);
      const outerSpine = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.146, 0.36), bandMat);
      outerSpine.position.set(0.058, 0, -0.18);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.032, 0.36), bandMat);
      topRail.position.set(0.004, 0.068, -0.18);
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.032, 0.36), bandMat);
      botRail.position.set(0.004, -0.068, -0.18);
      forearm.add(core, outerSpine, topRail, botRail);

      // 3 protruding horizontal piano-key claw bars on inner side (-X)
      [-0.08, -0.18, -0.28].forEach((kz) => {
        const keyBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.132, 0.042), bandMat);
        keyBar.position.set(-0.05, 0, kz);
        forearm.add(keyBar);
      });

      const hand = new THREE.Group();
      hand.position.set(0, 0, -0.35);
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.138, 0.085), sleeveMat);
      palm.position.set(0, 0, -0.042);
      const fingersGroup = new THREE.Group();
      fingersGroup.position.set(0, 0, -0.085);
      const clawCap = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.144, 0.052), bandMat);
      clawCap.position.set(0.006, 0, -0.026);
      fingersGroup.add(clawCap);
      hand.add(palm, fingersGroup);

      forearm.add(hand);
      armRoot.add(forearm);
      group.add(armRoot);
      return { armRoot, forearm, hand, fingersGroup };
    }

    // Standard R6 Blocky Arms for other classes
    const sleeveGeo = new THREE.BoxGeometry(0.132, 0.132, 0.35);
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.set(0, 0, -0.175);
    forearm.add(sleeve);

    const bandLength =
      isCourier || isTreasureHunter
        ? 0.23
        : isAbyssExplorer
          ? 0.19
          : isGrandmaster
            ? 0.1
            : 0.13;
    const bandZ =
      isCourier || isTreasureHunter
        ? -0.235
        : isAbyssExplorer
          ? -0.255
          : isGrandmaster
            ? -0.05
            : -0.195;
    const bandGeo = new THREE.BoxGeometry(0.138, 0.138, bandLength);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.set(0, 0, bandZ);
    forearm.add(band);

    if (isAbyssExplorer) {
      const cuff1 = new THREE.Mesh(new THREE.BoxGeometry(0.139, 0.139, 0.016), yellowAccentMat);
      cuff1.position.set(0, 0, -0.115);
      const cuff2 = new THREE.Mesh(new THREE.BoxGeometry(0.139, 0.139, 0.016), yellowAccentMat);
      cuff2.position.set(0, 0, -0.15);
      const btnDot = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.01, 10), yellowAccentMat);
      btnDot.position.set(side * 0.03, 0.07, -0.072);
      forearm.add(cuff1, cuff2, btnDot);
    }

    const hand = new THREE.Group();
    hand.position.set(0, 0, -0.35);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.132, 0.095), handMat);
    palm.position.set(0, 0, -0.0475);
    hand.add(palm);

    const fingersGroup = new THREE.Group();
    fingersGroup.position.set(0, 0, -0.095);
    const fingersMesh = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.132, 0.055), handMat);
    fingersMesh.position.set(0, 0, -0.0275);
    fingersGroup.add(fingersMesh);
    hand.add(fingersGroup);

    forearm.add(hand);
    armRoot.add(forearm);
    group.add(armRoot);
    return { armRoot, forearm, hand, fingersGroup };
  };

  const left = buildSingleArm(-1);
  const right = buildSingleArm(1);

  // Brass DOORS-style key held in right hand when player carries a hidden/vault key
  const rightHandKey = new THREE.Group();
  rightHandKey.position.set(-0.025, 0.01, -0.11);
  rightHandKey.rotation.set(0.15, 0.1, 0);
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 6, 12), keyGoldMat);
  keyRing.rotation.y = Math.PI / 2;
  keyRing.position.set(0, 0, 0.025);
  const keyShaft = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.095), keyGoldMat);
  keyShaft.position.set(0, 0, -0.035);
  const keyTooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.022, 0.014), keyGoldMat);
  keyTooth1.position.set(0, -0.014, -0.065);
  const keyTooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.016, 0.012), keyGoldMat);
  keyTooth2.position.set(0, -0.011, -0.045);
  rightHandKey.add(keyRing, keyShaft, keyTooth1, keyTooth2);
  rightHandKey.visible = false;
  right.hand.add(rightHandKey);

  // Brief loot snatch glint tucked inside right palm on item pickup
  const rightHandLootGlow = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.042, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.7,
    }),
  );
  rightHandLootGlow.position.set(-0.01, -0.015, -0.095);
  rightHandLootGlow.visible = false;
  right.hand.add(rightHandLootGlow);

  // Equipped Crucifix held upright in right hand
  const rightHandCrucifix = createHeldCrucifixMesh(1.0);
  rightHandCrucifix.position.set(-0.018, 0.055, -0.105);
  rightHandCrucifix.rotation.set(-0.12, -0.18, 0.08);
  const rightHandCrucifixAura = new THREE.Mesh(
    new THREE.RingGeometry(0.085, 0.14, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  rightHandCrucifixAura.position.set(0, 0.085, -0.015);
  rightHandCrucifix.add(rightHandCrucifixAura);
  rightHandCrucifix.visible = false;
  right.hand.add(rightHandCrucifix);

  // Equipped Bandage roll held in right hand
  const rightHandBandage = createHeldBandageMesh(1.05);
  rightHandBandage.position.set(-0.012, 0.015, -0.105);
  rightHandBandage.rotation.set(0.2, -0.25, 0.12);
  rightHandBandage.visible = false;
  right.hand.add(rightHandBandage);

  // Optional Creator left-pincer key & loot glow held cleanly between the two pincer jaws
  let leftHandKey: THREE.Group | undefined;
  let leftHandLootGlow: THREE.Mesh | undefined;
  if (isCreator) {
    leftHandKey = new THREE.Group();
    leftHandKey.position.set(0, 0.005, -0.22);
    leftHandKey.rotation.set(0.1, 0, 0.25);
    const lKeyRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 6, 12), keyGoldMat);
    lKeyRing.rotation.y = Math.PI / 2;
    lKeyRing.position.set(0, 0, 0.025);
    const lKeyShaft = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.095), keyGoldMat);
    lKeyShaft.position.set(0, 0, -0.035);
    const lKeyTooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.022, 0.014), keyGoldMat);
    lKeyTooth1.position.set(0, -0.014, -0.065);
    const lKeyTooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.016, 0.012), keyGoldMat);
    lKeyTooth2.position.set(0, -0.011, -0.045);
    leftHandKey.add(lKeyRing, lKeyShaft, lKeyTooth1, lKeyTooth2);
    leftHandKey.visible = false;
    left.hand.add(leftHandKey);

    leftHandLootGlow = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.042, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.7,
      }),
    );
    leftHandLootGlow.position.set(0, 0, -0.235);
    leftHandLootGlow.visible = false;
    left.hand.add(leftHandLootGlow);
  }

  return {
    group,
    leftArm: left.armRoot,
    rightArm: right.armRoot,
    leftForearm: left.forearm,
    rightForearm: right.forearm,
    leftHand: left.hand,
    rightHand: right.hand,
    leftFingers: left.fingersGroup,
    rightFingers: right.fingersGroup,
    rightHandKey,
    rightHandLootGlow,
    rightHandCrucifix,
    rightHandCrucifixAura,
    rightHandBandage,
    leftPincerJawL: (left as { pincerJawL?: THREE.Group }).pincerJawL,
    leftPincerJawR: (left as { pincerJawR?: THREE.Group }).pincerJawR,
    leftHandKey,
    leftHandLootGlow,
  };
}

export function disposeFirstPersonArmsRig(rig: FirstPersonArmsRig): void {
  rig.group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

export interface RooftopGeneratorRig {
  group: THREE.Group;
  fanPivot: THREE.Group;
  leverPivot: THREE.Group;
  beaconMat: THREE.MeshStandardMaterial;
  beaconLight: THREE.PointLight;
}

export function createRooftopGeneratorRig(): RooftopGeneratorRig {
  const group = new THREE.Group();

  const skidMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.72,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x254059,
    roughness: 0.48,
    metalness: 0.42,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.28,
    metalness: 0.85,
  });
  const frostMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.82,
    metalness: 0.06,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.65,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
    roughness: 0.22,
  });

  // 1. Grounded Heavy Steel Skid Base
  const skid = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.3), skidMat);
  skid.position.y = 0.08;
  skid.receiveShadow = true;
  group.add(skid);

  // 2. Main Turbine Generator Housing + Side Copper Radiator Fins
  const housing = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.05, 1.02), bodyMat);
  housing.position.y = 0.68;
  housing.receiveShadow = true;
  group.add(housing);

  for (let i = -2; i <= 2; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 1.08), copperMat);
    fin.position.set(i * 0.22, 0.68, 0);
    group.add(fin);
  }

  // 3. Frost Snow Cap on Housing Top + Dual Exhaust Stacks
  const snowCap = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.09, 1.06), frostMat);
  snowCap.position.y = 1.24;
  group.add(snowCap);

  [-0.45, 0.45].forEach((ex) => {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.72, 10), skidMat);
    stack.position.set(ex, 1.62, -0.26);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), copperMat);
    collar.position.set(ex, 1.96, -0.26);
    group.add(stack, collar);
  });

  // 4. Front Turbine Fan Shroud & Spinning Fan Blades
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), skidMat);
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0, 0.7, 0.54);
  group.add(shroud);

  const fanPivot = new THREE.Group();
  fanPivot.position.set(0, 0.7, 0.59);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.09, 10), copperMat);
  hub.rotation.x = Math.PI / 2;
  fanPivot.add(hub);
  const bladeGeo = new THREE.BoxGeometry(0.09, 0.34, 0.025);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(bladeGeo, frostMat);
    const a = (i / 4) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0);
    blade.rotation.z = a;
    blade.rotation.y = 0.35;
    fanPivot.add(blade);
  }
  group.add(fanPivot);

  // 5. Side Control Lever + Beacon Mast
  const ctrlBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.46, 0.36), skidMat);
  ctrlBox.position.set(0.88, 0.76, 0.16);
  group.add(ctrlBox);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(1.02, 0.78, 0.16);
  leverPivot.rotation.z = -0.62;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), skidMat);
  arm.position.y = 0.17;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), handleMat);
  knob.position.y = 0.35;
  leverPivot.add(arm, knob);
  group.add(leverPivot);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.65, 8), skidMat);
  mast.position.set(0, 1.56, 0.32);
  const beaconDome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), beaconMat);
  beaconDome.position.set(0, 1.92, 0.32);
  const beaconLight = new THREE.PointLight(0x38bdf8, 3.8, 10, 1.4);
  beaconLight.position.set(0, 2.2, 0.32);
  group.add(mast, beaconDome);

  return { group, fanPivot, leverPivot, beaconMat, beaconLight };
}

export interface CableCarRig {
  group: THREE.Group;
  cabinPivot: THREE.Group;
  doorMesh: THREE.Group;
  leverPivot: THREE.Group;
  statusMat: THREE.MeshStandardMaterial;
  interiorLight: THREE.PointLight;
  headLight: THREE.PointLight;
}

export function createCableCarRig(): CableCarRig {
  const group = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x8c1c1c,
    roughness: 0.48,
    metalness: 0.24,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    roughness: 0.26,
    metalness: 0.85,
  });
  const roofFrostMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.78,
    metalness: 0.06,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x1e3a5f,
    emissiveIntensity: 0.18,
    roughness: 0.14,
    metalness: 0.22,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x451a14,
    roughness: 0.82,
    metalness: 0.06,
  });
  const statusMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });

  // 1. Overhead Trolley Pulley Assembly riding the main suspension cable (at y = 4.6)
  const trolleyBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 2.1), steelMat);
  trolleyBar.position.y = 4.45;
  group.add(trolleyBar);

  const wheelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  [-0.7, 0, 0.7].forEach((wz) => {
    const wh = new THREE.Mesh(wheelGeo, brassMat);
    wh.position.set(0, 4.62, wz);
    group.add(wh);
  });

  // 2. Hanger Arm pivoting gently under trolley
  const cabinPivot = new THREE.Group();
  cabinPivot.position.set(0, 4.4, 0);
  group.add(cabinPivot);

  const hangerStem = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.55, 0.18), steelMat);
  hangerStem.position.set(0, -0.78, 0);
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.22), steelMat);
  yoke.position.set(0, -1.52, 0);
  cabinPivot.add(hangerStem, yoke);

  // 3. Gondola Cabin Hull (floor sits at local y = -4.0 -> world y = 0.40)
  const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 3.3), steelMat);
  floorDeck.position.set(0, -4.0, 0);
  floorDeck.receiveShadow = true;
  const lowerHullBack = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.92, 0.14), cabinMat);
  lowerHullBack.position.set(0, -3.48, -1.56);
  const lowerHullL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 3.24), cabinMat);
  lowerHullL.position.set(-1.21, -3.48, 0);
  const lowerHullR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 3.24), cabinMat);
  lowerHullR.position.set(1.21, -3.48, 0);
  const trimBand = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.1, 3.32), brassMat);
  trimBand.position.set(0, -3.02, 0);
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.2, 3.36), roofFrostMat);
  roofCap.position.set(0, -1.64, 0);
  cabinPivot.add(floorDeck, lowerHullBack, lowerHullL, lowerHullR, trimBand, roofCap);

  // Corner brass window mullions + clear frosted glass panes
  const postGeo = new THREE.BoxGeometry(0.14, 1.32, 0.14);
  [
    [-1.2, -1.52],
    [1.2, -1.52],
    [-1.2, 1.52],
    [1.2, 1.52],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, brassMat);
    post.position.set(px, -2.35, pz);
    cabinPivot.add(post);
  });

  const sideWinGeo = new THREE.BoxGeometry(0.05, 1.18, 2.86);
  [-1.24, 1.24].forEach((wx) => {
    const win = new THREE.Mesh(sideWinGeo, glassMat);
    win.position.set(wx, -2.35, 0);
    cabinPivot.add(win);
  });
  const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.18, 0.05), glassMat);
  frontWin.position.set(0, -2.35, -1.56);
  cabinPivot.add(frontWin);

  // South boarding door (windowed upper frame + red lower panel; slides up at dock)
  const doorMesh = new THREE.Group();
  doorMesh.position.set(0, -2.85, 1.58);
  const doorLower = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.92, 0.1), cabinMat);
  doorLower.position.y = -0.62;
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 1.02, 0.05), glassMat);
  doorGlass.position.y = 0.42;
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 0.12), brassMat);
  doorFrameTop.position.y = 0.98;
  const doorFrameMid = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.1, 0.12), brassMat);
  doorFrameMid.position.y = -0.14;
  const doorFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.08, 0.12), brassMat);
  doorFrameL.position.x = -0.84;
  const doorFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.08, 0.12), brassMat);
  doorFrameR.position.x = 0.84;
  doorMesh.add(doorLower, doorGlass, doorFrameTop, doorFrameMid, doorFrameL, doorFrameR);
  cabinPivot.add(doorMesh);

  // Interior cushioned bench (y = -3.45 -> world 0.95) & departure control lever
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.56), brassMat);
  benchBase.position.set(0, -3.72, -1.05);
  const benchCushion = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 0.54), cushionMat);
  benchCushion.position.set(0, -3.46, -1.05);

  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.36), steelMat);
  consoleBox.position.set(0.84, -3.48, -1.16);
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.84, -3.05, -1.16);
  const leverStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), brassMat);
  leverStem.position.y = 0.18;
  const leverKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), statusMat);
  leverKnob.position.y = 0.36;
  leverPivot.add(leverStem, leverKnob);
  leverPivot.rotation.x = -0.42;
  cabinPivot.add(consoleBox, leverPivot);

  const statusDome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), statusMat);
  statusDome.position.set(0, -1.42, 1.4);
  const interiorLight = new THREE.PointLight(0xffd28a, 2.2, 12, 1.3);
  interiorLight.position.set(0, -1.95, 0);
  const headLight = new THREE.PointLight(0xfef3c7, 0.9, 18, 1.3);
  headLight.position.set(0, -2.6, -1.9);
  cabinPivot.add(benchBase, benchCushion, statusDome);

  return { group, cabinPivot, doorMesh, leverPivot, statusMat, interiorLight, headLight };
}

export interface FlyrusRig {
  group: THREE.Group;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  crimsonLight: THREE.PointLight;
}

function createFlyrusSkullTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // 1. Thick swirling black-smoke halo vignette (matching the wide shadowy ring)
    const outerSmoke = ctx.createRadialGradient(256, 256, 92, 256, 256, 250);
    outerSmoke.addColorStop(0, 'rgba(2, 1, 2, 0.99)');
    outerSmoke.addColorStop(0.56, 'rgba(3, 1, 3, 0.97)');
    outerSmoke.addColorStop(0.73, 'rgba(8, 2, 5, 0.82)');
    outerSmoke.addColorStop(0.86, 'rgba(10, 2, 5, 0.42)');
    outerSmoke.addColorStop(0.95, 'rgba(4, 0, 2, 0.14)');
    outerSmoke.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = outerSmoke;
    ctx.fillRect(0, 0, size, size);

    // Uneven concentric smoky smudges & faint blood-charcoal haze in the dark ring
    const smokePuffs: Array<[number, number, number, string]> = [
      [148, 178, 128, 'rgba(0, 0, 0, 0.72)'],
      [364, 184, 126, 'rgba(0, 0, 0, 0.7)'],
      [154, 342, 134, 'rgba(0, 0, 0, 0.78)'],
      [358, 336, 136, 'rgba(0, 0, 0, 0.76)'],
      [256, 124, 122, 'rgba(0, 0, 0, 0.65)'],
      [256, 396, 148, 'rgba(0, 0, 0, 0.88)'],
      [256, 260, 178, 'rgba(55, 4, 12, 0.22)'],
    ];
    for (const [px, py, pr, col] of smokePuffs) {
      const g = ctx.createRadialGradient(px, py, pr * 0.12, px, py, pr);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thin razor-sharp dark wispy scratch-lines shooting out top-left & top-right
    ctx.strokeStyle = 'rgba(4, 2, 3, 0.94)';
    ctx.lineCap = 'round';
    const whiskers: Array<[number, number, number, number, number]> = [
      [176, 152, 124, 176, 2.2],
      [168, 166, 108, 196, 1.5],
      [330, 126, 464, 92, 2.4],
      [346, 140, 434, 114, 1.8],
      [356, 156, 418, 138, 1.4],
      [318, 116, 408, 78, 1.2],
      [194, 112, 144, 82, 1.4],
      [126, 244, 62, 232, 1.6],
      [392, 250, 456, 236, 1.7],
    ];
    for (const [x1, y1, x2, y2, lw] of whiskers) {
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // Upper-left shadow bulge hugging the cranium crest (signature detail from sketch)
    ctx.fillStyle = '#030103';
    ctx.beginPath();
    ctx.ellipse(202, 134, 48, 28, -0.44, 0, Math.PI * 2);
    ctx.fill();

    // 2. Squat, wide, lumpy off-white horror skull dome
    const drawSkullPath = () => {
      ctx.beginPath();
      ctx.moveTo(274, 104);
      ctx.bezierCurveTo(334, 103, 368, 142, 384, 196);
      ctx.bezierCurveTo(400, 248, 406, 294, 394, 338);
      ctx.lineTo(128, 344);
      ctx.bezierCurveTo(114, 300, 120, 246, 142, 192);
      ctx.bezierCurveTo(164, 138, 214, 105, 274, 104);
      ctx.closePath();
    };

    const boneGrad = ctx.createRadialGradient(252, 206, 36, 258, 236, 174);
    boneGrad.addColorStop(0, '#fcfaf5');
    boneGrad.addColorStop(0.58, '#ece6dc');
    boneGrad.addColorStop(0.84, '#bdb4a9');
    boneGrad.addColorStop(0.96, '#5c504e');
    boneGrad.addColorStop(1, '#12080a');

    drawSkullPath();
    ctx.fillStyle = boneGrad;
    ctx.fill();

    ctx.save();
    drawSkullPath();
    ctx.clip();

    // Sunken shadow & weathered chalk/grime around skull perimeter
    const rimShade = ctx.createRadialGradient(256, 234, 92, 256, 234, 176);
    rimShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    rimShade.addColorStop(0.75, 'rgba(30, 14, 16, 0.14)');
    rimShade.addColorStop(1, 'rgba(8, 2, 4, 0.72)');
    ctx.fillStyle = rimShade;
    ctx.fillRect(100, 90, 320, 270);

    // Subtle gritty bone pores & distressed dark flecks
    for (let i = 0; i < 110; i++) {
      const gx = 126 + ((i * 73) % 268);
      const gy = 112 + ((i * 41) % 224);
      const r = 0.7 + (i % 4) * 0.55;
      ctx.fillStyle = i % 5 === 0 ? 'rgba(55, 8, 14, 0.22)' : 'rgba(20, 12, 14, 0.18)';
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jagged hairline skull fractures across crown, temples, and nasal bridge
    const cracks: Array<Array<[number, number]>> = [
      [
        [244, 110],
        [252, 134],
        [240, 156],
        [248, 180],
        [238, 198],
      ],
      [
        [252, 134],
        [268, 148],
        [264, 168],
      ],
      [
        [152, 192],
        [170, 204],
        [162, 222],
      ],
      [
        [258, 258],
        [252, 278],
        [262, 296],
        [254, 318],
      ],
      [
        [346, 174],
        [334, 192],
        [342, 208],
      ],
    ];
    ctx.strokeStyle = 'rgba(12, 4, 6, 0.78)';
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    for (const path of cracks) {
      ctx.beginPath();
      ctx.moveTo(path[0][0], path[0][1]);
      for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i][0], path[i][1]);
      }
      ctx.stroke();
    }

    // Faint sunken dark-crimson orbital bruising behind eye sockets
    const drawOrbitalBruise = (cx: number, cy: number, rx: number, ry: number, rot: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      const og = ctx.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx * 1.32);
      og.addColorStop(0, 'rgba(18, 2, 6, 0.65)');
      og.addColorStop(0.65, 'rgba(65, 6, 16, 0.24)');
      og.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.32, ry * 1.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawOrbitalBruise(202, 256, 56, 54, -0.08);
    drawOrbitalBruise(314, 254, 58, 44, -0.28);

    // 3. Huge asymmetrical pitch-black hollow eye sockets (NO pupils/eyeballs)
    // Left eye: larger, slightly lumpy irregular round void with top-left notch
    ctx.fillStyle = '#020002';
    ctx.beginPath();
    ctx.moveTo(154, 224);
    ctx.bezierCurveTo(164, 200, 214, 196, 240, 218);
    ctx.bezierCurveTo(260, 236, 256, 286, 234, 304);
    ctx.bezierCurveTo(208, 322, 164, 312, 152, 280);
    ctx.bezierCurveTo(146, 260, 146, 238, 154, 224);
    ctx.closePath();
    ctx.fill();
    // Small jagged orbital bite on upper-left socket rim
    ctx.beginPath();
    ctx.arc(169, 220, 14, 0, Math.PI * 2);
    ctx.fill();

    // Right eye: tilted almond-oval hollow black void
    ctx.save();
    ctx.translate(314, 255);
    ctx.rotate(-0.28);
    ctx.fillStyle = '#020002';
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Jagged crescent tear/crack curving down along the outer-right cheek (from sketch)
    ctx.fillStyle = '#030103';
    ctx.beginPath();
    ctx.moveTo(356, 218);
    ctx.quadraticCurveTo(400, 252, 396, 308);
    ctx.quadraticCurveTo(382, 272, 354, 250);
    ctx.quadraticCurveTo(372, 242, 356, 218);
    ctx.closePath();
    ctx.fill();

    // Angular dark brow-shard above right eye & sharp bone flecks (from sketch)
    ctx.fillStyle = '#050204';
    ctx.beginPath();
    ctx.moveTo(290, 164);
    ctx.lineTo(312, 154);
    ctx.lineTo(334, 162);
    ctx.lineTo(332, 170);
    ctx.lineTo(294, 169);
    ctx.closePath();
    ctx.fill();

    const flecks: Array<[number, number, number, number]> = [
      [344, 152, 6, 4],
      [368, 172, 5, 7],
      [164, 304, 6, 10],
      [372, 310, 7, 4],
    ];
    for (const [fx, fy, fw, fh] of flecks) {
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + fw, fy + fh * 0.4);
      ctx.lineTo(fx + fw * 0.3, fy + fh);
      ctx.closePath();
      ctx.fill();
    }

    // Dried dark-crimson & tar seepage trickling down from the empty eye sockets
    const drips: Array<[number, number, number, number]> = [
      [172, 298, 166, 336],
      [212, 308, 209, 342],
      [234, 296, 238, 334],
      [288, 286, 283, 332],
      [326, 284, 330, 334],
      [352, 266, 360, 324],
    ];
    for (let i = 0; i < drips.length; i++) {
      const [dx1, dy1, dx2, dy2] = drips[i];
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(92, 6, 16, 0.72)' : 'rgba(6, 2, 4, 0.88)';
      ctx.lineWidth = i % 2 === 0 ? 2.6 : 3.2;
      ctx.beginPath();
      ctx.moveTo(dx1, dy1);
      ctx.quadraticCurveTo((dx1 + dx2) * 0.5 + (i % 2 === 0 ? -3 : 3), (dy1 + dy2) * 0.5, dx2, dy2);
      ctx.stroke();
    }

    ctx.restore();

    // Jagged ink outline around the upper skull so it cuts sharply against smoke
    drawSkullPath();
    ctx.strokeStyle = '#030103';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 4. Heavy ragged horizontal pitch-black ink smear swallowing the lower face/jaw
    ctx.fillStyle = '#020102';
    ctx.beginPath();
    ctx.moveTo(64, 326);
    ctx.bezierCurveTo(138, 314, 236, 304, 324, 310);
    ctx.bezierCurveTo(384, 314, 434, 316, 456, 328);
    ctx.bezierCurveTo(462, 346, 424, 356, 404, 364);
    ctx.bezierCurveTo(426, 376, 402, 404, 370, 412);
    ctx.bezierCurveTo(342, 438, 286, 454, 232, 448);
    ctx.bezierCurveTo(176, 444, 134, 422, 114, 396);
    ctx.bezierCurveTo(96, 380, 114, 366, 90, 358);
    ctx.bezierCurveTo(64, 348, 56, 336, 64, 326);
    ctx.closePath();
    ctx.fill();

    // Faint submerged skeletal scratch-lines & crimson streaks barely visible inside the ink void
    ctx.strokeStyle = 'rgba(135, 126, 118, 0.18)';
    ctx.lineWidth = 1.6;
    for (let sx = 178; sx <= 338; sx += 16) {
      const topY = 326 + ((sx * 7) % 14);
      const len = 18 + ((sx * 13) % 24);
      ctx.beginPath();
      ctx.moveTo(sx, topY);
      ctx.lineTo(sx + ((sx % 3) - 1) * 3, topY + len);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(108, 8, 20, 0.34)';
    ctx.lineWidth = 2.4;
    [194, 236, 282, 322].forEach((bx, idx) => {
      ctx.beginPath();
      ctx.moveTo(bx, 318);
      ctx.lineTo(bx + (idx % 2 === 0 ? -4 : 3), 366 + idx * 6);
      ctx.stroke();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createFlyrusRig(): FlyrusRig {
  const group = new THREE.Group();
  const skullTex = createFlyrusSkullTexture();
  const spriteMat = new THREE.SpriteMaterial({
    map: skullTex,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(2.65, 2.65, 1);
  sprite.position.set(0, 0.05, 0);
  group.add(sprite);

  // Detached from scene graph; ShaftEngine drives shared entityGlowLight
  const crimsonLight = new THREE.PointLight(0xb91c1c, 11, 13, 1.45);
  crimsonLight.position.set(0, 0.05, 0.25);
  crimsonLight.castShadow = false;

  return {
    group,
    sprite,
    spriteMat,
    crimsonLight,
  };
}

export interface VissionRig {
  group: THREE.Group;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  auraLight: THREE.PointLight;
}

function createVissionFaceTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // 1. Pitch-black abyssal smoke & static fog shroud (dark analog horror)
    const shroud = ctx.createRadialGradient(256, 256, 86, 256, 256, 252);
    shroud.addColorStop(0, 'rgba(2, 1, 6, 0.98)');
    shroud.addColorStop(0.62, 'rgba(6, 4, 16, 0.94)');
    shroud.addColorStop(0.84, 'rgba(18, 10, 34, 0.56)');
    shroud.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shroud;
    ctx.fillRect(0, 0, size, size);

    // Subtle dark tendrils radiating outward
    ctx.strokeStyle = 'rgba(2, 2, 8, 0.92)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + (i % 3) * 0.09;
      ctx.lineWidth = 4 + (i % 4) * 3;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 112, 256 + Math.sin(a) * 138);
      ctx.lineTo(
        256 + Math.cos(a + 0.08) * (205 + (i % 5) * 9),
        256 + Math.sin(a - 0.06) * (212 + (i % 4) * 8),
      );
      ctx.stroke();
    }

    // 2. Gaunt, distorted corpse-pale elongated face drawn on offscreen canvas first so we can glitch-slice it
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    if (octx) {
      // Warped gaunt skull contour
      const skullGrad = octx.createRadialGradient(250, 220, 28, 256, 260, 175);
      skullGrad.addColorStop(0, '#d8dde8');
      skullGrad.addColorStop(0.55, '#8a90a2');
      skullGrad.addColorStop(0.85, '#303242');
      skullGrad.addColorStop(1, '#090712');
      octx.fillStyle = skullGrad;
      octx.beginPath();
      octx.moveTo(154, 198);
      octx.bezierCurveTo(148, 92, 364, 92, 358, 198);
      octx.bezierCurveTo(368, 272, 336, 338, 316, 408);
      octx.bezierCurveTo(286, 444, 226, 444, 196, 408);
      octx.bezierCurveTo(176, 338, 144, 272, 154, 198);
      octx.closePath();
      octx.fill();

      // Deep sunken cheekbone shadows
      octx.fillStyle = 'rgba(6, 4, 12, 0.72)';
      octx.beginPath();
      octx.ellipse(180, 274, 24, 52, 0.25, 0, Math.PI * 2);
      octx.fill();
      octx.beginPath();
      octx.ellipse(332, 274, 24, 52, -0.25, 0, Math.PI * 2);
      octx.fill();

      // Asymmetric deep pitch-black hollow eye sockets + dark weeping ichor trails
      const drawHollowSocket = (
        ex: number,
        ey: number,
        rx: number,
        ry: number,
        tilt: number,
        pinX: number,
        pinY: number,
        pinColor: string,
      ) => {
        octx.fillStyle = '#020105';
        octx.beginPath();
        octx.ellipse(ex, ey, rx, ry, tilt, 0, Math.PI * 2);
        octx.fill();

        // Dark cracked tear streaks below socket
        octx.fillStyle = 'rgba(4, 2, 8, 0.94)';
        for (let t = -2; t <= 2; t++) {
          octx.beginPath();
          octx.moveTo(ex + t * 9 - 4, ey + ry * 0.65);
          octx.lineTo(ex + t * 11, ey + ry + 32 + Math.abs(t) * 10);
          octx.lineTo(ex + t * 9 + 4, ey + ry * 0.65);
          octx.closePath();
          octx.fill();
        }

        // Uncanny tiny staring pinprick iris deep inside the abyssal socket
        octx.fillStyle = pinColor;
        octx.beginPath();
        octx.arc(ex + pinX, ey + pinY, 4.2, 0, Math.PI * 2);
        octx.fill();
        octx.fillStyle = '#ffffff';
        octx.beginPath();
        octx.arc(ex + pinX, ey + pinY, 1.8, 0, Math.PI * 2);
        octx.fill();
      };

      drawHollowSocket(200, 214, 34, 42, -0.14, 4, -2, '#67e8f9');
      drawHollowSocket(312, 206, 38, 34, 0.22, -5, 3, '#a5f3fc');

      // Torn vertical third-eye wound on the forehead
      octx.fillStyle = '#030106';
      octx.beginPath();
      octx.moveTo(256, 102);
      octx.quadraticCurveTo(271, 134, 256, 168);
      octx.quadraticCurveTo(241, 134, 256, 102);
      octx.closePath();
      octx.fill();
      octx.strokeStyle = 'rgba(185, 28, 28, 0.72)';
      octx.lineWidth = 2.5;
      octx.stroke();
      octx.fillStyle = '#ef4444';
      octx.beginPath();
      octx.arc(256, 135, 3.2, 0, Math.PI * 2);
      octx.fill();

      // Hollow nasal fissure
      octx.fillStyle = '#040208';
      octx.beginPath();
      octx.moveTo(256, 236);
      octx.lineTo(246, 266);
      octx.lineTo(254, 261);
      octx.lineTo(258, 267);
      octx.lineTo(266, 264);
      octx.closePath();
      octx.fill();

      // Impossibly stretched screaming vertical void jaw
      octx.fillStyle = '#020105';
      octx.beginPath();
      octx.moveTo(192, 294);
      octx.quadraticCurveTo(256, 274, 320, 294);
      octx.bezierCurveTo(336, 346, 314, 428, 256, 434);
      octx.bezierCurveTo(198, 428, 176, 346, 192, 294);
      octx.closePath();
      octx.fill();

      // Jagged needle-thin crooked teeth protruding top & bottom
      octx.fillStyle = '#d1d5db';
      for (let i = 0; i < 11; i++) {
        const u = i / 10;
        const tx = 198 + u * 116;
        const topY = 290 + Math.sin(u * Math.PI) * -6;
        const botY = 414 - Math.pow(Math.abs(u - 0.5) * 2, 1.5) * 32;
        const lenTop = 26 + ((i * 7) % 19);
        const lenBot = 22 + ((i * 11) % 18);

        octx.beginPath();
        octx.moveTo(tx - 3.2, topY);
        octx.lineTo(tx + ((i % 2) - 0.5) * 4, topY + lenTop);
        octx.lineTo(tx + 3.2, topY);
        octx.closePath();
        octx.fill();

        octx.beginPath();
        octx.moveTo(tx - 2.8, botY);
        octx.lineTo(tx + (((i + 1) % 2) - 0.5) * 4, botY - lenBot);
        octx.lineTo(tx + 2.8, botY);
        octx.closePath();
        octx.fill();
      }

      // Composite offscreen skull onto main canvas with horizontal VHS glitch-tear slice offsets
      const slices: Array<{ y: number; h: number; dx: number; tint?: string }> = [
        { y: 0, h: 118, dx: -5 },
        { y: 118, h: 42, dx: 11, tint: 'rgba(34, 211, 238, 0.16)' },
        { y: 160, h: 74, dx: -8 },
        { y: 234, h: 36, dx: 14, tint: 'rgba(220, 38, 38, 0.18)' },
        { y: 270, h: 88, dx: -10 },
        { y: 358, h: 52, dx: 9, tint: 'rgba(34, 211, 238, 0.15)' },
        { y: 410, h: 102, dx: -4 },
      ];
      for (const s of slices) {
        ctx.drawImage(off, 0, s.y, size, s.h, s.dx, s.y, size, s.h);
        if (s.tint) {
          ctx.fillStyle = s.tint;
          ctx.fillRect(68, s.y, 376, s.h);
        }
      }
    }

    // Fine VHS static scan tears
    ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
    ctx.fillRect(72, 160, 368, 2);
    ctx.fillRect(96, 358, 320, 2);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.48)';
    ctx.fillRect(64, 234, 384, 2.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createVissionRig(): VissionRig {
  const group = new THREE.Group();
  const faceTex = createVissionFaceTexture();
  const spriteMat = new THREE.SpriteMaterial({
    map: faceTex,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(2.65, 2.95, 1);
  sprite.position.set(0, 0.08, 0);
  group.add(sprite);

  // Thin dark dimensional distortion wisps (instead of bright neon toy hoops)
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x3b0764,
    transparent: true,
    opacity: 0.46,
    wireframe: true,
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x0e7490,
    transparent: true,
    opacity: 0.52,
  });
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.018, 6, 20), outerMat);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.012, 6, 18), innerMat);
  group.add(outerRing, innerRing);

  // Detached from scene graph; ShaftEngine drives shared entityGlowLight
  const auraLight = new THREE.PointLight(0x4c1d95, 11, 15, 1.5);
  auraLight.position.set(0, 0.15, 0.2);
  auraLight.castShadow = false;

  return {
    group,
    sprite,
    spriteMat,
    outerRing,
    innerRing,
    auraLight,
  };
}

function createRustFaceTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Black charred skull base silhouette
    const baseGrad = ctx.createRadialGradient(256, 236, 40, 256, 256, 218);
    baseGrad.addColorStop(0, '#2a1612');
    baseGrad.addColorStop(0.68, '#170a09');
    baseGrad.addColorStop(1, '#050202');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.ellipse(256, 252, 184, 212, 0, 0, Math.PI * 2);
    ctx.fill();

    // Corroded, blood-streaked iron half-mask bolted over left cranium & cheek
    const rustGrad = ctx.createLinearGradient(85, 80, 290, 420);
    rustGrad.addColorStop(0, '#6e2612');
    rustGrad.addColorStop(0.5, '#47180d');
    rustGrad.addColorStop(1, '#1f0b08');
    ctx.fillStyle = rustGrad;
    ctx.beginPath();
    ctx.moveTo(90, 128);
    ctx.lineTo(278, 76);
    ctx.lineTo(256, 252);
    ctx.lineTo(276, 392);
    ctx.lineTo(122, 412);
    ctx.lineTo(74, 260);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#120705';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Heavy iron rivets & stitched wire scar down the center seam
    ctx.fillStyle = '#78716c';
    [
      [130, 140],
      [215, 108],
      [112, 268],
      [132, 368],
    ].forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#090302';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 4;
    for (let y = 104; y < 388; y += 26) {
      ctx.beginPath();
      ctx.moveTo(246, y);
      ctx.lineTo(278, y + 10);
      ctx.stroke();
    }

    // Left eye: huge deep hollowed iron socket + tiny burning furnace-crimson pinpoint
    ctx.fillStyle = '#030101';
    ctx.beginPath();
    ctx.ellipse(174, 214, 46, 52, -0.1, 0, Math.PI * 2);
    ctx.fill();
    const emberL = ctx.createRadialGradient(174, 214, 2, 174, 214, 22);
    emberL.addColorStop(0, '#fff7ed');
    emberL.addColorStop(0.35, '#ff4518');
    emberL.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = emberL;
    ctx.beginPath();
    ctx.arc(174, 214, 22, 0, Math.PI * 2);
    ctx.fill();

    // Right eye: jagged slashed flesh cavity weeping dark blood & narrow glowing red slit
    ctx.fillStyle = '#040101';
    ctx.beginPath();
    ctx.moveTo(286, 220);
    ctx.lineTo(392, 178);
    ctx.lineTo(378, 228);
    ctx.lineTo(298, 244);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff3b18';
    ctx.beginPath();
    ctx.ellipse(336, 210, 24, 5.5, -0.32, 0, Math.PI * 2);
    ctx.fill();

    // Dripping dried blood & black oil streaks
    ctx.fillStyle = 'rgba(127, 29, 29, 0.85)';
    [164, 188, 326, 356].forEach((bx, idx) => {
      ctx.fillRect(bx, 232 + (idx % 2) * 14, 5 + (idx % 3) * 2, 72 + idx * 14);
    });

    // Torn gaping skull maw packed with crooked rusted spikes & bone fangs
    ctx.fillStyle = '#040101';
    ctx.beginPath();
    ctx.moveTo(126, 316);
    ctx.quadraticCurveTo(256, 296, 386, 316);
    ctx.quadraticCurveTo(376, 446, 256, 456);
    ctx.quadraticCurveTo(136, 446, 126, 316);
    ctx.closePath();
    ctx.fill();

    for (let i = 0; i < 10; i++) {
      const tx = 144 + i * 24;
      const isIron = i % 3 === 1;
      ctx.fillStyle = isIron ? '#7c2d12' : '#d6cab6';
      ctx.beginPath();
      ctx.moveTo(tx - 8, 314);
      ctx.lineTo(tx + ((i % 2) - 0.5) * 6, 366 + (i % 3) * 11);
      ctx.lineTo(tx + 8, 314);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = isIron ? '#451a03' : '#b5a792';
      ctx.beginPath();
      ctx.moveTo(tx - 7, 434);
      ctx.lineTo(tx + (((i + 1) % 2) - 0.5) * 6, 382 - (i % 2) * 10);
      ctx.lineTo(tx + 7, 434);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface MineChaserRig {
  group: THREE.Group;
  torsoGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  crimsonLight: THREE.PointLight;
}

export function createMineChaserRig(): MineChaserRig {
  const group = new THREE.Group();

  const fleshMat = new THREE.MeshStandardMaterial({
    color: 0x14080a,
    roughness: 0.92,
    metalness: 0.06,
  });
  const rustMat = new THREE.MeshStandardMaterial({
    color: 0x572110,
    roughness: 0.85,
    metalness: 0.58,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1f1918,
    roughness: 0.68,
    metalness: 0.74,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0xc2b49e,
    roughness: 0.62,
    metalness: 0.06,
  });
  const furnaceCoreMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xdc2626,
    emissiveIntensity: 1.45,
    roughness: 0.45,
  });
  const eyeGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff3b18,
  });
  const rustFaceTex = createRustFaceTexture();
  const faceMaskMat = new THREE.MeshBasicMaterial({
    map: rustFaceTex,
    transparent: true,
    side: THREE.DoubleSide,
  });

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.12, 0);
  group.add(torsoGroup);

  // Emaciated hunched biomechanical spine (tapered cylinder + glowing furnace core inside ribs)
  const spineGroup = new THREE.Group();
  spineGroup.rotation.x = 0.28;
  torsoGroup.add(spineGroup);

  const spineWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.48, 8), fleshMat);
  spineWaist.position.set(0, 0.16, -0.02);
  const chestCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), furnaceCoreMat);
  chestCore.scale.set(0.95, 1.35, 0.78);
  chestCore.position.set(0, 0.62, 0.03);
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.26, 7), ironMat);
  pelvis.position.set(0, -0.05, 0);
  spineGroup.add(spineWaist, chestCore, pelvis);

  // Corroded asymmetric boiler-hump fused onto the back with bent exhaust pipes & dorsal spikes
  const hump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.29, 0), rustMat);
  hump.scale.set(1.0, 1.25, 0.85);
  hump.position.set(-0.14, 0.76, -0.18);
  spineGroup.add(hump);

  const pipeGeo = new THREE.CylinderGeometry(0.036, 0.045, 0.56, 7);
  const backPipeL = new THREE.Mesh(pipeGeo, ironMat);
  backPipeL.position.set(-0.18, 1.02, -0.28);
  backPipeL.rotation.set(-0.48, 0, 0.34);
  const backPipeR = new THREE.Mesh(pipeGeo, rustMat);
  backPipeR.position.set(0.15, 0.88, -0.24);
  backPipeR.rotation.set(-0.62, 0, -0.36);
  spineGroup.add(backPipeL, backPipeR);

  // Curved skeletal/rusted ribs wrapping around the glowing furnace chest
  const ribGeo = new THREE.TorusGeometry(0.24, 0.026, 5, 10, Math.PI * 0.85);
  for (let r = 0; r < 4; r++) {
    const rib = new THREE.Mesh(ribGeo, r % 2 === 0 ? boneMat : rustMat);
    rib.position.set(0, 0.42 + r * 0.13, 0.02);
    rib.rotation.x = Math.PI * 0.5 + 0.18;
    rib.rotation.z = -Math.PI * 0.425;
    spineGroup.add(rib);
  }

  const dorsalSpikeGeo = new THREE.ConeGeometry(0.038, 0.38, 4);
  [0.22, 0.48, 0.76, 0.96].forEach((sy, idx) => {
    const sp = new THREE.Mesh(dorsalSpikeGeo, idx % 2 === 0 ? rustMat : ironMat);
    sp.position.set((idx % 2 === 0 ? -1 : 1) * 0.05, sy, -0.26);
    sp.rotation.x = -1.2 - idx * 0.1;
    spineGroup.add(sp);
  });

  // Sculpted deformed skull head with eerie corroded horror faceplate & jutting rebar spikes
  const headPivot = new THREE.Group();
  headPivot.position.set(0.02, 1.08, 0.22);
  headPivot.rotation.set(0.14, -0.06, 0.26);
  spineGroup.add(headPivot);

  const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 1), fleshMat);
  cranium.scale.set(0.88, 1.18, 0.96);
  headPivot.add(cranium);

  const maskPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.56), faceMaskMat);
  maskPlane.position.set(0, -0.02, 0.25);
  headPivot.add(maskPlane);

  // 3D sunken crimson ember glints + jutting rebar horns
  const emberEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeGlowMat);
  emberEyeL.position.set(-0.08, 0.04, 0.26);
  const emberEyeR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.014, 0.02), eyeGlowMat);
  emberEyeR.position.set(0.08, 0.04, 0.26);
  emberEyeR.rotation.z = 0.28;
  headPivot.add(emberEyeL, emberEyeR);

  const headSpikesGeo = new THREE.ConeGeometry(0.026, 0.28, 4);
  [
    [-0.22, 0.2, 0.02, 0, 0, 0.95],
    [0.22, 0.16, 0.04, 0, 0, -0.9],
    [-0.18, -0.06, 0.08, 0.2, 0, 1.25],
    [0.19, -0.1, 0.08, 0.2, 0, -1.25],
  ].forEach(([hx, hy, hz, rx, ry, rz]) => {
    const hs = new THREE.Mesh(headSpikesGeo, rustMat);
    hs.position.set(hx, hy, hz);
    hs.rotation.set(rx, ry, rz);
    headPivot.add(hs);
  });

  // Unnervingly long, skeletal multi-joint arms ending in huge curved 3-blade rusted scythe claws
  const upperArmGeo = new THREE.CylinderGeometry(0.055, 0.042, 0.68, 7);
  const forearmGeo = new THREE.CylinderGeometry(0.042, 0.058, 0.72, 7);
  const clawBladeGeo = new THREE.ConeGeometry(0.03, 0.48, 4);

  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.36, 0.84, 0.08);
    pivot.rotation.z = side * 0.14;

    const shoulderPad = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), side < 0 ? rustMat : ironMat);
    const upper = new THREE.Mesh(upperArmGeo, fleshMat);
    upper.position.set(0, -0.32, 0.05);
    upper.rotation.x = -0.25;

    const forearm = new THREE.Mesh(forearmGeo, side < 0 ? rustMat : ironMat);
    forearm.position.set(0, -0.84, 0.26);
    forearm.rotation.x = -0.68;

    pivot.add(shoulderPad, upper, forearm);

    [-0.065, 0, 0.065].forEach((cxOff, idx) => {
      const claw = new THREE.Mesh(clawBladeGeo, idx === 1 ? rustMat : ironMat);
      claw.rotation.x = Math.PI * 0.68;
      claw.rotation.z = (idx - 1) * -0.18;
      claw.position.set(cxOff, -1.24, 0.54);
      pivot.add(claw);
    });

    torsoGroup.add(pivot);
    return pivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Gnarled digitigrade-style stalker legs with rusted shin guards & heel spurs
  const thighGeo = new THREE.CylinderGeometry(0.075, 0.055, 0.58, 7);
  const shinGeo = new THREE.CylinderGeometry(0.058, 0.045, 0.58, 7);
  const spurGeo = new THREE.ConeGeometry(0.032, 0.24, 4);

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.19, 1.08, 0);
    const thigh = new THREE.Mesh(thighGeo, fleshMat);
    thigh.position.set(0, -0.28, 0.05);
    thigh.rotation.x = -0.2;
    const shin = new THREE.Mesh(shinGeo, side < 0 ? rustMat : ironMat);
    shin.position.set(0, -0.78, 0.02);
    shin.rotation.x = 0.22;
    const heelSpur = new THREE.Mesh(spurGeo, rustMat);
    heelSpur.position.set(0, -0.88, -0.14);
    heelSpur.rotation.x = -1.25;
    pivot.add(thigh, shin, heelSpur);
    group.add(pivot);
    return pivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Detached from scene graph; ShaftEngine drives shared entityGlowLight
  const crimsonLight = new THREE.PointLight(0xea3815, 7.8, 12, 1.45);
  crimsonLight.position.set(0, 1.9, 0.45);
  crimsonLight.castShadow = false;

  return {
    group,
    torsoGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    crimsonLight,
  };
}

export interface SewerValveRig {
  group: THREE.Group;
  wheelPivot: THREE.Group;
  statusMat: THREE.MeshStandardMaterial;
  beaconLight: THREE.PointLight;
}

export function createSewerValveRig(): SewerValveRig {
  const group = new THREE.Group();

  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d46,
    roughness: 0.65,
    metalness: 0.72,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.42,
    metalness: 0.8,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.45,
    metalness: 0.55,
  });
  const statusMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.5,
    roughness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.24, 12), pipeMat);
  base.position.set(0, 0.12, 0);
  group.add(base);

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.15, 10), pipeMat);
  stand.position.set(0, 0.72, 0);
  group.add(stand);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), brassMat);
  collar.position.set(0, 1.24, 0);
  group.add(collar);

  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), statusMat);
  lantern.position.set(0, 1.5, 0);
  group.add(lantern);

  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, 1.12, 0.22);
  group.add(wheelPivot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 18), wheelMat);
  wheelPivot.add(rim);

  const spokeGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.62, 6);
  const spokeA = new THREE.Mesh(spokeGeo, wheelMat);
  const spokeB = new THREE.Mesh(spokeGeo, wheelMat);
  spokeB.rotation.z = Math.PI * 0.5;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 8), brassMat);
  hub.rotation.x = Math.PI * 0.5;
  wheelPivot.add(spokeA, spokeB, hub);

  // Detached from scene graph; ShaftEngine lights valves via hotelLightPool
  const beaconLight = new THREE.PointLight(0xef4444, 3.6, 8, 1.6);
  beaconLight.position.set(0, 1.6, 0.3);
  beaconLight.castShadow = false;

  return { group, wheelPivot, statusMat, beaconLight };
}

export function createCoreRodRig(): THREE.Group {
  const group = new THREE.Group();

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.88,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.0,
    roughness: 0.16,
    metalness: 0.22,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.65,
  });

  const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.16, 12), alloyMat);
  capBot.position.set(0, 0.08, 0);
  const coreOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), crystalMat);
  coreOrb.scale.set(0.85, 1.85, 0.85);
  coreOrb.position.set(0, 0.56, 0);
  const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 6, 18), ringMat);
  orbitRing.rotation.x = Math.PI * 0.38;
  orbitRing.position.set(0, 0.56, 0);
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.16, 12), alloyMat);
  capTop.position.set(0, 1.04, 0);

  group.add(capBot, coreOrb, orbitRing, capTop);
  return group;
}

export interface EscapePodRig {
  group: THREE.Group;
  doorMesh: THREE.Group;
  leverPivot: THREE.Group;
  thrusterFlame: THREE.Mesh;
  statusMat: THREE.MeshStandardMaterial;
  thrusterLight: THREE.PointLight;
  cabinLight: THREE.PointLight;
  rimGroup: THREE.Group;
}

export function createEscapePodRig(): EscapePodRig {
  const group = new THREE.Group();

  const rocketHullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.55,
    side: THREE.DoubleSide,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.44,
    metalness: 0.82,
    side: THREE.DoubleSide,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.35,
    roughness: 0.38,
    metalness: 0.35,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x312e81,
    roughness: 0.68,
    metalness: 0.2,
  });
  const canopyGlassMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.24,
    roughness: 0.1,
    metalness: 0.28,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const statusMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.9,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.9,
  });

  // Lunar Rocket Launch Pad plinth
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.75, 0.22, 24), darkMetalMat);
  pad.position.set(0, 0.11, 0);
  group.add(pad);

  // Enterable Rocket cockpit floor deck (y = 0.24)
  const cabinFloor = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.45, 0.12, 20), darkMetalMat);
  cabinFloor.position.set(0, 0.24, 0);
  group.add(cabinFloor);

  // 4 Angled Rocket Tail Stabilizer Fins (leaving +Z boarding ramp completely clear)
  for (let f = 0; f < 4; f++) {
    const ang = (f / 4) * Math.PI * 2 + Math.PI * 0.25;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, 1.1), accentMat);
    fin.position.set(Math.sin(ang) * 1.72, 0.92, Math.cos(ang) * 1.72);
    fin.rotation.y = ang;
    fin.rotation.x = 0.18;
    group.add(fin);
  }

  // Lower armored Rocket engine skirt + +Z boarding ramp opening
  const lowerHull = new THREE.Mesh(
    new THREE.CylinderGeometry(1.38, 1.46, 0.96, 22, 1, true, 0.5, Math.PI * 2 - 1.0),
    darkMetalMat,
  );
  lowerHull.position.set(0, 0.74, 0);
  const crimsonBand = new THREE.Mesh(
    new THREE.CylinderGeometry(1.41, 1.41, 0.22, 22, 1, true, 0.5, Math.PI * 2 - 1.0),
    accentMat,
  );
  crimsonBand.position.set(0, 1.1, 0);
  group.add(lowerHull, crimsonBand);

  // Boarding ramp wedge on +Z
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.08, 1.35), darkMetalMat);
  ramp.position.set(0, 0.14, 1.72);
  ramp.rotation.x = 0.14;
  group.add(ramp);

  // Panoramic Rocket cockpit glass section (y = 1.2..2.52)
  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(1.28, 1.38, 1.34, 22, 1, true, 0.5, Math.PI * 2 - 1.0),
    canopyGlassMat,
  );
  canopy.position.set(0, 1.86, 0);
  group.add(canopy);

  // 4 Structural cockpit pillars
  const pillarGeo = new THREE.BoxGeometry(0.11, 2.2, 0.12);
  [
    [-0.6, 1.12],
    [0.6, 1.12],
    [-1.12, -0.58],
    [1.12, -0.58],
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(pillarGeo, darkMetalMat);
    pillar.position.set(px, 1.42, pz);
    group.add(pillar);
  });

  // Upper Rocket fuselage stage + red orbital band + pointed nosecone + beacon spire
  const upperStage = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.3, 1.25, 22), rocketHullMat);
  upperStage.position.set(0, 3.12, 0);
  const upperStripe = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.24, 0.26, 22), accentMat);
  upperStripe.position.set(0, 3.46, 0);
  const noseCone = new THREE.Mesh(new THREE.ConeGeometry(1.16, 2.15, 22), rocketHullMat);
  noseCone.position.set(0, 4.82, 0);
  const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.68, 14), accentMat);
  noseTip.position.set(0, 5.95, 0);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.55, 8), darkMetalMat);
  spire.position.set(0, 6.45, 0);
  const spireTip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), statusMat);
  spireTip.position.set(0, 6.75, 0);
  group.add(upperStage, upperStripe, noseCone, noseTip, spire, spireTip);

  // Spinning launch-pad beacon lights ring around base
  const rimGroup = new THREE.Group();
  rimGroup.position.set(0, 0.22, 0);
  const rimLedGeo = new THREE.SphereGeometry(0.1, 8, 8);
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const led = new THREE.Mesh(rimLedGeo, statusMat);
    led.position.set(Math.sin(ang) * 2.38, 0, Math.cos(ang) * 2.38);
    rimGroup.add(led);
  }
  group.add(rimGroup);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.08, 8, 24), statusMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.set(0, 2.52, 0);
  group.add(collar);

  // Interior pilot seat (facing +Z out toward THE MOON / Earth)
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.58), darkMetalMat);
  seatBase.position.set(0, 0.46, -0.34);
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.56), seatMat);
  seatCushion.position.set(0, 0.66, -0.34);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.88, 0.14), seatMat);
  seatBack.position.set(0, 1.12, -0.58);
  seatBack.rotation.x = -0.08;
  group.add(seatBase, seatCushion, seatBack);

  // Interior Rocket ignition console + right-side Launch Lever (mounted at x=-0.36, z=0.22)
  const consoleStand = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.62, 0.32), darkMetalMat);
  consoleStand.position.set(-0.36, 0.58, 0.22);
  const gaugeScreen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.04), statusMat);
  gaugeScreen.position.set(-0.36, 0.92, 0.08);
  gaugeScreen.rotation.x = -0.38;
  const leverPivot = new THREE.Group();
  leverPivot.position.set(-0.36, 0.89, 0.24);
  const leverStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), rocketHullMat);
  leverStem.position.y = 0.17;
  const leverHandle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.06), statusMat);
  leverHandle.position.y = 0.34;
  leverPivot.add(leverStem, leverHandle);
  leverPivot.rotation.x = 0.42;
  group.add(consoleStand, gaugeScreen, leverPivot);

  // Windowed sliding Rocket hatch door on +Z (y=1.15 closed / 2.65 open)
  const doorMesh = new THREE.Group();
  doorMesh.position.set(0, 1.15, 1.24);
  const hatchLower = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.78, 0.14), darkMetalMat);
  hatchLower.position.y = -0.52;
  const hatchGlass = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.05), canopyGlassMat);
  hatchGlass.position.y = 0.34;
  const hatchFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 0.16), rocketHullMat);
  hatchFrameTop.position.y = 0.86;
  const hatchFrameMid = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, 0.16), rocketHullMat);
  hatchFrameMid.position.y = -0.14;
  doorMesh.add(hatchLower, hatchGlass, hatchFrameTop, hatchFrameMid);
  group.add(doorMesh);

  // Main Rocket thruster bell + roaring exhaust flame cone (hidden until ignition)
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 0.6, 16, 1, true), darkMetalMat);
  nozzle.position.set(0, -0.25, 0);
  group.add(nozzle);

  const thrusterFlame = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.2, 16), flameMat);
  thrusterFlame.rotation.x = Math.PI;
  thrusterFlame.position.set(0, -2.25, 0);
  thrusterFlame.visible = false;
  group.add(thrusterFlame);

  const cabinLight = new THREE.PointLight(0x67e8f9, 2.6, 9, 1.4);
  cabinLight.position.set(0, 2.15, 0.05);
  cabinLight.castShadow = false;

  const thrusterLight = new THREE.PointLight(0xfb923c, 5.8, 18, 1.5);
  thrusterLight.position.set(0, 1.5, 2.0);
  thrusterLight.castShadow = false;

  return { group, doorMesh, leverPivot, thrusterFlame, statusMat, thrusterLight, cabinLight, rimGroup };
}

export function createMoonHotelDiorama(): THREE.Group {
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x3b1d26,
    roughness: 0.72,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0x78350f,
    emissiveIntensity: 0.3,
    roughness: 0.36,
    metalness: 0.72,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.68,
    metalness: 0.35,
  });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.6,
    metalness: 0.25,
  });

  // Grand Hotel stone forecourt plaza
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(28, 0.4, 24), plazaMat);
  plaza.position.set(0, -0.2, 0);
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 }));
  carpet.position.set(0, 0.03, 4.5);
  group.add(plaza, carpet);

  // Main Grand THE HOTEL building facade
  const mainTower = new THREE.Mesh(new THREE.BoxGeometry(18, 15, 9), wallMat);
  mainTower.position.set(0, 7.5, -7.2);
  const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(19, 1.1, 9.8), roofMat);
  roofCrown.position.set(0, 15.4, -7.2);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.65, 3.6), trimMat);
  awning.position.set(0, 3.6, -1.6);
  const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.3, 0.25), windowMat);
  doorGlow.position.set(0, 1.65, -2.68);
  group.add(mainTower, roofCrown, awning, doorGlow);

  // Glowing golden hotel windows across 3 stories
  const winGeo = new THREE.BoxGeometry(1.7, 2.0, 0.16);
  [5.4, 8.8, 12.2].forEach((wy) => {
    [-6.2, -3.1, 0, 3.1, 6.2].forEach((wx) => {
      const win = new THREE.Mesh(winGeo, windowMat);
      win.position.set(wx, wy, -2.66);
      group.add(win);
    });
  });

  // Glowing neon rooftop "THE HOTEL" marquee signboard
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 160;
  const sctx = signCanvas.getContext('2d')!;
  sctx.fillStyle = '#140c10';
  sctx.fillRect(0, 0, 512, 160);
  sctx.strokeStyle = '#f59e0b';
  sctx.lineWidth = 10;
  sctx.strokeRect(10, 10, 492, 140);
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillStyle = '#fde68a';
  sctx.font = 'bold 68px sans-serif';
  sctx.fillText('THE HOTEL', 256, 76);
  sctx.fillStyle = '#fb923c';
  sctx.font = 'bold 26px sans-serif';
  sctx.fillText('WELCOME BACK · ROOM SERVICE', 256, 126);

  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.needsUpdate = true;
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 3.2),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  signMesh.position.set(0, 17.8, -2.55);
  group.add(signMesh);

  return group;
}

export interface CrucifixChainTether {
  group: THREE.Group;
  linksGroup: THREE.Group;
  anchorX: number;
  anchorZ: number;
  shackleRing: THREE.Mesh;
}

export interface CrucifixSealRig {
  group: THREE.Group;
  crossGroup: THREE.Group;
  outerRing: THREE.Mesh;
  midRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  floorSigil: THREE.Mesh;
  portalDisc: THREE.Mesh;
  beamPillar: THREE.Mesh;
  shockRing: THREE.Mesh;
  flareGroup: THREE.Group;
  crossMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  sigilMat: THREE.MeshBasicMaterial;
  portalMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
  shockMat: THREE.MeshBasicMaterial;
  flareMat: THREE.MeshBasicMaterial;
  chainsGroup: THREE.Group;
  chainMat: THREE.MeshBasicMaterial;
  chainTethers: CrucifixChainTether[];
}

function createRuneSigilTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = 256;
    const cy = 256;

    const radial = ctx.createRadialGradient(cx, cy, 24, cx, cy, 248);
    radial.addColorStop(0, 'rgba(125, 211, 252, 0.86)');
    radial.addColorStop(0.42, 'rgba(14, 165, 233, 0.5)');
    radial.addColorStop(0.78, 'rgba(250, 204, 21, 0.42)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = radial;
    ctx.beginPath();
    ctx.arc(cx, cy, 248, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 198, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 124, 0, Math.PI * 2);
    ctx.stroke();

    // 16 sacred rune ticks around the outer perimeter
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 4;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 198, cy + Math.sin(a) * 198);
      ctx.lineTo(cx + Math.cos(a) * 224, cy + Math.sin(a) * 224);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.92)';
    ctx.lineWidth = 4;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + k * (Math.PI / 4);
        const x = cx + Math.cos(ang) * 194;
        const y = cy + Math.sin(ang) * 194;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(cx - 14, cy - 82, 28, 164);
    ctx.fillRect(cx - 56, cy - 34, 112, 26);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCrucifixSealRig(): CrucifixSealRig {
  const group = new THREE.Group();

  const crossMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.2,
    roughness: 0.16,
    metalness: 0.78,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sigilTex = createRuneSigilTexture();
  const sigilMat = new THREE.MeshBasicMaterial({
    map: sigilTex,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flareMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const chainMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const portalMat = new THREE.MeshBasicMaterial({
    color: 0x020817,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Abyssal sealing vortex pit under the rune circle where monsters get dragged down
  const portalDisc = new THREE.Mesh(new THREE.CircleGeometry(1.55, 36), portalMat);
  portalDisc.rotation.x = -Math.PI / 2;
  portalDisc.position.y = 0.025;
  group.add(portalDisc);

  // Glowing floor sealing circle
  const floorSigil = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), sigilMat);
  floorSigil.rotation.x = -Math.PI / 2;
  floorSigil.position.y = 0.045;
  group.add(floorSigil);

  // Expanding golden ground shockwave ring
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.35, 36), shockMat);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.y = 0.07;
  group.add(shockRing);

  // Ascending celestial beam pillar
  const beamPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.32, 1.65, 11.5, 24, 1, true),
    beamMat,
  );
  beamPillar.position.y = 5.75;
  group.add(beamPillar);

  // Triple counter-rotating gyroscopic containment rings
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.055, 8, 40), ringMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = 1.2;
  const midRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.036, 8, 34), shockMat);
  midRing.position.y = 1.52;
  midRing.rotation.set(0.65, 0.4, 0);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.036, 8, 32), haloMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 1.85;
  group.add(outerRing, midRing, innerRing);

  // 6 Articulated light-chain tethers bursting from floor rune shackles to drag monster down
  const chainsGroup = new THREE.Group();
  const chainTethers: CrucifixChainTether[] = [];
  const beamCoreGeo = new THREE.CylinderGeometry(0.024, 0.016, 1, 6);
  const linkGeo = new THREE.TorusGeometry(0.068, 0.019, 6, 12);
  const shackleGeo = new THREE.TorusGeometry(0.15, 0.032, 6, 16);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const anchorX = Math.cos(a) * 1.95;
    const anchorZ = Math.sin(a) * 1.95;

    const tetherGroup = new THREE.Group();
    tetherGroup.position.set(anchorX, 0.06, anchorZ);

    const shackleRing = new THREE.Mesh(shackleGeo, shockMat);
    shackleRing.rotation.x = Math.PI / 2;
    tetherGroup.add(shackleRing);

    const linksGroup = new THREE.Group();
    const beamCore = new THREE.Mesh(beamCoreGeo, chainMat);
    beamCore.rotation.x = Math.PI / 2;
    beamCore.position.z = 0.5;
    linksGroup.add(beamCore);

    const linkCount = 10;
    for (let k = 0; k < linkCount; k++) {
      const link = new THREE.Mesh(linkGeo, k % 2 === 0 ? chainMat : shockMat);
      link.position.z = (k + 0.5) / linkCount;
      if (k % 2 === 0) {
        link.rotation.y = Math.PI / 2;
      } else {
        link.rotation.x = Math.PI / 2;
      }
      linksGroup.add(link);
    }

    tetherGroup.add(linksGroup);
    chainsGroup.add(tetherGroup);
    chainTethers.push({
      group: tetherGroup,
      linksGroup,
      anchorX,
      anchorZ,
      shackleRing,
    });
  }
  group.add(chainsGroup);

  // Majestic glowing 3D Crucifix with starburst light spears behind it
  const crossGroup = new THREE.Group();
  crossGroup.position.set(0, 1.9, 0);
  const vBeam = new THREE.Mesh(new THREE.BoxGeometry(0.19, 1.32, 0.14), crossMat);
  const hBeam = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.19, 0.14), crossMat);
  hBeam.position.y = 0.28;
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), haloMat);
  coreGem.position.set(0, 0.28, 0.06);
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.028, 8, 32), haloMat);
  haloRing.position.y = 0.28;

  const flareGroup = new THREE.Group();
  flareGroup.position.set(0, 0.28, -0.06);
  const rayGeo = new THREE.PlaneGeometry(0.14, 1.85);
  for (let i = 0; i < 6; i++) {
    const ray = new THREE.Mesh(rayGeo, flareMat);
    ray.rotation.z = (i / 6) * Math.PI;
    flareGroup.add(ray);
  }

  crossGroup.add(vBeam, hBeam, coreGem, haloRing, flareGroup);
  group.add(crossGroup);

  return {
    group,
    crossGroup,
    outerRing,
    midRing,
    innerRing,
    floorSigil,
    portalDisc,
    beamPillar,
    shockRing,
    flareGroup,
    crossMat,
    haloMat,
    ringMat,
    sigilMat,
    portalMat,
    beamMat,
    shockMat,
    flareMat,
    chainsGroup,
    chainMat,
    chainTethers,
  };
}

export interface MonsterJumpscareRig {
  group: THREE.Group;
  flyrusSprite: THREE.Sprite;
  vissionSprite: THREE.Sprite;
  chaserSprite: THREE.Sprite;
  clawLeft: THREE.Group;
  clawRight: THREE.Group;
  backdropMesh: THREE.Mesh;
}

export function createMonsterJumpscareRig(): MonsterJumpscareRig {
  const group = new THREE.Group();
  group.renderOrder = 990;

  // Pitch-black backdrop card behind the lunging monster face so the scene cuts straight into horror
  const backdropMat = new THREE.MeshBasicMaterial({
    color: 0x030103,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  });
  const backdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), backdropMat);
  backdropMesh.position.set(0, 0, -0.35);
  backdropMesh.renderOrder = 990;
  group.add(backdropMesh);

  const mkFaceSprite = (tex: THREE.CanvasTexture): THREE.Sprite => {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.renderOrder = 995;
    sp.visible = false;
    return sp;
  };

  const flyrusSprite = mkFaceSprite(createFlyrusSkullTexture());
  const vissionSprite = mkFaceSprite(createVissionFaceTexture());
  const chaserSprite = mkFaceSprite(createRustFaceTexture());
  group.add(flyrusSprite, vissionSprite, chaserSprite);

  // 3D rusted iron claws slashing from edges on Chaser jumpscare
  const clawMat = new THREE.MeshBasicMaterial({
    color: 0x45120b,
    depthTest: false,
    depthWrite: false,
  });
  const bladeGeo = new THREE.ConeGeometry(0.055, 0.72, 4);
  const buildJumpscareClaw = (side: -1 | 1): THREE.Group => {
    const cGroup = new THREE.Group();
    cGroup.position.set(side * 0.48, -0.36, -0.05);
    cGroup.rotation.z = side * -0.45;
    for (let i = -1; i <= 1; i++) {
      const blade = new THREE.Mesh(bladeGeo, clawMat);
      blade.position.set(i * 0.085, 0.25, 0);
      blade.rotation.z = i * -0.14;
      blade.renderOrder = 996;
      cGroup.add(blade);
    }
    return cGroup;
  };
  const clawLeft = buildJumpscareClaw(-1);
  const clawRight = buildJumpscareClaw(1);
  clawLeft.visible = false;
  clawRight.visible = false;
  group.add(clawLeft, clawRight);

  group.visible = false;
  return {
    group,
    flyrusSprite,
    vissionSprite,
    chaserSprite,
    clawLeft,
    clawRight,
    backdropMesh,
  };
}

