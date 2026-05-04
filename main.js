import * as THREE from 'https://cdn.skypack.dev/three@0.152.2';
import * as CANNON from 'https://cdn.skypack.dev/cannon-es';

class Game {
    constructor() {
        this.initScene();
        this.initPhysics();
        this.initPlayer();
        this.initEnvironment();
        this.initControls();
        this.animate();

        window.addEventListener('resize', () => this.onWindowResize());
        document.getElementById('loading').style.opacity = '0';
        setTimeout(() => document.getElementById('loading').remove(), 500);
    }

    initScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0a1a);
        this.scene.fog = new THREE.Fog(0x0a0a1a, 20, 200);

        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        document.getElementById('game-container').appendChild(this.renderer.domElement);

        const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambientLight);

        const sunLight = new THREE.DirectionalLight(0xffffff, 1.2);
        sunLight.position.set(50, 80, 50);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        this.scene.add(sunLight);
    }

    initPhysics() {
        this.world = new CANNON.World();
        this.world.gravity.set(0, -9.82, 0);
        this.world.broadphase = new CANNON.SAPBroadphase(this.world);
        this.world.defaultContactMaterial.friction = 0.5;
        this.world.defaultContactMaterial.restitution = 0.2;
        this.physicsObjects = [];
        this.enemies = [];
        this.isGameOver = false;
    }

    initPlayer() {
        this.katamariSize = 1.0;
        this.targetKatamariSize = 1.0;
        this.pulseScale = 1.0;
        
        const geometry = new THREE.SphereGeometry(1, 32, 32);
        const material = new THREE.MeshPhongMaterial({ 
            color: 0x6c5ce7,
            emissive: 0x6c5ce7,
            emissiveIntensity: 0.2,
            shininess: 100 
        });
        this.playerMesh = new THREE.Mesh(geometry, material);
        this.playerMesh.castShadow = true;
        this.playerMesh.receiveShadow = true;
        this.scene.add(this.playerMesh);

        this.playerShape = new CANNON.Sphere(this.katamariSize);
        this.playerBody = new CANNON.Body({
            mass: 1,
            shape: this.playerShape,
            position: new CANNON.Vec3(0, 5, 0)
        });
        this.playerBody.angularDamping = 0.5;
        this.world.addBody(this.playerBody);
    }

    initEnvironment() {
        const groundSize = 300;
        const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize);
        const groundMat = new THREE.MeshPhongMaterial({ color: 0x1e272e });
        const groundMesh = new THREE.Mesh(groundGeo, groundMat);
        groundMesh.rotation.x = -Math.PI / 2;
        groundMesh.receiveShadow = true;
        this.scene.add(groundMesh);

        const groundShape = new CANNON.Plane();
        const groundBody = new CANNON.Body({ mass: 0, shape: groundShape });
        groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
        this.world.addBody(groundBody);

        this.spawnItems();
        this.spawnEnemies();
    }

    spawnItems() {
        const colors = [0xff9f43, 0xee5253, 0x0abde3, 0x10ac84, 0x5f27cd];
        for (let i = 0; i < 400; i++) {
            this.spawnRandomItem(colors);
        }
    }

    spawnRandomItem(colors) {
        const size = 0.2 + Math.random() * 1.0;
        const pos = new THREE.Vector3(
            (Math.random() - 0.5) * 400,
            15,
            (Math.random() - 0.5) * 400
        );
        if (pos.length() < 20) return;
        this.createCollectable(pos, size, colors[Math.floor(Math.random() * colors.length)]);
    }

    createCollectable(pos, size, color) {
        let geo;
        const type = Math.random();
        if (type < 0.3) geo = new THREE.BoxGeometry(size, size, size);
        else if (type < 0.6) geo = new THREE.SphereGeometry(size / 2, 12, 12);
        else if (type < 0.8) geo = new THREE.IcosahedronGeometry(size / 2, 0);
        else geo = new THREE.TorusKnotGeometry(size / 4, size / 10, 32, 8);

        const mat = new THREE.MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.3, transparent: true, opacity: 1 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        mesh.castShadow = true;
        this.scene.add(mesh);

        const shape = new CANNON.Sphere(size / 2);
        const body = new CANNON.Body({ mass: 0.5, shape: shape });
        body.position.set(pos.x, pos.y, pos.z);
        this.world.addBody(body);

        const item = { mesh, body, size, state: 'idle' };
        this.physicsObjects.push(item);

        body.addEventListener('collide', (e) => {
            if (e.body === this.playerBody && item.state === 'idle') {
                this.startAbsorb(item);
            }
        });
    }

    spawnEnemies() {
        for (let i = 0; i < 25; i++) { // Increased enemy count
            const pos = new THREE.Vector3((Math.random() - 0.5) * 350, 2, (Math.random() - 0.5) * 350);
            if (pos.length() < 50) continue;
            this.createEnemy(pos);
        }
    }

    createEnemy(pos) {
        const size = 2.0;
        const geo = new THREE.IcosahedronGeometry(size, 0);
        const mat = new THREE.MeshPhongMaterial({ color: 0xff4757, emissive: 0xff0000, emissiveIntensity: 0.8 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        mesh.castShadow = true;
        this.scene.add(mesh);

        const shape = new CANNON.Sphere(size);
        const body = new CANNON.Body({ mass: 15, shape: shape }); // Heavier enemies
        body.position.set(pos.x, pos.y, pos.z);
        this.world.addBody(body);

        const enemy = { mesh, body };
        this.enemies.push(enemy);

        body.addEventListener('collide', (e) => {
            if (e.body === this.playerBody && !this.isGameOver) {
                this.gameOver();
            }
        });
    }

    startAbsorb(item) {
        if (item.size < this.katamariSize * 1.5) {
            item.state = 'absorbing';
            this.world.removeBody(item.body);
            this.pulseScale = 1.3;
            this.playerMesh.material.emissiveIntensity = 1.0;
            this.targetKatamariSize += item.size * 0.15;
            this.updateHUD();

            // Auto-respawn items to keep the world populated
            if (this.physicsObjects.length < 150) {
                this.spawnRandomItem([0xff9f43, 0xee5253, 0x0abde3, 0x10ac84, 0x5f27cd]);
            }
        }
    }

    updateHUD() {
        const sizeDisp = document.getElementById('size-display');
        if (sizeDisp) sizeDisp.innerHTML = `${this.targetKatamariSize.toFixed(2)}<span class="size-unit">m</span>`;
    }

    gameOver() {
        this.isGameOver = true;
        document.getElementById('game-over').style.display = 'flex';
        this.playerMesh.material.color.setHex(0xffffff);
        this.playerMesh.material.emissive.setHex(0xffffff);
    }

    initControls() {
        this.keys = {};
        window.addEventListener('keydown', (e) => this.keys[e.code] = true);
        window.addEventListener('keyup', (e) => this.keys[e.code] = false);
        window.addEventListener('keydown', (e) => {
            if (this.isGameOver) return;
            if (e.code === 'Space' && Math.abs(this.playerBody.velocity.y) < 0.5) {
                this.playerBody.velocity.y = 9; // Slightly higher jump
            }
            if (e.code === 'KeyR') location.reload();
        });
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    animate() {
        if (this.isGameOver) {
            this.renderer.render(this.scene, this.camera);
            requestAnimationFrame(() => this.animate());
            return;
        }

        requestAnimationFrame(() => this.animate());
        this.world.fixedStep();

        this.playerMesh.position.copy(this.playerBody.position);
        this.playerMesh.quaternion.copy(this.playerBody.quaternion);

        // Enemies AI - Speed scales with player size
        const enemySpeed = 30 + (this.katamariSize - 1) * 15;
        for (const enemy of this.enemies) {
            const dir = this.playerMesh.position.clone().sub(enemy.mesh.position);
            dir.y = 0;
            dir.normalize();
            enemy.body.applyForce(new CANNON.Vec3(dir.x * enemySpeed, 0, dir.z * enemySpeed), enemy.body.position);
            
            // Limit velocity for smoother movement
            const maxVelocity = 10 + this.katamariSize * 2;
            const velocity = enemy.body.velocity.length();
            if (velocity > maxVelocity) {
                enemy.body.velocity.scale(maxVelocity / velocity, enemy.body.velocity);
            }

            enemy.mesh.position.copy(enemy.body.position);
            enemy.mesh.quaternion.copy(enemy.body.quaternion);
        }

        for (let i = this.physicsObjects.length - 1; i >= 0; i--) {
            const obj = this.physicsObjects[i];
            if (obj.state === 'idle') {
                obj.mesh.position.copy(obj.body.position);
                obj.mesh.quaternion.copy(obj.body.quaternion);
            } else if (obj.state === 'absorbing') {
                const direction = this.playerMesh.position.clone().sub(obj.mesh.position);
                if (direction.length() < 0.3 || obj.mesh.scale.x < 0.05) {
                    this.scene.remove(obj.mesh);
                    this.physicsObjects.splice(i, 1);
                } else {
                    direction.normalize();
                    obj.mesh.position.add(direction.multiplyScalar(0.8));
                    obj.mesh.scale.multiplyScalar(0.8);
                    obj.mesh.material.opacity *= 0.8;
                }
            }
        }

        const moveForce = 40 * this.playerBody.mass;

        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
        forward.y = 0; forward.normalize();
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
        right.y = 0; right.normalize();

        const forceVec = new CANNON.Vec3(0, 0, 0);
        if (this.keys['KeyW']) { forceVec.x += forward.x; forceVec.z += forward.z; }
        if (this.keys['KeyS']) { forceVec.x -= forward.x; forceVec.z -= forward.z; }
        if (this.keys['KeyA']) { forceVec.x -= right.x; forceVec.z -= right.z; }
        if (this.keys['KeyD']) { forceVec.x += right.x; forceVec.z += right.z; }

        if (forceVec.length() > 0) {
            forceVec.normalize();
            this.playerBody.applyForce(forceVec.scale(moveForce), this.playerBody.position);
        }

        this.katamariSize += (this.targetKatamariSize - this.katamariSize) * 0.1;
        this.pulseScale += (1.0 - this.pulseScale) * 0.1;
        this.playerMesh.material.emissiveIntensity += (0.2 - this.playerMesh.material.emissiveIntensity) * 0.1;

        const finalScale = this.katamariSize * this.pulseScale;
        this.playerMesh.scale.set(finalScale, finalScale, finalScale);

        if (Math.abs(this.playerShape.radius - this.katamariSize) > 0.01) {
            this.playerBody.removeShape(this.playerBody.shapes[0]);
            this.playerShape = new CANNON.Sphere(this.katamariSize);
            this.playerBody.addShape(this.playerShape);
            this.playerBody.mass = 1 + (this.katamariSize - 1) * 5;
            this.playerBody.updateMassProperties();
        }

        const camDist = 14 + this.katamariSize * 7;
        const camHeight = 7 + this.katamariSize * 3.5;
        const camOffset = new THREE.Vector3(0, camHeight, camDist);
        const targetCamPos = this.playerMesh.position.clone().add(camOffset);
        this.camera.position.lerp(targetCamPos, 0.05);
        this.camera.lookAt(this.playerMesh.position);

        this.renderer.render(this.scene, this.camera);
    }
}

new Game();
