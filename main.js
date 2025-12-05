import * as THREE from 'three';

// Game state
const gameState = {
    player: {
        position: new THREE.Vector3(0, 1, 0),
        velocity: new THREE.Vector3(0, 0, 0),
        speed: 0.15,
        jumpForce: 0.4,
        onGround: false,
        rotation: 0,
        health: 100
    },
    camera: {
        distance: 8,
        height: 3,
        rotationY: 0,
        rotationX: 0.3
    },
    keys: {},
    mouse: { x: 0, y: 0 },
    gravity: -0.015,
    pointerLocked: false,
    score: 0,
    paintProjectiles: [],
    enemies: [],
    paintSplats: [],
    paintCoverage: 0,
    gameStarted: false
};

// Player colors
const PLAYER_COLOR = 0xff6b9d; // Pink
const ENEMY_COLOR = 0x4ecdc4; // Cyan

// Scene setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2a3a);
scene.fog = new THREE.Fog(0x2a2a3a, 30, 100);

// Camera setup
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
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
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

// Create ground with paintable texture
const groundSize = 100;
const groundSegments = 100;
const groundGeometry = new THREE.PlaneGeometry(groundSize, groundSize, groundSegments, groundSegments);

// Initialize paint texture with transparent base
const paintTextureData = new Uint8Array(groundSegments * groundSegments * 4);
for (let i = 0; i < paintTextureData.length; i += 4) {
    paintTextureData[i] = 74;     // R (base color)
    paintTextureData[i + 1] = 74; // G
    paintTextureData[i + 2] = 90; // B
    paintTextureData[i + 3] = 255; // A
}

const paintTexture = new THREE.DataTexture(
    paintTextureData,
    groundSegments,
    groundSegments,
    THREE.RGBAFormat
);
paintTexture.needsUpdate = true;

const groundMaterial = new THREE.MeshStandardMaterial({
    map: paintTexture,
    roughness: 0.8
});
const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0;
ground.receiveShadow = true;
scene.add(ground);

// Paint coverage data
const paintData = new Array(groundSegments * groundSegments).fill(0); // 0 = no paint, 1 = player paint, 2 = enemy paint

// Platforms
const platforms = [];

function createPlatform(x, y, z, width, height, depth, color = 0x6a6a7a) {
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

// Create colorful platforms
createPlatform(5, 1, 0, 4, 0.5, 4, 0xff6b9d);
createPlatform(10, 2, 5, 4, 0.5, 4, 0x4ecdc4);
createPlatform(0, 1.5, -8, 6, 0.5, 4, 0xffe66d);
createPlatform(-8, 2.5, -5, 4, 0.5, 4, 0x95e1d3);
createPlatform(-5, 1, 8, 5, 0.5, 5, 0xff6b9d);
createPlatform(8, 3, -8, 4, 0.5, 4, 0x4ecdc4);
createPlatform(15, 1.5, -10, 5, 0.5, 5, 0xffe66d);
createPlatform(-15, 2, 10, 4, 0.5, 4, 0x95e1d3);
createPlatform(-12, 3, -12, 4, 0.5, 4, 0xff6b9d);
createPlatform(18, 2.5, 8, 5, 0.5, 4, 0x4ecdc4);

// Add ground as a platform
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

// Create boundary walls to prevent falling off the map
const wallHeight = 5;
const wallThickness = 1;
const wallColor = 0x4a4a5a;
const wallSegments = 100; // Resolution for wall paint textures

// Helper function to create paintable wall texture
function createWallPaintTexture(width, height) {
    const textureData = new Uint8Array(width * height * 4);
    for (let i = 0; i < textureData.length; i += 4) {
        textureData[i] = (wallColor >> 16) & 0xff;     // R
        textureData[i + 1] = (wallColor >> 8) & 0xff;   // G
        textureData[i + 2] = wallColor & 0xff;          // B
        textureData[i + 3] = 255;                        // A
    }
    const texture = new THREE.DataTexture(
        textureData,
        width,
        height,
        THREE.RGBAFormat
    );
    texture.needsUpdate = true;
    return texture;
}

// Helper function to create paintable wall material
function createWallMaterial(texture) {
    return new THREE.MeshStandardMaterial({ 
        map: texture,
        roughness: 0.8,
        metalness: 0.2
    });
}

// Store walls and their paint data
const walls = [];

// Helper function to create a paintable wall
function createPaintableWall(geometry, position, bounds, name) {
    // Calculate texture dimensions based on wall orientation
    let textureWidth, textureHeight;
    const scaleFactor = 10; // Pixels per unit
    
    if (name === 'north' || name === 'south') {
        // Horizontal walls: width is along X-axis
        textureWidth = Math.floor((bounds.maxX - bounds.minX) * scaleFactor);
        textureHeight = Math.floor(wallHeight * scaleFactor);
    } else {
        // Vertical walls: width is along Z-axis
        textureWidth = Math.floor((bounds.maxZ - bounds.minZ) * scaleFactor);
        textureHeight = Math.floor(wallHeight * scaleFactor);
    }
    
    const paintTexture = createWallPaintTexture(textureWidth, textureHeight);
    const material = createWallMaterial(paintTexture);
    const wall = new THREE.Mesh(geometry, material);
    wall.position.copy(position);
    wall.castShadow = true;
    wall.receiveShadow = true;
    
    // Store wall data for painting
    const wallData = {
        mesh: wall,
        bounds: bounds,
        texture: paintTexture,
        textureWidth: textureWidth,
        textureHeight: textureHeight,
        paintData: new Array(textureWidth * textureHeight).fill(0),
        name: name
    };
    walls.push(wallData);
    
    return wall;
}

// North wall (positive Z)
const northWallGeometry = new THREE.BoxGeometry(groundSize + wallThickness * 2, wallHeight, wallThickness);
const northWallBounds = {
    minX: -groundSize / 2 - wallThickness,
    maxX: groundSize / 2 + wallThickness,
    minY: 0,
    maxY: wallHeight,
    minZ: groundSize / 2,
    maxZ: groundSize / 2 + wallThickness
};
const northWall = createPaintableWall(
    northWallGeometry,
    new THREE.Vector3(0, wallHeight / 2, groundSize / 2 + wallThickness / 2),
    northWallBounds,
    'north'
);
scene.add(northWall);
platforms.push({
    mesh: northWall,
    bounds: northWallBounds
});

// South wall (negative Z)
const southWallGeometry = new THREE.BoxGeometry(groundSize + wallThickness * 2, wallHeight, wallThickness);
const southWallBounds = {
    minX: -groundSize / 2 - wallThickness,
    maxX: groundSize / 2 + wallThickness,
    minY: 0,
    maxY: wallHeight,
    minZ: -groundSize / 2 - wallThickness,
    maxZ: -groundSize / 2
};
const southWall = createPaintableWall(
    southWallGeometry,
    new THREE.Vector3(0, wallHeight / 2, -groundSize / 2 - wallThickness / 2),
    southWallBounds,
    'south'
);
scene.add(southWall);
platforms.push({
    mesh: southWall,
    bounds: southWallBounds
});

// East wall (positive X)
const eastWallGeometry = new THREE.BoxGeometry(wallThickness, wallHeight, groundSize);
const eastWallBounds = {
    minX: groundSize / 2,
    maxX: groundSize / 2 + wallThickness,
    minY: 0,
    maxY: wallHeight,
    minZ: -groundSize / 2,
    maxZ: groundSize / 2
};
const eastWall = createPaintableWall(
    eastWallGeometry,
    new THREE.Vector3(groundSize / 2 + wallThickness / 2, wallHeight / 2, 0),
    eastWallBounds,
    'east'
);
scene.add(eastWall);
platforms.push({
    mesh: eastWall,
    bounds: eastWallBounds
});

// West wall (negative X)
const westWallGeometry = new THREE.BoxGeometry(wallThickness, wallHeight, groundSize);
const westWallBounds = {
    minX: -groundSize / 2 - wallThickness,
    maxX: -groundSize / 2,
    minY: 0,
    maxY: wallHeight,
    minZ: -groundSize / 2,
    maxZ: groundSize / 2
};
const westWall = createPaintableWall(
    westWallGeometry,
    new THREE.Vector3(-groundSize / 2 - wallThickness / 2, wallHeight / 2, 0),
    westWallBounds,
    'west'
);
scene.add(westWall);
platforms.push({
    mesh: westWall,
    bounds: westWallBounds
});

// Player
const playerGeometry = new THREE.CapsuleGeometry(0.5, 1.5, 8, 16);
const playerMaterial = new THREE.MeshStandardMaterial({ 
    color: PLAYER_COLOR,
    emissive: PLAYER_COLOR,
    emissiveIntensity: 0.3
});
const player = new THREE.Mesh(playerGeometry, playerMaterial);
player.castShadow = true;
scene.add(player);

// Player weapon
const weaponGroup = new THREE.Group();
const weaponGeometry = new THREE.CylinderGeometry(0.1, 0.15, 1, 8);
const weaponMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 });
const weapon = new THREE.Mesh(weaponGeometry, weaponMaterial);
weapon.rotation.x = Math.PI / 2;
weapon.position.set(0.6, 0.3, 0);
weaponGroup.add(weapon);
player.add(weaponGroup);

// Ground marker to show where shots will land
const markerGeometry = new THREE.RingGeometry(0.3, 0.5, 16);
const markerMaterial = new THREE.MeshStandardMaterial({
    color: PLAYER_COLOR,
    emissive: PLAYER_COLOR,
    emissiveIntensity: 0.6,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.7
});
const groundMarker = new THREE.Mesh(markerGeometry, markerMaterial);
groundMarker.rotation.x = -Math.PI / 2;
groundMarker.position.y = 0.1;
groundMarker.visible = false;
scene.add(groundMarker);

// Raycaster for finding landing point
const aimRaycaster = new THREE.Raycaster();

// Shooting
let shootCooldown = 0;
const shootRate = 5; // shots per second

function shootPaint() {
    if (shootCooldown > 0) return;
    
    shootCooldown = 1 / shootRate;
    
    const raycaster = new THREE.Raycaster();
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    
    const projectileGeometry = new THREE.SphereGeometry(0.15, 8, 8);
    const projectileMaterial = new THREE.MeshStandardMaterial({
        color: PLAYER_COLOR,
        emissive: PLAYER_COLOR,
        emissiveIntensity: 0.8
    });
    const projectile = new THREE.Mesh(projectileGeometry, projectileMaterial);
    
    const startPos = player.position.clone();
    startPos.y += 1;
    projectile.position.copy(startPos);
    
    const velocity = direction.clone().multiplyScalar(0.8);
    projectile.userData = {
        velocity: velocity,
        color: PLAYER_COLOR,
        owner: 'player',
        lifetime: 2.0
    };
    
    scene.add(projectile);
    gameState.paintProjectiles.push(projectile);
}

// Enemy class
class Enemy {
    constructor(x, z) {
        this.position = new THREE.Vector3(x, 1, z);
        this.velocity = new THREE.Vector3(0, 0, 0);
        this.rotation = Math.random() * Math.PI * 2;
        this.speed = 0.05;
        this.health = 3;
        this.shootTimer = 0;
        this.directionChangeTimer = 0;
        this.targetDirection = new THREE.Vector3(
            (Math.random() - 0.5) * 2,
            0,
            (Math.random() - 0.5) * 2
        ).normalize();
        
        const enemyGeometry = new THREE.CapsuleGeometry(0.5, 1.5, 8, 16);
        const enemyMaterial = new THREE.MeshStandardMaterial({
            color: ENEMY_COLOR,
            emissive: ENEMY_COLOR,
            emissiveIntensity: 0.3
        });
        this.mesh = new THREE.Mesh(enemyGeometry, enemyMaterial);
        this.mesh.castShadow = true;
        this.mesh.position.copy(this.position);
        scene.add(this.mesh);
    }
    
    update(delta) {
        // Movement
        this.directionChangeTimer -= delta;
        if (this.directionChangeTimer <= 0) {
            this.targetDirection = new THREE.Vector3(
                (Math.random() - 0.5) * 2,
                0,
                (Math.random() - 0.5) * 2
            ).normalize();
            this.directionChangeTimer = 2 + Math.random() * 3;
        }
        
        this.position.x += this.targetDirection.x * this.speed;
        this.position.z += this.targetDirection.z * this.speed;
        
        // Keep within bounds (accounting for enemy radius)
        const enemyRadius = 0.5;
        const bounds = groundSize / 2 - enemyRadius;
        if (Math.abs(this.position.x) > bounds) {
            this.targetDirection.x *= -1;
            this.position.x = THREE.MathUtils.clamp(this.position.x, -bounds, bounds);
        }
        if (Math.abs(this.position.z) > bounds) {
            this.targetDirection.z *= -1;
            this.position.z = THREE.MathUtils.clamp(this.position.z, -bounds, bounds);
        }
        
        this.rotation = Math.atan2(this.targetDirection.x, this.targetDirection.z);
        this.mesh.position.copy(this.position);
        this.mesh.rotation.y = this.rotation;
        
        // Shooting
        this.shootTimer -= delta;
        const distanceToPlayer = this.position.distanceTo(gameState.player.position);
        if (distanceToPlayer < 20 && this.shootTimer <= 0) {
            this.shoot();
            this.shootTimer = 1.5 + Math.random();
        }
    }
    
    shoot() {
        const direction = new THREE.Vector3();
        direction.subVectors(gameState.player.position, this.position);
        direction.y = 0;
        direction.normalize();
        
        const projectileGeometry = new THREE.SphereGeometry(0.15, 8, 8);
        const projectileMaterial = new THREE.MeshStandardMaterial({
            color: ENEMY_COLOR,
            emissive: ENEMY_COLOR,
            emissiveIntensity: 0.8
        });
        const projectile = new THREE.Mesh(projectileGeometry, projectileMaterial);
        
        const startPos = this.position.clone();
        startPos.y += 1;
        projectile.position.copy(startPos);
        
        const velocity = direction.clone().multiplyScalar(0.6);
        projectile.userData = {
            velocity: velocity,
            color: ENEMY_COLOR,
            owner: 'enemy',
            lifetime: 2.0
        };
        
        scene.add(projectile);
        gameState.paintProjectiles.push(projectile);
    }
    
    takeDamage(amount) {
        this.health -= amount;
        if (this.health <= 0) {
            this.destroy();
            return true;
        }
        return false;
    }
    
    destroy() {
        scene.remove(this.mesh);
        gameState.score += 100;
        updateUI();
    }
}

// Create enemies
function spawnEnemies(count = 5) {
    for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 / count) * i;
        const distance = 15 + Math.random() * 10;
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        gameState.enemies.push(new Enemy(x, z));
    }
}

// Paint splat creation
function createPaintSplat(position, color, owner) {
    const splatGeometry = new THREE.CircleGeometry(1, 16);
    const splatMaterial = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 0.5,
        side: THREE.DoubleSide
    });
    const splat = new THREE.Mesh(splatGeometry, splatMaterial);
    splat.rotation.x = -Math.PI / 2;
    splat.position.copy(position);
    splat.position.y = 0.01;
    scene.add(splat);
    gameState.paintSplats.push({ mesh: splat, owner });
    
    // Update paint coverage texture
    updatePaintCoverage(position, owner);
}

function updatePaintCoverage(position, owner) {
    const gridX = Math.floor((position.x + groundSize / 2) / groundSize * groundSegments);
    const gridZ = Math.floor((position.z + groundSize / 2) / groundSize * groundSegments);
    
    const radius = 4;
    for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
            const x = gridX + dx;
            const z = gridZ + dz;
            if (x >= 0 && x < groundSegments && z >= 0 && z < groundSegments) {
                const dist = Math.sqrt(dx * dx + dz * dz);
                if (dist <= radius) {
                    const index = z * groundSegments + x;
                    const oldOwner = paintData[index];
                    paintData[index] = owner === 'player' ? 1 : 2;
                    
                    // Update texture with smooth blending
                    const pixelIndex = index * 4;
                    const color = owner === 'player' ? PLAYER_COLOR : ENEMY_COLOR;
                    const alpha = Math.max(0, 1 - dist / radius);
                    
                    // Blend colors
                    if (oldOwner !== paintData[index]) {
                        paintTexture.image.data[pixelIndex] = (color >> 16) & 0xff;
                        paintTexture.image.data[pixelIndex + 1] = (color >> 8) & 0xff;
                        paintTexture.image.data[pixelIndex + 2] = color & 0xff;
                        paintTexture.image.data[pixelIndex + 3] = 255;
                    }
                }
            }
        }
    }
    paintTexture.needsUpdate = true;
    
    // Calculate coverage percentage
    const playerPainted = paintData.filter(v => v === 1).length;
    gameState.paintCoverage = Math.floor((playerPainted / paintData.length) * 100);
    updateUI();
}

// Paint a wall at the given hit point
function paintWall(hitPoint, wallData, owner) {
    const bounds = wallData.bounds;
    const color = owner === 'player' ? PLAYER_COLOR : ENEMY_COLOR;
    
    // Determine which wall face was hit and calculate UV coordinates
    let u, v;
    const wallName = wallData.name;
    
    if (wallName === 'north' || wallName === 'south') {
        // Horizontal walls (X-axis is width, Y-axis is height)
        u = (hitPoint.x - bounds.minX) / (bounds.maxX - bounds.minX);
        v = (hitPoint.y - bounds.minY) / (bounds.maxY - bounds.minY);
    } else {
        // Vertical walls (Z-axis is width, Y-axis is height)
        u = (hitPoint.z - bounds.minZ) / (bounds.maxZ - bounds.minZ);
        v = (hitPoint.y - bounds.minY) / (bounds.maxY - bounds.minY);
    }
    
    // Clamp to valid range
    u = Math.max(0, Math.min(1, u));
    v = Math.max(0, Math.min(1, v));
    
    // Convert to texture coordinates
    const texX = Math.floor(u * wallData.textureWidth);
    const texY = Math.floor(v * wallData.textureHeight);
    
    // Paint a circular area around the hit point
    const radius = 8;
    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const x = texX + dx;
            const y = texY + dy;
            if (x >= 0 && x < wallData.textureWidth && y >= 0 && y < wallData.textureHeight) {
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist <= radius) {
                    const index = y * wallData.textureWidth + x;
                    const pixelIndex = index * 4;
                    
                    // Update paint data
                    wallData.paintData[index] = owner === 'player' ? 1 : 2;
                    
                    // Update texture
                    wallData.texture.image.data[pixelIndex] = (color >> 16) & 0xff;
                    wallData.texture.image.data[pixelIndex + 1] = (color >> 8) & 0xff;
                    wallData.texture.image.data[pixelIndex + 2] = color & 0xff;
                    wallData.texture.image.data[pixelIndex + 3] = 255;
                }
            }
        }
    }
    
    wallData.texture.needsUpdate = true;
}

// Input handling
window.addEventListener('keydown', (e) => {
    gameState.keys[e.code] = true;
    if (e.code === 'Space' && gameState.player.onGround) {
        gameState.player.velocity.y = gameState.player.jumpForce;
        gameState.player.onGround = false;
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
    if (!gameState.pointerLocked) {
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
        crosshair.style.display = (gameState.gameStarted && gameState.pointerLocked) ? 'block' : 'none';
    }
});

document.addEventListener('mousemove', (e) => {
    if (gameState.pointerLocked) {
        gameState.camera.rotationY -= e.movementX * 0.002;
        gameState.camera.rotationX -= e.movementY * 0.002;
        gameState.camera.rotationX = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, gameState.camera.rotationX));
    }
});

// Collision detection
function checkCollisions() {
    gameState.player.onGround = false;

    for (const platform of platforms) {
        const playerBottom = gameState.player.position.y - 1;
        const playerTop = gameState.player.position.y + 1;
        const playerRadius = 0.5;

        if (gameState.player.position.x + playerRadius > platform.bounds.minX &&
            gameState.player.position.x - playerRadius < platform.bounds.maxX &&
            gameState.player.position.z + playerRadius > platform.bounds.minZ &&
            gameState.player.position.z - playerRadius < platform.bounds.maxZ) {

            if (playerBottom <= platform.bounds.maxY &&
                playerBottom >= platform.bounds.minY &&
                gameState.player.velocity.y <= 0) {
                gameState.player.position.y = platform.bounds.maxY + 1;
                gameState.player.velocity.y = 0;
                gameState.player.onGround = true;
            }
        }
    }
}

// Update camera position
function updateCamera() {
    const cameraOffset = new THREE.Vector3();
    const distance = gameState.camera.distance;

    cameraOffset.x = Math.sin(gameState.camera.rotationY) * Math.cos(gameState.camera.rotationX) * distance;
    cameraOffset.y = Math.sin(gameState.camera.rotationX) * distance + gameState.camera.height;
    cameraOffset.z = Math.cos(gameState.camera.rotationY) * Math.cos(gameState.camera.rotationX) * distance;

    camera.position.copy(gameState.player.position).add(cameraOffset);
    camera.lookAt(gameState.player.position);
    
    // Update ground marker position
    if (gameState.gameStarted && gameState.pointerLocked) {
        const direction = new THREE.Vector3();
        camera.getWorldDirection(direction);
        aimRaycaster.set(camera.position, direction);
        
        // Check intersection with ground and platforms
        const intersects = aimRaycaster.intersectObjects([ground, ...platforms.map(p => p.mesh)]);
        
        if (intersects.length > 0) {
            const hitPoint = intersects[0].point;
            groundMarker.position.set(hitPoint.x, 0.1, hitPoint.z);
            groundMarker.visible = true;
        } else {
            groundMarker.visible = false;
        }
    } else {
        groundMarker.visible = false;
    }
}

// Update projectiles
function updateProjectiles(delta) {
    const wallRaycaster = new THREE.Raycaster();
    
    for (let i = gameState.paintProjectiles.length - 1; i >= 0; i--) {
        const projectile = gameState.paintProjectiles[i];
        const data = projectile.userData;
        
        // Store previous position for collision detection
        const prevPosition = projectile.position.clone();
        
        // Update position
        projectile.position.add(data.velocity.clone().multiplyScalar(delta * 60));
        
        // Update lifetime
        data.lifetime -= delta;
        if (data.lifetime <= 0) {
            scene.remove(projectile);
            gameState.paintProjectiles.splice(i, 1);
            continue;
        }
        
        // Check collision with walls using bounding box and raycasting
        let wallHit = false;
        const projectileRadius = 0.15;
        
        for (const wallData of walls) {
            const bounds = wallData.bounds;
            
            // Check if projectile is within wall bounds (with some tolerance)
            if (projectile.position.x + projectileRadius > bounds.minX &&
                projectile.position.x - projectileRadius < bounds.maxX &&
                projectile.position.y + projectileRadius > bounds.minY &&
                projectile.position.y - projectileRadius < bounds.maxY &&
                projectile.position.z + projectileRadius > bounds.minZ &&
                projectile.position.z - projectileRadius < bounds.maxZ) {
                
                // Use raycasting to find exact hit point
                const direction = new THREE.Vector3().subVectors(projectile.position, prevPosition).normalize();
                wallRaycaster.set(prevPosition, direction);
                const intersects = wallRaycaster.intersectObject(wallData.mesh);
                
                if (intersects.length > 0) {
                    const hitPoint = intersects[0].point;
                    paintWall(hitPoint, wallData, data.owner);
                    scene.remove(projectile);
                    gameState.paintProjectiles.splice(i, 1);
                    wallHit = true;
                    break;
                } else {
                    // Fallback: use projectile position as hit point
                    paintWall(projectile.position, wallData, data.owner);
                    scene.remove(projectile);
                    gameState.paintProjectiles.splice(i, 1);
                    wallHit = true;
                    break;
                }
            }
        }
        
        if (wallHit) {
            continue;
        }
        
        // Check collision with ground
        if (projectile.position.y <= 0.5) {
            createPaintSplat(projectile.position, data.color, data.owner);
            scene.remove(projectile);
            gameState.paintProjectiles.splice(i, 1);
            continue;
        }
        
        // Check collision with player
        if (data.owner === 'enemy') {
            const distance = projectile.position.distanceTo(gameState.player.position);
            if (distance < 1) {
                gameState.player.health -= 5;
                updateUI();
                scene.remove(projectile);
                gameState.paintProjectiles.splice(i, 1);
                if (gameState.player.health <= 0) {
                    // Game over
                    alert('Game Over! Score: ' + gameState.score);
                    location.reload();
                }
                continue;
            }
        }
        
        // Check collision with enemies
        if (data.owner === 'player') {
            for (let j = gameState.enemies.length - 1; j >= 0; j--) {
                const enemy = gameState.enemies[j];
                const distance = projectile.position.distanceTo(enemy.position);
                if (distance < 1) {
                    if (enemy.takeDamage(1)) {
                        gameState.enemies.splice(j, 1);
                    }
                    scene.remove(projectile);
                    gameState.paintProjectiles.splice(i, 1);
                    break;
                }
            }
        }
    }
}

// Update UI
function updateUI() {
    document.getElementById('score').textContent = gameState.score;
    document.getElementById('enemies').textContent = gameState.enemies.length;
    document.getElementById('coverage').textContent = gameState.paintCoverage + '%';
    const healthFill = document.getElementById('healthFill');
    if (healthFill) {
        healthFill.style.width = Math.max(0, gameState.player.health) + '%';
    }
}

// Start screen
document.getElementById('startButton').addEventListener('click', () => {
    document.getElementById('startScreen').style.display = 'none';
    gameState.gameStarted = true;
    spawnEnemies(5);
    renderer.domElement.requestPointerLock();
    const crosshair = document.getElementById('crosshair');
    if (crosshair) {
        crosshair.style.display = 'block';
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
    if (isShooting && gameState.pointerLocked) {
        shootPaint();
    }
    if (shootCooldown > 0) {
        shootCooldown -= delta;
    }

    // Movement
    const moveDirection = new THREE.Vector3();

    if (gameState.keys['KeyW']) moveDirection.z += 1;
    if (gameState.keys['KeyS']) moveDirection.z -= 1;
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
        gameState.player.rotation = Math.atan2(worldMoveDirection.x, worldMoveDirection.z);
    }

    // Keep player within map boundaries (accounting for player radius)
    const playerRadius = 0.5;
    const mapBoundary = groundSize / 2 - playerRadius;
    gameState.player.position.x = THREE.MathUtils.clamp(gameState.player.position.x, -mapBoundary, mapBoundary);
    gameState.player.position.z = THREE.MathUtils.clamp(gameState.player.position.z, -mapBoundary, mapBoundary);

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

    // Update player mesh
    player.position.copy(gameState.player.position);
    player.rotation.y = gameState.player.rotation;

    // Update enemies
    gameState.enemies.forEach(enemy => enemy.update(delta));

    // Update projectiles
    updateProjectiles(delta);

    // Update camera
    updateCamera();

    // Spawn more enemies if needed
    if (gameState.enemies.length < 3 && Math.random() < 0.01) {
        const angle = Math.random() * Math.PI * 2;
        const distance = 20 + Math.random() * 10;
        const x = Math.cos(angle) * distance;
        const z = Math.sin(angle) * distance;
        gameState.enemies.push(new Enemy(x, z));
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
