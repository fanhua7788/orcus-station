/* ============ ORCUS STATION — 共享核心引擎 v2.0 ============ */
"use strict";

/* --- 密码哈希（明文不出现在源码中） --- */
const ORCUS_HASH = "8fdd5065c4a797c9a558f29dd81129b0cf7f0ab1caba424323b1df38f0ced972"; // ORCUS
const ABYSS_HASH = "6834e81e1ce33ca3fae4419c12fd877499ef71ead9ed3b6a91453dc763326072"; // ABYSS

/* --- SHA-256（优先 crypto.subtle，非安全上下文自动回退纯 JS 实现） --- */
function _sha256Fallback(str) {
  const bytes = new TextEncoder().encode(str);
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 4, bitLen >>> 0, false);
  dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i-15], 7) ^ rotr(W[i-15], 18) ^ (W[i-15] >>> 3);
      const s1 = rotr(W[i-2], 17) ^ rotr(W[i-2], 19) ^ (W[i-2] >>> 10);
      W[i] = (W[i-16] + s0 + W[i-7] + s1) >>> 0;
    }
    let [a,b,c,d,e,f,g,h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H = [(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
  }
  return H.map((x) => x.toString(16).padStart(8, "0")).join("");
}

async function sha256Hex(text) {
  try {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (e) {}
  return _sha256Fallback(text);
}

/* --- 摩尔斯电码 --- */
const MORSE = {
  "A": ".-", "B": "-...", "C": "-.-.", "D": "-..", "E": ".", "F": "..-.",
  "G": "--.", "H": "....", "I": "..", "J": ".---", "K": "-.-", "L": ".-..",
  "M": "--", "N": "-.", "O": "---", "P": ".--.", "Q": "--.-", "R": ".-.",
  "S": "...", "T": "-", "U": "..-", "V": "...-", "W": ".--", "X": "-..-",
  "Y": "-.--", "Z": "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
  "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----."
};
const MORSE_REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

function charToMorse(ch) { return MORSE[ch.toUpperCase()] || null; }
function textToMorse(text) {
  return text.toUpperCase().split("").map((c) => (c === " " ? "/" : charToMorse(c) || "?")).join(" ");
}
function morseToText(codeStr) {
  return codeStr.trim().split(/\s*\/\s*/).map((word) =>
    word.trim().split(/\s+/).map((tok) => MORSE_REV[tok] || (tok ? "?" : "")).join("")
  ).join(" ");
}

/* --- Web Audio：敲击声、UI 音效与极地环境音 --- */
let _audioCtx = null;
function getAudioCtx() {
  if (!_audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    _audioCtx = new AC();
  }
  return _audioCtx;
}

function scheduleKnock(ctx, time, dur, freq = 168, vol = 0.72) {
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  sub.type = "triangle";
  sub.frequency.value = freq * 0.5;
  const subGain = ctx.createGain();
  subGain.gain.value = 0.25;

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(vol, time + 0.007);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(gain);
  sub.connect(subGain).connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  sub.start(time);
  osc.stop(time + dur + 0.02);
  sub.stop(time + dur + 0.02);
}

function scheduleMorseKnocks(text, onSymbol, freq = 168) {
  const ctx = getAudioCtx();
  if (!ctx) return 0;
  const DOT = 0.085, DASH = 0.24, GAP = 0.085, CGAP = 0.26, WGAP = 0.5;
  let t = ctx.currentTime + 0.08;
  const startWall = performance.now();
  const words = text.toUpperCase().split(" ");
  for (let wi = 0; wi < words.length; wi++) {
    const word = words[wi];
    for (let ci = 0; ci < word.length; ci++) {
      const ch = word[ci];
      const code = MORSE[ch];
      if (!code) continue;
      for (let si = 0; si < code.length; si++) {
        const isDash = code[si] === "-";
        const dur = isDash ? DASH : DOT;
        scheduleKnock(ctx, t, dur, freq);
        if (onSymbol) {
          const delayMs = Math.max(0, (t - ctx.currentTime) * 1000);
          setTimeout(() => onSymbol({ ch, sym: code[si], dur, wordIndex: wi, charIndex: ci }), delayMs);
        }
        t += dur + GAP;
      }
      if (ci < word.length - 1) t += CGAP - GAP;
    }
    if (wi < words.length - 1) t += WGAP - CGAP;
  }
  return Math.max(0, t - ctx.currentTime);
}

async function playMorse(text, onSymbol, freq = 168) {
  const ctx = getAudioCtx();
  if (!ctx) throw new Error("浏览器不支持 Web Audio");
  if (ctx.state === "suspended") await ctx.resume();
  return scheduleMorseKnocks(text, onSymbol, freq);
}

/* --- 轻量化 UI 音效 --- */
const sfx = {
  _tone(freq, dur, type = "sine", vol = 0.09, slideTo = null) {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume();
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) {}
  },
  click() { this._tone(520, 0.045, "triangle", 0.06, 360); },
  ok() { this._tone(440, 0.09, "sine", 0.09, 660); setTimeout(() => this._tone(660, 0.14, "sine", 0.08), 80); },
  err() { this._tone(160, 0.18, "sawtooth", 0.07, 110); },
  shard() {
    this._tone(336, 0.14, "sine", 0.1);
    setTimeout(() => this._tone(504, 0.16, "sine", 0.1), 110);
    setTimeout(() => this._tone(672, 0.28, "sine", 0.11), 220);
  },
  knock(dur = 0.1, freq = 168) {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume();
      scheduleKnock(ctx, ctx.currentTime + 0.01, dur, freq, 0.55);
    } catch (e) {}
  },
  staticBurst(dur = 0.14) {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume();
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.22;
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass"; filter.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      src.buffer = buf;
      src.connect(filter).connect(g).connect(ctx.destination);
      src.start();
    } catch (e) {}
  }
};

/* --- 极地环境音引擎（风声 + 55Hz 发电机底噪 + 偶发 168Hz 远方冰层闷响） --- */
const ambient = {
  active: false,
  nodes: [],
  timer: null,
  start() {
    if (this.active) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();

    // 极地风声（滤波白噪 + 慢速 LFO 调制）
    const sr = ctx.sampleRate;
    const buf = ctx.createBuffer(1, sr * 4, sr);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    const wind = ctx.createBufferSource();
    wind.buffer = buf;
    wind.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 340;
    bp.Q.value = 2.4;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(bp.frequency);
    const windGain = ctx.createGain();
    windGain.gain.value = 0.09;
    wind.connect(bp).connect(windGain).connect(ctx.destination);

    // 55Hz 科考站主供电低频底噪
    const hum = ctx.createOscillator();
    hum.type = "sine";
    hum.frequency.value = 55;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.025;
    hum.connect(humGain).connect(ctx.destination);

    wind.start();
    lfo.start();
    hum.start();
    this.nodes = [wind, lfo, hum, windGain, humGain];
    this.active = true;
    try { localStorage.setItem("orcus.ambient", "1"); } catch (e) {}

    // 偶发冰下远方敲击（每 18~34 秒）
    const scheduleIce = () => {
      if (!this.active) return;
      this.timer = setTimeout(() => {
        if (!this.active) return;
        try {
          const ac = getAudioCtx();
          if (ac && ac.state === "running") {
            scheduleKnock(ac, ac.currentTime + 0.05, 0.11, 168, 0.14);
            if (Math.random() > 0.5) scheduleKnock(ac, ac.currentTime + 0.34, 0.08, 168, 0.1);
          }
        } catch (e) {}
        scheduleIce();
      }, 18000 + Math.random() * 16000);
    };
    scheduleIce();
    updateAmbientButtons();
  },
  stop() {
    if (!this.active) return;
    this.nodes.forEach((n) => { try { n.stop && n.stop(); n.disconnect && n.disconnect(); } catch (e) {} });
    this.nodes = [];
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.active = false;
    try { localStorage.setItem("orcus.ambient", "0"); } catch (e) {}
    updateAmbientButtons();
  },
  toggle() {
    if (this.active) this.stop();
    else this.start();
  }
};

function updateAmbientButtons() {
  document.querySelectorAll("[data-ambient-btn]").forEach((btn) => {
    btn.classList.toggle("on", ambient.active);
    btn.innerHTML = ambient.active ? "🔊 环境音:开" : "🔇 环境音";
  });
}

/* --- 统一持久化状态（残片 / 线索 / 地点 / 结局 / 档案阅读） --- */
const ORCUS_SHARDS = ["O", "R", "C", "U", "S"];
const ORCUS_STATE_KEY = "orcus.state.v2";
const ORCUS_SHARD_KEY = "orcus.shards.v1";

const LOCATIONS_META = {
  index:     { title: "主控台",     url: "index.html",     sub: "公用终端 07 · 值班日志",   pub: true },
  climate:   { title: "环境监测",   url: "climate.html",   sub: "气象表与声学阵列",         pub: true },
  cameras:   { title: "摄像头阵列", url: "cameras.html",   sub: "6 路站内监控与红外检视",   pub: true },
  vault:     { title: "档案库",     url: "vault.html",     sub: "01~07 号机密与 00 号封存", pub: true },
  decoder:   { title: "解码工具",   url: "decoder.html",   sub: "图像/LSB/摩尔斯/凯撒分析", pub: true },
  survey:    { title: "建站勘察",   url: "survey.html",    sub: "补全档案 ORC-SRV-014",     pub: false },
  radio:     { title: "通讯记录",   url: "radio.html",     sub: "VHF 频段与加密报文",       pub: false },
  personnel: { title: "员工档案",   url: "personnel.html", sub: "HR-07 驻站六人全录",       pub: false },
  kovach:    { title: "声学日志",   url: "kovach.html",    sub: "科瓦奇手写研究本",         pub: false },
  medical:   { title: "医务室",     url: "medical.html",   sub: "伊藤医师病历与 168Hz 心电", pub: false },
  power:     { title: "电源管理",   url: "power.html",     sub: "主配电柜与区域负载路由",   pub: false },
  borehole:  { title: "07号钻井",   url: "borehole.html",  sub: "冷库暗门与冰下深度探测",   pub: false },
  "404":     { title: "404 失落区", url: "404.html",       sub: "被冰吞噬的档案扇区",       pub: false },
  testimony: { title: "幸存者证词", url: "testimony.html", sub: "五名留守人员封存笔录",     pub: false },
  final:     { title: "第7号档案",  url: "final.html?key=ORCUS", sub: "最终决断与多重结局", pub: false },
};

const ENDINGS_META = {
  A: { title: "结局 A · 绝对静默", desc: "遵守最后一条警告，切断了 07 号终端。" },
  B: { title: "结局 B · 冰下回声", desc: "你亲手敲出了回应。深渊湖学会了你的节奏。" },
  C: { title: "结局 C · 热熔断链", desc: "过载封死了 07 号竖井——但 168Hz 在麦克默多站响起了。" },
  D: { title: "结局 D · 第零层真相", desc: "解封档案 #00，知晓「活体冰晶档案馆」的真正使命。" },
};

/* --- 8 步主线调查流程定义 --- */
const MAINLINE_STEPS = [
  {
    id: "step1",
    num: 1,
    key: "index",
    title: "破译值班日志",
    page: "index.html",
    locName: "主控台",
    isDone: (st) => !!(st.solved.index || st.clues.some((c) => c.id === "index-redacted")),
    action: "在「主控台」揭开值班日志中 4 处涂黑字（悬停/点击或点 UV 扫描），找出指向下一步的指令。",
    nextHint: "涂黑字拼出 CHECK THE LOWEST TEMP → 前往「环境监测」查找最低温异常行。"
  },
  {
    id: "step2",
    num: 2,
    key: "climate",
    title: "解析最低温读数",
    page: "climate.html",
    locName: "环境监测",
    isDone: (st) => !!(st.solved.climate || st.clues.some((c) => c.id === "climate-cam3")),
    action: "在「环境监测」查看 07-03 最低温异常行，用读数解析终端将 67 / 65 / 77 / 51 解码为目标机位。",
    nextHint: "异常读数解码为 CAM 3 → 前往「摄像头阵列」检视 3 号监控画面。"
  },
  {
    id: "step3",
    num: 3,
    key: "cameras",
    title: "检视三号监控 [O]",
    page: "cameras.html",
    locName: "摄像头阵列",
    isDone: (st) => st.shards.includes("O"),
    action: "在「摄像头阵列」选中 CAM-03，拉高曝光提亮暗部，扫描异常获取残片 [O] 与电台代号。",
    nextHint: "发现隐藏代号 RADIO（147.350 MHz）并获得残片 O → 接入隐藏页面「通讯记录」。"
  },
  {
    id: "step4",
    num: 4,
    key: "radio",
    title: "破译备用电台 [R]",
    page: "radio.html",
    locName: "通讯记录",
    isDone: (st) => st.shards.includes("R"),
    action: "在「通讯记录」将频率调至 147.350 MHz，用凯撒解密器将主线密文 SHUVRQQHO 偏移 -3 破译并获取残片 [R]。",
    nextHint: "密文破译为 personnel 并获得残片 R → 前往隐藏页面「员工档案」。"
  },
  {
    id: "step5",
    num: 5,
    key: "personnel",
    title: "核查失踪档案 [C]",
    page: "personnel.html",
    locName: "员工档案",
    isDone: (st) => st.shards.includes("C"),
    action: "在「员工档案」查明失踪声学工程师科瓦奇的工号后四位（7341），并在站长手记中揭开涂改字 POWER、校验工号获取残片 [C]。",
    nextHint: "锁定工号 7341 与 POWER 指令并获得残片 C → 进入隐藏页面「电源管理」。"
  },
  {
    id: "step6",
    num: 6,
    key: "power",
    title: "复位配电序列 [U]",
    page: "power.html",
    locName: "电源管理",
    isDone: (st) => st.shards.includes("U"),
    action: "在「电源管理」按 7-3-4-1 顺序闭合断路器组 A，恢复主电源并获取残片 [U]。",
    nextHint: "第 4 路断路器报错 404 并获得残片 U → 追踪失落地址「404 失落区」。"
  },
  {
    id: "step7",
    num: 7,
    key: "404",
    title: "打捞失落扇区 [S]",
    page: "404.html",
    locName: "404 失落区",
    isDone: (st) => st.shards.includes("S"),
    action: "在「404 失落区」依次点击解密 3 块临终内存碎片，稳定最后一块档案残片 [S]。",
    nextHint: "五块残片 O-R-C-U-S 集齐 → 前往「档案库」输入密码 ORCUS 解封第 7 号档案。"
  },
  {
    id: "step8",
    num: 8,
    key: "vault",
    title: "解封第7号档案",
    page: "vault.html",
    locName: "档案库",
    isDone: (st) => st.endings.length > 0,
    action: "在「档案库」输入五块残片拼出的密码 ORCUS 解锁第 7 号档案，进入终章并做出你的最终决断。",
    nextHint: "主线已通关！你可以继续在终章体验全部 4 重结局，或自主探索支线集齐 ABYSS 解封 #00 档案。"
  }
];

const STEP_CIRCLES = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧"];

function getCurrentPageKey() {
  return (location.pathname.split("/").pop() || "index.html").replace(/\.html$/i, "").toLowerCase() || "index";
}

function getMainlineProgress(st) {
  const doneFlags = MAINLINE_STEPS.map((s) => s.isDone(st));
  const doneCount = doneFlags.filter(Boolean).length;
  const firstIncomplete = doneFlags.findIndex((d) => !d);
  const allDone = firstIncomplete === -1;
  const activeIdx = allDone ? MAINLINE_STEPS.length - 1 : firstIncomplete;
  return {
    doneFlags,
    doneCount,
    allDone,
    activeIdx,
    activeStep: MAINLINE_STEPS[activeIdx],
  };
}

function defaultState() {
  return {
    shards: [],
    abyssParts: [],   // ["AB", "Y", "SS"]
    clues: [],        // { id, title, detail, source }
    locations: ["index", "climate", "cameras", "vault", "decoder"],
    endings: [],      // ["A","B","C","D"]
    readArchives: [], // [1,2,3...]
    solved: {},       // { climate: true, cam3: true, radio: true, power: true, sector404: true, abyss: true }
    playerName: "",
  };
}

function loadState() {
  let st = defaultState();
  try {
    const raw = localStorage.getItem(ORCUS_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      st = Object.assign(st, parsed);
    } else {
      // 兼容迁移旧版 v1 残片
      const old = localStorage.getItem(ORCUS_SHARD_KEY);
      if (old) {
        const arr = JSON.parse(old);
        if (Array.isArray(arr)) st.shards = arr.filter((x) => ORCUS_SHARDS.includes(x));
      }
    }
  } catch (e) {}
  // 保证公开页面总在 locations
  ["index", "climate", "cameras", "vault", "decoder"].forEach((k) => {
    if (!st.locations.includes(k)) st.locations.push(k);
  });
  return st;
}

function saveState(st) {
  // 确保主线当前目标及已完成步骤对应的页面在导航中已解锁
  const mp = getMainlineProgress(st);
  const curTargetKey = mp.activeStep.key;
  if (LOCATIONS_META[curTargetKey] && !st.locations.includes(curTargetKey)) {
    st.locations.push(curTargetKey);
  }
  MAINLINE_STEPS.forEach((step, idx) => {
    if (mp.doneFlags[idx] && LOCATIONS_META[step.key] && !st.locations.includes(step.key)) {
      st.locations.push(step.key);
    }
  });
  try {
    localStorage.setItem(ORCUS_STATE_KEY, JSON.stringify(st));
    localStorage.setItem(ORCUS_SHARD_KEY, JSON.stringify(st.shards));
  } catch (e) {}
  renderProgress();
  renderMainlineBar(true);
  renderNotebookIfOpen();
  updateHudCount();
}

/* --- Toast 通知 --- */
function showToast(title, body, kind = "info") {
  let stack = document.getElementById("toastStack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "toastStack";
    document.body.appendChild(stack);
  }
  const el = document.createElement("div");
  el.className = "toast " + kind;
  el.innerHTML = `<div class="t-title">${title}</div><div>${body}</div>`;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.transition = "opacity .35s, transform .35s";
    el.style.opacity = "0";
    el.style.transform = "translateY(8px)";
    setTimeout(() => el.remove(), 380);
  }, 4200);
}

/* --- 公共状态操作 API --- */
function getShards() { return loadState().shards; }

function collectShard(letter, silent = false) {
  const st = loadState();
  if (ORCUS_SHARDS.includes(letter) && !st.shards.includes(letter)) {
    st.shards.push(letter);
    saveState(st);
    if (!silent) {
      sfx.shard();
      showToast(`🧩 收集到档案残片 [${letter}]`, `当前进度：${st.shards.length} / 5。已记入调查笔记。`, "shard");
    }
    return true;
  }
  renderProgress();
  return false;
}

function addClue(id, title, detail, source = "", silent = false) {
  const st = loadState();
  if (st.clues.some((c) => c.id === id)) return false;
  st.clues.push({ id, title, detail, source });
  saveState(st);
  if (!silent) {
    sfx.ok();
    showToast(`📌 新线索：${title}`, detail, "info");
  }
  return true;
}

function addAbyssPart(part, source = "") {
  const st = loadState();
  if (!st.abyssParts.includes(part)) {
    st.abyssParts.push(part);
    saveState(st);
    sfx.shard();
    showToast(`🔮 发现第零层口令碎片 [${part}]`, `来源：${source}（集齐 3 段可解封档案库 #00）`, "secret");
    return true;
  }
  return false;
}

function discoverLocation(key, silent = true) {
  if (!LOCATIONS_META[key]) return false;
  const st = loadState();
  if (!st.locations.includes(key)) {
    st.locations.push(key);
    saveState(st);
    if (!silent) {
      showToast(`🗺️ 解锁新区域：${LOCATIONS_META[key].title}`, `已在调查笔记中添加快速跳转入口。`, "info");
    }
    return true;
  }
  return false;
}

function markSolved(key) {
  const st = loadState();
  if (!st.solved[key]) {
    st.solved[key] = true;
    saveState(st);
  }
}

function unlockEnding(id) {
  const st = loadState();
  if (ENDINGS_META[id] && !st.endings.includes(id)) {
    st.endings.push(id);
    saveState(st);
    sfx.shard();
    showToast(`🏁 解锁结局：${ENDINGS_META[id].title}`, ENDINGS_META[id].desc, "secret");
    return true;
  }
  return false;
}

function markArchiveRead(num) {
  const st = loadState();
  if (!st.readArchives.includes(num)) {
    st.readArchives.push(num);
    saveState(st);
  }
}

function resetProgress() {
  try {
    localStorage.removeItem(ORCUS_STATE_KEY);
    localStorage.removeItem(ORCUS_SHARD_KEY);
    Object.keys(sessionStorage).forEach((k) => {
      if (k.startsWith("orcus.")) sessionStorage.removeItem(k);
    });
  } catch (e) {}
  renderProgress();
  renderMainlineBar(false);
  renderNotebookIfOpen();
  updateHudCount();
  showToast("♻️ 进度已重置", "所有残片、线索与引导状态已清空。", "warn");
}

function renderProgress() {
  const collected = getShards();
  document.querySelectorAll("[data-progress]").forEach((el) => {
    let html = "";
    ORCUS_SHARDS.forEach((l) => {
      const has = collected.includes(l);
      html += '<span class="shard' + (has ? " got" : "") + '">' + (has ? l : "·") + "</span>";
    });
    el.innerHTML = html;
  });
  document.querySelectorAll("[data-progress-count]").forEach((el) => {
    el.textContent = collected.length + " / " + ORCUS_SHARDS.length;
  });
}

function updateHudCount() {
  const st = loadState();
  document.querySelectorAll("[data-clue-count]").forEach((el) => {
    el.textContent = st.clues.length;
  });
}

/* --- 控制台彩蛋 --- */
function consoleEgg(msg) {
  console.log(
    "%cORCUS STATION %c// INTERNAL TERMINAL 07",
    "color:#46d0e0;font-weight:bold;font-size:14px",
    "color:#64788a;font-size:12px"
  );
  console.log("%c" + msg, "color:#4fd67a;font-size:13px");
}

/* --- 三级提示系统 --- */
function initHints() {
  document.querySelectorAll(".hint-box").forEach((box) => {
    box.querySelectorAll(".hint-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        const level = +btn.dataset.level;
        box.querySelectorAll(".hint-text").forEach((t) => {
          if (+t.dataset.level <= level) t.classList.add("show");
        });
        box.querySelectorAll(".hint-btn").forEach((b) => {
          if (+b.dataset.level <= level) b.classList.add("used");
        });
      });
    });
  });
}

/* --- 涂黑文字支持点击切换（移动端友好） --- */
function initRedacted() {
  document.querySelectorAll(".redacted").forEach((el) => {
    el.addEventListener("click", () => {
      el.classList.toggle("revealed");
      sfx.click();
    });
  });
}

/* --- 持续倒退的系统时钟 --- */
function initBackClock() {
  const els = document.querySelectorAll("#clock, .back-clock");
  if (!els.length) return;
  let secs = parseInt(sessionStorage.getItem("orcus.clock.sec") || "86399", 10);
  if (isNaN(secs) || secs < 0) secs = 86399;
  const pad = (n) => String(n).padStart(2, "0");
  const fmt = (s) => {
    const h = Math.floor(s / 3600) % 24;
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${pad(h)}:${pad(m)}:${pad(sec)}`;
  };
  const tick = () => {
    els.forEach((e) => { e.textContent = fmt(secs); });
    secs = secs <= 0 ? 86399 : secs - 1;
    try { sessionStorage.setItem("orcus.clock.sec", String(secs)); } catch (e) {}
  };
  tick();
  setInterval(tick, 1000);
}

/* --- 自动识别当前页并登记已发现位置 --- */
function registerCurrentPage() {
  const file = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/i, "") || "index";
  if (LOCATIONS_META[file]) discoverLocation(file, true);
}

/* --- 顶部快捷栏 + 调查笔记抽屉 + 交互式终端 CLI --- */
let _notebookTab = "progress";
let _cliHistory = [];
let _cliHistIdx = -1;

function injectGlobalHUD() {
  const topbar = document.querySelector(".topbar");
  if (topbar && !topbar.querySelector(".hud-tools")) {
    const tools = document.createElement("div");
    tools.className = "hud-tools";
    tools.innerHTML = `
      <button type="button" class="hud-btn" data-ambient-btn title="切换极地环境音">🔇 环境音</button>
      <button type="button" class="hud-btn" id="openNotebookBtn" title="打开调查笔记与线索板">📋 笔记 <span class="pill" data-clue-count>0</span></button>
      <button type="button" class="hud-btn" id="openCliBtn" title="打开终端命令行 (快捷键 \`)">&gt;_ 终端</button>
    `;
    topbar.appendChild(tools);
    tools.querySelector("[data-ambient-btn]").addEventListener("click", () => {
      ambient.toggle();
      sfx.click();
    });
    tools.querySelector("#openNotebookBtn").addEventListener("click", () => { sfx.click(); openNotebook(); });
    tools.querySelector("#openCliBtn").addEventListener("click", () => { sfx.click(); openCli(); });
  }

  // 笔记抽屉 DOM
  if (!document.getElementById("notebookDrawer")) {
    const bd = document.createElement("div");
    bd.id = "notebookBackdrop";
    bd.className = "drawer-backdrop";
    bd.addEventListener("click", closeNotebook);

    const dr = document.createElement("aside");
    dr.id = "notebookDrawer";
    dr.className = "drawer";
    dr.innerHTML = `
      <div class="drawer-head">
        <span class="drawer-title">📋 调查笔记 // TERM-07</span>
        <button type="button" class="hud-btn" id="closeNotebookBtn">✕ 关闭</button>
      </div>
      <div style="padding:10px 18px 0;">
        <div class="tabs" id="nbTabs" style="margin-bottom:0;">
          <button type="button" class="tab-btn active" data-nbtab="progress">进度</button>
          <button type="button" class="tab-btn" data-nbtab="clues">线索</button>
          <button type="button" class="tab-btn" data-nbtab="map">站内导航</button>
          <button type="button" class="tab-btn" data-nbtab="endings">结局</button>
        </div>
      </div>
      <div class="drawer-body" id="nbBody"></div>
      <div class="drawer-foot">
        <span id="nbSummary">调查进行中</span>
        <button type="button" class="danger" id="nbResetBtn" style="padding:5px 10px;font-size:11px;">重置存档</button>
      </div>
    `;
    document.body.appendChild(bd);
    document.body.appendChild(dr);

    dr.querySelector("#closeNotebookBtn").addEventListener("click", closeNotebook);
    dr.querySelectorAll("[data-nbtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sfx.click();
        _notebookTab = btn.dataset.nbtab;
        dr.querySelectorAll("[data-nbtab]").forEach((b) => b.classList.toggle("active", b === btn));
        renderNotebook();
      });
    });
    dr.querySelector("#nbResetBtn").addEventListener("click", () => {
      if (confirm("确定要清空所有档案残片、已发现线索、解锁区域与结局记录吗？")) {
        resetProgress();
      }
    });
  }

  // 命令行弹窗 DOM
  if (!document.getElementById("cliBackdrop")) {
    const wrap = document.createElement("div");
    wrap.id = "cliBackdrop";
    wrap.className = "cli-backdrop";
    wrap.innerHTML = `
      <div class="cli-win" role="dialog" aria-label="ORCUS 终端命令行">
        <div class="cli-head">
          <span>ORCUS-OS v4.07 // DIRECT SHELL (输入 help 查看指令)</span>
          <button type="button" class="hud-btn" id="closeCliBtn">✕ ESC</button>
        </div>
        <div class="cli-out" id="cliOut"></div>
        <div class="cli-chips">
          <button type="button" class="cli-chip" data-cmd="help">help</button>
          <button type="button" class="cli-chip" data-cmd="status">status</button>
          <button type="button" class="cli-chip" data-cmd="ls">ls</button>
          <button type="button" class="cli-chip" data-cmd="ping 40m">ping 40m</button>
          <button type="button" class="cli-chip" data-cmd="scan">scan</button>
          <button type="button" class="cli-chip" data-cmd="morse HELP">morse HELP</button>
        </div>
        <div class="cli-input-row">
          <span class="cli-prompt">term07@orcus:~$</span>
          <input type="text" id="cliInput" placeholder="输入命令，如 open radio / cat readme / ascii 67 65 77 51" autocomplete="off">
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    wrap.addEventListener("click", (e) => { if (e.target === wrap) closeCli(); });
    wrap.querySelector("#closeCliBtn").addEventListener("click", closeCli);
    wrap.querySelectorAll(".cli-chip").forEach((c) => {
      c.addEventListener("click", () => runCliCommand(c.dataset.cmd));
    });
    const inp = wrap.querySelector("#cliInput");
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const v = inp.value.trim();
        inp.value = "";
        if (v) runCliCommand(v);
      } else if (e.key === "ArrowUp") {
        if (_cliHistory.length) {
          _cliHistIdx = Math.max(0, _cliHistIdx - 1);
          inp.value = _cliHistory[_cliHistIdx] || "";
        }
        e.preventDefault();
      } else if (e.key === "ArrowDown") {
        if (_cliHistory.length) {
          _cliHistIdx = Math.min(_cliHistory.length, _cliHistIdx + 1);
          inp.value = _cliHistory[_cliHistIdx] || "";
        }
        e.preventDefault();
      }
    });
    cliPrint("ORCUS STATION INTERNAL SHELL [Build 2019.07.03]\n键入 help 查看可用命令。支持直接跳转模块、摩尔斯/凯撒/ASCII 解码及底层探测。\n");
  }

  // 全局快捷键：Esc 关闭弹窗，反引号 ` 打开终端
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeCli();
      closeNotebook();
    } else if (e.key === "`" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      const open = document.getElementById("cliBackdrop")?.classList.contains("open");
      if (open) closeCli(); else openCli();
    }
  });

  updateHudCount();
  updateAmbientButtons();
}

/* --- 全局 8 步主线调查追踪栏 (#mainlineBar) --- */
let _lastMainlineStepKey = null;

function injectMainlineBar() {
  if (document.getElementById("mainlineBar")) return;
  const bar = document.createElement("section");
  bar.id = "mainlineBar";
  bar.setAttribute("aria-label", "主线调查追踪栏");
  const statusbar = document.querySelector(".statusbar");
  const topbar = document.querySelector(".topbar");
  const mainWrap = document.querySelector("main.wrap");
  if (statusbar && statusbar.parentNode) {
    statusbar.parentNode.insertBefore(bar, statusbar.nextSibling);
  } else if (topbar && topbar.parentNode) {
    topbar.parentNode.insertBefore(bar, topbar.nextSibling);
  } else if (mainWrap && mainWrap.parentNode) {
    mainWrap.parentNode.insertBefore(bar, mainWrap);
  } else {
    document.body.prepend(bar);
  }
  renderMainlineBar(false);
}

function renderMainlineBar(fromStateChange = false) {
  const bar = document.getElementById("mainlineBar");
  if (!bar) return;
  const st = loadState();
  const mp = getMainlineProgress(st);
  const curPage = getCurrentPageKey();
  const collapsed = sessionStorage.getItem("orcus.ml.collapsed") === "1";
  bar.classList.toggle("ml-collapsed", collapsed);

  const stepSignature = (mp.allDone ? "ALL_DONE" : mp.activeStep.id) + ":" + mp.doneCount;
  const advanced = fromStateChange && _lastMainlineStepKey !== null && _lastMainlineStepKey !== stepSignature;
  _lastMainlineStepKey = stepSignature;

  const badgeText = mp.allDone
    ? "🏁 主线已通关 · 8 / 8 步"
    : `🎯 主线追踪 · 第 ${mp.activeStep.num} / 8 步`;

  const pillsHtml = MAINLINE_STEPS.map((step, idx) => {
    const isDone = mp.doneFlags[idx];
    const isActive = !mp.allDone && idx === mp.activeIdx;
    const circle = STEP_CIRCLES[idx] || String(step.num);
    if (isDone) {
      return `<a class="ml-step done" href="${step.page}" title="第 ${step.num} 步：${step.title}（已完成，点击重访）">✓${step.num}</a>`;
    }
    if (isActive) {
      const targetHref = step.key === "vault" && curPage === "final" ? "final.html?key=ORCUS" : step.page;
      return `<a class="ml-step active" href="${targetHref}" title="第 ${step.num} 步：${step.title}（当前主线目标）">▶${circle}</a>`;
    }
    return `<span class="ml-step locked" title="第 ${step.num} 步：${step.title}（完成前置步骤解锁）">${circle}</span>`;
  }).join("");

  let msgHtml = "";
  let ctaHtml = "";

  if (mp.allDone) {
    msgHtml = `<span class="ml-tag ok">✓ 主线完结</span>${MAINLINE_STEPS[7].nextHint}`;
    if (curPage === "final") {
      ctaHtml = `<a class="ml-cta" href="vault.html">▶ 前往档案库查看 #00 支线 →</a>`;
    } else {
      ctaHtml = `<a class="ml-cta" href="final.html?key=ORCUS">▶ 重返终章体验其余结局 →</a>`;
    }
  } else if (mp.activeIdx === 7 && curPage === "final") {
    msgHtml = `<span class="ml-tag">当前目标</span>输入你的名字听取冰下敲击，并在最终决断控制台选择结局。`;
  } else if (curPage === mp.activeStep.key) {
    msgHtml = `<span class="ml-tag">当前目标</span>${mp.activeStep.action}`;
  } else if (mp.activeIdx > 0 && curPage === MAINLINE_STEPS[mp.activeIdx - 1].key) {
    const prevStep = MAINLINE_STEPS[mp.activeIdx - 1];
    msgHtml = `<span class="ml-tag ok">✓ 本步已完成</span>${prevStep.nextHint}`;
    ctaHtml = `<a class="ml-cta" href="${mp.activeStep.page}" data-ml-cta="${mp.activeStep.key}">▶ 前往主线下一站：${mp.activeStep.locName} →</a>`;
  } else {
    msgHtml = `<span class="ml-tag next">主线指引</span>第 ${mp.activeStep.num} 步「${mp.activeStep.title}」：${mp.activeStep.action}`;
    ctaHtml = `<a class="ml-cta" href="${mp.activeStep.page}" data-ml-cta="${mp.activeStep.key}">▶ 前往主线下一站：${mp.activeStep.locName} →</a>`;
  }

  bar.innerHTML = `
    <div class="ml-inner">
      <div class="ml-top">
        <span class="ml-badge ${mp.allDone ? "done" : ""}">${badgeText}</span>
        <div class="ml-stepper">${pillsHtml}</div>
        <div class="ml-right">
          <button type="button" class="ml-side-pill" id="mlSidePill" title="查看主线与支线进度">🔮 支线探索 ABYSS (${st.abyssParts.length}/3)</button>
          <button type="button" class="ml-toggle" id="mlToggleBtn">${collapsed ? "▸ 展开" : "▾ 收起"}</button>
        </div>
      </div>
      <div class="ml-body">
        <div class="ml-msg">${msgHtml}</div>
        ${ctaHtml}
      </div>
    </div>
  `;

  bar.querySelector("#mlSidePill")?.addEventListener("click", () => {
    sfx.click();
    openNotebook("progress");
  });
  bar.querySelector("#mlToggleBtn")?.addEventListener("click", () => {
    sfx.click();
    const nowCollapsed = !bar.classList.contains("ml-collapsed");
    bar.classList.toggle("ml-collapsed", nowCollapsed);
    try { sessionStorage.setItem("orcus.ml.collapsed", nowCollapsed ? "1" : "0"); } catch (e) {}
    const btn = bar.querySelector("#mlToggleBtn");
    if (btn) btn.textContent = nowCollapsed ? "▸ 展开" : "▾ 收起";
  });
  const ctaEl = bar.querySelector("[data-ml-cta]");
  if (ctaEl) {
    ctaEl.addEventListener("click", () => {
      const targetKey = ctaEl.getAttribute("data-ml-cta");
      if (targetKey && LOCATIONS_META[targetKey]) discoverLocation(targetKey, true);
    });
  }

  if (advanced) {
    bar.classList.remove("ml-pulse");
    void bar.offsetWidth;
    bar.classList.add("ml-pulse");
    setTimeout(() => bar.classList.remove("ml-pulse"), 1800);
  }
}

function openNotebook(tab) {
  if (tab) {
    _notebookTab = tab;
    const dr = document.getElementById("notebookDrawer");
    if (dr) {
      dr.querySelectorAll("[data-nbtab]").forEach((b) => b.classList.toggle("active", b.dataset.nbtab === tab));
    }
  }
  document.getElementById("notebookBackdrop")?.classList.add("open");
  document.getElementById("notebookDrawer")?.classList.add("open");
  renderNotebook();
}
function closeNotebook() {
  document.getElementById("notebookBackdrop")?.classList.remove("open");
  document.getElementById("notebookDrawer")?.classList.remove("open");
}
function renderNotebookIfOpen() {
  if (document.getElementById("notebookDrawer")?.classList.contains("open")) renderNotebook();
}

function renderNotebook() {
  const body = document.getElementById("nbBody");
  const sum = document.getElementById("nbSummary");
  if (!body) return;
  const st = loadState();
  if (sum) {
    sum.textContent = `残片 ${st.shards.length}/5 · 线索 ${st.clues.length} · 结局 ${st.endings.length}/4`;
  }

  if (_notebookTab === "progress") {
    const mp = getMainlineProgress(st);
    const slots = ORCUS_SHARDS.map((ch, idx) => {
      const has = st.shards.includes(ch);
      return `<div class="shard-slot ${has ? "got" : ""}">${has ? ch : "?"}<small>#${idx + 1}</small></div>`;
    }).join("");

    const stepListHtml = MAINLINE_STEPS.map((step, idx) => {
      const isDone = mp.doneFlags[idx];
      const isActive = !mp.allDone && idx === mp.activeIdx;
      const cls = isDone ? "done" : isActive ? "active" : "locked";
      const icon = isDone ? "✓" : isActive ? "▶" : "○";
      const statusText = isDone ? "已完成 · 点击重访" : isActive ? "当前主线目标 · 点击前往" : "完成前置步骤解锁";
      if (isDone || isActive) {
        return `<a class="nb-step-item ${cls}" href="${step.page}"><span class="nb-step-icon">${icon}</span><span><b>第 ${step.num} 步 · ${step.title}</b><span class="nb-step-sub">${statusText}</span></span></a>`;
      }
      return `<div class="nb-step-item ${cls}"><span class="nb-step-icon">${icon}</span><span><b>第 ${step.num} 步 · ${step.title}</b><span class="nb-step-sub">${statusText}</span></span></div>`;
    }).join("");

    const abyssItems = [
      { key: "AB", loc: "survey", name: "建站勘察 · ORC-SRV-014", url: "survey.html", hint: "提示：主控台「关于奥库斯站」内有勘察记录入口" },
      { key: "Y", loc: "medical", name: "医务室 · 伊藤医师病历", url: "medical.html", hint: "提示：可从通讯记录 149.168 MHz、员工档案伊藤卷宗或档案库 #05 发现" },
      { key: "SS", loc: "borehole", name: "07号钻井 · 冷库暗门", url: "borehole.html", hint: "提示：可从电源管理 A4 异常暗载、通讯记录 151.404 MHz 或档案库 #01 发现" },
    ];
    const abyssSlots = abyssItems.map((item) => {
      const has = st.abyssParts.includes(item.key);
      return `<div class="shard-slot ${has ? "got" : ""}" style="${has ? "border-color:var(--purple);color:var(--purple);text-shadow:0 0 10px rgba(167,139,250,0.6);" : ""}">${has ? item.key : "··"}<small>${item.key}</small></div>`;
    }).join("");

    const sideLocationsHtml = abyssItems.map((item) => {
      const got = st.abyssParts.includes(item.key);
      const unlocked = st.locations.includes(item.loc) || got;
      if (unlocked) {
        return `<a class="nb-side-item" href="${item.url}"><span><b>${item.name}</b><span class="nb-side-hint">${got ? "已回收封存碎片 [" + item.key + "]" : "已发现区域 · 点击探索获取 [" + item.key + "]"}</span></span><span class="${got ? "green" : "purple"}">${got ? "✓ " + item.key : "前往 →"}</span></a>`;
      }
      return `<div class="nb-side-item locked"><span><b>??? · 碎片 [${item.key}]</b><span class="nb-side-hint">${item.hint}</span></span><span class="faint">未发现</span></div>`;
    }).join("");

    const readNormalCount = st.readArchives.filter((n) => n >= 1 && n <= 6).length;
    const bonusDossiers = [
      { loc: "kovach", name: "科瓦奇手写研究本", url: "kovach.html", hint: "员工档案中查阅科瓦奇私人物品，或提取 CAM-05 LSB" },
      { loc: "testimony", name: "幸存者撤离听证会笔录", url: "testimony.html", hint: "在终章结案报告或档案深层探索中解锁" },
    ].map((d) => {
      const unlocked = st.locations.includes(d.loc);
      if (unlocked) {
        return `<a class="nb-side-item" href="${d.url}"><span><b>${d.name}</b><span class="nb-side-hint">补充剧情档案 · 点击查阅</span></span><span class="cyan">查阅 →</span></a>`;
      }
      return `<div class="nb-side-item locked"><span><b>${d.name}</b><span class="nb-side-hint">提示：${d.hint}</span></span><span class="faint">未发现</span></div>`;
    }).join("");

    const pct = Math.min(100, Math.round(
      ((st.shards.length * 10) + (st.abyssParts.length * 8) + Math.min(st.clues.length, 10) * 2 + (st.endings.length * 1.5))
    ));
    body.innerHTML = `
      <div class="nb-section-title" style="margin-top:2px;">
        <span>【主线流程 · 8 步追踪】</span>
        <span class="green">${mp.doneCount} / 8</span>
      </div>
      <div class="dim" style="font-size:11.5px;">主线档案残片（集齐拼出第 7 号档案密钥 ORCUS）</div>
      <div class="shard-row">${slots}</div>
      <div class="nb-step-list">${stepListHtml}</div>

      <div class="nb-section-title side">
        <span>【自主支线 · 深层真相（可选）】</span>
        <span class="purple">ABYSS ${st.abyssParts.length} / 3</span>
      </div>
      <div class="nb-side-note">支线探索<strong>不阻塞</strong>主线通关；集齐三枚 ABYSS 碎片可解封档案库 #00 并解锁真结局 D。</div>
      <div class="shard-row">${abyssSlots}</div>
      <div class="nb-side-list">
        ${sideLocationsHtml}
        <a class="nb-side-item" href="vault.html"><span><b>档案库内部卷宗 #01–#06</b><span class="nb-side-hint">已阅 ${readNormalCount} / 6 份 · 含多处隐藏区域坐标</span></span><span class="cyan">查阅 →</span></a>
        ${bonusDossiers}
      </div>

      <div class="panel" style="padding:12px 14px;margin-top:14px;">
        <div class="dim" style="font-size:12px;">整体调查同步率：<span class="cyan">${pct}%</span></div>
        <div class="meter"><div class="meter-fill green" style="width:${pct}%"></div></div>
        <div class="faint" style="font-size:12px;margin-top:8px;line-height:1.7;">
          · 已解锁站内区域：${st.locations.length} / ${Object.keys(LOCATIONS_META).length}<br>
          · 已阅档案库卷宗：${st.readArchives.length} / 7<br>
          · 已触发终章结局：${st.endings.length} / 4
        </div>
      </div>
    `;
  } else if (_notebookTab === "clues") {
    if (!st.clues.length) {
      body.innerHTML = `<div class="dim" style="padding:20px 0;text-align:center;">暂未记录线索。<br><span class="faint">试着查看主控台的涂黑日志、分析气象异常读数，或提亮监控画面。</span></div>`;
    } else {
      body.innerHTML = st.clues.slice().reverse().map((c) => `
        <div class="clue-item">
          <div class="clue-top"><span>📌 ${c.title}</span><span class="faint">${c.source || ""}</span></div>
          <div class="clue-body">${c.detail}</div>
        </div>
      `).join("");
    }
  } else if (_notebookTab === "map") {
    const cards = Object.entries(LOCATIONS_META).map(([key, meta]) => {
      const unlocked = st.locations.includes(key) || (key === "final" && st.shards.length === 5);
      if (unlocked) {
        return `<a class="loc-link" href="${meta.url}"><span>${meta.title}</span><span class="loc-sub">${meta.sub}</span></a>`;
      }
      return `<div class="loc-link locked"><span>??? [未发现]</span><span class="loc-sub">继续调查站内线索以解锁</span></div>`;
    }).join("");
    body.innerHTML = `
      <div class="dim" style="font-size:12px;margin-bottom:10px;">已接入的奥库斯站子系统（点击直达）：</div>
      <div class="loc-grid">${cards}</div>
    `;
  } else if (_notebookTab === "endings") {
    body.innerHTML = Object.entries(ENDINGS_META).map(([id, m]) => {
      const got = st.endings.includes(id);
      return `
        <div class="clue-item" style="${got ? "border-color:var(--purple);" : "opacity:0.55;border-style:dashed;"}">
          <div class="clue-top"><span style="color:${got ? "var(--purple)" : "var(--dim)"};">${got ? "★ " + m.title : "☆ 结局 " + id + " · 未解锁"}</span></div>
          <div class="clue-body">${got ? m.desc : "在解开第 7 号档案后，做出不同的最终决断或解封深层线索。"}</div>
        </div>
      `;
    }).join("");
  }
}

/* --- 终端 CLI 引擎 --- */
function openCli() {
  const bd = document.getElementById("cliBackdrop");
  if (!bd) return;
  bd.classList.add("open");
  setTimeout(() => document.getElementById("cliInput")?.focus(), 40);
}
function closeCli() {
  document.getElementById("cliBackdrop")?.classList.remove("open");
}
function cliPrint(text, cls = "") {
  const out = document.getElementById("cliOut");
  if (!out) return;
  const div = document.createElement("div");
  if (cls) div.className = cls;
  div.textContent = text;
  out.appendChild(div);
  out.scrollTop = out.scrollHeight;
}

function runCliCommand(raw) {
  sfx.click();
  _cliHistory.push(raw);
  _cliHistIdx = _cliHistory.length;
  cliPrint("term07@orcus:~$ " + raw, "cyan");

  const parts = raw.trim().split(/\s+/);
  const cmd = (parts[0] || "").toLowerCase();
  const args = parts.slice(1);
  const st = loadState();

  if (cmd === "help" || cmd === "?") {
    cliPrint(
      "可用指令:\n" +
      "  status               查看当前残片、线索与系统状态\n" +
      "  ls                   列出当前已知的站内终端模块\n" +
      "  open <模块名>        跳转页面（如 open radio / open borehole / open 404）\n" +
      "  cat <文件名>         读取终端本地便签（readme / directive / memo）\n" +
      "  ascii <数字...>      将十进制 ASCII 码转为字符（例: ascii 67 65 77 51）\n" +
      "  caesar <偏移> <密文> 凯撒移位解码（例: caesar -3 SHUVRQQHO）\n" +
      "  morse <文本>         转成摩尔斯码并敲击播放\n" +
      "  unmorse <点划>       将摩尔斯码翻译回字母（例: unmorse -.-. .- --）\n" +
      "  ping [40m|lake]      向冰下传感器发送回波探测\n" +
      "  scan                 扫描当前站内异常频率与耗电端口\n" +
      "  whoami               查看当前接入身份\n" +
      "  clear                清屏"
    );
  } else if (cmd === "clear" || cmd === "cls") {
    const out = document.getElementById("cliOut");
    if (out) out.innerHTML = "";
  } else if (cmd === "status") {
    cliPrint(
      `[终端 07 状态]\n` +
      `  已收集主线残片 : ${st.shards.length ? st.shards.join(" ") : "(无)"} (${st.shards.length}/5)\n` +
      `  第零层口令碎片 : ${st.abyssParts.length ? st.abyssParts.join(" + ") : "(无)"} (${st.abyssParts.length}/3)\n` +
      `  已记录调查线索 : ${st.clues.length} 条\n` +
      `  已解锁结局     : ${st.endings.length ? st.endings.join(", ") : "(无)"} (${st.endings.length}/4)\n` +
      `  冰下声学基频   : 168.0 Hz (相位锁定)`
    );
  } else if (cmd === "ls") {
    const lines = st.locations.map((k) => {
      const m = LOCATIONS_META[k];
      return `  /${m.url.padEnd(16)} — ${m.title} (${m.sub})`;
    });
    cliPrint("已发现模块:\n" + lines.join("\n") + "\n提示：即使未列出的隐藏模块，只要知道名字也可直接 open <名称> 访问。");
  } else if (cmd === "open" || cmd === "cd" || cmd === "goto") {
    const target = (args[0] || "").toLowerCase().replace(/^\/|\.html$/g, "");
    if (!target) { cliPrint("用法: open <模块名>，例如 open radio", "amber"); return; }
    if (LOCATIONS_META[target]) {
      discoverLocation(target, true);
      cliPrint(`正在路由至 ${LOCATIONS_META[target].title} (${LOCATIONS_META[target].url})...`, "green");
      setTimeout(() => { location.href = LOCATIONS_META[target].url; }, 350);
    } else {
      cliPrint(`错误：未找到模块 "${target}"。若要检查失落扇区，请尝试 open 404。`, "red");
      sfx.err();
    }
  } else if (cmd === "cat") {
    const f = (args[0] || "").toLowerCase();
    if (f === "readme" || f === "readme.txt") {
      cliPrint("[readme.txt]\n给接班人：\n如果主屏时钟开始倒走，不要重启 NTP。\n先查 07-03 的最低温，再去 3 号摄像头提亮画面。\n如果你听见地板下面有敲击，把耳机摘下来。—— J·奥科纳");
    } else if (f === "directive" || f === "07") {
      cliPrint("[DIRECTIVE-07 // 残片]\n极地委员会加密令：若深渊湖声学信号出现「语义自指」或「呼唤站员私名」，\n立即执行静默隔离，封存冷库 07 号竖井（/borehole.html），禁止任何形式的回传。", "amber");
      discoverLocation("borehole", false);
      addClue("cli-directive", "终端隐藏指令：冷库 07 号竖井", "通过 CLI 读取到《第07号静默令》残片，提到冷库下方的 07 号竖井（borehole.html）。", "TERM-07");
    } else if (f === "memo") {
      cliPrint("[memo.log — 伊藤医师]\n六个人的静息心电图出现微弱相位同步，频率恰好是 168Hz 的 1/140。\n我把完整病历锁在 /medical.html 里了。不要让林德伯格删掉它。");
      discoverLocation("medical", false);
    } else {
      cliPrint("本地可读文件: readme, directive, memo\n用法: cat readme", "dim");
    }
  } else if (cmd === "ascii") {
    if (!args.length) { cliPrint("用法: ascii 67 65 77 51", "amber"); return; }
    const out = args.map((n) => {
      const code = parseInt(n, 10);
      return isNaN(code) ? "?" : String.fromCharCode(code);
    }).join("");
    cliPrint("ASCII 解码结果 => " + out, "green");
    sfx.ok();
  } else if (cmd === "caesar") {
    const shift = parseInt(args[0], 10);
    const txt = args.slice(1).join(" ");
    if (isNaN(shift) || !txt) { cliPrint("用法: caesar -3 SHUVRQQHO", "amber"); return; }
    const res = txt.replace(/[a-zA-Z]/g, (ch) => {
      const base = ch >= "a" ? 97 : 65;
      return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
    });
    cliPrint(`凯撒偏移 (${shift}) => ${res}`, "green");
    sfx.ok();
  } else if (cmd === "morse") {
    const txt = args.join(" ");
    if (!txt) { cliPrint("用法: morse CAM 3", "amber"); return; }
    cliPrint("摩尔斯 => " + textToMorse(txt), "green");
    playMorse(txt).catch(() => {});
  } else if (cmd === "unmorse") {
    const code = args.join(" ");
    if (!code) { cliPrint("用法: unmorse -.-. .- --", "amber"); return; }
    cliPrint("译文 => " + morseToText(code), "green");
  } else if (cmd === "ping") {
    sfx.knock(0.12, 168);
    cliPrint("PING sub-glacial-07 (depth 40.0m): 168Hz pulse sent...");
    setTimeout(() => {
      sfx.knock(0.09, 168);
      setTimeout(() => sfx.knock(0.22, 168), 160);
      cliPrint("REPLY from 40.0m: time=0.333ms [WARNING: 回波早于声速极限到达]", "red");
    }, 550);
  } else if (cmd === "scan") {
    sfx.staticBurst(0.2);
    cliPrint(
      "[站内异常扫描完成]\n" +
      "  · VHF 147.350 MHz : 截获重复加密报文 (radio)\n" +
      "  · VHF 149.168 MHz : 168Hz 异常回声 (medical)\n" +
      "  · VHF 151.404 MHz : 2009 幽灵信标 (borehole)\n" +
      "  · 配电辅路 COLD-07: 未授权持续耗电 4.2 kW\n" +
      "  · 文件系统扇区 404: 发现 3 块未覆写内存残片"
    );
  } else if (cmd === "whoami") {
    const name = st.playerName || "未登记接班人 (VISITOR-07)";
    cliPrint(`uid=07(${name}) groups=watchers,listening_post\n警告：冰下回波已记录你的键盘敲击间隔。`, "amber");
  } else if (cmd === "knock") {
    playMorse("HERE").catch(() => {});
    cliPrint("...... 冰面下方回敲了四下 (.... . .-. . = HERE)。别再敲了。", "red");
  } else if (cmd === "kovach" || cmd === "7341") {
    cliPrint("A·科瓦奇 [ORC-7341] — 最后一次打卡：07-03 05:50 气闸门外。\n他的移动记录仪里只剩空白音频，但 168Hz 载波里依然混着他的呼吸声。", "amber");
  } else if (cmd === "orcus") {
    cliPrint("ORCUS — 罗马神话中的冥界与誓言之神。也是第 7 号档案的开启密钥。", "cyan");
  } else if (cmd === "abyss") {
    cliPrint("ABYSS — 冰下 3,740 米的深渊湖。在档案库输入该词可尝试解封 #00 号卷宗。", "purple");
  } else if (cmd === "03:33:33") {
    sfx.staticBurst(0.25);
    cliPrint("CAM-03 冻结时刻。那不是冰裂，是冰层下面的东西把脸贴了上来。", "red");
  } else if (cmd === "reset") {
    if (confirm("确定要重置所有调查进度？")) resetProgress();
  } else {
    cliPrint(`未知命令: "${cmd}"。输入 help 查看可用指令。`, "dim");
  }
}

/* --- 氛围过渡页组件（支持点击跳过/加速） --- */
function initBoot(config) {
  const cfg = config || {};
  const skipKey = cfg.key || "orcus.boot.default";
  const bootEl = document.getElementById("boot");
  if (!bootEl) return;

  if (sessionStorage.getItem(skipKey) === "1") {
    bootEl.style.display = "none";
    document.body.classList.remove("locked");
    return;
  }

  const lines = cfg.lines || [];
  const logo = cfg.logo || "ORCUS<span class='boot-dot'>●</span>STATION";
  const buttonText = cfg.button || "▶ 接入";
  const hintText = cfg.hint || "PROCEED?";
  const tone = cfg.tone || 55;
  const effect = cfg.effect || "snow";

  const logoEl = document.getElementById("bootLogo");
  const termEl = document.getElementById("bootTerm");
  const enterEl = document.getElementById("bootEnter");
  const hintEl = document.getElementById("bootHint");
  const cv = document.getElementById("bootCanvas") || document.getElementById("snowCanvas");
  if (logoEl) logoEl.innerHTML = logo;
  if (enterEl) enterEl.textContent = buttonText;
  if (hintEl) hintEl.textContent = hintText;

  // 添加跳过按钮
  let skipBtn = bootEl.querySelector(".boot-skip");
  if (!skipBtn) {
    skipBtn = document.createElement("button");
    skipBtn.type = "button";
    skipBtn.className = "boot-skip";
    skipBtn.textContent = "跳过引导 ⏭";
    bootEl.appendChild(skipBtn);
  }

  let finishedTyping = false;
  let running = true;
  function finishBoot(playSound = true) {
    running = false;
    if (playSound) {
      try {
        const ac = getAudioCtx();
        if (ac) {
          if (ac.state === "suspended") ac.resume();
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = "sine";
          osc.frequency.value = tone;
          g.gain.setValueAtTime(0.0001, ac.currentTime);
          g.gain.exponentialRampToValueAtTime(0.28, ac.currentTime + 0.45);
          g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 1.9);
          osc.connect(g).connect(ac.destination);
          osc.start();
          osc.stop(ac.currentTime + 2.0);
        }
      } catch (e) {}
    }
    sessionStorage.setItem(skipKey, "1");
    bootEl.classList.add("fade");
    document.body.classList.remove("locked");
    setTimeout(() => { bootEl.style.display = "none"; }, 1050);
  }

  skipBtn.addEventListener("click", () => finishBoot(false));

  // 打字机（点击屏幕可瞬间显示全部）
  let li = 0;
  function showAllLines() {
    if (finishedTyping) return;
    finishedTyping = true;
    if (termEl) {
      termEl.innerHTML = "";
      lines.forEach((t) => {
        const d = document.createElement("div");
        d.textContent = t;
        termEl.appendChild(d);
      });
    }
    if (enterEl) enterEl.style.display = "";
    if (hintEl) hintEl.style.display = "";
  }
  bootEl.addEventListener("click", (e) => {
    if (e.target === enterEl || e.target === skipBtn) return;
    showAllLines();
  });

  function typeLine() {
    if (finishedTyping || !running) return;
    if (li >= lines.length) {
      finishedTyping = true;
      if (enterEl) enterEl.style.display = "";
      if (hintEl) hintEl.style.display = "";
      return;
    }
    const text = lines[li];
    const div = document.createElement("div");
    if (termEl) termEl.appendChild(div);
    let i = 0;
    (function typeChar() {
      if (finishedTyping || !running) return;
      if (i < text.length) {
        div.textContent = text.slice(0, i + 1);
        i++;
        setTimeout(typeChar, li === 0 ? 34 : 12);
      } else {
        li++;
        setTimeout(typeLine, 180);
      }
    })();
  }

  // canvas 背景动画
  const ctx = cv ? cv.getContext("2d") : null;
  function sizeCanvas() { if (cv) { cv.width = innerWidth; cv.height = innerHeight; } }
  sizeCanvas();
  addEventListener("resize", sizeCanvas);

  let state = null;
  if (effect === "snow") {
    state = { flakes: Array.from({ length: 100 }, () => ({ x: Math.random()*innerWidth, y: Math.random()*innerHeight, r: Math.random()*2+0.6, s: Math.random()*0.7+0.25, d: Math.random()*0.5-0.25 })) };
  } else if (effect === "data") {
    const cols = Math.max(1, Math.floor(innerWidth / 14));
    state = { cols, drops: Array.from({ length: cols }, () => Math.random() * -40) };
  } else if (effect === "crack") {
    state = { pts: Array.from({ length: 44 }, () => ({ x: Math.random()*innerWidth, y: Math.random()*innerHeight, vx: (Math.random()*2-1)*0.45, vy: (Math.random()*2-1)*0.45 })) };
  } else if (effect === "sonar") {
    state = { rings: [0, 0.33, 0.66] };
  } else {
    state = { t: 0 };
  }

  function frame() {
    if (!ctx || !running) return;
    const w = cv.width, h = cv.height;
    if (effect === "snow") {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(205,225,245,0.75)";
      for (const fl of state.flakes) {
        fl.y += fl.s; fl.x += fl.d;
        if (fl.y > h) { fl.y = -3; fl.x = Math.random()*w; }
        if (fl.x > w) fl.x = 0; if (fl.x < 0) fl.x = w;
        ctx.beginPath(); ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI*2); ctx.fill();
      }
    } else if (effect === "static") {
      ctx.fillStyle = "rgba(0,0,0,0.09)";
      ctx.fillRect(0, 0, w, h);
      for (let s = 0; s < 240; s++) {
        const grey = Math.floor(110 + Math.random()*130);
        ctx.fillStyle = `rgba(${grey},${grey},${Math.min(255, grey+18)},${(Math.random()*0.28).toFixed(2)})`;
        ctx.fillRect(Math.random()*w, Math.random()*h, Math.random()*3+1, Math.random()*3+1);
      }
    } else if (effect === "data") {
      ctx.fillStyle = "rgba(0,0,0,0.09)";
      ctx.fillRect(0, 0, w, h);
      ctx.font = "14px monospace";
      ctx.fillStyle = "#2a6a3a";
      for (let d = 0; d < state.cols; d++) {
        const ch = String.fromCharCode(0x30A0 + Math.floor(Math.random()*96));
        ctx.fillText(ch, d*14, state.drops[d]*14);
        if (state.drops[d]*14 > h && Math.random() > 0.975) state.drops[d] = 0;
        state.drops[d]++;
      }
    } else if (effect === "crack") {
      ctx.fillStyle = "rgba(0,0,0,0.06)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(224,164,74,0.55)";
      for (const P of state.pts) {
        P.x += P.vx; P.y += P.vy;
        if (P.x < 0 || P.x > w) P.vx *= -1;
        if (P.y < 0 || P.y > h) P.vy *= -1;
        ctx.fillRect(P.x, P.y, 2, 2);
      }
    } else if (effect === "sonar") {
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(0, 0, w, h);
      const maxR = Math.hypot(w, h) * 0.52;
      for (let i = 0; i < state.rings.length; i++) {
        state.rings[i] = (state.rings[i] + 0.004) % 1;
        const r = state.rings[i] * maxR;
        ctx.strokeStyle = `rgba(70,208,224,${((1 - state.rings[i]) * 0.35).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (effect === "glitch") {
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(0, 0, w, h);
      for (let g = 0; g < 7; g++) {
        const gy = Math.random()*h, gh = Math.random()*7+1;
        ctx.fillStyle = `rgba(70,208,224,${(Math.random()*0.18).toFixed(2)})`;
        ctx.fillRect(0, gy, w, gh);
        ctx.fillStyle = "rgba(224,82,74,0.12)";
        ctx.fillRect(Math.random()*w, gy, Math.random()*120+24, gh);
      }
    }
    requestAnimationFrame(frame);
  }
  if (ctx) frame();

  if (enterEl) {
    enterEl.addEventListener("click", () => finishBoot(true));
  }
  typeLine();
}

/* --- 导出命名空间 + 启动初始化 --- */
window.ORCUS = {
  sha256Hex,
  ORCUS_HASH,
  ABYSS_HASH,
  MORSE,
  textToMorse,
  morseToText,
  playMorse,
  sfx,
  ambient,
  loadState,
  saveState,
  collectShard,
  addClue,
  addAbyssPart,
  discoverLocation,
  markSolved,
  unlockEnding,
  markArchiveRead,
  resetProgress,
  showToast,
  openNotebook,
  openCli,
  renderMainlineBar,
  MAINLINE_STEPS,
  LOCATIONS_META,
  ENDINGS_META,
};

function _bootstrap() {
  registerCurrentPage();
  injectGlobalHUD();
  injectMainlineBar();
  initHints();
  initRedacted();
  initBackClock();
  renderProgress();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", _bootstrap);
} else {
  _bootstrap();
}
