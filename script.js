/**
 * Neon Strike - Retro FPS Game Engine
 * A pure vanilla JavaScript implementation of a retro pseudo-3D raycaster.
 * Uses procedural canvases for assets and Web Audio API for audio synthesis.
 */

// =============================================================================
// 1. GAME MAP & CONSTANTS
// =============================================================================

const SCREEN_WIDTH = 640;
const SCREEN_HEIGHT = 360;
const FOV_FACTOR = 0.66; // Field of View factor (approx 66 degrees FOV)
const FOG_DISTANCE = 16.0; // Distance at which textures fade to absolute darkness

// Level grid layout: 24 x 24.
// 0 = Empty floor
// 1 = Blue neon grid panel
// 2 = Orange glowing circuit board panel
// 3 = Red warning hazard stripe panel
// 4 = Purple generator energy panel
const MAP_WIDTH = 24;
const MAP_HEIGHT = 24;
const MAP = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,1,1,0,1,1,0,1,1,0,0,2,0,0,3,3,3,0,4,4,4,0,1],
    [1,0,1,0,0,0,1,0,1,0,0,0,0,0,0,3,0,3,0,4,0,4,0,1],
    [1,0,1,0,1,0,1,0,1,0,1,1,1,1,0,3,0,0,0,4,0,0,0,1],
    [1,0,0,0,1,0,0,0,0,0,0,0,0,1,0,3,3,3,0,4,4,4,0,1],
    [1,0,1,1,1,1,1,0,1,1,1,0,0,1,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,1,0,0,0,0,1,1,1,1,1,0,1,1,1,1,1],
    [1,1,1,0,1,1,1,1,1,0,1,1,0,0,0,0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0,0,1,1,0,1,1,1,1,1,1,1,1,1,0,1],
    [1,0,2,2,2,2,2,0,2,0,1,1,0,1,0,0,0,0,0,0,0,1,0,1],
    [1,0,2,0,0,0,2,0,2,0,0,0,0,1,0,2,2,0,2,2,0,1,0,1],
    [1,0,2,0,2,0,2,0,2,2,2,2,0,1,0,2,0,0,0,2,0,1,0,1],
    [1,0,2,0,2,0,0,0,0,0,0,2,0,0,0,2,0,0,0,2,0,0,0,1],
    [1,0,2,2,2,2,2,0,2,2,0,2,0,1,0,2,2,2,2,2,0,1,0,1],
    [1,0,0,0,0,0,0,0,2,2,0,0,0,1,0,0,0,0,0,0,0,1,0,1],
    [1,1,1,1,1,1,0,1,1,1,1,1,1,1,1,1,1,0,1,1,1,1,0,1],
    [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,1,0,0,0,0,1],
    [1,0,3,3,3,3,3,3,3,3,3,0,3,3,3,0,1,0,1,0,3,3,0,1],
    [1,0,3,0,0,0,0,0,0,0,3,0,3,0,0,0,1,0,1,0,0,3,0,1],
    [1,0,3,0,4,4,4,4,4,0,3,0,3,0,4,1,1,0,1,1,0,3,0,1],
    [1,0,3,0,0,0,0,0,4,0,0,0,3,0,4,0,0,0,0,0,0,3,0,1],
    [1,0,3,3,3,3,3,0,4,3,3,3,3,0,4,4,4,4,4,4,4,3,0,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
];

// Spawning points coordinates in safe locations
const SPAWN_POINTS = [
    {x: 6.5, y: 1.5},
    {x: 17.5, y: 1.5},
    {x: 22.5, y: 8.5},
    {x: 14.5, y: 13.5},
    {x: 10.5, y: 21.5},
    {x: 1.5, y: 17.5}
];

// Procedural offscreen canvas caches
const textureCanvases = [];
const spriteCanvases = {
    chaser: [],
    spitter: [],
    projectile: null,
    explosion: []
};

// =============================================================================
// 2. AUDIO MANAGER (Procedural Synths via Web Audio API)
// =============================================================================

class AudioManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
    }

    init() {
        if (this.ctx) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.setValueAtTime(0.3, this.ctx.currentTime);
            this.masterGain.connect(this.ctx.destination);
        } catch (e) {
            console.error("Web Audio API not supported", e);
        }
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    playShoot() {
        this.init();
        this.resume();
        if (!this.ctx) return;

        let now = this.ctx.currentTime;
        
        // Pitch sweep oscillator
        let osc = this.ctx.createOscillator();
        let oscGain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(800, now);
        osc.frequency.exponentialRampToValueAtTime(100, now + 0.12);
        
        oscGain.gain.setValueAtTime(0.5, now);
        oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
        
        // Create noise buffer for high-frequency explosion texture
        let bufferSize = this.ctx.sampleRate * 0.12;
        let buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        let data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        let noise = this.ctx.createBufferSource();
        noise.buffer = buffer;
        
        let noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value = 1200;
        
        let noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0.3, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

        // Connections
        osc.connect(oscGain);
        oscGain.connect(this.masterGain);
        
        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.masterGain);
        
        osc.start(now);
        osc.stop(now + 0.12);
        noise.start(now);
        noise.stop(now + 0.12);
    }

    playReload() {
        this.init();
        this.resume();
        if (!this.ctx) return;

        let now = this.ctx.currentTime;
        // Mechanical click 1
        this.playTone(now, 600, 1000, 0.08, 'triangle', 0.1);
        // Core chamber slide (middle)
        this.playTone(now + 0.3, 300, 500, 0.15, 'sawtooth', 0.05);
        // Lock click (end)
        this.playTone(now + 0.7, 800, 1200, 0.1, 'triangle', 0.12);
    }

    playHurt() {
        this.init();
        this.resume();
        if (!this.ctx) return;

        let now = this.ctx.currentTime;
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        let filter = this.ctx.createBiquadFilter();
        
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.linearRampToValueAtTime(50, now + 0.25);
        
        filter.type = 'lowpass';
        filter.frequency.value = 300;
        
        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        
        osc.start(now);
        osc.stop(now + 0.25);
    }

    playEnemyHit() {
        this.init();
        this.resume();
        if (!this.ctx) return;
        this.playTone(this.ctx.currentTime, 1100, 900, 0.06, 'sine', 0.15);
    }

    playEnemyDeath() {
        this.init();
        this.resume();
        if (!this.ctx) return;

        let now = this.ctx.currentTime;
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        let filter = this.ctx.createBiquadFilter();
        
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(20, now + 0.45);
        
        filter.type = 'lowpass';
        filter.frequency.value = 450;
        
        gain.gain.setValueAtTime(0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        
        osc.start(now);
        osc.stop(now + 0.45);
    }

    playDryFire() {
        this.init();
        this.resume();
        if (!this.ctx) return;
        this.playTone(this.ctx.currentTime, 1200, 1000, 0.04, 'sine', 0.1);
    }

    playWaveStart() {
        this.init();
        this.resume();
        if (!this.ctx) return;

        let now = this.ctx.currentTime;
        let osc1 = this.ctx.createOscillator();
        let osc2 = this.ctx.createOscillator();
        let filter = this.ctx.createBiquadFilter();
        let gain = this.ctx.createGain();
        
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(100, now);
        osc1.frequency.exponentialRampToValueAtTime(400, now + 0.8);
        
        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(103, now);
        osc2.frequency.exponentialRampToValueAtTime(404, now + 0.8);
        
        filter.type = 'lowpass';
        filter.Q.value = 8;
        filter.frequency.setValueAtTime(200, now);
        filter.frequency.exponentialRampToValueAtTime(1200, now + 0.8);
        
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.9);
        
        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.9);
        osc2.stop(now + 0.9);
    }

    playTone(time, startFreq, endFreq, duration, type, volume) {
        let osc = this.ctx.createOscillator();
        let oscGain = this.ctx.createGain();
        
        osc.type = type;
        osc.frequency.setValueAtTime(startFreq, time);
        if (endFreq !== startFreq) {
            osc.frequency.exponentialRampToValueAtTime(endFreq, time + duration);
        }
        
        oscGain.gain.setValueAtTime(volume, time);
        oscGain.gain.exponentialRampToValueAtTime(0.01, time + duration);
        
        osc.connect(oscGain);
        oscGain.connect(this.masterGain);
        
        osc.start(time);
        osc.stop(time + duration);
    }
}

const audio = new AudioManager();

// =============================================================================
// 3. INPUT CONTROLLER
// =============================================================================

class InputController {
    constructor() {
        this.keys = {};
        this.mouseDeltaX = 0;
        this.pointerLocked = false;
        
        // Listeners for keyboard
        window.addEventListener('keydown', (e) => {
            let key = e.key.toLowerCase();
            this.keys[key] = true;
            
            // Reload trigger
            if (key === 'r') {
                player.reload();
            }
        });
        
        window.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });

        // Pointer Lock state updates
        document.addEventListener('pointerlockchange', () => {
            if (document.pointerLockElement === canvas) {
                this.pointerLocked = true;
                resumeGame();
            } else {
                this.pointerLocked = false;
                pauseGame();
            }
        });
    }

    setupMouseLook() {
        canvas.addEventListener('click', () => {
            if (gameState === 'playing' && !this.pointerLocked) {
                canvas.requestPointerLock();
            }
        });

        window.addEventListener('mousemove', (e) => {
            if (this.pointerLocked && gameState === 'playing') {
                // Accumulate mouse movement
                this.mouseDeltaX += e.movementX;
            }
        });
    }

    clearMouse() {
        this.mouseDeltaX = 0;
    }
}

const input = new InputController();

// =============================================================================
// 4. PLAYER STATE CLASS
// =============================================================================

class Player {
    constructor() {
        // Spatial vectors
        this.x = 12.5;
        this.y = 13.5;
        this.angle = 0; // facing direction angle
        
        this.dirX = 1.0;
        this.dirY = 0.0;
        this.planeX = 0.0;
        this.planeY = FOV_FACTOR;

        // Health & Shields
        this.maxHealth = 100;
        this.health = 100;
        this.maxShield = 100;
        this.shield = 100;
        
        // Weapons state
        this.weaponName = "PLASMA INDUCTOR";
        this.ammoClip = 15;
        this.clipSize = 15;
        this.ammoReserve = 45;
        this.maxReserve = 90;
        
        this.reloading = false;
        this.reloadTimer = 0;
        this.reloadDuration = 70; // ticks
        
        this.shooting = false;
        this.shootTimer = 0;
        this.shootCooldown = 12; // ticks between shots

        // Movement bobbing & Shake values
        this.bobTime = 0;
        this.bobX = 0;
        this.bobY = 0;
        this.shakeX = 0;
        this.shakeY = 0;
        this.shakeTime = 0;
        this.shakeMagnitude = 0;

        this.lastHitTime = 0;
    }

    reset() {
        this.x = 12.5;
        this.y = 13.5;
        this.angle = 0;
        this.updateVectors();
        
        this.health = 100;
        this.shield = 100;
        this.ammoClip = this.clipSize;
        this.ammoReserve = 45;
        
        this.reloading = false;
        this.shooting = false;
        this.bobTime = 0;
        this.bobX = 0;
        this.bobY = 0;
        this.shakeTime = 0;
        this.shakeMagnitude = 0;
        this.lastHitTime = 0;

        updateHUD();
    }

    updateVectors() {
        this.dirX = Math.cos(this.angle);
        this.dirY = Math.sin(this.angle);
        // Plane is perpendicular to direction
        this.planeX = -Math.sin(this.angle) * FOV_FACTOR;
        this.planeY = Math.cos(this.angle) * FOV_FACTOR;
    }

    update(dt) {
        // Handle camera looking
        if (input.mouseDeltaX !== 0) {
            let sensitivity = 0.0025;
            this.angle += input.mouseDeltaX * sensitivity;
            this.updateVectors();
            input.clearMouse();
        }

        // Handle keyboard movement
        let moveSpeed = 0.065;
        let dx = 0;
        let dy = 0;
        let isMoving = false;

        if (input.keys['w']) {
            dx += this.dirX;
            dy += this.dirY;
            isMoving = true;
        }
        if (input.keys['s']) {
            dx -= this.dirX;
            dy -= this.dirY;
            isMoving = true;
        }
        if (input.keys['a']) {
            dx -= this.planeX;
            dy -= this.planeY;
            isMoving = true;
        }
        if (input.keys['d']) {
            dx += this.planeX;
            dy += this.planeY;
            isMoving = true;
        }

        // Normalize movement vector if strafing diagonally
        if (isMoving) {
            let len = Math.hypot(dx, dy);
            dx = (dx / len) * moveSpeed;
            dy = (dy / len) * moveSpeed;
            
            // Wall sliding collisions
            let newX = this.x + dx * dt;
            let newY = this.y + dy * dt;
            
            let radius = 0.28;
            if (!checkWallCollision(newX, this.y, radius)) {
                this.x = newX;
            }
            if (!checkWallCollision(this.x, newY, radius)) {
                this.y = newY;
            }

            // Bobbing movement
            this.bobTime += 0.15 * dt;
            this.bobX = Math.sin(this.bobTime * 0.5) * 12;
            this.bobY = Math.abs(Math.cos(this.bobTime)) * 8;
        } else {
            // Smoothly ease gun bob back to zero
            this.bobX *= Math.pow(0.85, dt);
            this.bobY *= Math.pow(0.85, dt);
        }

        // Shield regeneration logic
        if (Date.now() - this.lastHitTime > 4000) {
            if (this.shield < this.maxShield) {
                this.shield += 0.25 * dt;
                if (this.shield > this.maxShield) this.shield = this.maxShield;
                updateHUD();
            }
        }

        // Trigger Weapon states
        if (this.reloading) {
            this.reloadTimer += dt;
            if (this.reloadTimer >= this.reloadDuration) {
                this.reloading = false;
                let needed = this.clipSize - this.ammoClip;
                let transfer = Math.min(needed, this.ammoReserve);
                this.ammoClip += transfer;
                this.ammoReserve -= transfer;
                updateHUD();
            }
        }

        if (this.shooting) {
            this.shootTimer += dt;
            if (this.shootTimer >= this.shootCooldown) {
                this.shooting = false;
            }
        }

        // Click to shoot
        if (input.keys['left_click'] || input.keys['mouse0']) {
            this.shoot();
        }

        // Screen Shake decay
        if (this.shakeTime > 0) {
            this.shakeTime -= dt;
            this.shakeX = (Math.random() - 0.5) * this.shakeMagnitude;
            this.shakeY = (Math.random() - 0.5) * this.shakeMagnitude;
            if (this.shakeTime <= 0) {
                this.shakeX = 0;
                this.shakeY = 0;
            }
        }
    }

    shoot() {
        if (this.shooting || this.reloading) return;

        if (this.ammoClip <= 0) {
            audio.playDryFire();
            this.reload();
            return;
        }

        // Perform gunshot
        this.ammoClip--;
        this.shooting = true;
        this.shootTimer = 0;
        
        audio.playShoot();
        triggerFlash('shoot-vignette');
        this.shake(3.5, 6);
        updateHUD();

        // Raycast hitscan check for enemies
        let hitEnemy = null;
        let closestDist = Infinity;

        // Cast a single look ray
        let wallDist = castRayForDistance(this.x, this.y, this.dirX, this.dirY);

        for (let enemy of enemies) {
            if (enemy.state === 'dead' || enemy.state === 'dying') continue;
            
            // Bounding radius collision with ray
            let dx = enemy.x - this.x;
            let dy = enemy.y - this.y;
            let proj = dx * this.dirX + dy * this.dirY;
            
            if (proj < 0) continue; // Behind player
            
            let cx = this.x + this.dirX * proj;
            let cy = this.y + this.dirY * proj;
            
            let perpDist = Math.hypot(enemy.x - cx, enemy.y - cy);
            let enemyDist = Math.hypot(dx, dy);

            // Enemy width collision radius (approx 0.35 tiles)
            if (perpDist < 0.38) {
                if (enemyDist < wallDist && enemyDist < closestDist) {
                    hitEnemy = enemy;
                    closestDist = enemyDist;
                }
            }
        }

        if (hitEnemy) {
            // Enemy hit!
            let dmg = 25;
            hitEnemy.takeDamage(dmg);
            audio.playEnemyHit();
            
            // Hit marker feedback
            let marker = document.getElementById('hitmarker');
            marker.classList.add('active');
            setTimeout(() => marker.classList.remove('active'), 100);

            // Spawn neon sparks at enemy location
            let hitX = this.x + this.dirX * closestDist;
            let hitY = this.y + this.dirY * closestDist;
            spawnSparks(hitX, hitY, '#00f0ff', 6);
        } else {
            // Hit Wall sparks
            if (wallDist < 20) {
                let hitX = this.x + this.dirX * wallDist;
                let hitY = this.y + this.dirY * wallDist;
                spawnSparks(hitX, hitY, '#ffff00', 4);
            }
        }
    }

    reload() {
        if (this.reloading || this.ammoClip === this.clipSize || this.ammoReserve <= 0) return;
        this.reloading = true;
        this.reloadTimer = 0;
        audio.playReload();
        
        let msg = document.getElementById('hud-message');
        msg.innerText = "RELOADING CORE";
        msg.classList.remove('hidden');
        setTimeout(() => {
            if (this.reloading) msg.classList.add('hidden');
        }, 1200);
    }

    takeDamage(amount) {
        if (gameState !== 'playing') return;

        // Apply Difficulty modifiers
        if (difficulty === 'easy') amount *= 0.6;
        else if (difficulty === 'hard') amount *= 1.5;

        this.lastHitTime = Date.now();
        audio.playHurt();
        triggerFlash('damage-vignette');
        this.shake(6, 12);

        // Shield absorption: absorbs 75% of damage
        if (this.shield > 0) {
            let absorbed = amount * 0.75;
            this.shield -= absorbed;
            amount -= absorbed;
            if (this.shield < 0) {
                amount += Math.abs(this.shield);
                this.shield = 0;
            }
        }

        this.health -= amount;
        if (this.health <= 0) {
            this.health = 0;
            endGame("YOU WERE DESTROYED");
        }

        updateHUD();
    }

    shake(duration, magnitude) {
        this.shakeTime = duration;
        this.shakeMagnitude = magnitude;
    }
}

const player = new Player();

// =============================================================================
// 5. ENEMY ENTITY CLASS
// =============================================================================

class Enemy {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type; // 'chaser' or 'spitter'

        // Scale attributes dynamically based on difficulty & wave modifiers
        let difficultyMod = difficulty === 'easy' ? 0.75 : (difficulty === 'hard' ? 1.25 : 1.0);
        let waveMod = 1.0 + (wave - 1) * 0.15;
        
        this.maxHealth = (type === 'chaser' ? 40 : 60) * waveMod * difficultyMod;
        this.health = this.maxHealth;

        this.speed = (type === 'chaser' ? 0.055 : 0.03) * (1.0 + (wave - 1) * 0.04);
        if (difficulty === 'hard') this.speed *= 1.2;

        this.state = 'chasing'; // 'chasing', 'shooting', 'hit', 'dying', 'dead'
        this.frame = 0;
        this.animTimer = 0;

        // AI specific fields
        this.shootTimer = Math.random() * 80;
        this.meleeCooldown = 0;

        // Graphic projection properties
        this.scale = 0.85;
        this.vOffset = 0; // Vertical shift (floating/ground offset)
    }

    update(dt) {
        if (this.state === 'dead') return;

        // Death state progression
        if (this.state === 'dying') {
            this.animTimer += dt;
            // Frame duration: 6 frames of explosion
            this.frame = Math.floor(this.animTimer / 6);
            if (this.frame >= spriteCanvases.explosion.length) {
                this.state = 'dead';
            }
            return;
        }

        // Animate idle/walking
        this.animTimer += dt;
        this.frame = Math.floor(this.animTimer / 12) % 2;

        // Melee cooldown decay
        if (this.meleeCooldown > 0) this.meleeCooldown -= dt;

        // Vector math to player
        let dx = player.x - this.x;
        let dy = player.y - this.y;
        let dist = Math.hypot(dx, dy);

        if (dist === 0) return;

        // Common collision avoidance against other enemies
        let avoidX = 0;
        let avoidY = 0;
        for (let other of enemies) {
            if (other === this || other.state === 'dead' || other.state === 'dying') continue;
            let odx = other.x - this.x;
            let ody = other.y - this.y;
            let odist = Math.hypot(odx, ody);
            if (odist < 0.6) {
                avoidX -= odx / (odist + 0.1) * 0.03;
                avoidY -= ody / (odist + 0.1) * 0.03;
            }
        }

        // Behavior states
        if (this.type === 'chaser') {
            // Melee drone: move directly towards the player
            let moveX = (dx / dist) * this.speed + avoidX;
            let moveY = (dy / dist) * this.speed + avoidY;
            
            // Check wall collision
            let stepX = this.x + moveX * dt;
            let stepY = this.y + moveY * dt;
            let rad = 0.28;
            
            if (!checkWallCollision(stepX, this.y, rad)) this.x = stepX;
            if (!checkWallCollision(this.x, stepY, rad)) this.y = stepY;

            // Attack player
            if (dist < 0.65 && this.meleeCooldown <= 0) {
                this.meleeCooldown = 45; // 45 frames CD
                player.takeDamage(15);
                this.frame = 2; // Attack trigger visual frame
            }
        } 
        else if (this.type === 'spitter') {
            // Ranged spitter
            if (dist > 5.5) {
                // Too far: walk closer
                let moveX = (dx / dist) * this.speed + avoidX;
                let moveY = (dy / dist) * this.speed + avoidY;
                let stepX = this.x + moveX * dt;
                let stepY = this.y + moveY * dt;
                let rad = 0.28;
                if (!checkWallCollision(stepX, this.y, rad)) this.x = stepX;
                if (!checkWallCollision(this.x, stepY, rad)) this.y = stepY;
            } else if (dist < 3.0) {
                // Too close: back off
                let moveX = -(dx / dist) * this.speed * 0.6 + avoidX;
                let moveY = -(dy / dist) * this.speed * 0.6 + avoidY;
                let stepX = this.x + moveX * dt;
                let stepY = this.y + moveY * dt;
                let rad = 0.28;
                if (!checkWallCollision(stepX, this.y, rad)) this.x = stepX;
                if (!checkWallCollision(this.x, stepY, rad)) this.y = stepY;
            }

            // Shoot projectile
            this.shootTimer += dt;
            let cooldown = 100 - Math.min(40, wave * 3); // Faster firing at higher waves
            
            if (this.shootTimer >= cooldown) {
                this.shootTimer = 0;
                this.frame = 2; // Charging frame
                // Fire plasma ball projectile towards player direction
                let pAngle = Math.atan2(dy, dx);
                projectiles.push(new Projectile(this.x, this.y, pAngle));
            }
        }
    }

    takeDamage(amount) {
        if (this.state === 'dead' || this.state === 'dying') return;

        this.health -= amount;
        
        if (this.health <= 0) {
            this.health = 0;
            this.state = 'dying';
            this.animTimer = 0;
            this.frame = 0;
            audio.playEnemyDeath();
            
            // Add points based on type
            let scoreAdd = this.type === 'chaser' ? 100 : 250;
            score += scoreAdd;
            updateHUD();

            // Spawn explosion sparks
            spawnSparks(this.x, this.y, '#ffaa00', 12);
        } else {
            // Hit stun frame
            this.frame = 3; 
            this.animTimer = 0;
        }
    }
}

// =============================================================================
// 6. ENEMY PROJECTILE CLASS
// =============================================================================

class Projectile {
    constructor(x, y, angle) {
        this.x = x;
        this.y = y;
        this.vx = Math.cos(angle) * 0.09;
        this.vy = Math.sin(angle) * 0.09;
        this.damage = 10;
        this.radius = 0.15;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        // Check player collision
        let playerDist = Math.hypot(player.x - this.x, player.y - this.y);
        if (playerDist < 0.45) {
            player.takeDamage(this.damage);
            return true; // request removal
        }

        // Check wall collision
        let mx = Math.floor(this.x);
        let my = Math.floor(this.y);
        if (mx < 0 || mx >= MAP_WIDTH || my < 0 || my >= MAP_HEIGHT || MAP[my][mx] > 0) {
            // Hit wall, spawn small spark cluster
            spawnSparks(this.x, this.y, '#d600ff', 4);
            return true; // request removal
        }

        return false;
    }
}

// =============================================================================
// 7. DEBRIS & PARTICLE EFFECT CLASS
// =============================================================================

class Particle {
    constructor(x, y, vx, vy, color, duration) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.color = color;
        this.life = duration; // frames
        this.maxLife = duration;
        this.size = 2 + Math.random() * 2;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        
        // Drag slowdown friction
        this.vx *= Math.pow(0.96, dt);
        this.vy *= Math.pow(0.96, dt);
        
        this.life -= dt;
        return this.life <= 0;
    }
}

// Spark spawner helper
function spawnSparks(x, y, color, count) {
    for (let i = 0; i < count; i++) {
        let angle = Math.random() * Math.PI * 2;
        let speed = 0.02 + Math.random() * 0.05;
        let vx = Math.cos(angle) * speed;
        let vy = Math.sin(angle) * speed;
        let duration = 20 + Math.random() * 15;
        particles.push(new Particle(x, y, vx, vy, color, duration));
    }
}

// Helper collision detector
function checkWallCollision(x, y, radius) {
    let offsets = [
        [-radius, -radius],
        [-radius, radius],
        [radius, -radius],
        [radius, radius]
    ];
    for (let offset of offsets) {
        let cx = Math.floor(x + offset[0]);
        let cy = Math.floor(y + offset[1]);
        if (cx < 0 || cx >= MAP_WIDTH || cy < 0 || cy >= MAP_HEIGHT) return true;
        if (MAP[cy][cx] > 0) return true;
    }
    return false;
}

// Raycast distance calculation helper (reusable)
function castRayForDistance(startX, startY, rx, ry) {
    let mapX = Math.floor(startX);
    let mapY = Math.floor(startY);
    
    let deltaDistX = Math.abs(1 / rx);
    let deltaDistY = Math.abs(1 / ry);
    
    let stepX, stepY;
    let sideDistX, sideDistY;
    
    if (rx < 0) {
        stepX = -1;
        sideDistX = (startX - mapX) * deltaDistX;
    } else {
        stepX = 1;
        sideDistX = (mapX + 1.0 - startX) * deltaDistX;
    }
    if (ry < 0) {
        stepY = -1;
        sideDistY = (startY - mapY) * deltaDistY;
    } else {
        stepY = 1;
        sideDistY = (mapY + 1.0 - startY) * deltaDistY;
    }
    
    let hit = 0;
    let side = 0;
    
    while (hit === 0) {
        if (sideDistX < sideDistY) {
            sideDistX += deltaDistX;
            mapX += stepX;
            side = 0;
        } else {
            sideDistY += deltaDistY;
            mapY += stepY;
            side = 1;
        }
        if (mapX < 0 || mapX >= MAP_WIDTH || mapY < 0 || mapY >= MAP_HEIGHT) break;
        if (MAP[mapY][mapX] > 0) hit = 1;
    }
    
    if (hit === 1) {
        if (side === 0) {
            return (mapX - startX + (1 - stepX) / 2) / rx;
        } else {
            return (mapY - startY + (1 - stepY) / 2) / ry;
        }
    }
    return 9999;
}

// =============================================================================
// 8. PROCEDURAL ASSET GENERATOR (Build textures in startup memory)
// =============================================================================

function generateProceduralAssets() {
    // Generate 4 Wall textures
    createWallTexture(0, '#040810', '#00f0ff', 'grid');
    createWallTexture(1, '#150a04', '#ff8800', 'circuit');
    createWallTexture(2, '#18181e', '#ff0044', 'hazard');
    createWallTexture(3, '#0c0415', '#b000ff', 'generator');
    
    // Generate Drone frames (Chaser)
    generateChaserSprites();
    // Generate Spitter frames
    generateSpitterSprites();
    // Generate energy sphere Projectile sprite
    generateProjectileSprite();
    // Generate death explosion animation frames
    generateExplosionSprites();
}

function createWallTexture(id, bg, color, style) {
    let cvs = document.createElement('canvas');
    cvs.width = 64;
    cvs.height = 64;
    let ctx = cvs.getContext('2d');
    
    // Fill background
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 64, 64);
    
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    
    if (style === 'grid') {
        ctx.strokeRect(0, 0, 64, 64);
        ctx.strokeRect(6, 6, 52, 52);
        ctx.lineWidth = 1;
        ctx.strokeRect(12, 12, 40, 40);
        ctx.beginPath();
        ctx.moveTo(32, 6);
        ctx.lineTo(32, 58);
        ctx.moveTo(6, 32);
        ctx.lineTo(58, 32);
        ctx.stroke();
    } 
    else if (style === 'circuit') {
        ctx.strokeRect(0, 0, 64, 64);
        ctx.beginPath();
        ctx.moveTo(8, 8);
        ctx.lineTo(24, 8);
        ctx.lineTo(32, 16);
        ctx.lineTo(32, 48);
        ctx.lineTo(40, 56);
        ctx.lineTo(56, 56);
        ctx.stroke();
        
        // Node dots
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(8, 8, 3, 0, Math.PI * 2);
        ctx.arc(32, 32, 3, 0, Math.PI * 2);
        ctx.arc(56, 56, 3, 0, Math.PI * 2);
        ctx.fill();
    } 
    else if (style === 'hazard') {
        ctx.fillStyle = color;
        for (let i = -10; i < 12; i++) {
            ctx.beginPath();
            ctx.moveTo(i * 12, 0);
            ctx.lineTo(i * 12 + 8, 0);
            ctx.lineTo(i * 12 - 6, 64);
            ctx.lineTo(i * 12 - 14, 64);
            ctx.closePath();
            ctx.fill();
        }
        ctx.strokeStyle = '#08080c';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, 64, 64);
    } 
    else if (style === 'generator') {
        ctx.strokeRect(0, 0, 64, 64);
        let grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 24);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.3, color);
        grad.addColorStop(1, bg);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(32, 32, 24, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#020104';
        for (let i = 0; i < 8; i++) {
            let angle = (i * Math.PI) / 4;
            ctx.save();
            ctx.translate(32, 32);
            ctx.rotate(angle);
            ctx.fillRect(10, -2, 10, 4);
            ctx.restore();
        }
    }
    textureCanvases[id] = cvs;
}

function generateChaserSprites() {
    spriteCanvases.chaser = [];
    
    for (let frame = 0; frame < 4; frame++) {
        let cvs = document.createElement('canvas');
        cvs.width = 64;
        cvs.height = 64;
        let ctx = cvs.getContext('2d');
        
        ctx.save();
        ctx.translate(32, 32);
        
        // Hit Frame (frame = 3): Render in stark flashing white overlay
        if (frame === 3) {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, -2, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(-22, -4, 44, 8);
            ctx.restore();
            spriteCanvases.chaser.push(cvs);
            continue;
        }

        let bob = Math.sin(frame * Math.PI) * 2.5;

        // Hover engine fire
        let thrusterGrad = ctx.createRadialGradient(0, 14 + bob, 1, 0, 14 + bob, 10);
        thrusterGrad.addColorStop(0, '#ffffff');
        thrusterGrad.addColorStop(0.4, '#ff4400');
        thrusterGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = thrusterGrad;
        ctx.beginPath();
        ctx.arc(0, 14 + bob, 10, 0, Math.PI * 2);
        ctx.fill();

        // Mechanical stabilizer wings
        ctx.fillStyle = '#181b22';
        ctx.strokeStyle = '#ff2200';
        ctx.lineWidth = 1.5;
        let span = (frame === 1) ? 22 : 18;
        
        ctx.beginPath();
        ctx.moveTo(-8, bob);
        ctx.lineTo(-span, -6 + bob);
        ctx.lineTo(-span, 4 + bob);
        ctx.lineTo(-8, 8 + bob);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(8, bob);
        ctx.lineTo(span, -6 + bob);
        ctx.lineTo(span, 4 + bob);
        ctx.lineTo(8, 8 + bob);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Main core sphere
        ctx.fillStyle = '#0f1014';
        ctx.beginPath();
        ctx.arc(0, -2 + bob, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff2200';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Central camera eye
        let eyeColor = (frame === 2) ? '#ffff00' : '#ff7700'; // Yellow if attacking, Orange otherwise
        ctx.fillStyle = eyeColor;
        ctx.beginPath();
        ctx.arc(0, -2 + bob, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.restore();
        spriteCanvases.chaser.push(cvs);
    }
}

function generateSpitterSprites() {
    spriteCanvases.spitter = [];
    
    for (let frame = 0; frame < 4; frame++) {
        let cvs = document.createElement('canvas');
        cvs.width = 64;
        cvs.height = 64;
        let ctx = cvs.getContext('2d');
        
        ctx.save();
        ctx.translate(32, 32);
        
        // Hit Frame (frame = 3): Flash solid white
        if (frame === 3) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-12, -15, 24, 30);
            ctx.fillRect(-18, 15, 36, 12);
            ctx.restore();
            spriteCanvases.spitter.push(cvs);
            continue;
        }

        // Animated walking tripod legs
        ctx.strokeStyle = '#a600ff';
        ctx.fillStyle = '#11131a';
        ctx.lineWidth = 2.5;
        let phase = (frame === 1) ? 4 : 0;

        ctx.beginPath();
        ctx.moveTo(-8, 8);
        ctx.lineTo(-18 - phase, 28);
        ctx.lineTo(-12 - phase, 28);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(8, 8);
        ctx.lineTo(18 + phase, 28);
        ctx.lineTo(12 + phase, 28);
        ctx.stroke();

        // Main cylindrical armor turret body
        ctx.fillStyle = '#0b0c10';
        ctx.fillRect(-12, -15, 24, 24);
        ctx.strokeStyle = '#a600ff';
        ctx.strokeRect(-12, -15, 24, 24);

        // Core cyan laser lens eye
        ctx.fillStyle = '#00f0ff';
        ctx.beginPath();
        ctx.arc(0, -4, 6, 0, Math.PI * 2);
        ctx.fill();

        // Spark overlays for shooting visual (charging lens)
        if (frame === 2) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, -4, 10 + Math.random()*2, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
        spriteCanvases.spitter.push(cvs);
    }
}

function generateProjectileSprite() {
    let cvs = document.createElement('canvas');
    cvs.width = 32;
    cvs.height = 32;
    let ctx = cvs.getContext('2d');
    
    let grad = ctx.createRadialGradient(16, 16, 1.5, 16, 16, 11);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.3, '#a600ff');
    grad.addColorStop(0.7, '#00f0ff');
    grad.addColorStop(1, 'transparent');
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(16, 16, 11, 0, Math.PI * 2);
    ctx.fill();
    
    spriteCanvases.projectile = cvs;
}

function generateExplosionSprites() {
    spriteCanvases.explosion = [];
    
    for (let frame = 0; frame < 6; frame++) {
        let cvs = document.createElement('canvas');
        cvs.width = 64;
        cvs.height = 64;
        let ctx = cvs.getContext('2d');
        
        ctx.save();
        ctx.translate(32, 32);
        
        let size = 6 + frame * 4.5;
        let opacity = 1.0 - frame * 0.16;
        
        let grad = ctx.createRadialGradient(0, 0, 1, 0, 0, size);
        grad.addColorStop(0, 'rgba(255, 255, 255, ' + opacity + ')');
        grad.addColorStop(0.3, 'rgba(255, 150, 0, ' + opacity + ')');
        grad.addColorStop(0.8, 'rgba(255, 0, 70, ' + (opacity * 0.4) + ')');
        grad.addColorStop(1, 'transparent');
        
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, Math.PI * 2);
        ctx.fill();
        
        // Add flying spark elements
        if (frame > 0) {
            ctx.fillStyle = 'rgba(255, 200, 50, ' + opacity + ')';
            for (let i = 0; i < 7; i++) {
                let rot = (i * Math.PI) / 3.5 + Math.sin(frame);
                let dist = size * (0.5 + Math.random() * 0.5);
                ctx.beginPath();
                ctx.arc(Math.cos(rot) * dist, Math.sin(rot) * dist, 1.8, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        
        ctx.restore();
        spriteCanvases.explosion.push(cvs);
    }
}

// =============================================================================
// 9. RAYCASTING ENGINE & RENDERING
// =============================================================================

const zBuffer = new Float32Array(SCREEN_WIDTH);

function renderScene(ctx) {
    // 9.1 DRAW CEILING & FLOOR GRADIENTS WITH FOG SHADING
    
    // Ceiling
    let ceilGrad = ctx.createLinearGradient(0, 0, 0, SCREEN_HEIGHT / 2);
    ceilGrad.addColorStop(0, '#070a12');
    ceilGrad.addColorStop(1, '#020305');
    ctx.fillStyle = ceilGrad;
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT / 2);

    // Floor
    let floorGrad = ctx.createLinearGradient(0, SCREEN_HEIGHT / 2, 0, SCREEN_HEIGHT);
    floorGrad.addColorStop(0, '#020305');
    floorGrad.addColorStop(1, '#090c12');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, SCREEN_HEIGHT / 2, SCREEN_WIDTH, SCREEN_HEIGHT / 2);

    // 9.2 RAYCAST COLUMNS
    for (let x = 0; x < SCREEN_WIDTH; x++) {
        // Calculate ray position and direction
        let cameraX = 2 * x / SCREEN_WIDTH - 1;
        let rayDirX = player.dirX + player.planeX * cameraX;
        let rayDirY = player.dirY + player.planeY * cameraX;

        // Current map tile coordinate
        let mapX = Math.floor(player.x);
        let mapY = Math.floor(player.y);

        // Length of ray from current position to next x or y side
        let sideDistX, sideDistY;

        // Length of ray from one x or y side to next x or y side
        let deltaDistX = Math.abs(1 / rayDirX);
        let deltaDistY = Math.abs(1 / rayDirY);

        // Direction to step (+1 or -1)
        let stepX, stepY;

        let hit = 0; // Wall hit status
        let side = 0; // NS or EW wall hit

        if (rayDirX < 0) {
            stepX = -1;
            sideDistX = (player.x - mapX) * deltaDistX;
        } else {
            stepX = 1;
            sideDistX = (mapX + 1.0 - player.x) * deltaDistX;
        }

        if (rayDirY < 0) {
            stepY = -1;
            sideDistY = (player.y - mapY) * deltaDistY;
        } else {
            stepY = 1;
            sideDistY = (mapY + 1.0 - player.y) * deltaDistY;
        }

        // Perform Digital Differential Analysis (DDA)
        while (hit === 0) {
            if (sideDistX < sideDistY) {
                sideDistX += deltaDistX;
                mapX += stepX;
                side = 0;
            } else {
                sideDistY += deltaDistY;
                mapY += stepY;
                side = 1;
            }
            // Out of bounds check
            if (mapX < 0 || mapX >= MAP_WIDTH || mapY < 0 || mapY >= MAP_HEIGHT) break;
            
            // Hit wall
            if (MAP[mapY][mapX] > 0) {
                hit = 1;
            }
        }

        // Calculate perpendicular distance (removes fisheye warp)
        let perpWallDist;
        if (side === 0) {
            perpWallDist = (mapX - player.x + (1 - stepX) / 2) / rayDirX;
        } else {
            perpWallDist = (mapY - player.y + (1 - stepY) / 2) / rayDirY;
        }

        // Save distance in zBuffer for clipping sprites later
        zBuffer[x] = perpWallDist;

        // Calculate wall height to draw on screen
        let lineHeight = Math.floor(SCREEN_HEIGHT / perpWallDist);

        // Lowest and highest pixel to draw in current strip
        let drawStart = Math.floor(-lineHeight / 2 + SCREEN_HEIGHT / 2);
        let drawEnd = Math.floor(lineHeight / 2 + SCREEN_HEIGHT / 2);

        // Map wall index to texture code
        let texIndex = 0;
        if (hit === 1) {
            texIndex = Math.max(0, Math.min(3, MAP[mapY][mapX] - 1));
        }

        // Calculate where exactly the wall was hit (x coordinate)
        let wallX;
        if (side === 0) {
            wallX = player.y + perpWallDist * rayDirY;
        } else {
            wallX = player.x + perpWallDist * rayDirX;
        }
        wallX -= Math.floor(wallX);

        // Get matching column of texture
        let texWidth = 64;
        let texX = Math.floor(wallX * texWidth);
        
        // Prevent texture mirroring bugs
        if (side === 0 && rayDirX > 0) texX = texWidth - texX - 1;
        if (side === 1 && rayDirY < 0) texX = texWidth - texX - 1;

        // Render the 1px texture slice
        let sliceHeight = drawEnd - drawStart;
        ctx.drawImage(textureCanvases[texIndex], texX, 0, 1, 64, x, drawStart, 1, sliceHeight);

        // Draw shadow layer based on distance (lighting approximation)
        let opacity = Math.min(1.0, perpWallDist / FOG_DISTANCE);
        
        // Add extra shading to Y-facing walls for 3D depth perception
        if (side === 1) {
            opacity = Math.max(opacity, 0.35); 
        }

        if (opacity > 0) {
            ctx.fillStyle = 'rgba(2, 3, 5, ' + opacity + ')';
            ctx.fillRect(x, drawStart, 1, sliceHeight);
        }
    }

    // 9.3 SPRITE DRAWING & DEPTH SORTING
    
    // Assemble all sprites in a single list
    let visibleSprites = [];

    // Add enemies
    for (let enemy of enemies) {
        if (enemy.state !== 'dead') {
            let canvasSource = spriteCanvases.chaser[enemy.frame];
            if (enemy.type === 'spitter') {
                canvasSource = spriteCanvases.spitter[enemy.frame];
            } else if (enemy.state === 'dying') {
                canvasSource = spriteCanvases.explosion[enemy.frame];
            }
            
            visibleSprites.push({
                x: enemy.x,
                y: enemy.y,
                canvas: canvasSource,
                scale: enemy.type === 'chaser' ? 0.7 : 0.8,
                vOffset: enemy.type === 'chaser' ? -60 : 0, // float chasers up
                enemyRef: enemy,
                isParticle: false
            });
        }
    }

    // Add projectiles
    for (let proj of projectiles) {
        visibleSprites.push({
            x: proj.x,
            y: proj.y,
            canvas: spriteCanvases.projectile,
            scale: 0.3,
            vOffset: 0,
            isParticle: false
        });
    }

    // Add particles (sparks)
    for (let part of particles) {
        visibleSprites.push({
            x: part.x,
            y: part.y,
            color: part.color,
            size: part.size,
            scale: 0.1,
            vOffset: Math.sin(part.life) * 30, // scatter vertically
            isParticle: true
        });
    }

    // Sort sprites back-to-front by Euclidean distance squared
    visibleSprites.sort((a, b) => {
        let distA = (player.x - a.x) * (player.x - a.x) + (player.y - a.y) * (player.y - a.y);
        let distB = (player.x - b.x) * (player.x - b.x) + (player.y - b.y) * (player.y - b.y);
        return distB - distA;
    });

    // Project sprites onto the screen
    for (let sprite of visibleSprites) {
        let dx = sprite.x - player.x;
        let dy = sprite.y - player.y;

        // Inverse camera matrix transformation
        let invDet = 1.0 / (player.planeX * player.dirY - player.dirX * player.planeY);
        let transformX = invDet * (player.dirY * dx - player.dirX * dy);
        let transformY = invDet * (-player.planeY * dx + player.planeX * dy); // Depth

        // Skip if behind player
        if (transformY <= 0.1) continue;

        // Screen x projection
        let spriteScreenX = Math.floor((SCREEN_WIDTH / 2) * (1 + transformX / transformY));

        // Particle optimization (simple solid colored dots)
        if (sprite.isParticle) {
            // Draw particle as a simple circle mapped to screen
            let spriteSize = Math.abs(Math.floor(SCREEN_HEIGHT / transformY * sprite.scale));
            let radius = Math.max(1, Math.floor(sprite.size * (spriteSize / 8)));
            
            // Vertical offset map
            let spriteScreenY = Math.floor((SCREEN_HEIGHT / 2) * (1 + sprite.vOffset / 120 / transformY));

            if (spriteScreenX >= 0 && spriteScreenX < SCREEN_WIDTH && transformY < zBuffer[spriteScreenX]) {
                ctx.fillStyle = sprite.color;
                ctx.beginPath();
                ctx.arc(spriteScreenX, spriteScreenY, radius, 0, Math.PI * 2);
                ctx.fill();
            }
            continue;
        }

        // Standard textured sprites
        let spriteHeight = Math.abs(Math.floor(SCREEN_HEIGHT / transformY * sprite.scale));
        let spriteWidth = Math.abs(Math.floor(SCREEN_HEIGHT / transformY * sprite.scale));

        // Adjust sprite height offsets
        let vMoveScreen = Math.floor(sprite.vOffset / transformY);
        let drawStartY = Math.floor(-spriteHeight / 2 + SCREEN_HEIGHT / 2 + vMoveScreen);
        let drawEndY = Math.floor(spriteHeight / 2 + SCREEN_HEIGHT / 2 + vMoveScreen);

        let drawStartX = Math.floor(-spriteWidth / 2 + spriteScreenX);
        let drawEndX = Math.floor(spriteWidth / 2 + spriteScreenX);

        let texWidth = sprite.canvas.width;

        // Cast vertical column slices of the sprite texture, clipping with z-buffer
        for (let stripe = drawStartX; stripe < drawEndX; stripe++) {
            if (stripe >= 0 && stripe < SCREEN_WIDTH && transformY < zBuffer[stripe]) {
                let texX = Math.floor((stripe - (-spriteWidth / 2 + spriteScreenX)) * texWidth / spriteWidth);
                if (texX >= 0 && texX < texWidth) {
                    ctx.drawImage(sprite.canvas, texX, 0, 1, sprite.canvas.height, stripe, drawStartY, 1, drawEndY - drawStartY);
                }
            }
        }

        // Draw 3D Enemy Health Bar above them
        if (sprite.enemyRef && sprite.enemyRef.health < sprite.enemyRef.maxHealth && sprite.enemyRef.state !== 'dying') {
            let barWidth = Math.max(20, Math.min(50, spriteWidth * 0.7));
            let barHeight = 4;
            let barX = spriteScreenX - barWidth / 2;
            let barY = drawStartY - 10;
            
            // Health percentage
            let pct = sprite.enemyRef.health / sprite.enemyRef.maxHealth;
            
            // Background
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(barX, barY, barWidth, barHeight);
            
            // Health fill
            ctx.fillStyle = '#ff0055';
            ctx.fillRect(barX, barY, barWidth * pct, barHeight);
        }
    }

    // 9.4 DRAW WEAPON ON TOP
    let state = player.reloading ? 'reloading' : (player.shooting ? 'shooting' : 'idle');
    let weaponTimer = player.reloading ? player.reloadTimer : (player.shooting ? player.shootTimer : 0);
    
    drawWeapon(ctx, state, weaponTimer, player.bobX, player.bobY, player.shakeX, player.shakeY);
}

function drawWeapon(ctx, state, animTime, bobX, bobY, shakeX, shakeY) {
    let x = SCREEN_WIDTH / 2 + bobX + shakeX;
    let y = SCREEN_HEIGHT + bobY + shakeY;

    // Firing offset
    let recoilY = 0;
    if (state === 'shooting') {
        if (animTime < 3) recoilY = 16;
        else if (animTime < 7) recoilY = 8;
        else recoilY = 2;
    } else if (state === 'reloading') {
        let half = player.reloadDuration / 2;
        if (animTime < half) {
            recoilY = (animTime / half) * 120; // Lower down
        } else {
            recoilY = (1.0 - (animTime - half) / half) * 120; // Raise up
        }
    }
    y += recoilY;

    ctx.save();

    // 1. Draw Muzzle Flash (glowing spheres and radial lines)
    if (state === 'shooting' && animTime < 4) {
        ctx.fillStyle = 'rgba(0, 240, 255, 0.4)';
        ctx.beginPath();
        ctx.arc(x, y - 95, 30 + Math.random()*15, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y - 95, 12 + Math.random()*8, 0, Math.PI * 2);
        ctx.fill();

        // Starburst lines
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.8)';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 6; i++) {
            let angle = Math.random() * Math.PI * 2;
            let len = 20 + Math.random() * 25;
            ctx.beginPath();
            ctx.moveTo(x, y - 95);
            ctx.lineTo(x + Math.cos(angle) * len, y - 95 + Math.sin(angle) * len);
            ctx.stroke();
        }
    }

    // 2. Draw Vector Weapon barrel elements
    let baseWidth = 32;
    let baseHeight = 85;

    // Metallic barrel gradient
    let barrelGrad = ctx.createLinearGradient(x - baseWidth/2, 0, x + baseWidth/2, 0);
    barrelGrad.addColorStop(0, '#090a0f');
    barrelGrad.addColorStop(0.3, '#2a3447');
    barrelGrad.addColorStop(0.5, '#404f6e');
    barrelGrad.addColorStop(0.7, '#2a3447');
    barrelGrad.addColorStop(1, '#090a0f');

    ctx.fillStyle = barrelGrad;
    
    // Draw outer frame
    ctx.beginPath();
    ctx.moveTo(x - 22, y);
    ctx.lineTo(x - 14, y - baseHeight);
    ctx.lineTo(x + 14, y - baseHeight);
    ctx.lineTo(x + 22, y);
    ctx.closePath();
    ctx.fill();

    // Energy core rails
    ctx.fillStyle = '#06070a';
    ctx.fillRect(x - 6, y - baseHeight - 12, 12, baseHeight - 10);

    // Glowing energy tube
    let coreAlpha = state === 'shooting' ? 1.0 : 0.45;
    ctx.fillStyle = 'rgba(0, 240, 255, ' + coreAlpha + ')';
    ctx.fillRect(x - 2, y - baseHeight - 6, 4, baseHeight - 20);

    // Tech nozzle tips
    ctx.fillStyle = '#1c2230';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 1;
    ctx.fillRect(x - 8, y - baseHeight - 14, 4, 14);
    ctx.strokeRect(x - 8, y - baseHeight - 14, 4, 14);
    
    ctx.fillRect(x + 4, y - baseHeight - 14, 4, 14);
    ctx.strokeRect(x + 4, y - baseHeight - 14, 4, 14);

    // Scope lens glowing bead
    ctx.fillStyle = '#ff0055';
    ctx.beginPath();
    ctx.arc(x, y - baseHeight + 5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

// =============================================================================
// 10. GAME STATE & MAIN LOOP
// =============================================================================

let canvas, ctx;
let gameState = 'menu'; // 'menu', 'playing', 'paused', 'gameover', 'instructions'
let difficulty = 'medium';

let score = 0;
let wave = 1;

let enemies = [];
let projectiles = [];
let particles = [];

let spawnTimer = 0;
let enemiesToSpawn = 0;
let baseSpawningDone = false;

// Double buffering or scale factor to draw at 640x360 and stretch to container size
function resizeCanvas() {
    let container = document.getElementById('game-container');
    let width = container.clientWidth;
    let height = container.clientHeight;
    
    // Keep internal canvas scale locked to 640x360
    canvas.width = SCREEN_WIDTH;
    canvas.height = SCREEN_HEIGHT;
    
    // Stretch visually in canvas element CSS styles
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
}

// Screen Flash vignettes
function triggerFlash(elementId) {
    let el = document.getElementById(elementId);
    el.classList.add('active');
    setTimeout(() => el.classList.remove('active'), 80);
}

// UI element value triggers
function updateHUD() {
    document.getElementById('health-val').innerText = Math.round(player.health);
    document.getElementById('health-bar').style.width = Math.max(0, Math.min(100, player.health)) + '%';
    
    document.getElementById('armor-val').innerText = Math.round(player.shield);
    document.getElementById('armor-bar').style.width = Math.max(0, Math.min(100, player.shield)) + '%';

    document.getElementById('ammo-clip').innerText = player.ammoClip;
    document.getElementById('ammo-reserve').innerText = player.ammoReserve;

    document.getElementById('score-val').innerText = String(score).padStart(5, '0');
    document.getElementById('wave-val').innerText = wave;
}

// Spawner logic
function startWave(waveNum) {
    wave = waveNum;
    enemiesToSpawn = 3 + waveNum * 2;
    spawnTimer = 0;
    baseSpawningDone = false;
    audio.playWaveStart();

    // Show wave start announcement
    let msg = document.getElementById('hud-message');
    msg.innerText = "WAVE " + waveNum + " INBOUND";
    msg.classList.remove('hidden');
    setTimeout(() => {
        msg.classList.add('hidden');
    }, 2000);

    updateHUD();
}

function handleSpawning(dt) {
    if (enemiesToSpawn <= 0) {
        baseSpawningDone = true;
        return;
    }

    spawnTimer += dt;
    // Spawn every 100 frames (approx 1.6s)
    if (spawnTimer >= 100) {
        spawnTimer = 0;
        
        // Pull random spawn point
        let pt = SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
        
        // Spawn chaser or spitter (50/50 chance or higher spitters on higher waves)
        let spitterChance = Math.min(0.65, 0.2 + wave * 0.08);
        let type = Math.random() < spitterChance ? 'spitter' : 'chaser';
        
        enemies.push(new Enemy(pt.x, pt.y, type));
        enemiesToSpawn--;
    }
}

// =============================================================================
// 11. MAP MINI-MAP OVERLAY
// =============================================================================

let minimapCanvas, minimapCtx;

function initMinimap() {
    minimapCanvas = document.getElementById('minimap-canvas');
    minimapCtx = minimapCanvas.getContext('2d');
}

function drawMinimap() {
    minimapCtx.clearRect(0, 0, 150, 150);
    
    // Background
    minimapCtx.fillStyle = 'rgba(10, 12, 18, 0.85)';
    minimapCtx.fillRect(0, 0, 150, 150);
    
    let cellSize = 9; // Zoom factor
    let px = player.x;
    let py = player.y;

    minimapCtx.save();
    // Center map around player position
    minimapCtx.translate(75, 75);

    let startX = Math.floor(px - 9);
    let endX = Math.floor(px + 9);
    let startY = Math.floor(py - 9);
    let endY = Math.floor(py + 9);

    for (let y = startY; y <= endY; y++) {
        for (let x = startX; x <= endX; x++) {
            if (x < 0 || x >= MAP_WIDTH || y < 0 || y >= MAP_HEIGHT) continue;
            
            let drawX = (x - px) * cellSize;
            let drawY = (y - py) * cellSize;

            if (MAP[y][x] > 0) {
                // Wall color matching texture scheme roughly
                minimapCtx.fillStyle = 'rgba(0, 240, 255, 0.25)';
                minimapCtx.fillRect(drawX, drawY, cellSize - 1, cellSize - 1);
            } else {
                minimapCtx.fillStyle = 'rgba(255, 255, 255, 0.04)';
                minimapCtx.fillRect(drawX, drawY, cellSize - 1, cellSize - 1);
            }
        }
    }

    // Draw active enemies
    for (let enemy of enemies) {
        if (enemy.state === 'dead' || enemy.state === 'dying') continue;
        let drawX = (enemy.x - px) * cellSize;
        let drawY = (enemy.y - py) * cellSize;
        
        minimapCtx.fillStyle = enemy.type === 'chaser' ? '#ff0055' : '#a600ff';
        minimapCtx.beginPath();
        minimapCtx.arc(drawX + cellSize/2, drawY + cellSize/2, 3, 0, Math.PI * 2);
        minimapCtx.fill();
    }

    // Draw active projectiles
    for (let proj of projectiles) {
        let drawX = (proj.x - px) * cellSize;
        let drawY = (proj.y - py) * cellSize;
        minimapCtx.fillStyle = '#00f0ff';
        minimapCtx.beginPath();
        minimapCtx.arc(drawX + cellSize/2, drawY + cellSize/2, 2.2, 0, Math.PI * 2);
        minimapCtx.fill();
    }

    // Draw player dot in center
    minimapCtx.fillStyle = '#39ff14';
    minimapCtx.beginPath();
    minimapCtx.arc(0, 0, 4.5, 0, Math.PI * 2);
    minimapCtx.fill();

    // Direction looking line
    minimapCtx.strokeStyle = '#39ff14';
    minimapCtx.lineWidth = 1.8;
    minimapCtx.beginPath();
    minimapCtx.moveTo(0, 0);
    minimapCtx.lineTo(player.dirX * 12, player.dirY * 12);
    minimapCtx.stroke();

    minimapCtx.restore();

    // Neon scanning grids boundary
    minimapCtx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
    minimapCtx.lineWidth = 2;
    minimapCtx.strokeRect(0, 0, 150, 150);
}

// =============================================================================
// 12. GAME LOOP FLOW CONTROL
// =============================================================================

let lastFrameTime = 0;

function update(dt) {
    player.update(dt);

    // Update enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
        enemies[i].update(dt);
        if (enemies[i].state === 'dead') {
            enemies.splice(i, 1);
        }
    }

    // Update projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
        let requestRemoval = projectiles[i].update(dt);
        if (requestRemoval) {
            projectiles.splice(i, 1);
        }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        let dead = particles[i].update(dt);
        if (dead) {
            particles.splice(i, 1);
        }
    }

    // Spawn wave entities
    handleSpawning(dt);

    // Check wave complete transition
    if (baseSpawningDone && enemies.length === 0 && projectiles.length === 0) {
        startWave(wave + 1);
    }
}

function render() {
    ctx.clearRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    renderScene(ctx);
    drawMinimap();
}

function gameLoop(time) {
    if (gameState === 'playing') {
        if (lastFrameTime === 0) lastFrameTime = time;
        
        // Calculate delta-time normalized around 60 FPS (1.0 = 60FPS)
        let dt = (time - lastFrameTime) / 16.666;
        lastFrameTime = time;

        // Cap dt to prevent clips or locks when swapping tabs
        if (dt > 3.0) dt = 3.0;

        update(dt);
        render();
    } else {
        lastFrameTime = 0; // Reset timer when paused
    }

    requestAnimationFrame(gameLoop);
}

// Menu button control hooks
function initGameFlow() {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    generateProceduralAssets();
    initMinimap();
    input.setupMouseLook();

    // Map mouse click listeners for shooting input mapping
    window.addEventListener('mousedown', (e) => {
        if (gameState === 'playing' && input.pointerLocked) {
            if (e.button === 0) input.keys['left_click'] = true;
        }
    });

    window.addEventListener('mouseup', (e) => {
        if (e.button === 0) input.keys['left_click'] = false;
    });

    // Start Screen hooks
    document.getElementById('btn-start').addEventListener('click', () => {
        audio.init();
        audio.resume();
        
        document.getElementById('menu-start').classList.add('hidden');
        document.getElementById('hud-overlay').classList.remove('hidden');
        
        gameState = 'playing';
        score = 0;
        
        player.reset();
        enemies = [];
        projectiles = [];
        particles = [];
        
        startWave(1);
        
        // Request pointer lock
        canvas.requestPointerLock();
    });

    document.getElementById('btn-how').addEventListener('click', () => {
        document.getElementById('instructions-modal').classList.remove('hidden');
    });

    document.getElementById('btn-close-instructions').addEventListener('click', () => {
        document.getElementById('instructions-modal').classList.add('hidden');
    });

    // Pause Screen Resume
    document.getElementById('btn-resume').addEventListener('click', () => {
        canvas.requestPointerLock();
    });

    document.getElementById('btn-restart-pause').addEventListener('click', () => {
        document.getElementById('menu-pause').classList.add('hidden');
        player.reset();
        enemies = [];
        projectiles = [];
        particles = [];
        score = 0;
        gameState = 'playing';
        startWave(1);
        canvas.requestPointerLock();
    });

    // Game Over Try Again
    document.getElementById('btn-restart').addEventListener('click', () => {
        document.getElementById('menu-gameover').classList.add('hidden');
        document.getElementById('hud-overlay').classList.remove('hidden');
        
        player.reset();
        enemies = [];
        projectiles = [];
        particles = [];
        score = 0;
        
        gameState = 'playing';
        startWave(1);
        canvas.requestPointerLock();
    });

    // Difficulty buttons click
    let diffButtons = document.querySelectorAll('.diff-btn');
    diffButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            diffButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            difficulty = btn.getAttribute('data-diff');
        });
    });

    // Boot main loop
    requestAnimationFrame(gameLoop);
}

function pauseGame() {
    if (gameState === 'playing') {
        gameState = 'paused';
        document.getElementById('menu-pause').classList.remove('hidden');
    }
}

function resumeGame() {
    if (gameState === 'paused') {
        gameState = 'playing';
        document.getElementById('menu-pause').classList.add('hidden');
    }
}

function endGame(reason) {
    gameState = 'gameover';
    document.exitPointerLock();
    
    document.getElementById('hud-overlay').classList.add('hidden');
    document.getElementById('menu-gameover').classList.remove('hidden');
    
    document.getElementById('gameover-reason').innerText = reason;
    document.getElementById('final-wave').innerText = wave;
    document.getElementById('final-score').innerText = String(score).padStart(5, '0');
}

// Bootstrap trigger on document loaded
window.addEventListener('DOMContentLoaded', initGameFlow);
