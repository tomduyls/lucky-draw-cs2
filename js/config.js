window.APP_CONFIG = {
  // Dán cấu hình Firebase của bạn vào đây để chạy Realtime trên nhiều điện thoại WeChat
  firebaseConfig: {
    apiKey: "AIzaSyAEuFhILPBDd5ugeUtSEBpFNuiAuxbXZjw",
    authDomain: "lucky-draw-haitong.firebaseapp.com",
    databaseURL:
      "https://lucky-draw-haitong-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "lucky-draw-haitong",
    storageBucket: "lucky-draw-haitong.firebasestorage.app",
    messagingSenderId: "156658466221",
    appId: "1:156658466221:web:d61bd49b86d3d8c3be7524",
    measurementId: "G-N13LDMMEFR",
  },

  roomId: "gala_event_2026",

  // Cấu hình lấy Avatar & Tên thật qua WeChat Sandbox + Cloudflare Worker
  wechat: {
    enabled: true, // Đổi thành false nếu muốn quay lại kiểu nhập tay thủ công
    appId: "DAN_APPID_SANDBOX_VAO_DAY",
    workerUrl: "https://wechat-lucky-proxy.duybuiduc1.workers.dev/",
  },

  // Cơ cấu giải thưởng song ngữ (Giải 3 -> Giải 2 -> Giải Nhất)
  prizes: [
    {
      id: "third",
      name: { vi: "GIẢI BA", zh: "三等奖" },
      count: 6,
      rarityClass: "rarity-pink",
      color: "#d32ce6",
    },
    {
      id: "second",
      name: { vi: "GIẢI NHÌ", zh: "二等奖" },
      count: 4,
      rarityClass: "rarity-red",
      color: "#eb4b4b",
    },
    {
      id: "first",
      name: { vi: "GIẢI NHẤT", zh: "一等奖" },
      count: 2,
      rarityClass: "rarity-gold",
      color: "#ffd700",
    },
  ],

  defaultWhitelist: ["芦老师"],

  presetAvatars: [
    "https://api.dicebear.com/9.x/notionists/svg?seed=Executive1&backgroundColor=e2e8f0",
    "https://api.dicebear.com/9.x/notionists/svg?seed=Executive2&backgroundColor=f1f5f9",
    "https://api.dicebear.com/9.x/notionists/svg?seed=Director3&backgroundColor=fef3c7",
    "https://api.dicebear.com/9.x/notionists/svg?seed=Manager4&backgroundColor=e0e7ff",
    "https://api.dicebear.com/9.x/notionists/svg?seed=Leader5&backgroundColor=f3e8ff",
    "https://api.dicebear.com/9.x/notionists/svg?seed=Partner6&backgroundColor=dcfce7",
    "https://api.dicebear.com/9.x/notionists/svg?seed=Senior7&backgroundColor=ffe4e6",
    "https://api.dicebear.com/9.x/notionists/svg?seed=Guest8&backgroundColor=f5f5f4",
  ],
};
