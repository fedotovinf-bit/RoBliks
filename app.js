// Проверка авторизации
let currentUser = JSON.parse(localStorage.getItem('robliks_current_user'));

if (!currentUser) {
    window.location.href = 'index.html';
}

// Обновление UI при загрузке
updateUI();

// Таймер для начисления монет за время в игре
setInterval(() => {
    if (currentUser && !currentUser.isGuest) {
        currentUser.timeInGame += 1;
        
        // Каждую минуту даём 1 монету
        if (currentUser.timeInGame % 60 === 0) {
            currentUser.coins += 1;
            saveCurrentUser();
            updateUI();
        }
    }
}, 1000);

// Функции навигации
function showPage(pageName) {
    // Убираем active со всех страниц и nav-item
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    
    // Добавляем active к нужной странице
    document.getElementById(pageName + 'Page').classList.add('active');
    event.currentTarget.classList.add('active');
    
    // Загружаем данные для страницы
    if (pageName === 'posts') loadPosts();
    if (pageName === 'profile') loadProfile();
    if (pageName === 'shop') loadShop();
    if (pageName === 'friends') loadFriends();
}

function logout() {
    localStorage.removeItem('robliks_current_user');
    window.location.href = 'index.html';
}

// Обновление UI
function updateUI() {
    document.getElementById('sidebarUsername').textContent = currentUser.username;
    document.getElementById('sidebarAvatar').textContent = currentUser.avatar;
    document.getElementById('sidebarCoins').textContent = `💰 ${currentUser.coins} BlixCoin`;
    document.getElementById('avatarPreview').textContent = currentUser.avatar;
}

function saveCurrentUser() {
    localStorage.setItem('robliks_current_user', JSON.stringify(currentUser));
    
    if (!currentUser.isGuest) {
        let users = JSON.parse(localStorage.getItem('robliks_users') || '[]');
        const index = users.findIndex(u => u.id === currentUser.id);
        if (index !== -1) {
            users[index] = currentUser;
            localStorage.setItem('robliks_users', JSON.stringify(users));
        }
    }
}

// ИГРЫ - 3D WITH THREE.JS
let currentGame = null;

function playGame(gameType) {
    const modal = document.getElementById('gameModal');
    const container = document.getElementById('gameContainer');
    modal.classList.add('active');
    
    container.innerHTML = '';
    
    // Останавливаем предыдущую игру если была
    if (currentGame && currentGame.cleanup) {
        currentGame.cleanup();
    }
    
    if (gameType === 'obby') {
        currentGame = loadObbyGame3D(container);
    } else if (gameType === 'lobby') {
        currentGame = loadLobbyGame3D(container);
    } else if (gameType === 'runner') {
        currentGame = loadRunnerGame3D(container);
    }
}

function closeGame() {
    document.getElementById('gameModal').classList.remove('active');
    if (currentGame && currentGame.cleanup) {
        currentGame.cleanup();
        currentGame = null;
    }
}

// ========== 3D OBBY GAME (LEGO PARKOUR) ==========
function loadObbyGame3D(container) {
    container.innerHTML = `
        <div style="position: relative;">
            <div id="obby3d" style="width: 100%; height: 500px;"></div>
            <div style="position: absolute; top: 20px; left: 20px; background: rgba(0,0,0,0.7); padding: 15px; border-radius: 10px;">
                <div style="color: #FFD700; font-size: 20px; margin-bottom: 5px;">🏆 Уровень: <span id="obbyLevel">1</span></div>
                <div style="color: #2ecc71; font-size: 16px;">💰 Монет собрано: <span id="obbyCoins">0</span></div>
            </div>
            <div style="text-align: center; margin-top: 15px; color: #aaa;">
                WASD - движение | Пробел - прыжок | Мышь - камера
            </div>
        </div>
    `;

    // Импортируем Three.js из CDN
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
    script.onload = () => initObby3D();
    document.head.appendChild(script);

    let scene, camera, renderer, player, platforms = [], goal, keys = {}, level = 1, coinsCollected = 0;
    let animationId;
    let velocity = { x: 0, y: 0, z: 0 };
    let isJumping = false;
    let mouseX = 0, mouseY = 0;

    function initObby3D() {
        const gameDiv = document.getElementById('obby3d');
        
        // Scene setup
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87CEEB);
        scene.fog = new THREE.Fog(0x87CEEB, 10, 100);

        // Camera
        camera = new THREE.PerspectiveCamera(75, gameDiv.offsetWidth / gameDiv.offsetHeight, 0.1, 1000);
        camera.position.set(0, 5, 10);

        // Renderer
        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(gameDiv.offsetWidth, gameDiv.offsetHeight);
        renderer.shadowMap.enabled = true;
        gameDiv.appendChild(renderer.domElement);

        // Lighting - яркое освещение как у LEGO
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
        scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(10, 20, 10);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        scene.add(directionalLight);

        // Создаем LEGO-игрока (минифигурка)
        const playerGroup = new THREE.Group();
        
        // Тело (желтое)
        const bodyGeo = new THREE.BoxGeometry(0.6, 1, 0.4);
        const bodyMat = new THREE.MeshPhongMaterial({ 
            color: 0xFFD700,
            shininess: 100,
            specular: 0x444444
        });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.5;
        body.castShadow = true;
        playerGroup.add(body);

        // Голова (желтая)
        const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
        const head = new THREE.Mesh(headGeo, bodyMat);
        head.position.y = 1.25;
        head.castShadow = true;
        playerGroup.add(head);

        // Ноги (синие)
        const legMat = new THREE.MeshPhongMaterial({ 
            color: 0x0055AA,
            shininess: 100,
            specular: 0x444444
        });
        const legGeo = new THREE.BoxGeometry(0.25, 0.6, 0.3);
        const leftLeg = new THREE.Mesh(legGeo, legMat);
        leftLeg.position.set(-0.15, -0.3, 0);
        leftLeg.castShadow = true;
        playerGroup.add(leftLeg);

        const rightLeg = new THREE.Mesh(legGeo, legMat);
        rightLeg.position.set(0.15, -0.3, 0);
        rightLeg.castShadow = true;
        playerGroup.add(rightLeg);

        playerGroup.position.set(0, 2, 0);
        scene.add(playerGroup);
        player = playerGroup;

        // Создаем LEGO платформы
        createLegoLevel();

        // Input handlers
        document.addEventListener('keydown', (e) => {
            keys[e.key.toLowerCase()] = true;
            if (e.key === ' ' && !isJumping) {
                velocity.y = 0.25;
                isJumping = true;
            }
        });

        document.addEventListener('keyup', (e) => {
            keys[e.key.toLowerCase()] = false;
        });

        renderer.domElement.addEventListener('mousemove', (e) => {
            mouseX = (e.movementX || 0) * 0.002;
            mouseY = (e.movementY || 0) * 0.002;
        });

        renderer.domElement.addEventListener('click', () => {
            renderer.domElement.requestPointerLock();
        });

        animate();
    }

    function createLegoLevel() {
        // Очищаем старые платформы
        platforms.forEach(p => scene.remove(p.mesh));
        platforms = [];

        // LEGO цвета
        const legoColors = [0xFF0000, 0x00AA00, 0x0055FF, 0xFFD700, 0xFF6600];

        // Создаем платформы с LEGO текстурой (шишечки сверху)
        const platformsData = [
            { x: 0, y: 0, z: 0, w: 4, h: 0.6, d: 4, color: 0xFF0000 },
            { x: 6, y: 1, z: 0, w: 3, h: 0.6, d: 3, color: 0x00AA00 },
            { x: 10, y: 2, z: -3, w: 3, h: 0.6, d: 3, color: 0x0055FF },
            { x: 10, y: 3, z: 3, w: 3, h: 0.6, d: 3, color: 0xFFD700 },
            { x: 15, y: 4, z: 0, w: 4, h: 0.6, d: 4, color: 0xFF6600 }
        ];

        platformsData.forEach(data => {
            const platform = createLegoPlatform(data.w, data.h, data.d, data.color);
            platform.position.set(data.x, data.y, data.z);
            platform.castShadow = true;
            platform.receiveShadow = true;
            scene.add(platform);
            platforms.push({ 
                mesh: platform, 
                bounds: {
                    minX: data.x - data.w/2,
                    maxX: data.x + data.w/2,
                    minY: data.y,
                    maxY: data.y + data.h,
                    minZ: data.z - data.d/2,
                    maxZ: data.z + data.d/2
                }
            });
        });

        // Финишный флаг (LEGO-стиль)
        const goalGroup = new THREE.Group();
        const poleGeo = new THREE.CylinderGeometry(0.1, 0.1, 3);
        const poleMat = new THREE.MeshPhongMaterial({ color: 0x333333, shininess: 100 });
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 1.5;
        goalGroup.add(pole);

        const flagGeo = new THREE.BoxGeometry(1.5, 1, 0.1);
        const flagMat = new THREE.MeshPhongMaterial({ color: 0x00FF00, shininess: 100 });
        const flag = new THREE.Mesh(flagGeo, flagMat);
        flag.position.set(0.75, 2.5, 0);
        goalGroup.add(flag);

        goalGroup.position.set(17, 5, 0);
        scene.add(goalGroup);
        goal = goalGroup;
    }

    function createLegoPlatform(width, height, depth, color) {
        const group = new THREE.Group();

        // Основной блок
        const baseGeo = new THREE.BoxGeometry(width, height, depth);
        const baseMat = new THREE.MeshPhongMaterial({ 
            color: color,
            shininess: 100,
            specular: 0x333333
        });
        const base = new THREE.Mesh(baseGeo, baseMat);
        base.castShadow = true;
        base.receiveShadow = true;
        group.add(base);

        // LEGO шишечки сверху
        const studRadius = 0.15;
        const studHeight = 0.15;
        const studGeo = new THREE.CylinderGeometry(studRadius, studRadius, studHeight, 16);
        const studMat = new THREE.MeshPhongMaterial({ 
            color: color,
            shininess: 120,
            specular: 0x555555
        });

        const studsX = Math.floor(width / 0.8);
        const studsZ = Math.floor(depth / 0.8);

        for (let x = 0; x < studsX; x++) {
            for (let z = 0; z < studsZ; z++) {
                const stud = new THREE.Mesh(studGeo, studMat);
                const offsetX = (x - (studsX - 1) / 2) * 0.8;
                const offsetZ = (z - (studsZ - 1) / 2) * 0.8;
                stud.position.set(offsetX, height / 2 + studHeight / 2, offsetZ);
                stud.castShadow = true;
                group.add(stud);
            }
        }

        return group;
    }

    function animate() {
        animationId = requestAnimationFrame(animate);

        // Гравитация
        velocity.y -= 0.01;
        player.position.y += velocity.y;

        // Движение
        const speed = 0.1;
        const moveDir = new THREE.Vector3();

        if (keys['w']) moveDir.z -= speed;
        if (keys['s']) moveDir.z += speed;
        if (keys['a']) moveDir.x -= speed;
        if (keys['d']) moveDir.x += speed;

        // Поворот на основе мыши
        player.rotation.y -= mouseX;
        mouseX *= 0.9;

        // Применяем движение с учетом поворота
        moveDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y);
        player.position.add(moveDir);

        // Проверка коллизий с платформами
        let onGround = false;
        platforms.forEach(platform => {
            const b = platform.bounds;
            if (player.position.x > b.minX && player.position.x < b.maxX &&
                player.position.z > b.minZ && player.position.z < b.maxZ &&
                player.position.y - 1 < b.maxY && player.position.y - 1 > b.minY - 0.5 &&
                velocity.y <= 0) {
                player.position.y = b.maxY + 1;
                velocity.y = 0;
                isJumping = false;
                onGround = true;
            }
        });

        // Проверка падения
        if (player.position.y < -10) {
            player.position.set(0, 2, 0);
            velocity = { x: 0, y: 0, z: 0 };
            isJumping = false;
        }

        // Проверка достижения цели
        const distToGoal = player.position.distanceTo(goal.position);
        if (distToGoal < 2) {
            level++;
            coinsCollected += 10;
            document.getElementById('obbyLevel').textContent = level;
            document.getElementById('obbyCoins').textContent = coinsCollected;
            currentUser.coins += 10;
            saveCurrentUser();
            updateUI();
            
            // Усложняем уровень
            player.position.set(0, 2, 0);
            velocity = { x: 0, y: 0, z: 0 };
            createLegoLevel();
        }

        // Камера следует за игроком
        camera.position.x = player.position.x - Math.sin(player.rotation.y) * 8;
        camera.position.y = player.position.y + 4;
        camera.position.z = player.position.z - Math.cos(player.rotation.y) * 8;
        camera.lookAt(player.position);

        renderer.render(scene, camera);
    }

    return {
        cleanup: () => {
            cancelAnimationFrame(animationId);
            if (renderer) {
                renderer.dispose();
                document.getElementById('obby3d').innerHTML = '';
            }
        }
    };
}

// ========== 3D LOBBY GAME (LEGO WORLD) ==========
function loadLobbyGame3D(container) {
    container.innerHTML = `
        <div style="position: relative;">
            <div id="lobby3d" style="width: 100%; height: 500px;"></div>
            <div style="position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); width: 80%; max-width: 600px;">
                <div style="background: rgba(0,0,0,0.8); padding: 15px; border-radius: 10px;">
                    <div id="lobbyChatMessages" style="height: 120px; overflow-y: auto; margin-bottom: 10px; color: white;">
                        <div style="margin-bottom: 8px;"><strong style="color: #FFD700;">Система:</strong> Добро пожаловать в LEGO Lobby!</div>
                    </div>
                    <div style="display: flex; gap: 10px;">
                        <input type="text" id="lobbyChatInput" placeholder="Напишите сообщение..." style="flex: 1; padding: 10px; background: rgba(255,255,255,0.2); border: none; border-radius: 8px; color: white;">
                        <button onclick="sendLobbyMessage()" style="padding: 10px 20px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border: none; border-radius: 8px; color: white; cursor: pointer; font-weight: 600;">Отправить</button>
                    </div>
                </div>
            </div>
            <div style="text-align: center; margin-top: 15px; color: #aaa;">
                WASD - движение | Мышь - камера | Исследуйте LEGO мир!
            </div>
        </div>
    `;

    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
    script.onload = () => initLobby3D();
    document.head.appendChild(script);

    let scene, camera, renderer, player, keys = {}, animationId;
    let mouseX = 0;

    function initLobby3D() {
        const gameDiv = document.getElementById('lobby3d');
        
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0xADD8E6);
        scene.fog = new THREE.Fog(0xADD8E6, 10, 50);

        camera = new THREE.PerspectiveCamera(75, gameDiv.offsetWidth / gameDiv.offsetHeight, 0.1, 1000);
        camera.position.set(0, 3, 10);

        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(gameDiv.offsetWidth, gameDiv.offsetHeight);
        renderer.shadowMap.enabled = true;
        gameDiv.appendChild(renderer.domElement);

        // Освещение
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
        scene.add(ambientLight);

        const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
        sunLight.position.set(20, 30, 20);
        sunLight.castShadow = true;
        scene.add(sunLight);

        // LEGO игрок
        const playerGroup = new THREE.Group();
        const bodyMat = new THREE.MeshPhongMaterial({ color: 0xFF0000, shininess: 100 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1, 0.4), bodyMat);
        body.position.y = 0.5;
        playerGroup.add(body);

        const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshPhongMaterial({ color: 0xFFD700, shininess: 100 }));
        head.position.y = 1.25;
        playerGroup.add(head);

        playerGroup.position.set(0, 1, 0);
        scene.add(playerGroup);
        player = playerGroup;

        // LEGO пол
        const floorSize = 40;
        const tileSize = 4;
        const colors = [0xFF0000, 0x00AA00, 0x0055FF, 0xFFD700, 0xFF00FF, 0x00FFFF];
        
        for (let x = -floorSize/2; x < floorSize/2; x += tileSize) {
            for (let z = -floorSize/2; z < floorSize/2; z += tileSize) {
                const color = colors[Math.floor(Math.random() * colors.length)];
                const tile = createLegoPlatform(tileSize, 0.4, tileSize, color);
                tile.position.set(x + tileSize/2, 0, z + tileSize/2);
                scene.add(tile);
            }
        }

        // LEGO постройки
        addLegoBuilding(10, 0, 0, 0xFF0000);
        addLegoBuilding(-10, 0, 0, 0x0055FF);
        addLegoBuilding(0, 0, 10, 0x00AA00);
        addLegoBuilding(0, 0, -10, 0xFFD700);

        // Input
        document.addEventListener('keydown', (e) => keys[e.key.toLowerCase()] = true);
        document.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);
        renderer.domElement.addEventListener('mousemove', (e) => {
            mouseX = (e.movementX || 0) * 0.002;
        });
        renderer.domElement.addEventListener('click', () => {
            renderer.domElement.requestPointerLock();
        });

        animate();
    }

    function createLegoPlatform(width, height, depth, color) {
        const group = new THREE.Group();
        const baseMat = new THREE.MeshPhongMaterial({ color: color, shininess: 100 });
        const base = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), baseMat);
        group.add(base);

        const studRadius = 0.15;
        const studHeight = 0.15;
        const studsX = Math.floor(width / 0.8);
        const studsZ = Math.floor(depth / 0.8);

        for (let x = 0; x < studsX; x++) {
            for (let z = 0; z < studsZ; z++) {
                const stud = new THREE.Mesh(
                    new THREE.CylinderGeometry(studRadius, studRadius, studHeight, 16),
                    baseMat
                );
                const offsetX = (x - (studsX - 1) / 2) * 0.8;
                const offsetZ = (z - (studsZ - 1) / 2) * 0.8;
                stud.position.set(offsetX, height / 2 + studHeight / 2, offsetZ);
                group.add(stud);
            }
        }

        return group;
    }

    function addLegoBuilding(x, y, z, color) {
        const building = new THREE.Group();
        
        // Стены
        for (let h = 0; h < 5; h++) {
            const wall = createLegoPlatform(3, 0.6, 3, color);
            wall.position.y = h * 0.6;
            building.add(wall);
        }
        
        // Крыша
        const roof = createLegoPlatform(3.5, 0.4, 3.5, color);
        roof.position.y = 3.2;
        building.add(roof);
        
        building.position.set(x, y, z);
        scene.add(building);
    }

    function animate() {
        animationId = requestAnimationFrame(animate);

        // Движение
        const speed = 0.15;
        const moveDir = new THREE.Vector3();

        if (keys['w']) moveDir.z -= speed;
        if (keys['s']) moveDir.z += speed;
        if (keys['a']) moveDir.x -= speed;
        if (keys['d']) moveDir.x += speed;

        player.rotation.y -= mouseX;
        mouseX *= 0.9;

        moveDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y);
        player.position.add(moveDir);

        // Ограничение движения
        player.position.x = Math.max(-18, Math.min(18, player.position.x));
        player.position.z = Math.max(-18, Math.min(18, player.position.z));

        // Камера
        camera.position.x = player.position.x - Math.sin(player.rotation.y) * 10;
        camera.position.y = player.position.y + 5;
        camera.position.z = player.position.z - Math.cos(player.rotation.y) * 10;
        camera.lookAt(player.position);

        renderer.render(scene, camera);
    }

    return {
        cleanup: () => {
            cancelAnimationFrame(animationId);
            if (renderer) {
                renderer.dispose();
                document.getElementById('lobby3d').innerHTML = '';
            }
        }
    };
}

function sendLobbyMessage() {
    const input = document.getElementById('lobbyChatInput');
    const messages = document.getElementById('lobbyChatMessages');
    
    if (input.value.trim()) {
        const msgDiv = document.createElement('div');
        msgDiv.style.marginBottom = '8px';
        msgDiv.innerHTML = `<strong style="color: #FFD700;">${currentUser.username}:</strong> ${input.value}`;
        messages.appendChild(msgDiv);
        messages.scrollTop = messages.scrollHeight;
        input.value = '';
    }
}

// ========== 3D RUNNER GAME (LEGO ENDLESS RUNNER) ==========
function loadRunnerGame3D(container) {
    container.innerHTML = `
        <div style="position: relative;">
            <div id="runner3d" style="width: 100%; height: 500px;"></div>
            <div style="position: absolute; top: 20px; left: 20px; background: rgba(0,0,0,0.7); padding: 15px; border-radius: 10px;">
                <div style="color: #FFD700; font-size: 24px; margin-bottom: 5px;">🏃 Очки: <span id="runnerScore">0</span></div>
                <div style="color: #2ecc71; font-size: 18px;">⚡ Скорость: <span id="runnerSpeed">1.0x</span></div>
            </div>
            <div style="text-align: center; margin-top: 15px; color: #aaa;">
                Пробел - прыжок | A/D - движение влево/вправо
            </div>
        </div>
    `;

    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
    script.onload = () => initRunner3D();
    document.head.appendChild(script);

    let scene, camera, renderer, player, obstacles = [], coins = [];
    let score = 0, gameSpeed = 0.15, keys = {}, animationId;
    let lane = 0; // -1 left, 0 center, 1 right
    let isJumping = false, jumpVelocity = 0;

    function initRunner3D() {
        const gameDiv = document.getElementById('runner3d');
        
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87CEEB);
        scene.fog = new THREE.Fog(0x87CEEB, 10, 80);

        camera = new THREE.PerspectiveCamera(75, gameDiv.offsetWidth / gameDiv.offsetHeight, 0.1, 1000);
        camera.position.set(0, 8, 15);
        camera.lookAt(0, 0, -10);

        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(gameDiv.offsetWidth, gameDiv.offsetHeight);
        renderer.shadowMap.enabled = true;
        gameDiv.appendChild(renderer.domElement);

        // Освещение
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        scene.add(ambientLight);

        const sunLight = new THREE.DirectionalLight(0xffffff, 0.9);
        sunLight.position.set(10, 30, 10);
        sunLight.castShadow = true;
        scene.add(sunLight);

        // LEGO игрок
        const playerGroup = new THREE.Group();
        const bodyMat = new THREE.MeshPhongMaterial({ color: 0x0055FF, shininess: 100 });
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.6), bodyMat);
        body.position.y = 0.6;
        body.castShadow = true;
        playerGroup.add(body);

        const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshPhongMaterial({ color: 0xFFD700, shininess: 100 }));
        head.position.y = 1.5;
        head.castShadow = true;
        playerGroup.add(head);

        playerGroup.position.set(0, 1.5, 5);
        scene.add(playerGroup);
        player = playerGroup;

        // LEGO дорожка
        const trackMat = new THREE.MeshPhongMaterial({ color: 0x555555, shininess: 50 });
        for (let z = 0; z > -100; z -= 5) {
            const track = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 5), trackMat);
            track.position.set(0, 0, z);
            track.receiveShadow = true;
            scene.add(track);
        }

        // Input
        document.addEventListener('keydown', (e) => {
            keys[e.key.toLowerCase()] = true;
            if (e.key === ' ' && !isJumping) {
                jumpVelocity = 0.35;
                isJumping = true;
            }
            if (e.key === 'a' && lane > -1) lane--;
            if (e.key === 'd' && lane < 1) lane++;
        });
        document.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);

        animate();
    }

    function spawnObstacle() {
        const lanes = [-3, 0, 3];
        const randomLane = lanes[Math.floor(Math.random() * lanes.length)];
        const colors = [0xFF0000, 0x00AA00, 0xFFD700];
        const color = colors[Math.floor(Math.random() * colors.length)];
        
        const obstacle = createLegoPlatform(2, 2, 2, color);
        obstacle.position.set(randomLane, 1, -50);
        scene.add(obstacle);
        obstacles.push(obstacle);
    }

    function spawnCoin() {
        const lanes = [-3, 0, 3];
        const randomLane = lanes[Math.floor(Math.random() * lanes.length)];
        
        const coinGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.2, 16);
        const coinMat = new THREE.MeshPhongMaterial({ color: 0xFFD700, shininess: 120 });
        const coin = new THREE.Mesh(coinGeo, coinMat);
        coin.rotation.x = Math.PI / 2;
        coin.position.set(randomLane, 2, -50);
        scene.add(coin);
        coins.push(coin);
    }

    function createLegoPlatform(width, height, depth, color) {
        const group = new THREE.Group();
        const base = new THREE.Mesh(
            new THREE.BoxGeometry(width, height, depth),
            new THREE.MeshPhongMaterial({ color: color, shininess: 100 })
        );
        base.castShadow = true;
        group.add(base);
        return group;
    }

    function animate() {
        animationId = requestAnimationFrame(animate);

        // Прыжок
        if (isJumping) {
            jumpVelocity -= 0.02;
            player.position.y += jumpVelocity;
            if (player.position.y <= 1.5) {
                player.position.y = 1.5;
                isJumping = false;
                jumpVelocity = 0;
            }
        }

        // Движение по полосам
        const targetX = lane * 3;
        player.position.x += (targetX - player.position.x) * 0.1;

        // Спавн объектов
        if (Math.random() < 0.02) spawnObstacle();
        if (Math.random() < 0.03) spawnCoin();

        // Движение препятствий
        obstacles.forEach((obs, i) => {
            obs.position.z += gameSpeed;
            obs.rotation.y += 0.05;
            
            // Столкновение
            const dist = player.position.distanceTo(obs.position);
            if (dist < 1.5 && Math.abs(player.position.y - obs.position.y) < 1.5) {
                alert(`Игра окончена! Ваш счёт: ${score}`);
                closeGame();
                return;
            }
            
            if (obs.position.z > 10) {
                scene.remove(obs);
                obstacles.splice(i, 1);
            }
        });

        // Сбор монет
        coins.forEach((coin, i) => {
            coin.position.z += gameSpeed;
            coin.rotation.z += 0.1;
            
            const dist = player.position.distanceTo(coin.position);
            if (dist < 1.5) {
                scene.remove(coin);
                coins.splice(i, 1);
                score += 10;
                document.getElementById('runnerScore').textContent = score;
                
                if (score % 50 === 0) {
                    gameSpeed += 0.02;
                    document.getElementById('runnerSpeed').textContent = (gameSpeed / 0.15).toFixed(1) + 'x';
                    currentUser.coins += 5;
                    saveCurrentUser();
                    updateUI();
                }
            }
            
            if (coin.position.z > 10) {
                scene.remove(coin);
                coins.splice(i, 1);
            }
        });

        score += gameSpeed * 10;
        document.getElementById('runnerScore').textContent = Math.floor(score);

        renderer.render(scene, camera);
    }

    return {
        cleanup: () => {
            cancelAnimationFrame(animationId);
            if (renderer) {
                renderer.dispose();
                document.getElementById('runner3d').innerHTML = '';
            }
        }
    };
}

// ========== ОСТАЛЬНЫЕ ФУНКЦИИ (ПОСТЫ, ПРОФИЛЬ, МАГАЗИН, ДРУЗЬЯ) ==========

// ПОСТЫ
function createPost() {
    const text = document.getElementById('postText').value.trim();
    
    if (!text) {
        alert('Напишите что-нибудь!');
        return;
    }
    
    if (currentUser.isGuest) {
        alert('Гости не могут создавать посты!');
        return;
    }
    
    let allPosts = JSON.parse(localStorage.getItem('robliks_posts') || '[]');
    
    const newPost = {
        id: Date.now(),
        author: currentUser.username,
        authorId: currentUser.id,
        avatar: currentUser.avatar,
        content: text,
        likes: [],
        comments: [],
        timestamp: new Date().toLocaleString('ru-RU')
    };
    
    allPosts.unshift(newPost);
    localStorage.setItem('robliks_posts', JSON.stringify(allPosts));
    
    currentUser.posts.push(newPost.id);
    saveCurrentUser();
    
    document.getElementById('postText').value = '';
    loadPosts();
}

function loadPosts() {
    let allPosts = JSON.parse(localStorage.getItem('robliks_posts') || '[]');
    const container = document.getElementById('postsContainer');
    
    if (allPosts.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #aaa;">Пока нет постов. Создайте первый!</p>';
        return;
    }
    
    container.innerHTML = allPosts.map(post => `
        <div class="post-card">
            <div class="post-header">
                <div class="post-avatar">${post.avatar}</div>
                <div>
                    <div class="post-author">${post.author}</div>
                    <div style="color: #888; font-size: 14px;">${post.timestamp}</div>
                </div>
            </div>
            <div class="post-content">${post.content}</div>
            <div class="post-actions">
                <div class="post-action ${post.likes.includes(currentUser.id) ? 'liked' : ''}" onclick="toggleLike(${post.id})">
                    ❤️ ${post.likes.length}
                </div>
                <div class="post-action" onclick="toggleComments(${post.id})">
                    💬 ${post.comments.length}
                </div>
            </div>
            <div class="post-comments" id="comments-${post.id}" style="display: none;">
                ${post.comments.map(c => `
                    <div class="comment">
                        <div class="comment-author">${c.author}</div>
                        <div>${c.text}</div>
                    </div>
                `).join('')}
                ${!currentUser.isGuest ? `
                    <input type="text" class="comment-input" id="comment-input-${post.id}" placeholder="Написать комментарий...">
                    <button onclick="addComment(${post.id})" class="cta-button" style="margin-top: 10px; padding: 8px 15px; font-size: 14px;">Отправить</button>
                ` : '<p style="color: #888; margin-top: 10px;">Гости не могут комментировать</p>'}
            </div>
        </div>
    `).join('');
}

function toggleLike(postId) {
    if (currentUser.isGuest) {
        alert('Гости не могут ставить лайки!');
        return;
    }
    
    let allPosts = JSON.parse(localStorage.getItem('robliks_posts') || '[]');
    const post = allPosts.find(p => p.id === postId);
    
    if (post.likes.includes(currentUser.id)) {
        post.likes = post.likes.filter(id => id !== currentUser.id);
    } else {
        post.likes.push(currentUser.id);
    }
    
    localStorage.setItem('robliks_posts', JSON.stringify(allPosts));
    loadPosts();
}

function toggleComments(postId) {
    const commentsDiv = document.getElementById(`comments-${postId}`);
    commentsDiv.style.display = commentsDiv.style.display === 'none' ? 'block' : 'none';
}

function addComment(postId) {
    const input = document.getElementById(`comment-input-${postId}`);
    const text = input.value.trim();
    
    if (!text) return;
    
    let allPosts = JSON.parse(localStorage.getItem('robliks_posts') || '[]');
    const post = allPosts.find(p => p.id === postId);
    
    post.comments.push({
        author: currentUser.username,
        text: text,
        timestamp: new Date().toLocaleString('ru-RU')
    });
    
    localStorage.setItem('robliks_posts', JSON.stringify(allPosts));
    loadPosts();
    toggleComments(postId);
}

// ПРОФИЛЬ
function loadProfile() {
    document.getElementById('profileUsername').textContent = currentUser.username;
    document.getElementById('profileAvatar').textContent = currentUser.avatar;
    document.getElementById('profileFriends').textContent = currentUser.friends.length;
    document.getElementById('profileFollowers').textContent = currentUser.followers.length;
    document.getElementById('profileCoins').textContent = currentUser.coins;
    
    let allPosts = JSON.parse(localStorage.getItem('robliks_posts') || '[]');
    const userPosts = allPosts.filter(p => p.authorId === currentUser.id);
    
    const container = document.getElementById('userPostsContainer');
    
    if (userPosts.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #aaa;">У вас пока нет постов</p>';
    } else {
        container.innerHTML = userPosts.map(post => `
            <div class="post-card">
                <div class="post-content">${post.content}</div>
                <div style="color: #888; font-size: 14px; margin-top: 10px;">${post.timestamp}</div>
                <div style="margin-top: 10px;">❤️ ${post.likes.length} | 💬 ${post.comments.length}</div>
            </div>
        `).join('');
    }
}

// АВАТАР
function setAvatar(emoji) {
    currentUser.avatar = emoji;
    saveCurrentUser();
    updateUI();
    document.getElementById('avatarPreview').textContent = emoji;
}

// МАГАЗИН
function loadShop() {
    document.getElementById('shopCoins').textContent = currentUser.coins;
    
    const inventoryContainer = document.getElementById('inventoryContainer');
    
    if (currentUser.inventory.length === 0) {
        inventoryContainer.innerHTML = '<p style="text-align: center; color: #aaa;">Ваш инвентарь пуст</p>';
    } else {
        inventoryContainer.innerHTML = currentUser.inventory.map(item => `
            <div class="inventory-item">
                <div class="inventory-item-icon">${item.icon}</div>
                <div>${item.name}</div>
            </div>
        `).join('');
    }
}

function buyItem(name, price, icon) {
    if (currentUser.isGuest) {
        alert('Гости не могут покупать предметы!');
        return;
    }
    
    if (currentUser.inventory.find(i => i.name === name)) {
        alert('У вас уже есть этот предмет!');
        return;
    }
    
    if (currentUser.coins < price) {
        alert('Недостаточно BlixCoin!');
        return;
    }
    
    currentUser.coins -= price;
    currentUser.inventory.push({ name, icon, price });
    saveCurrentUser();
    updateUI();
    loadShop();
    
    alert(`Вы купили: ${name}!`);
}

// ДРУЗЬЯ
function loadFriends() {
    const users = JSON.parse(localStorage.getItem('robliks_users') || '[]');
    
    const requestsContainer = document.getElementById('friendRequestsContainer');
    document.getElementById('requestsCount').textContent = currentUser.friendRequests.length;
    
    if (currentUser.friendRequests.length === 0) {
        requestsContainer.innerHTML = '<p style="color: #aaa;">Нет заявок</p>';
    } else {
        requestsContainer.innerHTML = currentUser.friendRequests.map(reqId => {
            const user = users.find(u => u.id === reqId);
            if (!user) return '';
            return `
                <div class="friend-card">
                    <div class="friend-info">
                        <div class="friend-avatar">${user.avatar}</div>
                        <div class="friend-name">${user.username}</div>
                    </div>
                    <div class="friend-actions">
                        <button class="friend-btn accept" onclick="acceptFriend(${reqId})">Принять</button>
                        <button class="friend-btn reject" onclick="rejectFriend(${reqId})">Отклонить</button>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    const friendsContainer = document.getElementById('friendsListContainer');
    document.getElementById('friendsCount').textContent = currentUser.friends.length;
    
    if (currentUser.friends.length === 0) {
        friendsContainer.innerHTML = '<p style="color: #aaa;">У вас пока нет друзей</p>';
    } else {
        friendsContainer.innerHTML = currentUser.friends.map(friendId => {
            const user = users.find(u => u.id === friendId);
            if (!user) return '';
            return `
                <div class="friend-card">
                    <div class="friend-info">
                        <div class="friend-avatar">${user.avatar}</div>
                        <div class="friend-name">${user.username}</div>
                    </div>
                </div>
            `;
        }).join('');
    }
}

function sendFriendRequest() {
    if (currentUser.isGuest) {
        alert('Гости не могут добавлять друзей!');
        return;
    }
    
    const username = document.getElementById('friendUsername').value.trim();
    
    if (!username) {
        alert('Введите никнейм!');
        return;
    }
    
    let users = JSON.parse(localStorage.getItem('robliks_users') || '[]');
    const targetUser = users.find(u => u.username === username);
    
    if (!targetUser) {
        alert('Пользователь не найден!');
        return;
    }
    
    if (targetUser.id === currentUser.id) {
        alert('Нельзя добавить себя в друзья!');
        return;
    }
    
    if (currentUser.friends.includes(targetUser.id)) {
        alert('Вы уже друзья!');
        return;
    }
    
    if (targetUser.friendRequests.includes(currentUser.id)) {
        alert('Заявка уже отправлена!');
        return;
    }
    
    targetUser.friendRequests.push(currentUser.id);
    
    const index = users.findIndex(u => u.id === targetUser.id);
    users[index] = targetUser;
    localStorage.setItem('robliks_users', JSON.stringify(users));
    
    document.getElementById('friendUsername').value = '';
    alert('Заявка отправлена!');
}

function acceptFriend(friendId) {
    currentUser.friends.push(friendId);
    currentUser.friendRequests = currentUser.friendRequests.filter(id => id !== friendId);
    
    let users = JSON.parse(localStorage.getItem('robliks_users') || '[]');
    const friend = users.find(u => u.id === friendId);
    
    if (friend) {
        friend.friends.push(currentUser.id);
        const index = users.findIndex(u => u.id === friendId);
        users[index] = friend;
        localStorage.setItem('robliks_users', JSON.stringify(users));
    }
    
    saveCurrentUser();
    loadFriends();
}

function rejectFriend(friendId) {
    currentUser.friendRequests = currentUser.friendRequests.filter(id => id !== friendId);
    saveCurrentUser();
    loadFriends();
}

loadPosts();