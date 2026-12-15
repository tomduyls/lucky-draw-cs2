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
    appId: "wx81cff406b03f0ca7",
    workerUrl: "https://wechat-lucky-proxy.duybuiduc1.workers.dev",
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
    "https://api.dicebear.com/9.x/adventurer/svg?seed=Felix&backgroundColor=b6e3f4",
    "https://api.dicebear.com/9.x/adventurer/svg?seed=Aneka&backgroundColor=ffd5dc",
    "https://api.dicebear.com/9.x/adventurer/svg?seed=Leo&backgroundColor=c0aede",
    "https://api.dicebear.com/9.x/adventurer/svg?seed=Mia&backgroundColor=d1d4f9",
    "https://api.dicebear.com/9.x/adventurer/svg?seed=Zoe&backgroundColor=ffdfbf",
    "https://api.dicebear.com/9.x/adventurer/svg?seed=Jack&backgroundColor=a3e635",
    "https://api.dicebear.com/9.x/adventurer/svg?seed=Luna&backgroundColor=fda4af",
    "https://api.dicebear.com/9.x/adventurer/svg?seed=Max&backgroundColor=fde047",
  ],
};
