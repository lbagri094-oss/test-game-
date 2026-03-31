// ============================================
// ANTIGRAVITY RUNNER — Main Game Engine
// ============================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CONFIG, GRAVITY_SURFACES, POWERUP_TYPES } from './js/config.js';
import { InputHandler } from './js/input.js';
import { Player } from './js/player.js';
import { ParticleSystem } from './js/particles.js';
import { createTunnelSegment, createObstacle, createCoin, createPowerup, createEnemy, getSurfaceNormal } from './js/world.js';
import { playJump, playGravityShift, playCoin, playHit, playPowerup, playSlide } from './js/audio.js';

// ---- DOM refs ----
const canvas = document.getElementById('gameCanvas');
const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const hud = document.getElementById('hud');
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');
const scoreEl = document.getElementById('score');
const coinsEl = document.getElementById('coins');
const distanceEl = document.getElementById('distance');
const energyBar = document.getElementById('energyBar');
const gravityArrow = document.getElementById('gravityArrow');
const gravityLabel = document.getElementById('gravityLabel');
const finalDist = document.getElementById('finalDistance');
const finalCoins = document.getElementById('finalCoins');
const finalScore = document.getElementById('finalScore');
const bestScoreEl = document.getElementById('bestScore');
const notifEl = document.getElementById('notification');
const powerupDisplay = document.getElementById('powerupDisplay');
const mobileControls = document.getElementById('mobileControls');
const mobileGravity = document.getElementById('mobileGravity');

// ---- Renderer ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

// ---- Scene ----
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x050510, 0.025);
scene.background = new THREE.Color(0x050510);

// ---- Camera ----
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, -1, 8);

// ---- Post-processing ----
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.6, 0.4, 0.85);
composer.addPass(bloomPass);

// ---- Lighting ----
const ambientLight = new THREE.AmbientLight(0x1a1a3a, 0.8);
scene.add(ambientLight);
const dirLight = new THREE.DirectionalLight(0x4488cc, 0.6);
dirLight.position.set(0, 5, 10);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
scene.add(dirLight);
// Moving point light that follows player
const playerLight = new THREE.PointLight(0x00f0ff, 2, 15);
scene.add(playerLight);
const playerLight2 = new THREE.PointLight(0x7b2ff7, 1, 10);
scene.add(playerLight2);

// ---- Resize ----
window.addEventListener('resize', () => {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
});

// ---- Game State ----
let state = 'MENU'; // MENU, PLAYING, DEAD
let score = 0, coins = 0, distance = 0, speed = CONFIG.playerSpeed;
let bestScore = parseInt(localStorage.getItem('ag_best') || '0');
let segments = [], entities = [];
let lastSpawnZ = 0;
let player, input, particles;
let gravitySwitchCount = 0;
let activePowerups = {};
let clock = new THREE.Clock();

// Mobile detection
const isMobile = /Android|iPhone|iPad|iPod|webOS/i.test(navigator.userAgent);
if (isMobile) mobileControls.classList.remove('hidden');

// ---- Init systems ----
input = new InputHandler();
particles = new ParticleSystem(scene);

function createPlayer() {
    if (player) player.dispose();
    player = new Player(scene);
    player.group.position.z = 0;
}

// ---- Level generation ----
function spawnSegment(z) {
    const seg = createTunnelSegment(z);
    scene.add(seg);
    segments.push(seg);
}

function generateWorld(playerZ) {
    // Spawn segments ahead
    while (lastSpawnZ > playerZ - CONFIG.spawnDistance) {
        lastSpawnZ -= CONFIG.segmentLength;
        spawnSegment(lastSpawnZ);
        spawnEntitiesForSegment(lastSpawnZ);
    }
    // Remove old segments
    for (let i = segments.length - 1; i >= 0; i--) {
        if (segments[i].userData.zPos > playerZ + CONFIG.despawnDistance) {
            scene.remove(segments[i]);
            segments[i].traverse(c => { if (c.geometry) c.geometry.dispose(); });
            segments.splice(i, 1);
        }
    }
    // Remove old entities
    for (let i = entities.length - 1; i >= 0; i--) {
        if (entities[i].userData.zPos > playerZ + CONFIG.despawnDistance) {
            scene.remove(entities[i]);
            entities.splice(i, 1);
        }
    }
}

function spawnEntitiesForSegment(z) {
    const diff = Math.min(distance / 500, 1); // difficulty 0→1

    // Coins — every segment, random lanes and surfaces
    const coinSurface = Math.random() < 0.3 + diff * 0.3
        ? Math.floor(Math.random() * 4) : GRAVITY_SURFACES.FLOOR;
    const coinLane = Math.floor(Math.random() * 3);
    for (let i = 0; i < 3; i++) {
        const c = createCoin(coinLane, coinSurface, z - i * 3);
        scene.add(c);
        entities.push(c);
    }

    // Obstacles — increasing with difficulty
    if (Math.random() < 0.35 + diff * 0.25) {
        const types = ['barrier', 'low', 'column'];
        const type = types[Math.floor(Math.random() * types.length)];
        const lane = Math.floor(Math.random() * 3);
        const surface = Math.random() < 0.2 + diff * 0.3
            ? Math.floor(Math.random() * 4) : GRAVITY_SURFACES.FLOOR;
        const obs = createObstacle(type, lane, surface, z - 8);
        scene.add(obs);
        entities.push(obs);

        // Double obstacle at higher difficulty
        if (diff > 0.4 && Math.random() < 0.3) {
            let lane2 = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
            const obs2 = createObstacle(type, lane2, surface, z - 8);
            scene.add(obs2);
            entities.push(obs2);
        }
    }

    // Powerups — rare
    if (Math.random() < 0.08) {
        const types = Object.keys(POWERUP_TYPES);
        const pt = types[Math.floor(Math.random() * types.length)];
        const lane = Math.floor(Math.random() * 3);
        const pu = createPowerup(pt, lane, GRAVITY_SURFACES.FLOOR, z - 12);
        scene.add(pu);
        entities.push(pu);
    }

    // Enemies — at higher difficulty
    if (diff > 0.3 && Math.random() < 0.06 + diff * 0.08) {
        const surface = Math.floor(Math.random() * 4);
        const enemy = createEnemy(z - 15, surface);
        scene.add(enemy);
        entities.push(enemy);
    }
}

// ---- Collision detection ----
function checkCollisions() {
    if (player.dead) return;
    const pBox = player.getBBox();
    const pZ = player.group.position.z;

    for (let i = entities.length - 1; i >= 0; i--) {
        const e = entities[i];
        const ez = e.userData.zPos || e.position.z;
        const dz = Math.abs(ez - pZ);

        if (dz > 5) continue; // skip far entities

        if (e.userData.type === 'coin' && !e.userData.collected) {
            const dist = player.group.position.distanceTo(e.position);
            const magnetRange = player.magnet ? 5 : 1.5;
            if (dist < magnetRange) {
                if (player.magnet && dist > 1.5) {
                    // Pull coin toward player
                    e.position.lerp(player.group.position, 0.15);
                } else {
                    e.userData.collected = true;
                    scene.remove(e);
                    entities.splice(i, 1);
                    coins++;
                    score += 10;
                    playCoin();
                    particles.emit(e.position, 0xffd700, 12, 0.1, 0.6);
                }
            }
        } else if (e.userData.type === 'powerup' && !e.userData.collected) {
            if (player.group.position.distanceTo(e.position) < 2) {
                e.userData.collected = true;
                scene.remove(e);
                entities.splice(i, 1);
                activatePowerup(e.userData.powerupType);
                playPowerup();
                particles.emit(e.position, POWERUP_TYPES[e.userData.powerupType].color, 25, 0.2, 0.8);
            }
        } else if (e.userData.type === 'obstacle') {
            if (e.userData.surface !== player.surface) continue;
            if (dz < 1.2) {
                const sameLane = e.userData.lane === player.lane;
                if (sameLane) {
                    // Check if player is jumping over barrier or sliding under low
                    if (e.userData.obstacleType === 'low' && player.isJumping) continue;
                    if (e.userData.obstacleType === 'barrier' && player.isSliding) continue;
                    if (player.shield) {
                        player.shield = false;
                        scene.remove(e);
                        entities.splice(i, 1);
                        showNotification('SHIELD BROKEN');
                        particles.emit(e.position, 0x00aaff, 30, 0.2, 0.8);
                        continue;
                    }
                    die();
                    return;
                }
            }
        } else if (e.userData.type === 'enemy') {
            if (player.group.position.distanceTo(e.position) < 1.5) {
                if (player.shield) {
                    player.shield = false;
                    scene.remove(e);
                    entities.splice(i, 1);
                    showNotification('SHIELD BROKEN');
                    continue;
                }
                die();
                return;
            }
        }
    }
}

// ---- Powerups ----
function activatePowerup(type) {
    const info = POWERUP_TYPES[type];
    showNotification(info.name + ' ACTIVATED');
    if (activePowerups[type]) clearTimeout(activePowerups[type]);

    switch(type) {
        case 'SHIELD': player.shield = true; break;
        case 'MAGNET': player.magnet = true; break;
        case 'SLOWMO': player.slowmo = true; break;
    }

    activePowerups[type] = setTimeout(() => {
        switch(type) {
            case 'SHIELD': player.shield = false; break;
            case 'MAGNET': player.magnet = false; break;
            case 'SLOWMO': player.slowmo = false; break;
        }
        delete activePowerups[type];
        updatePowerupDisplay();
    }, info.duration);

    updatePowerupDisplay();
}

function updatePowerupDisplay() {
    powerupDisplay.innerHTML = '';
    for (const type in activePowerups) {
        const info = POWERUP_TYPES[type];
        const div = document.createElement('div');
        div.className = 'powerup-icon';
        div.textContent = info.icon;
        powerupDisplay.appendChild(div);
    }
}

// ---- Notifications ----
function showNotification(text) {
    notifEl.textContent = text;
    notifEl.classList.remove('hidden');
    notifEl.style.animation = 'none';
    void notifEl.offsetHeight; // reflow
    notifEl.style.animation = 'notification-anim 1.2s ease forwards';
    setTimeout(() => notifEl.classList.add('hidden'), 1200);
}

// ---- Camera ----
const cameraTargetPos = new THREE.Vector3();
const cameraTargetLookAt = new THREE.Vector3();
let cameraShake = 0;

function updateCamera() {
    const pPos = player.group.position;
    const normal = getSurfaceNormal(player.surface);

    // Camera behind and above player relative to current gravity surface
    cameraTargetPos.copy(pPos);
    cameraTargetPos.addScaledVector(normal, CONFIG.cameraHeight);
    cameraTargetPos.z += CONFIG.cameraDistance;

    camera.position.lerp(cameraTargetPos, CONFIG.cameraLerp);

    cameraTargetLookAt.copy(pPos);
    cameraTargetLookAt.z -= 10;

    const currentLA = new THREE.Vector3();
    camera.getWorldDirection(currentLA);
    camera.lookAt(cameraTargetLookAt);

    // Camera up vector follows gravity
    const upVec = normal.clone();
    camera.up.lerp(upVec, 0.05);

    // Camera shake
    if (cameraShake > 0) {
        camera.position.x += (Math.random() - 0.5) * cameraShake * 0.1;
        camera.position.y += (Math.random() - 0.5) * cameraShake * 0.1;
        cameraShake *= 0.92;
        if (cameraShake < 0.01) cameraShake = 0;
    }
}

// ---- HUD ----
function updateHUD() {
    scoreEl.textContent = Math.floor(score);
    coinsEl.textContent = coins;
    distanceEl.textContent = Math.floor(distance);
    energyBar.style.width = player.gravityEnergy + '%';

    const surfaceName = player.getSurfaceName();
    gravityLabel.textContent = surfaceName;
    gravityArrow.className = 'gravity-arrow';
    if (surfaceName === 'CEILING') gravityArrow.classList.add('ceiling');
    else if (surfaceName === 'LEFT WALL') gravityArrow.classList.add('left-wall');
    else if (surfaceName === 'RIGHT WALL') gravityArrow.classList.add('right-wall');
}

// ---- Die ----
function die() {
    player.dead = true;
    state = 'DEAD';
    playHit();
    cameraShake = 3;
    particles.emit(player.group.position, 0xff006e, 40, 0.3, 1.2);

    score += gravitySwitchCount * 5; // bonus for gravity switches
    if (score > bestScore) {
        bestScore = Math.floor(score);
        localStorage.setItem('ag_best', bestScore.toString());
    }

    setTimeout(() => {
        finalDist.textContent = Math.floor(distance);
        finalCoins.textContent = coins;
        finalScore.textContent = Math.floor(score);
        bestScoreEl.textContent = bestScore;
        hud.classList.add('hidden');
        gameOverScreen.classList.add('active');
    }, 800);
}

// ---- Reset ----
function resetGame() {
    // Clear world
    for (const s of segments) { scene.remove(s); s.traverse(c => { if (c.geometry) c.geometry.dispose(); }); }
    for (const e of entities) { scene.remove(e); }
    segments.length = 0;
    entities.length = 0;
    particles.clear();

    for (const t in activePowerups) clearTimeout(activePowerups[t]);
    activePowerups = {};
    updatePowerupDisplay();

    score = 0; coins = 0; distance = 0;
    speed = CONFIG.playerSpeed;
    lastSpawnZ = CONFIG.segmentLength;
    gravitySwitchCount = 0;

    createPlayer();
    generateWorld(0);
}

// ---- Enemy AI update ----
function updateEnemies(dt) {
    for (const e of entities) {
        if (e.userData.type !== 'enemy') continue;
        // Move toward player Z
        const dz = player.group.position.z - e.position.z;
        if (dz < 0) {
            e.position.z += dz * 0.01;
        }
        // Rotate menacingly
        e.rotation.y += dt * 3;
        e.rotation.z = Math.sin(Date.now() * 0.003) * 0.2;
    }
}

// ---- Animate coins and powerups ----
function animateEntities(dt) {
    const t = Date.now() * 0.001;
    for (const e of entities) {
        if (e.userData.type === 'coin' && !e.userData.collected) {
            e.rotation.x = t * 3;
            e.rotation.y = t * 2;
        } else if (e.userData.type === 'powerup' && !e.userData.collected) {
            e.rotation.y = t * 2;
            e.position.y += Math.sin(t * 4) * 0.002;
        }
    }
}

// ---- Main game loop ----
function gameLoop() {
    requestAnimationFrame(gameLoop);
    const dt = Math.min(clock.getDelta(), 0.05);

    if (state === 'PLAYING') {
        // Process input
        const actions = input.poll();
        for (const a of actions) {
            switch (a) {
                case 'LEFT': player.moveLeft(); break;
                case 'RIGHT': player.moveRight(); break;
                case 'JUMP': if (player.jump()) playJump(); break;
                case 'SLIDE': if (player.slide()) playSlide(); break;
                case 'GRAVITY':
                    if (player.switchGravity()) {
                        playGravityShift();
                        gravitySwitchCount++;
                        cameraShake = 1.5;
                        particles.emit(player.group.position, 0x00f0ff, 30, 0.25, 0.8);
                        showNotification(player.getSurfaceName());
                    }
                    break;
            }
        }

        // Speed increases over time
        const speedMul = player.slowmo ? 0.5 : 1;
        speed = Math.min(CONFIG.maxSpeed, speed + CONFIG.speedIncrement * dt * 60);
        const effectiveSpeed = speed * speedMul;

        // Move player forward (negative Z)
        player.group.position.z -= effectiveSpeed;
        distance += effectiveSpeed * 0.5;
        score += effectiveSpeed * 0.1;

        // Update systems
        player.update(dt, effectiveSpeed);
        generateWorld(player.group.position.z);
        checkCollisions();
        updateEnemies(dt);
        animateEntities(dt);
        particles.update(dt);

        // Trail particles
        if (Math.random() < 0.3) {
            const trailPos = player.group.position.clone();
            trailPos.z += 0.5;
            particles.emitTrail(trailPos, 0x00f0ff);
        }

        // Update lights
        playerLight.position.copy(player.group.position);
        playerLight.position.z += 2;
        playerLight2.position.copy(player.group.position);
        playerLight2.position.z -= 3;
        playerLight2.position.y += 2;

        // Move directional light with player
        dirLight.position.z = player.group.position.z + 10;
        dirLight.target.position.z = player.group.position.z;

        updateCamera();
        updateHUD();
    } else if (state === 'MENU') {
        // Gentle camera rotation on menu
        camera.position.x = Math.sin(Date.now() * 0.0005) * 2;
        camera.position.y = Math.cos(Date.now() * 0.0003) * 1;
        camera.lookAt(0, 0, -10);
    }

    composer.render();
}

// ---- Mobile gravity button ----
mobileGravity.addEventListener('click', () => {
    if (state === 'PLAYING') {
        input.actions.push('GRAVITY');
    }
});

// ---- Start / Restart ----
function startGame() {
    startScreen.classList.remove('active');
    gameOverScreen.classList.remove('active');
    hud.classList.remove('hidden');
    resetGame();
    input.attach();
    state = 'PLAYING';
}

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

// ---- Keyboard shortcut to start ----
window.addEventListener('keydown', (e) => {
    if (state === 'MENU' && e.code === 'Space') { e.preventDefault(); startGame(); }
    if (state === 'DEAD' && e.code === 'Space') { e.preventDefault(); startGame(); }
});

// ---- Spawn initial menu scene ----
for (let z = 20; z > -100; z -= CONFIG.segmentLength) {
    spawnSegment(z);
}

// ---- Start render ----
clock.start();
gameLoop();

console.log('%c ANTIGRAVITY RUNNER ', 'background:#0a0a20;color:#00f0ff;font-size:20px;font-family:monospace;padding:10px;');
