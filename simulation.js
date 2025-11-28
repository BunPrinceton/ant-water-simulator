// Ant & Water Simulator
// Simulates ant behavior around water - avoidance and border following

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// State
let mode = 'drawWater'; // 'drawWater', 'eraseWater', 'addAnts'
let isMouseDown = false;
let brushSize = 2;
let antSpeed = 1;
let selectedColor = 'orange';
let fillOpacity = 0.4;
let trailOpacity = 0.4;
let zoomLevel = 1;
let panX = 0;
let panY = 0;
let currentSizeMode = 'small'; // 'small', 'medium', 'large'

// Canvas size presets - all same 4:3 aspect ratio
const CANVAS_SIZES = {
    small: { width: 800, height: 600 },
    medium: { width: 1000, height: 750 },
    large: { width: 1200, height: 900 }
};

// Color definitions
const PHEROMONE_COLORS = {
    orange: { r: 255, g: 176, b: 102, hex: '#ffb066' },
    red: { r: 255, g: 107, b: 107, hex: '#ff6b6b' },
    pink: { r: 240, g: 101, b: 149, hex: '#f06595' },
    purple: { r: 204, g: 93, b: 232, hex: '#cc5de8' },
    blue: { r: 92, g: 124, b: 250, hex: '#5c7cfa' },
    cyan: { r: 34, g: 184, b: 207, hex: '#22b8cf' },
    green: { r: 81, g: 207, b: 102, hex: '#51cf66' },
    yellow: { r: 252, g: 196, b: 25, hex: '#fcc419' }
};

// Territory tracking
let territoryCount = 0;
let lastFloodFillCheck = 0;
const FLOOD_FILL_INTERVAL = 500; // Check every 500ms

// Water grid (for collision detection)
const GRID_SIZE = 4; // Pixels per grid cell
const gridWidth = Math.ceil(canvas.width / GRID_SIZE);
const gridHeight = Math.ceil(canvas.height / GRID_SIZE);
let waterGrid = new Uint8Array(gridWidth * gridHeight);

// Pheromone layer (for trail visualization)
let pheromoneCanvas = document.createElement('canvas');
pheromoneCanvas.width = canvas.width;
pheromoneCanvas.height = canvas.height;
let pheromoneCtx = pheromoneCanvas.getContext('2d');

// Pheromone grid for flood-fill detection (finer resolution for better detection)
const PHEROMONE_GRID_SIZE = 4;
const pGridWidth = Math.ceil(canvas.width / PHEROMONE_GRID_SIZE);
const pGridHeight = Math.ceil(canvas.height / PHEROMONE_GRID_SIZE);
let pheromoneGrid = new Uint16Array(pGridWidth * pGridHeight); // Use 16-bit for higher values
let filledTerritories = new Uint16Array(pGridWidth * pGridHeight); // Tracks filled areas

// Ants
let ants = [];

class Ant {
    constructor(x, y, color = 'orange') {
        this.x = x;
        this.y = y;
        this.angle = Math.random() * Math.PI * 2;
        this.turnRate = 0.1;
        this.wanderStrength = 0.3;
        this.size = 4;
        this.borderFollowTime = 0;
        this.borderFollowDirection = 1; // 1 = right, -1 = left
        this.lastPositions = [];
        this.stuck = 0;
        this.color = color;
        this.colorData = PHEROMONE_COLORS[color];
    }

    update() {
        const speed = antSpeed;

        // Store last position for stuck detection
        this.lastPositions.push({x: this.x, y: this.y});
        if (this.lastPositions.length > 30) this.lastPositions.shift();

        // Check if stuck (not moving much)
        if (this.lastPositions.length >= 30) {
            const first = this.lastPositions[0];
            const dist = Math.hypot(this.x - first.x, this.y - first.y);
            if (dist < 5) {
                this.stuck++;
                if (this.stuck > 10) {
                    // Random escape
                    this.angle = Math.random() * Math.PI * 2;
                    this.stuck = 0;
                    this.borderFollowTime = 0;
                }
            } else {
                this.stuck = 0;
            }
        }

        // Wander behavior
        if (this.borderFollowTime <= 0) {
            this.angle += (Math.random() - 0.5) * this.wanderStrength;
        }

        // Calculate next position
        let nextX = this.x + Math.cos(this.angle) * speed;
        let nextY = this.y + Math.sin(this.angle) * speed;

        // Check for water ahead
        const lookAhead = 8;
        const checkX = this.x + Math.cos(this.angle) * lookAhead;
        const checkY = this.y + Math.sin(this.angle) * lookAhead;

        if (this.isWater(checkX, checkY) || this.isWater(nextX, nextY)) {
            // Start border following
            this.borderFollowTime = 30 + Math.random() * 30;

            // Decide which direction to follow (check both sides)
            const leftAngle = this.angle + Math.PI / 2;
            const rightAngle = this.angle - Math.PI / 2;
            const leftClear = !this.isWater(
                this.x + Math.cos(leftAngle) * 10,
                this.y + Math.sin(leftAngle) * 10
            );
            const rightClear = !this.isWater(
                this.x + Math.cos(rightAngle) * 10,
                this.y + Math.sin(rightAngle) * 10
            );

            if (leftClear && !rightClear) {
                this.borderFollowDirection = 1;
            } else if (rightClear && !leftClear) {
                this.borderFollowDirection = -1;
            } else {
                // Both or neither clear, pick randomly or keep current
                if (Math.random() < 0.1) {
                    this.borderFollowDirection = Math.random() < 0.5 ? 1 : -1;
                }
            }
        }

        // Border following behavior
        if (this.borderFollowTime > 0) {
            this.borderFollowTime--;

            // Turn parallel to water edge
            const turnAmount = 0.15 * this.borderFollowDirection;

            // Check if water is still nearby on the inside
            const insideAngle = this.angle - (Math.PI / 2) * this.borderFollowDirection;
            const insideX = this.x + Math.cos(insideAngle) * 8;
            const insideY = this.y + Math.sin(insideAngle) * 8;

            if (!this.isWater(insideX, insideY)) {
                // Water ended, turn slightly toward where it was
                this.angle -= turnAmount * 0.5;
            }

            // Check ahead again after turning
            nextX = this.x + Math.cos(this.angle) * speed;
            nextY = this.y + Math.sin(this.angle) * speed;

            if (this.isWater(nextX, nextY)) {
                // Still hitting water, turn away
                this.angle += turnAmount * 2;
                nextX = this.x + Math.cos(this.angle) * speed;
                nextY = this.y + Math.sin(this.angle) * speed;
            }
        }

        // Boundary checking
        const margin = 10;
        if (nextX < margin) {
            nextX = margin;
            this.angle = Math.random() * Math.PI - Math.PI / 2;
        }
        if (nextX > canvas.width - margin) {
            nextX = canvas.width - margin;
            this.angle = Math.random() * Math.PI + Math.PI / 2;
        }
        if (nextY < margin) {
            nextY = margin;
            this.angle = Math.random() * Math.PI;
        }
        if (nextY > canvas.height - margin) {
            nextY = canvas.height - margin;
            this.angle = -Math.random() * Math.PI;
        }

        // Final water check - don't enter water
        if (!this.isWater(nextX, nextY)) {
            // Leave pheromone trail
            this.leavePheromone();

            this.x = nextX;
            this.y = nextY;
        } else {
            // Can't move forward, turn more aggressively
            this.angle += (Math.random() - 0.5) * Math.PI;
            this.borderFollowTime = 20;
        }
    }

    isWater(x, y) {
        const gx = Math.floor(x / GRID_SIZE);
        const gy = Math.floor(y / GRID_SIZE);
        if (gx < 0 || gx >= gridWidth || gy < 0 || gy >= gridHeight) return false;
        return waterGrid[gy * gridWidth + gx] === 1;
    }

    leavePheromone() {
        const c = this.colorData;
        pheromoneCtx.fillStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${trailOpacity})`;
        pheromoneCtx.beginPath();
        pheromoneCtx.arc(this.x, this.y, 3, 0, Math.PI * 2);
        pheromoneCtx.fill();

        // Update pheromone grid for flood-fill detection
        // Mark a 5x5 area to ensure solid connectivity
        const pgx = Math.floor(this.x / PHEROMONE_GRID_SIZE);
        const pgy = Math.floor(this.y / PHEROMONE_GRID_SIZE);
        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                const nx = pgx + dx;
                const ny = pgy + dy;
                if (nx >= 0 && nx < pGridWidth && ny >= 0 && ny < pGridHeight) {
                    const idx = ny * pGridWidth + nx;
                    pheromoneGrid[idx] = Math.min(65535, pheromoneGrid[idx] + 1000); // Stronger accumulation
                }
            }
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        // Body - use ant's color, brighter when border following
        const baseColor = this.colorData.hex;
        ctx.fillStyle = this.borderFollowTime > 0 ? '#ffd93d' : baseColor;

        // Abdomen
        ctx.beginPath();
        ctx.ellipse(-4, 0, 4, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Thorax
        ctx.beginPath();
        ctx.ellipse(1, 0, 3, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Head
        ctx.beginPath();
        ctx.ellipse(5, 0, 2.5, 2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Antennae
        ctx.strokeStyle = this.borderFollowTime > 0 ? '#ffd93d' : baseColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(6, -1);
        ctx.lineTo(9, -3);
        ctx.moveTo(6, 1);
        ctx.lineTo(9, 3);
        ctx.stroke();

        // Legs
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
            const lx = -2 + i * 2;
            ctx.moveTo(lx, -2);
            ctx.lineTo(lx - 1, -5);
            ctx.moveTo(lx, 2);
            ctx.lineTo(lx - 1, 5);
        }
        ctx.stroke();

        ctx.restore();
    }
}

// Water drawing
function setWater(x, y, value) {
    const gx = Math.floor(x / GRID_SIZE);
    const gy = Math.floor(y / GRID_SIZE);
    if (gx >= 0 && gx < gridWidth && gy >= 0 && gy < gridHeight) {
        waterGrid[gy * gridWidth + gx] = value;
    }
}

function drawWaterAt(x, y, erase = false) {
    const value = erase ? 0 : 1;
    const radius = brushSize;

    for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
            if (dx * dx + dy * dy <= radius * radius) {
                setWater(x + dx, y + dy, value);
            }
        }
    }
}

function renderWater() {
    // Draw water cells
    ctx.fillStyle = '#4dabf7';

    for (let gy = 0; gy < gridHeight; gy++) {
        for (let gx = 0; gx < gridWidth; gx++) {
            if (waterGrid[gy * gridWidth + gx] === 1) {
                ctx.fillRect(gx * GRID_SIZE, gy * GRID_SIZE, GRID_SIZE, GRID_SIZE);
            }
        }
    }

    // Add water shine/ripple effect
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    const time = Date.now() / 1000;

    for (let gy = 0; gy < gridHeight; gy += 3) {
        for (let gx = 0; gx < gridWidth; gx += 3) {
            if (waterGrid[gy * gridWidth + gx] === 1) {
                const shimmer = Math.sin(time * 2 + gx * 0.5 + gy * 0.3) * 0.5 + 0.5;
                if (shimmer > 0.7) {
                    ctx.fillRect(gx * GRID_SIZE, gy * GRID_SIZE, GRID_SIZE * 2, GRID_SIZE);
                }
            }
        }
    }
}

function calculateWaterCoverage() {
    let waterCells = 0;
    const totalCells = gridWidth * gridHeight;
    for (let i = 0; i < waterGrid.length; i++) {
        if (waterGrid[i] === 1) waterCells++;
    }
    return ((waterCells / totalCells) * 100).toFixed(1);
}

// Pheromone flood-fill detection
// Finds ALL enclosed areas surrounded by pheromone trails (including internal loops)
function checkForEnclosedAreas() {
    const THRESHOLD = 50; // Minimum pheromone strength to count as a wall

    // Create a wall map (pheromone ONLY - not water)
    const isWall = new Uint8Array(pGridWidth * pGridHeight);
    for (let i = 0; i < pGridWidth * pGridHeight; i++) {
        if (pheromoneGrid[i] >= THRESHOLD) {
            isWall[i] = 1;
        }
    }

    // Find all distinct regions using connected component labeling
    const regionId = new Int16Array(pGridWidth * pGridHeight); // 0 = unvisited, -1 = wall, >0 = region ID
    let currentRegion = 0;
    const regionSizes = new Map(); // regionId -> size
    const regionTouchesEdge = new Map(); // regionId -> boolean

    // Mark walls
    for (let i = 0; i < isWall.length; i++) {
        if (isWall[i]) regionId[i] = -1;
    }

    // Flood fill to find all regions
    for (let y = 0; y < pGridHeight; y++) {
        for (let x = 0; x < pGridWidth; x++) {
            const idx = y * pGridWidth + x;

            // Skip if already processed or is a wall
            if (regionId[idx] !== 0) continue;

            // Start a new region
            currentRegion++;
            const queue = [{x, y}];
            let size = 0;
            let touchesEdge = false;

            while (queue.length > 0) {
                const cell = queue.shift();
                const cellIdx = cell.y * pGridWidth + cell.x;

                if (regionId[cellIdx] !== 0) continue; // Already visited

                regionId[cellIdx] = currentRegion;
                size++;

                // Check if this cell touches the edge
                if (cell.x === 0 || cell.x === pGridWidth - 1 || cell.y === 0 || cell.y === pGridHeight - 1) {
                    touchesEdge = true;
                }

                // Add neighbors
                const neighbors = [
                    {x: cell.x - 1, y: cell.y},
                    {x: cell.x + 1, y: cell.y},
                    {x: cell.x, y: cell.y - 1},
                    {x: cell.x, y: cell.y + 1}
                ];

                for (const n of neighbors) {
                    if (n.x < 0 || n.x >= pGridWidth || n.y < 0 || n.y >= pGridHeight) continue;
                    const nIdx = n.y * pGridWidth + n.x;
                    if (regionId[nIdx] === 0) { // Unvisited non-wall
                        queue.push(n);
                    }
                }
            }

            regionSizes.set(currentRegion, size);
            regionTouchesEdge.set(currentRegion, touchesEdge);
        }
    }

    // Fill regions that don't touch the edge and aren't already filled
    const newFilled = new Uint16Array(filledTerritories);
    let newTerritories = 0;

    for (let [regId, size] of regionSizes) {
        // Skip if touches edge (not enclosed) or too small
        if (regionTouchesEdge.get(regId) || size < 6) continue;

        // Check if this region is already filled
        let alreadyFilled = false;
        for (let i = 0; i < regionId.length; i++) {
            if (regionId[i] === regId && filledTerritories[i] > 0) {
                alreadyFilled = true;
                break;
            }
        }
        if (alreadyFilled) continue;

        // This is a new enclosed region! Fill it
        newTerritories++;
        const hue = (territoryCount + newTerritories) * 47 % 360;

        for (let i = 0; i < regionId.length; i++) {
            if (regionId[i] === regId) {
                newFilled[i] = hue + 1;
            }
        }
    }

    filledTerritories = newFilled;
    territoryCount += newTerritories;

    return newTerritories;
}

function isWaterAtPGrid(pgx, pgy) {
    // Check if any water exists in this pheromone grid cell
    const startX = pgx * PHEROMONE_GRID_SIZE / GRID_SIZE;
    const startY = pgy * PHEROMONE_GRID_SIZE / GRID_SIZE;
    const endX = Math.min(startX + PHEROMONE_GRID_SIZE / GRID_SIZE, gridWidth);
    const endY = Math.min(startY + PHEROMONE_GRID_SIZE / GRID_SIZE, gridHeight);

    for (let wy = Math.floor(startY); wy < endY; wy++) {
        for (let wx = Math.floor(startX); wx < endX; wx++) {
            if (wx >= 0 && wx < gridWidth && wy >= 0 && wy < gridHeight) {
                if (waterGrid[wy * gridWidth + wx] === 1) return true;
            }
        }
    }
    return false;
}

function renderFilledTerritories() {
    for (let y = 0; y < pGridHeight; y++) {
        for (let x = 0; x < pGridWidth; x++) {
            const hue = filledTerritories[y * pGridWidth + x];
            if (hue > 0) {
                ctx.fillStyle = `hsla(${hue - 1}, 70%, 50%, ${fillOpacity})`;
                ctx.fillRect(
                    x * PHEROMONE_GRID_SIZE,
                    y * PHEROMONE_GRID_SIZE,
                    PHEROMONE_GRID_SIZE,
                    PHEROMONE_GRID_SIZE
                );
            }
        }
    }
}

function fadePheromoneGrid() {
    // Gradually reduce pheromone grid values (very slow fade for better detection)
    for (let i = 0; i < pheromoneGrid.length; i++) {
        if (pheromoneGrid[i] > 0) {
            pheromoneGrid[i] = Math.max(0, pheromoneGrid[i] - 1);
        }
    }
}

// Main render loop
function render() {
    const now = Date.now();

    // Fade pheromones
    pheromoneCtx.fillStyle = 'rgba(45, 45, 68, 0.02)';
    pheromoneCtx.fillRect(0, 0, canvas.width, canvas.height);

    // Fade pheromone grid
    fadePheromoneGrid();

    // Periodically check for enclosed areas
    if (now - lastFloodFillCheck > FLOOD_FILL_INTERVAL) {
        checkForEnclosedAreas();
        lastFloodFillCheck = now;
    }

    // Clear main canvas
    ctx.fillStyle = '#2d2d44';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Apply zoom transform
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(zoomLevel, zoomLevel);
    ctx.translate(-canvas.width / 2 + panX, -canvas.height / 2 + panY);

    // Draw grid pattern (subtle)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
    ctx.lineWidth = 1 / zoomLevel;
    for (let x = 0; x < canvas.width; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }

    // Draw filled territories first (behind everything)
    renderFilledTerritories();

    // Draw pheromone trails
    ctx.drawImage(pheromoneCanvas, 0, 0);

    // Draw water
    renderWater();

    // Update and draw ants
    for (const ant of ants) {
        ant.update();
        ant.draw();
    }

    ctx.restore();

    // Update stats (both displays)
    const antCountStr = ants.length;
    const waterCoverageStr = calculateWaterCoverage();
    document.getElementById('antCount').textContent = antCountStr;
    document.getElementById('waterCoverage').textContent = waterCoverageStr;
    document.getElementById('territoryCount').textContent = territoryCount;
    document.getElementById('antCount2').textContent = antCountStr;
    document.getElementById('waterCoverage2').textContent = waterCoverageStr;
    document.getElementById('territoryCount2').textContent = territoryCount;

    requestAnimationFrame(render);
}

// Event handlers
canvas.addEventListener('mousedown', (e) => {
    isMouseDown = true;
    // Only handle water drawing on mousedown
    if (mode === 'drawWater' || mode === 'eraseWater') {
        handleCanvasAction(e);
    }
});

canvas.addEventListener('mousemove', (e) => {
    if (isMouseDown) {
        // Only drag for water, not ants
        if (mode === 'drawWater' || mode === 'eraseWater') {
            handleCanvasAction(e);
        }
    }
});

canvas.addEventListener('mouseup', (e) => {
    // Place ant on mouse UP to prevent accidental doubles
    if (mode === 'addAnts' && isMouseDown) {
        handleCanvasAction(e);
    }
    isMouseDown = false;
});

canvas.addEventListener('mouseleave', () => {
    isMouseDown = false;
});

function handleCanvasAction(e) {
    const rect = canvas.getBoundingClientRect();
    // Convert screen coords to world coords accounting for zoom
    let x = e.clientX - rect.left;
    let y = e.clientY - rect.top;

    // Reverse the zoom transform
    x = (x - canvas.width / 2) / zoomLevel + canvas.width / 2 - panX;
    y = (y - canvas.height / 2) / zoomLevel + canvas.height / 2 - panY;

    if (mode === 'drawWater') {
        drawWaterAt(x, y, false);
    } else if (mode === 'eraseWater') {
        drawWaterAt(x, y, true);
    } else if (mode === 'addAnts') {
        // Add single ant on click with selected color
        // Don't spawn in water
        const gx = Math.floor(x / GRID_SIZE);
        const gy = Math.floor(y / GRID_SIZE);
        if (gx >= 0 && gx < gridWidth && gy >= 0 && gy < gridHeight) {
            if (waterGrid[gy * gridWidth + gx] !== 1) {
                ants.push(new Ant(x, y, selectedColor));
            }
        }
    }
}

// Button handlers
document.getElementById('drawWater').addEventListener('click', () => {
    mode = 'drawWater';
    updateAllButtonStates();
});

document.getElementById('eraseWater').addEventListener('click', () => {
    mode = 'eraseWater';
    updateAllButtonStates();
});

document.getElementById('addAnts').addEventListener('click', () => {
    mode = 'addAnts';
    updateAllButtonStates();
});

document.getElementById('clearWater').addEventListener('click', () => {
    waterGrid.fill(0);
});

document.getElementById('clearAnts').addEventListener('click', () => {
    ants = [];
    // Clear pheromone trails
    pheromoneCtx.fillStyle = '#2d2d44';
    pheromoneCtx.fillRect(0, 0, canvas.width, canvas.height);
    // Clear pheromone grid and territories
    pheromoneGrid = new Uint16Array(pGridWidth * pGridHeight);
    filledTerritories = new Uint16Array(pGridWidth * pGridHeight);
    territoryCount = 0;
});

document.getElementById('reset').addEventListener('click', () => {
    waterGrid.fill(0);
    ants = [];
    pheromoneCtx.fillStyle = '#2d2d44';
    pheromoneCtx.fillRect(0, 0, canvas.width, canvas.height);
    // Clear pheromone grid and territories
    pheromoneGrid = new Uint16Array(pGridWidth * pGridHeight);
    filledTerritories = new Uint16Array(pGridWidth * pGridHeight);
    territoryCount = 0;
    // Reset zoom
    zoomLevel = 1;
    panX = 0;
    panY = 0;
});

document.getElementById('zoomIn').addEventListener('click', () => {
    zoomLevel = Math.min(5, zoomLevel * 1.5);
});

document.getElementById('zoomOut').addEventListener('click', () => {
    zoomLevel = Math.max(0.5, zoomLevel / 1.5);
});

// Sidebar zoom buttons
document.getElementById('zoomIn2').addEventListener('click', () => {
    zoomLevel = Math.min(5, zoomLevel * 1.5);
});

document.getElementById('zoomOut2').addEventListener('click', () => {
    zoomLevel = Math.max(0.5, zoomLevel / 1.5);
});

// Size mode functions
function setSizeMode(mode) {
    currentSizeMode = mode;
    const container = document.getElementById('appContainer');
    const size = CANVAS_SIZES[mode];

    // Update container class
    container.classList.remove('medium-mode', 'large-mode');
    if (mode === 'medium') container.classList.add('medium-mode');
    if (mode === 'large') container.classList.add('large-mode');

    // Resize canvas and all related buffers
    resizeCanvas(size.width, size.height);

    // Update button states
    document.querySelectorAll('.size-buttons button, #sizeSmall2, #sizeMedium2, #sizeLarge2').forEach(btn => {
        btn.classList.remove('active-size');
    });
    document.getElementById('sizeSmall').classList.toggle('active-size', mode === 'small');
    document.getElementById('sizeMedium').classList.toggle('active-size', mode === 'medium');
    document.getElementById('sizeLarge').classList.toggle('active-size', mode === 'large');
    document.getElementById('sizeSmall2').classList.toggle('active-size', mode === 'small');
    document.getElementById('sizeMedium2').classList.toggle('active-size', mode === 'medium');
    document.getElementById('sizeLarge2').classList.toggle('active-size', mode === 'large');
}

function resizeCanvas(newWidth, newHeight) {
    const oldWidth = canvas.width;
    const oldHeight = canvas.height;

    // Don't resize if same size
    if (oldWidth === newWidth && oldHeight === newHeight) return;

    const scaleX = newWidth / oldWidth;
    const scaleY = newHeight / oldHeight;

    // Save old data
    const oldWaterGrid = new Uint8Array(waterGrid);
    const oldPheromoneGrid = new Uint16Array(pheromoneGrid);
    const oldFilledTerritories = new Uint16Array(filledTerritories);
    const oldGridWidth = gridWidth;
    const oldGridHeight = gridHeight;
    const oldPGridWidth = pGridWidth;
    const oldPGridHeight = pGridHeight;

    // Save pheromone canvas image
    const oldPheromoneImage = pheromoneCtx.getImageData(0, 0, pheromoneCanvas.width, pheromoneCanvas.height);

    // Update canvas size
    canvas.width = newWidth;
    canvas.height = newHeight;

    // Update pheromone canvas
    pheromoneCanvas.width = newWidth;
    pheromoneCanvas.height = newHeight;

    // Recalculate grid dimensions
    const newGridWidth = Math.ceil(newWidth / GRID_SIZE);
    const newGridHeight = Math.ceil(newHeight / GRID_SIZE);
    const newPGridWidth = Math.ceil(newWidth / PHEROMONE_GRID_SIZE);
    const newPGridHeight = Math.ceil(newHeight / PHEROMONE_GRID_SIZE);

    // Update global grid dimension variables FIRST
    gridWidth = newGridWidth;
    gridHeight = newGridHeight;
    pGridWidth = newPGridWidth;
    pGridHeight = newPGridHeight;

    // Create new grids
    waterGrid = new Uint8Array(newGridWidth * newGridHeight);
    pheromoneGrid = new Uint16Array(newPGridWidth * newPGridHeight);
    filledTerritories = new Uint16Array(newPGridWidth * newPGridHeight);

    // Scale water grid by iterating over NEW grid and sampling from OLD
    for (let newY = 0; newY < newGridHeight; newY++) {
        for (let newX = 0; newX < newGridWidth; newX++) {
            // Convert new grid cell to pixel center
            const pixelX = (newX + 0.5) * GRID_SIZE;
            const pixelY = (newY + 0.5) * GRID_SIZE;

            // Map to old pixel position
            const oldPixelX = pixelX / scaleX;
            const oldPixelY = pixelY / scaleY;

            // Convert to old grid position
            const oldX = Math.floor(oldPixelX / GRID_SIZE);
            const oldY = Math.floor(oldPixelY / GRID_SIZE);

            if (oldX >= 0 && oldX < oldGridWidth && oldY >= 0 && oldY < oldGridHeight) {
                waterGrid[newY * newGridWidth + newX] = oldWaterGrid[oldY * oldGridWidth + oldX];
            }
        }
    }

    // Scale pheromone grid
    for (let newY = 0; newY < newPGridHeight; newY++) {
        for (let newX = 0; newX < newPGridWidth; newX++) {
            const pixelX = (newX + 0.5) * PHEROMONE_GRID_SIZE;
            const pixelY = (newY + 0.5) * PHEROMONE_GRID_SIZE;

            const oldPixelX = pixelX / scaleX;
            const oldPixelY = pixelY / scaleY;

            const oldX = Math.floor(oldPixelX / PHEROMONE_GRID_SIZE);
            const oldY = Math.floor(oldPixelY / PHEROMONE_GRID_SIZE);

            if (oldX >= 0 && oldX < oldPGridWidth && oldY >= 0 && oldY < oldPGridHeight) {
                const oldIdx = oldY * oldPGridWidth + oldX;
                const newIdx = newY * newPGridWidth + newX;
                pheromoneGrid[newIdx] = oldPheromoneGrid[oldIdx];
                filledTerritories[newIdx] = oldFilledTerritories[oldIdx];
            }
        }
    }

    // Scale pheromone canvas (visual trails)
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = oldWidth;
    tempCanvas.height = oldHeight;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.putImageData(oldPheromoneImage, 0, 0);
    pheromoneCtx.drawImage(tempCanvas, 0, 0, oldWidth, oldHeight, 0, 0, newWidth, newHeight);

    // Scale ant positions
    for (const ant of ants) {
        ant.x *= scaleX;
        ant.y *= scaleY;
    }
}

// Size mode button handlers
document.getElementById('sizeSmall').addEventListener('click', () => setSizeMode('small'));
document.getElementById('sizeMedium').addEventListener('click', () => setSizeMode('medium'));
document.getElementById('sizeLarge').addEventListener('click', () => setSizeMode('large'));
document.getElementById('sizeSmall2').addEventListener('click', () => setSizeMode('small'));
document.getElementById('sizeMedium2').addEventListener('click', () => setSizeMode('medium'));
document.getElementById('sizeLarge2').addEventListener('click', () => setSizeMode('large'));

function updateButtonStates() {
    document.querySelectorAll('.controls button').forEach(btn => {
        btn.classList.remove('active');
    });
    document.getElementById(mode).classList.add('active');
}

// Color palette handlers (both palettes)
document.querySelectorAll('.color-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
        selectedColor = swatch.dataset.color;
        document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
        // Activate matching color in both palettes
        document.querySelectorAll(`.color-swatch[data-color="${selectedColor}"]`).forEach(s => s.classList.add('active'));
    });
});

// Sidebar tool button handlers
document.getElementById('drawWater2').addEventListener('click', () => {
    mode = 'drawWater';
    updateAllButtonStates();
});

document.getElementById('eraseWater2').addEventListener('click', () => {
    mode = 'eraseWater';
    updateAllButtonStates();
});

document.getElementById('addAnts2').addEventListener('click', () => {
    mode = 'addAnts';
    updateAllButtonStates();
});

document.getElementById('clearWater2').addEventListener('click', () => {
    waterGrid.fill(0);
});

document.getElementById('clearAnts2').addEventListener('click', () => {
    ants = [];
    pheromoneCtx.fillStyle = '#2d2d44';
    pheromoneCtx.fillRect(0, 0, canvas.width, canvas.height);
    pheromoneGrid = new Uint16Array(pGridWidth * pGridHeight);
    filledTerritories = new Uint16Array(pGridWidth * pGridHeight);
    territoryCount = 0;
});

document.getElementById('reset2').addEventListener('click', () => {
    waterGrid.fill(0);
    ants = [];
    pheromoneCtx.fillStyle = '#2d2d44';
    pheromoneCtx.fillRect(0, 0, canvas.width, canvas.height);
    pheromoneGrid = new Uint16Array(pGridWidth * pGridHeight);
    filledTerritories = new Uint16Array(pGridWidth * pGridHeight);
    territoryCount = 0;
    zoomLevel = 1;
    panX = 0;
    panY = 0;
});

// Sidebar slider handlers
document.getElementById('brushSize2').addEventListener('input', (e) => {
    brushSize = parseInt(e.target.value);
    document.getElementById('brushSizeValue2').textContent = brushSize;
    document.getElementById('brushSize').value = brushSize;
    document.getElementById('brushSizeValue').textContent = brushSize;
});

document.getElementById('antSpeed2').addEventListener('input', (e) => {
    antSpeed = parseInt(e.target.value);
    document.getElementById('antSpeedValue2').textContent = antSpeed;
    document.getElementById('antSpeed').value = antSpeed;
    document.getElementById('antSpeedValue').textContent = antSpeed;
});

document.getElementById('fillOpacity2').addEventListener('input', (e) => {
    fillOpacity = parseInt(e.target.value) / 100;
    document.getElementById('fillOpacityValue2').textContent = e.target.value + '%';
    document.getElementById('fillOpacity').value = e.target.value;
    document.getElementById('fillOpacityValue').textContent = e.target.value + '%';
});

document.getElementById('trailOpacity2').addEventListener('input', (e) => {
    trailOpacity = parseInt(e.target.value) / 100;
    document.getElementById('trailOpacityValue2').textContent = e.target.value + '%';
    document.getElementById('trailOpacity').value = e.target.value;
    document.getElementById('trailOpacityValue').textContent = e.target.value + '%';
});

function updateAllButtonStates() {
    // Update main buttons
    document.getElementById('drawWater').classList.toggle('active', mode === 'drawWater');
    document.getElementById('eraseWater').classList.toggle('active', mode === 'eraseWater');
    document.getElementById('addAnts').classList.toggle('active', mode === 'addAnts');
    // Update sidebar buttons
    document.getElementById('drawWater2').classList.toggle('active', mode === 'drawWater');
    document.getElementById('eraseWater2').classList.toggle('active', mode === 'eraseWater');
    document.getElementById('addAnts2').classList.toggle('active', mode === 'addAnts');
}

// Slider handlers
document.getElementById('brushSize').addEventListener('input', (e) => {
    brushSize = parseInt(e.target.value);
    document.getElementById('brushSizeValue').textContent = brushSize;
});

document.getElementById('antSpeed').addEventListener('input', (e) => {
    antSpeed = parseInt(e.target.value);
    document.getElementById('antSpeedValue').textContent = antSpeed;
});

document.getElementById('fillOpacity').addEventListener('input', (e) => {
    fillOpacity = parseInt(e.target.value) / 100;
    document.getElementById('fillOpacityValue').textContent = e.target.value + '%';
});

document.getElementById('trailOpacity').addEventListener('input', (e) => {
    trailOpacity = parseInt(e.target.value) / 100;
    document.getElementById('trailOpacityValue').textContent = e.target.value + '%';
});

// Initialize with some water and ants
function initDemo() {
    // Draw a pond in the center
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    for (let angle = 0; angle < Math.PI * 2; angle += 0.1) {
        const radius = 80 + Math.sin(angle * 3) * 30 + Math.cos(angle * 5) * 20;
        const x = centerX + Math.cos(angle) * radius * 0.7;
        const y = centerY + Math.sin(angle) * radius * 0.5;
        drawWaterAt(x, y, false);
    }

    // Fill in the center
    for (let r = 0; r < 60; r += 5) {
        for (let angle = 0; angle < Math.PI * 2; angle += 0.2) {
            const x = centerX + Math.cos(angle) * r * 0.7;
            const y = centerY + Math.sin(angle) * r * 0.5;
            drawWaterAt(x, y, false);
        }
    }

    // Add a smaller pond
    const pond2X = 150;
    const pond2Y = 150;
    for (let r = 0; r < 40; r += 5) {
        for (let angle = 0; angle < Math.PI * 2; angle += 0.2) {
            const x = pond2X + Math.cos(angle) * r;
            const y = pond2Y + Math.sin(angle) * r;
            drawWaterAt(x, y, false);
        }
    }

    // Add another pond
    const pond3X = 650;
    const pond3Y = 450;
    for (let r = 0; r < 50; r += 5) {
        for (let angle = 0; angle < Math.PI * 2; angle += 0.2) {
            const x = pond3X + Math.cos(angle) * r * 1.2;
            const y = pond3Y + Math.sin(angle) * r * 0.8;
            drawWaterAt(x, y, false);
        }
    }

    // Add initial ants
    for (let i = 0; i < 30; i++) {
        let x, y;
        let attempts = 0;
        do {
            x = Math.random() * (canvas.width - 40) + 20;
            y = Math.random() * (canvas.height - 40) + 20;
            attempts++;
        } while (waterGrid[Math.floor(y / GRID_SIZE) * gridWidth + Math.floor(x / GRID_SIZE)] === 1 && attempts < 50);

        if (attempts < 50) {
            ants.push(new Ant(x, y));
        }
    }
}

// Start
render();

console.log('🐜 Ant & Water Simulator loaded!');
console.log('Draw water, add ants, and watch them navigate around obstacles.');
