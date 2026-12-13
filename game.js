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

  drawAmbientLight(centerX, centerY, pointer, scale);
  drawAlembic(centerX, centerY, scale, elapsed, pulse);
  drawParticles(centerX, centerY, scale, elapsed);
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