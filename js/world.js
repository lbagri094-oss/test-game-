// ============================================
// WORLD GENERATOR — Tunnel segments, obstacles, coins, powerups
// ============================================
import * as THREE from 'three';
import { CONFIG, GRAVITY_SURFACES, POWERUP_TYPES } from './config.js';

const textureLoader = new THREE.TextureLoader();

// Procedural textures
function createWallTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    // Dark stone base
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, 256, 256);
    // Grid lines
    ctx.strokeStyle = 'rgba(0,240,255,0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 256; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    // Ancient symbols/glyphs (random glowing marks)
    for (let i = 0; i < 5; i++) {
        const x = Math.random() * 200 + 28;
        const y = Math.random() * 200 + 28;
        ctx.fillStyle = `rgba(0,${150 + Math.random()*100},255,${0.1 + Math.random()*0.15})`;
        ctx.beginPath();
        ctx.arc(x, y, 3 + Math.random() * 6, 0, Math.PI * 2);
        ctx.fill();
        // Lines from symbol
        ctx.strokeStyle = `rgba(0,200,255,${0.05 + Math.random()*0.08})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (Math.random()-0.5)*40, y + (Math.random()-0.5)*40);
        ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
}

function createFloorTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#12121f';
    ctx.fillRect(0, 0, 256, 256);
    // Tile pattern
    ctx.strokeStyle = 'rgba(0,240,255,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    // Central glow strip
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(0.45, 'rgba(0,240,255,0.04)');
    grad.addColorStop(0.5, 'rgba(0,240,255,0.08)');
    grad.addColorStop(0.55, 'rgba(0,240,255,0.04)');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 4);
    return tex;
}

const wallTex = createWallTexture();
const floorTex = createFloorTexture();

const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex, roughness: 0.7, metalness: 0.3,
    emissive: new THREE.Color(0x001828), emissiveIntensity: 0.3,
});
const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex, roughness: 0.5, metalness: 0.4,
    emissive: new THREE.Color(0x001020), emissiveIntensity: 0.4,
});
const ceilingMat = new THREE.MeshStandardMaterial({
    map: wallTex, roughness: 0.8, metalness: 0.2,
    emissive: new THREE.Color(0x0a0018), emissiveIntensity: 0.2,
});

const W = CONFIG.tunnelWidth;
const H = CONFIG.tunnelHeight;
const SL = CONFIG.segmentLength;

export function createTunnelSegment(zPos) {
    const group = new THREE.Group();
    group.position.z = zPos;
    group.userData.zPos = zPos;

    // Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, SL), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -H / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // Ceiling
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, SL), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = H / 2;
    ceiling.receiveShadow = true;
    group.add(ceiling);

    // Left wall
    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(SL, H), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.x = -W / 2;
    leftWall.receiveShadow = true;
    group.add(leftWall);

    // Right wall
    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(SL, H), wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.x = W / 2;
    rightWall.receiveShadow = true;
    group.add(rightWall);

    // Edge glow strips
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.12 });
    const stripGeo = new THREE.PlaneGeometry(0.08, SL);
    const positions = [
        { x: -W/2, y: -H/2, ry: 0, rx: -Math.PI/2 },
        { x: W/2, y: -H/2, ry: 0, rx: -Math.PI/2 },
        { x: -W/2, y: H/2, ry: 0, rx: Math.PI/2 },
        { x: W/2, y: H/2, ry: 0, rx: Math.PI/2 },
    ];
    positions.forEach(p => {
        const strip = new THREE.Mesh(stripGeo, glowMat);
        strip.position.set(p.x, p.y + (p.y > 0 ? -0.01 : 0.01), 0);
        strip.rotation.x = p.rx;
        group.add(strip);
    });

    // Random ambient light inside segment
    if (Math.random() < 0.4) {
        const lightCol = Math.random() < 0.5 ? 0x00f0ff : 0x7b2ff7;
        const pl = new THREE.PointLight(lightCol, 1.5, 12);
        pl.position.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, 0);
        group.add(pl);
    }

    return group;
}

// Obstacles
const obstacleMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a3e, emissive: 0xff006e, emissiveIntensity: 0.5,
    roughness: 0.4, metalness: 0.6, transparent: true, opacity: 0.9,
});

const obstacleMat2 = new THREE.MeshStandardMaterial({
    color: 0x1a1a3e, emissive: 0x7b2ff7, emissiveIntensity: 0.5,
    roughness: 0.4, metalness: 0.6, transparent: true, opacity: 0.9,
});

export function createObstacle(type, lane, surface, zPos) {
    const group = new THREE.Group();
    group.userData = { type: 'obstacle', lane, surface, zPos, obstacleType: type };

    const laneX = (lane - 1) * CONFIG.laneWidth;
    let mesh;

    if (type === 'barrier') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(CONFIG.laneWidth * 0.9, 2.2, 0.5), obstacleMat);
    } else if (type === 'low') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(CONFIG.laneWidth * 0.9, 1.0, 1.5), obstacleMat2);
    } else if (type === 'column') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 3.5, 8), obstacleMat);
    }

    if (!mesh) return group;
    mesh.castShadow = true;

    // Position based on gravity surface
    const pos = getSurfacePosition(laneX, surface);
    group.position.copy(pos);
    group.position.z = zPos;
    applySurfaceRotation(group, surface);

    group.add(mesh);

    // Glow aura
    const auraMat = new THREE.MeshBasicMaterial({ color: 0xff006e, transparent: true, opacity: 0.08 });
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 8), auraMat);
    group.add(aura);

    return group;
}

export function createCoin(lane, surface, zPos) {
    const group = new THREE.Group();
    const coinMat = new THREE.MeshStandardMaterial({
        color: 0xffd700, emissive: 0xffa000, emissiveIntensity: 0.6,
        roughness: 0.2, metalness: 0.9,
    });
    const coin = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 8, 16), coinMat);
    group.add(coin);

    group.userData = { type: 'coin', lane, surface, zPos, collected: false };

    const laneX = (lane - 1) * CONFIG.laneWidth;
    const pos = getSurfacePosition(laneX, surface);
    group.position.copy(pos);
    group.position.z = zPos;
    // Float coins slightly above surface
    const normal = getSurfaceNormal(surface);
    group.position.addScaledVector(normal, 1.2);

    return group;
}

export function createPowerup(powerupType, lane, surface, zPos) {
    const group = new THREE.Group();
    const info = POWERUP_TYPES[powerupType];
    const mat = new THREE.MeshStandardMaterial({
        color: info.color, emissive: info.color, emissiveIntensity: 0.7,
        roughness: 0.1, metalness: 0.8, transparent: true, opacity: 0.85,
    });
    const geo = new THREE.OctahedronGeometry(0.5, 0);
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);

    // Outer glow
    const glowMat = new THREE.MeshBasicMaterial({ color: info.color, transparent: true, opacity: 0.15 });
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), glowMat);
    group.add(glow);

    group.userData = { type: 'powerup', powerupType, lane, surface, zPos, collected: false };

    const laneX = (lane - 1) * CONFIG.laneWidth;
    const pos = getSurfacePosition(laneX, surface);
    group.position.copy(pos);
    group.position.z = zPos;
    const normal = getSurfaceNormal(surface);
    group.position.addScaledVector(normal, 1.2);

    return group;
}

export function createEnemy(zPos, surface) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x220022, emissive: 0xff006e, emissiveIntensity: 0.6,
        roughness: 0.3, metalness: 0.7,
    });
    // Body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), bodyMat);
    body.scale.set(1, 0.8, 1.3);
    group.add(body);
    // Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff0044 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), eyeMat);
    eyeL.position.set(-0.2, 0.15, -0.5);
    group.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.x = 0.2;
    group.add(eyeR);
    // Trail particles
    const trailMat = new THREE.MeshBasicMaterial({ color: 0xff006e, transparent: true, opacity: 0.3 });
    for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(new THREE.SphereGeometry(0.15 + i * 0.08, 4, 4), trailMat);
        t.position.z = 0.6 + i * 0.4;
        group.add(t);
    }

    const lane = Math.floor(Math.random() * 3);
    const laneX = (lane - 1) * CONFIG.laneWidth;
    const pos = getSurfacePosition(laneX, surface);
    group.position.copy(pos);
    group.position.z = zPos;
    const normal = getSurfaceNormal(surface);
    group.position.addScaledVector(normal, 0.8);

    group.userData = { type: 'enemy', surface, lane, zPos, speed: 0.15 };
    return group;
}

// Helpers
function getSurfacePosition(laneX, surface) {
    const hw = CONFIG.tunnelWidth / 2;
    const hh = CONFIG.tunnelHeight / 2;
    switch (surface) {
        case GRAVITY_SURFACES.FLOOR: return new THREE.Vector3(laneX, -hh, 0);
        case GRAVITY_SURFACES.CEILING: return new THREE.Vector3(laneX, hh, 0);
        case GRAVITY_SURFACES.LEFT_WALL: return new THREE.Vector3(-hw, laneX, 0);
        case GRAVITY_SURFACES.RIGHT_WALL: return new THREE.Vector3(hw, laneX, 0);
        default: return new THREE.Vector3(laneX, -hh, 0);
    }
}

function getSurfaceNormal(surface) {
    switch (surface) {
        case GRAVITY_SURFACES.FLOOR: return new THREE.Vector3(0, 1, 0);
        case GRAVITY_SURFACES.CEILING: return new THREE.Vector3(0, -1, 0);
        case GRAVITY_SURFACES.LEFT_WALL: return new THREE.Vector3(1, 0, 0);
        case GRAVITY_SURFACES.RIGHT_WALL: return new THREE.Vector3(-1, 0, 0);
        default: return new THREE.Vector3(0, 1, 0);
    }
}

function applySurfaceRotation(obj, surface) {
    switch (surface) {
        case GRAVITY_SURFACES.CEILING: obj.rotation.z = Math.PI; break;
        case GRAVITY_SURFACES.LEFT_WALL: obj.rotation.z = -Math.PI / 2; break;
        case GRAVITY_SURFACES.RIGHT_WALL: obj.rotation.z = Math.PI / 2; break;
    }
}

export { getSurfacePosition, getSurfaceNormal, applySurfaceRotation };
