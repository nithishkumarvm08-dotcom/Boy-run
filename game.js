const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const scoreElement = document.getElementById("score");
const bestScoreElement = document.getElementById("bestScore");
const speedElement = document.getElementById("speed");
const overlay = document.getElementById("overlay");
const startButton = document.getElementById("startButton");
const leftButton = document.getElementById("leftButton");
const rightButton = document.getElementById("rightButton");
const jumpButton = document.getElementById("jumpButton");

const lanes = [-1, 0, 1];
const obstacleTypes = ["television", "car", "bike", "laptop"];
const colors = {
  cyan: "#36f6ff",
  pink: "#ff2bd6",
  lime: "#b8ff38",
  amber: "#ffd447",
  road: "#161723",
  roadEdge: "#2c3248",
  ink: "#f8fbff"
};

let width = 960;
let height = 540;
let deviceScale = 1;
let lastTime = 0;
let state = createInitialState();
let bestScore = Number(localStorage.getItem("neon-runner-best") || 0);
bestScoreElement.textContent = bestScore.toString();

function createInitialState() {
  return {
    running: false,
    gameOver: false,
    score: 0,
    speed: 1,
    distance: 0,
    laneIndex: 1,
    targetLaneIndex: 1,
    laneVisual: 0,
    jumpVelocity: 0,
    jumpHeight: 0,
    obstacles: [],
    spawnTimer: 0.7,
    skylinePulse: 0
  };
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  deviceScale = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  width = Math.max(320, Math.floor(rect.width));
  height = Math.max(360, Math.floor(rect.height));
  canvas.width = Math.floor(width * deviceScale);
  canvas.height = Math.floor(height * deviceScale);
  ctx.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
}

function startGame() {
  state = createInitialState();
  state.running = true;
  overlay.classList.add("is-hidden");
  startButton.textContent = "Restart";
  lastTime = performance.now();
}

function endGame() {
  state.running = false;
  state.gameOver = true;
  bestScore = Math.max(bestScore, Math.floor(state.score));
  localStorage.setItem("neon-runner-best", bestScore.toString());
  bestScoreElement.textContent = bestScore.toString();
  overlay.classList.remove("is-hidden");
  overlay.querySelector(".kicker").textContent = "Run Complete";
  overlay.querySelector("h1").textContent = Math.floor(state.score).toString();
  startButton.textContent = "Run Again";
}

function moveLeft() {
  if (!state.running) return;
  state.targetLaneIndex = Math.max(0, state.targetLaneIndex - 1);
}

function moveRight() {
  if (!state.running) return;
  state.targetLaneIndex = Math.min(lanes.length - 1, state.targetLaneIndex + 1);
}

function jump() {
  if (!state.running) return;
  if (state.jumpHeight <= 2) {
    state.jumpVelocity = 820;
  }
}

function handleKey(event) {
  if (event.key === "Enter" && !state.running) {
    startGame();
  }

  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
    moveLeft();
  }

  if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
    moveRight();
  }

  if (event.key === "ArrowUp" || event.key === " " || event.key.toLowerCase() === "w") {
    event.preventDefault();
    jump();
  }
}

function spawnObstacle() {
  const last = state.obstacles[state.obstacles.length - 1];
  const laneIndex = Math.floor(Math.random() * lanes.length);
  const type = obstacleTypes[Math.floor(Math.random() * obstacleTypes.length)];

  if (last && last.laneIndex === laneIndex && last.z > 0.72) {
    return;
  }

  state.obstacles.push({
    type,
    laneIndex,
    z: 1.08,
    wobble: Math.random() * Math.PI * 2,
    passed: false
  });
}

function updateGame(delta) {
  if (!state.running) return;

  state.distance += delta * state.speed;
  state.speed += delta * 0.026;
  state.score += delta * 42 * state.speed;
  state.skylinePulse += delta;

  const laneTarget = lanes[state.targetLaneIndex];
  state.laneVisual += (laneTarget - state.laneVisual) * Math.min(1, delta * 12);
  state.laneIndex = Math.round(state.laneVisual) + 1;

  if (state.jumpHeight > 0 || state.jumpVelocity > 0) {
    state.jumpVelocity -= 2350 * delta;
    state.jumpHeight += state.jumpVelocity * delta;
    if (state.jumpHeight < 0) {
      state.jumpHeight = 0;
      state.jumpVelocity = 0;
    }
  }

  const obstacleSpeed = 0.42 + state.speed * 0.15;
  for (const obstacle of state.obstacles) {
    obstacle.z -= delta * obstacleSpeed;
    obstacle.wobble += delta * 6;

    if (!obstacle.passed && obstacle.z < 0.24) {
      obstacle.passed = true;
      state.score += 75;
    }

    if (isCollision(obstacle)) {
      endGame();
      return;
    }
  }

  state.obstacles = state.obstacles.filter((obstacle) => obstacle.z > -0.16);
  state.spawnTimer -= delta;
  if (state.spawnTimer <= 0) {
    spawnObstacle();
    state.spawnTimer = Math.max(0.36, 1.02 - state.speed * 0.08) + Math.random() * 0.28;
  }

  scoreElement.textContent = Math.floor(state.score).toString();
  speedElement.textContent = `${state.speed.toFixed(1)}x`;
}

function isCollision(obstacle) {
  const sameLane = obstacle.laneIndex === state.targetLaneIndex;
  const nearRunner = obstacle.z > 0.12 && obstacle.z < 0.26;
  const highObstacle = obstacle.type === "car";
  const airborneEnough = state.jumpHeight > (highObstacle ? 170 : 72);
  return sameLane && nearRunner && !airborneEnough;
}

function project(lane, z) {
  const horizon = height * 0.34;
  const roadBottom = height * 1.04;
  const depth = 1 - z;
  const y = horizon + Math.pow(depth, 1.58) * (roadBottom - horizon);
  const spread = 26 + Math.pow(depth, 1.22) * width * 0.26;
  const x = width * 0.5 + lane * spread;
  const scale = 0.22 + Math.pow(depth, 1.42) * 1.35;
  return { x, y, scale, depth };
}

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#080914");
  sky.addColorStop(0.5, "#151225");
  sky.addColorStop(1, "#070810");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  drawMoon();
  drawSkyline();
  drawRoad();
}

function drawMoon() {
  const x = width * 0.78;
  const y = height * 0.13;
  const radius = Math.max(42, width * 0.055);
  const gradient = ctx.createRadialGradient(x, y, radius * 0.1, x, y, radius);
  gradient.addColorStop(0, "rgba(54, 246, 255, 0.75)");
  gradient.addColorStop(0.55, "rgba(255, 43, 214, 0.28)");
  gradient.addColorStop(1, "rgba(255, 43, 214, 0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawSkyline() {
  const base = height * 0.36;
  const buildingCount = 18;
  const buildingWidth = width / buildingCount;

  for (let i = 0; i < buildingCount; i += 1) {
    const pulse = Math.sin(state.skylinePulse * 2 + i) * 0.5 + 0.5;
    const buildingHeight = height * (0.12 + ((i * 47) % 90) / 500);
    const x = i * buildingWidth;
    const y = base - buildingHeight;

    ctx.fillStyle = i % 2 === 0 ? "#12182b" : "#1a1730";
    ctx.fillRect(x, y, buildingWidth - 4, buildingHeight);

    ctx.fillStyle = pulse > 0.55 ? "rgba(54, 246, 255, 0.65)" : "rgba(255, 43, 214, 0.55)";
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const lit = (row + col + i) % 2 === 0;
        if (lit) {
          ctx.fillRect(x + 8 + col * 18, y + 12 + row * 24, 7, 10);
        }
      }
    }
  }
}

function drawRoad() {
  const horizon = height * 0.34;
  const bottom = height * 1.04;
  const leftTop = width * 0.43;
  const rightTop = width * 0.57;
  const leftBottom = width * 0.04;
  const rightBottom = width * 0.96;

  const roadGradient = ctx.createLinearGradient(0, horizon, 0, bottom);
  roadGradient.addColorStop(0, "#191a27");
  roadGradient.addColorStop(1, "#080910");

  ctx.fillStyle = roadGradient;
  ctx.beginPath();
  ctx.moveTo(leftTop, horizon);
  ctx.lineTo(rightTop, horizon);
  ctx.lineTo(rightBottom, bottom);
  ctx.lineTo(leftBottom, bottom);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = colors.roadEdge;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(leftTop, horizon);
  ctx.lineTo(leftBottom, bottom);
  ctx.moveTo(rightTop, horizon);
  ctx.lineTo(rightBottom, bottom);
  ctx.stroke();

  drawLaneLine(-0.5);
  drawLaneLine(0.5);
  drawRoadStripes();
}

function drawLaneLine(lane) {
  ctx.strokeStyle = "rgba(54, 246, 255, 0.34)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let z = 0; z <= 1; z += 0.04) {
    const point = project(lane, z);
    if (z === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  }
  ctx.stroke();
}

function drawRoadStripes() {
  for (let i = 0; i < 16; i += 1) {
    const z = (i / 16 + state.distance * 0.16) % 1;
    const point = project(0, z);
    const stripeWidth = 8 * point.scale;
    const stripeHeight = 20 * point.scale;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255, 43, 214, 0.58)" : "rgba(184, 255, 56, 0.48)";
    ctx.fillRect(point.x - stripeWidth / 2, point.y - stripeHeight / 2, stripeWidth, stripeHeight);
  }
}

function drawObstacle(obstacle) {
  const lane = lanes[obstacle.laneIndex];
  const point = project(lane, obstacle.z);
  const bob = Math.sin(obstacle.wobble) * 3 * point.scale;
  const size = 42 * point.scale;
  const x = point.x;
  const y = point.y + bob;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(point.scale, point.scale);

  if (obstacle.type === "television") drawTelevision();
  if (obstacle.type === "car") drawCar();
  if (obstacle.type === "bike") drawBike();
  if (obstacle.type === "laptop") drawLaptop();

  ctx.restore();

  ctx.fillStyle = `rgba(0, 0, 0, ${0.22 + point.depth * 0.22})`;
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.52, size * 0.52, size * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTelevision() {
  ctx.fillStyle = "#111522";
  ctx.strokeStyle = colors.cyan;
  ctx.lineWidth = 3;
  ctx.fillRect(-25, -38, 50, 38);
  ctx.strokeRect(-25, -38, 50, 38);

  const screen = ctx.createLinearGradient(-18, -32, 18, -8);
  screen.addColorStop(0, colors.pink);
  screen.addColorStop(1, colors.cyan);
  ctx.fillStyle = screen;
  ctx.fillRect(-17, -30, 34, 20);

  ctx.strokeStyle = colors.lime;
  ctx.beginPath();
  ctx.moveTo(-8, -40);
  ctx.lineTo(-20, -55);
  ctx.moveTo(8, -40);
  ctx.lineTo(21, -54);
  ctx.stroke();
}

function drawCar() {
  ctx.fillStyle = "#ff2b5f";
  ctx.fillRect(-38, -30, 76, 34);
  ctx.fillStyle = "#73134e";
  ctx.fillRect(-22, -48, 44, 22);
  ctx.fillStyle = colors.cyan;
  ctx.fillRect(-16, -43, 12, 12);
  ctx.fillRect(5, -43, 12, 12);
  ctx.fillStyle = colors.amber;
  ctx.fillRect(-34, -24, 9, 9);
  ctx.fillRect(25, -24, 9, 9);
  ctx.fillStyle = "#05070e";
  ctx.beginPath();
  ctx.arc(-24, 5, 10, 0, Math.PI * 2);
  ctx.arc(24, 5, 10, 0, Math.PI * 2);
  ctx.fill();
}

function drawBike() {
  ctx.strokeStyle = colors.lime;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(-24, -3, 15, 0, Math.PI * 2);
  ctx.arc(24, -3, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = colors.pink;
  ctx.beginPath();
  ctx.moveTo(-24, -3);
  ctx.lineTo(0, -28);
  ctx.lineTo(24, -3);
  ctx.lineTo(-3, -4);
  ctx.lineTo(-24, -3);
  ctx.moveTo(0, -28);
  ctx.lineTo(13, -38);
  ctx.stroke();
  ctx.fillStyle = colors.cyan;
  ctx.fillRect(-7, -36, 16, 6);
}

function drawLaptop() {
  ctx.fillStyle = "#111522";
  ctx.strokeStyle = colors.pink;
  ctx.lineWidth = 3;
  ctx.fillRect(-26, -42, 52, 34);
  ctx.strokeRect(-26, -42, 52, 34);
  ctx.fillStyle = "rgba(54, 246, 255, 0.78)";
  ctx.fillRect(-18, -35, 36, 18);
  ctx.fillStyle = "#070810";
  ctx.beginPath();
  ctx.moveTo(-36, -8);
  ctx.lineTo(36, -8);
  ctx.lineTo(48, 6);
  ctx.lineTo(-48, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeRect(-36, -8, 72, 14);
}

function drawRunner() {
  const point = project(state.laneVisual, 0.18);
  const lift = state.jumpHeight;
  const runPhase = state.distance * 9;
  const x = point.x;
  const y = point.y - lift;
  const scale = Math.max(0.88, point.scale * 1.05);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
  ctx.beginPath();
  ctx.ellipse(0, 48 + lift * 0.22, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const armSwing = Math.sin(runPhase) * 14;
  const legSwing = Math.sin(runPhase + Math.PI) * 17;

  ctx.strokeStyle = colors.cyan;
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-12, -1);
  ctx.lineTo(-30, 20 + armSwing);
  ctx.moveTo(12, -1);
  ctx.lineTo(31, 18 - armSwing);
  ctx.moveTo(-8, 33);
  ctx.lineTo(-24, 58 + legSwing);
  ctx.moveTo(8, 33);
  ctx.lineTo(24, 58 - legSwing);
  ctx.stroke();

  ctx.fillStyle = "#101525";
  ctx.strokeStyle = colors.pink;
  ctx.lineWidth = 4;
  ctx.fillRect(-19, -25, 38, 58);
  ctx.strokeRect(-19, -25, 38, 58);

  ctx.fillStyle = "#ffd1a5";
  ctx.beginPath();
  ctx.arc(0, -46, 17, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#17203a";
  ctx.beginPath();
  ctx.arc(-4, -53, 20, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();

  ctx.fillStyle = colors.lime;
  ctx.fillRect(-11, -48, 22, 5);
  ctx.fillStyle = colors.pink;
  ctx.fillRect(-15, 1, 30, 8);
  ctx.restore();
}

function drawVignette() {
  const gradient = ctx.createRadialGradient(width / 2, height / 2, width * 0.18, width / 2, height / 2, width * 0.72);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0.46)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function render() {
  drawBackground();
  [...state.obstacles].sort((a, b) => b.z - a.z).forEach(drawObstacle);
  drawRunner();
  drawVignette();
}

function gameLoop(time) {
  const delta = Math.min(0.033, (time - lastTime) / 1000 || 0);
  lastTime = time;
  updateGame(delta);
  render();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("resize", resizeCanvas);
window.addEventListener("keydown", handleKey);
startButton.addEventListener("click", startGame);
leftButton.addEventListener("click", moveLeft);
rightButton.addEventListener("click", moveRight);
jumpButton.addEventListener("click", jump);

for (const button of [leftButton, rightButton, jumpButton]) {
  button.addEventListener("touchstart", (event) => {
    event.preventDefault();
    button.click();
  }, { passive: false });
}

resizeCanvas();
render();
requestAnimationFrame(gameLoop);
