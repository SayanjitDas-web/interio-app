import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { SUBTRACTION, INTERSECTION, ADDITION, Brush, Evaluator } from 'three-bvh-csg';

let scene, camera, renderer, orbitControls, transformControls;
let furnitureItems = [];
let selectedObjects = []; // Now supporting multi-selection
let csgEvaluator = new Evaluator();

console.log("Main.js loading...");

window.addEventListener('error', (event) => {
    if (event.target && (event.target.tagName === 'SCRIPT' || event.target.tagName === 'LINK')) {
        console.error("Resource failed to load:", event.target.src || event.target.href);
        alert("Critical resource failed to load: " + (event.target.src || event.target.href));
    }
}, true);

try {
    init();
    animate();
    console.log("Init and Animate started.");
} catch (e) {
    console.error("Initialization failed:", e);
    alert("Initialization failed: " + e.message);
}

function init() {
    // Scene setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x121212);
    scene.fog = new THREE.Fog(0x121212, 15, 60);

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(8, 8, 8);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    // Lights
    scene.add(new THREE.AmbientLight(0x404040, 3));
    const dirLight = new THREE.DirectionalLight(0xffffff, 4);
    dirLight.position.set(10, 15, 10);
    dirLight.castShadow = true;
    scene.add(dirLight);

    // Grid Floor
    const grid = new THREE.GridHelper(50, 50, 0x444444, 0x222222);
    scene.add(grid);

    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(50, 50),
        new THREE.MeshStandardMaterial({ color: 0x1a1a1a })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Orbit Controls
    orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;

    // Transform Gizmo (CAD)
    transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.addEventListener('dragging-changed', (event) => {
        orbitControls.enabled = !event.value;
    });
    transformControls.addEventListener('change', updatePropertyPanel);
    scene.add(transformControls);

    // Raycaster for selection
    const raycaster = new THREE.Raycaster();
    const mouseVector = new THREE.Vector2();

    renderer.domElement.addEventListener('pointerdown', (event) => {
        // Multi-select with Shift
        const isMulti = event.shiftKey;

        mouseVector.x = (event.clientX / window.innerWidth) * 2 - 1;
        mouseVector.y = -(event.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouseVector, camera);

        const intersects = raycaster.intersectObjects(furnitureItems);
        if (intersects.length > 0) {
            handleSelection(intersects[0].object, isMulti);
        } else if (!transformControls.dragging) {
            clearSelection();
        }
    });

    // Tab Switching
    document.getElementById('tab-catalog').addEventListener('click', () => switchTab('catalog'));
    document.getElementById('tab-modeling').addEventListener('click', () => switchTab('modeling'));

    // UI Wire-up
    document.querySelectorAll('.spawn-btn').forEach(btn => {
        btn.addEventListener('click', () => spawnItem(btn.dataset.type));
    });

    // Viewport buttons
    document.getElementById('view-top').addEventListener('click', () => setViewport('top'));
    document.getElementById('view-front').addEventListener('click', () => setViewport('front'));
    document.getElementById('view-persp').addEventListener('click', () => setViewport('persp'));

    // Boolean buttons
    document.getElementById('btn-union').addEventListener('click', () => applyBoolean(ADDITION));
    document.getElementById('btn-subtract').addEventListener('click', () => applyBoolean(SUBTRACTION));
    document.getElementById('btn-intersect').addEventListener('click', () => applyBoolean(INTERSECTION));

    // Property panel inputs
    ['x', 'y', 'z'].forEach(axis => {
        document.getElementById(`prop-pos-${axis}`).addEventListener('input', updateFromPanel);
        document.getElementById(`prop-scale-${axis}`).addEventListener('input', updateFromPanel);
    });
    document.getElementById('prop-rot-y').addEventListener('input', updateFromPanel);
    document.getElementById('btn-delete').addEventListener('click', deleteSelected);

    window.addEventListener('resize', onWindowResize);
    window.addEventListener('keydown', (e) => {
        switch (e.key.toLowerCase()) {
            case 'w': transformControls.setMode('translate'); break;
            case 'e': transformControls.setMode('rotate'); break;
            case 'r': transformControls.setMode('scale'); break;
            case 'delete': case 'backspace': deleteSelected(); break;
        }
    });
}

function handleSelection(object, isMulti) {
    if (!isMulti) {
        clearSelection();
    }

    if (selectedObjects.includes(object)) {
        // Toggle off if already selected in multi-mode
        if (isMulti) {
            setHighlight(object, 0x000000);
            selectedObjects = selectedObjects.filter(o => o !== object);
            if (selectedObjects.length > 0) {
                transformControls.attach(selectedObjects[selectedObjects.length - 1]);
            } else {
                transformControls.detach();
            }
        }
    } else {
        selectedObjects.push(object);
        setHighlight(object, 0x222211);
        transformControls.attach(object);
    }

    const panel = document.getElementById('sidebar-right');
    if (selectedObjects.length > 0) {
        panel.classList.remove('hidden');
        updatePropertyPanel();
    } else {
        panel.classList.add('hidden');
    }
}

function clearSelection() {
    selectedObjects.forEach(obj => setHighlight(obj, 0x000000));
    selectedObjects = [];
    transformControls.detach();
    document.getElementById('sidebar-right').classList.add('hidden');
}

function setHighlight(obj, colorHex) {
    if (!obj || !obj.material) return;

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    materials.forEach(mat => {
        if (mat.emissive) {
            mat.emissive.setHex(colorHex);
        }
    });
}

function switchTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.side-panel').forEach(p => p.classList.add('hidden'));

    document.getElementById(`tab-${tab}`).classList.add('active');
    document.getElementById(`panel-${tab}`).classList.remove('hidden');
}

function updatePropertyPanel() {
    if (selectedObjects.length === 0) return;
    const obj = selectedObjects[selectedObjects.length - 1]; // Show last selected
    document.getElementById('prop-pos-x').value = obj.position.x.toFixed(2);
    document.getElementById('prop-pos-y').value = obj.position.y.toFixed(2);
    document.getElementById('prop-pos-z').value = obj.position.z.toFixed(2);

    document.getElementById('prop-rot-y').value = (obj.rotation.y * (180 / Math.PI)).toFixed(0);

    document.getElementById('prop-scale-x').value = obj.scale.x.toFixed(2);
    document.getElementById('prop-scale-y').value = obj.scale.y.toFixed(2);
    document.getElementById('prop-scale-z').value = obj.scale.z.toFixed(2);
}

function updateFromPanel() {
    if (selectedObjects.length === 0) return;
    const obj = selectedObjects[selectedObjects.length - 1];
    obj.position.x = parseFloat(document.getElementById('prop-pos-x').value);
    obj.position.y = parseFloat(document.getElementById('prop-pos-y').value);
    obj.position.z = parseFloat(document.getElementById('prop-pos-z').value);

    obj.rotation.y = parseFloat(document.getElementById('prop-rot-y').value) * (Math.PI / 180);

    obj.scale.x = parseFloat(document.getElementById('prop-scale-x').value);
    obj.scale.y = parseFloat(document.getElementById('prop-scale-y').value);
    obj.scale.z = parseFloat(document.getElementById('prop-scale-z').value);
}

function applyBoolean(operation) {
    if (selectedObjects.length < 2) {
        alert("Select at least 2 objects. Use Shift+Click to multi-select.");
        return;
    }

    const objA = selectedObjects[0];
    const objB = selectedObjects[1];

    // Prepare Brushes (requires global geometry)
    const brushA = new Brush(objA.geometry, objA.material);
    brushA.position.copy(objA.position);
    brushA.rotation.copy(objA.rotation);
    brushA.scale.copy(objA.scale);
    brushA.updateMatrixWorld();

    const brushB = new Brush(objB.geometry, objB.material);
    brushB.position.copy(objB.position);
    brushB.rotation.copy(objB.rotation);
    brushB.scale.copy(objB.scale);
    brushB.updateMatrixWorld();

    // Evaluate
    console.log("Evaluating Boolean...");
    const resultBrush = csgEvaluator.evaluate(brushA, brushB, operation);

    // Result mesh
    const resultMesh = new THREE.Mesh(resultBrush.geometry, resultBrush.material);
    resultMesh.castShadow = true;
    resultMesh.receiveShadow = true;

    // Clean up originals
    scene.remove(objA);
    scene.remove(objB);
    furnitureItems = furnitureItems.filter(i => i !== objA && i !== objB);

    // Add result
    scene.add(resultMesh);
    furnitureItems.push(resultMesh);

    clearSelection();
    handleSelection(resultMesh, false);
}

function setViewport(view) {
    document.querySelectorAll('.ui-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(`view-${view}`).classList.add('active');

    switch (view) {
        case 'top':
            camera.position.set(0, 20, 0);
            camera.rotation.set(-Math.PI / 2, 0, 0);
            orbitControls.target.set(0, 0, 0);
            break;
        case 'front':
            camera.position.set(0, 1.5, 20);
            camera.rotation.set(0, 0, 0);
            orbitControls.target.set(0, 1.5, 0);
            break;
        case 'persp':
            camera.position.set(8, 8, 8);
            orbitControls.target.set(0, 0, 0);
            break;
    }
    orbitControls.update();
}

function spawnItem(type) {
    let geometry, color;
    switch (type) {
        case 'sofa': geometry = new THREE.BoxGeometry(2, 0.8, 1); color = 0xffa500; break;
        case 'table': geometry = new THREE.BoxGeometry(1.5, 0.1, 1.5); color = 0x8b4513; break;
        case 'chair': geometry = new THREE.BoxGeometry(0.5, 1, 0.5); color = 0xcccccc; break;
        case 'box': geometry = new THREE.BoxGeometry(1, 1, 1); color = 0x666666; break;
        case 'sphere': geometry = new THREE.SphereGeometry(0.6, 32, 32); color = 0x666666; break;
        case 'cylinder': geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 32); color = 0x666666; break;
        case 'cone': geometry = new THREE.ConeGeometry(0.5, 1, 32); color = 0x666666; break;
        default: geometry = new THREE.BoxGeometry(1, 1, 1); color = 0xffffff;
    }

    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.y = 1; // Default spawn height

    scene.add(mesh);
    furnitureItems.push(mesh);
    handleSelection(mesh, false);
}

function deleteSelected() {
    selectedObjects.forEach(obj => {
        scene.remove(obj);
        furnitureItems = furnitureItems.filter(i => i !== obj);
    });
    clearSelection();
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
    requestAnimationFrame(animate);
    orbitControls.update();
    renderer.render(scene, camera);
}
