// ==========================================
// IMPORTACIONES (ES Modules)
// ==========================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'; 

// ==========================================
// 1. CONFIGURACIÓN BÁSICA (Escena, Cámara, Renderer)
// ==========================================

const scene = new THREE.Scene();
scene.background = new THREE.Color("#f031aa");

const canvas = document.querySelector('canvas.webgl') || document.createElement('canvas');
if (!document.querySelector('canvas.webgl')) {
    document.body.appendChild(canvas);
}

const sizes = {
  width: window.innerWidth,
  height: window.innerHeight
};

const camera = new THREE.PerspectiveCamera(75, sizes.width / sizes.height, 0.1, 100);
camera.position.set(0, 2, 6); 
scene.add(camera);

const renderer = new THREE.WebGLRenderer({
  canvas: canvas,
  antialias: true 
});
renderer.setSize(sizes.width, sizes.height);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true; 
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; 

// ==========================================
// LÍMITES DE CÁMARA Y ZOOM POR PASOS (SNAP ZOOM)
// ==========================================

controls.maxPolarAngle = Math.PI / 2; // Evita pasar por debajo del suelo
controls.enableZoom = false; // Desactivamos zoom continuo nativo

// Paradas fijas (min: 4, max: 15)
const zoomSteps = [4, 6.75, 9.5, 12.25, 15]; 
let currentStepIndex = 2; 
let isZooming = false;

function zoomToStep(targetDistance) {
  isZooming = true;

  const direction = new THREE.Vector3()
    .subVectors(camera.position, controls.target)
    .normalize();

  const targetPosition = direction.multiplyScalar(targetDistance).add(controls.target);

  gsap.to(camera.position, {
    x: targetPosition.x,
    y: targetPosition.y,
    z: targetPosition.z,
    duration: 0.5,
    ease: "power2.out",
    onUpdate: () => controls.update(),
    onComplete: () => {
      isZooming = false;
    }
  });
}

canvas.addEventListener('wheel', (event) => {
  if (isZooming) return;

  if (event.deltaY < 0 && currentStepIndex > 0) {
    currentStepIndex--;
    zoomToStep(zoomSteps[currentStepIndex]);
  } else if (event.deltaY > 0 && currentStepIndex < zoomSteps.length - 1) {
    currentStepIndex++;
    zoomToStep(zoomSteps[currentStepIndex]);
  }
}, { passive: true });

// ==========================================
// 2. ILUMINACIÓN Y SOMBRA HORNEADA
// ==========================================

const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 2);
directionalLight.position.set(0, 10, 0);
directionalLight.castShadow = false;
scene.add(directionalLight);

// --- Configuración de la Sombra Horneada ---
const textureLoader = new THREE.TextureLoader();
const bakedShadowTexture = textureLoader.load('sombra_bake01.png');

bakedShadowTexture.colorSpace = THREE.SRGBColorSpace;
bakedShadowTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

const planeGeometry = new THREE.PlaneGeometry(6, 6); 
const planeMaterial = new THREE.MeshBasicMaterial({ 
  map: bakedShadowTexture,
  transparent: true,
  opacity: 0.85,
  depthWrite: false, 
});

const plane = new THREE.Mesh(planeGeometry, planeMaterial);
plane.rotation.x = -Math.PI * 0.5; 
plane.position.y = 0.001; // Ligera elevación para evitar z-fighting
plane.receiveShadow = false; 

// ==========================================
// 3. LOADING MANAGER (Gestor de Carga)
// ==========================================

const loadingManager = new THREE.LoadingManager(
  () => {
    const tl = gsap.timeline();
    
    tl.to("#intro-screen", {
      opacity: 0,
      duration: 1.2,
      delay: 0.2, 
      ease: "power2.inOut",
      onComplete: () => {
        document.getElementById("intro-screen").style.display = 'none';
      }
    })
    .from(camera.position, {
      z: 12,
      y: 6,
      duration: 2,
      ease: "power2.out"
    }, "-=0.8")
    // Animación 1: Logo Lamborghini
    .to("#lambo-logo", {
      opacity: 1,
      y: 0,
      duration: 0.8,
      ease: "power3.out"
    }, "-=1.2")
    // Animación 2: Logo Iron Dames (Cascada con desfase de 0.4s)
    .to("#iron-logo", {
      opacity: 1,
      y: 0,
      duration: 0.8,
      ease: "power3.out"
    }, "-=0.8"); 
  },
  (itemUrl, itemsLoaded, itemsTotal) => {
    const progress = (itemsLoaded / itemsTotal) * 100;
    
    gsap.to("#loading-bar", {
        width: progress + "%",
        duration: 0.3,
        ease: "power1.out"
    });
    
    document.getElementById("progress-text").innerText = Math.floor(progress) + "%";
  }
);

// ==========================================
// 4. CARGAS (HDRI y Modelo GLB)
// ==========================================

// --- Carga del HDRI ---
const rgbeLoader = new RGBELoader(loadingManager);

rgbeLoader.load('entorno.hdr', (environmentMap) => {
  environmentMap.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = environmentMap; 
});

// --- Carga del Modelo ---
const gltfLoader = new GLTFLoader(loadingManager);
let miLambo = null;

gltfLoader.load(
  'lamboGT3.glb', 
  (gltf) => {
    miLambo = gltf.scene; 
    
    miLambo.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true; 
        child.receiveShadow = true; 
      }
    });

    // Emparentar el plano de la sombra al auto para que roten juntos
    miLambo.add(plane);

    scene.add(miLambo);
  }
);

// ==========================================
// 5. RESPONSIVIDAD Y LOOP DE ANIMACIÓN
// ==========================================

window.addEventListener('resize', () => {
  sizes.width = window.innerWidth;
  sizes.height = window.innerHeight;

  camera.aspect = sizes.width / sizes.height;
  camera.updateProjectionMatrix();

  renderer.setSize(sizes.width, sizes.height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

const clock = new THREE.Clock();

const tick = () => {
  const elapsedTime = clock.getElapsedTime();

  if (miLambo) {
    miLambo.rotation.y = elapsedTime * 0.1;
  }

  controls.update();
  renderer.render(scene, camera);
  window.requestAnimationFrame(tick);
};

tick();