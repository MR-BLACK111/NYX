/* jigsaw on single canvas (3x3) + preview 20s + attempts + highlight wrong pieces Requires file level1.jpeg in same folder. */

const startBtn = document.getElementById("startBtn");
const startScreen = document.getElementById("startScreen");
const imageView = document.getElementById("imageView");
const puzzleView = document.getElementById("puzzleView");
const previewCanvas = document.getElementById("previewCanvas");
const gameCanvas = document.getElementById("gameCanvas");
const countdownEl = document.getElementById("countdown");
const attemptsEl = document.getElementById("attempts");
const puzzleTimerEl = document.getElementById("puzzle-timer");
const finishBtn = document.getElementById("finishBtn");
const dialog = document.getElementById("dialog");
const dialogTitle = document.getElementById("dialogTitle");
const dialogMsg = document.getElementById("dialogMsg");
const skipBtn = document.getElementById("skipBtn");

const PREVIEW_SECONDS = 20;
const PUZZLE_SECONDS = 90;
const INITIAL_ATTEMPTS = 3;

let previewImg = new Image();
let previewTimer = null;
let previewCount = PREVIEW_SECONDS;
let puzzleTimer = null;
let puzzleCount = PUZZLE_SECONDS;
let attempts = INITIAL_ATTEMPTS;
if (attemptsEl) attemptsEl.textContent = attempts;

const ctxPreview = previewCanvas ? previewCanvas.getContext("2d") : null;
const ctx = gameCanvas ? gameCanvas.getContext("2d") : null;

// Level config
let gridSize = 3;
const canvasW = gameCanvas ? gameCanvas.width : 720;
const canvasH = gameCanvas ? gameCanvas.height : 480;
let pieceW = Math.floor(canvasW / gridSize);
let pieceH = Math.floor(canvasH / gridSize);

// knobs arrays
let horizKnobs = [];
let vertKnobs = [];

// pieces state
let pieces = [];
let dragging = null;
let mouse = {x:0,y:0};
let previewDrawn = false;

// منع السلوكيات الغير مرغوب فيها على الموبايل
document.addEventListener('touchstart', function(e) {
    if (e.target.tagName === 'CANVAS') {
        e.preventDefault();
    }
}, { passive: false });

document.addEventListener('touchmove', function(e) {
    if (e.target.tagName === 'CANVAS') {
        e.preventDefault();
    }
}, { passive: false });

document.addEventListener('gesturestart', function(e) {
    e.preventDefault();
});
document.addEventListener('gesturechange', function(e) {
    e.preventDefault();
});
document.addEventListener('gestureend', function(e) {
    e.preventDefault();
});

// تحديث أبعاد القطع عند تغيير gridSize
function updatePieceDimensions() {
    pieceW = Math.floor(canvasW / gridSize);
    pieceH = Math.floor(canvasH / gridSize);
}

// تحسين أبعاد اللعبة للموبايل
function optimizeForMobile() {
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    
    if (isMobile && gameCanvas) {
        const maxPieces = Math.max(gridSize, 4);
        pieceW = Math.floor(window.innerWidth * 0.9 / maxPieces);
        pieceH = Math.floor(window.innerHeight * 0.6 / maxPieces);
        
        gameCanvas.width = pieceW * gridSize;
        gameCanvas.height = pieceH * gridSize;
    }
}

// load preview image and draw name overlay
function loadPreviewImage(src, nameText = "") {
    return new Promise((resolve, reject) => {
        if (!ctxPreview) return reject(new Error("preview canvas missing"));
        
        const img = new Image();
        img.src = src;
        img.onload = () => {
            ctxPreview.clearRect(0,0, previewCanvas.width, previewCanvas.height);
            const w = previewCanvas.width, h = previewCanvas.height;
            const ratio = Math.max(w / img.width, h / img.height);
            const iw = img.width * ratio, ih = img.height * ratio;
            const dx = (w - iw)/2, dy = (h - ih)/2;
            ctxPreview.drawImage(img, dx, dy, iw, ih);
            
            if (nameText) {
                ctxPreview.fillStyle = "rgba(0,0,0,0.28)";
                ctxPreview.fillRect(0, h*0.38, w, h*0.18);
                ctxPreview.font = "bold 56px Cairo, sans-serif";
                ctxPreview.fillStyle = "#ffd166";
                ctxPreview.textAlign = "center";
                ctxPreview.textBaseline = "middle";
                ctxPreview.fillText(nameText, w/2, h/2);
            }
            
            previewImg.src = previewCanvas.toDataURL("image/png");
            previewImg.onload = () => {
                previewDrawn = true;
                resolve();
            };
            previewImg.onerror = () => resolve();
        };
        img.onerror = (e) => reject(e);
    });
}

// generate knobs
function generateKnobs(rows, cols) {
    horizKnobs = Array.from({ length: rows + 1 }, () => Array(cols).fill(0));
    vertKnobs = Array.from({ length: rows }, () => Array(cols + 1).fill(0));
    
    for (let r = 0; r <= rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (r === 0 || r === rows) {
                horizKnobs[r][c] = 0;
            } else {
                horizKnobs[r][c] = -horizKnobs[r - 1][c] || (Math.random() < 0.5 ? 1 : -1);
            }
        }
    }
    
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c <= cols; c++) {
            if (c === 0 || c === cols) {
                vertKnobs[r][c] = 0;
            } else {
                vertKnobs[r][c] = -vertKnobs[r][c - 1] || (Math.random() < 0.5 ? 1 : -1);
            }
        }
    }
}

// create piece Path2D
function createPiecePath(w, h, top, right, bottom, left, knobSizeRatio = 0.22) {
    const p = new Path2D();
    const k = Math.min(w,h) * knobSizeRatio;
    
    p.moveTo(0,0);
    
    if (top === 0) {
        p.lineTo(w, 0);
    } else {
        const midX = w/2;
        const len = w/3;
        p.lineTo(midX - len/2, 0);
        const dir = top;
        p.bezierCurveTo(midX - len/6, 0, midX - k, 0 - dir*k, midX, 0 - dir*k);
        p.bezierCurveTo(midX + k, 0 - dir*k, midX + len/6, 0, midX + len/2, 0);
        p.lineTo(w, 0);
    }
    
    if (right === 0) {
        p.lineTo(w, h);
    } else {
        const midY = h/2;
        const len = h/3;
        const dir = right;
        p.lineTo(w, midY - len/2);
        p.bezierCurveTo(w, midY - len/6, w + dir*k, midY - k, w + dir*k, midY);
        p.bezierCurveTo(w + dir*k, midY + k, w, midY + len/6, w, midY + len/2);
        p.lineTo(w, h);
    }
    
    if (bottom === 0) {
        p.lineTo(0, h);
    } else {
        const midX = w/2;
        const len = w/3;
        const dir = bottom;
        p.lineTo(midX + len/2, h);
        p.bezierCurveTo(midX + len/6, h, midX + k, h + dir*k, midX, h + dir*k);
        p.bezierCurveTo(midX - k, h + dir*k, midX - len/6, h, midX - len/2, h);
        p.lineTo(0, h);
    }
    
    if (left === 0) {
        p.closePath();
    } else {
        const midY = h/2;
        const len = h/3;
        const dir = left;
        p.lineTo(0, midY + len/2);
        p.bezierCurveTo(0, midY + len/6, 0 - dir*k, midY + k, 0 - dir*k, midY);
        p.bezierCurveTo(0 - dir*k, midY - k, 0, midY - len/6, 0, midY - len/2);
        p.closePath();
    }
    
    return p;
}

// build pieces structures
function buildPieces(rows) {
    pieces = [];
    generateKnobs(rows, rows);
    let all = [];
    
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < rows; c++) {
            const top = horizKnobs[r][c] || 0;
            const bottom = horizKnobs[r+1][c] || 0;
            const left = vertKnobs[r][c] || 0;
            const right = vertKnobs[r][c+1] || 0;
            
            const path = createPiecePath(pieceW, pieceH, top, right, bottom, left, 0.18);
            all.push({ r, c, correctIndex: r*rows + c, currentIndex: null, path, top, right, bottom, left });
        }
    }
    
    all.sort(() => Math.random() - 0.5);
    
    all.forEach((p, idx) => {
        p.currentIndex = idx;
        p.slotX = (idx % rows) * pieceW;
        p.slotY = Math.floor(idx / rows) * pieceH;
        pieces.push(p);
    });
}

// render entire game canvas
function renderAll(highlightWrong=false) {
    if (!ctx) return;
    
    ctx.clearRect(0,0,canvasW,canvasH);
    
    if (previewDrawn) {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.drawImage(previewImg, 0, 0, canvasW, canvasH);
        ctx.restore();
    } else {
        ctx.fillStyle = "#111";
        ctx.fillRect(0,0,canvasW,canvasH);
    }
    
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(0,0,canvasW,canvasH);
    
    for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (dragging && dragging.piece === p) continue;
        drawPieceAtSlot(p, p.slotX, p.slotY, highlightWrong);
    }
    
    if (dragging) {
        const p = dragging.piece;
        const drawX = mouse.x - dragging.offsetX;
        const drawY = mouse.y - dragging.offsetY;
        drawPieceFloating(p, drawX, drawY);
    }
}

// رسم القطعة في مكانها
function drawPieceAtSlot(piece, topLeftX, topLeftY, highlightWrong = false) {
    if (!ctx) return;
    
    ctx.save();
    ctx.translate(topLeftX, topLeftY);
    
    const gradient = ctx.createLinearGradient(0, 0, pieceW, pieceH);
    gradient.addColorStop(0, "rgba(0,0,0,0.15)");
    gradient.addColorStop(0.5, "rgba(255,255,255,0.03)");
    gradient.addColorStop(1, "rgba(0,0,0,0.15)");
    
    ctx.beginPath();
    ctx.clip(piece.path);
    
    const sx = piece.c * pieceW;
    const sy = piece.r * pieceH;
    ctx.drawImage(
        previewImg,
        sx - 0.5, sy - 0.5, pieceW + 1, pieceH + 1,
        -0.5, -0.5, pieceW + 1, pieceH + 1
    );
    
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, pieceW, pieceH);
    ctx.restore();
    
    ctx.save();
    ctx.translate(topLeftX, topLeftY);
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = 4;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#111";
    ctx.stroke(piece.path);
    ctx.restore();
    
    if (highlightWrong && !isPieceInCorrectSlot(piece)) {
        ctx.save();
        ctx.translate(topLeftX, topLeftY);
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(255,0,0,0.8)";
        ctx.stroke(piece.path);
        ctx.restore();
    }
}

// رسم القطعة أثناء السحب
function drawPieceFloating(piece, x, y) {
    if (!ctx) return;
    
    const scale = dragging?.scale || 1.0;
    const centerX = pieceW / 2;
    const centerY = pieceH / 2;
    
    ctx.save();
    ctx.translate(x + centerX, y + centerY);
    ctx.scale(scale, scale);
    ctx.translate(-centerX, -centerY);
    
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 3;
    
    ctx.beginPath();
    ctx.clip(piece.path);
    
    const sx = piece.c * pieceW;
    const sy = piece.r * pieceH;
    ctx.drawImage(
        previewImg,
        sx - 0.5, sy - 0.5, pieceW + 1, pieceH + 1,
        -0.5, -0.5, pieceW + 1, pieceH + 1
    );
    
    const gradient = ctx.createLinearGradient(0, 0, pieceW, pieceH);
    gradient.addColorStop(0, "rgba(255,255,255,0.05)");
    gradient.addColorStop(0.5, "rgba(0,0,0,0.05)");
    gradient.addColorStop(1, "rgba(0,0,0,0.2)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, pieceW, pieceH);
    ctx.restore();
    
    ctx.save();
    ctx.translate(x, y);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "#111";
    ctx.stroke(piece.path);
    ctx.restore();
}

// دالة موحدة لسقوط القطعة
function handlePieceDrop() {
    if (!dragging) return;
    
    const targetIdx = getSlotIndexAt(mouse.x, mouse.y);
    const draggedPiece = dragging.piece;
    const correctX = (draggedPiece.correctIndex % gridSize) * pieceW;
    const correctY = Math.floor(draggedPiece.correctIndex / gridSize) * pieceH;
    const currentX = mouse.x - dragging.offsetX;
    const currentY = mouse.y - dragging.offsetY;
    const distance = Math.hypot(currentX - correctX, currentY - correctY);
    
    if (distance < 30) {
        const correctIdx = draggedPiece.correctIndex;
        const targetPiece = pieces.find(p => p.currentIndex === correctIdx);
        if (targetPiece && targetPiece !== draggedPiece) {
            const steps = 8;
            let step = 0;
            const startX = currentX;
            const startY = currentY;
            
            const snapAnim = setInterval(() => {
                step++;
                const t = step / steps;
                draggedPiece.slotX = startX + (correctX - startX) * t;
                draggedPiece.slotY = startY + (correctY - startY) * t;
                renderAll(false);
                if (step >= steps) {
                    clearInterval(snapAnim);
                    swapPieces(draggedPiece, targetPiece);
                    renderAll(false);
                }
            }, 20);
        }
    } else if (targetIdx !== null) {
        const targetPiece = pieces.find(p => p.currentIndex === targetIdx);
        if (targetPiece && targetPiece !== draggedPiece) {
            swapPieces(draggedPiece, targetPiece);
        }
    }
    
    pieces.forEach(p => {
        p.slotX = (p.currentIndex % gridSize) * pieceW;
        p.slotY = Math.floor(p.currentIndex / gridSize) * pieceH;
    });
    
    dragging = null;
    renderAll(false);
}

// helper functions
function findPieceAt(x,y) {
    if (!ctx) return null;
    
    for (let i = pieces.length -1; i >=0; i--) {
        const p = pieces[i];
        if (dragging && dragging.piece === p) continue;
        
        const slotX = p.slotX;
        const slotY = p.slotY;
        ctx.save();
        ctx.translate(slotX, slotY);
        const isInside = ctx.isPointInPath(p.path, x - slotX, y - slotY);
        ctx.restore();
        if (isInside) return p;
    }
    return null;
}

function getSlotIndexAt(x,y, rows=gridSize) {
    if (x < 0 || x >= canvasW || y < 0 || y >= canvasH) return null;
    const col = Math.floor(x / pieceW);
    const row = Math.floor(y / pieceH);
    return row * rows + col;
}

function getPieceBySlotIndex(idx) {
    return pieces.find(p => p.currentIndex === idx);
}

function isPieceInCorrectSlot(piece) {
    return piece.currentIndex === piece.correctIndex;
}

function swapPieces(a, b) {
    const tempIdx = a.currentIndex;
    a.currentIndex = b.currentIndex;
    b.currentIndex = tempIdx;
    
    a.slotX = (a.currentIndex % gridSize) * pieceW;
    a.slotY = Math.floor(a.currentIndex / gridSize) * pieceH;
    b.slotX = (b.currentIndex % gridSize) * pieceW;
    b.slotY = Math.floor(b.currentIndex / gridSize) * pieceH;
}

function checkFinish() {
    return pieces.every(p => p.currentIndex === p.correctIndex);
}

// finish button behavior
if (finishBtn) {
    finishBtn.addEventListener("click", () => {
        if (finishBtn.classList.contains("disabled")) return;
        
        const ok = checkFinish();
        if (ok) {
            showDialog("👏 برافو يا نجم", "جاهز للي جي؟");
            setTimeout(() => {
                hideDialog();
                const levelSelect = document.getElementById("level");
                const currentLevel = parseInt(levelSelect.value);
                if (currentLevel === 1) {
                    levelSelect.value = "2";
                    window.gridSize = 4;
                    startGameFlow("level2.jpeg", 2, 4);
                } else {
                    resetToStart(true);
                }
            }, 1500);
        } else {
            highlightWrongFor10s();
            attempts = Math.max(0, attempts - 1);
            if (attemptsEl) attemptsEl.textContent = attempts;
            
            if (attempts <= 0) {
                showDialog("😔", "ينفع كدا يعم؟ زعلتني منك 😔\nيعم ماشي جرب تاني بس ركز!!");
                setTimeout(() => resetToStart(true), 5000);
            } else {
                showDialog("❌", "الترتيب غلط، حاول تاني!");
                setTimeout(() => hideDialog(), 1500);
                setTimeout(() => {
                    drawPreviewAndStart();
                }, 10000);
            }
        }
    });
}

// skip button handler
if (skipBtn) {
    skipBtn.addEventListener("click", () => {
        clearInterval(previewTimer);
        skipBtn.style.display = "none";
        startPuzzlePhase();
    });
}

function highlightWrongFor10s() {
    renderAll(true);
}

// preview countdown and start puzzle
function drawPreviewAndStart() {
    if (imageView) imageView.classList.remove("hidden");
    if (puzzleView) puzzleView.classList.add("hidden");
    if (startScreen) startScreen.classList.add("hidden");
    
    previewCount = PREVIEW_SECONDS;
    if (countdownEl) countdownEl.textContent = previewCount;
    
    clearInterval(previewTimer);
    if (skipBtn) skipBtn.style.display = "block";
    
    function updatePreviewTimer() {
        previewCount--;
        if (countdownEl) countdownEl.textContent = previewCount;
        
        if (previewCount <= 0) {
            clearInterval(previewTimer);
            startPuzzlePhase();
        }
    }
    
    previewTimer = setInterval(updatePreviewTimer, 1000);
}

function startPuzzlePhase() {
    if (imageView) imageView.classList.add("hidden");
    if (puzzleView) puzzleView.classList.remove("hidden");
    
    const levelSelect = document.getElementById("level");
    const levelTitle = document.getElementById("levelTitle");
    
    if (levelSelect && levelTitle) {
        const level = parseInt(levelSelect.value);
        const titles = [
            "المستوى 1 🧩", "المستوى 2 🔥", "المستوى 3 💥", "المستوى 4 ⚡", "المستوى 5 👑",
            "المستوى 6 🌀", "المستوى 7 💎", "المستوى 8 🧠", "المستوى 9 🕹️", "المستوى 10 🚀"
        ];
        
        levelTitle.textContent = titles[level - 1] || `المستوى ${level}`;
        
        gridSize = level < 3 ? 3 : 3 + Math.floor((level - 1) / 2);
        updatePieceDimensions();
        optimizeForMobile();
        
        buildPieces(gridSize);
        pieces.forEach((p, idx) => {
            p.currentIndex = idx;
            p.slotX = (idx % gridSize) * pieceW;
            p.slotY = Math.floor(idx / gridSize) * pieceH;
        });
        
        if (finishBtn) finishBtn.classList.remove("disabled");
        renderAll(false);
        startPuzzleTimer();
    }
}

// عداد الوقت لكل جولة
function startPuzzleTimer() {
    clearInterval(puzzleTimer);
    puzzleCount = PUZZLE_SECONDS;
    if (puzzleTimerEl) puzzleTimerEl.textContent = puzzleCount;
    
    puzzleTimer = setInterval(() => {
        puzzleCount--;
        if (puzzleTimerEl) puzzleTimerEl.textContent = puzzleCount;
        
        if (puzzleCount <= 0) {
            clearInterval(puzzleTimer);
            if (!dragging) {
                attempts = Math.max(0, attempts - 1);
                if (attemptsEl) attemptsEl.textContent = attempts;
                
                if (attempts <= 0) {
                    showDialog("😔", "خلصت المحاولات 😢 جرب تاني!");
                    setTimeout(() => resetToStart(true), 4000);
                } else {
                    drawPreviewAndStart();
                }
            }
        }
    }, 1000);
}

// pointer events for desktop
if (gameCanvas) {
    gameCanvas.addEventListener("pointerdown", (e) => {
        const rect = gameCanvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
        
        const hitExpand = Math.max(8, Math.min(20, Math.floor(Math.min(pieceW, pieceH) * 0.1)));
        const p = pieces.find(piece => {
            const slotX = piece.slotX - hitExpand;
            const slotY = piece.slotY - hitExpand;
            const slotW = pieceW + hitExpand * 2;
            const slotH = pieceH + hitExpand * 2;
            return mouse.x >= slotX && mouse.x <= slotX + slotW && 
                   mouse.y >= slotY && mouse.y <= slotY + slotH;
        });
        
        if (!p) return;
        
        dragging = {
            piece: p,
            offsetX: mouse.x - p.slotX,
            offsetY: mouse.y - p.slotY,
            scale: 1.12,
        };
        
        const idx = pieces.indexOf(p);
        if (idx > -1) {
            pieces.splice(idx, 1);
            pieces.push(p);
        }
        
        gameCanvas.setPointerCapture(e.pointerId);
        renderAll(false);
    });
    
    gameCanvas.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const rect = gameCanvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
        renderAll(false);
    });
    
    gameCanvas.addEventListener("pointerup", (e) => {
        if (!dragging) return;
        const rect = gameCanvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
        
        handlePieceDrop();
    });
    
    gameCanvas.addEventListener("pointercancel", () => {
        dragging = null;
        renderAll(false);
    });
}

// === Touch Events for Mobile ===
if (gameCanvas) {
    gameCanvas.addEventListener("touchstart", (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        const rect = gameCanvas.getBoundingClientRect();
        
        const scaleX = gameCanvas.width / rect.width;
        const scaleY = gameCanvas.height / rect.height;
        
        mouse.x = (touch.clientX - rect.left) * scaleX;
        mouse.y = (touch.clientY - rect.top) * scaleY;
        
        const hitExpand = Math.max(8, Math.min(20, Math.floor(Math.min(pieceW, pieceH) * 0.1)));
        const p = pieces.find(piece => {
            const slotX = piece.slotX - hitExpand;
            const slotY = piece.slotY - hitExpand;
            const slotW = pieceW + hitExpand * 2;
            const slotH = pieceH + hitExpand * 2;
            return mouse.x >= slotX && mouse.x <= slotX + slotW && 
                   mouse.y >= slotY && mouse.y <= slotY + slotH;
        });
        
        if (p) {
            dragging = {
                piece: p,
                offsetX: mouse.x - p.slotX,
                offsetY: mouse.y - p.slotY,
                scale: 1.12,
                startX: mouse.x,
                startY: mouse.y,
                isTouch: true
            };
            
            const idx = pieces.indexOf(p);
            if (idx > -1) {
                pieces.splice(idx, 1);
                pieces.push(p);
            }
            renderAll(false);
        }
    });
    
    gameCanvas.addEventListener("touchmove", (e) => {
        if (!dragging) return;
        e.preventDefault();
        const touch = e.touches[0];
        const rect = gameCanvas.getBoundingClientRect();
        
        const scaleX = gameCanvas.width / rect.width;
        const scaleY = gameCanvas.height / rect.height;
        
        mouse.x = (touch.clientX - rect.left) * scaleX;
        mouse.y = (touch.clientY - rect.top) * scaleY;
        renderAll(false);
    });
    
    gameCanvas.addEventListener("touchend", (e) => {
        if (!dragging) return;
        e.preventDefault();
        
        handlePieceDrop();
    });
    
    gameCanvas.addEventListener("touchcancel", (e) => {
        if (!dragging) return;
        e.preventDefault();
        dragging = null;
        renderAll(false);
    });
}

// show/hide dialog
function showDialog(title, msg) {
    if (dialogTitle) dialogTitle.textContent = title;
    if (dialogMsg) dialogMsg.innerHTML = msg.replace(/\n/g, "<br/>");
    if (dialog) dialog.classList.remove("hidden");
}

function hideDialog() {
    if (dialog) dialog.classList.add("hidden");
}

function resetToStart(full = false) {
    clearInterval(previewTimer);
    clearInterval(puzzleTimer);
    hideDialog();
    
    if (full) attempts = INITIAL_ATTEMPTS;
    if (attemptsEl) attemptsEl.textContent = attempts;
    previewCount = PREVIEW_SECONDS;
    
    if (imageView) imageView.classList.add("hidden");
    if (puzzleView) puzzleView.classList.add("hidden");
    if (startScreen) startScreen.classList.remove("hidden");
    
    pieces = [];
    if (finishBtn) finishBtn.classList.add("disabled");
}

async function startGameFlow(imageSrc, levelNum = 1, grid = 3) {
    try {
        optimizeForMobile();
        
        await loadPreviewImage(imageSrc, "");
        
        const imageTitle = document.querySelector("#imageView h2");
        const puzzleTitle = document.querySelector("#puzzleView .level-title");
        const levelTexts = {
            1: "🔆 ركّز في الصورة - المستوى الأول",
            2: "🔥 ركّز في الصورة - المستوى الثاني", 
            3: "⚡ ركّز في الصورة - المستوى الثالث",
            4: "🌙 ركّز في الصورة - المستوى الرابع",
            5: "🌟 ركّز في الصورة - المستوى الخامس",
        };
        
        const text = levelTexts[levelNum] || `🧩 ركّز في الصورة - المستوى ${levelNum}`;
        if (imageTitle) imageTitle.textContent = text;
        if (puzzleTitle) puzzleTitle.textContent = text.replace("ركّز في الصورة - ", "");
        
        drawPreviewAndStart();
        
    } catch (err) {
        console.error("Error loading preview image:", err);
        alert("⚠️ خطأ في تحميل الصورة. تأكد من وجود ملف الصورة في نفس المجلد.");
    }
}

if (startBtn) {
    startBtn.addEventListener("click", () => {
        const levelSelect = document.getElementById("level");
        const level = parseInt(levelSelect.value) || 1;
        
        let grid;
        if (level === 1) grid = 3;
        else if (level === 2) grid = 4;
        else grid = 5;
        
        const imageSrc = `level${level}.jpeg`;
        startGameFlow(imageSrc, level, grid);
    });
}