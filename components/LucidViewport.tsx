'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  DreamEntity,
  DreamEnvironment,
  DreamPhysics,
  ExplorationMode,
  Vec3,
} from '@/lib/dream-types';
import { ATMOSPHERE_META } from '@/lib/dream-presets';
import {
  groundHeightAt,
  stepCharacterWander,
  stepEntityPhysics,
} from '@/lib/dream-math';
import {
  createCanvasGroundTexture,
  createContactShadowTexture,
  createMicroGrainTexture,
} from '@/lib/dream-textures';
import {
  buildDreamEntityMesh,
  disposeObject3D,
  type ModelFactoryContext,
} from '@/lib/dream-models';
import {
  computeCameraRollTarget,
  computeInstabilityEffects,
  getPlaqueVariants,
  stepLookAwayHysteresis,
  type ActiveAnomalyVisual,
  type LookAwayTrackerState,
} from '@/lib/perceptual-anomalies';

export interface CameraSnapshot {
  position: Vec3;
  forward: Vec3;
  target: Vec3;
}

export interface LucidViewportHandle {
  getCameraSnapshot: () => CameraSnapshot;
  teleportTo: (targetPos: Vec3, lookAt?: Vec3) => void;
  resetCamera: () => void;
}

interface LucidViewportProps {
  entities: DreamEntity[];
  physics: DreamPhysics;
  environment: DreamEnvironment;
  explorationMode: ExplorationMode;
  selectedEntityId: string | null;
  dreamInstability?: number;
  activeAnomaly?: ActiveAnomalyVisual | null;
  onSelectEntity: (id: string | null) => void;
  onGroundTeleport?: (pos: Vec3) => void;
  viewportRef: React.MutableRefObject<LucidViewportHandle | null>;
}

// Pre-allocated scratch math helpers outside the render loop (zero GC)
const _vForward = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _vMove = new THREE.Vector3();
const _vLookTarget = new THREE.Vector3();
const _vToTarget = new THREE.Vector3();
const _dummyMat = new THREE.Matrix4();
const _dummyPos = new THREE.Vector3();
const _dummyQuat = new THREE.Quaternion();
const _dummyScale = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function LucidViewport({
  entities,
  physics,
  environment,
  explorationMode,
  selectedEntityId,
  dreamInstability = 0,
  activeAnomaly = null,
  onSelectEntity,
  onGroundTeleport,
  viewportRef,
}: LucidViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Store reactive React props in refs so WebGLRenderer mounts ONCE and never resets
  const entitiesRef = useRef<DreamEntity[]>(entities);
  const physicsRef = useRef<DreamPhysics>(physics);
  const envRef = useRef<DreamEnvironment>(environment);
  const modeRef = useRef<ExplorationMode>(explorationMode);
  const selectedIdRef = useRef<string | null>(selectedEntityId);
  const instabilityRef = useRef<number>(dreamInstability);
  const anomalyRef = useRef<ActiveAnomalyVisual | null>(activeAnomaly);
  const onSelectRef = useRef(onSelectEntity);
  const onTeleportRef = useRef(onGroundTeleport);

  // Imperative sync trigger refs
  const syncSceneRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    physicsRef.current = physics;
    modeRef.current = explorationMode;
    onSelectRef.current = onSelectEntity;
    onTeleportRef.current = onGroundTeleport;
  }, [physics, explorationMode, onSelectEntity, onGroundTeleport]);

  useEffect(() => {
    entitiesRef.current = entities;
    envRef.current = environment;
    selectedIdRef.current = selectedEntityId;
    instabilityRef.current = dreamInstability;
    anomalyRef.current = activeAnomaly;
    syncSceneRef.current?.();
  }, [entities, environment, selectedEntityId, dreamInstability, activeAnomaly]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      queueMicrotask(() => {
        setWebglError('WebGL is unavailable in this browser environment.');
      });
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const domEl = renderer.domElement;
    domEl.style.display = 'block';
    domEl.style.width = '100%';
    domEl.style.height = '100%';
    domEl.setAttribute('data-testid', 'lucid-webgl-canvas');
    container.innerHTML = '';
    container.appendChild(domEl);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D graphics context paused. Attempting automatic restoration...');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    domEl.addEventListener('webglcontextlost', onContextLost);
    domEl.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initialAtmo = ATMOSPHERE_META[envRef.current.atmosphere];
    scene.background = new THREE.Color(initialAtmo.skyHex);
    scene.fog = new THREE.FogExp2(initialAtmo.fogHex, initialAtmo.fogDensity);

    // Mandatory studio environment reflection map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Camera starting on open blank canvas looking cleanly forward
    const camera = new THREE.PerspectiveCamera(
      56,
      (container.clientWidth || window.innerWidth) /
        (container.clientHeight || window.innerHeight),
      0.1,
      420
    );
    camera.position.set(0, 2.35, 11);

    // Camera control state (smooth exponential damping)
    const camState = {
      yaw: 0,
      pitch: -0.08,
      targetYaw: 0,
      targetPitch: -0.08,
      targetPos: new THREE.Vector3(0, 2.35, 11),
      orbitAngle: 0,
      orbitRadius: 15,
      orbitHeight: 6.5,
      isDragging: false,
      dragMoved: false,
      lastX: 0,
      lastY: 0,
      teleporting: false,
    };

    // 3-Point Warm Key + Cool Hemisphere Fill + Subtle Rim Lighting
    const hemiLight = new THREE.HemisphereLight(
      initialAtmo.hemiSkyHex,
      initialAtmo.hemiGroundHex,
      initialAtmo.hemiIntensity
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      initialAtmo.sunHex,
      initialAtmo.sunIntensity
    );
    keyLight.position.set(24, 34, 20);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 110;
    keyLight.shadow.camera.left = -36;
    keyLight.shadow.camera.right = 36;
    keyLight.shadow.camera.top = 36;
    keyLight.shadow.camera.bottom = -36;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#9dc2e6', 0.55);
    rimLight.position.set(-22, 16, -24);
    scene.add(rimLight);

    // Shared procedural textures
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const sharedBumpMap = createMicroGrainTexture(256);
    sharedBumpMap.userData.shared = true;
    const sharedShadowMap = createContactShadowTexture(128);
    sharedShadowMap.userData.shared = true;

    let currentTerrainMode = envRef.current.terrain;
    let groundColorTex = createCanvasGroundTexture(maxAnisotropy, currentTerrainMode);

    // Infinite Horizon Ground Plane (segmented so terrain modes sculpt smoothly)
    const groundGeo = new THREE.PlaneGeometry(240, 240, 72, 72);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundColorTex,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.02,
      bumpMap: sharedBumpMap,
      bumpScale: 0.015,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const rebuildTerrainGeometry = (mode: DreamEnvironment['terrain']) => {
      const posAttr = groundGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        posAttr.setY(i, groundHeightAt(vx, vz, mode));
      }
      posAttr.needsUpdate = true;
      groundGeo.computeVertexNormals();
      const nextTex = createCanvasGroundTexture(maxAnisotropy, mode);
      groundMat.map = nextTex;
      groundMat.needsUpdate = true;
      groundColorTex.dispose();
      groundColorTex = nextTex;
    };

    // Ocean / Water Plane (visible when terrain === 'ocean' or explorationMode === 'underwater')
    const waterGeo = new THREE.PlaneGeometry(240, 240, 32, 32);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#3b7a94'),
      roughness: 0.14,
      metalness: 0.12,
      transparent: true,
      opacity: 0.72,
      clearcoat: isSoftwareGl ? 0.1 : 0.9,
      clearcoatRoughness: 0.12,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = envRef.current.waterLevel;
    waterMesh.visible = false;
    scene.add(waterMesh);

    // Selection Ground Ring (disjoint Y offset + polygonOffset to prevent Z-fighting)
    const selectionRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#d99b38'),
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(1.9, 2.15, 48),
      selectionRingMat
    );
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.visible = false;
    scene.add(selectionRing);

    // Atmospheric Weather Particles via InstancedMesh (80 instances, zero GC)
    const PARTICLE_COUNT = 80;
    const particleGeo = new THREE.OctahedronGeometry(0.09, 0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f7e4b5'),
      emissive: new THREE.Color('#d99b38'),
      emissiveIntensity: 0.6,
      roughness: 0.3,
      metalness: 0.1,
    });
    const particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
    particleMesh.frustumCulled = false;
    particleMesh.visible = false;
    scene.add(particleMesh);

    const particleSeeds = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
      x: ((i * 37.3) % 64) - 32,
      y: ((i * 19.7) % 18) + 0.8,
      z: ((i * 53.1) % 64) - 32,
      phase: i * 0.71,
      speed: 0.6 + (i % 5) * 0.25,
    }));

    // Cosmic Starfield (InstancedMesh visible in cosmos/twilight atmospheres)
    const STAR_COUNT = 120;
    const starGeo = new THREE.SphereGeometry(0.16, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: '#eef3ff' });
    const starMesh = new THREE.InstancedMesh(starGeo, starMat, STAR_COUNT);
    starMesh.frustumCulled = false;
    starMesh.visible = false;
    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = ((i * 137.5) % 360) * (Math.PI / 180);
      const phi = 0.25 + ((i * 29.3) % 100) / 100 * 1.15;
      const r = 135;
      _dummyPos.set(
        Math.cos(theta) * Math.sin(phi) * r,
        Math.cos(phi) * r + 25,
        Math.sin(theta) * Math.sin(phi) * r
      );
      _dummyQuat.identity();
      const s = 0.7 + (i % 4) * 0.35;
      _dummyScale.set(s, s, s);
      _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
      starMesh.setMatrixAt(i, _dummyMat);
    }
    starMesh.instanceMatrix.needsUpdate = true;
    scene.add(starMesh);

    // Floating 3D Dream Sign Plaque (mutates on look-away / look-back during text_mutate anomalies)
    const plaqueCanvas = document.createElement('canvas');
    plaqueCanvas.width = 512;
    plaqueCanvas.height = 192;
    const plaqueCtx = plaqueCanvas.getContext('2d');
    const plaqueTexture = new THREE.CanvasTexture(plaqueCanvas);
    plaqueTexture.colorSpace = THREE.SRGBColorSpace;
    const plaqueGeo = new THREE.PlaneGeometry(3.4, 1.28);
    const plaqueMat = new THREE.MeshBasicMaterial({
      map: plaqueTexture,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
    plaqueMesh.visible = false;
    scene.add(plaqueMesh);

    let plaqueLookState: LookAwayTrackerState = { wasLooking: false, hasSeenOnce: false, mutationIndex: 0 };
    let plaqueSignature = '';
    let activeAnomalySig = '';
    let peripheralWasAway = false;
    let currentRollZ = 0;

    const reducedMotionMq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReducedMotion = Boolean(reducedMotionMq?.matches);
    const onReducedMotionChange = () => {
      prefersReducedMotion = Boolean(reducedMotionMq?.matches);
    };
    reducedMotionMq?.addEventListener?.('change', onReducedMotionChange);

    const drawPlaqueText = (line: string, mutationCount: number) => {
      if (!plaqueCtx) return;
      plaqueCtx.fillStyle = '#111622';
      plaqueCtx.fillRect(0, 0, 512, 192);
      plaqueCtx.strokeStyle = mutationCount > 0 ? '#56b895' : '#d99b38';
      plaqueCtx.lineWidth = 6;
      plaqueCtx.strokeRect(8, 8, 496, 176);
      plaqueCtx.fillStyle = '#9ca5b7';
      plaqueCtx.font = '600 20px monospace';
      plaqueCtx.textAlign = 'center';
      plaqueCtx.fillText('OBSERVE · LOOK AWAY · REREAD', 256, 54);
      plaqueCtx.fillStyle = '#f8fafc';
      plaqueCtx.font = '700 32px monospace';
      plaqueCtx.fillText(line.slice(0, 26), 256, 118);
      plaqueCtx.fillStyle = mutationCount > 0 ? '#7de0ba' : '#e6b35a';
      plaqueCtx.font = '500 18px monospace';
      plaqueCtx.fillText(
        mutationCount > 0 ? `SHIFT DETECTED ×${mutationCount}` : 'REALITY CHECK PLAQUE',
        256,
        158
      );
      plaqueTexture.needsUpdate = true;
    };

    // Dynamic Entity Registry (id -> { group, signature, state })
    interface ActiveMeshRecord {
      group: THREE.Group;
      signature: string;
      pos: Vec3;
      velocityY: number;
      heading: number;
      baseScale: number;
      kind: DreamEntity['kind'];
      isCharacter: boolean;
      seed: number;
    }
    const entityRecords = new Map<string, ActiveMeshRecord>();
    const interactables: THREE.Object3D[] = [];

    const modelCtx: ModelFactoryContext = {
      bumpMap: sharedBumpMap,
      contactShadowMap: sharedShadowMap,
      maxAnisotropy,
      isSoftwareGl,
    };

    const syncEntitiesAndEnvironment = () => {
      const env = envRef.current;
      const atmo = ATMOSPHERE_META[env.atmosphere];
      const instFx = computeInstabilityEffects(instabilityRef.current, prefersReducedMotion);

      // Update atmosphere sky/fog/lights
      const isSubmerged =
        modeRef.current === 'underwater' ||
        (env.terrain === 'ocean' && camera.position.y < env.waterLevel);

      const bgColor = new THREE.Color(isSubmerged ? '#1d4d63' : atmo.skyHex);
      const fogColor = new THREE.Color(isSubmerged ? '#1b495e' : atmo.fogHex);
      scene.background = bgColor;
      scene.fog = new THREE.FogExp2(
        fogColor.getHex(),
        (isSubmerged ? 0.036 : atmo.fogDensity) * instFx.fogMultiplier
      );

      // Sync floating Dream Sign Plaque & reset peripheral state when activeAnomaly changes
      const anom = anomalyRef.current;
      const nextAnomSig = anom ? `${anom.placeName}|${anom.description}|${anom.seed}` : '';
      if (nextAnomSig !== activeAnomalySig) {
        activeAnomalySig = nextAnomSig;
        peripheralWasAway = false;
      }
      if (anom && anom.effect === 'text_mutate') {
        if (nextAnomSig !== plaqueSignature) {
          plaqueSignature = nextAnomSig;
          plaqueLookState = { wasLooking: false, hasSeenOnce: false, mutationIndex: 0 };
          const variants = getPlaqueVariants(anom.placeName, anom.description);
          drawPlaqueText(variants[0], 0);
        }
        const plaqueX = anom.position.x + 2.6;
        const plaqueZ = anom.position.z + 1.8;
        const floorY = groundHeightAt(plaqueX, plaqueZ, env.terrain);
        plaqueMesh.position.set(plaqueX, floorY + 3.0, plaqueZ);
        plaqueMesh.visible = true;
      } else {
        plaqueMesh.visible = false;
        plaqueSignature = '';
      }
      keyLight.color.set(atmo.sunHex);
      keyLight.intensity = atmo.sunIntensity;
      hemiLight.color.set(atmo.hemiSkyHex);
      hemiLight.groundColor.set(atmo.hemiGroundHex);
      hemiLight.intensity = atmo.hemiIntensity;

      starMesh.visible = env.atmosphere === 'cosmos' || env.atmosphere === 'twilight';

      // Terrain update when changed
      if (env.terrain !== currentTerrainMode) {
        currentTerrainMode = env.terrain;
        rebuildTerrainGeometry(currentTerrainMode);
      }

      // Water surface
      waterMesh.visible = env.terrain === 'ocean' || modeRef.current === 'underwater';
      waterMesh.position.y = env.terrain === 'ocean' ? 0.02 : env.waterLevel;

      // Weather particles
      particleMesh.visible = env.weather !== 'still';
      if (env.weather === 'snow') {
        particleMat.color.set('#ffffff');
        particleMat.emissive.set('#dce8f8');
        particleMat.emissiveIntensity = 0.25;
      } else if (env.weather === 'fireflies') {
        particleMat.color.set('#ffdf8d');
        particleMat.emissive.set('#e6a235');
        particleMat.emissiveIntensity = 0.95;
      } else {
        particleMat.color.set('#e4ecf2');
        particleMat.emissive.set('#b7cad9');
        particleMat.emissiveIntensity = 0.2;
      }

      // Reconcile 3D entities against React entities list
      const incoming = entitiesRef.current;
      const incomingIds = new Set(incoming.map((e) => e.id));

      // Remove deleted entities
      for (const [id, rec] of entityRecords.entries()) {
        if (!incomingIds.has(id)) {
          scene.remove(rec.group);
          disposeObject3D(rec.group);
          entityRecords.delete(id);
        }
      }

      // Add or update entities
      incoming.forEach((entity, idx) => {
        const sig = `${entity.kind}|${entity.finish}|${entity.svgData?.length ?? 0}`;
        const existing = entityRecords.get(entity.id);
        if (!existing) {
          const group = buildDreamEntityMesh(entity, modelCtx);
          scene.add(group);
          entityRecords.set(entity.id, {
            group,
            signature: sig,
            pos: { ...entity.position },
            velocityY: entity.velocityY,
            heading: entity.heading,
            baseScale: entity.scale,
            kind: entity.kind,
            isCharacter: entity.isCharacter,
            seed: idx + 1,
          });
        } else if (existing.signature !== sig) {
          // Material finish or SVG changed — rebuild cleanly at current live position
          scene.remove(existing.group);
          disposeObject3D(existing.group);
          const group = buildDreamEntityMesh(
            { ...entity, position: existing.pos },
            modelCtx
          );
          scene.add(group);
          existing.group = group;
          existing.signature = sig;
          existing.baseScale = entity.scale;
        } else {
          // Sync explicit user manipulation edits (position, rotation, scale)
          existing.baseScale = entity.scale;
          existing.group.scale.setScalar(entity.scale);
          if (!existing.isCharacter) {
            existing.pos.x = entity.position.x;
            existing.pos.z = entity.position.z;
            existing.group.rotation.y = entity.rotationY;
          }
        }
      });

      interactables.length = 0;
      for (const rec of entityRecords.values()) {
        interactables.push(rec.group);
      }
    };

    syncSceneRef.current = syncEntitiesAndEnvironment;
    syncEntitiesAndEnvironment();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Imperative camera API exposed to parent page
    viewportRef.current = {
      getCameraSnapshot: () => {
        camera.getWorldDirection(_vForward);
        return {
          position: {
            x: camera.position.x,
            y: camera.position.y,
            z: camera.position.z,
          },
          forward: {
            x: _vForward.x,
            y: _vForward.y,
            z: _vForward.z,
          },
          target: {
            x: camera.position.x + _vForward.x * 10,
            y: camera.position.y + _vForward.y * 10,
            z: camera.position.z + _vForward.z * 10,
          },
        };
      },
      teleportTo: (targetPos: Vec3, lookAt?: Vec3) => {
        camState.targetPos.set(targetPos.x, targetPos.y, targetPos.z);
        camState.teleporting = true;
        if (lookAt) {
          const dx = lookAt.x - targetPos.x;
          const dy = lookAt.y - targetPos.y;
          const dz = lookAt.z - targetPos.z;
          camState.targetYaw = Math.atan2(-dx, -dz);
          camState.targetPitch = THREE.MathUtils.clamp(
            Math.atan2(dy, Math.hypot(dx, dz)),
            -1.2,
            1.2
          );
        }
      },
      resetCamera: () => {
        camState.targetPos.set(0, 2.35, 11);
        camState.targetYaw = 0;
        camState.targetPitch = -0.08;
        camState.teleporting = true;
      },
    };

    // Keyboard & Pointer Input Listeners (listen for WASD/Arrows on window)
    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      keys[e.code] = true;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          e.code
        )
      ) {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };

    const raycaster = new THREE.Raycaster();

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      camState.isDragging = true;
      camState.dragMoved = false;
      camState.lastX = e.clientX;
      camState.lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!camState.isDragging) return;
      const dx = e.clientX - camState.lastX;
      const dy = e.clientY - camState.lastY;
      if (Math.hypot(dx, dy) > 3) {
        camState.dragMoved = true;
      }
      camState.lastX = e.clientX;
      camState.lastY = e.clientY;
      if (modeRef.current === 'orbit') {
        camState.orbitAngle -= dx * 0.006;
        camState.orbitHeight = THREE.MathUtils.clamp(
          camState.orbitHeight + dy * 0.04,
          1.5,
          28
        );
      } else {
        camState.targetYaw -= dx * 0.0045;
        camState.targetPitch = THREE.MathUtils.clamp(
          camState.targetPitch - dy * 0.0045,
          -1.25,
          1.25
        );
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!camState.isDragging) return;
      camState.isDragging = false;
      if (camState.dragMoved) return;

      const rect = domEl.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);

      // Shift+Click glides dreamer to clicked ground location
      if (e.shiftKey) {
        if (raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
          const tx = THREE.MathUtils.clamp(_hitPoint.x, -75, 75);
          const tz = THREE.MathUtils.clamp(_hitPoint.z, -75, 75);
          const ty = groundHeightAt(tx, tz, envRef.current.terrain) + 2.35;
          camState.targetPos.set(tx, ty, tz);
          camState.teleporting = true;
          onTeleportRef.current?.({ x: tx, y: ty, z: tz });
        }
        return;
      }

      // Click entity to select/inspect
      if (interactables.length > 0) {
        const hits = raycaster.intersectObjects(interactables, true);
        if (hits.length > 0) {
          let obj: THREE.Object3D | null = hits[0].object;
          while (obj && !obj.userData?.entityId) {
            obj = obj.parent;
          }
          if (obj?.userData?.entityId) {
            onSelectRef.current(String(obj.userData.entityId));
            return;
          }
        }
      }
      onSelectRef.current(null);
    };

    const onWheel = (e: WheelEvent) => {
      if (modeRef.current === 'orbit') {
        camState.orbitRadius = THREE.MathUtils.clamp(
          camState.orbitRadius + e.deltaY * 0.015,
          6,
          48
        );
      } else {
        camera.getWorldDirection(_vForward);
        const step = -e.deltaY * 0.012;
        camState.targetPos.addScaledVector(_vForward, step);
        camState.teleporting = false;
      }
    };

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: true });

    // Software-WebGL fenceSync frame pacer (never starves headless Chromium)
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedSim = 0;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;

      const phys = physicsRef.current;
      const env = envRef.current;
      const mode = modeRef.current;
      elapsedSim += rawDt * phys.timeScale;

      // 1. Smooth Camera Movement (exponential damping: 1 - Math.exp(-k * dt))
      const damp = 1 - Math.exp(-8.5 * rawDt);
      if (mode === 'orbit') {
        if (keys['KeyA'] || keys['ArrowLeft']) camState.orbitAngle -= 1.3 * rawDt;
        if (keys['KeyD'] || keys['ArrowRight']) camState.orbitAngle += 1.3 * rawDt;
        if (keys['KeyW'] || keys['ArrowUp'])
          camState.orbitRadius = Math.max(6, camState.orbitRadius - 10 * rawDt);
        if (keys['KeyS'] || keys['ArrowDown'])
          camState.orbitRadius = Math.min(48, camState.orbitRadius + 10 * rawDt);

        const ox = Math.sin(camState.orbitAngle) * camState.orbitRadius;
        const oz = Math.cos(camState.orbitAngle) * camState.orbitRadius;
        camState.targetPos.set(ox, camState.orbitHeight, oz - 6);
        camera.position.lerp(camState.targetPos, damp);
        _vLookTarget.set(0, 2.0, -8);
        camera.lookAt(_vLookTarget);
      } else {
        camState.yaw += (camState.targetYaw - camState.yaw) * damp;
        camState.pitch += (camState.targetPitch - camState.pitch) * damp;
        camera.rotation.order = 'YXZ';
        camera.rotation.y = camState.yaw;
        camera.rotation.x = camState.pitch;

        const moveSpeed = mode === 'fly' ? 14 : mode === 'underwater' ? 7.5 : 9.5;
        _vForward.set(-Math.sin(camState.yaw), 0, -Math.cos(camState.yaw));
        _vRight.crossVectors(_vForward, _vUp).normalize();
        _vMove.set(0, 0, 0);

        if (keys['KeyW'] || keys['ArrowUp']) _vMove.add(_vForward);
        if (keys['KeyS'] || keys['ArrowDown']) _vMove.sub(_vForward);
        if (keys['KeyD'] || keys['ArrowRight']) _vMove.add(_vRight);
        if (keys['KeyA'] || keys['ArrowLeft']) _vMove.sub(_vRight);

        if (_vMove.lengthSq() > 0) {
          camState.teleporting = false;
          _vMove.normalize().multiplyScalar(moveSpeed * rawDt);
          camState.targetPos.add(_vMove);
        }

        if (mode === 'fly' || mode === 'underwater') {
          if (keys['Space'] || keys['KeyE']) camState.targetPos.y += moveSpeed * 0.75 * rawDt;
          if (keys['ShiftLeft'] || keys['ShiftRight'] || keys['KeyQ'])
            camState.targetPos.y -= moveSpeed * 0.75 * rawDt;
        }

        const floorHere = groundHeightAt(
          camState.targetPos.x,
          camState.targetPos.z,
          env.terrain
        );

        if (mode === 'walk') {
          const gravityHover = phys.gravity <= 0 ? 1.4 : 0;
          camState.targetPos.y = floorHere + 2.35 + gravityHover;
        } else if (mode === 'underwater') {
          camState.targetPos.y = THREE.MathUtils.clamp(
            camState.targetPos.y,
            floorHere + 0.85,
            Math.max(floorHere + 2, env.waterLevel - 0.3)
          );
        } else {
          camState.targetPos.y = THREE.MathUtils.clamp(
            camState.targetPos.y,
            floorHere + 1.2,
            45
          );
        }

        camera.position.lerp(camState.targetPos, damp);

        // Apply subtle horizon tilt & instability sway (strictly zero under prefers-reduced-motion)
        const activeAnom = anomalyRef.current;
        const instFx = computeInstabilityEffects(instabilityRef.current, prefersReducedMotion);
        const targetRoll =
          computeCameraRollTarget(activeAnom?.effect ?? null, prefersReducedMotion) +
          (instFx.swayAmplitude > 0 ? Math.sin(elapsedSim * 3.1) * instFx.swayAmplitude : 0);
        currentRollZ += (targetRoll - currentRollZ) * (1 - Math.exp(-4.0 * rawDt));
        camera.rotation.z = currentRollZ;
      }

      // Live look-away / look-back plaque mutation (text_mutate anomaly)
      const activeAnom = anomalyRef.current;
      if (plaqueMesh.visible && activeAnom && activeAnom.effect === 'text_mutate') {
        plaqueMesh.lookAt(camera.position.x, plaqueMesh.position.y, camera.position.z);
        camera.getWorldDirection(_vForward);
        _vToTarget.subVectors(plaqueMesh.position, camera.position).normalize();
        const dot = _vForward.dot(_vToTarget);
        const step = stepLookAwayHysteresis(plaqueLookState, dot);
        plaqueLookState = step.next;
        if (step.mutated) {
          const variants = getPlaqueVariants(activeAnom.placeName, activeAnom.description);
          const nextText = variants[plaqueLookState.mutationIndex % variants.length];
          drawPlaqueText(nextText, plaqueLookState.mutationIndex);
        }
      }

      // 2. Step Physics, Autonomous Dream Characters & Non-Euclidean Spatial Warp
      let selectedRec: ActiveMeshRecord | null = null;
      const reverseSpinMul = activeAnom?.effect === 'reverse_time' ? -1.4 : 1.0;

      for (const [id, rec] of entityRecords.entries()) {
        // Vertical gravity/time physics
        const steppedY = stepEntityPhysics(
          { position: rec.pos, velocityY: rec.velocityY, kind: rec.kind },
          phys,
          env.terrain,
          rawDt
        );
        rec.pos.y = steppedY.y;
        rec.velocityY = steppedY.velocityY;

        // Autonomous dream character movement + proximity gaze turning (< 8m)
        if (rec.isCharacter) {
          const dxCam = camera.position.x - rec.pos.x;
          const dzCam = camera.position.z - rec.pos.z;
          const distToCam = Math.hypot(dxCam, dzCam);
          if (distToCam < 8.0) {
            const targetYaw = Math.atan2(dxCam, dzCam);
            const deltaAngle = Math.atan2(
              Math.sin(targetYaw - rec.heading),
              Math.cos(targetYaw - rec.heading)
            );
            rec.heading += deltaAngle * (1 - Math.exp(-5.0 * rawDt));
            rec.group.rotation.y = rec.heading;
          } else {
            const steppedChar = stepCharacterWander(
              rec.pos,
              rec.heading,
              phys.timeScale,
              env.terrain,
              rawDt,
              rec.seed
            );
            rec.pos.x = steppedChar.position.x;
            rec.pos.z = steppedChar.position.z;
            rec.heading = steppedChar.heading;
            rec.group.rotation.y = rec.heading;
          }
        }

        // Peripheral shift anomaly: subtly rotate active anomaly node when it leaves & re-enters FOV
        if (
          activeAnom &&
          activeAnom.effect === 'peripheral_shift' &&
          !rec.isCharacter &&
          Math.hypot(rec.pos.x - activeAnom.position.x, rec.pos.z - activeAnom.position.z) < 2.5
        ) {
          camera.getWorldDirection(_vForward);
          _vToTarget.set(
            rec.pos.x - camera.position.x,
            rec.pos.y - camera.position.y,
            rec.pos.z - camera.position.z
          ).normalize();
          const dot = _vForward.dot(_vToTarget);
          if (dot < 0.25) {
            peripheralWasAway = true;
          } else if (peripheralWasAway && dot > 0.65) {
            peripheralWasAway = false;
            rec.group.rotation.y += 0.45;
          }
        }

        // Spatial distortion breathing wave
        const warpWave =
          phys.spatialWarp > 0
            ? Math.sin(elapsedSim * 1.6 + rec.seed * 1.3) * phys.spatialWarp * 0.65
            : 0;

        rec.group.position.set(rec.pos.x, rec.pos.y + Math.max(0, warpWave), rec.pos.z);

        if (phys.spatialWarp > 0) {
          const sBreath =
            rec.baseScale *
            (1 + Math.sin(elapsedSim * 1.2 + rec.seed) * phys.spatialWarp * 0.12);
          rec.group.scale.setScalar(sBreath);
        }

        // Animate internal sub-parts (orrery gimbals, floating cores, halos)
        for (const child of rec.group.children) {
          if (child.name === 'anim_spin_y') {
            child.rotation.y += rawDt * 0.75 * phys.timeScale * reverseSpinMul;
          } else if (child.name === 'anim_gimbal_a') {
            child.rotation.x += rawDt * 0.6 * phys.timeScale * reverseSpinMul;
            child.rotation.z += rawDt * 0.4 * phys.timeScale * reverseSpinMul;
          } else if (child.name === 'anim_gimbal_b') {
            child.rotation.y -= rawDt * 0.85 * phys.timeScale * reverseSpinMul;
            child.rotation.z += rawDt * 0.35 * phys.timeScale * reverseSpinMul;
          } else if (child.name === 'anim_float') {
            child.position.y += Math.sin(elapsedSim * 2.2 + rec.seed) * 0.002 * phys.timeScale;
          }
        }

        if (id === selectedIdRef.current) {
          selectedRec = rec;
        }
      }

      // Selection ring positioning
      if (selectedRec) {
        selectionRing.visible = true;
        selectionRing.position.set(
          selectedRec.pos.x,
          groundHeightAt(selectedRec.pos.x, selectedRec.pos.z, env.terrain) + 0.05,
          selectedRec.pos.z
        );
        selectionRing.rotation.z += rawDt * 0.5;
      } else {
        selectionRing.visible = false;
      }

      // 3. Weather particles update (zero allocations)
      if (particleMesh.visible) {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const s = particleSeeds[i];
          if (env.weather === 'snow') {
            s.y -= rawDt * s.speed * 1.4 * Math.max(0.1, Math.abs(phys.timeScale));
            if (s.y < 0.2) s.y = 18;
          } else if (env.weather === 'mist') {
            s.y += rawDt * s.speed * 0.55 * Math.max(0.1, Math.abs(phys.timeScale));
            if (s.y > 16) s.y = 0.5;
          } else {
            s.y += Math.sin(elapsedSim * s.speed + s.phase) * rawDt * 0.6;
          }
          _dummyPos.set(
            s.x + Math.sin(elapsedSim * 0.5 + s.phase) * 0.8,
            s.y,
            s.z + Math.cos(elapsedSim * 0.4 + s.phase) * 0.8
          );
          _dummyQuat.identity();
          const pScale = env.weather === 'mist' ? 1.8 : 0.9;
          _dummyScale.set(pScale, pScale, pScale);
          _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
          particleMesh.setMatrixAt(i, _dummyMat);
        }
        particleMesh.instanceMatrix.needsUpdate = true;
      }

      // 4. Water subtle breathing tide
      if (waterMesh.visible) {
        waterMesh.position.y =
          (env.terrain === 'ocean' ? 0.02 : env.waterLevel) +
          Math.sin(elapsedSim * 1.2) * 0.05;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      reducedMotionMq?.removeEventListener?.('change', onReducedMotionChange);

      for (const rec of entityRecords.values()) {
        disposeObject3D(rec.group);
      }
      entityRecords.clear();
      groundGeo.dispose();
      groundMat.dispose();
      groundColorTex.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      selectionRing.geometry.dispose();
      selectionRingMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      plaqueGeo.dispose();
      plaqueMat.dispose();
      plaqueTexture.dispose();
      sharedBumpMap.dispose();
      sharedShadowMap.dispose();
      envRT.dispose();
      renderer.dispose();
      viewportRef.current = null;
    };
  }, [viewportRef]);

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden"
      data-testid="lucid-viewport-root"
      data-entity-count={entities.length}
      data-atmosphere={environment.atmosphere}
      data-terrain={environment.terrain}
      data-mode={explorationMode}
    >
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {webglError && (
        <div
          role="alert"
          className="fixed inset-0 z-20 flex items-center justify-center bg-[#eef0f4] text-[#14171f] p-6"
        >
          <div className="max-w-md border border-slate-300 bg-white p-6 rounded-xl shadow-sm">
            <h2 className="font-display text-xl font-semibold mb-2">
              3D Canvas Unavailable
            </h2>
            <p className="text-sm text-slate-600">{webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
