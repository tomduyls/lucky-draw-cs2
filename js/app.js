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
    participants: [],
    excludedIds: new Set(), // Người đã trúng HOẶC vắng mặt/nhường giải -> không quay trúng lại
    winners: { third: [], second: [], first: [] },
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

  function getEligibleParticipants() {
    return state.participants.filter((p) => !state.excludedIds.has(p.id));
  }

  function findNextUnfinishedPrizeIndex(fromIndex) {
    for (let i = fromIndex + 1; i < cfg.prizes.length; i++) {
      const p = cfg.prizes[i];
      if (state.winners[p.id].length < p.count) return i;
    }
    for (let i = 0; i < fromIndex; i++) {
      const p = cfg.prizes[i];
      if (state.winners[p.id].length < p.count) return i;
    }
    return -1;
  }

  function bindLanguageSwitchers() {
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        i18n.setLang(btn.dataset.lang);
      });
    });
  }

  // =========================================================================
  // PHẦN A: LOGIC TRANG CHECK-IN (WECHAT OAUTH + KHÓA 1 LẦN/TÀI KHOẢN & THIẾT BỊ)
  // =========================================================================
  function getOrCreateDeviceId() {
    const DEVICE_KEY = "lucky_draw_device_id";
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = "dev_" + Date.now() + "_" + randomInt(1000000);
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  }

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

    const CHECKIN_RECORD_KEY = `lucky_draw_checked_${cfg.roomId}`;
    const deviceId = getOrCreateDeviceId();
    const urlParams = new URLSearchParams(window.location.search);
    const wechatCode = urlParams.get("code");

    let hasCheckedIn = false;
    let isRoomOpen = true;
    let selectedAvatar = cfg.presetAvatars[randomInt(cfg.presetAvatars.length)];
    previewImg.src = selectedAvatar;

    function showAlreadyCheckedIn(record, isRevisit) {
      hasCheckedIn = true;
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

    function applyCheckinStatus(isOpen) {
      isRoomOpen = isOpen;
      if (hasCheckedIn) return;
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

    // Kiểm tra thiết bị đã check-in ở phòng hiện tại chưa (đối chiếu Firebase để tự mở nếu Host Reset)
    async function checkPreviousSubmission() {
      let saved = null;
      const raw = localStorage.getItem(CHECKIN_RECORD_KEY);
      if (raw) {
        try {
          saved = JSON.parse(raw);
        } catch (_) {
          localStorage.removeItem(CHECKIN_RECORD_KEY);
        }
      }

      // Ẩn tạm form để tránh nháy màn hình nếu localStorage đã có bản ghi
      if (saved && saved.id) {
        form.classList.add("hidden");
      }

      const checkId = (saved && saved.id) || deviceId;

      if (useFirebase) {
        try {
          const snap = await roomRef(`participants/${checkId}`).once("value");
          if (snap.exists()) {
            const data = snap.val();
            localStorage.setItem(CHECKIN_RECORD_KEY, JSON.stringify(data));
            showAlreadyCheckedIn(data, true);
            return true;
          } else if (saved) {
            localStorage.removeItem(CHECKIN_RECORD_KEY);
            hasCheckedIn = false;
          }
        } catch (err) {
          console.error("Verify checkin error:", err);
        }
        return false;
      } else {
        const list = JSON.parse(
          localStorage.getItem("demo_participants") || "[]",
        );
        const found = list.find((p) => p.id === checkId);
        if (found) {
          localStorage.setItem(CHECKIN_RECORD_KEY, JSON.stringify(found));
          showAlreadyCheckedIn(found, true);
          return true;
        } else if (saved) {
          localStorage.removeItem(CHECKIN_RECORD_KEY);
          hasCheckedIn = false;
        }
        return false;
      }
    }

    // Hiển thị các avatar mặc định (dự phòng khi nhập tay)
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

    // Xử lý lấy Avatar & Tên thật từ WeChat thông qua Cloudflare Worker
    async function handleWeChatOAuth(code) {
      form.classList.add("hidden");
      if (loadingBox) loadingBox.classList.remove("hidden");

      // Xóa tham số code trên URL tránh lỗi nếu user tải lại trang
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

        // Nếu WeChat trả về trang tạm (Snapshot - avatar xám), hiện thông báo & mở form nhập tay dự phòng
        if (data.isSnapshot) {
          if (loadingBox) loadingBox.classList.add("hidden");
          showNotice("wechat_snapshot_tip");
          form.classList.remove("hidden");
          listenRoomStatus();
          return true;
        }

        const participant = {
          id: data.openid,
          name: data.nickname,
          avatar: normalizeAvatarUrl(data.avatar) || selectedAvatar,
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
          if (localChannel) {
            localChannel.postMessage({ type: "JOIN", participant });
          }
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

      form.classList.remove("hidden");
      listenRoomStatus();
    })();

    // Gửi thông tin Check-in thủ công (khóa 1 lần/thiết bị khi tắt OAuth hoặc dùng dự phòng)
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (hasCheckedIn || !isRoomOpen) return;

      const name = document.getElementById("input-name").value.trim();
      if (!name) return;

      const btn = document.getElementById("btn-submit-checkin");
      btn.disabled = true;
      btn.textContent = i18n.t("btn_joining");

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
          if (localChannel) {
            localChannel.postMessage({ type: "JOIN", participant });
          }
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

    // 1. Tạo mã QR (hỗ trợ cả chế độ 1 QR duy nhất qua Bot và chế độ 2 bước QR)
    const checkinUrl =
      window.location.origin + window.location.pathname + "?mode=checkin";
    document.getElementById("direct-checkin-link").href = checkinUrl;

    const wx = cfg.wechat || {};
    const wxAppId = wx.appId || wx.appID;
    const followQrUrl = (wx.followQrUrl || "").trim();
    const isSingleFollowMode = Boolean(wx.singleQrMode && followQrUrl);
    const isDualMode = Boolean(!wx.singleQrMode && followQrUrl);

    const qrStepsWrap = document.getElementById("qr-steps-wrap");
    const stepFollowEl = document.getElementById("qr-step-follow");
    const stepCheckinEl = document.getElementById("qr-step-checkin");
    const badgeStep1 = document.getElementById("qr-badge-step1");
    const badgeStep2 = document.getElementById("qr-badge-step2");
    const followQrImg = document.getElementById("follow-qr-img");
    const qrHintText = document.getElementById("qr-hint-text");

    if (followQrUrl && followQrImg) {
      followQrImg.referrerPolicy = "no-referrer";
      followQrImg.src = followQrUrl;
    }

    if (isSingleFollowMode) {
      // Chế độ 1 mã QR duy nhất (Quét Follow -> Bot gửi link Check-in)
      stepFollowEl.classList.remove("hidden");
      stepCheckinEl.classList.add("hidden");
      qrHintText.dataset.i18n = "qr_hint_single_follow";
      qrHintText.textContent = i18n.t("qr_hint_single_follow");
    } else {
      if (isDualMode) {
        // Chế độ 2 bước QR: Bước 1 Follow -> Bước 2 Check-in
        qrStepsWrap.classList.add("dual-mode");
        stepFollowEl.classList.remove("hidden");
        badgeStep1.classList.remove("hidden");
        badgeStep2.classList.remove("hidden");
        qrHintText.dataset.i18n = "qr_hint_dual";
        qrHintText.textContent = i18n.t("qr_hint_dual");
      }

      let qrTargetUrl = checkinUrl;
      if (wx.enabled && wxAppId && wxAppId !== "DAN_APPID_SANDBOX_VAO_DAY") {
        const redirectUri = encodeURIComponent(checkinUrl);
        qrTargetUrl =
          `https://open.weixin.qq.com/connect/oauth2/authorize` +
          `?appid=${wxAppId.trim()}` +
          `&redirect_uri=${redirectUri}` +
          `&response_type=code` +
          `&scope=snsapi_userinfo` +
          `&state=checkin#wechat_redirect`;
      }

      const qrSize = isDualMode ? 132 : 210;
      new QRCode(document.getElementById("qrcode-box"), {
        text: qrTargetUrl,
        width: qrSize,
        height: qrSize,
        colorDark: "#0b0f19",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.L,
      });
    }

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
          if (e.data.type === "JOIN") {
            addParticipantToHost(e.data.participant, true);
          }
        };
      }
    }

    bindHostEvents();
    updateStatsUI();
    updatePrizeStageUI();

    i18n.onChange(() => {
      updateConnectionBadge();
      updatePrizeStageUI();
    });
  }

  function addParticipantToHost(p, withSound) {
    if (state.participants.some((item) => item.id === p.id)) return;
    const normalized = {
      ...p,
      avatar: normalizeAvatarUrl(p.avatar) || cfg.presetAvatars[0],
    };
    state.participants.push(normalized);
    physics.addParticipant(normalized, withSound);
    if (withSound) SoundEngine.playJoin();
    updateStatsUI();
  }

  function updateStatsUI() {
    document.getElementById("participant-count").textContent =
      state.participants.length;
    document.getElementById("eligible-count").textContent =
      getEligibleParticipants().length;
  }

  function resetStripPlaceholder() {
    const strip = document.getElementById("cs2-strip");
    strip.innerHTML = `<div class="cs2-placeholder" data-i18n="cs2_ready_next">${i18n.t("cs2_ready_next")}</div>`;
    strip.style.transform = "translateX(0px)";
  }

  function switchToPrize(index) {
    if (state.isSpinning || index < 0 || index >= cfg.prizes.length) return;
    state.currentPrizeIndex = index;
    resetStripPlaceholder();
    updatePrizeStageUI();
  }

  // ==================== CÁC SỰ KIỆN NÚT BẤM HOST ====================
  function bindHostEvents() {
    document.getElementById("btn-sound").addEventListener("click", (e) => {
      const muted = SoundEngine.toggleMute();
      e.target.textContent = muted ? "🔇" : "🔊";
    });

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
        }, idx * 80);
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

    // Cho phép bấm trực tiếp vào thanh Giải Ba / Giải Nhì / Giải Nhất để chuyển qua lại khi cần
    document.querySelectorAll(".prize-stepper .step").forEach((el) => {
      el.addEventListener("click", () => {
        const idx = parseInt(el.dataset.step, 10);
        if (!isNaN(idx)) switchToPrize(idx);
      });
    });

    document.getElementById("btn-start-spin").addEventListener("click", () => {
      SoundEngine.init();
      runCurrentPrizeBatch();
    });

    document.getElementById("btn-next-prize").addEventListener("click", (e) => {
      const targetIdx = parseInt(e.currentTarget.dataset.targetIndex, 10);
      if (!isNaN(targetIdx)) switchToPrize(targetIdx);
    });

    document
      .getElementById("btn-export-csv")
      .addEventListener("click", exportWinnersCSV);

    const settingsModal = document.getElementById("modal-settings");
    document.getElementById("btn-settings").addEventListener("click", () => {
      settingsModal.classList.remove("hidden");
    });

    document
      .getElementById("btn-close-settings")
      .addEventListener("click", () => {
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

  // ==================== XÓA NGƯỜI TRÚNG SAU KHI QUAY & QUAY BÙ ====================
  function removeWinner(prizeId, winnerId) {
    if (state.isSpinning) return;
    const prizeIndex = cfg.prizes.findIndex((p) => p.id === prizeId);
    if (prizeIndex === -1) return;

    const prize = cfg.prizes[prizeIndex];
    const list = state.winners[prizeId];
    const targetIdx = list.findIndex((w) => w.id === winnerId);
    if (targetIdx === -1) return;

    const target = list[targetIdx];
    const ok = confirm(
      i18n.t("confirm_remove_winner", {
        name: target.name,
        prize: getPrizeName(prize),
      }),
    );
    if (!ok) return;

    // Xóa khỏi bảng trúng giải (vẫn giữ trong excludedIds để không bị bốc trúng lại)
    list.splice(targetIdx, 1);

    // Chuyển ngay về hạng giải vừa bị thiếu suất để bấm Quay bù 1 chạm
    state.currentPrizeIndex = prizeIndex;
    resetStripPlaceholder();
    updateStatsUI();
    updatePrizeStageUI();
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
      const p = cfg.prizes[idx];
      const isFull = state.winners[p.id].length >= p.count;
      el.classList.remove("active", "done");
      if (idx === state.currentPrizeIndex) {
        el.classList.add(isFull ? "done" : "active");
      } else if (isFull) {
        el.classList.add("done");
      }
    });

    const btnSpin = document.getElementById("btn-start-spin");
    const btnNext = document.getElementById("btn-next-prize");
    const btnExport = document.getElementById("btn-export-csv");
    const nextUnfinished = findNextUnfinishedPrizeIndex(
      state.currentPrizeIndex,
    );

    if (remaining > 0) {
      btnSpin.classList.remove("hidden");
      btnSpin.disabled = state.isSpinning;
      if (state.isSpinning) {
        btnSpin.textContent = i18n.t("btn_spin_running", { prize: prizeName });
      } else if (remaining === 1) {
        btnSpin.textContent = i18n.t("btn_spin_single", { prize: prizeName });
      } else {
        btnSpin.textContent = i18n.t("btn_spin_idle", {
          prize: prizeName,
          count: remaining,
        });
      }
      btnNext.classList.add("hidden");
      btnExport.classList.add("hidden");
    } else {
      btnSpin.classList.add("hidden");
      if (nextUnfinished !== -1) {
        const nextPrize = cfg.prizes[nextUnfinished];
        const nextRemaining =
          nextPrize.count - state.winners[nextPrize.id].length;
        btnNext.dataset.targetIndex = String(nextUnfinished);
        btnNext.textContent = i18n.t("btn_next_prize", {
          prize: getPrizeName(nextPrize),
          count: nextRemaining,
        });
        btnNext.classList.remove("hidden");
        btnExport.classList.add("hidden");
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
        const item = document.createElement("div");
        item.className = "winner-item";

        const img = document.createElement("img");
        img.src = w.avatar;
        img.alt = w.name;

        const info = document.createElement("div");
        info.className = "w-info";

        const nameEl = document.createElement("div");
        nameEl.className = "w-name";
        nameEl.textContent = w.name;

        const slotEl = document.createElement("div");
        slotEl.className = "w-slot";
        slotEl.textContent = i18n.t("winner_slot", { slot: idx + 1 });

        info.appendChild(nameEl);
        info.appendChild(slotEl);

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "btn-remove-winner";
        removeBtn.textContent = "✕";
        removeBtn.title = i18n.t("btn_remove_winner_title");
        removeBtn.disabled = state.isSpinning;
        removeBtn.addEventListener("click", () => removeWinner(prize.id, w.id));

        item.appendChild(img);
        item.appendChild(info);
        item.appendChild(removeBtn);
        container.appendChild(item);
      });
    });
  }

  // ==================== LOGIC QUAY CS2 LIÊN TỤC ====================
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

      SoundEngine.playWin(state.currentPrizeIndex);
      fireConfetti(state.currentPrizeIndex);

      // Hiện popup công bố có nút Tạm dừng & Hủy suất ngay lập tức
      const decision = await showWinnerBannerWithActions(
        winner,
        prize,
        slotNumber,
        3,
      );

      if (decision === "cancel") {
        // Người trúng vắng mặt / nhường giải -> loại khỏi pool và quay lại đúng suất này
        state.excludedIds.add(winner.id);
        updateStatsUI();
        await sleep(350);
        continue;
      }

      confirmWinner(winner, prize);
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

  // ==================== DỰNG BĂNG CHUYỀN CÔNG BẰNG KHÔNG LẶP ====================
  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function buildFairStrip(pool, winner, totalCards, winIndex) {
    const n = pool.length;
    if (n === 1) {
      return Array.from({ length: totalCards }, () => pool[0]);
    }

    if (n >= totalCards) {
      const others = shuffleArray(pool.filter((p) => p.id !== winner.id));
      const strip = others.slice(0, totalCards - 1);
      strip.splice(winIndex, 0, winner);
      return strip;
    }

    if (n <= 3) {
      const others = shuffleArray(pool.filter((p) => p.id !== winner.id));
      const pattern = [winner, ...others];
      return Array.from({ length: totalCards }, (_, i) => {
        const offset = (((i - winIndex) % n) + n) % n;
        return pattern[offset];
      });
    }

    const minGap = n - 2;
    const strip = [];
    let bag = shuffleArray(pool);
    let skipWinnerNextBag = false;

    for (let idx = 0; idx < totalCards; idx++) {
      if (idx === winIndex) {
        strip.push(winner);
        const wIdx = bag.findIndex((p) => p.id === winner.id);
        if (wIdx !== -1) {
          bag.splice(wIdx, 1);
        } else {
          skipWinnerNextBag = true;
        }
        continue;
      }

      const inWinnerGuardZone = idx >= winIndex - minGap && idx < winIndex;
      const recentIds = new Set(
        strip.slice(Math.max(0, idx - minGap)).map((p) => p.id),
      );

      let pickIdx = bag.findIndex(
        (p) =>
          !recentIds.has(p.id) && !(inWinnerGuardZone && p.id === winner.id),
      );

      if (pickIdx === -1) {
        const existingIds = new Set(bag.map((p) => p.id));
        const nextPool = pool.filter(
          (p) =>
            !existingIds.has(p.id) &&
            !(skipWinnerNextBag && p.id === winner.id),
        );
        skipWinnerNextBag = false;
        bag = [...bag, ...shuffleArray(nextPool)];

        pickIdx = bag.findIndex(
          (p) =>
            !recentIds.has(p.id) && !(inWinnerGuardZone && p.id === winner.id),
        );
      }

      if (pickIdx === -1) {
        pickIdx = bag.findIndex(
          (p) => !(inWinnerGuardZone && p.id === winner.id),
        );
        if (pickIdx === -1) pickIdx = 0;
      }

      strip.push(bag.splice(pickIdx, 1)[0]);

      if (bag.length === 0) {
        bag = shuffleArray(
          skipWinnerNextBag ? pool.filter((p) => p.id !== winner.id) : pool,
        );
        skipWinnerNextBag = false;
      }
    }

    return strip;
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
      const cardsData = buildFairStrip(pool, winner, TOTAL_CARDS, WIN_INDEX);

      strip.innerHTML = "";
      strip.style.transform = "translateX(0px)";

      cardsData.forEach((person) => {
        const card = document.createElement("div");
        card.className = `cs2-card ${prize.rarityClass}`;
        const img = document.createElement("img");
        img.src = person.avatar;
        img.alt = person.name;
        const nameDiv = document.createElement("div");
        nameDiv.className = "card-name";
        nameDiv.textContent = person.name;
        card.appendChild(img);
        card.appendChild(nameDiv);
        strip.appendChild(card);
      });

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

  // ==================== POPUP CÔNG BỐ CÓ TẠM DỪNG & HỦY SUẤT ====================
  function showWinnerBannerWithActions(
    winner,
    prize,
    slotNumber,
    autoSeconds = 3,
  ) {
    return new Promise((resolve) => {
      const modal = document.getElementById("modal-winner");
      const countdownEl = document.getElementById("winner-countdown-text");
      const btnPause = document.getElementById("btn-winner-pause");
      const btnCancel = document.getElementById("btn-winner-cancel");

      document.getElementById("modal-winner-badge").textContent = i18n.t(
        "modal_badge_win",
        { prize: getPrizeName(prize), slot: slotNumber },
      );
      document.getElementById("modal-winner-avatar").src = winner.avatar;
      document.getElementById("modal-winner-name").textContent = winner.name;
      document.getElementById("modal-winner-prize").textContent =
        i18n.t("modal_win_sub");

      let secondsLeft = autoSeconds;
      let isPaused = false;
      let finished = false;

      btnPause.textContent = i18n.t("btn_winner_pause");
      btnPause.className = "btn btn-secondary";
      countdownEl.textContent = i18n.t("winner_countdown", {
        sec: secondsLeft,
      });

      modal.classList.remove("hidden");

      const timer = setInterval(() => {
        if (isPaused || finished) return;
        secondsLeft -= 1;
        if (secondsLeft <= 0) {
          cleanup("accept");
        } else {
          countdownEl.textContent = i18n.t("winner_countdown", {
            sec: secondsLeft,
          });
        }
      }, 1000);

      function cleanup(result) {
        if (finished) return;
        finished = true;
        clearInterval(timer);
        btnPause.onclick = null;
        btnCancel.onclick = null;
        modal.classList.add("hidden");
        resolve(result);
      }

      btnPause.onclick = () => {
        if (!isPaused) {
          isPaused = true;
          countdownEl.textContent = i18n.t("winner_paused");
          btnPause.textContent = i18n.t("btn_winner_resume");
          btnPause.className = "btn btn-gold";
        } else {
          cleanup("accept");
        }
      };

      btnCancel.onclick = () => cleanup("cancel");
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

  function normalizeAvatarUrl(url) {
    if (!url || typeof url !== "string") return "";
    if (url.startsWith("data:")) return url;
    let clean = url.trim().replace(/^http:\/\//i, "https://");
    if (clean.includes("qlogo.cn")) {
      clean = clean.replace(/\/(0|640)(\?.*)?$/, "/132$2");
    }
    return clean;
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
