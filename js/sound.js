window.SoundEngine = (function () {
  let ctx = null;
  let muted = false;
  let lastJoinSoundAt = 0;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume();
    }
  }

  function playTone(
    freq,
    duration,
    type = "sine",
    volume = 0.15,
    slideTo = null,
  ) {
    if (muted) return;
    ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(
        slideTo,
        ctx.currentTime + duration,
      );
    }

    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  return {
    init: ensureContext,
    isMuted: () => muted,
    toggleMute: () => {
      muted = !muted;
      return muted;
    },
    // Tiếng bóng rơi khi có người mới quét QR
    playJoin: () => {
      const now = performance.now();
      if (now - lastJoinSoundAt < 100) return; // Tối đa 10 tiếng/giây
      lastJoinSoundAt = now;
      playTone(520, 0.12, "sine", 0.12, 880);
    },
    // Tiếng "tạch" đặc trưng khi từng thẻ đi qua vạch vàng CS2
    playTick: () => {
      playTone(1100, 0.035, "triangle", 0.14, 320);
    },
    // Tiếng chúc mừng khi mở trúng giải
    playWin: (tierIndex) => {
      const notes =
        tierIndex === 2
          ? [523.25, 659.25, 783.99, 1046.5, 1318.5] // Giải Nhất hoành tráng hơn
          : [440, 554.37, 659.25, 880];
      notes.forEach((n, idx) => {
        setTimeout(() => playTone(n, 0.35, "triangle", 0.16), idx * 95);
      });
    },
    // Tiếng cảnh báo nhẹ khi trúng người trong Whitelist
    playWhitelistAlert: () => {
      playTone(660, 0.15, "sine", 0.16);
      setTimeout(() => playTone(880, 0.25, "sine", 0.16), 160);
    },
  };
})();
