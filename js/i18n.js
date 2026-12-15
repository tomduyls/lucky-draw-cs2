window.I18N = (function () {
  const STORAGE_KEY = "lucky_draw_lang";

  const dict = {
    vi: {
      page_title: "Quay Thưởng Gala - CS2 Edition",
      badge_demo: "DEMO MODE",
      badge_live: "LIVE FIREBASE",
      stat_joined: "Đã tham gia:",
      stat_eligible: "Còn lại trong pool:",
      btn_sound_title: "Bật/Tắt âm thanh",
      btn_settings: "⚙️ Cài đặt",

      // Stage 1: QR Check-in
      qr_title: "QUÉT MÃ WECHAT ĐỂ THAM GIA",
      qr_hint: "Mở WeChat → Quét mã → Nhập tên & chọn Avatar",
      qr_test_link: "Mở thử trang Check-in ↗",
      btn_add_demo: "+ Thêm 20 người (Test)",
      btn_stop_checkin: "🔒 Dừng quét mã & Vào quay thưởng",

      // Stage 2: CS2 Lottery
      step_third: "Giải Ba (6)",
      step_second: "Giải Nhì (4)",
      step_first: "Giải Nhất (2)",
      cs2_placeholder: "Nhấn nút bên dưới để bắt đầu mở hòm",
      cs2_ready_next: "Sẵn sàng mở hòm giải tiếp theo!",
      btn_back_checkin: "← Quay lại màn hình QR",
      btn_export_csv: "📥 Xuất danh sách CSV",
      progress_confirmed: "Đã xác nhận: {current} / {total} người",
      progress_spinning: "Đang quay suất #{slot} / {total}...",
      btn_spin_idle: "🎲 QUAY {prize} ({count} SUẤT LIÊN TỤC)",
      btn_spin_running: "⏳ ĐANG QUAY {prize}...",
      btn_next_prize: "Chuyển sang {prize} ({count} suất) →",

      // Winners Board
      col_third: "🏆 Giải Ba",
      col_second: "🏆 Giải Nhì",
      col_first: "👑 Giải Nhất",
      winner_slot: "Suất #{slot}",

      // Mobile Check-in
      mobile_title: "🎉 CHECK-IN QUAY THƯỞNG",
      mobile_subtitle:
        "Điền tên và chọn ảnh đại diện để xuất hiện trên màn hình lớn",
      checkin_closed:
        "🔒 Ban tổ chức đã chốt danh sách quét mã. Vui lòng theo dõi quay thưởng trên màn hình chính!",
      camera_badge: "📷 Đổi ảnh",
      avatar_hint: "Bấm vào ảnh để chụp/chọn từ máy, hoặc chọn nhanh bên dưới:",
      label_name: "Họ và Tên (hoặc Mã NV - Tên)",
      placeholder_name: "Ví dụ: Nguyễn Văn A",
      btn_join: "🚀 THAM GIA NGAY",
      btn_joining: "Đang gửi...",
      checkin_success_msg:
        "✅ Check-in thành công! Hãy nhìn lên màn hình lớn để thấy quả bóng của bạn.",
      btn_checkin_another: "Đăng ký hộ người khác",

      // Winner & Whitelist Modal
      modal_badge_win: "🎉 {prize} — SUẤT #{slot}",
      modal_badge_wl: "⭐ WHITELIST — {prize} #{slot}",
      modal_win_sub: "Chúc mừng bạn đã trúng thưởng!",
      modal_wl_sub: "Chờ xác nhận nhận giải hoặc nhường suất...",
      wl_notice_html:
        "⭐ Người này nằm trong <strong>Whitelist</strong>. Bạn muốn nhận giải hay nhường suất này?",
      wl_exclude_label:
        "Loại khỏi vòng quay sau nếu nhường giải (tránh bốc trúng lại)",
      btn_wl_skip: "🔄 Không nhận & Quay lại suất này",
      btn_wl_accept: "✅ Xác nhận nhận giải",

      // Settings Modal
      settings_title: "⚙️ Cài đặt & Danh sách Whitelist",
      wl_textarea_label:
        "Danh sách Whitelist (Mỗi tên 1 dòng - không phân biệt hoa thường):",
      wl_textarea_hint:
        "Nếu người trong danh sách này trúng thưởng, hệ thống sẽ dừng lại để bạn chọn Nhận hoặc Nhường & Quay lại suất đó.",
      wl_textarea_placeholder: "芦老师",
      wl_quick_label: "Chọn nhanh Whitelist từ người đã Check-in:",
      wl_empty_participants: "Chưa có người check-in",
      btn_reopen_checkin: "🔓 Mở lại cổng quét QR",
      btn_reset_all: "🗑️ Reset toàn bộ sự kiện",
      btn_save_settings: "💾 Lưu cài đặt",

      // Alerts & CSV
      alert_no_participants:
        "Chưa có người tham gia nào! Hãy quét mã QR hoặc bấm '+ Thêm 20 người (Test)'.",
      alert_no_eligible: "Đã hết người hợp lệ trong danh sách quay thưởng!",
      alert_reopened: "Đã mở lại cổng quét mã QR!",
      confirm_reset:
        "Xóa toàn bộ người tham gia và kết quả quay để bắt đầu sự kiện mới?",
      alert_submit_error: "Lỗi kết nối, vui lòng thử lại: ",
      csv_header: "Giải thưởng,Suất,Họ và Tên",
      wechat_loading: "⏳ Đang lấy Avatar & Tên từ WeChat...",
      wechat_snapshot_tip:
        "⚠️ WeChat đang ở chế độ xem nhanh nên chưa trả Avatar thật. Hãy bấm nút '使用完整服务' (Sử dụng đầy đủ dịch vụ) ở góc dưới bên phải màn hình, hoặc nhập tên trực tiếp bên dưới:",
      wechat_error:
        "⚠️ Không lấy được thông tin WeChat, bạn hãy nhập tên thủ công bên dưới:",
    },

    zh: {
      page_title: "幸运大抽奖 - CS2 开箱版",
      badge_demo: "演示模式",
      badge_live: "实时同步中",
      stat_joined: "已参与:",
      stat_eligible: "奖池剩余:",
      btn_sound_title: "开启/关闭音效",
      btn_settings: "⚙️ 设置",

      // Stage 1: QR Check-in
      qr_title: "微信扫码参与抽奖",
      qr_hint: "打开微信 → 扫描二维码 → 输入姓名并选择头像",
      qr_test_link: "打开签到测试页 ↗",
      btn_add_demo: "+ 添加20位测试人员",
      btn_stop_checkin: "🔒 停止扫码并进入抽奖",

      // Stage 2: CS2 Lottery
      step_third: "三等奖 (6)",
      step_second: "二等奖 (4)",
      step_first: "一等奖 (2)",
      cs2_placeholder: "点击下方按钮开始开箱抽奖",
      cs2_ready_next: "准备开启下一轮大奖！",
      btn_back_checkin: "← 返回扫码界面",
      btn_export_csv: "📥 导出中奖名单 CSV",
      progress_confirmed: "已确认：{current} / {total} 人",
      progress_spinning: "正在抽取第 {slot} / {total} 位...",
      btn_spin_idle: "🎲 抽取{prize}（连抽 {count} 位）",
      btn_spin_running: "⏳ 正在抽取{prize}...",
      btn_next_prize: "进入{prize}（{count} 位）→",

      // Winners Board
      col_third: "🏆 三等奖",
      col_second: "🏆 二等奖",
      col_first: "👑 一等奖",
      winner_slot: "第 {slot} 位",

      // Mobile Check-in
      mobile_title: "🎉 抽奖签到",
      mobile_subtitle: "填写姓名并选择头像，即可实时登上大屏幕",
      checkin_closed: "🔒 签到已截止，请关注大屏幕抽奖环节！",
      camera_badge: "📷 更换头像",
      avatar_hint: "点击头像拍照/从相册选择，或选用下方默认头像：",
      label_name: "姓名（或 工号 - 姓名）",
      placeholder_name: "例如：张伟 / Nguyễn Văn A",
      btn_join: "🚀 立即参与",
      btn_joining: "提交中...",
      checkin_success_msg: "✅ 签到成功！快看大屏幕寻找你的专属头像球吧。",
      btn_checkin_another: "帮其他人签到",

      // Winner & Whitelist Modal
      modal_badge_win: "🎉 {prize} — 第 {slot} 位",
      modal_badge_wl: "⭐ 白名单 — {prize} 第 {slot} 位",
      modal_win_sub: "恭喜中奖！",
      modal_wl_sub: "等待确认领奖或放弃该名额...",
      wl_notice_html:
        "⭐ 该人员在<strong>白名单</strong>中，请选择确认领奖或放弃并重抽该名额：",
      wl_exclude_label: "放弃后移出奖池（避免后续再次抽中）",
      btn_wl_skip: "🔄 放弃并重抽该名额",
      btn_wl_accept: "✅ 确认领奖",

      // Settings Modal
      settings_title: "⚙️ 设置与白名单管理",
      wl_textarea_label: "白名单列表（每行一个姓名，不区分大小写）：",
      wl_textarea_hint:
        "白名单内人员中奖时，系统将暂停，由主持人选择“确认领奖”或“放弃并重抽”。",
      wl_textarea_placeholder: "芦老师",
      wl_quick_label: "从已签到人员中快速勾选白名单：",
      wl_empty_participants: "暂无签到人员",
      btn_reopen_checkin: "🔓 重新开放扫码",
      btn_reset_all: "🗑️ 重置全部活动数据",
      btn_save_settings: "💾 保存设置",

      // Alerts & CSV
      alert_no_participants:
        "暂无参与人员！请先扫码签到或点击“+ 添加20位测试人员”。",
      alert_no_eligible: "奖池中已无符合条件的参与人员！",
      alert_reopened: "已重新开放扫码签到！",
      confirm_reset: "确定清空所有参与人员和中奖记录，重新开始活动吗？",
      alert_submit_error: "连接失败，请重试：",
      csv_header: "奖项,名额序号,姓名",
      wechat_loading: "⏳ 正在获取微信头像和昵称...",
      wechat_snapshot_tip:
        "⚠️ 当前为微信网页快照模式，无法获取真实头像。请点击右下角“使用完整服务”，或在下方手动填写：",
      wechat_error: "⚠️ 获取微信信息失败，请在下方手动填写姓名参与：",
    },
  };

  function detectInitialLang() {
    const paramLang = new URLSearchParams(window.location.search).get("lang");
    if (paramLang === "zh" || paramLang === "vi") return paramLang;

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "zh" || saved === "vi") return saved;

    const browserLang = (navigator.language || "").toLowerCase();
    return browserLang.startsWith("zh") ? "zh" : "vi";
  }

  let currentLang = detectInitialLang();
  const listeners = [];

  function t(key, params = {}) {
    let text =
      (dict[currentLang] && dict[currentLang][key]) || dict.vi[key] || key;
    Object.keys(params).forEach((k) => {
      text = text.replace(new RegExp(`\\{${k}\\}`, "g"), params[k]);
    });
    return text;
  }

  function applyDOM() {
    document.documentElement.lang = currentLang === "zh" ? "zh-CN" : "vi";
    document.title = t("page_title");

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });

    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      el.innerHTML = t(el.dataset.i18nHtml);
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    });

    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      el.title = t(el.dataset.i18nTitle);
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === currentLang);
    });
  }

  function setLang(lang) {
    if (lang !== "vi" && lang !== "zh") return;
    currentLang = lang;
    localStorage.setItem(STORAGE_KEY, lang);
    applyDOM();
    listeners.forEach((fn) => fn(lang));
  }

  return {
    t,
    getLang: () => currentLang,
    setLang,
    applyDOM,
    onChange: (fn) => listeners.push(fn),
  };
})();
