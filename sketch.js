// -------------------------------------------------
//  Ping‑Pong – Advanced Warfare Edition
// -------------------------------------------------

const CONFIG = {
  PADDLE_H_RATIO: 0.12,      // Höhe normal
  PADDLE_H_SHRUNK: 0.06,     // Höhe geschrumpft
  PADDLE_W_RATIO: 0.015,
  PADDLE_SPEED_RATIO: 0.012, // Etwas langsamer für präzise 2D-Bewegung
  
  BALL_SIZE_RATIO: 0.02,
  BALL_SPEED_START: 0.012,
  BALL_SPEED_MAX: 0.035,
  
  ROCKET_SPEED: 0.025,
  ORB_SPEED: 0.015,          // Schrumpf-Kugel ist langsamer
  
  COOLDOWN_ROCKET: 4000,     // 4 Sekunden
  COOLDOWN_SHRINK: 8000,     // 8 Sekunden (mächtiger)
  
  FREEZE_TIME: 0.5,          // Sekunden
  SHRINK_TIME: 5.0,          // Sekunden
};

// Hilfsfunktion: % in Pixel
function rel(percent) { return height * percent; }

// ---------- Partikel System ----------
class Particle {
  constructor(x, y, color) {
    this.x = x;
    this.y = y;
    let angle = random(TWO_PI);
    let speed = random(2, 6);
    this.vx = cos(angle) * speed;
    this.vy = sin(angle) * speed;
    this.life = 255;
    this.color = color;
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.life -= 10;
  }
  show() {
    noStroke();
    fill(red(this.color), green(this.color), blue(this.color), this.life);
    ellipse(this.x, this.y, 4);
  }
}

// ---------- Schläger ----------
class Paddle {
  constructor(startXRatio, upKey, downKey, leftKey, rightKey, col) {
    this.startXRatio = startXRatio; 
    this.upKey = upKey;
    this.downKey = downKey;
    this.leftKey = leftKey;
    this.rightKey = rightKey;
    this.baseColor = col;
    
    // Status
    this.shrunkUntil = 0;
    
    this.resize(); 
  }

  resize() {
    this.x = width * this.startXRatio;
    this.y = height / 2;
    this.w = rel(CONFIG.PADDLE_W_RATIO);
    this.speed = rel(CONFIG.PADDLE_SPEED_RATIO);
  }

  get h() {
    // Höhe dynamisch berechnen (normal oder geschrumpft)
    if (millis() < this.shrunkUntil) {
      return rel(CONFIG.PADDLE_H_SHRUNK);
    }
    return rel(CONFIG.PADDLE_H_RATIO);
  }

  update(canMove, isLeftPlayer) {
    if (!canMove) return;

    // Vertikal
    if (keyIsDown(this.upKey))   this.y -= this.speed;
    if (keyIsDown(this.downKey)) this.y += this.speed;
    
    // Horizontal
    if (keyIsDown(this.leftKey))  this.x -= this.speed;
    if (keyIsDown(this.rightKey)) this.x += this.speed;

    // --- Begrenzungen (Boundaries) ---
    // Y-Achse: Nicht aus dem Bild
    let currentH = this.h;
    this.y = constrain(this.y, currentH/2, height - currentH/2);

    // X-Achse: Spieler dürfen nur in ihrem Drittel bleiben
    if (isLeftPlayer) {
      // P1: Von 0 bis 1/3 der Breite
      this.x = constrain(this.x, this.w/2, width * 0.35);
    } else {
      // P2: Von 2/3 der Breite bis Ende
      this.x = constrain(this.x, width * 0.65, width - this.w/2);
    }
  }

  shrink(seconds) {
    this.shrunkUntil = millis() + (seconds * 1000);
  }

  show(isFrozen) {
    rectMode(CENTER);
    
    drawingContext.shadowBlur = 20;
    
    if (isFrozen) {
      // Eingefroren: Grau/Weiß flackernd
      drawingContext.shadowColor = 'white';
      fill(200); 
    } else if (millis() < this.shrunkUntil) {
      // Geschrumpft: Grünlich pulsierend
      drawingContext.shadowColor = 'lime';
      fill(100, 255, 100);
    } else {
      // Normal: Spielerfarbe
      drawingContext.shadowColor = this.baseColor;
      fill(this.baseColor);
    }
    
    rect(this.x, this.y, this.w, this.h, 5);
    drawingContext.shadowBlur = 0; 
  }
}

// ---------- Ball ----------
class Ball {
  constructor() {
    this.trail = [];
    this.reset();
  }

  reset() {
    this.r = rel(CONFIG.BALL_SIZE_RATIO) / 2;
    this.x = width / 2;
    this.y = height / 2;
    let spd = rel(CONFIG.BALL_SPEED_START);
    let angle = random(-PI/6, PI/6); 
    this.vx = spd * cos(angle);
    this.vy = spd * sin(angle);
    if (random(1) < 0.5) this.vx *= -1;
    this.trail = [];
  }

  update(p1, p2, gameRef) {
    this.trail.push({x: this.x, y: this.y});
    if (this.trail.length > 8) this.trail.shift();

    this.x += this.vx;
    this.y += this.vy;

    // Wände Oben/Unten
    if (this.y < this.r || this.y > height - this.r) {
      this.vy *= -1;
      this.y = constrain(this.y, this.r, height - this.r);
    }

    // Punkte
    if (this.x < 0) {
      p2.score++;
      gameRef.shakeScreen(10);
      this.reset();
    }
    if (this.x > width) {
      p1.score++;
      gameRef.shakeScreen(10);
      this.reset();
    }

    // Kollision
    this.checkPaddle(p1.paddle, 1, gameRef);
    this.checkPaddle(p2.paddle, -1, gameRef);
  }

  checkPaddle(paddle, dir, gameRef) {
    // Einfache AABB
    if (
      this.x - this.r < paddle.x + paddle.w/2 &&
      this.x + this.r > paddle.x - paddle.w/2 &&
      this.y > paddle.y - paddle.h/2 &&
      this.y < paddle.y + paddle.h/2
    ) {
      // Richtungscheck (damit Ball nicht "in" den Schläger gesaugt wird)
      if ((dir === 1 && this.vx < 0) || (dir === -1 && this.vx > 0)) {
        
        // Unstuck
        if (dir === 1) this.x = paddle.x + paddle.w/2 + this.r + 2;
        else           this.x = paddle.x - paddle.w/2 - this.r - 2;

        // Winkel berechnen basierend auf Treffpunkt
        let diff = this.y - paddle.y;
        let normalizedDiff = diff / (paddle.h / 2);
        let angle = normalizedDiff * (PI / 3.5); // Max ~50 Grad

        let currentSpeed = dist(0, 0, this.vx, this.vy);
        let newSpeed = min(currentSpeed * 1.05, rel(CONFIG.BALL_SPEED_MAX));

        this.vx = (dir === 1 ? 1 : -1) * newSpeed * cos(angle);
        this.vy = newSpeed * sin(angle);

        gameRef.spawnParticles(this.x, this.y, color(255));
      }
    }
  }

  show() {
    noStroke();
    // Schweif
    for (let i = 0; i < this.trail.length; i++) {
      let size = map(i, 0, this.trail.length, this.r, this.r * 2);
      fill(255, 100);
      ellipse(this.trail[i].x, this.trail[i].y, size);
    }
    // Ball
    drawingContext.shadowBlur = 15;
    drawingContext.shadowColor = 'white';
    fill(255);
    ellipse(this.x, this.y, this.r * 2);
    drawingContext.shadowBlur = 0;
  }
}

// ---------- Basis Klasse Projektil ----------
class Projectile {
  constructor(x, y, dir, speed) {
    this.x = x;
    this.y = y;
    this.dir = dir; 
    this.speed = speed;
    this.active = true;
  }
  update() {
    if (!this.active) return;
    this.x += this.speed * this.dir;
    if (this.x < -50 || this.x > width + 50) this.active = false;
  }
  hits(paddle) {
    if (!this.active) return false;
    let w = this.w || 10; 
    let h = this.h || 10;
    
    let left = this.x - w/2, right = this.x + w/2;
    let top = this.y - h/2, bottom = this.y + h/2;
    let pLeft = paddle.x - paddle.w/2, pRight = paddle.x + paddle.w/2;
    let pTop = paddle.y - paddle.h/2, pBottom = paddle.y + paddle.h/2;
    
    return !(right < pLeft || left > pRight || bottom < pTop || top > pBottom);
  }
}

// 1. Waffe: Rakete (Rot, schnell, Punkteklau + Lähmung)
class Rocket extends Projectile {
  constructor(x, y, dir) {
    super(x, y, dir, rel(CONFIG.ROCKET_SPEED));
    this.w = rel(0.015);
    this.h = rel(0.005);
  }

  show() {
    if (!this.active) return;
    rectMode(CENTER);
    drawingContext.shadowBlur = 10;
    drawingContext.shadowColor = 'red';
    fill(255, 50, 50);
    rect(this.x, this.y, this.w, this.h);
    drawingContext.shadowBlur = 0;
  }
}

// 2. Waffe: Schrumpf-Kugel (Grün, langsam, Schrumpfen)
class ShrinkOrb extends Projectile {
  constructor(x, y, dir) {
    super(x, y, dir, rel(CONFIG.ORB_SPEED)); // Langsamer
    this.r = rel(0.01);
    this.w = this.r * 2; // Für Kollisionsberechnung
    this.h = this.r * 2;
  }

  show() {
    if (!this.active) return;
    drawingContext.shadowBlur = 15;
    drawingContext.shadowColor = 'lime';
    fill(0, 255, 0);
    ellipse(this.x, this.y, this.r * 2);
    // Kleiner Kern
    fill(255);
    ellipse(this.x, this.y, this.r);
    drawingContext.shadowBlur = 0;
  }
}

// ---------- Spieler Manager ----------
class Player {
  constructor(paddle, isLeft) {
    this.paddle = paddle;
    this.isLeft = isLeft; // true = P1, false = P2
    this.score = 0;
    
    this.frozenUntil = 0;
    
    // Cooldowns separat pro Waffe
    this.cdRocket = 0;
    this.cdShrink = 0;
  }

  // --- Cooldown Helfer ---
  canFireRocket() { return millis() > this.cdRocket; }
  canFireShrink() { return millis() > this.cdShrink; }

  triggerRocket() { this.cdRocket = millis() + CONFIG.COOLDOWN_ROCKET; }
  triggerShrink() { this.cdShrink = millis() + CONFIG.COOLDOWN_SHRINK; }

  // Fortschritt (0 bis 1)
  progRocket() { return constrain((this.cdRocket - millis()) / CONFIG.COOLDOWN_ROCKET, 0, 1); }
  progShrink() { return constrain((this.cdShrink - millis()) / CONFIG.COOLDOWN_SHRINK, 0, 1); }

  // --- Lähmung ---
  canMove() { return millis() > this.frozenUntil; }
  isFrozen() { return millis() < this.frozenUntil; }
  freeze(seconds) { this.frozenUntil = millis() + seconds * 1000; }
}

// ---------- Game Engine ----------
class Game {
  constructor() {
    // P1: Cyan, WASD
    this.p1 = new Player(new Paddle(0.05, 87, 83, 65, 68, color(0, 255, 255)), true);
    // P2: Orange, Pfeile
    this.p2 = new Player(new Paddle(0.95, UP_ARROW, DOWN_ARROW, LEFT_ARROW, RIGHT_ARROW, color(255, 165, 0)), false);
    
    this.ball = new Ball();
    this.projectiles = []; // Alle Schüsse
    this.particles = [];
    this.shakeDuration = 0;
  }

  resize() {
    this.p1.paddle.resize();
    this.p2.paddle.resize();
    this.ball.reset();
  }

  spawnParticles(x, y, col) {
    for(let i=0; i<10; i++) this.particles.push(new Particle(x, y, col));
  }
  
  shakeScreen(frames) { this.shakeDuration = frames; }

  update() {
    this.p1.paddle.update(this.p1.canMove(), true);
    this.p2.paddle.update(this.p2.canMove(), false);
    this.ball.update(this.p1, this.p2, this);

    // Projektile
    for (let p of this.projectiles) p.update();

    // Kollisionsprüfung Projektile
    for (let proj of this.projectiles) {
      if (!proj.active) continue;

      // P1 Schuss trifft P2
      if (proj.dir === 1 && proj.hits(this.p2.paddle)) {
        this.applyHit(proj, this.p2);
      }
      // P2 Schuss trifft P1
      if (proj.dir === -1 && proj.hits(this.p1.paddle)) {
        this.applyHit(proj, this.p1);
      }
    }
    
    // Aufräumen
    this.projectiles = this.projectiles.filter(p => p.active);
    for (let p of this.particles) p.update();
    this.particles = this.particles.filter(p => p.life > 0);
  }

  // Treffer-Logik
  applyHit(proj, victim) {
    proj.active = false;
    this.shakeScreen(5);
    
    if (proj instanceof Rocket) {
      // Rakete: Lähmung + Punktabzug
      victim.freeze(CONFIG.FREEZE_TIME);
      victim.score--; 
      this.spawnParticles(proj.x, proj.y, color(255, 0, 0));
    } 
    else if (proj instanceof ShrinkOrb) {
      // Orb: Schrumpfen
      victim.paddle.shrink(CONFIG.SHRINK_TIME);
      this.spawnParticles(proj.x, proj.y, color(0, 255, 0));
    }
  }

  draw() {
    background(20, 20, 30);
    
    if (this.shakeDuration > 0) {
      translate(random(-4, 4), random(-4, 4));
      this.shakeDuration--;
    }

    // UI: Mittellinie
    stroke(255, 30); strokeWeight(2); line(width/2, 0, width/2, height);
    
    // UI: Score
    fill(255, 20); noStroke(); textSize(height*0.2); textAlign(CENTER, CENTER);
    text(this.p1.score, width/4, height/2);
    text(this.p2.score, width*0.75, height/2);

    // Objekte
    this.p1.paddle.show(this.p1.isFrozen());
    this.p2.paddle.show(this.p2.isFrozen());
    this.ball.show();
    for (let p of this.projectiles) p.show();
    for (let part of this.particles) part.show();

    // UI: Cooldowns (unten links/rechts)
    this.drawHUD(this.p1, 40, height - 40);
    this.drawHUD(this.p2, width - 40, height - 40);
  }

  drawHUD(player, x, y) {
    // Raketen CD (Rot)
    this.drawRing(x, y, 20, player.progRocket(), color(255, 50, 50));
    // Schrumpf CD (Grün)
    this.drawRing(x + 50, y, 15, player.progShrink(), color(0, 255, 0));
  }
  
  drawRing(x, y, r, prog, col) {
    noFill(); strokeWeight(3); stroke(50);
    ellipse(x, y, r*2);
    if (prog > 0) {
      stroke(col);
      arc(x, y, r*2, r*2, -HALF_PI, -HALF_PI + TWO_PI * prog);
    } else {
      fill(col); noStroke(); ellipse(x, y, 8);
    }
  }

  handleKey(code) {
    // --- Spieler 1 ---
    // Rakete (Space = 32)
    if (code === 32 && this.p1.canFireRocket()) {
      this.projectiles.push(new Rocket(this.p1.paddle.x + 20, this.p1.paddle.y, 1));
      this.p1.triggerRocket();
    }
    // Schrumpf-Strahl (Q = 81)
    if (code === 81 && this.p1.canFireShrink()) {
      this.projectiles.push(new ShrinkOrb(this.p1.paddle.x + 20, this.p1.paddle.y, 1));
      this.p1.triggerShrink();
    }

    // --- Spieler 2 ---
    // Rakete (Enter = 13)
    if (code === 13 && this.p2.canFireRocket()) {
      this.projectiles.push(new Rocket(this.p2.paddle.x - 20, this.p2.paddle.y, -1));
      this.p2.triggerRocket();
    }
    // Schrumpf-Strahl (M = 77)
    if (code === 77 && this.p2.canFireShrink()) {
      this.projectiles.push(new ShrinkOrb(this.p2.paddle.x - 20, this.p2.paddle.y, -1));
      this.p2.triggerShrink();
    }
  }
}

// -------------------------------------------------
//  Main
// -------------------------------------------------
let game;

function setup() {
  createCanvas(windowWidth, windowHeight);
  game = new Game();
}

function draw() {
  game.update();
  game.draw();
}

function keyPressed() {
  if (game) game.handleKey(keyCode);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  if (game) game.resize();
}