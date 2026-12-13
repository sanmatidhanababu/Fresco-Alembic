"use strict";

const gameState = {
  status: "loading",
  elapsed: 0,
  frame: 0,
  width: 0,
  height: 0,
  pixelRatio: 1,
  pointer: { x: null, y: null },
  pulse: 0,
  lastFrameTime: null,
};

let canvas;
let context;
let statusElement;
let resizeObserver;

function initializeGame() {
  canvas = document.getElementById("fresco-canvas");
  statusElement = document.getElementById("game-status");

  if (!canvas || !statusElement) {
    throw new Error("The game canvas or status element is missing.");
  }

  context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Your browser could not create a 2D canvas context.");
  }

  window.addEventListener("resize", resizeCanvas);
  canvas.addEventListener("pointermove", handleInput);
  canvas.addEventListener("pointerleave", handleInput);
  canvas.addEventListener("pointerdown", handleInput);

  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvas);
  }

  resizeCanvas();
  gameState.status = "ready";
  statusElement.textContent = "The studio is ready";
  statusElement.dataset.state = "ready";
  requestAnimationFrame(gameLoop);
}

function resizeCanvas() {
  if (!canvas || !context) return;

  const bounds = canvas.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return;

  gameState.width = bounds.width;
  gameState.height = bounds.height;
  gameState.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(bounds.width * gameState.pixelRatio);
  canvas.height = Math.round(bounds.height * gameState.pixelRatio);
  context.setTransform(gameState.pixelRatio, 0, 0, gameState.pixelRatio, 0, 0);
  renderGame();
}

function handleInput(event) {
  const bounds = canvas.getBoundingClientRect();

  if (event.type === "pointerleave") {
    gameState.pointer.x = null;
    gameState.pointer.y = null;
    return;
  }

  gameState.pointer.x = event.clientX - bounds.left;
  gameState.pointer.y = event.clientY - bounds.top;

  if (event.type === "pointerdown") {
    gameState.pulse = 1;
  }
}

function updateGame(deltaTime) {
  gameState.elapsed += deltaTime;
  gameState.pulse = Math.max(0, gameState.pulse - deltaTime * 1.5);
}

function renderGame() {
  const { width, height, elapsed, pointer, pulse } = gameState;
  if (!context || width === 0 || height === 0) return;

  const centerX = width / 2;
  const centerY = height * 0.47;
  const scale = Math.min(width / 720, height / 420, 1.25);
  const glow = context.createRadialGradient(centerX, centerY, 8, centerX, centerY, Math.max(width, height) * 0.58);
  glow.addColorStop(0, "#26382b");
  glow.addColorStop(0.55, "#1a251d");
  glow.addColorStop(1, "#151c17");

  context.clearRect(0, 0, width, height);
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  drawArchitectureBackground(width, height, elapsed);
  drawAmbientLight(centerX, centerY, pointer, scale);
  drawScaffolding(width, height);
  drawSconces(width, height, elapsed);
  drawAlembic(centerX, centerY, scale, elapsed, pulse);
  drawParticles(centerX, centerY, scale, elapsed);
  drawCentralWalkway(width, height);
  drawForegroundDetails(width, height);
}

function drawArchitectureBackground(width, height, elapsed) {
  const wall = context.createLinearGradient(0, height * 0.42, 0, height);
  wall.addColorStop(0, "#594633");
  wall.addColorStop(1, "#312a22");
  context.fillStyle = wall;
  context.fillRect(0, 0, width, height);

  drawStoneMasonry(width, height);
  drawDome(width, height);
  drawColumns(width, height);
  drawWallMedallions(width, height, elapsed);
}

function drawStoneMasonry(width, height) {
  const top = height * 0.46;
  const rowHeight = Math.max(22, height * 0.085);
  const blockWidth = width * 0.14;

  context.save();
  context.beginPath();
  context.rect(0, top, width, height - top);
  context.clip();
  context.lineWidth = 1;

  for (let row = 0, y = top; y < height; row += 1, y += rowHeight) {
    const offset = row % 2 ? blockWidth / 2 : 0;
    for (let x = -blockWidth + offset; x < width; x += blockWidth) {
      const shade = ((row + Math.floor(x / blockWidth) + 10) % 3) * 4;
      context.fillStyle = `rgb(${92 + shade} ${73 + shade} ${54 + shade})`;
      context.fillRect(x, y, blockWidth, rowHeight);
      context.strokeStyle = "rgb(31 26 21 / 30%)";
      context.strokeRect(x, y, blockWidth, rowHeight);
      context.strokeStyle = "rgb(222 187 127 / 9%)";
      context.beginPath();
      context.moveTo(x + 3, y + 2);
      context.lineTo(x + blockWidth - 4, y + 2);
      context.stroke();
    }
  }

  context.restore();
}

function drawDome(width, height) {
  const centerX = width / 2;
  const left = width * 0.105;
  const right = width * 0.895;
  const springY = height * 0.54;
  const rise = height * 0.48;
  const apexY = springY - rise;

  context.save();
  context.beginPath();
  context.moveTo(left, springY);
  context.quadraticCurveTo(centerX, springY - rise * 2, right, springY);
  context.lineTo(right, height * 0.71);
  context.lineTo(left, height * 0.71);
  context.closePath();

  const shell = context.createLinearGradient(0, apexY, 0, height * 0.72);
  shell.addColorStop(0, "#80664a");
  shell.addColorStop(0.45, "#594633");
  shell.addColorStop(1, "#403529");
  context.fillStyle = shell;
  context.fill();
  context.strokeStyle = "rgb(226 192 137 / 55%)";
  context.lineWidth = 2;
  context.stroke();

  context.beginPath();
  context.moveTo(left + width * 0.025, springY);
  context.quadraticCurveTo(centerX, springY - rise * 1.88, right - width * 0.025, springY);
  context.lineTo(right - width * 0.025, height * 0.69);
  context.lineTo(left + width * 0.025, height * 0.69);
  context.closePath();
  context.clip();

  const frescoGround = context.createLinearGradient(0, apexY, 0, springY);
  frescoGround.addColorStop(0, "#514534");
  frescoGround.addColorStop(0.52, "#786247");
  frescoGround.addColorStop(1, "#574633");
  context.fillStyle = frescoGround;
  context.fillRect(left, apexY, right - left, height * 0.7);

  drawDomeRibs(width, height, centerX, springY, rise);
  drawFrescoPanels(width, height, left, right, springY, rise);
  drawDomeMosaics(width, height, left, right, springY, rise);
  drawDomeLantern(width, height, centerX, apexY);
  context.restore();
}

function drawDomeRibs(width, height, centerX, springY, rise) {
  const left = width * 0.13;
  const right = width * 0.87;

  context.save();
  context.lineWidth = Math.max(2, width * 0.004);
  context.strokeStyle = "rgb(36 32 26 / 54%)";
  for (let index = 0; index <= 6; index += 1) {
    const x = left + ((right - left) * index) / 6;
    context.beginPath();
    context.moveTo(centerX, springY - rise * 0.96);
    context.quadraticCurveTo(
      centerX + (x - centerX) * 0.72,
      springY - rise * 0.48,
      x,
      springY,
    );
    context.stroke();
  }

  context.lineWidth = 1;
  context.strokeStyle = "rgb(232 204 151 / 32%)";
  context.beginPath();
  context.moveTo(width * 0.14, springY - height * 0.02);
  context.quadraticCurveTo(centerX, springY - rise * 1.9, width * 0.86, springY - height * 0.02);
  context.stroke();
  context.restore();
}

function drawFrescoPanels(width, height, left, right, springY, rise) {
  const centers = [0.22, 0.36, 0.5, 0.64, 0.78];
  const panelWidth = width * 0.086;
  const panelHeight = height * 0.135;

  centers.forEach((position, index) => {
    const x = width * position;
    const progress = (x - left) / (right - left);
    const domeTop = springY - rise * 4 * progress * (1 - progress);
    const y = Math.min(domeTop + height * 0.105, height * 0.34);
    drawFrescoPanel(x - panelWidth / 2, y, panelWidth, panelHeight, index);
  });
}

function drawFrescoPanel(x, y, width, height, variation) {
  context.save();
  context.fillStyle = "#b28a58";
  context.fillRect(x - 2, y - 2, width + 4, height + 4);
  context.fillStyle = variation % 2 ? "#52674f" : "#596b62";
  context.fillRect(x, y, width, height);

  context.beginPath();
  context.rect(x + 2, y + 2, width - 4, height - 4);
  context.clip();
  context.fillStyle = variation % 2 ? "#9e815b" : "#a78960";
  context.fillRect(x, y, width, height * 0.58);

  context.fillStyle = "rgb(224 187 119 / 80%)";
  context.beginPath();
  context.arc(x + width * (variation % 2 ? 0.67 : 0.32), y + height * 0.27, height * 0.09, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#455448";
  context.beginPath();
  context.moveTo(x, y + height * 0.72);
  context.lineTo(x + width * 0.32, y + height * 0.43);
  context.lineTo(x + width * 0.52, y + height * 0.67);
  context.lineTo(x + width * 0.73, y + height * 0.39);
  context.lineTo(x + width, y + height * 0.7);
  context.lineTo(x + width, y + height);
  context.lineTo(x, y + height);
  context.closePath();
  context.fill();

  context.fillStyle = "#344239";
  context.beginPath();
  context.moveTo(x, y + height * 0.81);
  context.quadraticCurveTo(x + width * 0.5, y + height * 0.62, x + width, y + height * 0.84);
  context.lineTo(x + width, y + height);
  context.lineTo(x, y + height);
  context.closePath();
  context.fill();

  context.strokeStyle = "rgb(239 211 157 / 78%)";
  context.lineWidth = 1;
  context.strokeRect(x, y, width, height);
  context.restore();
}

function drawDomeMosaics(width, height, left, right, springY, rise) {
  const centerX = width / 2;

  context.save();
  for (let index = 0; index <= 36; index += 1) {
    const progress = index / 36;
    const x = left + (right - left) * progress;
    const curveY = springY - rise * 4 * progress * (1 - progress);
    context.save();
    context.translate(x, curveY + height * 0.018);
    context.rotate(Math.PI / 4);
    context.fillStyle = index % 3 === 0 ? "#d0a661" : "rgb(221 194 147 / 66%)";
    context.fillRect(-2, -2, 4, 4);
    context.restore();
  }

  context.strokeStyle = "rgb(221 194 147 / 35%)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(left + width * 0.035, springY - height * 0.035);
  context.quadraticCurveTo(centerX, springY - rise * 1.72, right - width * 0.035, springY - height * 0.035);
  context.stroke();
  context.restore();
}

function drawDomeLantern(width, height, centerX, apexY) {
  const y = Math.max(height * 0.055, apexY + height * 0.018);
  context.save();
  context.strokeStyle = "rgb(210 176 115 / 78%)";
  context.fillStyle = "#c5a36d";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(centerX, y - height * 0.035);
  context.lineTo(centerX, y - height * 0.012);
  context.stroke();
  context.beginPath();
  context.arc(centerX, y, Math.max(3, width * 0.008), 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(centerX, y, Math.max(6, width * 0.014), 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

function drawColumns(width, height) {
  drawColumn(width * 0.075, width * 0.045, height * 0.29, height * 0.84);
  drawColumn(width * 0.925, width * 0.045, height * 0.29, height * 0.84);
}

function drawColumn(centerX, columnWidth, top, bottom) {
  const left = centerX - columnWidth / 2;
  const shaftTop = top + columnWidth * 0.55;
  const shaftBottom = bottom - columnWidth * 0.58;

  context.save();
  context.fillStyle = "rgb(25 22 18 / 34%)";
  context.fillRect(left - 4, shaftTop + 4, columnWidth + 8, shaftBottom - shaftTop);

  const stone = context.createLinearGradient(left, 0, left + columnWidth, 0);
  stone.addColorStop(0, "#806b50");
  stone.addColorStop(0.3, "#c1a47a");
  stone.addColorStop(0.72, "#a88a64");
  stone.addColorStop(1, "#6f5a43");
  context.fillStyle = stone;
  context.fillRect(left, shaftTop, columnWidth, shaftBottom - shaftTop);

  context.strokeStyle = "rgb(52 42 31 / 55%)";
  context.lineWidth = 1;
  for (let index = 1; index <= 3; index += 1) {
    const x = left + (columnWidth * index) / 4;
    context.beginPath();
    context.moveTo(x, shaftTop + 2);
    context.lineTo(x, shaftBottom - 2);
    context.stroke();
  }

  context.fillStyle = "#b79a70";
  context.fillRect(left - columnWidth * 0.19, top + columnWidth * 0.2, columnWidth * 1.38, columnWidth * 0.38);
  context.fillRect(left - columnWidth * 0.28, top, columnWidth * 1.56, columnWidth * 0.24);
  context.fillRect(left - columnWidth * 0.16, shaftBottom, columnWidth * 1.32, columnWidth * 0.25);
  context.fillRect(left - columnWidth * 0.28, bottom - columnWidth * 0.24, columnWidth * 1.56, columnWidth * 0.24);

  context.strokeStyle = "rgb(235 208 163 / 55%)";
  context.beginPath();
  context.moveTo(left - columnWidth * 0.23, top + columnWidth * 0.08);
  context.lineTo(left + columnWidth * 1.23, top + columnWidth * 0.08);
  context.moveTo(left - columnWidth * 0.22, bottom - columnWidth * 0.16);
  context.lineTo(left + columnWidth * 1.22, bottom - columnWidth * 0.16);
  context.stroke();
  context.restore();
}

function drawWallMedallions(width, height, elapsed) {
  for (const x of [width * 0.16, width * 0.84]) {
    const y = height * 0.44;
    context.save();
    context.strokeStyle = "rgb(202 166 105 / 40%)";
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, height * 0.035, 0, Math.PI * 2);
    context.arc(x, y, height * 0.025, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = `rgb(213 173 101 / ${0.08 + (Math.sin(elapsed * 1.4 + x) + 1) * 0.025})`;
    context.beginPath();
    context.arc(x, y, height * 0.013, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

function drawScaffolding(width, height) {
  drawScaffoldBay(width * 0.105, width * 0.30, height);
  drawScaffoldBay(width * 0.70, width * 0.895, height);
}

function drawScaffoldBay(left, right, height) {
  const postWidth = Math.max(4, (right - left) * 0.055);
  const top = height * 0.37;
  const bottom = height * 0.82;
  const upperPlatform = height * 0.59;
  const lowerPlatform = height * 0.74;

  context.save();
  context.fillStyle = "rgb(18 17 14 / 34%)";
  context.fillRect(left + 3, top + 5, right - left, bottom - top);

  drawTimber(left, top, postWidth, bottom - top);
  drawTimber(right - postWidth, top, postWidth, bottom - top);
  drawScaffoldDeck(left - postWidth * 0.3, right + postWidth * 0.3, upperPlatform, height);
  drawScaffoldDeck(left - postWidth * 0.3, right + postWidth * 0.3, lowerPlatform, height);

  context.strokeStyle = "#493522";
  context.lineWidth = Math.max(3, postWidth * 0.62);
  context.beginPath();
  context.moveTo(left + postWidth, upperPlatform + height * 0.055);
  context.lineTo(right - postWidth, top + height * 0.04);
  context.moveTo(right - postWidth, upperPlatform + height * 0.055);
  context.lineTo(left + postWidth, top + height * 0.04);
  context.moveTo(left + postWidth, lowerPlatform + height * 0.055);
  context.lineTo(right - postWidth, upperPlatform + height * 0.055);
  context.moveTo(right - postWidth, lowerPlatform + height * 0.055);
  context.lineTo(left + postWidth, upperPlatform + height * 0.055);
  context.stroke();

  context.strokeStyle = "rgb(193 144 82 / 55%)";
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function drawTimber(x, y, width, height) {
  const wood = context.createLinearGradient(x, 0, x + width, 0);
  wood.addColorStop(0, "#49321f");
  wood.addColorStop(0.42, "#9a6840");
  wood.addColorStop(0.72, "#795033");
  wood.addColorStop(1, "#3d2c1e");
  context.fillStyle = wood;
  context.fillRect(x, y, width, height);

  context.strokeStyle = "rgb(224 173 111 / 34%)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x + width * 0.37, y + 3);
  context.lineTo(x + width * 0.37, y + height - 3);
  context.moveTo(x + 2, y + height * 0.23);
  context.lineTo(x + width - 2, y + height * 0.23);
  context.stroke();
}

function drawScaffoldDeck(left, right, y, height) {
  const boardHeight = Math.max(5, height * 0.018);
  context.fillStyle = "rgb(25 19 14 / 55%)";
  context.fillRect(left, y + boardHeight, right - left, boardHeight * 1.8);

  for (let index = 0; index < 3; index += 1) {
    const boardY = y + index * boardHeight * 0.72;
    const timber = context.createLinearGradient(0, boardY, 0, boardY + boardHeight);
    timber.addColorStop(0, "#bc8852");
    timber.addColorStop(0.45, "#825a38");
    timber.addColorStop(1, "#533a27");
    context.fillStyle = timber;
    context.fillRect(left, boardY, right - left, boardHeight);
    context.strokeStyle = "rgb(235 186 123 / 46%)";
    context.lineWidth = 1;
    context.strokeRect(left, boardY, right - left, boardHeight);
  }

  context.fillStyle = "#d1a26a";
  for (const x of [left + 5, right - 5]) {
    context.beginPath();
    context.arc(x, y + boardHeight * 0.4, 1.3, 0, Math.PI * 2);
    context.fill();
  }
}

function drawSconces(width, height, elapsed) {
  for (const [index, x] of [width * 0.115, width * 0.885].entries()) {
    const y = height * 0.48;
    const flicker = 0.82 + Math.sin(elapsed * 9 + index * 2) * 0.12;
    const glow = context.createRadialGradient(x, y - 8, 1, x, y - 8, height * 0.19);
    glow.addColorStop(0, `rgb(239 172 76 / ${0.23 * flicker})`);
    glow.addColorStop(1, "rgb(239 172 76 / 0%)");
    context.fillStyle = glow;
    context.fillRect(x - height * 0.19, y - height * 0.19, height * 0.38, height * 0.38);

    context.fillStyle = "#9d784b";
    context.fillRect(x - 3, y + 1, 6, 8);
    context.fillStyle = "#e5bf7c";
    context.fillRect(x - 2, y - 4, 4, 7);
    context.fillStyle = "#f3ca79";
    context.beginPath();
    context.ellipse(x, y - 7, 2 + flicker, 5 + flicker, 0, 0, Math.PI * 2);
    context.fill();
  }
}

function drawCentralWalkway(width, height) {
  const left = width * 0.29;
  const right = width * 0.71;
  const y = height * 0.82;
  const boardHeight = Math.max(7, height * 0.028);

  context.save();
  context.fillStyle = "rgb(18 16 13 / 42%)";
  context.fillRect(left - 5, y + boardHeight, right - left + 10, boardHeight * 2);
  for (let index = 0; index < 3; index += 1) {
    const boardY = y + index * boardHeight * 0.7;
    const board = context.createLinearGradient(0, boardY, 0, boardY + boardHeight);
    board.addColorStop(0, "#b38350");
    board.addColorStop(0.5, "#765238");
    board.addColorStop(1, "#503a28");
    context.fillStyle = board;
    context.fillRect(left, boardY, right - left, boardHeight);
    context.strokeStyle = "rgb(224 180 121 / 58%)";
    context.lineWidth = 1;
    context.strokeRect(left, boardY, right - left, boardHeight);
  }

  context.fillStyle = "#d0a56f";
  for (const x of [left + 7, right - 7]) {
    context.beginPath();
    context.arc(x, y + boardHeight * 0.45, 1.5, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawForegroundDetails(width, height) {
  const floor = context.createLinearGradient(0, height * 0.91, 0, height);
  floor.addColorStop(0, "rgb(32 28 23 / 0%)");
  floor.addColorStop(1, "rgb(25 23 19 / 55%)");
  context.fillStyle = floor;
  context.fillRect(0, height * 0.91, width, height * 0.09);

  const vignette = context.createLinearGradient(0, 0, width, 0);
  vignette.addColorStop(0, "rgb(14 16 14 / 30%)");
  vignette.addColorStop(0.12, "rgb(14 16 14 / 0%)");
  vignette.addColorStop(0.88, "rgb(14 16 14 / 0%)");
  vignette.addColorStop(1, "rgb(14 16 14 / 30%)");
  context.fillStyle = vignette;
  context.fillRect(0, 0, width, height);
}

function drawAmbientLight(centerX, centerY, pointer, scale) {
  const offsetX = pointer.x === null ? 0 : (pointer.x - centerX) * 0.08;
  const offsetY = pointer.y === null ? 0 : (pointer.y - centerY) * 0.08;
  const light = context.createRadialGradient(
    centerX + offsetX,
    centerY + offsetY,
    0,
    centerX + offsetX,
    centerY + offsetY,
    170 * scale,
  );
  light.addColorStop(0, "rgb(202 169 99 / 12%)");
  light.addColorStop(1, "rgb(202 169 99 / 0%)");
  context.fillStyle = light;
  context.fillRect(0, 0, gameState.width, gameState.height);
}

function drawAlembic(centerX, centerY, scale, elapsed, pulse) {
  const sway = Math.sin(elapsed * 0.7) * 2 * scale;
  const bulbRadius = 49 * scale;
  const neckWidth = 28 * scale;
  const neckHeight = 48 * scale;
  const bulbY = centerY + 36 * scale + sway;

  context.save();
  context.translate(centerX, bulbY);
  context.lineWidth = 2 * scale;
  context.strokeStyle = "rgb(211 201 165 / 78%)";
  context.fillStyle = "rgb(117 157 133 / 13%)";

  context.beginPath();
  context.moveTo(-neckWidth / 2, -neckHeight - bulbRadius);
  context.lineTo(-neckWidth / 2, -bulbRadius * 0.58);
  context.bezierCurveTo(-neckWidth / 2, -bulbRadius * 0.28, -bulbRadius, -bulbRadius * 0.24, -bulbRadius, 0);
  context.bezierCurveTo(-bulbRadius, bulbRadius * 0.76, -bulbRadius * 0.48, bulbRadius, 0, bulbRadius);
  context.bezierCurveTo(bulbRadius * 0.48, bulbRadius, bulbRadius, bulbRadius * 0.76, bulbRadius, 0);
  context.bezierCurveTo(bulbRadius, -bulbRadius * 0.24, neckWidth / 2, -bulbRadius * 0.28, neckWidth / 2, -bulbRadius * 0.58);
  context.lineTo(neckWidth / 2, -neckHeight - bulbRadius);
  context.closePath();
  context.fill();
  context.stroke();

  context.beginPath();
  context.moveTo(-neckWidth / 2 - 2 * scale, -neckHeight - bulbRadius);
  context.lineTo(neckWidth / 2 + 2 * scale, -neckHeight - bulbRadius);
  context.moveTo(-bulbRadius * 0.67, bulbRadius * 0.34);
  context.quadraticCurveTo(0, bulbRadius * 0.48, bulbRadius * 0.67, bulbRadius * 0.34);
  context.strokeStyle = "rgb(217 178 105 / 74%)";
  context.stroke();

  const liquidGlow = context.createRadialGradient(0, 0, 2, 0, 0, bulbRadius * (0.7 + pulse * 0.25));
  liquidGlow.addColorStop(0, `rgb(217 178 105 / ${0.22 + pulse * 0.16})`);
  liquidGlow.addColorStop(1, "rgb(217 178 105 / 0%)");
  context.fillStyle = liquidGlow;
  context.beginPath();
  context.arc(0, 0, bulbRadius * 0.72, 0, Math.PI * 2);
  context.fill();

  context.restore();

  context.beginPath();
  context.ellipse(centerX, bulbY + bulbRadius + 13 * scale, bulbRadius * 1.35, 7 * scale, 0, 0, Math.PI * 2);
  context.strokeStyle = "rgb(207 181 121 / 26%)";
  context.lineWidth = 1;
  context.stroke();
}

function drawParticles(centerX, centerY, scale, elapsed) {
  for (let index = 0; index < 12; index += 1) {
    const phase = elapsed * 0.42 + index * 1.7;
    const x = centerX + Math.sin(phase * 0.8 + index) * (75 + index * 9) * scale;
    const y = centerY + Math.cos(phase) * (48 + index * 7) * scale;
    const radius = (1 + (index % 3) * 0.35) * scale;
    const opacity = 0.18 + (Math.sin(phase) + 1) * 0.16;

    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = `rgb(224 197 132 / ${opacity})`;
    context.fill();
  }
}

function gameLoop(timestamp) {
  if (gameState.status !== "ready") return;

  try {
    const deltaTime = gameState.lastFrameTime === null
      ? 0
      : Math.min((timestamp - gameState.lastFrameTime) / 1000, 0.05);
    gameState.lastFrameTime = timestamp;

    updateGame(deltaTime);
    renderGame();
    gameState.frame += 1;
    requestAnimationFrame(gameLoop);
  } catch (error) {
    handleGameError(error);
  }
}

function handleGameError(error) {
  gameState.status = "error";
  if (resizeObserver) resizeObserver.disconnect();
  window.removeEventListener("resize", resizeCanvas);
  statusElement.textContent = "The studio could not be started. Please refresh to try again.";
  statusElement.dataset.state = "error";
  console.error("Fresco Alembic encountered an error:", error);
}

try {
  initializeGame();
} catch (error) {
  const status = document.getElementById("game-status");
  if (status) {
    status.textContent = "The studio could not be started. Please refresh to try again.";
    status.dataset.state = "error";
  }
  console.error("Fresco Alembic initialization failed:", error);
}