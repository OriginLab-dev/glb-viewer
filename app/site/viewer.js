import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.querySelector('#stage');
const viewport = document.querySelector('#viewport');
const dropzone = document.querySelector('#dropzone');
const overlay = document.querySelector('#drop-overlay');
const input = document.querySelector('#file-input');
const choose = document.querySelector('#choose-file');
const compactOpen = document.querySelector('#compact-open');
const fullScreen = document.querySelector('#full-screen');
const animationButton = document.querySelector('#animation');
const feedback = document.querySelector('#feedback');
const modelName = document.querySelector('#model-name');

function notify(message = '', error = false) {
  feedback.textContent = message;
  feedback.hidden = !message;
  feedback.dataset.error = String(error);
}

function readGlbManifest(buffer) {
  if (buffer.byteLength < 20) throw new Error('This file is too short to be a GLB model.');
  const header = new DataView(buffer);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
    throw new Error('Choose a glTF 2.0 binary (.glb) model.');
  }
  const size = header.getUint32(12, true);
  if (header.getUint32(8, true) !== buffer.byteLength || size > buffer.byteLength - 20 ||
      header.getUint32(16, true) !== 0x4e4f534a) {
    throw new Error('This GLB file appears incomplete or damaged.');
  }
  const manifest = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, size)));
  for (const entry of [...(manifest.images ?? []), ...(manifest.buffers ?? [])]) {
    if (entry.uri && !entry.uri.startsWith('data:')) {
      throw new Error('This GLB links to external assets. Export it with textures and buffers embedded.');
    }
  }
}

function release(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) {
      for (const material of [object.material].flat()) materials.add(material);
    }
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => {
    for (const value of Object.values(material)) {
      if (value?.isTexture) textures.add(value);
    }
    material.dispose();
  });
  const images = new Set();
  textures.forEach(texture => {
    if (typeof texture.source.data?.close === 'function') images.add(texture.source.data);
    texture.dispose();
  });
  images.forEach(image => image.close());
}

function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  viewport.append(renderer.domElement);
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('aria-label', 'Drag the 3D view to orbit the model');
  const scene = new THREE.Scene();
  const content = new THREE.Group();
  scene.add(content);
  const studio = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(studio).texture;
  studio.dispose();
  generator.dispose();
  const daylight = new THREE.HemisphereLight(0xe6efff, 0x656f80, 1.6);
  const key = new THREE.DirectionalLight(0xfff3dc, 2.0);
  key.position.set(4, 7, 5);
  scene.add(daylight, key);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
  camera.position.set(3, 2, 4);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.listenToKeyEvents(renderer.domElement);
  const assetManager = new THREE.LoadingManager();
  assetManager.setURLModifier(url => {
    if (url.startsWith('blob:') || url.startsWith('data:')) return url;
    throw new Error('This GLB references an external asset. Export it with assets embedded.');
  });
  const loader = new GLTFLoader(assetManager);
  const draco = new DRACOLoader();
  const textures = new KTX2Loader().detectSupport(renderer);
  loader.setDRACOLoader(draco).setKTX2Loader(textures).setMeshoptDecoder(MeshoptDecoder);

  const orientations = {
    front: new THREE.Vector3(0, 0, 1),
    side: new THREE.Vector3(1, 0, 0),
    top: new THREE.Vector3(0, 1, 0.001),
    fit: new THREE.Vector3(0.78, 0.46, 1),
  };
  let object, mixer, bounds, lastFrame;
  let request = 0;
  let playing = false;
  const viewButtons = [...document.querySelectorAll('[data-view]')];

  function fit(view = 'fit') {
    if (!bounds) return;
    const radius = bounds.radius;
    const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
    const distance = radius / Math.sin(Math.min(vertical, horizontal)) * 1.10;
    controls.target.copy(bounds.center);
    camera.position.copy(orientations[view]).normalize().multiplyScalar(distance).add(bounds.center);
    camera.near = Math.max(radius * 0.001, Number.EPSILON);
    camera.far = Math.max(radius * 150, distance * 5);
    camera.updateProjectionMatrix();
    controls.minDistance = radius * 0.08;
    controls.maxDistance = Math.max(radius * 80, distance * 2);
    controls.update();
  }

  function resize() {
    const width = Math.max(viewport.clientWidth, 1);
    const height = Math.max(viewport.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(viewport);
  resize();

  function display(next, clips, name) {
    next.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(next, true);
    const nextBounds = box.getBoundingSphere(new THREE.Sphere());
    if (box.isEmpty() || !Number.isFinite(nextBounds.radius) || nextBounds.radius <= 0) {
      release(next);
      throw new Error('There is no visible 3D geometry in this file.');
    }
    if (object) {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(object);
      content.remove(object);
      release(object);
    }
    object = next;
    bounds = nextBounds;
    content.add(object);
    playing = false;
    mixer = clips.length ? new THREE.AnimationMixer(object) : undefined;
    if (mixer) mixer.clipAction(clips[0]).play();
    animationButton.hidden = !mixer;
    animationButton.textContent = 'Play animation';
    modelName.textContent = name;
    fit();
  }

  async function open(file) {
    if (!file) return;
    const current = ++request;
    try {
      if (!/\.glb$/i.test(file.name)) throw new Error('Choose a file with the .glb extension.');
      notify(`Opening ${file.name}…`);
      const buffer = await file.arrayBuffer();
      if (current !== request) return;
      readGlbManifest(buffer);
      const result = await loader.parseAsync(buffer, '');
      if (current !== request) {
        release(result.scene);
        return;
      }
      display(result.scene, result.animations, file.name);
      notify();
    } catch (error) {
      if (current === request) notify(error.message || 'This GLB could not be opened.', true);
    }
  }

  for (const button of [choose, compactOpen]) button.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    open(input.files[0]);
    input.value = '';
  });
  window.addEventListener('dragover', event => {
    if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault();
  });
  window.addEventListener('drop', event => {
    if (event.dataTransfer.files.length) event.preventDefault();
  });
  for (const target of [stage, dropzone]) {
    function showDrop(active) {
      target.classList.toggle('active', active);
      if (target === stage) overlay.hidden = !active;
    }
    target.addEventListener('dragover', event => {
      if (!Array.from(event.dataTransfer.types).includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      showDrop(true);
    });
    target.addEventListener('dragleave', event => {
      if (!target.contains(event.relatedTarget)) showDrop(false);
    });
    target.addEventListener('drop', event => {
      event.preventDefault();
      showDrop(false);
      open(event.dataTransfer.files[0]);
    });
  }
  for (const button of viewButtons) button.addEventListener('click', () => fit(button.dataset.view));
  fullScreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {
      notify('This browser could not enter fullscreen.', true);
    }
  });
  document.addEventListener('fullscreenchange', () => {
    fullScreen.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
  });
  animationButton.addEventListener('click', () => {
    playing = !playing;
    animationButton.textContent = playing ? 'Pause animation' : 'Play animation';
  });

  const demo = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1, 0.32, 192, 32, 2, 3),
    new THREE.MeshStandardMaterial({color: 0xa7ca69, metalness: 0.45, roughness: 0.30}),
  );
  demo.rotation.set(0.3, 0, 0.14);
  display(demo, [], 'Sample model');
  choose.disabled = false;
  compactOpen.disabled = false;
  fullScreen.disabled = !document.fullscreenEnabled;
  viewButtons.forEach(button => { button.disabled = false; });
  renderer.setAnimationLoop(time => {
    if (playing && lastFrame !== undefined) mixer?.update(Math.min((time - lastFrame) / 1000, 0.1));
    lastFrame = time;
    controls.update();
    renderer.render(scene, camera);
  });
}

try {
  start();
} catch (error) {
  notify(`The 3D viewer could not start. ${error.message}`, true);
}
