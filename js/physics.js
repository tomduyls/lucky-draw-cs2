window.BallPhysics = class BallPhysics {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.balls = [];
    this.ripples = [];
    this.spriteQueue = [];
    this.rafId = null;
    this.lastTime = 0;
    this.BASE_RADIUS = 44;
    this.palette = [
      "#38bdf8",
      "#a855f7",
      "#ec4899",
      "#f59e0b",
      "#10b981",
      "#6366f1",
    ];

    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  normalizeAvatarUrl(url) {
    if (!url || typeof url !== "string") return "";
    if (url.startsWith("data:")) return url;
    let clean = url.trim().replace(/^http:\/\//i, "https://");
    if (clean.includes("qlogo.cn")) {
      clean = clean.replace(/\/(0|640)(\?.*)?$/, "/132$2");
    }
    return clean;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.dpr = dpr;
    this.width = rect.width || window.innerWidth;
    this.height = rect.height || window.innerHeight - 68;

    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetR = this.getTargetRadius();
    for (let i = 0; i < this.balls.length; i++) {
      this.balls[i].targetRadius = targetR;
    }
  }

  getTargetRadius() {
    const count = Math.max(1, this.balls.length);
    const playW = this.width > 960 ? this.width - 340 : this.width;
    const area = Math.max(100000, playW * this.height);
    const maxRByArea = Math.sqrt((area * 0.36) / (count * Math.PI));
    return Math.max(20, Math.min(this.BASE_RADIUS, maxRByArea));
  }

  // Vẽ sprite không dùng shadowBlur để tốc độ khởi tạo < 0.2ms/bóng
  createBallSprite(name, color, img) {
    const r = this.BASE_RADIUS;
    const glowPad = 8;
    const label = name.length > 14 ? name.slice(0, 13) + "…" : name;

    this.ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    const textWidth = this.ctx.measureText(label).width;
    const pillW = Math.ceil(textWidth + 16);
    const pillH = 22;

    const w = Math.ceil(Math.max((r + glowPad) * 2, pillW + 8));
    const cx = w / 2;
    const cy = r + glowPad;
    const pillY = cy + r - 11;
    const h = Math.ceil(Math.max((r + glowPad) * 2, pillY + pillH + 6));

    const off = document.createElement("canvas");
    const scale = this.dpr || 1;
    off.width = Math.round(w * scale);
    off.height = Math.round(h * scale);

    const octx = off.getContext("2d");
    octx.scale(scale, scale);

    // 1. Vòng hào quang nhẹ thay cho shadowBlur
    octx.beginPath();
    octx.arc(cx, cy, r + 3, 0, Math.PI * 2);
    octx.strokeStyle = color;
    octx.globalAlpha = 0.28;
    octx.lineWidth = 5;
    octx.stroke();
    octx.globalAlpha = 1;

    // 2. Vòng tròn nền & viền chính
    octx.beginPath();
    octx.arc(cx, cy, r, 0, Math.PI * 2);
    octx.fillStyle = "#1e293b";
    octx.fill();
    octx.lineWidth = 3;
    octx.strokeStyle = color;
    octx.stroke();

    // 3. Ảnh Avatar cắt tròn
    octx.save();
    octx.beginPath();
    octx.arc(cx, cy, r - 2, 0, Math.PI * 2);
    octx.clip();
    if (img && img.complete && img.naturalWidth > 0) {
      octx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
    } else {
      octx.fillStyle = "#0f172a";
      octx.fillRect(cx - r, cy - r, r * 2, r * 2);
      octx.fillStyle = color;
      octx.font = "700 26px 'Segoe UI', system-ui, sans-serif";
      octx.textAlign = "center";
      octx.textBaseline = "middle";
      octx.fillText((name.trim()[0] || "?").toUpperCase(), cx, cy);
    }
    octx.restore();

    // 4. Thẻ tên bên dưới quả bóng
    const pillX = cx - pillW / 2;
    const radius = 11;
    octx.fillStyle = "rgba(11, 15, 25, 0.88)";
    octx.beginPath();
    octx.moveTo(pillX + radius, pillY);
    octx.lineTo(pillX + pillW - radius, pillY);
    octx.quadraticCurveTo(pillX + pillW, pillY, pillX + pillW, pillY + radius);
    octx.lineTo(pillX + pillW, pillY + pillH - radius);
    octx.quadraticCurveTo(
      pillX + pillW,
      pillY + pillH,
      pillX + pillW - radius,
      pillY + pillH,
    );
    octx.lineTo(pillX + radius, pillY + pillH);
    octx.quadraticCurveTo(pillX, pillY + pillH, pillX, pillY + pillH - radius);
    octx.lineTo(pillX, pillY + radius);
    octx.quadraticCurveTo(pillX, pillY, pillX + radius, pillY);
    octx.closePath();
    octx.fill();

    octx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    octx.lineWidth = 1;
    octx.stroke();

    octx.fillStyle = "#ffffff";
    octx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    octx.fillText(label, cx, pillY + pillH / 2 + 0.5);

    return { canvas: off, w, h, cx, cy };
  }

  addParticipant(participant, animateDrop = true) {
    if (this.balls.some((b) => b.id === participant.id)) return;

    const color = this.palette[this.balls.length % this.palette.length];
    const r = this.getTargetRadius();
    const safeMaxX = this.width > 960 ? this.width - 360 : this.width - r;
    const spawnX = Math.max(
      r + 10,
      Math.random() * Math.max(200, safeMaxX - r),
    );
    const spawnY = animateDrop
      ? r + 15
      : Math.random() * (this.height - r * 2) + r;

    const ball = {
      id: participant.id,
      name: participant.name,
      x: spawnX,
      y: spawnY,
      vx: (Math.random() - 0.5) * 4.2,
      vy: animateDrop ? Math.random() * 2.8 + 2.2 : (Math.random() - 0.5) * 3.2,
      radius: r,
      targetRadius: r,
      color,
      scale: animateDrop ? 0.15 : 1,
      sprite: this.createBallSprite(participant.name, color, null),
    };

    const avatarUrl = this.normalizeAvatarUrl(participant.avatar);
    if (avatarUrl) {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.decoding = "async";

      const enqueue = () => {
        if (img.naturalWidth > 0) {
          this.spriteQueue.push({ ball, img });
        }
      };

      img.onload = () => {
        if (typeof img.decode === "function") {
          img.decode().then(enqueue).catch(enqueue);
        } else {
          enqueue();
        }
      };
      img.src = avatarUrl;
    }

    this.balls.push(ball);

    if (animateDrop && this.ripples.length < 15) {
      this.ripples.push({ x: spawnX, y: spawnY, r: r, alpha: 0.85, color });
    }

    const targetR = this.getTargetRadius();
    for (let i = 0; i < this.balls.length; i++) {
      this.balls[i].targetRadius = targetR;
    }
  }

  // Xử lý tối đa 2 ảnh avatar mỗi khung hình để giữ 60fps tuyệt đối
  flushSpriteQueue(maxPerFrame = 2) {
    let count = 0;
    while (this.spriteQueue.length > 0 && count < maxPerFrame) {
      const job = this.spriteQueue.shift();
      job.ball.sprite = this.createBallSprite(
        job.ball.name,
        job.ball.color,
        job.img,
      );
      count++;
    }
  }

  clear() {
    this.balls = [];
    this.ripples = [];
    this.spriteQueue = [];
  }

  start() {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const loop = (now) => {
      const dt = now - this.lastTime;
      this.lastTime = now;
      this.flushSpriteQueue(2);
      this.update(dt);
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  update(dt) {
    const step = Math.min(Math.max(dt / 16.667, 0.25), 2);
    const balls = this.balls;
    const len = balls.length;
    const rightBound = this.width > 960 ? this.width - 340 : this.width;
    const height = this.height;

    for (let i = 0; i < len; i++) {
      const b = balls[i];
      if (b.scale < 1) {
        b.scale = Math.min(1, b.scale + 0.08 * step);
      }
      const rDiff = b.targetRadius - b.radius;
      if (rDiff > 0.2 || rDiff < -0.2) {
        b.radius += rDiff * 0.08 * step;
      }

      b.x += b.vx * step;
      b.y += b.vy * step;

      const speedSq = b.vx * b.vx + b.vy * b.vy;
      if (speedSq > 16) {
        b.vx *= 0.985;
        b.vy *= 0.985;
      } else if (speedSq < 0.64) {
        b.vx += (Math.random() - 0.5) * 0.35;
        b.vy += (Math.random() - 0.5) * 0.35;
      }

      const r = b.radius;
      if (b.x - r < 0) {
        b.x = r;
        b.vx = Math.abs(b.vx) * 0.95;
      } else if (b.x + r > rightBound) {
        b.x = Math.max(r, rightBound - r);
        b.vx = -Math.abs(b.vx) * 0.95;
      }

      if (b.y - r < 0) {
        b.y = r;
        b.vy = Math.abs(b.vy) * 0.95;
      } else if (b.y + r > height) {
        b.y = height - r;
        b.vy = -Math.abs(b.vy) * 0.95;
      }
    }

    for (let i = 0; i < len; i++) {
      const b1 = balls[i];
      for (let j = i + 1; j < len; j++) {
        const b2 = balls[j];
        const dx = b2.x - b1.x;
        const dy = b2.y - b1.y;
        const minDist = b1.radius + b2.radius + 4;
        const distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist) {
          let dist = Math.sqrt(distSq);
          let nx, ny;

          if (dist < 0.01) {
            nx = 1;
            ny = 0;
            dist = 0.01;
          } else {
            nx = dx / dist;
            ny = dy / dist;
          }

          const overlap = (minDist - dist) * 0.5;
          b1.x -= nx * overlap;
          b1.y -= ny * overlap;
          b2.x += nx * overlap;
          b2.y += ny * overlap;

          const dvx = b1.vx - b2.vx;
          const dvy = b1.vy - b2.vy;
          const dot = dvx * nx + dvy * ny;

          if (dot > 0) {
            const impulse = dot * 0.92;
            b1.vx -= impulse * nx;
            b1.vy -= impulse * ny;
            b2.vx += impulse * nx;
            b2.vy += impulse * ny;
          }
        }
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 3.5 * step;
      rp.alpha -= 0.025 * step;
      if (rp.alpha <= 0) this.ripples.splice(i, 1);
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.ripples.length > 0) {
      ctx.lineWidth = 3;
      for (let i = 0; i < this.ripples.length; i++) {
        const rp = this.ripples[i];
        ctx.globalAlpha = Math.max(0, rp.alpha);
        ctx.strokeStyle = rp.color;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const invBaseR = 1 / this.BASE_RADIUS;
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      const sp = b.sprite;
      if (!sp) continue;

      const drawScale = b.radius * b.scale * invBaseR;
      const drawW = sp.w * drawScale;
      const drawH = sp.h * drawScale;
      const drawX = b.x - sp.cx * drawScale;
      const drawY = b.y - sp.cy * drawScale;

      ctx.drawImage(sp.canvas, drawX, drawY, drawW, drawH);
    }
  }
};
