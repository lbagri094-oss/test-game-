// ============================================
// CONSTANTS & CONFIG
// ============================================

export const GRAVITY_SURFACES = { FLOOR: 0, CEILING: 1, LEFT_WALL: 2, RIGHT_WALL: 3 };

export const CONFIG = {
    tunnelWidth: 10,
    tunnelHeight: 10,
    segmentLength: 20,
    numLanes: 3,
    laneWidth: 2.8,
    playerSpeed: 0.45,
    maxSpeed: 1.2,
    speedIncrement: 0.0003,
    jumpForce: 0.32,
    gravity: 0.018,
    slideTime: 600,
    gravitySwitchCooldown: 800,
    gravityEnergyCost: 20,
    gravityEnergyRegen: 0.08,
    spawnDistance: 120,
    despawnDistance: 30,
    cameraDistance: 8,
    cameraHeight: 3.5,
    cameraLerp: 0.06,
    playerHeight: 1.8,
    playerWidth: 0.6,
};

export const POWERUP_TYPES = {
    SHIELD: { name: 'SHIELD', icon: '🛡', color: 0x00aaff, duration: 8000 },
    MAGNET: { name: 'MAGNET', icon: '🧲', color: 0xff6600, duration: 7000 },
    SLOWMO: { name: 'SLOW-MO', icon: '⏳', color: 0xaa00ff, duration: 5000 },
};
