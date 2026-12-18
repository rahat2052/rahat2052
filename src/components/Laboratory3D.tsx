import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Minus, Plus, RotateCcw, RotateCw, X } from 'lucide-react';
import { mixColors, volumeForReagent } from '../chemistry/engine';
import { getChemical } from '../data/chemicals';
import { useApp } from '../lib/AppContext';
import type { EquipmentId, Reagent, SimulationResult } from '../types/chemistry';

interface Laboratory3DProps {
  reagents: Reagent[];
  result: SimulationResult | null;
  capacity: number;
  vessel: EquipmentId;
  stirring: boolean;
  isMixing: boolean;
  initialTemperatureC: number;
  onClose: () => void;
}

interface VesselGeometry {
  label: string;
  bodyHeight: number;
  bodyCenterY: number;
  topRadius: number;
  bottomRadius: number;
  baseY: number;
  maxLiquidHeight: number;
  liquidTopRadius: number;
  liquidBottomRadius: number;
  rimY: number;
  neck?: { height: number; centerY: number; topRadius: number; bottomRadius: number };
  roundedBottom?: boolean;
}

const vesselGeometry: Partial<Record<EquipmentId, VesselGeometry>> = {
  beaker: { label: 'Beaker', bodyHeight: 2.4, bodyCenterY: 0, topRadius: 1.15, bottomRadius: 1.05, baseY: -1.2, maxLiquidHeight: 2.15, liquidTopRadius: 1.04, liquidBottomRadius: 0.98, rimY: 1.2 },
  flask: { label: 'Conical flask', bodyHeight: 1.8, bodyCenterY: -0.45, topRadius: 0.58, bottomRadius: 1.25, baseY: -1.35, maxLiquidHeight: 1.65, liquidTopRadius: 0.72, liquidBottomRadius: 1.16, rimY: 1.45, neck: { height: 1, centerY: 0.95, topRadius: 0.46, bottomRadius: 0.58 } },
  'test-tube': { label: 'Test tube', bodyHeight: 2.8, bodyCenterY: 0, topRadius: 0.55, bottomRadius: 0.55, baseY: -1.55, maxLiquidHeight: 2.65, liquidTopRadius: 0.48, liquidBottomRadius: 0.48, rimY: 1.4, roundedBottom: true },
  cylinder: { label: 'Measuring cylinder', bodyHeight: 2.8, bodyCenterY: 0, topRadius: 0.82, bottomRadius: 0.82, baseY: -1.4, maxLiquidHeight: 2.55, liquidTopRadius: 0.74, liquidBottomRadius: 0.74, rimY: 1.4 },
};

interface SceneHandles {
  render: () => void;
  rotate: (direction: number) => void;
  zoom: (factor: number) => void;
  reset: () => void;
  liquid: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshPhysicalMaterial>;
  bubbles: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  precipitate: THREE.InstancedMesh<THREE.DodecahedronGeometry, THREE.MeshStandardMaterial>;
  precipitateOutline: THREE.InstancedMesh<THREE.DodecahedronGeometry, THREE.MeshBasicMaterial>;
  stirrer: THREE.Group;
  geometry: VesselGeometry;
}

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

const setInstance = (mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, scale = 1) => {
  const dummy = new THREE.Object3D();
  dummy.position.set(x, y, z);
  dummy.scale.setScalar(scale);
  dummy.updateMatrix();
  mesh.setMatrixAt(index, dummy.matrix);
};

export default function Laboratory3D({ reagents, result, capacity, vessel, stirring, isMixing, initialTemperatureC, onClose }: Laboratory3DProps) {
  const { theme } = useApp();
  const containerRef = useRef<HTMLDivElement>(null);
  const handlesRef = useRef<SceneHandles | null>(null);
  const motionRef = useRef({ stirring, isMixing });
  motionRef.current = { stirring, isMixing };
  const [quality, setQuality] = useState<'auto' | 'high' | 'low'>('auto');
  const [error, setError] = useState<string | null>(null);
  const compactOrTouch = useMediaQuery('(max-width: 700px), (pointer: coarse)');
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const hardwareConcurrency = typeof navigator === 'undefined' ? 8 : navigator.hardwareConcurrency || 8;
  const deviceMemory = typeof navigator === 'undefined' ? 8 : (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const lowPowerHardware = hardwareConcurrency <= 4 || deviceMemory <= 4;
  const resolvedQuality = quality === 'auto' ? (compactOrTouch || reducedMotion || lowPowerHardware ? 'low' : 'high') : quality;
  const animated = resolvedQuality === 'high' && !reducedMotion;
  const geometry = vesselGeometry[vessel] ?? vesselGeometry.beaker!;
  const volume = result?.totalVolumeML ?? reagents.reduce((sum, reagent) => sum + volumeForReagent(reagent), 0);
  const fill = Math.max(0, Math.min(1, volume / Math.max(capacity, 1)));
  const gasVisible = Boolean(result && result.gasMoles > 0);
  const precipitateVisible = Boolean(result && result.precipitateMoles > 0);
  const summary = `${error ? '3D renderer unavailable. ' : ''}${geometry.label}, ${volume.toFixed(1)} of ${capacity} millilitres, ${result ? `pH ${result.pH?.toFixed(2) ?? 'not calculated'}, ${result.temperatureC.toFixed(1)} degrees Celsius` : 'no current calculated result'}. Interactive three-dimensional illustrative vessel. ${gasVisible ? 'Gas formation is represented by bubbles. ' : ''}${precipitateVisible ? 'Precipitate formation is represented by settled particles. ' : ''}Visual stirring is ${stirring ? 'on' : 'off'}. The two-dimensional bench and analysis contain the same data and scientific explanation.`;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setError(null);
    const canvas = document.createElement('canvas');
    const contextAttributes: WebGLContextAttributes = { antialias: resolvedQuality === 'high', alpha: false, powerPreference: resolvedQuality === 'high' ? 'high-performance' : 'low-power' };
    let context: WebGL2RenderingContext | null = null;
    try { context = canvas.getContext('webgl2', contextAttributes); } catch { context = null; }
    if (!context) {
      setError('WebGL 2 is unavailable. The synchronized 2D laboratory above remains fully available.');
      return;
    }
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, context, ...contextAttributes });
    } catch {
      context.getExtension('WEBGL_lose_context')?.loseContext();
      setError('WebGL could not start. The synchronized 2D laboratory above remains fully available.');
      return;
    }
    let disposed = false;
    let frame = 0;
    let needsRender = true;
    let intersecting = true;
    let contextLost = false;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme === 'dark' ? '#0e1717' : '#eef3f1');
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    const defaultCamera = new THREE.Vector3(4.2, 2.7, 5.6);
    camera.position.copy(defaultCamera);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, resolvedQuality === 'high' ? 1.75 : 1.25));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = animated;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 3.8;
    controls.maxDistance = 9;
    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.78;
    controls.update();

    scene.add(new THREE.HemisphereLight(theme === 'dark' ? '#c7e5dc' : '#ffffff', '#526b64', 1.25));
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.9);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#b8d9d2', 0.65);
    fillLight.position.set(-4, 2, -3);
    scene.add(fillLight);

    const vesselGroup = new THREE.Group();
    scene.add(vesselGroup);
    const glassMaterial = new THREE.MeshPhysicalMaterial({ color: theme === 'dark' ? '#9fc8be' : '#8fb5ac', transparent: true, opacity: 0.2, roughness: 0.12, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    const edgeMaterial = new THREE.LineBasicMaterial({ color: theme === 'dark' ? '#b9ddd4' : '#527a71', transparent: true, opacity: 0.72, depthWrite: false });
    const addEdges = (mesh: THREE.Mesh) => {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 28), edgeMaterial);
      edges.position.copy(mesh.position);
      edges.rotation.copy(mesh.rotation);
      edges.scale.copy(mesh.scale);
      edges.renderOrder = 5;
      vesselGroup.add(edges);
    };
    const body = new THREE.Mesh(new THREE.CylinderGeometry(geometry.topRadius, geometry.bottomRadius, geometry.bodyHeight, resolvedQuality === 'high' ? 48 : 28, 1, true), glassMaterial);
    body.position.y = geometry.bodyCenterY;
    body.renderOrder = 4;
    vesselGroup.add(body);
    addEdges(body);
    if (geometry.neck) {
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(geometry.neck.topRadius, geometry.neck.bottomRadius, geometry.neck.height, 32, 1, true), glassMaterial);
      neck.position.y = geometry.neck.centerY;
      neck.renderOrder = 4;
      vesselGroup.add(neck);
      addEdges(neck);
    }
    if (geometry.roundedBottom) {
      const rounded = new THREE.Mesh(new THREE.SphereGeometry(geometry.bottomRadius, 28, 16), glassMaterial);
      rounded.position.y = geometry.bodyCenterY - geometry.bodyHeight / 2;
      rounded.scale.y = 0.55;
      rounded.renderOrder = 4;
      vesselGroup.add(rounded);
    }
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(geometry.bottomRadius, geometry.bottomRadius, 0.055, 32), glassMaterial);
    bottom.position.y = geometry.bodyCenterY - geometry.bodyHeight / 2;
    bottom.renderOrder = 4;
    vesselGroup.add(bottom);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(geometry.neck?.topRadius ?? geometry.topRadius, 0.035, 10, 48), new THREE.MeshStandardMaterial({ color: theme === 'dark' ? '#d5ebe5' : '#b4d2ca', roughness: 0.25, transparent: true, opacity: 0.75 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = geometry.rimY;
    rim.renderOrder = 4;
    vesselGroup.add(rim);

    if (vessel === 'cylinder' || vessel === 'beaker') {
      const tickMaterial = new THREE.LineBasicMaterial({ color: theme === 'dark' ? '#b8d8d1' : '#6d918a', transparent: true, opacity: 0.8 });
      for (let index = 1; index <= 5; index += 1) {
        const y = geometry.baseY + (geometry.maxLiquidHeight * index) / 5;
        const radius = geometry.bottomRadius + (geometry.topRadius - geometry.bottomRadius) * (index / 5);
        const points = [new THREE.Vector3(radius - (index % 2 ? 0.12 : 0.22), y, radius * 0.72), new THREE.Vector3(radius, y, radius * 0.72)];
        vesselGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), tickMaterial));
      }
    }

    const liquidMaterial = new THREE.MeshPhysicalMaterial({ color: '#dff5f4', transparent: true, opacity: 0.55, roughness: 0.26, metalness: 0, side: THREE.FrontSide, depthWrite: false });
    const radialSegments = resolvedQuality === 'high' ? 48 : 28;
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(geometry.liquidTopRadius, geometry.liquidBottomRadius, 1, radialSegments), liquidMaterial);
    liquid.userData.radialSegments = radialSegments;
    liquid.visible = false;
    liquid.renderOrder = 2;
    vesselGroup.add(liquid);

    const particleCount = resolvedQuality === 'high' ? 28 : 14;
    const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 8, 6), new THREE.MeshBasicMaterial({ color: '#175f55', transparent: true, opacity: 0.86, depthWrite: false }), particleCount);
    bubbles.renderOrder = 3;
    bubbles.visible = false;
    bubbles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bubbles.userData.seeds = Array.from({ length: particleCount }, (_, index) => ({
      x: Math.sin(index * 12.9898) * geometry.liquidBottomRadius * 0.48,
      z: Math.cos(index * 7.233) * geometry.liquidBottomRadius * 0.48,
      phase: (index * 0.371) % 1,
      speed: 0.18 + (index % 5) * 0.035,
      scale: 0.65 + (index % 4) * 0.16,
    }));
    vesselGroup.add(bubbles);
    const precipitateOutline = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.074, 0), new THREE.MeshBasicMaterial({ color: theme === 'dark' ? '#07110f' : '#465e58', side: THREE.BackSide }), particleCount);
    precipitateOutline.renderOrder = 0;
    precipitateOutline.visible = false;
    const precipitate = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.065, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }), particleCount);
    precipitate.renderOrder = 1;
    precipitate.visible = false;
    for (let index = 0; index < particleCount; index += 1) {
      const angle = index * 2.39996;
      const radius = Math.sqrt((index + 0.5) / particleCount) * geometry.liquidBottomRadius * 0.75;
      const x = Math.cos(angle) * radius;
      const y = geometry.baseY + 0.06 + (index % 3) * 0.035;
      const z = Math.sin(angle) * radius;
      const scale = 0.75 + (index % 4) * 0.12;
      setInstance(precipitateOutline, index, x, y, z, scale);
      setInstance(precipitate, index, x, y, z, scale);
    }
    vesselGroup.add(precipitateOutline, precipitate);

    const stirrer = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.8, 10), new THREE.MeshPhysicalMaterial({ color: '#e6f3ef', transparent: true, opacity: 0.65, roughness: 0.1 }));
    rod.rotation.z = 0.28;
    stirrer.add(rod);
    stirrer.position.y = 0.25;
    stirrer.visible = false;
    stirrer.renderOrder = 4;
    vesselGroup.add(stirrer);

    const vesselBottomY = geometry.roundedBottom
      ? geometry.bodyCenterY - geometry.bodyHeight / 2 - geometry.bottomRadius * 0.55
      : geometry.bodyCenterY - geometry.bodyHeight / 2 - 0.0275;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: theme === 'dark' ? '#152221' : '#e7efec' }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = vesselBottomY - 0.02;
    scene.add(ground);
    const grid = new THREE.GridHelper(12, 12, theme === 'dark' ? '#395c53' : '#b8ccc5', theme === 'dark' ? '#243d37' : '#d5e2dd');
    grid.position.y = vesselBottomY - 0.01;
    scene.add(grid);

    const renderNow = () => {
      if (contextLost || disposed) return;
      renderer.render(scene, camera);
      needsRender = false;
    };
    const requestRender = () => {
      if (contextLost || disposed) return;
      needsRender = true;
      if (!animated) renderNow();
    };
    const handles: SceneHandles = {
      liquid, bubbles, precipitate, precipitateOutline, stirrer, geometry,
      render: requestRender,
      rotate: (direction) => {
        if (contextLost || disposed) return;
        const offset = camera.position.clone().sub(controls.target);
        const spherical = new THREE.Spherical().setFromVector3(offset);
        spherical.theta += direction * Math.PI / 12;
        offset.setFromSpherical(spherical);
        camera.position.copy(controls.target).add(offset);
        camera.lookAt(controls.target);
        controls.update();
      },
      zoom: (factor) => {
        if (contextLost || disposed) return;
        const offset = camera.position.clone().sub(controls.target);
        const length = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
        offset.setLength(length);
        camera.position.copy(controls.target).add(offset);
        controls.update();
      },
      reset: () => {
        if (contextLost || disposed) return;
        camera.position.copy(defaultCamera);
        controls.target.set(0, 0, 0);
        camera.lookAt(controls.target);
        controls.update();
      },
    };
    handlesRef.current = handles;

    const resize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      requestRender();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const onControlChange = () => requestRender();
    controls.addEventListener('change', onControlChange);
    resize();
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      intersecting = entry.isIntersecting;
      if (intersecting) requestRender();
    });
    intersectionObserver.observe(container);
    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      setError('The 3D graphics context was lost. The synchronized 2D laboratory above is unaffected; hide and reopen 3D to retry.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let previousTime = performance.now();
    let elapsed = 0;
    const animate = () => {
      if (disposed) return;
      frame = requestAnimationFrame(animate);
      if (!intersecting || contextLost || document.hidden) return;
      const now = performance.now();
      const delta = Math.min((now - previousTime) / 1000, 0.05);
      previousTime = now;
      elapsed += delta;
      controls.update();
      if (motionRef.current.stirring) {
        stirrer.rotation.y += delta * 2.8;
        needsRender = true;
      }
      if (bubbles.visible) {
        const seeds = bubbles.userData.seeds as Array<{ x: number; z: number; phase: number; speed: number; scale: number }>;
        const bubbleTravel = Math.max(0.01, liquid.scale.y - 0.14);
        seeds.forEach((seed, index) => {
          const progress = (seed.phase + elapsed * seed.speed) % 1;
          setInstance(bubbles, index, seed.x, geometry.baseY + 0.07 + progress * bubbleTravel, seed.z, seed.scale);
        });
        bubbles.instanceMatrix.needsUpdate = true;
        needsRender = true;
      }
      if (needsRender) renderNow();
    };
    if (animated) frame = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      scene.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      handlesRef.current = null;
    };
  }, [theme, resolvedQuality, animated, vessel, geometry]);

  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles) return;
    const { liquid, bubbles, precipitate, precipitateOutline, stirrer, geometry: currentGeometry } = handles;
    const height = Math.max(0.001, currentGeometry.maxLiquidHeight * fill);
    if (liquid.userData.fill !== fill) {
      const topRadius = THREE.MathUtils.lerp(currentGeometry.liquidBottomRadius, currentGeometry.liquidTopRadius, fill);
      liquid.geometry.dispose();
      liquid.geometry = new THREE.CylinderGeometry(topRadius, currentGeometry.liquidBottomRadius, 1, liquid.userData.radialSegments as number);
      liquid.userData.fill = fill;
    }
    liquid.visible = fill > 0.001;
    liquid.scale.y = height;
    liquid.position.y = currentGeometry.baseY + height / 2;
    liquid.material.color.set(result?.solutionColor ?? mixColors(reagents));
    bubbles.visible = gasVisible;
    precipitate.visible = precipitateVisible;
    precipitateOutline.visible = precipitateVisible;
    const precipitateProduct = result?.products.find((product) => product.isPrecipitate);
    if (precipitateProduct) precipitate.material.color.set(getChemical(precipitateProduct.chemicalId).color);
    stirrer.visible = stirring;
    if (!animated && bubbles.visible) {
      const seeds = bubbles.userData.seeds as Array<{ x: number; z: number; phase: number; scale: number }>;
      const bubbleTravel = Math.max(0.01, height - 0.14);
      seeds.forEach((seed, index) => setInstance(bubbles, index, seed.x, currentGeometry.baseY + 0.07 + seed.phase * bubbleTravel, seed.z, seed.scale));
      bubbles.instanceMatrix.needsUpdate = true;
    }
    handles.render();
  }, [reagents, result, fill, stirring, isMixing, animated, theme, vessel, geometry, gasVisible, precipitateVisible]);

  useEffect(() => {
    const handles = handlesRef.current;
    if (!handles || typeof performance === 'undefined' || !performance.getEntriesByName('lumen-3d-start', 'mark').length || performance.getEntriesByName('lumen-3d-ready', 'mark').length) return;
    const markReady = () => {
      if (handlesRef.current !== handles || performance.getEntriesByName('lumen-3d-ready', 'mark').length) return;
      performance.mark('lumen-3d-ready');
      performance.measure('lumen-3d-load', 'lumen-3d-start', 'lumen-3d-ready');
    };
    if (animated) requestAnimationFrame(markReady);
    else markReady();
  }, [animated, theme, resolvedQuality, vessel, geometry]);

  return <section className="laboratory-3d panel" id="laboratory-3d-panel" aria-labelledby="laboratory-3d-title" data-quality={resolvedQuality} data-animated={animated} data-gas={gasVisible} data-precipitate={precipitateVisible}>
    <div className="laboratory-3d-header"><div><span className="eyebrow"><Box size={14} />OPT-IN HYBRID VIEW</span><h2 id="laboratory-3d-title">Interactive 3D laboratory</h2><p>Drag to rotate · pinch or use buttons to zoom · same session as the 2D bench</p></div><button className="icon-button" onClick={onClose} aria-label="Hide 3D laboratory" title="Hide 3D and keep the 2D bench"><X size={18} /></button></div>
    <p className="sr-only" aria-live="polite" aria-atomic="true">{result?.message ?? 'No current calculated result.'} {gasVisible ? 'Gas bubbles are shown in the illustrative 3D view.' : ''} {precipitateVisible ? 'Settled precipitate particles are shown in the illustrative 3D view.' : ''}</p>
    <div className={`three-stage-wrap ${error ? 'has-error' : ''}`}>
      <div ref={containerRef} className="three-stage" role="img" aria-label={summary} />
      <div className="three-hud" aria-hidden="true"><span>{geometry.label}</span><strong>{volume.toFixed(1)} / {capacity} mL</strong><small>{result ? `pH ${result.pH?.toFixed(2) ?? '—'} · ${result.temperatureC.toFixed(1)} °C` : `Initial ${initialTemperatureC} °C · result pending`}</small></div>
      {error && <div className="three-error" role="status"><Box size={22} /><div><strong>3D unavailable</strong><span>{error}</span></div></div>}
    </div>
    <div className="three-controls" role="group" aria-label="Three-dimensional view controls">
      <button className="button button-secondary" disabled={Boolean(error)} onClick={() => handlesRef.current?.rotate(-1)}><RotateCcw size={15} />Rotate left</button>
      <button className="button button-secondary" disabled={Boolean(error)} onClick={() => handlesRef.current?.rotate(1)}><RotateCw size={15} />Rotate right</button>
      <button className="button button-secondary" disabled={Boolean(error)} onClick={() => handlesRef.current?.zoom(0.88)} aria-label="Zoom in"><Plus size={15} />Zoom in</button>
      <button className="button button-secondary" disabled={Boolean(error)} onClick={() => handlesRef.current?.zoom(1.14)} aria-label="Zoom out"><Minus size={15} />Zoom out</button>
      <button className="button button-secondary" disabled={Boolean(error)} onClick={() => handlesRef.current?.reset()}><RotateCcw size={15} />Reset view</button>
      <label>Quality<select value={quality} onChange={(event) => setQuality(event.target.value as 'auto' | 'high' | 'low')}><option value="auto">Auto ({resolvedQuality})</option><option value="high">High · animated</option><option value="low">Low · static</option></select></label>
    </div>
    <p className="three-model-note">Macro glassware and illustrative particles only—not molecular dynamics, exact particle counts, or a second calculation engine. Low quality uses fewer particles and static rendering. Auto selects low for compact/touch/low-memory devices and reduced motion; system reduced-motion always keeps the scene static. No models or textures are downloaded.</p>
  </section>;
}
