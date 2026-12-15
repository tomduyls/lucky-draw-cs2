window.BallPhysics = class BallPhysics {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.balls = [];
    this.ripples = [];
    this.rafId = null;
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

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Tự động thu nhỏ nhẹ bán kính nếu số người quá đông để không tràn màn hình
  getTargetRadius() {
    const count = this.balls.length;
    if (count < 25) return 44;
    if (count < 60) return 36;
    if (count < 120) return 29;
    return 24;
  }

  addParticipant(participant, animateDrop = true) {
    if (this.balls.some((b) => b.id === participant.id)) return;

    const r = this.getTargetRadius();
    // Tránh sinh bóng đè lên bảng QR bên phải trên màn hình rộng
    const safeMaxX = this.width > 960 ? this.width - 360 : this.width - r;
    const spawnX = Math.max(
      r + 10,
      Math.random() * Math.max(200, safeMaxX - r),
    );
    const spawnY = animateDrop
      ? r + 15
      : Math.random() * (this.height - r * 2) + r;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = participant.avatar;

    const color = this.palette[this.balls.length % this.palette.length];

    this.balls.push({
      id: participant.id,
      name: participant.name,
      img,
      x: spawnX,
      y: spawnY,
      vx: (Math.random() - 0.5) * 4.5,
      vy: animateDrop ? Math.random() * 3 + 2.5 : (Math.random() - 0.5) * 3.5,
      radius: r,
      color,
      scale: animateDrop ? 0.1 : 1,
    });

    if (animateDrop) {
      this.ripples.push({ x: spawnX, y: spawnY, r: r, alpha: 0.9, color });
    }

    // Cập nhật lại bán kính mục tiêu cho các bóng cũ
    const targetR = this.getTargetRadius();
    this.balls.forEach((b) => (b.targetRadius = targetR));
  }

  clear() {
    this.balls = [];
    this.ripples = [];
  }

  start() {
    if (this.rafId) return;
    const loop = () => {
      this.update();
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

  update() {
    const balls = this.balls;
    const rightBound = this.width > 960 ? this.width - 340 : this.width;

    // 1. Di chuyển & va chạm tường
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.scale < 1) b.scale = Math.min(1, b.scale + 0.08);
      if (b.targetRadius && Math.abs(b.radius - b.targetRadius) > 0.2) {
        b.radius += (b.targetRadius - b.radius) * 0.08;
      }

      b.x += b.vx;
      b.y += b.vy;

      // Duy trì vận tốc nhẹ để bóng luôn chuyển động sống động, không đứng im
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 4.2) {
        b.vx *= 0.985;
        b.vy *= 0.985;
      } else if (speed < 0.8) {
        b.vx += (Math.random() - 0.5) * 0.4;
        b.vy += (Math.random() - 0.5) * 0.4;
      }

      // Nảy tường
      if (b.x - b.radius < 0) {
        b.x = b.radius;
        b.vx = Math.abs(b.vx) * 0.95;
      } else if (b.x + b.radius > rightBound) {
        b.x = Math.max(b.radius, rightBound - b.radius);
        b.vx = -Math.abs(b.vx) * 0.95;
      }

      if (b.y - b.radius < 0) {
        b.y = b.radius;
        b.vy = Math.abs(b.vy) * 0.95;
      } else if (b.y + b.radius > this.height) {
        b.y = this.height - b.radius;
        b.vy = -Math.abs(b.vy) * 0.95;
      }
    }

    // 2. Va chạm đàn hồi giữa các quả bóng với nhau
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const b1 = balls[i];
        const b2 = balls[j];
        const dx = b2.x - b1.x;
        const dy = b2.y - b1.y;
        const dist = Math.hypot(dx, dy);
        const minDist = b1.radius + b2.radius + 4;

        if (dist < minDist && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) / 2;

          // Tách bóng ra khỏi nhau
          b1.x -= nx * overlap;
          b1.y -= ny * overlap;
          b2.x += nx * overlap;
          b2.y += ny * overlap;

          // Trao đổi xung lượng đàn hồi
          const dvx = b1.vx - b2.vx;
          const dvy = b1.vy - b2.vy;
          const dot = dvx * nx + dvy * ny;
          if (dot > 0) {
            const restitution = 0.92;
            const impulse = dot * restitution;
            b1.vx -= impulse * nx;
            b1.vy -= impulse * ny;
            b2.vx += impulse * nx;
            b2.vy += impulse * ny;
          }
        }
      }
    }

    // 3. Cập nhật hiệu ứng sóng tỏa khi người mới vào
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 3.5;
      rp.alpha -= 0.025;
      if (rp.alpha <= 0) this.ripples.splice(i, 1);
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Vẽ sóng tỏa
    this.ripples.forEach((rp) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    });

    // Vẽ từng quả bóng
    this.balls.forEach((b) => {
      const r = b.radius * b.scale;
      ctx.save();

      // Đổ bóng neon nhẹ
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 14;

      // Vòng tròn nền & cắt ảnh avatar
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#1e293b";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = b.color;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Clip vẽ avatar
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, b.y, r - 2, 0, Math.PI * 2);
      ctx.clip();
      if (b.img.complete && b.img.naturalWidth > 0) {
        ctx.drawImage(b.img, b.x - r, b.y - r, r * 2, r * 2);
      }
      ctx.restore();

      // Vẽ thẻ tên bên dưới quả bóng
      const label = b.name.length > 14 ? b.name.slice(0, 13) + "…" : b.name;
      ctx.font = "600 12px 'Segoe UI', sans-serif";
      const textWidth = ctx.measureText(label).width;
      const pillW = textWidth + 14;
      const pillH = 20;
      const pillX = b.x - pillW / 2;
      const pillY = b.y + r - 12;

      ctx.fillStyle = "rgba(11, 15, 25, 0.85)";
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 10);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, b.x, pillY + pillH / 2);

      ctx.restore();
    });
  }
};
