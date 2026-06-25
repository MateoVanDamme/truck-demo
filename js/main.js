import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { createTruck, DEFAULTS } from './truck.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x003146);

// Isometric (orthographic) camera
const viewSize = 10;                 // half the vertical view height, in metres
const aspect = innerWidth / innerHeight;
const camera = new THREE.OrthographicCamera(
  -viewSize * aspect, viewSize * aspect, viewSize, -viewSize, 0.1, 1000
);
camera.position.set(-2, 1.8, 25);    // straight-on side view (looking down the Z axis)

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

// Visual origin: XYZ axes (red = X, green = Y, blue = Z) and a ground grid
scene.add(new THREE.AxesHelper(2));
scene.add(new THREE.GridHelper(20, 20, 0x335a6e, 0x274a5c));

// Lights
scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const dir = new THREE.DirectionalLight(0xffffff, 1.0);
dir.position.set(5, 10, 7);
scene.add(dir);

// --- Truck + GUI ---------------------------------------------------------
// Relevant knobs, seeded from the builder's defaults.
const params = {
  trailerType: DEFAULTS.trailerType,     // 'regular' or 'gooseneck'
  width: DEFAULTS.width,                 // axle length / body track
  trailerLength: DEFAULTS.trailerLength, // loadable bed length (lower deck on a gooseneck)
  deckDrop: DEFAULTS.deckDrop,               // gooseneck: drop between upper and lower decks
  upperDeckLength: DEFAULTS.upperDeckLength, // gooseneck: length of the raised upper deck
  cargoLength: DEFAULTS.cargo.length,
  cargoHeight: DEFAULTS.cargo.height,
  verticalStacking: DEFAULTS.verticalStacking,
};

let truck = null;
function disposeTruck(obj) {
  obj.traverse((c) => {
    if (c.geometry) c.geometry.dispose();
    if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => m.dispose());
  });
}

function rebuild() {
  if (truck) { scene.remove(truck); disposeTruck(truck); }
  truck = createTruck({
    trailerType: params.trailerType,
    width: params.width,
    trailerLength: params.trailerLength,
    deckDrop: params.deckDrop,
    upperDeckLength: params.upperDeckLength,
    cargo: { length: params.cargoLength, height: params.cargoHeight },
    verticalStacking: params.verticalStacking,
  });
  scene.add(truck);
}
rebuild();

const gui = new GUI({ title: 'Truck' });
gui.add(params, 'trailerType', ['regular', 'gooseneck']).name('Trailer type').onChange(() => {
  updateGooseVisibility();
  rebuild();
});
gui.add(params, 'width', 1.5, 3.5, 0.01).name('Axle length / track').onChange(rebuild);
gui.add(params, 'trailerLength', 4, 16, 0.1).name('Cargo bed length').onChange(rebuild);

// Gooseneck-only knobs (shown only when that type is selected)
const goose = gui.addFolder('Gooseneck');
goose.add(params, 'deckDrop', 0.45, 1.2, 0.01).name('Deck drop').onChange(rebuild);
goose.add(params, 'upperDeckLength', 0.8, 4.0, 0.05).name('Upper deck length').onChange(rebuild);
function updateGooseVisibility() { goose.show(params.trailerType === 'gooseneck'); }
updateGooseVisibility();

gui.add(params, 'cargoLength', 1, 8, 0.1).name('Cargo length').onChange(rebuild);
gui.add(params, 'cargoHeight', 0.5, 3, 0.1).name('Cargo height').onChange(rebuild);
gui.add(params, 'verticalStacking').name('Vertical stacking').onChange(rebuild);

// Controls: drag to rotate, scroll to zoom
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.zoomSpeed = 10;
controls.target.set(-2, 1.8, 0);
controls.update();

addEventListener('resize', () => {
  const a = innerWidth / innerHeight;
  camera.left = -viewSize * a;
  camera.right = viewSize * a;
  camera.top = viewSize;
  camera.bottom = -viewSize;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();
