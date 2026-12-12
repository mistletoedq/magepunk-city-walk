import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const app = document.getElementById('app');
const overlay = document.getElementById('overlay');
const statusEl = document.getElementById('status');
const fill = document.getElementById('fill');
const startBtn = document.getElementById('start');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();

// sky gradient backdrop
const cv = document.createElement('canvas');
cv.width = 16; cv.height = 512;
const g = cv.getContext('2d');
const gr = g.createLinearGradient(0, 0, 0, 512);
gr.addColorStop(0.0, '#6f87a6');
gr.addColorStop(0.45, '#b9c8d6');
gr.addColorStop(0.72, '#e6dcc2');
gr.addColorStop(1.0, '#efe3c4');
g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
const skyTex = new THREE.CanvasTexture(cv);
skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex;
scene.fog = new THREE.FogExp2(0xc6cfda, 0.0030);

const camera = new THREE.PerspectiveCamera(73, innerWidth / innerHeight, 0.08, 4000);
camera.position.set(0.45, 1.66, 0);
let yaw = 0.03, pitch = 0.06;

// lighting: same low warm sun as the film (el 20, az -4, Blender Z-up -> glTF Y-up)
const sunDir = new THREE.Vector3(-0.0655, 0.342, -0.937).normalize();
const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.80, 0.58), 2.9);
sun.position.copy(sunDir.clone().multiplyScalar(160));
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 45, bottom: -30, near: 1, far: 420 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0x9db4cc, 0x474038, 0.85));
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.55, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ------------------------------------------------------------- input
const keys = {};
let started = false;
addEventListener('keydown', e => { keys[e.code] = true; });
addEventListener('keyup', e => { keys[e.code] = false; });
renderer.domElement.addEventListener('click', () => {
  if (started && !('ontouchstart' in window)) renderer.domElement.requestPointerLock();
});
addEventListener('mousemove', e => {
  if (document.pointerLockElement === renderer.domElement) {
    yaw -= e.movementX * 0.0021;
    pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0021, -1.2, 1.2);
  }
});

// touch: left half = joystick, right half = look
const stick = document.getElementById('stick');
const knob = document.getElementById('knob');
let joy = { id: null, x: 0, y: 0 }, look = { id: null, px: 0, py: 0 };
addEventListener('touchstart', e => {
  for (const t of e.changedTouches) {
    if (t.clientX < innerWidth / 2 && joy.id === null) {
      joy.id = t.identifier;
      stick.style.display = 'block';
      stick.style.left = (t.clientX - 48) + 'px';
      stick.style.top = (t.clientY - 48) + 'px';
    } else if (look.id === null) {
      look.id = t.identifier; look.px = t.clientX; look.py = t.clientY;
    }
  }
}, { passive: true });
addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) {
      const r = stick.getBoundingClientRect();
      joy.x = THREE.MathUtils.clamp((t.clientX - r.left - 48) / 40, -1, 1);
      joy.y = THREE.MathUtils.clamp((t.clientY - r.top - 48) / 40, -1, 1);
      knob.style.left = (28 + joy.x * 24) + 'px';
      knob.style.top = (28 + joy.y * 24) + 'px';
    } else if (t.identifier === look.id) {
      yaw -= (t.clientX - look.px) * 0.005;
      pitch = THREE.MathUtils.clamp(pitch - (t.clientY - look.py) * 0.005, -1.2, 1.2);
      look.px = t.clientX; look.py = t.clientY;
    }
  }
  if (started) e.preventDefault();
}, { passive: false });
addEventListener('touchend', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { joy = { id: null, x: 0, y: 0 }; stick.style.display = 'none'; }
    if (t.identifier === look.id) look.id = null;
  }
}, { passive: true });

// ------------------------------------------------------------- load city
new GLTFLoader().load('scene.glb', gltf => {
  const root = gltf.scene;
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = !/mountains|water|wat/.test(o.name);
      o.receiveShadow = true;
      if (o.material) o.material.envMapIntensity = 0.9;
    }
  });
  scene.add(root);
  statusEl.textContent = '场景就绪';
  startBtn.style.display = 'block';
  startBtn.onclick = (lock = true) => {
    overlay.classList.add('hide');
    started = true;
    if (lock && !('ontouchstart' in window)) renderer.domElement.requestPointerLock();
  };
  if (new URLSearchParams(location.search).has('auto')) {
    startBtn.onclick(false);
    overlay.style.display = 'none';
    if (new URLSearchParams(location.search).has('walk')) keys.KeyW = true;
  }
}, ev => {
  if (ev.total) {
    fill.style.width = (ev.loaded / ev.total * 100).toFixed(1) + '%';
    statusEl.textContent = `正在加载场景… ${(ev.loaded / 1048576).toFixed(1)} MB`;
  }
}, err => {
  statusEl.textContent = '加载失败：' + err.message;
});

// ------------------------------------------------------------- walk
const OBSTACLES = [
  { x: -0.55, z: -25.0, r: 3.0 },   // armillary fountain (Blender -0.55, 25)
  { x: 2.35, z: -12.6, r: 2.0 },    // parked carriage
  { x: -3.0, z: -9.0, r: 0.45 },    // lamp posts
  { x: 3.0, z: -19.0, r: 0.45 },
  { x: -3.0, z: -27.0, r: 0.45 },
  { x: 3.0, z: -33.0, r: 0.45 },
];
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
let bobT = 0;
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (started) {
    camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    camera.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    right.crossVectors(fwd, up).normalize();
    let mf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y;
    let mr = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x;
    const sp = (keys.ShiftLeft || keys.ShiftRight ? 2.9 : 1.55);
    const len = Math.hypot(mf, mr);
    if (len > 1) { mf /= len; mr /= len; }
    camera.position.addScaledVector(fwd, mf * sp * dt);
    camera.position.addScaledVector(right, mr * sp * dt);
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -8.5, 8.5);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -62, 4);
    for (const o of OBSTACLES) {
      const dx = camera.position.x - o.x, dz = camera.position.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d < o.r && d > 1e-4) {
        camera.position.x = o.x + dx / d * o.r;
        camera.position.z = o.z + dz / d * o.r;
      }
    }
    if (len > 0.05) bobT += dt * 1.86 * Math.PI * 2 * (sp / 1.55);
    camera.position.y = 1.66 + Math.sin(bobT) * 0.018;
  }
  composer.render();
}
animate();

window.__city = { camera, keys, renderer, scene };

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});
