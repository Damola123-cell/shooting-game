const canvas = document.querySelector("#gameCanvas");
const ctx = canvas.getContext("2d");

const scoreValue = document.querySelector("#scoreValue");
const waveValue = document.querySelector("#waveValue");
const livesValue = document.querySelector("#livesValue");
const highScoreValue = document.querySelector("#highScoreValue");
const weaponValue = document.querySelector("#weaponValue");
const shieldValue = document.querySelector("#shieldValue");
const overlay = document.querySelector("#overlay");
const overlayTitle = document.querySelector("#overlayTitle");
const overlayText = document.querySelector("#overlayText");
const startButton = document.querySelector("#startButton");
const pauseButton = document.querySelector("#pauseButton");
const installButton = document.querySelector("#installButton");
const leftButton = document.querySelector("#leftButton");
const rightButton = document.querySelector("#rightButton");
const fireButton = document.querySelector("#fireButton");

const WORLD = { width: 960, height: 540 };
const STORE_KEY = "neon-range-high-score";
const keys = new Set();
const pointer = { active: false, x: WORLD.width / 2 };

let state = createState();
let lastFrame = 0;
let animationId = 0;
let highScore = Number(localStorage.getItem(STORE_KEY) || 0);
let deferredInstallPrompt = null;

function createState() {
  return {
    status: "ready",
    score: 0,
    wave: 1,
    lives: 3,
    shield: 0,
    weaponLevel: 1,
    fireCooldown: 0,
    enemyTimer: 0,
    powerTimer: 8,
    shake: 0,
    player: {
      x: WORLD.width / 2,
      y: WORLD.height - 62,
      width: 46,
      height: 34,
      speed: 450
    },
    bullets: [],
    enemies: [],
    particles: [],
    powerups: [],
    stars: createStars()
  };
}

function createStars() {
  return Array.from({ length: 90 }, () => ({
    x: Math.random() * WORLD.width,
    y: Math.random() * WORLD.height,
    speed: 18 + Math.random() * 70,
    size: 1 + Math.random() * 2.2
  }));
}

function fitCanvas() {
  const rect = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * scale);
  canvas.height = Math.floor(rect.height * scale);
  ctx.setTransform(canvas.width / WORLD.width, 0, 0, canvas.height / WORLD.height, 0, 0);
}

function startGame() {
  state = createState();
  state.status = "playing";
  overlay.classList.add("hidden");
  lastFrame = performance.now();
  cancelAnimationFrame(animationId);
  animationId = requestAnimationFrame(loop);
  renderHud();
}

function pauseGame() {
  if (state.status === "playing") {
    state.status = "paused";
    showOverlay("Paused", "Catch your breath, then jump back in.");
    startButton.textContent = "Resume";
  } else if (state.status === "paused") {
    state.status = "playing";
    overlay.classList.add("hidden");
    lastFrame = performance.now();
    animationId = requestAnimationFrame(loop);
  }
}

function endGame() {
  state.status = "ended";
  highScore = Math.max(highScore, state.score);
  localStorage.setItem(STORE_KEY, String(highScore));
  renderHud();
  showOverlay("Run Complete", `Final score: ${state.score}. Clear another lane and beat the high score.`);
  startButton.textContent = "Restart";
}

function showOverlay(title, text) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlay.classList.remove("hidden");
}

function loop(time) {
  const dt = Math.min((time - lastFrame) / 1000, 0.033);
  lastFrame = time;

  if (state.status === "playing") {
    update(dt);
    draw();
    animationId = requestAnimationFrame(loop);
  }
}

function update(dt) {
  updateStars(dt);
  updatePlayer(dt);
  updateBullets(dt);
  updateEnemies(dt);
  updatePowerups(dt);
  updateParticles(dt);
  spawnEnemies(dt);
  spawnPowerups(dt);
  checkCollisions();
  state.shake = Math.max(0, state.shake - dt * 22);
  renderHud();
}

function updateStars(dt) {
  state.stars.forEach((star) => {
    star.y += star.speed * dt;
    if (star.y > WORLD.height) {
      star.x = Math.random() * WORLD.width;
      star.y = -4;
    }
  });
}

function updatePlayer(dt) {
  let direction = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) direction -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) direction += 1;

  if (pointer.active) {
    const delta = pointer.x - state.player.x;
    direction = Math.max(-1, Math.min(1, delta / 90));
  }

  state.player.x += direction * state.player.speed * dt;
  state.player.x = clamp(state.player.x, 35, WORLD.width - 35);

  state.fireCooldown -= dt;
  if ((keys.has("Space") || keys.has("MouseFire")) && state.fireCooldown <= 0) {
    fireBullet();
  }
}

function fireBullet() {
  const offsets = state.weaponLevel === 1 ? [0] : state.weaponLevel === 2 ? [-13, 13] : [-22, 0, 22];
  offsets.forEach((offset) => {
    state.bullets.push({
      x: state.player.x + offset,
      y: state.player.y - 20,
      width: 7,
      height: 18,
      speed: 690,
      damage: 1
    });
  });
  state.fireCooldown = Math.max(0.12, 0.24 - state.weaponLevel * 0.035);
}

function updateBullets(dt) {
  state.bullets.forEach((bullet) => {
    bullet.y -= bullet.speed * dt;
  });
  state.bullets = state.bullets.filter((bullet) => bullet.y > -40);
}

function updateEnemies(dt) {
  state.enemies.forEach((enemy) => {
    enemy.y += enemy.speed * dt;
    enemy.x += Math.sin(enemy.y * 0.025 + enemy.seed) * enemy.drift * dt;
    enemy.spin += dt * enemy.spinSpeed;
  });

  state.enemies = state.enemies.filter((enemy) => {
    if (enemy.y < WORLD.height + 70) return true;
    damagePlayer();
    return false;
  });
}

function updatePowerups(dt) {
  state.powerups.forEach((powerup) => {
    powerup.y += powerup.speed * dt;
    powerup.pulse += dt * 5;
  });
  state.powerups = state.powerups.filter((powerup) => powerup.y < WORLD.height + 30);
}

function updateParticles(dt) {
  state.particles.forEach((particle) => {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  });
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

function spawnEnemies(dt) {
  state.enemyTimer -= dt;
  if (state.enemyTimer > 0) return;

  const heavyChance = Math.min(0.34, 0.08 + state.wave * 0.025);
  const splitterChance = Math.min(0.2, state.wave * 0.018);
  const roll = Math.random();
  const kind = roll < splitterChance ? "splitter" : roll < heavyChance ? "heavy" : "drone";
  const size = kind === "heavy" ? 48 : kind === "splitter" ? 42 : 34;

  state.enemies.push({
    kind,
    x: 45 + Math.random() * (WORLD.width - 90),
    y: -50,
    width: size,
    height: size,
    health: kind === "heavy" ? 3 : kind === "splitter" ? 2 : 1,
    score: kind === "heavy" ? 80 : kind === "splitter" ? 65 : 35,
    speed: 78 + state.wave * 12 + Math.random() * 46,
    drift: 25 + Math.random() * 35,
    seed: Math.random() * 10,
    spin: 0,
    spinSpeed: 1.4 + Math.random() * 1.8
  });

  state.enemyTimer = Math.max(0.28, 1.05 - state.wave * 0.055);
}

function spawnPowerups(dt) {
  state.powerTimer -= dt;
  if (state.powerTimer > 0) return;

  state.powerups.push({
    type: Math.random() > 0.45 ? "weapon" : "shield",
    x: 45 + Math.random() * (WORLD.width - 90),
    y: -25,
    radius: 15,
    speed: 92,
    pulse: 0
  });

  state.powerTimer = 11 + Math.random() * 8;
}

function checkCollisions() {
  state.bullets.forEach((bullet) => {
    state.enemies.forEach((enemy) => {
      if (!bullet.hit && intersects(bullet, enemy)) {
        bullet.hit = true;
        enemy.health -= bullet.damage;
        createBurst(bullet.x, bullet.y, "#3ad7d1", 6);
        if (enemy.health <= 0) destroyEnemy(enemy);
      }
    });
  });

  state.bullets = state.bullets.filter((bullet) => !bullet.hit);
  state.enemies = state.enemies.filter((enemy) => !enemy.destroyed);

  state.enemies.forEach((enemy) => {
    if (intersects(state.player, enemy)) {
      enemy.destroyed = true;
      createBurst(enemy.x, enemy.y, "#ff5876", 20);
      damagePlayer();
    }
  });
  state.enemies = state.enemies.filter((enemy) => !enemy.destroyed);

  state.powerups.forEach((powerup) => {
    const playerBox = {
      x: state.player.x,
      y: state.player.y,
      width: state.player.width,
      height: state.player.height
    };
    const powerBox = {
      x: powerup.x,
      y: powerup.y,
      width: powerup.radius * 2,
      height: powerup.radius * 2
    };

    if (intersects(playerBox, powerBox)) {
      powerup.collected = true;
      if (powerup.type === "weapon") state.weaponLevel = clamp(state.weaponLevel + 1, 1, 3);
      if (powerup.type === "shield") state.shield = clamp(state.shield + 1, 0, 3);
      createBurst(powerup.x, powerup.y, powerup.type === "weapon" ? "#3ad7d1" : "#7bd88f", 18);
    }
  });
  state.powerups = state.powerups.filter((powerup) => !powerup.collected);
}

function destroyEnemy(enemy) {
  enemy.destroyed = true;
  state.score += enemy.score;
  state.wave = 1 + Math.floor(state.score / 650);
  createBurst(enemy.x, enemy.y, enemy.kind === "splitter" ? "#f4c95d" : "#ff5876", 24);

  if (enemy.kind === "splitter") {
    [-1, 1].forEach((side) => {
      state.enemies.push({
        kind: "drone",
        x: enemy.x + side * 18,
        y: enemy.y,
        width: 26,
        height: 26,
        health: 1,
        score: 25,
        speed: enemy.speed + 45,
        drift: 50,
        seed: Math.random() * 10,
        spin: 0,
        spinSpeed: 3
      });
    });
  }
}

function damagePlayer() {
  state.shake = 1;
  if (state.shield > 0) {
    state.shield -= 1;
    return;
  }

  state.lives -= 1;
  state.weaponLevel = Math.max(1, state.weaponLevel - 1);
  if (state.lives <= 0) endGame();
}

function createBurst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 50 + Math.random() * 190;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color,
      life: 0.25 + Math.random() * 0.45,
      size: 2 + Math.random() * 3
    });
  }
}

function draw() {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 10, (Math.random() - 0.5) * state.shake * 8);
  }
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  drawBackground();
  drawPowerups();
  drawBullets();
  drawEnemies();
  drawPlayer();
  drawParticles();
  ctx.restore();
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  gradient.addColorStop(0, "#091014");
  gradient.addColorStop(1, "#142126");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.strokeStyle = "rgba(58, 215, 209, 0.12)";
  ctx.lineWidth = 1;
  for (let x = 0; x < WORLD.width; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x - 80, WORLD.height);
    ctx.stroke();
  }

  state.stars.forEach((star) => {
    ctx.fillStyle = `rgba(226, 246, 246, ${0.45 + star.size / 5})`;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  });
}

function drawPlayer() {
  const { x, y } = state.player;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = "#3ad7d1";
  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.lineTo(30, 24);
  ctx.lineTo(9, 15);
  ctx.lineTo(0, 28);
  ctx.lineTo(-9, 15);
  ctx.lineTo(-30, 24);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f4c95d";
  ctx.fillRect(-7, 6, 14, 22);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fillRect(-5, -12, 10, 15);

  if (state.shield > 0) {
    ctx.strokeStyle = "rgba(123, 216, 143, 0.7)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBullets() {
  state.bullets.forEach((bullet) => {
    ctx.fillStyle = "#dffbfa";
    ctx.shadowColor = "#3ad7d1";
    ctx.shadowBlur = 14;
    ctx.fillRect(bullet.x - bullet.width / 2, bullet.y - bullet.height / 2, bullet.width, bullet.height);
    ctx.shadowBlur = 0;
  });
}

function drawEnemies() {
  state.enemies.forEach((enemy) => {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(enemy.spin);
    ctx.fillStyle = enemy.kind === "heavy" ? "#ff5876" : enemy.kind === "splitter" ? "#f4c95d" : "#c053ff";
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 2;

    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI * 2 * i) / 6;
      const radius = i % 2 === 0 ? enemy.width / 2 : enemy.width / 3;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#101416";
    ctx.fillRect(-enemy.width * 0.18, -enemy.height * 0.08, enemy.width * 0.36, enemy.height * 0.16);
    ctx.restore();
  });
}

function drawPowerups() {
  state.powerups.forEach((powerup) => {
    const radius = powerup.radius + Math.sin(powerup.pulse) * 2;
    ctx.save();
    ctx.translate(powerup.x, powerup.y);
    ctx.fillStyle = powerup.type === "weapon" ? "#3ad7d1" : "#7bd88f";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#101416";
    ctx.font = "bold 15px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(powerup.type === "weapon" ? "W" : "+", 0, 1);
    ctx.restore();
  });
}

function drawParticles() {
  state.particles.forEach((particle) => {
    ctx.globalAlpha = Math.max(0, particle.life * 2);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    ctx.globalAlpha = 1;
  });
}

function renderHud() {
  highScore = Math.max(highScore, state.score);
  scoreValue.textContent = state.score;
  waveValue.textContent = state.wave;
  livesValue.textContent = state.lives;
  highScoreValue.textContent = highScore;
  weaponValue.textContent = ["Single", "Twin", "Triple"][state.weaponLevel - 1];
  shieldValue.textContent = state.shield;
}

function intersects(a, b) {
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
    Math.abs(a.y - b.y) < (a.height + b.height) / 2
  );
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function setTouchKey(key, pressed) {
  if (pressed) keys.add(key);
  else keys.delete(key);
}

window.addEventListener("resize", fitCanvas);

window.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if (event.code === "KeyP") pauseGame();
  keys.add(event.code);
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * WORLD.width;
});

canvas.addEventListener("pointerdown", (event) => {
  pointer.active = true;
  keys.add("MouseFire");
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointerup", (event) => {
  pointer.active = false;
  keys.delete("MouseFire");
  canvas.releasePointerCapture(event.pointerId);
});

startButton.addEventListener("click", () => {
  if (state.status === "paused") pauseGame();
  else startGame();
});

pauseButton.addEventListener("click", pauseGame);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installButton.hidden = true;
});

[
  [leftButton, "ArrowLeft"],
  [rightButton, "ArrowRight"],
  [fireButton, "Space"]
].forEach(([button, key]) => {
  button.addEventListener("pointerdown", () => setTouchKey(key, true));
  button.addEventListener("pointerup", () => setTouchKey(key, false));
  button.addEventListener("pointerleave", () => setTouchKey(key, false));
});

fitCanvas();
renderHud();
draw();
