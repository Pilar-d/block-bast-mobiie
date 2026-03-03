const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const inventory = document.getElementById('inventory');
const scoreEl = document.getElementById('score');

// --- ESTADO GLOBAL ---
const ROWS = 8, COLS = 8;
let SIZE = 50, currentUser = null;
let gameState = { board: Array(ROWS).fill().map(() => Array(COLS).fill(0)), score: 0, level: 1 };
let particles = [], confeti = [], dragPreview = null;

const COLORS = ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#6A4C93', '#F72585'];
const SHAPES = [ [[0,0],[0,1],[1,0],[1,1]], [[0,0],[0,1],[0,2],[0,3]], [[0,0],[1,0],[2,0],[2,1]], [[0,0],[0,1],[0,2]], [[0,0]], [[0,1],[1,0],[1,1],[1,2]] ];

// --- SISTEMA DE MODALES ---
function showSystemModal(title, message, isConfirm = false) {
    return new Promise((resolve) => {
        const modal = document.getElementById('system-modal');
        document.getElementById('modal-title').innerText = title;
        document.getElementById('modal-message').innerText = message;
        const confirmBtn = document.getElementById('modal-confirm-btn');
        const cancelBtn = document.getElementById('modal-cancel-btn');
        modal.style.display = 'flex';
        cancelBtn.style.display = isConfirm ? 'block' : 'none';
        confirmBtn.onclick = () => { modal.style.display = 'none'; resolve(true); };
        cancelBtn.onclick = () => { modal.style.display = 'none'; resolve(false); };
    });
}

// --- AUDIO ---
let audioCtx = null;
function initAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

function playSound(f, t, d, v = 0.05) {
    if (!audioCtx || audioCtx.state === 'suspended') return;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = t; o.frequency.setValueAtTime(f, audioCtx.currentTime);
    g.gain.setValueAtTime(v, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + d);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + d);
}

// --- GESTIÓN DE SESIÓN ---
function login() {
    const n = document.getElementById('username-input').value.trim();
    if (!n) return showSystemModal("ERROR", "Por favor, ingresa un nombre.");
    initAudio();
    currentUser = n;
    const loginScreen = document.getElementById('login-screen');
    const gameUI = document.getElementById('game-ui');
    loginScreen.classList.add('fade-out');
    setTimeout(() => {
        loginScreen.style.display = 'none';
        gameUI.style.display = 'block';
        gameUI.classList.add('fade-in');
        document.getElementById('user-display').innerText = `Jugador: ${n}`;
        loadUserData(); resize(); initInventory(); animate();
    }, 500);
}

async function logout() {
    const confirmed = await showSystemModal("SALIR", "¿Quieres cerrar sesión?", true);
    if (confirmed) { saveUserData(); location.reload(); }
}

function saveUserData() { if (currentUser) localStorage.setItem(`data_${currentUser}`, JSON.stringify(gameState)); }

function loadUserData() {
    const s = localStorage.getItem(`data_${currentUser}`);
    if (s) {
        gameState = JSON.parse(s);
        scoreEl.innerText = gameState.score;
        document.getElementById('level-display').innerText = `Nivel: ${gameState.level}`;
    } else { startLevel(1); }
}

// --- LÓGICA DE JUEGO ---
function startLevel(lvl) {
    gameState.level = lvl;
    gameState.board = Array(ROWS).fill().map(() => Array(COLS).fill(0));
    const h = (lvl * 50) % 360, obsCol = `hsl(${h}, 70%, 40%)`;
    for(let i=0; i<Math.min(lvl, 10); i++) {
        let r = Math.floor(Math.random()*ROWS), c = Math.floor(Math.random()*COLS);
        if(gameState.board[r][c] === 0) gameState.board[r][c] = obsCol;
    }
    document.getElementById('level-display').innerText = `Nivel: ${lvl}`;
    saveUserData();
}



async function checkGameOver() {
    const pieces = document.querySelectorAll('.piece-canvas');
    if (pieces.length === 0) return;
    let movePossible = false;
    for (const p of pieces) {
        const shape = JSON.parse(p.dataset.shape);
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (canPlace(r, c, shape)) { movePossible = true; break; }
            }
            if (movePossible) break;
        }
        if (movePossible) break;
    }
    if (!movePossible) {
        playSound(150, 'sawtooth', 0.5, 0.1);
        await showSystemModal("¡SIN MOVIMIENTOS!", `Reintentando nivel ${gameState.level}`);
        startLevel(gameState.level); initInventory();
    }
}

function canPlace(row, col, shape) {
    return shape.every(([dr, dc]) => {
        const nr = row + dr, nc = col + dc;
        return nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && gameState.board[nr][nc] === 0;
    });
}

function checkLines() {
    let rC = [], cC = [];
    for(let r=0; r<ROWS; r++) if(gameState.board[r].every(c => c!==0)) rC.push(r);
    for(let c=0; c<COLS; c++) if(gameState.board.every(r => r[c]!==0)) cC.push(c);
    if(rC.length || cC.length) {
        playSound(800, 'square', 0.2);
        rC.forEach(r => { for(let c=0; c<COLS; c++) spawnP(c, r, gameState.board[r][c]); gameState.board[r].fill(0); });
        cC.forEach(c => { for(let r=0; r<ROWS; r++) { if(gameState.board[r][c] !== 0) spawnP(c, r, gameState.board[r][c]); gameState.board[r][c] = 0; }});
        gameState.score += (rC.length + cC.length) * 200;
        scoreEl.innerText = gameState.score;
        if(gameState.score >= gameState.level * 1500) startLevel(gameState.level + 1);
        saveUserData();
    }
}

function spawnP(c, r, col) {
    for(let i=0; i<5; i++) particles.push({x:c*SIZE+SIZE/2, y:r*SIZE+SIZE/2, vx:(Math.random()-0.5)*8, vy:(Math.random()-0.5)*8, c:col, l:1});
}

function animate() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    // Dibujar tablero base
    for(let r=0; r<ROWS; r++) for(let c=0; c<COLS; c++) {
        ctx.fillStyle = gameState.board[r][c] || '#2b394e';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(c*SIZE+2, r*SIZE+2, SIZE-4, SIZE-4, 6) : ctx.rect(c*SIZE+2, r*SIZE+2, SIZE-4, SIZE-4);
        ctx.fill();
    }

    // --- MEJORA: SOMBRA DE PREVISUALIZACIÓN ---
    if(dragPreview && dragPreview.row !== null) {
        // Opacidad ultra baja para no tapar la vista
        ctx.fillStyle = dragPreview.valid ? 'rgba(0, 255, 100, 0.15)' : 'rgba(255, 50, 50, 0.15)';
        ctx.strokeStyle = dragPreview.valid ? 'rgba(0, 255, 100, 0.4)' : 'rgba(255, 50, 50, 0.4)';
        ctx.lineWidth = 2;

        dragPreview.shape.forEach(([dr, dc]) => {
            let nr = dragPreview.row + dr, nc = dragPreview.col + dc;
            if(nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
                const x = nc * SIZE + 2, y = nr * SIZE + 2, w = SIZE - 4, h = SIZE - 4;
                ctx.beginPath();
                ctx.roundRect ? ctx.roundRect(x, y, w, h, 6) : ctx.rect(x, y, w, h);
                ctx.fill();
                ctx.stroke(); // Añadimos contorno para mejor visibilidad sin tapar
            }
        });
    }

    particles = particles.filter(p => p.l > 0);
    particles.forEach(p => { p.x+=p.vx; p.y+=p.vy; p.l-=0.04; ctx.globalAlpha=p.l; ctx.fillStyle=p.c; ctx.fillRect(p.x,p.y,4,4); });
    confeti = confeti.filter(c => c.l > 0);
    confeti.forEach(c => { c.vy+=0.4; c.x+=c.vx; c.y+=c.vy; c.l-=0.015; ctx.globalAlpha=c.l; ctx.fillStyle=c.c; ctx.fillRect(c.x,c.y,6,6); });
    ctx.globalAlpha = 1;
    requestAnimationFrame(animate);
}

function initInventory() { inventory.innerHTML = ''; for(let i=0; i<3; i++) createPiece(); }

function createPiece() {
    const pC = document.createElement('canvas');
    pC.width=100; pC.height=100; pC.className='piece-canvas';
    let shape = SHAPES[Math.floor(Math.random()*SHAPES.length)], color = COLORS[Math.floor(Math.random()*COLORS.length)];
    
    const render = (target) => {
        target.dataset.shape = JSON.stringify(shape);
        const pCtx = target.getContext('2d'); pCtx.clearRect(0,0,100,100);
        const sW = Math.max(...shape.map(c=>c[1]))+1, sH = Math.max(...shape.map(c=>c[0]))+1;
        const bS=20, oX=(100-sW*bS)/2, oY=(100-sH*bS)/2;
        shape.forEach(([r,c]) => { pCtx.fillStyle=color; pCtx.beginPath(); pCtx.roundRect ? pCtx.roundRect(c*bS+oX, r*bS+oY, 18, 18, 4) : pCtx.rect(c*bS+oX, r*bS+oY, 18, 18); pCtx.fill(); });
    };

    pC.addEventListener('touchstart', (e) => {
        initAudio();
        const touch = e.touches[0], clone = pC.cloneNode(true);
        render(clone); clone.classList.add('dragging-mobile'); document.body.appendChild(clone);
        pC.style.opacity = "0.1"; // Casi invisible en el inventario mientras se arrastra
        const startTime = Date.now();

        const moveHandler = (me) => {
            const mt = me.touches[0];
            clone.style.left = (mt.clientX - 50) + "px";
            clone.style.top = (mt.clientY - 70) + "px"; // Pieza más arriba del dedo
            
            const rect = canvas.getBoundingClientRect();
            // Área de detección más amplia abajo para la última fila
            if (mt.clientX >= rect.left && mt.clientX <= rect.right && mt.clientY >= rect.top && mt.clientY <= (rect.bottom + 60)) {
                const col = Math.floor((mt.clientX - rect.left)/SIZE);
                const row = Math.floor((mt.clientY - rect.top - 70)/SIZE); // Ajuste de offset
                dragPreview = { row, col, valid: canPlace(row, col, shape), shape };
            } else dragPreview = null;
        };

        const endHandler = (ee) => {
            const et = ee.changedTouches[0], rect = canvas.getBoundingClientRect();
            const col = Math.floor((et.clientX - rect.left)/SIZE);
            const row = Math.floor((et.clientY - rect.top - 70)/SIZE);
            if(dragPreview && dragPreview.valid) {
                shape.forEach(([dr,dc]) => gameState.board[row+dr][col+dc] = color);
                gameState.score += shape.length*10; scoreEl.innerText = gameState.score;
                checkLines(); pC.remove(); if(inventory.children.length === 0) initInventory();
                playSound(600, 'sine', 0.1); saveUserData(); setTimeout(checkGameOver, 100);
            } else {
                pC.style.opacity = "1";
                if (Date.now() - startTime < 200) {
                    shape = shape.map(([r,c]) => [c, -r]);
                    const mR = Math.min(...shape.map(p=>p[0])), mC = Math.min(...shape.map(p=>p[1]));
                    shape = shape.map(([r,c]) => [r-mR, c-mC]); render(pC);
                }
            }
            clone.remove(); dragPreview = null;
            document.removeEventListener('touchmove', moveHandler); document.removeEventListener('touchend', endHandler);
        };
        document.addEventListener('touchmove', moveHandler, {passive: false});
        document.addEventListener('touchend', endHandler);
    });

    pC.addEventListener('click', () => {
        shape = shape.map(([r,c]) => [c, -r]);
        const mR = Math.min(...shape.map(p=>p[0])), mC = Math.min(...shape.map(p=>p[1]));
        shape = shape.map(([r,c]) => [r-mR, c-mC]); render(pC); playSound(400, 'sine', 0.05);
    });

    render(pC); inventory.appendChild(pC);
}

function resize() { const w = Math.min(window.innerWidth - 40, 400); canvas.width = w; canvas.height = w; SIZE = w / COLS; }
async function resetGame() { const confirmed = await showSystemModal("REINICIAR", "¿Seguro que quieres reiniciar el nivel actual?", true); if(confirmed) startLevel(gameState.level); }
window.addEventListener('resize', resize);

async function hardReset() {
    const confirmed = await showSystemModal(
        "¡PELIGRO!", 
        "Esto borrará permanentemente tu puntuación y nivel. ¿Estás seguro?", 
        true
    );

    if (confirmed) {
        // 1. Limpiar localStorage del usuario actual
        if (currentUser) {
            localStorage.removeItem(`data_${currentUser}`);
        }

        // 2. Resetear el estado lógico
        gameState = { 
            board: Array(ROWS).fill().map(() => Array(COLS).fill(0)), 
            score: 0, 
            level: 1 
        };

        // 3. Actualizar la interfaz
        scoreEl.innerText = "0";
        document.getElementById('level-display').innerText = "Nivel: 1";
        
        // 4. Reiniciar tablero e inventario
        startLevel(1);
        initInventory();

        // 5. Efecto de sonido de "error" o reset
        playSound(200, 'sawtooth', 0.5, 0.1);
        
        showSystemModal("AVANCE ELIMINADO", "Tu progreso ha vuelto al inicio.");
    }
}