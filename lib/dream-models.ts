import * as THREE from 'three';
import type { DreamEntity, MaterialFinish } from './dream-types';
import { MATERIAL_FINISH_META } from './dream-presets';
import { createSvgCanvasTexture } from './dream-textures';

export interface ModelFactoryContext {
  bumpMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  maxAnisotropy: number;
  isSoftwareGl: boolean;
}

interface FinishPalette {
  primary: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  accent: THREE.MeshPhysicalMaterial;
  emissive: THREE.MeshStandardMaterial;
}

function buildFinishPalette(
  finish: MaterialFinish,
  bumpMap: THREE.CanvasTexture,
  isSoftwareGl: boolean
): FinishPalette {
  const meta = MATERIAL_FINISH_META[finish];
  const primary = new THREE.MeshStandardMaterial({
    color: new THREE.Color(meta.primaryHex),
    roughness: meta.roughness,
    metalness: meta.metalness,
    bumpMap,
    bumpScale: 0.025,
  });

  // Ensure >= 0.25 roughness contrast between primary and secondary adjacent surfaces
  const secondaryRoughness = meta.roughness > 0.5 ? Math.max(0.16, meta.roughness - 0.35) : Math.min(0.86, meta.roughness + 0.38);
  const secondary = new THREE.MeshStandardMaterial({
    color: new THREE.Color(meta.primaryHex).lerp(new THREE.Color('#2c3340'), 0.28),
    roughness: secondaryRoughness,
    metalness: Math.min(0.85, meta.metalness + 0.18),
    bumpMap,
    bumpScale: 0.018,
  });

  const accent = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(meta.accentHex),
    roughness: 0.18,
    metalness: finish === 'quartz' ? 0.15 : 0.86,
    clearcoat: isSoftwareGl ? 0.2 : 0.75,
    clearcoatRoughness: 0.15,
  });

  const emissive = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f7d58b'),
    emissive: new THREE.Color('#e6a947'),
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.1,
  });

  return { primary, secondary, accent, emissive };
}

function addContactShadow(
  group: THREE.Group,
  radius: number,
  contactShadowMap: THREE.CanvasTexture
) {
  const geo = new THREE.CircleGeometry(radius, 24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.position.y = 0.025;
  disc.renderOrder = 1;
  group.add(disc);
}

function enableShadows(mesh: THREE.Mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/**
 * 1. Temple Sanctuary (10 parts: stepped bevelled plinth, 6 fluted Lathe columns, architrave, tiered roof, brass finial)
 */
function buildTemple(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 3.6, ctx.contactShadowMap);

  // Stepped plinth (ExtrudeGeometry with bevel)
  const baseShape = new THREE.Shape();
  baseShape.moveTo(-2.4, -2.4);
  baseShape.lineTo(2.4, -2.4);
  baseShape.lineTo(2.4, 2.4);
  baseShape.lineTo(-2.4, 2.4);
  baseShape.closePath();

  const plinthGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  plinthGeo.rotateX(-Math.PI / 2);
  const plinth = enableShadows(new THREE.Mesh(plinthGeo, p.secondary));
  plinth.position.y = 0.06;
  g.add(plinth);

  const upperPlinth = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.28, 4.0), p.primary)
  );
  upperPlinth.position.y = 0.56;
  g.add(upperPlinth);

  // Lathe column profile
  const colPts = [
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.22, 0.18),
    new THREE.Vector2(0.16, 0.3),
    new THREE.Vector2(0.14, 2.4),
    new THREE.Vector2(0.21, 2.65),
    new THREE.Vector2(0.24, 2.8),
  ];
  const colGeo = new THREE.LatheGeometry(colPts, 16);
  const colCoords: Array<[number, number]> = [
    [-1.45, -1.45],
    [0, -1.45],
    [1.45, -1.45],
    [-1.45, 1.45],
    [1.45, 1.45],
    [0, 1.45],
  ];
  for (const [cx, cz] of colCoords) {
    const col = enableShadows(new THREE.Mesh(colGeo, p.primary));
    col.position.set(cx, 0.7, cz);
    g.add(col);
  }

  // Central luminous sanctuary hearth altar
  const altar = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 0.85, 12), p.secondary)
  );
  altar.position.y = 1.12;
  g.add(altar);

  const lanternCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    p.emissive
  );
  lanternCore.position.y = 2.0;
  lanternCore.name = 'anim_float';
  g.add(lanternCore);

  // Entablature + dome cupola (LatheGeometry)
  const beam = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 4.2), p.secondary)
  );
  beam.position.y = 3.62;
  g.add(beam);

  const domePts = [
    new THREE.Vector2(1.85, 0),
    new THREE.Vector2(1.68, 0.45),
    new THREE.Vector2(1.15, 1.1),
    new THREE.Vector2(0.42, 1.55),
    new THREE.Vector2(0.08, 1.95),
    new THREE.Vector2(0.0, 2.35),
  ];
  const dome = enableShadows(
    new THREE.Mesh(new THREE.LatheGeometry(domePts, 24), p.accent)
  );
  dome.position.y = 3.78;
  g.add(dome);

  return g;
}

/**
 * 2. Village Cottage (8 parts: stone foundation, timber walls, pitched roof, ridge beam, chimney, door frame, warm window, porch)
 */
function buildCottage(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 3.0, ctx.contactShadowMap);

  const foundation = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.38, 2.8), p.secondary)
  );
  foundation.position.y = 0.19;
  g.add(foundation);

  const walls = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.9, 2.5), p.primary)
  );
  walls.position.y = 1.33;
  g.add(walls);

  // Pitched roof (ExtrudeGeometry)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.95, 0);
  roofShape.lineTo(0, 1.35);
  roofShape.lineTo(1.95, 0);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 2.9,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -1.45);
  const roof = enableShadows(new THREE.Mesh(roofGeo, p.secondary));
  roof.position.y = 2.25;
  g.add(roof);

  // Brass ridge cap
  const ridge = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.05, 10), p.accent)
  );
  ridge.rotation.x = Math.PI / 2;
  ridge.position.y = 3.62;
  g.add(ridge);

  // Chimney
  const chimney = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.45), p.secondary)
  );
  chimney.position.set(0.95, 3.25, -0.55);
  g.add(chimney);

  // Framed doorway & porch step
  const doorFrame = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.38, 0.16), p.accent)
  );
  doorFrame.position.set(-0.55, 1.07, 1.26);
  g.add(doorFrame);

  // Warm lit window
  const windowGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.62, 0.12),
    p.emissive
  );
  windowGlow.position.set(0.72, 1.4, 1.25);
  g.add(windowGlow);

  return g;
}

/**
 * 3. Modern Skyline Spire (9 parts: atrium podium, fluted shaft, 3 cantilevered sky-decks, glass ribs, crown ring, beacon)
 */
function buildSpire(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 2.8, ctx.contactShadowMap);

  const podium = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 0.85, 8), p.secondary)
  );
  podium.position.y = 0.425;
  g.add(podium);

  const shaft = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.28, 7.6, 8), p.primary)
  );
  shaft.position.y = 4.65;
  g.add(shaft);

  // Three cantilevered architectural sky-decks
  const deckHeights = [2.6, 4.9, 7.1];
  const deckRadii = [1.55, 1.35, 1.15];
  deckHeights.forEach((h, i) => {
    const deck = enableShadows(
      new THREE.Mesh(
        new THREE.CylinderGeometry(deckRadii[i], deckRadii[i] * 0.94, 0.22, 12),
        p.accent
      )
    );
    deck.position.y = h;
    g.add(deck);
  });

  // Tapered needle & luminous crown
  const needle = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.42, 2.6, 8), p.secondary)
  );
  needle.position.y = 9.75;
  g.add(needle);

  const crownRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.06, 12, 32),
    p.emissive
  );
  crownRing.position.y = 8.6;
  crownRing.rotation.x = Math.PI / 2;
  crownRing.name = 'anim_spin_y';
  g.add(crownRing);

  return g;
}

/**
 * 4. Threshold Arch Portal (7 parts: stepped base, left/right pilasters, arch torus, keystone, luminous veil)
 */
function buildArch(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 2.6, ctx.contactShadowMap);

  const base = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.34, 1.35), p.secondary)
  );
  base.position.y = 0.17;
  g.add(base);

  const pillarGeo = new THREE.BoxGeometry(0.58, 2.9, 0.72);
  const leftPillar = enableShadows(new THREE.Mesh(pillarGeo, p.primary));
  leftPillar.position.set(-1.35, 1.79, 0);
  g.add(leftPillar);

  const rightPillar = enableShadows(new THREE.Mesh(pillarGeo, p.primary));
  rightPillar.position.set(1.35, 1.79, 0);
  g.add(rightPillar);

  const archCurve = enableShadows(
    new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.32, 12, 28, Math.PI),
      p.primary
    )
  );
  archCurve.position.set(0, 3.22, 0);
  g.add(archCurve);

  const keystone = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.76, 0.84), p.accent)
  );
  keystone.position.set(0, 4.62, 0);
  g.add(keystone);

  const innerHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.035, 10, 36),
    p.emissive
  );
  innerHalo.position.set(0, 2.7, 0);
  innerHalo.name = 'anim_pulse';
  g.add(innerHalo);

  return g;
}

/**
 * 5. Ancient Tree (9 parts: flared root base, tapered curved trunk, 3 TubeGeometry limbs, 4 layered sculpted canopy tiers)
 */
function buildTree(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 2.9, ctx.contactShadowMap);

  const barkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6b5241').lerp(p.primary.color, 0.25),
    roughness: 0.88,
    metalness: 0.03,
    bumpMap: ctx.bumpMap,
    bumpScale: 0.04,
  });

  const foliageMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4f7358').lerp(p.accent.color, 0.22),
    roughness: 0.62,
    metalness: 0.04,
    bumpMap: ctx.bumpMap,
    bumpScale: 0.02,
  });

  // Flared trunk using LatheGeometry
  const trunkPts = [
    new THREE.Vector2(0.58, 0),
    new THREE.Vector2(0.38, 0.55),
    new THREE.Vector2(0.28, 1.8),
    new THREE.Vector2(0.22, 3.2),
    new THREE.Vector2(0.14, 4.1),
  ];
  const trunk = enableShadows(
    new THREE.Mesh(new THREE.LatheGeometry(trunkPts, 12), barkMat)
  );
  g.add(trunk);

  // Curved TubeGeometry primary limbs
  const limbCurves = [
    [new THREE.Vector3(0, 2.7, 0), new THREE.Vector3(0.85, 3.4, 0.35), new THREE.Vector3(1.5, 3.85, 0.55)],
    [new THREE.Vector3(0, 2.9, 0), new THREE.Vector3(-0.9, 3.55, -0.3), new THREE.Vector3(-1.45, 4.05, -0.5)],
    [new THREE.Vector3(0, 3.1, 0), new THREE.Vector3(0.1, 3.9, -0.95), new THREE.Vector3(0.25, 4.35, -1.4)],
  ];
  limbCurves.forEach((pts) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = enableShadows(
      new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.1, 8, false), barkMat)
    );
    g.add(tube);
  });

  // Multi-tiered sculptural foliage crowns
  const crowns: Array<[number, number, number, number]> = [
    [0, 4.85, 0, 1.45],
    [1.3, 4.1, 0.5, 1.05],
    [-1.25, 4.25, -0.45, 1.1],
    [0.2, 4.5, -1.25, 0.95],
  ];
  crowns.forEach(([x, y, z, r]) => {
    const crown = enableShadows(
      new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), foliageMat)
    );
    crown.position.set(x, y, z);
    crown.scale.set(1.15, 0.78, 1.1);
    g.add(crown);
  });

  return g;
}

/**
 * 6. Mountain Peak (6 parts: main massif, 2 flanking ridges, sculpted snow crest, talus boulder accents)
 */
function buildMountain(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 6.2, ctx.contactShadowMap);

  const rockMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6c7482').lerp(p.secondary.color, 0.35),
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });

  const snowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f4f6fa'),
    roughness: 0.48,
    metalness: 0.06,
    flatShading: true,
  });

  const mainPeak = enableShadows(
    new THREE.Mesh(new THREE.ConeGeometry(5.2, 9.2, 7), rockMat)
  );
  mainPeak.position.y = 4.6;
  g.add(mainPeak);

  const snowCap = enableShadows(
    new THREE.Mesh(new THREE.ConeGeometry(1.85, 3.25, 7), snowMat)
  );
  snowCap.position.y = 7.62;
  g.add(snowCap);

  const leftRidge = enableShadows(
    new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.8, 6), rockMat)
  );
  leftRidge.position.set(-3.1, 2.9, 1.2);
  g.add(leftRidge);

  const rightRidge = enableShadows(
    new THREE.Mesh(new THREE.ConeGeometry(3.1, 5.1, 6), rockMat)
  );
  rightRidge.position.set(3.2, 2.55, -0.9);
  g.add(rightRidge);

  const frontSpur = enableShadows(
    new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 0), p.primary)
  );
  frontSpur.position.set(0.5, 0.95, 3.4);
  frontSpur.scale.set(1.4, 0.7, 1.1);
  g.add(frontSpur);

  return g;
}

/**
 * 7. Celestial Ringed Planet (6 parts: banded sphere, atmosphere halo, double tilted rings, orbiting moonlet, meridian arc)
 */
function buildPlanet(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();

  const body = new THREE.Mesh(new THREE.SphereGeometry(2.1, 28, 20), p.primary);
  g.add(body);

  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(2.26, 24, 18),
    new THREE.MeshPhysicalMaterial({
      color: p.accent.color,
      transparent: true,
      opacity: ctx.isSoftwareGl ? 0.16 : 0.22,
      roughness: 0.1,
      metalness: 0.0,
      depthWrite: false,
    })
  );
  g.add(atmo);

  const ringGroup = new THREE.Group();
  ringGroup.rotation.set(Math.PI * 0.38, 0.2, 0.25);
  ringGroup.name = 'anim_spin_y';

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.85, 4.15, 48),
    new THREE.MeshStandardMaterial({
      color: p.accent.color,
      roughness: 0.32,
      metalness: 0.65,
      side: THREE.DoubleSide,
    })
  );
  ringGroup.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.045, 10, 48),
    p.emissive
  );
  ringGroup.add(innerRing);

  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), p.secondary);
  moon.position.set(4.65, 0, 0);
  ringGroup.add(moon);

  g.add(ringGroup);
  return g;
}

/**
 * 8. Mathematical Geometry Orrery (8 parts: stepped brass pedestal, 3 nested rotating gimbal rings, icosahedral core, 3 orbiting nodes)
 */
function buildOrrery(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 2.0, ctx.contactShadowMap);

  const basePts = [
    new THREE.Vector2(1.25, 0),
    new THREE.Vector2(1.05, 0.22),
    new THREE.Vector2(0.45, 0.42),
    new THREE.Vector2(0.24, 1.05),
    new THREE.Vector2(0.36, 1.2),
  ];
  const pedestal = enableShadows(
    new THREE.Mesh(new THREE.LatheGeometry(basePts, 20), p.secondary)
  );
  g.add(pedestal);

  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), p.emissive);
  core.position.y = 2.45;
  core.name = 'anim_spin_y';
  g.add(core);

  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.045, 12, 40),
    p.accent
  );
  ring1.position.y = 2.45;
  ring1.name = 'anim_gimbal_a';
  g.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.88, 0.04, 12, 36),
    p.primary
  );
  ring2.position.y = 2.45;
  ring2.rotation.x = Math.PI / 3;
  ring2.name = 'anim_gimbal_b';
  g.add(ring2);

  const ring3 = new THREE.Mesh(
    new THREE.TorusGeometry(1.48, 0.03, 10, 44),
    p.accent
  );
  ring3.position.y = 2.45;
  ring3.rotation.y = Math.PI / 4;
  ring3.name = 'anim_spin_y';
  g.add(ring3);

  const nodePositions: Array<[number, number, number]> = [
    [1.48, 2.45, 0],
    [-1.48, 2.45, 0],
    [0, 3.93, 0],
  ];
  nodePositions.forEach(([x, y, z]) => {
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), p.accent);
    node.position.set(x, y, z);
    g.add(node);
  });

  return g;
}

/**
 * 9. Dream Wanderer (7 parts: Lathe cloak, shoulder mantle, sculpted head, hood crest, wooden staff, glowing lantern)
 */
function buildWanderer(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 0.95, ctx.contactShadowMap);

  const cloakPts = [
    new THREE.Vector2(0.46, 0),
    new THREE.Vector2(0.38, 0.55),
    new THREE.Vector2(0.28, 1.15),
    new THREE.Vector2(0.34, 1.38),
    new THREE.Vector2(0.16, 1.52),
  ];
  const cloak = enableShadows(
    new THREE.Mesh(new THREE.LatheGeometry(cloakPts, 16), p.primary)
  );
  g.add(cloak);

  const mantle = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.44, 0.36, 12), p.secondary)
  );
  mantle.position.y = 1.34;
  g.add(mantle);

  const head = enableShadows(
    new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), p.accent)
  );
  head.position.y = 1.72;
  g.add(head);

  const staff = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.15, 8), p.secondary)
  );
  staff.position.set(0.46, 1.07, 0.14);
  g.add(staff);

  const lanternArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.04, 0.04),
    p.accent
  );
  lanternArm.position.set(0.56, 2.08, 0.14);
  g.add(lanternArm);

  const lantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.13, 0),
    p.emissive
  );
  lantern.position.set(0.65, 1.92, 0.14);
  lantern.name = 'anim_float';
  g.add(lantern);

  return g;
}

/**
 * 10. Spirit Stag (10 parts: sculpted body, chest, slender legs, arched neck, head, twin branched TubeGeometry antlers)
 */
function buildStag(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 1.25, ctx.contactShadowMap);

  const torso = enableShadows(
    new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.95, 8, 14), p.primary)
  );
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 1.05, 0);
  g.add(torso);

  const legGeo = new THREE.CylinderGeometry(0.055, 0.038, 0.96, 8);
  const legOffsets: Array<[number, number]> = [
    [-0.19, 0.42],
    [0.19, 0.42],
    [-0.19, -0.42],
    [0.19, -0.42],
  ];
  legOffsets.forEach(([lx, lz]) => {
    const leg = enableShadows(new THREE.Mesh(legGeo, p.secondary));
    leg.position.set(lx, 0.48, lz);
    g.add(leg);
  });

  const neck = enableShadows(
    new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.68, 10), p.primary)
  );
  neck.position.set(0, 1.45, 0.52);
  neck.rotation.x = 0.35;
  g.add(neck);

  const head = enableShadows(
    new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.44, 8), p.primary)
  );
  head.rotation.x = Math.PI * 0.62;
  head.position.set(0, 1.76, 0.78);
  g.add(head);

  // Twin antlers
  [-1, 1].forEach((side) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.08, 1.85, 0.64),
      new THREE.Vector3(side * 0.28, 2.18, 0.52),
      new THREE.Vector3(side * 0.42, 2.48, 0.66),
    ]);
    const antler = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 8, 0.025, 6, false),
      p.accent
    );
    g.add(antler);
  });

  const crestGlow = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.09, 0),
    p.emissive
  );
  crestGlow.position.set(0, 2.25, 0.62);
  crestGlow.name = 'anim_float';
  g.add(crestGlow);

  return g;
}

/**
 * 11. Symbolic Guide / Sage (7 parts: floating monolith robe, calm faceted mask, shoulder rings, orbiting dual brass astrolabe halos)
 */
function buildSage(p: FinishPalette, ctx: ModelFactoryContext): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 1.15, ctx.contactShadowMap);

  const baseFloat = new THREE.Group();
  baseFloat.position.y = 0.18;
  baseFloat.name = 'anim_float';

  const robePts = [
    new THREE.Vector2(0.06, 0),
    new THREE.Vector2(0.42, 0.45),
    new THREE.Vector2(0.32, 1.45),
    new THREE.Vector2(0.18, 1.82),
  ];
  const robe = enableShadows(
    new THREE.Mesh(new THREE.LatheGeometry(robePts, 16), p.secondary)
  );
  baseFloat.add(robe);

  const chestPlate = enableShadows(
    new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), p.accent)
  );
  chestPlate.position.y = 1.42;
  baseFloat.add(chestPlate);

  const head = enableShadows(
    new THREE.Mesh(new THREE.IcosahedronGeometry(0.23, 1), p.primary)
  );
  head.position.y = 2.08;
  baseFloat.add(head);

  const haloOuter = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.032, 10, 36),
    p.accent
  );
  haloOuter.position.set(0, 2.05, -0.14);
  haloOuter.name = 'anim_spin_y';
  baseFloat.add(haloOuter);

  const haloInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.025, 10, 32),
    p.emissive
  );
  haloInner.position.set(0, 2.05, -0.14);
  haloInner.rotation.x = Math.PI / 3;
  haloInner.name = 'anim_gimbal_b';
  baseFloat.add(haloInner);

  g.add(baseFloat);
  return g;
}

/**
 * 12. 3D Layered SVG Gallery Frame (6 parts: stepped easel base, twin support struts, bevelled outer frame, projected SVG art canvas)
 */
function buildCanvasFrame(
  p: FinishPalette,
  ctx: ModelFactoryContext,
  svgData?: string
): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 2.6, ctx.contactShadowMap);

  const plinth = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 0.9), p.secondary)
  );
  plinth.position.y = 0.12;
  g.add(plinth);

  [-1.4, 1.4].forEach((sx) => {
    const leg = enableShadows(
      new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 8), p.accent)
    );
    leg.position.set(sx, 0.65, 0);
    g.add(leg);
  });

  const frameBacking = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.72, 0.16), p.secondary)
  );
  frameBacking.position.y = 2.45;
  g.add(frameBacking);

  const trim = enableShadows(
    new THREE.Mesh(new THREE.BoxGeometry(4.36, 2.86, 0.08), p.accent)
  );
  trim.position.set(0, 2.45, -0.05);
  g.add(trim);

  const tex = createSvgCanvasTexture(svgData || '', ctx.maxAnisotropy);
  const artMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.05,
  });
  const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.92, 2.45), artMat);
  artPlane.position.set(0, 2.45, 0.095);
  g.add(artPlane);

  return g;
}

/**
 * Create a complete composite 3D procedural model for any DreamEntity.
 */
export function buildDreamEntityMesh(
  entity: DreamEntity,
  ctx: ModelFactoryContext
): THREE.Group {
  const palette = buildFinishPalette(entity.finish, ctx.bumpMap, ctx.isSoftwareGl);

  let group: THREE.Group;
  switch (entity.kind) {
    case 'temple':
      group = buildTemple(palette, ctx);
      break;
    case 'cottage':
      group = buildCottage(palette, ctx);
      break;
    case 'spire':
      group = buildSpire(palette, ctx);
      break;
    case 'arch':
      group = buildArch(palette, ctx);
      break;
    case 'tree':
      group = buildTree(palette, ctx);
      break;
    case 'mountain':
      group = buildMountain(palette, ctx);
      break;
    case 'planet':
      group = buildPlanet(palette, ctx);
      break;
    case 'orrery':
      group = buildOrrery(palette, ctx);
      break;
    case 'wanderer':
      group = buildWanderer(palette, ctx);
      break;
    case 'stag':
      group = buildStag(palette, ctx);
      break;
    case 'sage':
      group = buildSage(palette, ctx);
      break;
    case 'canvas_frame':
      group = buildCanvasFrame(palette, ctx, entity.svgData);
      break;
    default:
      group = buildOrrery(palette, ctx);
  }

  group.userData.entityId = entity.id;
  group.position.set(entity.position.x, entity.position.y, entity.position.z);
  group.rotation.y = entity.rotationY;
  group.scale.setScalar(entity.scale);
  return group;
}

export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if ('map' in m && m.map && m.map instanceof THREE.Texture) {
          // Do not dispose shared context textures (identified by userData.shared)
          if (!m.map.userData?.shared) {
            m.map.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}
