// ============================================
// PARTICLES — Gravity switch, coin collect, trail effects
// ============================================
import * as THREE from 'three';

export class ParticleSystem {
    constructor(scene) {
        this.scene = scene;
        this.particles = [];
    }

    emit(position, color, count = 20, speed = 0.15, life = 1.0) {
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 });
        const geo = new THREE.SphereGeometry(0.06, 4, 4);
        for (let i = 0; i < count; i++) {
            const mesh = new THREE.Mesh(geo, mat.clone());
            mesh.position.copy(position);
            this.scene.add(mesh);
            this.particles.push({
                mesh,
                velocity: new THREE.Vector3(
                    (Math.random() - 0.5) * speed * 2,
                    (Math.random() - 0.5) * speed * 2,
                    (Math.random() - 0.5) * speed * 2,
                ),
                life,
                maxLife: life,
            });
        }
    }

    emitTrail(position, color) {
        this.emit(position, color, 2, 0.03, 0.4);
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                this.scene.remove(p.mesh);
                p.mesh.geometry.dispose();
                p.mesh.material.dispose();
                this.particles.splice(i, 1);
                continue;
            }
            p.mesh.position.add(p.velocity);
            p.mesh.material.opacity = (p.life / p.maxLife) * 0.8;
            const s = (p.life / p.maxLife) * 1.5;
            p.mesh.scale.setScalar(s);
        }
    }

    clear() {
        for (const p of this.particles) {
            this.scene.remove(p.mesh);
            p.mesh.geometry.dispose();
            p.mesh.material.dispose();
        }
        this.particles.length = 0;
    }
}
