(function () {
  const cfg = window.APP_CONFIG;
  const i18n = window.I18N;
  const isCheckinMode =
    new URLSearchParams(window.location.search).get("mode") === "checkin";

  // ==================== TRẠNG THÁI CHUNG ====================
  let db = null;
  let useFirebase = false;
  const localChannel =
    "BroadcastChannel" in window
      ? new BroadcastChannel("lucky_draw_sync")
      : null;

  const state = {
    participants: [], // Toàn bộ người đã quét QR
    excludedIds: new Set(), // Đã trúng giải HOẶC đã nhường giải -> lọc khỏi pool
    winners: { third: [], second: [], first: [] },
    whitelist: [...cfg.defaultWhitelist],
    currentPrizeIndex: 0, // 0: Giải 3, 1: Giải 2, 2: Giải 1
    isSpinning: false,
    checkinOpen: true,
  };

  let physics = null;

  function getPrizeName(prize) {
    return typeof prize.name === "object"
      ? prize.name[i18n.getLang()] || prize.name.vi
      : prize.name;
  }

  // ==================== KHỞI TẠO KẾT NỐI FIREBASE ====================
  function initBackend() {
    const fc = cfg.firebaseConfig;
    if (
      fc &&
      fc.apiKey &&
      fc.apiKey !== "YOUR_API_KEY" &&
      typeof firebase !== "undefined"
    ) {
      try {
        if (!firebase.apps.length) firebase.initializeApp(fc);
        db = firebase.database();
        useFirebase = true;
      } catch (err) {
        console.error("Firebase init failed, switching to Demo mode:", err);
      }
    }
  }

  function roomRef(path = "") {
    return db.ref(`rooms/${cfg.roomId}${path ? "/" + path : ""}`);
  }

  // ==================== TIỆN ÍCH CHUNG ====================
  function randomInt(max) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % max;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeName(name) {
    return (name || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function isWhitelisted(participant) {
    const target = normalizeName(participant.name);
    return state.whitelist.some((w) => normalizeName(w) === target);
  }

  function getEligibleParticipants() {
    return state.participants.filter((p) => !state.excludedIds.has(p.id));
  }

  function bindLanguageSwitchers() {
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        i18n.setLang(btn.dataset.lang);
      });
    });
  }

  // =========================================================================
  // PHẦN A: LOGIC TRANG CHECK-IN (MỞ TRÊN WECHAT ĐIỆN THOẠI)
  // =========================================================================
  function initCheckinPage() {
    document.getElementById("checkin-app").classList.remove("hidden");

    const previewImg = document.getElementById("avatar-preview");
    const fileInput = document.getElementById("avatar-file");
    const presetContainer = document.getElementById("preset-avatars");
    const form = document.getElementById("checkin-form");
    const closedMsg = document.getElementById("checkin-closed-msg");
    const successBox = document.getElementById("checkin-success");
    const successText = document.getElementById("checkin-success-text");
    const loadingBox = document.getElementById("wechat-loading-box");
    const noticeBox = document.getElementById("wechat-notice-box");

    const DEVICE_ID_KEY = "lucky_draw_device_id";
    const CHECKIN_RECORD_KEY = `lucky_draw_checked_${cfg.roomId}`;
    const urlParams = new URLSearchParams(window.location.search);
    const wechatCode = urlParams.get("code");

    // Tạo và lưu cố định 1 mã thiết bị duy nhất cho máy này
    function getDeviceId() {
      let id = localStorage.getItem(DEVICE_ID_KEY);
      if (!id) {
        id = "dev_" + Date.now() + "_" + randomInt(999999);
        localStorage.setItem(DEVICE_ID_KEY, id);
      }
      return id;
    }

    function showAlreadyCheckedIn(record, isRevisit) {
      form.classList.add("hidden");
      closedMsg.classList.add("hidden");
      if (loadingBox) loadingBox.classList.add("hidden");
      if (noticeBox) noticeBox.classList.add("hidden");
      successBox.classList.remove("hidden");

      document.getElementById("success-avatar").src = record.avatar;
      document.getElementById("success-name").textContent = record.name;

      const msgKey = isRevisit ? "checkin_already_done" : "checkin_success_msg";
      if (successText) {
        successText.dataset.i18n = msgKey;
        successText.textContent = i18n.t(msgKey);
      }
    }

    function showNotice(i18nKey) {
      if (!noticeBox) return;
      noticeBox.dataset.i18n = i18nKey;
      noticeBox.textContent = i18n.t(i18nKey);
      noticeBox.classList.remove("hidden");
    }

    // Kiểm tra xem thiết bị này đã check-in ở phòng hiện tại chưa
    async function checkPreviousSubmission() {
      const raw = localStorage.getItem(CHECKIN_RECORD_KEY);
      if (!raw) return false;

      let saved = null;
      try {
        saved = JSON.parse(raw);
      } catch {
        localStorage.removeItem(CHECKIN_RECORD_KEY);
        return false;
      }

      if (useFirebase) {
        // Nếu Host đã Reset sự kiện trên Firebase -> tự mở khóa cho thiết bị quét lại
        const snap = await roomRef(`participants/${saved.id}`).once("value");
        if (snap.exists()) {
          showAlreadyCheckedIn(snap.val(), true);
          return true;
        } else {
          localStorage.removeItem(CHECKIN_RECORD_KEY);
          return false;
        }
      } else {
        const list = JSON.parse(
          localStorage.getItem("demo_participants") || "[]",
        );
        const found = list.find((p) => p.id === saved.id);
        if (found) {
          showAlreadyCheckedIn(found, true);
          return true;
        } else {
          localStorage.removeItem(CHECKIN_RECORD_KEY);
          return false;
        }
      }
    }

    // Khởi tạo avatar mặc định và danh sách chọn nhanh (dự phòng khi nhập tay)
    let selectedAvatar = cfg.presetAvatars[randomInt(cfg.presetAvatars.length)];
    previewImg.src = selectedAvatar;

    cfg.presetAvatars.forEach((url) => {
      const img = document.createElement("img");
      img.src = url;
      img.className = "preset-item" + (url === selectedAvatar ? " active" : "");
      img.onclick = () => {
        selectedAvatar = url;
        previewImg.src = url;
        document
          .querySelectorAll(".preset-item")
          .forEach((el) => el.classList.remove("active"));
        img.classList.add("active");
      };
      presetContainer.appendChild(img);
    });

    // Nén ảnh chụp/tải từ điện thoại xuống 128x128 JPEG (~6KB)
    fileInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const size = 128;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          selectedAvatar = canvas.toDataURL("image/jpeg", 0.72);
          previewImg.src = selectedAvatar;
          document
            .querySelectorAll(".preset-item")
            .forEach((el) => el.classList.remove("active"));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    function applyCheckinStatus(isOpen) {
      if (!successBox.classList.contains("hidden")) return;
      if (!isOpen) {
        closedMsg.classList.remove("hidden");
        form.classList.add("hidden");
      } else {
        closedMsg.classList.add("hidden");
        form.classList.remove("hidden");
      }
    }

    function listenRoomStatus() {
      if (useFirebase) {
        roomRef("status").on("value", (snap) => {
          applyCheckinStatus(snap.val() !== "closed");
        });
      } else if (localChannel) {
        localChannel.onmessage = (e) => {
          if (e.data.type === "STATUS") applyCheckinStatus(e.data.open);
        };
      }
    }

    // Xử lý lấy Avatar & Tên thật từ WeChat thông qua Cloudflare Worker
    async function handleWeChatOAuth(code) {
      form.classList.add("hidden");
      if (loadingBox) loadingBox.classList.remove("hidden");

      // Xóa tham số code trên thanh địa chỉ để tránh lỗi nếu user tải lại trang
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname + "?mode=checkin",
      );

      try {
        if (useFirebase) {
          const statusSnap = await roomRef("status").once("value");
          if (statusSnap.val() === "closed") {
            if (loadingBox) loadingBox.classList.add("hidden");
            closedMsg.classList.remove("hidden");
            return true;
          }
        }

        const res = await fetch(
          `${cfg.wechat.workerUrl}?code=${encodeURIComponent(code)}`,
        );
        const data = await res.json();

        if (!data.ok || !data.openid) {
          throw new Error(
            `${data.errcode || ""} ${data.error || "OAuth failed"}`.trim(),
          );
        }

        // Nếu WeChat trả về chế độ trang tạm (Snapshot - avatar xám), hiện thông báo & mở form nhập tay dự phòng
        if (data.isSnapshot) {
          if (loadingBox) loadingBox.classList.add("hidden");
          showNotice("wechat_snapshot_tip");
          form.classList.remove("hidden");
          listenRoomStatus();
          return true;
        }

        const participant = {
          id: data.openid, // Khóa cứng theo WeChat OpenID -> 1 nick WeChat chỉ quét được 1 lần
          name: data.nickname,
          avatar: data.avatar || selectedAvatar,
          joinedAt: Date.now(),
        };

        if (useFirebase) {
          const existing = await roomRef(`participants/${data.openid}`).once(
            "value",
          );
          if (existing.exists()) {
            localStorage.setItem(
              CHECKIN_RECORD_KEY,
              JSON.stringify(existing.val()),
            );
            showAlreadyCheckedIn(existing.val(), true);
            return true;
          }
          await roomRef(`participants/${data.openid}`).set(participant);
        } else {
          const saved = JSON.parse(
            localStorage.getItem("demo_participants") || "[]",
          );
          const existing = saved.find((p) => p.id === data.openid);
          if (existing) {
            localStorage.setItem(CHECKIN_RECORD_KEY, JSON.stringify(existing));
            showAlreadyCheckedIn(existing, true);
            return true;
          }
          saved.push(participant);
          localStorage.setItem("demo_participants", JSON.stringify(saved));
          if (localChannel)
            localChannel.postMessage({ type: "JOIN", participant });
        }

        localStorage.setItem(CHECKIN_RECORD_KEY, JSON.stringify(participant));
        showAlreadyCheckedIn(participant, false);
        return true;
      } catch (err) {
        console.error("WeChat OAuth Error:", err);
        if (loadingBox) loadingBox.classList.add("hidden");
        const errDetail = `${i18n.t("wechat_error")} [${err.message}]`;
        if (noticeBox) {
          noticeBox.textContent = errDetail;
          noticeBox.classList.remove("hidden");
        } else {
          alert(errDetail);
        }
        form.classList.remove("hidden");
        listenRoomStatus();
        return false;
      }
    }

    // Luồng khởi chạy trang Check-in
    (async function bootCheckin() {
      // Kiểm tra xem thiết bị này đã check-in rồi chưa (tiết kiệm lượt gọi Worker & giữ màn hình đã check-in)
      const alreadyDone = await checkPreviousSubmission();
      if (alreadyDone) {
        if (wechatCode) {
          window.history.replaceState(
            {},
            document.title,
            window.location.pathname + "?mode=checkin",
          );
        }
        return;
      }

      if (wechatCode && cfg.wechat && cfg.wechat.enabled) {
        await handleWeChatOAuth(wechatCode);
        return;
      }

      listenRoomStatus();
    })();

    // Gửi thông tin Check-in thủ công (dùng khi tắt WeChat OAuth hoặc khi dự phòng)
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("input-name").value.trim();
      if (!name) return;

      const btn = document.getElementById("btn-submit-checkin");
      btn.disabled = true;
      btn.textContent = i18n.t("btn_joining");

      const deviceId = getDeviceId();
      const participant = {
        id: deviceId,
        name,
        avatar: selectedAvatar,
        joinedAt: Date.now(),
      };

      try {
        if (useFirebase) {
          const existing = await roomRef(`participants/${deviceId}`).once(
            "value",
          );
          if (existing.exists()) {
            localStorage.setItem(
              CHECKIN_RECORD_KEY,
              JSON.stringify(existing.val()),
            );
            showAlreadyCheckedIn(existing.val(), true);
            return;
          }
          await roomRef(`participants/${deviceId}`).set(participant);
        } else {
          const saved = JSON.parse(
            localStorage.getItem("demo_participants") || "[]",
          );
          const existing = saved.find((p) => p.id === deviceId);
          if (existing) {
            localStorage.setItem(CHECKIN_RECORD_KEY, JSON.stringify(existing));
            showAlreadyCheckedIn(existing, true);
            return;
          }
          saved.push(participant);
          localStorage.setItem("demo_participants", JSON.stringify(saved));
          if (localChannel)
            localChannel.postMessage({ type: "JOIN", participant });
        }

        localStorage.setItem(CHECKIN_RECORD_KEY, JSON.stringify(participant));
        showAlreadyCheckedIn(participant, false);
      } catch (err) {
        alert(i18n.t("alert_submit_error") + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = i18n.t("btn_join");
      }
    });
  }

  // =========================================================================
  // PHẦN B: LOGIC MÀN HÌNH CHÍNH (HOST)
  // =========================================================================
  function updateConnectionBadge() {
    const statusBadge = document.getElementById("connection-status");
    if (useFirebase) {
      statusBadge.textContent = i18n.t("badge_live");
      statusBadge.classList.add("online");
    } else {
      statusBadge.textContent = i18n.t("badge_demo");
      statusBadge.classList.remove("online");
    }
  }

  function initHostPage() {
    document.getElementById("host-app").classList.remove("hidden");
    updateConnectionBadge();

    // 1. Tạo mã QR (tự động đi qua cổng WeChat OAuth nếu đã bật cfg.wechat.enabled)
    const checkinUrl =
      window.location.origin + window.location.pathname + "?mode=checkin";
    document.getElementById("direct-checkin-link").href = checkinUrl;

    const wxAppId = cfg.wechat && (cfg.wechat.appId || cfg.wechat.appID);
    let qrTargetUrl = checkinUrl;

    if (
      cfg.wechat &&
      cfg.wechat.enabled &&
      wxAppId &&
      wxAppId !== "DAN_APPID_SANDBOX_VAO_DAY"
    ) {
      const redirectUri = encodeURIComponent(checkinUrl);
      qrTargetUrl =
        `https://open.weixin.qq.com/connect/oauth2/authorize` +
        `?appid=${wxAppId.trim()}` +
        `&redirect_uri=${redirectUri}` +
        `&response_type=code` +
        `&scope=snsapi_userinfo` +
        `&state=checkin#wechat_redirect`;
    }

    console.log("QR URL:", qrTargetUrl);

    new QRCode(document.getElementById("qrcode-box"), {
      text: qrTargetUrl,
      width: 210,
      height: 210,
      colorDark: "#0b0f19",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.L,
    });

    // 2. Khởi chạy Canvas bóng vật lý
    physics = new BallPhysics(document.getElementById("physics-canvas"));
    physics.start();

    // 3. Đồng bộ dữ liệu người tham gia Realtime
    if (useFirebase) {
      roomRef("status").set("open");
      roomRef("participants").on("child_added", (snap) => {
        const p = snap.val();
        if (p && p.id) addParticipantToHost(p, true);
      });
    } else {
      const saved = JSON.parse(
        localStorage.getItem("demo_participants") || "[]",
      );
      saved.forEach((p) => addParticipantToHost(p, false));
      if (localChannel) {
        localChannel.onmessage = (e) => {
          if (e.data.type === "JOIN")
            addParticipantToHost(e.data.participant, true);
        };
      }
    }

    bindHostEvents();
    updateStatsUI();
    updatePrizeStageUI();

    i18n.onChange(() => {
      updateConnectionBadge();
      updatePrizeStageUI();
      if (
        !document.getElementById("modal-settings").classList.contains("hidden")
      ) {
        renderSettingsModal();
      }
    });
  }

  function addParticipantToHost(p, withSound) {
    if (state.participants.some((item) => item.id === p.id)) return;
    state.participants.push(p);
    physics.addParticipant(p, withSound);
    if (withSound) SoundEngine.playJoin();
    updateStatsUI();
  }

  function updateStatsUI() {
    document.getElementById("participant-count").textContent =
      state.participants.length;
    document.getElementById("eligible-count").textContent =
      getEligibleParticipants().length;
  }

  // ==================== CÁC SỰ KIỆN NÚT BẤM HOST ====================
  function bindHostEvents() {
    document.getElementById("btn-sound").addEventListener("click", (e) => {
      const muted = SoundEngine.toggleMute();
      e.target.textContent = muted ? "🔇" : "🔊";
    });

    // Nút thêm 20 người mẫu song ngữ Việt - Trung để Test
    document.getElementById("btn-add-demo").addEventListener("click", () => {
      SoundEngine.init();
      const sampleNames = [
        "Nguyễn Văn Sếp",
        "王总监",
        "Lê Minh Anh",
        "张伟",
        "Phạm Hoàng Nam",
        "李娜",
        "Hoàng Thùy Linh",
        "陈强",
        "Vũ Quốc Bảo",
        "刘洋",
        "Đặng Ngọc Hân",
        "周杰",
        "Bùi Đức Mạnh",
        "吴敏",
        "Đỗ Gia Huy",
        "林峰",
        "Ngô Thanh Thảo",
        "赵丽",
        "Dương Khánh Vy",
        "孙浩",
      ];
      const baseIndex = state.participants.length;
      sampleNames.forEach((name, idx) => {
        setTimeout(() => {
          const finalName =
            baseIndex > 0 ? `${name} ${baseIndex + idx + 1}` : name;
          const p = {
            id: "demo_" + Date.now() + "_" + idx + "_" + randomInt(9999),
            name: finalName,
            avatar:
              cfg.presetAvatars[(baseIndex + idx) % cfg.presetAvatars.length],
          };
          addParticipantToHost(p, true);
        }, idx * 120);
      });
    });

    document
      .getElementById("btn-stop-checkin")
      .addEventListener("click", () => {
        SoundEngine.init();
        if (state.participants.length < 1) {
          alert(i18n.t("alert_no_participants"));
          return;
        }
        setCheckinStatus(false);
        document.getElementById("stage-checkin").classList.add("hidden");
        document.getElementById("stage-lottery").classList.remove("hidden");
        physics.stop();
        updatePrizeStageUI();
      });

    document
      .getElementById("btn-back-checkin")
      .addEventListener("click", () => {
        if (state.isSpinning) return;
        document.getElementById("stage-lottery").classList.add("hidden");
        document.getElementById("stage-checkin").classList.remove("hidden");
        physics.resize();
        physics.start();
      });

    document.getElementById("btn-start-spin").addEventListener("click", () => {
      SoundEngine.init();
      runCurrentPrizeBatch();
    });

    document.getElementById("btn-next-prize").addEventListener("click", () => {
      if (state.currentPrizeIndex < cfg.prizes.length - 1) {
        state.currentPrizeIndex++;
        document.getElementById("cs2-strip").innerHTML =
          `<div class="cs2-placeholder" data-i18n="cs2_ready_next">${i18n.t("cs2_ready_next")}</div>`;
        document.getElementById("cs2-strip").style.transform =
          "translateX(0px)";
        updatePrizeStageUI();
      }
    });

    document
      .getElementById("btn-export-csv")
      .addEventListener("click", exportWinnersCSV);

    const settingsModal = document.getElementById("modal-settings");
    document.getElementById("btn-settings").addEventListener("click", () => {
      renderSettingsModal();
      settingsModal.classList.remove("hidden");
    });

    document
      .getElementById("btn-close-settings")
      .addEventListener("click", () => {
        settingsModal.classList.add("hidden");
      });

    document
      .getElementById("btn-save-settings")
      .addEventListener("click", () => {
        const raw = document.getElementById("whitelist-textarea").value;
        state.whitelist = raw
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        settingsModal.classList.add("hidden");
      });

    document
      .getElementById("btn-reopen-checkin")
      .addEventListener("click", () => {
        setCheckinStatus(true);
        alert(i18n.t("alert_reopened"));
      });

    document
      .getElementById("btn-reset-all")
      .addEventListener("click", async () => {
        if (!confirm(i18n.t("confirm_reset"))) return;
        if (useFirebase) {
          await roomRef().remove();
          await roomRef("status").set("open");
        } else {
          localStorage.removeItem("demo_participants");
        }
        window.location.reload();
      });
  }

  function setCheckinStatus(isOpen) {
    state.checkinOpen = isOpen;
    if (useFirebase) {
      roomRef("status").set(isOpen ? "open" : "closed");
    } else if (localChannel) {
      localChannel.postMessage({ type: "STATUS", open: isOpen });
    }
  }

  function renderSettingsModal() {
    const textarea = document.getElementById("whitelist-textarea");
    textarea.value = state.whitelist.join("\n");

    const chipContainer = document.getElementById("participant-wl-list");
    chipContainer.innerHTML = "";

    if (state.participants.length === 0) {
      chipContainer.innerHTML = `<span class="small-hint">${i18n.t("wl_empty_participants")}</span>`;
      return;
    }

    state.participants.forEach((p) => {
      const chip = document.createElement("span");
      const inWL = isWhitelisted(p);
      chip.className = "wl-chip" + (inWL ? " selected" : "");
      chip.textContent = (inWL ? "⭐ " : "") + p.name;
      chip.onclick = () => {
        const lines = textarea.value
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        const idx = lines.findIndex(
          (l) => normalizeName(l) === normalizeName(p.name),
        );
        if (idx >= 0) {
          lines.splice(idx, 1);
          chip.classList.remove("selected");
          chip.textContent = p.name;
        } else {
          lines.push(p.name);
          chip.classList.add("selected");
          chip.textContent = "⭐ " + p.name;
        }
        textarea.value = lines.join("\n");
      };
      chipContainer.appendChild(chip);
    });
  }

  // ==================== CẬP NHẬT GIAO DIỆN GIẢI THƯỞNG ====================
  function updatePrizeStageUI() {
    const prize = cfg.prizes[state.currentPrizeIndex];
    const prizeName = getPrizeName(prize);
    const currentCount = state.winners[prize.id].length;
    const remaining = prize.count - currentCount;

    document.getElementById("current-prize-title").textContent = prizeName;
    document.getElementById("current-prize-title").style.color = prize.color;
    document.getElementById("current-prize-progress").textContent = i18n.t(
      "progress_confirmed",
      { current: currentCount, total: prize.count },
    );

    document.querySelectorAll(".prize-stepper .step").forEach((el, idx) => {
      el.classList.remove("active", "done");
      if (idx < state.currentPrizeIndex) el.classList.add("done");
      else if (idx === state.currentPrizeIndex) {
        el.classList.add(remaining === 0 ? "done" : "active");
      }
    });

    const btnSpin = document.getElementById("btn-start-spin");
    const btnNext = document.getElementById("btn-next-prize");
    const btnExport = document.getElementById("btn-export-csv");

    if (remaining > 0) {
      btnSpin.classList.remove("hidden");
      btnSpin.disabled = state.isSpinning;
      btnSpin.textContent = state.isSpinning
        ? i18n.t("btn_spin_running", { prize: prizeName })
        : i18n.t("btn_spin_idle", { prize: prizeName, count: remaining });
      btnNext.classList.add("hidden");
    } else {
      btnSpin.classList.add("hidden");
      if (state.currentPrizeIndex < cfg.prizes.length - 1) {
        const nextPrize = cfg.prizes[state.currentPrizeIndex + 1];
        btnNext.textContent = i18n.t("btn_next_prize", {
          prize: getPrizeName(nextPrize),
          count: nextPrize.count,
        });
        btnNext.classList.remove("hidden");
      } else {
        btnNext.classList.add("hidden");
        btnExport.classList.remove("hidden");
      }
    }

    renderWinnersBoard();
  }

  function renderWinnersBoard() {
    cfg.prizes.forEach((prize) => {
      const list = state.winners[prize.id];
      document.getElementById(`count-${prize.id}`).textContent =
        `(${list.length}/${prize.count})`;
      const container = document.getElementById(`winners-${prize.id}`);
      container.innerHTML = "";
      list.forEach((w, idx) => {
        const safeName = escapeHtml(w.name);
        const item = document.createElement("div");
        item.className = "winner-item";
        item.innerHTML = `
          <img src="${w.avatar}" alt="${safeName}" />
          <div class="w-info">
            <div class="w-name">${safeName}</div>
            <div class="w-slot">${i18n.t("winner_slot", { slot: idx + 1 })}</div>
          </div>
        `;
        container.appendChild(item);
      });
    });
  }

  // ==================== LOGIC QUAY CS2 LIÊN TỤC & WHITELIST ====================
  async function runCurrentPrizeBatch() {
    if (state.isSpinning) return;
    const prize = cfg.prizes[state.currentPrizeIndex];

    state.isSpinning = true;
    document.getElementById("btn-back-checkin").disabled = true;
    updatePrizeStageUI();

    while (state.winners[prize.id].length < prize.count) {
      const pool = getEligibleParticipants();
      if (pool.length === 0) {
        alert(i18n.t("alert_no_eligible"));
        break;
      }

      const slotNumber = state.winners[prize.id].length + 1;
      document.getElementById("current-prize-progress").textContent = i18n.t(
        "progress_spinning",
        { slot: slotNumber, total: prize.count },
      );

      const winner = await spinCS2Case(pool, prize);

      if (isWhitelisted(winner)) {
        SoundEngine.playWhitelistAlert();
        const decision = await askWhitelistDecision(winner, prize, slotNumber);

        if (decision.action === "accept") {
          confirmWinner(winner, prize);
          fireConfetti(state.currentPrizeIndex);
          await sleep(1000);
        } else {
          if (decision.excludeAfterSkip) {
            state.excludedIds.add(winner.id);
            updateStatsUI();
          }
          await sleep(450);
          continue;
        }
      } else {
        SoundEngine.playWin(state.currentPrizeIndex);
        confirmWinner(winner, prize);
        fireConfetti(state.currentPrizeIndex);
        await showAutoWinnerBanner(winner, prize, slotNumber, 2400);
      }
    }

    state.isSpinning = false;
    document.getElementById("btn-back-checkin").disabled = false;
    updatePrizeStageUI();
  }

  function confirmWinner(winner, prize) {
    state.excludedIds.add(winner.id);
    state.winners[prize.id].push(winner);
    updateStatsUI();
    renderWinnersBoard();
  }

  function spinCS2Case(pool, prize) {
    return new Promise((resolve) => {
      const viewport = document.getElementById("cs2-viewport");
      const strip = document.getElementById("cs2-strip");

      const CARD_WIDTH = 160;
      const CARD_GAP = 10;
      const STEP = CARD_WIDTH + CARD_GAP;
      const TOTAL_CARDS = 68;
      const WIN_INDEX = 54;

      const winner = pool[randomInt(pool.length)];

      strip.innerHTML = "";
      strip.style.transform = "translateX(0px)";

      for (let i = 0; i < TOTAL_CARDS; i++) {
        const person = i === WIN_INDEX ? winner : pool[randomInt(pool.length)];
        const safeName = escapeHtml(person.name);
        const card = document.createElement("div");
        card.className = `cs2-card ${prize.rarityClass}`;
        card.innerHTML = `
          <img src="${person.avatar}" alt="${safeName}" />
          <div class="card-name">${safeName}</div>
        `;
        strip.appendChild(card);
      }

      const viewportCenter = viewport.clientWidth / 2;
      const randomJitter = (Math.random() - 0.5) * (CARD_WIDTH * 0.68);
      const winCardCenter = WIN_INDEX * STEP + CARD_WIDTH / 2 + randomJitter;
      const targetTranslateX = -(winCardCenter - viewportCenter);

      const duration = 5400;
      const startTime = performance.now();
      let lastTickIndex = -1;

      function animate(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);

        const ease = 1 - Math.pow(1 - progress, 4.4);
        const currentX = targetTranslateX * ease;
        strip.style.transform = `translate3d(${currentX}px, 0, 0)`;

        const currentCardIdx = Math.floor((viewportCenter - currentX) / STEP);
        if (currentCardIdx !== lastTickIndex && currentCardIdx >= 0) {
          lastTickIndex = currentCardIdx;
          SoundEngine.playTick();
        }

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          setTimeout(() => resolve(winner), 350);
        }
      }

      requestAnimationFrame(animate);
    });
  }

  // ==================== MODAL CÔNG BỐ & XỬ LÝ WHITELIST ====================
  function showAutoWinnerBanner(winner, prize, slotNumber, durationMs) {
    return new Promise((resolve) => {
      const modal = document.getElementById("modal-winner");
      document.getElementById("modal-winner-badge").textContent = i18n.t(
        "modal_badge_win",
        { prize: getPrizeName(prize), slot: slotNumber },
      );
      document.getElementById("modal-winner-avatar").src = winner.avatar;
      document.getElementById("modal-winner-name").textContent = winner.name;
      document.getElementById("modal-winner-prize").textContent =
        i18n.t("modal_win_sub");
      document.getElementById("whitelist-controls").classList.add("hidden");

      modal.classList.remove("hidden");
      setTimeout(() => {
        modal.classList.add("hidden");
        resolve();
      }, durationMs);
    });
  }

  function askWhitelistDecision(winner, prize, slotNumber) {
    return new Promise((resolve) => {
      const modal = document.getElementById("modal-winner");
      const wlBox = document.getElementById("whitelist-controls");

      document.getElementById("modal-winner-badge").textContent = i18n.t(
        "modal_badge_wl",
        { prize: getPrizeName(prize), slot: slotNumber },
      );
      document.getElementById("modal-winner-avatar").src = winner.avatar;
      document.getElementById("modal-winner-name").textContent = winner.name;
      document.getElementById("modal-winner-prize").textContent =
        i18n.t("modal_wl_sub");
      wlBox.classList.remove("hidden");
      modal.classList.remove("hidden");

      const btnAccept = document.getElementById("btn-wl-accept");
      const btnSkip = document.getElementById("btn-wl-skip");
      const chkExclude = document.getElementById("wl-exclude-after-skip");

      function cleanup(result) {
        btnAccept.onclick = null;
        btnSkip.onclick = null;
        modal.classList.add("hidden");
        resolve(result);
      }

      btnAccept.onclick = () => cleanup({ action: "accept" });
      btnSkip.onclick = () =>
        cleanup({ action: "skip", excludeAfterSkip: chkExclude.checked });
    });
  }

  function fireConfetti(tierIndex) {
    if (typeof confetti !== "function") return;
    const count = tierIndex === 2 ? 180 : 90;
    confetti({ particleCount: count, spread: 80, origin: { y: 0.6 } });
  }

  function exportWinnersCSV() {
    let csv = "\uFEFF" + i18n.t("csv_header") + "\n";
    cfg.prizes.forEach((prize) => {
      const prizeName = getPrizeName(prize);
      state.winners[prize.id].forEach((w, idx) => {
        csv += `"${prizeName}",${idx + 1},"${w.name.replace(/"/g, '""')}"\n`;
      });
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `winners-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  }

  // ==================== CHẠY ỨNG DỤNG ====================
  initBackend();
  bindLanguageSwitchers();
  i18n.applyDOM();

  if (isCheckinMode) {
    initCheckinPage();
  } else {
    initHostPage();
  }
})();
