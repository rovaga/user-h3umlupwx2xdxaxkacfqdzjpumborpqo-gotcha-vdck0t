import * as THREE from 'three';

// Mobile detection
const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || 
                 (window.innerWidth <= 768 && window.innerHeight > window.innerWidth);

// Game state
const gameState = {
    player: {
        position: new THREE.Vector3(0, 1.6, 0),
        velocity: new THREE.Vector3(0, 0, 0),
        speed: 0.12,
        jumpForce: 0.35,
        onGround: false,
        health: 100,
        maxHealth: 100,
        paintHits: 0,
        maxPaintHits: 3,
        isPinkTeam: false,
        paintSplatters: []
    },
    camera: {
        rotationY: 0,
        rotationX: 0
    },
    weapon: {
        ammo: 30,
        maxAmmo: 30,
        reserveAmmo: 90,
        fireRate: 0.1,
        lastShot: 0,
        recoil: 0,
        targetRecoil: 0
    },
    keys: {},
    mouse: { x: 0, y: 0 },
    gravity: -0.02,
    pointerLocked: false,
    score: 0,
    enemies: [],
    gameStarted: false,
    kills: 0,
    painted: 0
};

// Scene setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a2e);
scene.fog = new THREE.Fog(0x1a1a2e, 20, 80);

// Camera setup - First Person
const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

// Renderer setup
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(10, 20, 10);
directionalLight.castShadow = true;
directionalLight.shadow.camera.left = -60;
directionalLight.shadow.camera.right = 60;
directionalLight.shadow.camera.top = 60;
directionalLight.shadow.camera.bottom = -60;
directionalLight.shadow.mapSize.width = 2048;
directionalLight.shadow.mapSize.height = 2048;
scene.add(directionalLight);

// Create ground
const groundSize = 100;
const groundGeometry = new THREE.PlaneGeometry(groundSize, groundSize, 50, 50);
const groundMaterial = new THREE.MeshStandardMaterial({ 
    color: 0x2a2a3a,
    roughness: 0.8
});
const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0;
ground.receiveShadow = true;
scene.add(ground);

// Platforms for cover
const platforms = [];

function createPlatform(x, y, z, width, height, depth, color = 0x4a4a5a) {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
    const platform = new THREE.Mesh(geometry, material);
    platform.position.set(x, y, z);
    platform.castShadow = true;
    platform.receiveShadow = true;
    scene.add(platform);
    platforms.push({
        mesh: platform,
        bounds: {
            minX: x - width / 2,
            maxX: x + width / 2,
            minY: y - height / 2,
            maxY: y + height / 2,
            minZ: z - depth / 2,
            maxZ: z + depth / 2
        }
    });
    return platform;
}

// Create cover platforms
createPlatform(5, 1, 0, 3, 2, 3, 0x5a5a6a);
createPlatform(-8, 1, -5, 4, 2, 4, 0x5a5a6a);
createPlatform(10, 1, 8, 3, 2, 3, 0x5a5a6a);
createPlatform(-12, 1, 10, 4, 2, 4, 0x5a5a6a);
createPlatform(15, 1, -8, 3, 2, 3, 0x5a5a6a);

// Add ground as platform
platforms.push({
    mesh: ground,
    bounds: {
        minX: -groundSize / 2,
        maxX: groundSize / 2,
        minY: -1,
        maxY: 0.1,
        minZ: -groundSize / 2,
        maxZ: groundSize / 2
    }
});

// First-person weapon model
const weaponGroup = new THREE.Group();
const weaponHolder = new THREE.Group();

// Rifle body
const rifleBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.15, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x2a2a2a })
);
rifleBody.position.set(0.4, -0.3, -0.5);
weaponHolder.add(rifleBody);

// Rifle barrel
const rifleBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1a })
);
rifleBarrel.rotation.z = Math.PI / 2;
rifleBarrel.position.set(0.4, -0.3, -0.9);
weaponHolder.add(rifleBarrel);

// Rifle stock
const rifleStock = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.2, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x3a3a3a })
);
rifleStock.position.set(0.4, -0.3, 0.1);
weaponHolder.add(rifleStock);

// Scope
const scope = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.3, 16),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1a })
);
scope.rotation.z = Math.PI / 2;
scope.position.set(0.4, -0.2, -0.5);
weaponHolder.add(scope);

weaponGroup.add(weaponHolder);
camera.add(weaponGroup);
weaponGroup.position.set(0.3, -0.2, -0.5);

// Muzzle flash effect
const muzzleFlashGroup = new THREE.Group();
const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 8, 8),
    new THREE.MeshBasicMaterial({ 
        color: 0xffff00,
        transparent: true,
        opacity: 0
    })
);
muzzleFlash.position.set(0.4, -0.3, -1.3);
muzzleFlashGroup.add(muzzleFlash);
weaponHolder.add(muzzleFlashGroup);

// Raycaster for shooting
const raycaster = new THREE.Raycaster();

// Enemy class
class Enemy {
    constructor(x, z, isPink = false) {
        this.position = new THREE.Vector3(x, 1, z);
        this.velocity = new THREE.Vector3(0, 0, 0);
        this.rotation = Math.random() * Math.PI * 2;
        this.speed = 0.03;
        this.paintHits = 0;
        this.maxPaintHits = 3;
        this.isPink = isPink;
        this.originalBodyColor = isPink ? 0xff69b4 : 0x32cd32; // Pink or Green
        this.originalHeadColor = isPink ? 0xff1493 : 0x228b22; // Dark pink or Dark green
        this.shootTimer = 0;
        this.directionChangeTimer = 0;
        this.targetDirection = new THREE.Vector3(
            (Math.random() - 0.5) * 2,
            0,
            (Math.random() - 0.5) * 2
        ).normalize();
        
        // Enemy mesh
        const enemyGroup = new THREE.Group();
        
        // Body
        const bodyGeometry = new THREE.CapsuleGeometry(0.4, 1.2, 8, 16);
        const bodyMaterial = new THREE.MeshStandardMaterial({
            color: this.originalBodyColor,
            emissive: this.originalBodyColor,
            emissiveIntensity: 0.2
        });
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.y = 1;
        body.castShadow = true;
        enemyGroup.add(body);
        this.body = body;
        this.bodyMaterial = bodyMaterial;
        
        // Head
        const headGeometry = new THREE.SphereGeometry(0.3, 8, 8);
        const headMaterial = new THREE.MeshStandardMaterial({
            color: this.originalHeadColor,
            emissive: this.originalBodyColor,
            emissiveIntensity: 0.3
        });
        const head = new THREE.Mesh(headGeometry, headMaterial);
        head.position.y = 2;
        head.castShadow = true;
        enemyGroup.add(head);
        this.head = head;
        this.headMaterial = headMaterial;
        
        // Paint hits indicator bar
        const paintBarGeometry = new THREE.PlaneGeometry(0.8, 0.1);
        const paintBarMaterial = new THREE.MeshBasicMaterial({ 
            color: this.originalBodyColor,
            transparent: true,
            opacity: 0.8
        });
        this.paintBar = new THREE.Mesh(paintBarGeometry, paintBarMaterial);
        this.paintBar.position.y = 2.5;
        this.paintBar.rotation.x = -Math.PI / 2;
        this.paintBar.scale.x = 0;
        enemyGroup.add(this.paintBar);
        
        // Paint splatters array
        this.paintSplatters = [];
        
        this.mesh = enemyGroup;
        this.mesh.position.copy(this.position);
        scene.add(this.mesh);
    }
    
    update(delta) {
        // Pink team enemies attack green team player, green team enemies attack pink team player
        // If enemy is pink and player is green, or enemy is green and player is pink, attack
        const shouldAttack = (this.isPink && !gameState.player.isPinkTeam) || 
                            (!this.isPink && gameState.player.isPinkTeam);
        
        if (!shouldAttack) {
            // Just wander around randomly
            this.directionChangeTimer -= delta;
            if (this.directionChangeTimer <= 0) {
                const randomDir = new THREE.Vector3(
                    (Math.random() - 0.5) * 2,
                    0,
                    (Math.random() - 0.5) * 2
                ).normalize();
                this.targetDirection.lerp(randomDir, 0.1);
                this.directionChangeTimer = 2 + Math.random() * 3;
            }
            
            this.position.x += this.targetDirection.x * this.speed;
            this.position.z += this.targetDirection.z * this.speed;
            
            // Keep within bounds
            const bounds = 40;
            this.position.x = THREE.MathUtils.clamp(this.position.x, -bounds, bounds);
            this.position.z = THREE.MathUtils.clamp(this.position.z, -bounds, bounds);
            
            this.mesh.position.copy(this.position);
            this.mesh.rotation.y += 0.01; // Slow rotation
            
            // Update paint hits bar
            const paintPercent = this.paintHits / this.maxPaintHits;
            this.paintBar.scale.x = paintPercent;
            return;
        }
        
        // AI: Green team attacks pink team player - Move towards player but keep distance
        const direction = new THREE.Vector3();
        direction.subVectors(gameState.player.position, this.position);
        const distance = direction.length();
        direction.y = 0;
        direction.normalize();
        
        // Keep some distance from player
        if (distance > 8) {
            this.position.x += direction.x * this.speed;
            this.position.z += direction.z * this.speed;
        } else if (distance < 5) {
            this.position.x -= direction.x * this.speed;
            this.position.z -= direction.z * this.speed;
        }
        
        // Random movement variation
        this.directionChangeTimer -= delta;
        if (this.directionChangeTimer <= 0) {
            const randomDir = new THREE.Vector3(
                (Math.random() - 0.5) * 2,
                0,
                (Math.random() - 0.5) * 2
            ).normalize();
            this.targetDirection.lerp(randomDir, 0.1);
            this.directionChangeTimer = 2 + Math.random() * 3;
        }
        
        // Keep within bounds
        const bounds = 40;
        this.position.x = THREE.MathUtils.clamp(this.position.x, -bounds, bounds);
        this.position.z = THREE.MathUtils.clamp(this.position.z, -bounds, bounds);
        
        // Face player
        this.rotation = Math.atan2(
            gameState.player.position.x - this.position.x,
            gameState.player.position.z - this.position.z
        );
        
        this.mesh.position.copy(this.position);
        this.mesh.rotation.y = this.rotation;
        
        // Update paint hits bar
        const paintPercent = this.paintHits / this.maxPaintHits;
        this.paintBar.scale.x = paintPercent;
        
        // Shooting
        this.shootTimer -= delta;
        if (distance < 25 && this.shootTimer <= 0) {
            this.shoot();
            this.shootTimer = 1.5 + Math.random();
        }
    }
    
    shoot() {
        const direction = new THREE.Vector3();
        direction.subVectors(gameState.player.position, this.position);
        direction.y = 0;
        direction.normalize();
        
        // Create bullet - pink team shoots green paint, green team shoots pink paint
        const bulletGeometry = new THREE.SphereGeometry(0.1, 8, 8);
        const bulletColor = this.isPink ? 0x32cd32 : 0xff69b4; // Pink shoots green, green shoots pink
        const bulletMaterial = new THREE.MeshStandardMaterial({
            color: bulletColor,
            emissive: bulletColor,
            emissiveIntensity: 1
        });
        const bullet = new THREE.Mesh(bulletGeometry, bulletMaterial);
        
        const startPos = this.position.clone();
        startPos.y += 1.5;
        bullet.position.copy(startPos);
        
        const velocity = direction.clone().multiplyScalar(0.5);
        bullet.userData = {
            velocity: velocity,
            owner: 'enemy',
            lifetime: 3.0
        };
        
        scene.add(bullet);
        gameState.enemyBullets = gameState.enemyBullets || [];
        gameState.enemyBullets.push(bullet);
    }
    
    hitWithPaint(hitPoint, paintColor = null) {
        this.paintHits++;
        
        // Create paint splatter effect at hit point
        const splatterGeometry = new THREE.CircleGeometry(0.15, 8);
        // Use the paint color that hit them, or default to opposite team color
        const splatterColor = paintColor || (this.isPink ? 0x32cd32 : 0xff69b4);
        const splatterMaterial = new THREE.MeshBasicMaterial({
            color: splatterColor,
            transparent: true,
            opacity: 0.8
        });
        const splatter = new THREE.Mesh(splatterGeometry, splatterMaterial);
        
        // Calculate position relative to enemy mesh
        const localHitPoint = hitPoint.clone().sub(this.position);
        
        // Randomize splatter position slightly for visual variety
        const randomOffset = new THREE.Vector3(
            (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.3,
            (Math.random() - 0.5) * 0.3
        );
        splatter.position.copy(localHitPoint).add(randomOffset);
        
        // Orient splatter to face outward from enemy
        const direction = localHitPoint.clone().normalize();
        splatter.lookAt(splatter.position.clone().add(direction));
        
        this.mesh.add(splatter);
        this.paintSplatters.push(splatter);
        
        // Update paint bar
        const paintPercent = this.paintHits / this.maxPaintHits;
        this.paintBar.scale.x = paintPercent;
        
        // After 3 hits, convert enemy to opposite team
        if (this.paintHits >= this.maxPaintHits) {
            if (this.isPink) {
                this.turnGreen();
            } else {
                this.turnLimegreen();
            }
            gameState.score += 100;
            updateUI();
            return true; // Fully painted
        }
        
        updateUI();
        return false;
    }
    
    turnLimegreen() {
        const limegreen = 0x32cd32;
        // Change body color
        this.bodyMaterial.color.setHex(limegreen);
        this.bodyMaterial.emissive.setHex(limegreen);
        this.bodyMaterial.emissiveIntensity = 0.3;
        
        // Change head color
        this.headMaterial.color.setHex(limegreen);
        this.headMaterial.emissive.setHex(limegreen);
        this.headMaterial.emissiveIntensity = 0.4;
        
        // Change all paint splatters to limegreen (they already are)
        this.paintBar.material.color.setHex(limegreen);
        
        // Increment painted count
        gameState.painted++;
    }
    
    turnGreen() {
        // Convert pink enemy to green team
        this.isPink = false;
        const green = 0x32cd32;
        const darkGreen = 0x228b22;
        
        // Change body color
        this.bodyMaterial.color.setHex(green);
        this.bodyMaterial.emissive.setHex(green);
        this.bodyMaterial.emissiveIntensity = 0.3;
        
        // Change head color
        this.headMaterial.color.setHex(darkGreen);
        this.headMaterial.emissive.setHex(green);
        this.headMaterial.emissiveIntensity = 0.4;
        
        // Change paint bar
        this.paintBar.material.color.setHex(green);
        
        // Update original colors
        this.originalBodyColor = green;
        this.originalHeadColor = darkGreen;
        
        // Increment painted count
        gameState.painted++;
    }
    
    destroy() {
        scene.remove(this.mesh);
        gameState.kills++;
        gameState.score += 100;
        updateUI();
    }
}

// Initialize enemy bullets array
gameState.enemyBullets = [];
// Initialize player bullets array
gameState.playerBullets = [];

// Team Member class for minimap
class TeamMember {
    constructor(x, z, isPink, isPlayer = false) {
        this.position = new THREE.Vector3(x, 1, z);
        this.isPink = isPink;
        this.isPlayer = isPlayer;
        this.velocity = new THREE.Vector3(0, 0, 0);
        this.speed = 0.02;
        this.directionChangeTimer = 0;
        this.targetDirection = new THREE.Vector3(
            (Math.random() - 0.5) * 2,
            0,
            (Math.random() - 0.5) * 2
        ).normalize();
        
        // Create minimap element
        this.minimapElement = document.createElement('div');
        this.minimapElement.className = `team-member ${isPink ? 'pink' : 'green'}`;
        if (isPlayer) {
            this.minimapElement.classList.add('player');
        }
        const minimapCanvas = document.getElementById('minimapCanvas');
        if (minimapCanvas) {
            minimapCanvas.appendChild(this.minimapElement);
        }
    }
    
    update(delta) {
        // Only move if not the player (player is controlled by user)
        if (!this.isPlayer) {
            // Wander around randomly
            this.directionChangeTimer -= delta;
            if (this.directionChangeTimer <= 0) {
                const randomDir = new THREE.Vector3(
                    (Math.random() - 0.5) * 2,
                    0,
                    (Math.random() - 0.5) * 2
                ).normalize();
                this.targetDirection.lerp(randomDir, 0.1);
                this.directionChangeTimer = 2 + Math.random() * 3;
            }
            
            this.position.x += this.targetDirection.x * this.speed;
            this.position.z += this.targetDirection.z * this.speed;
            
            // Keep within bounds
            const bounds = 40;
            this.position.x = THREE.MathUtils.clamp(this.position.x, -bounds, bounds);
            this.position.z = THREE.MathUtils.clamp(this.position.z, -bounds, bounds);
        }
        
        // Update minimap position
        this.updateMinimapPosition();
    }
    
    updateMinimapPosition() {
        if (!this.minimapElement) return;
        
        // Map world coordinates to minimap coordinates
        // World bounds: -40 to 40 (80 units total)
        // Minimap size: 200px
        const worldBounds = 40;
        const minimapSize = 200;
        
        const normalizedX = (this.position.x + worldBounds) / (worldBounds * 2);
        const normalizedZ = (this.position.z + worldBounds) / (worldBounds * 2);
        
        const x = normalizedX * minimapSize;
        const y = normalizedZ * minimapSize;
        
        this.minimapElement.style.left = `${x}px`;
        this.minimapElement.style.top = `${y}px`;
    }
    
    destroy() {
        if (this.minimapElement && this.minimapElement.parentNode) {
            this.minimapElement.parentNode.removeChild(this.minimapElement);
        }
    }
}

// Initialize team members array
gameState.teamMembers = [];

// Create enemies
function spawnEnemies(count = 5) {
    const pinkCount = Math.floor(count / 2); // Half pink, half green
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 / count) * i;
        const distance = 15 + Math.random() * 10;
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        const isPink = i < pinkCount; // First half are pink
        gameState.enemies.push(new Enemy(x, z, isPink));
    }
}

// Create team members
function spawnTeamMembers() {
    // Create player team member (green, isPlayer = true)
    const playerMember = new TeamMember(0, 0, false, true);
    gameState.teamMembers.push(playerMember);
    gameState.playerTeamMember = playerMember; // Store reference to player's team member
    
    // Create 2 green team members
    for (let i = 0; i < 2; i++) {
        const angle = (Math.PI * 2 / 2) * i;
        const distance = 8 + Math.random() * 5;
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        gameState.teamMembers.push(new TeamMember(x, z, false, false));
    }
    
    // Create 3 pink team members
    for (let i = 0; i < 3; i++) {
        const angle = (Math.PI * 2 / 3) * i + Math.PI; // Spread them on opposite side
        const distance = 12 + Math.random() * 8;
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        gameState.teamMembers.push(new TeamMember(x, z, true, false));
    }
}

// Shooting function - Launch paint
function shoot() {
    const now = Date.now() / 1000;
    // Infinite ammo - only check fire rate
    if (now - gameState.weapon.lastShot < gameState.weapon.fireRate) {
        return;
    }
    
    gameState.weapon.lastShot = now;
    gameState.weapon.targetRecoil += 0.05;
    
    // Muzzle flash
    muzzleFlash.material.opacity = 1;
    setTimeout(() => {
        muzzleFlash.material.opacity = 0;
    }, 50);
    
    // Weapon animation
    weaponHolder.position.z += 0.1;
    weaponHolder.rotation.x += 0.1;
    
    // Create paint ball projectile
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    
    const paintBallGeometry = new THREE.SphereGeometry(0.08, 8, 8);
    // Use pink color if player is on pink team, otherwise limegreen
    const paintColor = gameState.player.isPinkTeam ? 0xff69b4 : 0x32cd32;
    const paintBallMaterial = new THREE.MeshStandardMaterial({
        color: paintColor,
        emissive: paintColor,
        emissiveIntensity: 0.8,
        roughness: 0.3,
        metalness: 0.1
    });
    const paintBall = new THREE.Mesh(paintBallGeometry, paintBallMaterial);
    
    // Position paint ball at camera position, slightly forward
    paintBall.position.copy(camera.position);
    paintBall.position.add(direction.multiplyScalar(0.5));
    
    // Set velocity in the direction the camera is facing
    const speed = 2.0;
    paintBall.userData = {
        velocity: direction.clone().multiplyScalar(speed),
        lifetime: 2.0,
        type: 'paint'
    };
    
    scene.add(paintBall);
    gameState.playerBullets.push(paintBall);
    
    updateUI();
}

// Reload function
function reload() {
    if (gameState.weapon.ammo >= gameState.weapon.maxAmmo) return;
    if (gameState.weapon.reserveAmmo <= 0) return;
    
    const needed = gameState.weapon.maxAmmo - gameState.weapon.ammo;
    const reloadAmount = Math.min(needed, gameState.weapon.reserveAmmo);
    
    gameState.weapon.ammo += reloadAmount;
    gameState.weapon.reserveAmmo -= reloadAmount;
    updateUI();
}

// Input handling
window.addEventListener('keydown', (e) => {
    gameState.keys[e.code] = true;
    if (e.code === 'Space' && gameState.player.onGround) {
        gameState.player.velocity.y = gameState.player.jumpForce;
        gameState.player.onGround = false;
    }
    if (e.code === 'KeyR') {
        reload();
    }
});

window.addEventListener('keyup', (e) => {
    gameState.keys[e.code] = false;
});

let isShooting = false;
renderer.domElement.addEventListener('mousedown', (e) => {
    if (e.button === 0 && gameState.pointerLocked) {
        isShooting = true;
    }
    if (!gameState.pointerLocked && gameState.gameStarted) {
        renderer.domElement.requestPointerLock();
    }
});

renderer.domElement.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
        isShooting = false;
    }
});

document.addEventListener('pointerlockchange', () => {
    gameState.pointerLocked = document.pointerLockElement === renderer.domElement;
    const crosshair = document.getElementById('crosshair');
    if (crosshair) {
        crosshair.style.display = (gameState.gameStarted && (gameState.pointerLocked || isMobile)) ? 'block' : 'none';
    }
});

document.addEventListener('mousemove', (e) => {
    if (gameState.pointerLocked) {
        gameState.camera.rotationY -= e.movementX * 0.002;
        gameState.camera.rotationX -= e.movementY * 0.002;
        gameState.camera.rotationX = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, gameState.camera.rotationX));
    }
});

// Mobile touch controls
const touchState = {
    joystickActive: false,
    joystickTouchId: null,
    joystickOffset: { x: 0, y: 0 },
    cameraTouchActive: false,
    cameraTouchId: null,
    lastCameraTouch: { x: 0, y: 0 }
};

const joystickContainer = document.getElementById('joystickContainer');
const joystickKnob = document.getElementById('joystickKnob');

if (joystickContainer && joystickKnob) {
    const joystickRect = joystickContainer.getBoundingClientRect();
    const joystickRadius = joystickRect.width / 2;
    const knobRadius = 25;
    const maxDistance = joystickRadius - knobRadius - 10;

    function updateJoystickPosition(clientX, clientY) {
        const rect = joystickContainer.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        
        const deltaX = clientX - centerX;
        const deltaY = clientY - centerY;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        
        if (distance > maxDistance) {
            const angle = Math.atan2(deltaY, deltaX);
            touchState.joystickOffset.x = Math.cos(angle) * maxDistance;
            touchState.joystickOffset.y = Math.sin(angle) * maxDistance;
        } else {
            touchState.joystickOffset.x = deltaX;
            touchState.joystickOffset.y = deltaY;
        }
        
        joystickKnob.style.transform = `translate(calc(-50% + ${touchState.joystickOffset.x}px), calc(-50% + ${touchState.joystickOffset.y}px))`;
        
        const normalizedX = touchState.joystickOffset.x / maxDistance;
        const normalizedY = touchState.joystickOffset.y / maxDistance;
        
        gameState.keys['KeyW'] = normalizedY < -0.3;
        gameState.keys['KeyS'] = normalizedY > 0.3;
        gameState.keys['KeyA'] = normalizedX < -0.3;
        gameState.keys['KeyD'] = normalizedX > 0.3;
    }

    function resetJoystick() {
        touchState.joystickActive = false;
        touchState.joystickTouchId = null;
        touchState.joystickOffset = { x: 0, y: 0 };
        joystickKnob.style.transform = 'translate(-50%, -50%)';
        gameState.keys['KeyW'] = false;
        gameState.keys['KeyS'] = false;
        gameState.keys['KeyA'] = false;
        gameState.keys['KeyD'] = false;
    }

    joystickContainer.addEventListener('touchstart', (e) => {
        if (!gameState.gameStarted) return;
        e.preventDefault();
        const touch = e.touches[0];
        touchState.joystickActive = true;
        touchState.joystickTouchId = touch.identifier;
        updateJoystickPosition(touch.clientX, touch.clientY);
    });

    joystickContainer.addEventListener('touchmove', (e) => {
        if (!touchState.joystickActive) return;
        e.preventDefault();
        const touch = Array.from(e.touches).find(t => t.identifier === touchState.joystickTouchId);
        if (touch) {
            updateJoystickPosition(touch.clientX, touch.clientY);
        }
    });

    joystickContainer.addEventListener('touchend', (e) => {
        if (!touchState.joystickActive) return;
        const touch = Array.from(e.changedTouches).find(t => t.identifier === touchState.joystickTouchId);
        if (touch) {
            resetJoystick();
        }
    });

    joystickContainer.addEventListener('touchcancel', () => {
        resetJoystick();
    });
}

const cameraTouchArea = document.getElementById('cameraTouchArea');

if (cameraTouchArea) {
    cameraTouchArea.addEventListener('touchstart', (e) => {
        if (!gameState.gameStarted) return;
        e.preventDefault();
        const touch = e.touches[0];
        touchState.cameraTouchActive = true;
        touchState.cameraTouchId = touch.identifier;
        touchState.lastCameraTouch = { x: touch.clientX, y: touch.clientY };
    });

    cameraTouchArea.addEventListener('touchmove', (e) => {
        if (!touchState.cameraTouchActive || !gameState.gameStarted) return;
        e.preventDefault();
        const touch = Array.from(e.touches).find(t => t.identifier === touchState.cameraTouchId);
        if (touch) {
            const deltaX = touch.clientX - touchState.lastCameraTouch.x;
            const deltaY = touch.clientY - touchState.lastCameraTouch.y;
            
            gameState.camera.rotationY -= deltaX * 0.003;
            gameState.camera.rotationX -= deltaY * 0.003;
            gameState.camera.rotationX = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, gameState.camera.rotationX));
            
            touchState.lastCameraTouch = { x: touch.clientX, y: touch.clientY };
        }
    });

    cameraTouchArea.addEventListener('touchend', (e) => {
        const touch = Array.from(e.changedTouches).find(t => t.identifier === touchState.cameraTouchId);
        if (touch) {
            touchState.cameraTouchActive = false;
            touchState.cameraTouchId = null;
        }
    });

    cameraTouchArea.addEventListener('touchcancel', () => {
        touchState.cameraTouchActive = false;
        touchState.cameraTouchId = null;
    });
}

const shootButton = document.getElementById('shootButton');
const jumpButton = document.getElementById('jumpButton');

if (shootButton) {
    shootButton.addEventListener('touchstart', (e) => {
        if (!gameState.gameStarted) return;
        e.preventDefault();
        isShooting = true;
    });

    shootButton.addEventListener('touchend', (e) => {
        e.preventDefault();
        isShooting = false;
    });

    shootButton.addEventListener('touchcancel', () => {
        isShooting = false;
    });
}

if (jumpButton) {
    jumpButton.addEventListener('touchstart', (e) => {
        if (!gameState.gameStarted) return;
        e.preventDefault();
        if (gameState.player.onGround) {
            gameState.player.velocity.y = gameState.player.jumpForce;
            gameState.player.onGround = false;
        }
    });
}

// Collision detection
function checkCollisions() {
    gameState.player.onGround = false;

    for (const platform of platforms) {
        const playerBottom = gameState.player.position.y - 1.6;
        const playerTop = gameState.player.position.y + 0.2;
        const playerRadius = 0.3;

        if (gameState.player.position.x + playerRadius > platform.bounds.minX &&
            gameState.player.position.x - playerRadius < platform.bounds.maxX &&
            gameState.player.position.z + playerRadius > platform.bounds.minZ &&
            gameState.player.position.z - playerRadius < platform.bounds.maxZ) {

            if (playerBottom <= platform.bounds.maxY &&
                playerBottom >= platform.bounds.minY &&
                gameState.player.velocity.y <= 0) {
                gameState.player.position.y = platform.bounds.maxY + 1.6;
                gameState.player.velocity.y = 0;
                gameState.player.onGround = true;
            }
        }
    }
}

// Update camera position (first person)
function updateCamera() {
    // Camera follows player position at eye level
    camera.position.copy(gameState.player.position);
    camera.position.y += 0.1; // Slight head bob
    
    // Apply rotations
    camera.rotation.order = 'YXZ';
    camera.rotation.y = gameState.camera.rotationY;
    camera.rotation.x = gameState.camera.rotationX;
    
    // Weapon recoil animation
    gameState.weapon.recoil += (gameState.weapon.targetRecoil - gameState.weapon.recoil) * 0.3;
    gameState.weapon.targetRecoil *= 0.9;
    
    weaponHolder.position.z = -0.5 + gameState.weapon.recoil;
    weaponHolder.rotation.x = gameState.weapon.recoil * 2;
    
    // Weapon idle animation
    const time = Date.now() * 0.001;
    weaponHolder.position.y = -0.2 + Math.sin(time * 2) * 0.02;
    weaponHolder.rotation.z = Math.sin(time * 1.5) * 0.02;
}

// Player visual representation for paint splatters
let playerVisualGroup = null;

function createPlayerVisual() {
    if (playerVisualGroup) return playerVisualGroup;
    
    playerVisualGroup = new THREE.Group();
    // Create a simple capsule to represent the player visually
    const playerGeometry = new THREE.CapsuleGeometry(0.4, 1.6, 8, 16);
    const playerMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.1,
        visible: false // Hidden, only used for paint splatters
    });
    const playerMesh = new THREE.Mesh(playerGeometry, playerMaterial);
    playerMesh.position.y = 1.6;
    playerVisualGroup.add(playerMesh);
    scene.add(playerVisualGroup);
    return playerVisualGroup;
}

// Function to handle player being hit with paint
function hitPlayerWithPaint(hitPoint) {
    if (gameState.player.isPinkTeam) return; // Already converted
    
    gameState.player.paintHits++;
    
    // Create visual representation if not exists
    const playerVisual = createPlayerVisual();
    
    // Create paint splatter effect
    const splatterGeometry = new THREE.CircleGeometry(0.2, 8);
    const splatterMaterial = new THREE.MeshBasicMaterial({
        color: 0xff69b4, // Pink
        transparent: true,
        opacity: 0.9
    });
    const splatter = new THREE.Mesh(splatterGeometry, splatterMaterial);
    
    // Calculate position relative to player (in local space of playerVisual)
    const localHitPoint = hitPoint.clone().sub(gameState.player.position);
    
    // Randomize splatter position slightly
    const randomOffset = new THREE.Vector3(
        (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 0.4
    );
    splatter.position.copy(localHitPoint).add(randomOffset);
    
    // Orient splatter to face outward from player
    const direction = localHitPoint.clone().normalize();
    if (direction.length() > 0.01) {
        splatter.lookAt(splatter.position.clone().add(direction));
    }
    
    playerVisual.add(splatter);
    gameState.player.paintSplatters.push(splatter);
    
    // After 3 hits, convert player to pink team
    if (gameState.player.paintHits >= gameState.player.maxPaintHits) {
        convertPlayerToPinkTeam();
    }
    
    updateUI();
}

// Convert player to pink team
function convertPlayerToPinkTeam() {
    gameState.player.isPinkTeam = true;
    
    // Change weapon color to pink
    if (rifleBody && rifleBody.material) {
        rifleBody.material.color.setHex(0xff69b4);
    }
    if (rifleBarrel && rifleBarrel.material) {
        rifleBarrel.material.color.setHex(0xff1493);
    }
    
    // Change paint ball color to pink
    // This will be handled in the shoot function
    
    // Update all paint splatters to be more visible
    gameState.player.paintSplatters.forEach(splatter => {
        if (splatter.material) {
            splatter.material.opacity = 1.0;
        }
    });
    
    // Show message or update UI
    console.log('You have been converted to the Pink Team!');
}

// Update enemy bullets
function updateEnemyBullets(delta) {
    if (!gameState.enemyBullets) return;
    
    for (let i = gameState.enemyBullets.length - 1; i >= 0; i--) {
        const bullet = gameState.enemyBullets[i];
        const data = bullet.userData;
        
        bullet.position.add(data.velocity.clone().multiplyScalar(delta * 60));
        
        data.lifetime -= delta;
        if (data.lifetime <= 0) {
            scene.remove(bullet);
            gameState.enemyBullets.splice(i, 1);
            continue;
        }
        
        // Check collision with player
        const distance = bullet.position.distanceTo(gameState.player.position);
        if (distance < 1) {
            // Player hit with pink paint
            hitPlayerWithPaint(bullet.position.clone());
            scene.remove(bullet);
            gameState.enemyBullets.splice(i, 1);
            continue;
        }
        
        // Check collision with ground
        if (bullet.position.y <= 0.5) {
            scene.remove(bullet);
            gameState.enemyBullets.splice(i, 1);
            continue;
        }
    }
}

// Update player bullets
function updatePlayerBullets(delta) {
    if (!gameState.playerBullets) return;
    
    for (let i = gameState.playerBullets.length - 1; i >= 0; i--) {
        const bullet = gameState.playerBullets[i];
        const data = bullet.userData;
        
        // Move bullet forward
        bullet.position.add(data.velocity.clone().multiplyScalar(delta * 60));
        
        // Decrease lifetime
        data.lifetime -= delta;
        if (data.lifetime <= 0) {
            scene.remove(bullet);
            bullet.geometry.dispose();
            bullet.material.dispose();
            gameState.playerBullets.splice(i, 1);
            continue;
        }
        
        // Check collision with enemies
        for (let j = 0; j < gameState.enemies.length; j++) {
            const enemy = gameState.enemies[j];
            const distance = bullet.position.distanceTo(enemy.position);
            if (distance < 1) {
                // Hit enemy with paint - get paint color from bullet material
                const hitPoint = bullet.position.clone();
                const paintColor = bullet.material.color.getHex();
                const fullyPainted = enemy.hitWithPaint(hitPoint, paintColor);
                
                scene.remove(bullet);
                bullet.geometry.dispose();
                bullet.material.dispose();
                gameState.playerBullets.splice(i, 1);
                break;
            }
        }
        
        // Check collision with ground
        if (bullet.position.y <= 0.5) {
            scene.remove(bullet);
            bullet.geometry.dispose();
            bullet.material.dispose();
            gameState.playerBullets.splice(i, 1);
            continue;
        }
        
        // Check if bullet went too far
        const distanceFromPlayer = bullet.position.distanceTo(gameState.player.position);
        if (distanceFromPlayer > 100) {
            scene.remove(bullet);
            bullet.geometry.dispose();
            bullet.material.dispose();
            gameState.playerBullets.splice(i, 1);
            continue;
        }
    }
}

// Update UI
function updateUI() {
    document.getElementById('score').textContent = gameState.score;
    document.getElementById('enemies').textContent = gameState.enemies.length;
    document.getElementById('kills').textContent = gameState.painted;
    
    // Ammo display - infinite
    const ammoDisplay = document.getElementById('ammo');
    if (ammoDisplay) {
        ammoDisplay.textContent = '∞';
    }
    
    // Update team bar to show paint hits instead
    const healthFill = document.getElementById('healthFill');
    if (healthFill) {
        if (gameState.player.isPinkTeam) {
            // Show pink when converted to pink team
            healthFill.style.background = 'linear-gradient(90deg, #ff69b4, #ff1493)';
            healthFill.style.width = '100%';
        } else {
            // Show green team bar depleting as pink paint hits accumulate
            const paintPercent = (gameState.player.paintHits / gameState.player.maxPaintHits) * 100;
            healthFill.style.background = 'linear-gradient(90deg, #32cd32, #228b22)';
            healthFill.style.width = (100 - paintPercent) + '%';
        }
    }
}

// Start screen
document.getElementById('startButton').addEventListener('click', () => {
    document.getElementById('startScreen').style.display = 'none';
    gameState.gameStarted = true;
    spawnEnemies(5);
    spawnTeamMembers();
    if (!isMobile) {
        renderer.domElement.requestPointerLock();
    }
    const crosshair = document.getElementById('crosshair');
    if (crosshair) {
        crosshair.style.display = (isMobile || gameState.pointerLocked) ? 'block' : 'none';
    }
});

// Game loop
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    
    if (!gameState.gameStarted) {
        renderer.render(scene, camera);
        return;
    }
    
    const delta = clock.getDelta();
    
    // Shooting
    if (isShooting && (gameState.pointerLocked || isMobile)) {
        shoot();
    }

    // Movement
    const moveDirection = new THREE.Vector3();

    if (gameState.keys['KeyW']) moveDirection.z -= 1;
    if (gameState.keys['KeyS']) moveDirection.z += 1;
    if (gameState.keys['KeyA']) moveDirection.x -= 1;
    if (gameState.keys['KeyD']) moveDirection.x += 1;

    if (moveDirection.length() > 0) {
        moveDirection.normalize();
        const angle = gameState.camera.rotationY;
        const forward = new THREE.Vector3(-Math.sin(angle), 0, -Math.cos(angle));
        const right = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
        const worldMoveDirection = new THREE.Vector3();
        worldMoveDirection.addScaledVector(forward, moveDirection.z);
        worldMoveDirection.addScaledVector(right, moveDirection.x);
        worldMoveDirection.normalize();
        gameState.player.position.x += worldMoveDirection.x * gameState.player.speed;
        gameState.player.position.z += worldMoveDirection.z * gameState.player.speed;
    }

    // Gravity
    gameState.player.velocity.y += gameState.gravity;
    gameState.player.position.y += gameState.player.velocity.y;

    // Collisions
    checkCollisions();

    // Prevent falling
    if (gameState.player.position.y < -10) {
        gameState.player.position.set(0, 5, 0);
        gameState.player.velocity.set(0, 0, 0);
    }

    // Update enemies
    gameState.enemies.forEach(enemy => enemy.update(delta));

    // Update enemy bullets
    updateEnemyBullets(delta);

    // Update player bullets
    updatePlayerBullets(delta);

    // Update team members
    if (gameState.teamMembers) {
        // Update player's team member position to match player
        if (gameState.playerTeamMember) {
            gameState.playerTeamMember.position.copy(gameState.player.position);
            gameState.playerTeamMember.updateMinimapPosition();
        }
        
        // Update other team members
        gameState.teamMembers.forEach(member => {
            if (!member.isPlayer) {
                member.update(delta);
            }
        });
    }

    // Update camera
    updateCamera();
    
    // Update player visual position
    if (playerVisualGroup) {
        playerVisualGroup.position.copy(gameState.player.position);
    }

    // Spawn more enemies if needed
    if (gameState.enemies.length < 3 && Math.random() < 0.01) {
        const angle = Math.random() * Math.PI * 2;
        const distance = 20 + Math.random() * 10;
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        // Randomly spawn pink or green
        const isPink = Math.random() < 0.5;
        gameState.enemies.push(new Enemy(x, z, isPink));
    }

    // Render
    renderer.render(scene, camera);
}

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Start game
animate();
