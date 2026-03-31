// ============================================
// PLAYER — Character mesh, physics, animations
// ============================================
import * as THREE from 'three';
import { CONFIG, GRAVITY_SURFACES } from './config.js';
import { getSurfaceNormal } from './world.js';

export class Player {
    constructor(scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.lane = 1; // 0, 1, 2
        this.targetLane = 1;
        this.surface = GRAVITY_SURFACES.FLOOR;
        this.targetSurface = GRAVITY_SURFACES.FLOOR;
        this.velocityY = 0;
        this.isJumping = false;
        this.isSliding = false;
        this.slideTimer = 0;
        this.isGrounded = true;
        this.gravityEnergy = 100;
        this.gravityCooldown = 0;
        this.isTransitioning = false;
        this.transitionProgress = 0;
        this.shield = false;
        this.magnet = false;
        this.slowmo = false;
        this.dead = false;
        this.runCycle = 0;

        this._buildMesh();
        this._updatePosition();
        scene.add(this.group);
    }

    _buildMesh() {
        // Humanoid character made of geometries
        const bodyMat = new THREE.MeshStandardMaterial({
            color: 0x1a2a4a, emissive: 0x00f0ff, emissiveIntensity: 0.15,
            roughness: 0.4, metalness: 0.6,
        });
        const accentMat = new THREE.MeshStandardMaterial({
            color: 0x00f0ff, emissive: 0x00f0ff, emissiveIntensity: 0.8,
            roughness: 0.2, metalness: 0.8,
        });
        const visorMat = new THREE.MeshStandardMaterial({
            color: 0x00ccff, emissive: 0x00eeff, emissiveIntensity: 1.0,
            roughness: 0.1, metalness: 1.0, transparent: true, opacity: 0.9,
        });

        this.bodyGroup = new THREE.Group();

        // Torso
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.4), bodyMat);
        torso.position.y = 0.85;
        torso.castShadow = true;
        this.bodyGroup.add(torso);

        // Head
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.4), bodyMat);
        head.position.y = 1.55;
        head.castShadow = true;
        this.bodyGroup.add(head);

        // Visor
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.1), visorMat);
        visor.position.set(0, 1.55, -0.2);
        this.bodyGroup.add(visor);

        // Energy lines on torso
        const line1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.42), accentMat);
        line1.position.set(0.15, 0.85, 0);
        this.bodyGroup.add(line1);
        const line2 = line1.clone(); line2.position.x = -0.15;
        this.bodyGroup.add(line2);

        // Legs
        this.leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.6, 0.25), bodyMat);
        this.leftLeg.position.set(-0.18, 0.3, 0);
        this.leftLeg.castShadow = true;
        this.bodyGroup.add(this.leftLeg);

        this.rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.6, 0.25), bodyMat);
        this.rightLeg.position.set(0.18, 0.3, 0);
        this.rightLeg.castShadow = true;
        this.bodyGroup.add(this.rightLeg);

        // Arms
        this.leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.2), bodyMat);
        this.leftArm.position.set(-0.52, 0.9, 0);
        this.leftArm.castShadow = true;
        this.bodyGroup.add(this.leftArm);

        this.rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.2), bodyMat);
        this.rightArm.position.set(0.52, 0.9, 0);
        this.rightArm.castShadow = true;
        this.bodyGroup.add(this.rightArm);

        // Magnetic boots glow
        const bootMat = new THREE.MeshStandardMaterial({
            color: 0x00f0ff, emissive: 0x00f0ff, emissiveIntensity: 0.6,
            roughness: 0.2, metalness: 0.9,
        });
        const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.3), bootMat);
        bootL.position.set(-0.18, 0.02, 0);
        this.bodyGroup.add(bootL);
        const bootR = bootL.clone(); bootR.position.x = 0.18;
        this.bodyGroup.add(bootR);

        // Shield sphere (hidden by default)
        this.shieldMesh = new THREE.Mesh(
            new THREE.SphereGeometry(1.3, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0x00aaff, transparent: true, opacity: 0, wireframe: true })
        );
        this.shieldMesh.position.y = 0.9;
        this.bodyGroup.add(this.shieldMesh);

        this.group.add(this.bodyGroup);
    }

    _updatePosition() {
        const hw = CONFIG.tunnelWidth / 2;
        const hh = CONFIG.tunnelHeight / 2;
        const laneX = (this.lane - 1) * CONFIG.laneWidth;
        const targetLaneX = (this.targetLane - 1) * CONFIG.laneWidth;

        switch (this.surface) {
            case GRAVITY_SURFACES.FLOOR:
                this.group.position.x = THREE.MathUtils.lerp(this.group.position.x, targetLaneX, 0.15);
                this.group.position.y = -hh + (this.isSliding ? 0 : 0);
                break;
            case GRAVITY_SURFACES.CEILING:
                this.group.position.x = THREE.MathUtils.lerp(this.group.position.x, targetLaneX, 0.15);
                this.group.position.y = hh;
                break;
            case GRAVITY_SURFACES.LEFT_WALL:
                this.group.position.x = -hw;
                this.group.position.y = THREE.MathUtils.lerp(this.group.position.y, targetLaneX, 0.15);
                break;
            case GRAVITY_SURFACES.RIGHT_WALL:
                this.group.position.x = hw;
                this.group.position.y = THREE.MathUtils.lerp(this.group.position.y, targetLaneX, 0.15);
                break;
        }
    }

    getTargetRotation() {
        switch (this.surface) {
            case GRAVITY_SURFACES.FLOOR: return 0;
            case GRAVITY_SURFACES.CEILING: return Math.PI;
            case GRAVITY_SURFACES.LEFT_WALL: return -Math.PI / 2;
            case GRAVITY_SURFACES.RIGHT_WALL: return Math.PI / 2;
        }
        return 0;
    }

    update(dt, speed) {
        // Lane position lerp
        this._updatePosition();

        // Jump physics
        if (this.isJumping) {
            this.velocityY -= CONFIG.gravity * (this.slowmo ? 0.5 : 1);
            const normal = getSurfaceNormal(this.surface);
            this.group.position.addScaledVector(normal, this.velocityY);

            // Check if landed
            const hw = CONFIG.tunnelWidth / 2;
            const hh = CONFIG.tunnelHeight / 2;
            let landed = false;
            switch (this.surface) {
                case GRAVITY_SURFACES.FLOOR:
                    if (this.group.position.y <= -hh) { this.group.position.y = -hh; landed = true; }
                    break;
                case GRAVITY_SURFACES.CEILING:
                    if (this.group.position.y >= hh) { this.group.position.y = hh; landed = true; }
                    break;
                case GRAVITY_SURFACES.LEFT_WALL:
                    if (this.group.position.x <= -hw) { this.group.position.x = -hw; landed = true; }
                    break;
                case GRAVITY_SURFACES.RIGHT_WALL:
                    if (this.group.position.x >= hw) { this.group.position.x = hw; landed = true; }
                    break;
            }
            if (landed) {
                this.isJumping = false;
                this.velocityY = 0;
                this.isGrounded = true;
            }
        }

        // Slide timer
        if (this.isSliding) {
            this.slideTimer -= dt * 1000;
            if (this.slideTimer <= 0) {
                this.isSliding = false;
                this.bodyGroup.scale.y = 1;
                this.bodyGroup.position.y = 0;
            }
        }

        // Gravity transition
        const targetRot = this.getTargetRotation();
        this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, targetRot, 0.08);

        // Energy regen
        if (this.gravityEnergy < 100) {
            this.gravityEnergy = Math.min(100, this.gravityEnergy + CONFIG.gravityEnergyRegen);
        }

        // Cooldown
        if (this.gravityCooldown > 0) {
            this.gravityCooldown -= dt * 1000;
        }

        // Run animation
        this.runCycle += dt * speed * 8;
        const legSwing = Math.sin(this.runCycle) * 0.35;
        const armSwing = Math.sin(this.runCycle) * 0.3;
        if (!this.isSliding && this.isGrounded) {
            this.leftLeg.rotation.x = legSwing;
            this.rightLeg.rotation.x = -legSwing;
            this.leftArm.rotation.x = -armSwing;
            this.rightArm.rotation.x = armSwing;
        } else if (this.isJumping) {
            this.leftLeg.rotation.x = 0.3;
            this.rightLeg.rotation.x = 0.3;
            this.leftArm.rotation.x = -0.5;
            this.rightArm.rotation.x = -0.5;
        }

        // Shield visual
        this.shieldMesh.material.opacity = this.shield ? 0.2 + Math.sin(Date.now() * 0.005) * 0.1 : 0;
        this.shieldMesh.rotation.y += dt * 2;
        this.shieldMesh.rotation.x += dt * 1.5;
    }

    jump() {
        if (!this.isGrounded || this.isSliding) return false;
        this.isJumping = true;
        this.isGrounded = false;
        this.velocityY = CONFIG.jumpForce;
        return true;
    }

    slide() {
        if (!this.isGrounded || this.isJumping) return false;
        this.isSliding = true;
        this.slideTimer = CONFIG.slideTime;
        this.bodyGroup.scale.y = 0.45;
        this.bodyGroup.position.y = -0.5;
        return true;
    }

    moveLeft() {
        if (this.targetLane > 0) { this.targetLane--; this.lane = this.targetLane; }
    }

    moveRight() {
        if (this.targetLane < 2) { this.targetLane++; this.lane = this.targetLane; }
    }

    switchGravity() {
        if (this.gravityCooldown > 0 || this.gravityEnergy < CONFIG.gravityEnergyCost) return false;
        this.gravityEnergy -= CONFIG.gravityEnergyCost;
        this.gravityCooldown = CONFIG.gravitySwitchCooldown;

        // Cycle through surfaces
        const surfaces = [GRAVITY_SURFACES.FLOOR, GRAVITY_SURFACES.CEILING, GRAVITY_SURFACES.LEFT_WALL, GRAVITY_SURFACES.RIGHT_WALL];
        const idx = surfaces.indexOf(this.surface);
        this.surface = surfaces[(idx + 1) % surfaces.length];
        this.isJumping = false;
        this.isGrounded = true;
        this.velocityY = 0;
        return true;
    }

    getBBox() {
        const w = CONFIG.playerWidth;
        const h = this.isSliding ? CONFIG.playerHeight * 0.45 : CONFIG.playerHeight;
        const pos = this.group.position.clone();
        // Adjust center based on surface
        const normal = getSurfaceNormal(this.surface);
        pos.addScaledVector(normal, h / 2);
        return new THREE.Box3(
            new THREE.Vector3(pos.x - w/2, pos.y - h/2, pos.z - w/2),
            new THREE.Vector3(pos.x + w/2, pos.y + h/2, pos.z + w/2)
        );
    }

    getSurfaceName() {
        switch(this.surface) {
            case GRAVITY_SURFACES.FLOOR: return 'FLOOR';
            case GRAVITY_SURFACES.CEILING: return 'CEILING';
            case GRAVITY_SURFACES.LEFT_WALL: return 'LEFT WALL';
            case GRAVITY_SURFACES.RIGHT_WALL: return 'RIGHT WALL';
        }
        return 'FLOOR';
    }

    reset() {
        this.lane = 1;
        this.targetLane = 1;
        this.surface = GRAVITY_SURFACES.FLOOR;
        this.velocityY = 0;
        this.isJumping = false;
        this.isSliding = false;
        this.isGrounded = true;
        this.gravityEnergy = 100;
        this.gravityCooldown = 0;
        this.shield = false;
        this.magnet = false;
        this.slowmo = false;
        this.dead = false;
        this.runCycle = 0;
        this.bodyGroup.scale.y = 1;
        this.bodyGroup.position.y = 0;
        this.group.rotation.set(0, 0, 0);
        this.group.position.set(0, -CONFIG.tunnelHeight / 2, 0);
    }

    dispose() {
        this.scene.remove(this.group);
    }
}
