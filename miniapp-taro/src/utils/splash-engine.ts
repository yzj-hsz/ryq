/**
 * 绕有趣 · 启动水墨动画引擎（小程序 canvas 2d 版）
 * 移植自 ryq-anim/启动动画全片 v8.html，适配点：
 *  - 无 DOM：离屏图层由 host 注入的 createLayer 创建（wx.createOffscreenCanvas）
 *  - 无 Google Fonts/document.fonts：字形为烘焙的 Ma Shan Zheng 矢量路径（glyph-paths.ts）
 *  - 全屏自适应：设计稿 824×792 等比缩放居中，纸纹铺满整个屏幕（竖屏手机上呈"立轴"构图）
 *  - 交棒落点动态映射到屏幕顶部居中（与导航栏 logo 位对齐）
 *  - rAF 用 canvas.requestAnimationFrame，DPR 封顶 2
 * 基础库要求：≥ 2.16.1（createOffscreenCanvas）
 */
import { GLYPH_PATHS, GLYPH_UPM } from './glyph-paths'

export interface SplashHost {
  /** 页面内 <Canvas type="2d"> 的 node */
  canvas: any
  /** CSS 尺寸（页面内容区 px） */
  cssWidth: number
  cssHeight: number
  /** 设备像素比（引擎内部封顶 2） */
  dpr: number
  /** 创建离屏 2d 画布（小程序: Taro.createOffscreenCanvas({type:'2d',width,height})；浏览器: document.createElement('canvas')） */
  createLayer: (w: number, h: number) => any
  /** 动画播完（含定格缓冲）回调，宿主负责淡出卸载 */
  onFinish?: () => void
}

export interface SplashController {
  /** 跳过：直接呈现终帧并快速收尾 */
  skip: () => void
  /** 页面卸载时停止动画循环 */
  destroy: () => void
}

/* ================= 基础常量 ================= */
const W = 824
const H = 792
const INK = '16,14,12'
const DUR = 6800
/** 交棒终点：屏幕坐标（内容区顶部往下，导航栏 logo 位） */
const HANDOFF_SCREEN_Y = 56
/** 定格缓冲时长（播完 → onFinish） */
const HOLD_MS = 500

/* 确定性随机 & 噪声 */
let _s = 20261207
function rnd(): number {
  _s = (_s * 1664525 + 1013904223) >>> 0
  return _s / 4294967296
}
function hash1(i: number, seed: number): number {
  let x = (i * 374761393 + seed * 668265263) | 0
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
function vnoise(x: number, seed: number): number {
  const i = Math.floor(x)
  const f = x - i
  const a = hash1(i, seed)
  const b = hash1(i + 1, seed)
  const u = f * f * (3 - 2 * f)
  return a + (b - a) * u
}
function fbm(x: number, seed: number, oct = 3): number {
  let v = 0
  let a = 0.5
  let f = 1
  for (let k = 0; k < oct; k++) {
    v += a * vnoise(x * f, seed + k * 101)
    f *= 2
    a *= 0.5
  }
  return v
}

/* 缓动 */
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a || 1e-6), 0, 1)
  return t * t * (3 - 2 * t)
}
const eo3 = (x: number) => 1 - Math.pow(1 - clamp(x, 0, 1), 3)
const eio = (x: number) => {
  x = clamp(x, 0, 1)
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2
}
const back = (x: number) => {
  const c = 1.70158
  const t = clamp(x, 0, 1) - 1
  return 1 + (c + 1) * t * t * t + c * t * t
}

/* ================= 笔墨引擎 ================= */
function densify(pts: number[][], seg = 7): number[][] {
  const out: number[][] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let j = 0; j < seg; j++) {
      const t = j / seg
      const t2 = t * t
      const t3 = t2 * t
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ])
    }
  }
  out.push(pts[pts.length - 1].slice())
  return out
}
function resampleByLen(pts: number[][], step = 4): number[][] {
  const out: number[][] = [pts[0].slice()]
  let acc = 0
  for (let i = 1; i < pts.length; i++) {
    let ax = pts[i - 1][0]
    let ay = pts[i - 1][1]
    const bx = pts[i][0]
    const by = pts[i][1]
    let d = Math.hypot(bx - ax, by - ay)
    while (acc + d >= step) {
      const t = (step - acc) / d
      ax += (bx - ax) * t
      ay += (by - ay) * t
      out.push([ax, ay])
      d = Math.hypot(bx - ax, by - ay)
      acc = 0
    }
    acc += d
  }
  out.push(pts[pts.length - 1].slice())
  return out
}
/* 毛笔：湿笔芯 ribbon + 连续笔毛(飞白) */
function drawBrush(c: any, pts: number[][], o: {
  w: number; tone: number; dry?: number; reveal?: number; seed?: number; color?: string; step?: number; head?: number; tail?: number; bristles?: number;
}): void {
  const w = o.w
  const tone = o.tone
  const dry = o.dry ?? 0
  const reveal = o.reveal ?? 1
  const seed = o.seed || 3
  const color = o.color || INK
  const P = resampleByLen(densify(pts), o.step || 4)
  const n = P.length
  if (n < 2) return
  const upto = Math.max(2, Math.round(n * clamp(reveal, 0.02, 1)))
  const N: number[][] = []
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)]
    const b = P[Math.min(n - 1, i + 1)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    N.push([-dy / l, dx / l])
  }
  const prof = (q: number) => ss(0, o.head ?? 0.1, q) * (1 - 0.7 * ss(1 - (o.tail ?? 0.22), 1, q)) * (0.85 + 0.15 * vnoise(q * 7 + seed, 11))
  /* 笔芯 */
  const L: number[][] = []
  const R: number[][] = []
  for (let i = 0; i < upto; i++) {
    const q = i / (n - 1)
    const ww = w * prof(q) * (1 - 0.85 * dry * Math.pow(q, 0.8))
    L.push([P[i][0] + N[i][0] * ww / 2, P[i][1] + N[i][1] * ww / 2])
    R.push([P[i][0] - N[i][0] * ww / 2, P[i][1] - N[i][1] * ww / 2])
  }
  c.fillStyle = `rgba(${color},${(tone * 0.72).toFixed(3)})`
  c.beginPath()
  c.moveTo(L[0][0], L[0][1])
  for (let i = 1; i < L.length; i++) c.lineTo(L[i][0], L[i][1])
  for (let i = R.length - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1])
  c.closePath()
  c.fill()
  /* 笔毛：每根一条连续折线，噪声断开=飞白 */
  const bl = o.bristles || 0
  if (bl > 0) {
    c.lineCap = 'butt'
    c.lineWidth = 1.1
    c.strokeStyle = `rgba(${color},${(tone * 0.5).toFixed(3)})`
    for (let k = 0; k < bl; k++) {
      const kk = bl === 1 ? 0.5 : k / (bl - 1)
      c.beginPath()
      let pen = false
      for (let i = 0; i < upto; i++) {
        const q = i / (n - 1)
        const ww = w * prof(q) * (1 - 0.85 * dry * Math.pow(q, 0.8))
        const lat = (kk * 2 - 1) * 0.475 * ww
        if (fbm(i * 0.09 + k * 1.9, 7) < (dry * Math.pow(q, 1.2) * 0.95 + 0.05)) {
          pen = false
          continue
        }
        const x = P[i][0] + N[i][0] * lat
        const y = P[i][1] + N[i][1] * lat
        if (!pen) {
          c.moveTo(x, y)
          pen = true
        } else c.lineTo(x, y)
      }
      c.stroke()
    }
  }
}
/* 纸色软椭圆（雾带）——径向渐变，避免接缝 */
function fogBlob(c: any, x: number, y: number, rx: number, ry: number, alpha: number): void {
  c.save()
  c.translate(x, y)
  c.scale(rx, ry)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, `rgba(239,231,210,${alpha})`)
  g.addColorStop(0.65, `rgba(239,231,210,${alpha * 0.55})`)
  g.addColorStop(1, 'rgba(239,231,210,0)')
  c.fillStyle = g
  c.beginPath()
  c.arc(0, 0, 1, 0, 7)
  c.fill()
  c.restore()
}

/* ================= 烘焙字形绘制 ================= */
const CHAR_X = [412 - 252, 412, 412 + 252]
const CHAR_Y = 396
const GLYPH_SIZE = 238
const GLYPH_EM = 1000 /* CJK 全宽 advance */

/* 每字墨迹包围盒（字体单位）——绘制时按包围盒中心对锚点，
 * 等价于 v8 的 textAlign:center + textBaseline:middle（基线原点会整体偏移半个字位） */
const GLYPH_BBOX: Record<string, { cx: number; cy: number }> = {}
for (const ch of Object.keys(GLYPH_PATHS)) {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const cmd of GLYPH_PATHS[ch]) {
    for (let k = 0; k < cmd.p.length; k += 2) {
      if (cmd.p[k] < x0) x0 = cmd.p[k]
      if (cmd.p[k] > x1) x1 = cmd.p[k]
      if (cmd.p[k + 1] < y0) y0 = cmd.p[k + 1]
      if (cmd.p[k + 1] > y1) y1 = cmd.p[k + 1]
    }
  }
  GLYPH_BBOX[ch] = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }
}

function drawGlyph(c: any, ch: string, cx: number, cy: number, size: number, opts: { strokePx?: number; fill?: string | null; strokeColor?: string }): void {
  const cmds = GLYPH_PATHS[ch]
  if (!cmds) return
  const bb = GLYPH_BBOX[ch]
  const s = size / GLYPH_UPM
  c.save()
  c.translate(cx, cy)
  c.scale(s, s)
  /* 墨迹中心 → 锚点（取代 v8 的 center/middle 文本对齐） */
  c.translate(-bb.cx, -bb.cy)
  c.beginPath()
  for (const cmd of cmds) {
    if (cmd.c === 'M') c.moveTo(cmd.p[0], cmd.p[1])
    else if (cmd.c === 'L') c.lineTo(cmd.p[0], cmd.p[1])
    else if (cmd.c === 'C') c.bezierCurveTo(cmd.p[0], cmd.p[1], cmd.p[2], cmd.p[3], cmd.p[4], cmd.p[5])
    else if (cmd.c === 'Q') c.quadraticCurveTo(cmd.p[0], cmd.p[1], cmd.p[2], cmd.p[3])
    else c.closePath()
  }
  const strokePx = opts.strokePx
  if (strokePx && strokePx > 0) {
    c.lineWidth = strokePx / s /* 变换会缩放线宽，换算回设计像素 */
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.strokeStyle = opts.strokeColor || '#000'
    c.stroke()
  }
  if (opts.fill) {
    c.fillStyle = opts.fill
    c.fill()
  }
  c.restore()
}

/* ================= 主流程 ================= */
export function startSplash(host: SplashHost): SplashController {
  const { canvas, cssWidth, cssHeight } = host
  const DPR = Math.min(2, host.dpr || 1)
  canvas.width = Math.round(cssWidth * DPR)
  canvas.height = Math.round(cssHeight * DPR)
  /* 关键：同步节点内联样式，把元素实际显示尺寸钉死为缓冲区逻辑尺寸。
   * 微信原生 canvas 的 class 尺寸（100%/vh）在不同环境不可靠，会造成 x/y 缩放不一致 */
  if (canvas.style) {
    canvas.style.width = `${cssWidth}px`
    canvas.style.height = `${cssHeight}px`
  }
  const ctx = canvas.getContext('2d')
  const canBlur = typeof ctx.filter === 'string'

  /* 立轴构图：设计稿等比缩放居中 */
  const scale = Math.min(cssWidth / W, cssHeight / H)
  const offX = (cssWidth - W * scale) / 2
  const offY = (cssHeight - H * scale) / 2
  /* 交棒终点（屏幕坐标 → 设计空间） */
  const handX = (cssWidth / 2 - offX) / scale
  const handY = (HANDOFF_SCREEN_Y - offY) / scale

  /* paper 的 stage 裁剪区（供字形 multiply 纸纹用） */
  const paperX0 = offX * DPR
  const paperY0 = offY * DPR
  const paperW0 = W * scale * DPR
  const paperH0 = H * scale * DPR

  const mk = (): any => host.createLayer(W, H)

  function makePaper(): any {
    const pw = Math.round(cssWidth * DPR)
    const ph = Math.round(cssHeight * DPR)
    const c = host.createLayer(pw, ph)
    const x = c.getContext('2d')
    /* 密度按面积缩放（设计稿基准 2300/824x792），封顶 3200 */
    const fibers = Math.min(3200, Math.round(2300 * (pw * ph) / (W * H)))
    x.fillStyle = '#efe7d2'
    x.fillRect(0, 0, pw, ph)
    for (let i = 0; i < 7; i++) {
      const bx = rnd() * pw
      const by = rnd() * ph
      const r = (180 + rnd() * 260) * Math.max(1, (pw / W))
      const g = x.createRadialGradient(bx, by, 0, bx, by, r)
      g.addColorStop(0, `rgba(226,208,172,${0.02 + rnd() * 0.02})`)
      g.addColorStop(1, 'rgba(226,208,172,0)')
      x.fillStyle = g
      x.beginPath()
      x.arc(bx, by, r, 0, 7)
      x.fill()
    }
    for (let i = 0; i < fibers; i++) {
      const px = rnd() * pw
      const py = rnd() * ph
      const ang = rnd() < 0.85 ? (rnd() * 0.8 - 0.4) : rnd() * Math.PI
      const len = 6 + rnd() * 16
      x.strokeStyle = rnd() < 0.5 ? `rgba(120,96,66,${0.05 + rnd() * 0.08})` : `rgba(255,252,240,${0.12 + rnd() * 0.15})`
      x.lineWidth = 0.7 + rnd() * 0.6
      x.beginPath()
      x.moveTo(px, py)
      x.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len)
      x.stroke()
    }
    const g = x.createRadialGradient(pw / 2, ph / 2, ph * 0.35, pw / 2, ph / 2, ph * 0.78)
    g.addColorStop(0, 'rgba(88,70,50,0)')
    g.addColorStop(1, 'rgba(88,70,50,0.20)')
    x.fillStyle = g
    x.fillRect(0, 0, pw, ph)
    return c
  }
  function ridgePts(seed: number, y0: number, amp: number, seg = 30): number[][] {
    const pts: number[][] = []
    for (let i = 0; i <= seg; i++) pts.push([(i / seg) * W, y0 - fbm(i * 0.35, seed) * amp])
    return pts
  }
  function ridgeSilhouette(x: any, pts: number[][], alpha: number): void {
    x.beginPath()
    x.moveTo(pts[0][0], pts[0][1])
    for (const p of pts) x.lineTo(p[0], p[1])
    x.lineTo(W, H + 10)
    x.lineTo(0, H + 10)
    x.closePath()
    x.fillStyle = `rgba(${INK},${alpha})`
    x.fill()
  }
  function blurredInto(dst: any, src: any, px: number): void {
    if (canBlur) {
      dst.filter = `blur(${px}px)`
      dst.drawImage(src, 0, 0)
      dst.filter = 'none'
    } else {
      dst.globalAlpha = 0.35
      for (let k = 0; k < 3; k++) dst.drawImage(src, k * 2 - 2, k - 1)
      dst.globalAlpha = 1
    }
  }
  function makeMountFar(): any {
    const t1 = mk()
    const x1 = t1.getContext('2d')
    ridgeSilhouette(x1, ridgePts(5, 620, 120), 0.17)
    ridgeSilhouette(x1, ridgePts(9, 668, 74), 0.11)
    const c = mk()
    const x = c.getContext('2d')
    blurredInto(x, t1, 5)
    return c
  }
  function makeMountMid(): any {
    const t1 = mk()
    const x1 = t1.getContext('2d')
    const ridge = ridgePts(13, 700, 92)
    ridgeSilhouette(x1, ridge, 0.3)
    const c = mk()
    const x = c.getContext('2d')
    blurredInto(x, t1, 2)
    /* 山脊有骨力的轮廓（顶边一笔） */
    drawBrush(x, ridge.map(p => [p[0], p[1] + 2]), { w: 3.2, tone: 0.42, dry: 0.35, bristles: 4, seed: 21 })
    /* 皴擦：短促侧锋 */
    for (let i = 0; i < 26; i++) {
      const k = Math.floor(rnd() * (ridge.length - 2))
      const px = ridge[k][0]
      const py = ridge[k][1]
      const dx = (rnd() < 0.5 ? -1 : 1) * (10 + rnd() * 22)
      const dy = 14 + rnd() * 30
      drawBrush(x, [[px, py], [px + dx * 0.4, py + dy * 0.5], [px + dx, py + dy]], { w: 2, tone: 0.2 + rnd() * 0.14, dry: 0.6, bristles: 2, seed: 30 + i })
    }
    /* 河流：从山体里挖出（destination-out 露纸），再补水纹 */
    x.globalCompositeOperation = 'destination-out'
    const riv = [[318, 556], [368, 614], [338, 672], [392, 730], [430, 792]]
    const rp = resampleByLen(densify(riv), 6)
    for (let i = 0; i < rp.length; i++) {
      const q = i / (rp.length - 1)
      const wd = 16 + q * 16
      x.beginPath()
      x.arc(rp[i][0], rp[i][1], wd, 0, 7)
      x.fill()
    }
    x.globalCompositeOperation = 'source-over'
    /* 水纹 */
    for (let k = 0; k < 3; k++) {
      const off = (k - 1) * 14
      const pts = riv.map(p => [p[0] + off * 0.8, p[1] + 6 + k * 4])
      drawBrush(x, pts, { w: 1.6, tone: 0.22, dry: 0.45, bristles: 0, seed: 60 + k })
    }
    return c
  }
  /* 字形图层（实色核心 2.5px 细描 + 浅绿湿边 + 纸纹 multiply） */
  function glyphLayer(withFill: boolean): any {
    const c = mk()
    const x = c.getContext('2d')
    /* 先收集三字整体 bbox，用于 multiply/destination-in 局部合成（省一半以上像素量） */
    for (let i = 0; i < 3; i++) {
      drawGlyph(x, ['绕', '有', '趣'][i], CHAR_X[i], CHAR_Y, GLYPH_SIZE, {
        strokePx: 2.5,
        fill: withFill ? '#000' : null,
        strokeColor: '#000',
      })
    }
    return c
  }
  function tinted(src: any, color: string): any {
    const c = mk()
    const x = c.getContext('2d')
    x.drawImage(src, 0, 0)
    x.globalCompositeOperation = 'source-in'
    x.fillStyle = color
    x.fillRect(0, 0, W, H)
    return c
  }
  /* 插画（参照 logo 定稿图；全部在字形基线下方） */
  function makeIllustA(): any {
    const c = mk()
    const x = c.getContext('2d')
    const ORANGE = '193,118,43'
    /* 左缘涡卷 */
    x.save()
    x.translate(120, 612)
    const sp: number[][] = []
    for (let a = 0; a <= Math.PI * 2.6; a += 0.15) {
      const r = 6 + a * 3
      sp.push([Math.cos(a) * r, Math.sin(a) * r * 0.8])
    }
    drawBrush(x, sp, { w: 5.5, tone: 0.85, dry: 0.1, color: ORANGE, seed: 96 })
    x.restore()
    /* 青蓝水波（涡卷右下） */
    x.save()
    x.translate(176, 648)
    for (let k = 0; k < 3; k++) {
      drawBrush(x, [[-12, k * 8], [0, k * 8 + 3], [12, k * 8]], { w: 4.5, tone: 0.55, dry: 0.1, color: '74,127,160', seed: 97 + k })
    }
    x.restore()
    /* 梯田层叠弧（绕字下方，避开字形） */
    x.save()
    x.translate(265, 628)
    for (let k = 0; k < 5; k++) {
      const yy = k * 16
      const ww = 78 - k * 5
      drawBrush(x, [[-ww, yy], [-ww * 0.4, yy - 8], [0, yy - 11], [ww * 0.4, yy - 6], [ww, yy + 2]], { w: 4.5 - k * 0.35, tone: 0.55 + k * 0.07, dry: 0.15, color: ORANGE, seed: 100 + k })
    }
    x.restore()
    return c
  }
  function makeIllustHorse(): any {
    const c = mk()
    const x = c.getContext('2d')
    const ORANGE = '193,118,43'
    const DEEP = '138,74,30'
    x.save()
    x.translate(530, 625)
    drawBrush(x, [[-68, 6], [-30, -4], [8, -6], [46, 2]], { w: 26, tone: 0.92, dry: 0.12, color: ORANGE, seed: 71 })
    drawBrush(x, [[44, -4], [64, -22], [74, -40]], { w: 16, tone: 0.9, dry: 0.12, color: ORANGE, seed: 76 })
    drawBrush(x, [[74, -40], [88, -44], [100, -36], [106, -26]], { w: 11, tone: 0.88, dry: 0.1, color: ORANGE, seed: 77 })
    drawBrush(x, [[78, -44], [80, -53]], { w: 4, tone: 0.8, dry: 0.1, color: ORANGE, seed: 78 }) /* 耳 */
    drawBrush(x, [[52, -16], [62, -30], [70, -42]], { w: 6, tone: 0.5, dry: 0.2, color: DEEP, seed: 79 })
    drawBrush(x, [[38, 10], [42, 34], [38, 58], [40, 72]], { w: 8, tone: 0.85, dry: 0.2, color: ORANGE, seed: 80 })
    drawBrush(x, [[22, 12], [20, 36], [16, 58], [18, 72]], { w: 8, tone: 0.85, dry: 0.2, color: ORANGE, seed: 81 })
    drawBrush(x, [[-52, 12], [-56, 36], [-60, 58], [-58, 72]], { w: 8.5, tone: 0.85, dry: 0.2, color: ORANGE, seed: 82 })
    drawBrush(x, [[-34, 12], [-32, 36], [-26, 58], [-28, 72]], { w: 8.5, tone: 0.85, dry: 0.2, color: ORANGE, seed: 83 })
    ;[[40, 72], [18, 72], [-58, 72], [-28, 72]].forEach((h, i) =>
      drawBrush(x, [[h[0] - 4, h[1]], [h[0] + 4, h[1] + 2]], { w: 7, tone: 0.5, dry: 0.1, color: DEEP, seed: 86 + i }),
    )
    drawBrush(x, [[-68, 2], [-84, 18], [-90, 40]], { w: 7, tone: 0.6, dry: 0.35, color: DEEP, seed: 85 })
    drawBrush(x, [[-16, -14], [6, -12], [22, -10]], { w: 9, tone: 0.55, dry: 0.15, color: DEEP, seed: 84 })
    x.restore()
    return c
  }
  function makeIllustCup(): any {
    const c = mk()
    const x = c.getContext('2d')
    const ORANGE = '193,118,43'
    x.save()
    x.translate(745, 618)
    drawBrush(x, [[-22, -8], [-19, 15], [18, 15], [22, -8]], { w: 7, tone: 0.9, dry: 0.12, color: ORANGE, seed: 88 })
    drawBrush(x, [[-27, -5], [-37, -13], [-34, -26], [-23, -25]], { w: 5, tone: 0.8, dry: 0.15, color: ORANGE, seed: 89 })
    drawBrush(x, [[-28, 26], [28, 26]], { w: 5, tone: 0.75, dry: 0.2, color: ORANGE, seed: 90 })
    x.fillStyle = 'rgba(122,63,20,0.9)'
    x.beginPath()
    x.ellipse(0, -6, 17, 5, 0, 0, 7)
    x.fill()
    x.restore()
    return c
  }
  function makeSeal(): any {
    const c = mk()
    const x = c.getContext('2d')
    const sx = 150
    const sy = 616
    const S = 76
    const R = 10
    /* 手绘圆角矩形（微信 canvas 的 roundRect 参数签名不兼容，直接弃用） */
    x.fillStyle = 'rgba(196,40,30,0.95)'
    x.beginPath()
    x.moveTo(sx + R, sy)
    x.arcTo(sx + S, sy, sx + S, sy + S, R)
    x.arcTo(sx + S, sy + S, sx, sy + S, R)
    x.arcTo(sx, sy + S, sx, sy, R)
    x.arcTo(sx, sy, sx + S, sy, R)
    x.closePath()
    x.fill()
    x.fillStyle = 'rgba(245,240,228,0.92)'
    /* 四字用烘焙的 Ma Shan Zheng 路径（墨迹中心对齐格心，同 v8 center/middle） */
    const chars = [['绕', 19, 19], ['有', 57, 19], ['趣', 19, 57], ['印', 57, 57]]
    chars.forEach(([ch, ox, oy]) => drawGlyph(x, ch as string, sx + (ox as number), sy + (oy as number), 27, { fill: 'rgba(245,240,228,0.92)' }))
    return c
  }

  const paper = makePaper()
  const mountFar = makeMountFar()
  const mountMid = makeMountMid()
  const glyphCoreL = glyphLayer(true)
  const glyphCore = tinted(glyphCoreL, '#16402F')
  const edgeRaw = glyphLayer(false)
  const glyphEdgeBlur = (() => {
    const c = mk()
    const x = c.getContext('2d')
    blurredInto(x, edgeRaw, 1.5)
    return tinted(c, '#3E7A5C')
  })()
  const illA = makeIllustA()
  const horseC = makeIllustHorse()
  const cupC = makeIllustCup()
  const sealC = makeSeal()
  /* 每帧合成用 scratch */
  const rs = mk()
  const msk = mk()
  const ws = mk()

  /* 字形 bbox（mask 半径 260 + 三字范围），局部合成区域 */
  const GBOX = { x: 0, y: 136, w: W, h: 520 }
  /* GBOX 对应的 paper 源区（供字形 multiply 纸纹局部裁剪） */
  const gbSrc = {
    x: paperX0 + GBOX.x * scale * DPR,
    y: paperY0 + GBOX.y * scale * DPR,
    w: GBOX.w * scale * DPR,
    h: GBOX.h * scale * DPR,
  }
  let glyphCache: any = null

  function glyphMaskAlphas(t: number): number[] {
    return [0, 1, 2].map(i => ss(3200 + i * 140, 3200 + i * 140 + 520, t))
  }
  function buildGlyphFrame(t: number): any {
    /* t 传入 min(t,4000)，交棒时用最终态 */
    const tG = Math.min(t, 4000)
    const alphas = glyphMaskAlphas(tG)
    if (alphas.every(a => a <= 0)) return null
    if (tG >= 4000 && glyphCache) return glyphCache
    /* 噪声位移的径向揭示 mask */
    const m = msk.getContext('2d')
    m.clearRect(GBOX.x, GBOX.y, GBOX.w, GBOX.h)
    alphas.forEach((a, i) => {
      if (a <= 0) return
      for (let k = 0; k < 2; k++) {
        const jx = (fbm(i * 9 + k * 31, 17) - 0.5) * 36 * a
        const jy = (fbm(i * 17 + k * 13, 23) - 0.5) * 26 * a
        const cx = CHAR_X[i] + jx
        const cy = CHAR_Y + jy
        const g = m.createRadialGradient(cx, cy, 0, cx, cy, 260)
        g.addColorStop(0, `rgba(0,0,0,${a})`)
        g.addColorStop(0.85, `rgba(0,0,0,${a * 0.92})`)
        g.addColorStop(1, 'rgba(0,0,0,0)')
        m.fillStyle = g
        m.beginPath()
        m.arc(cx, cy, 260, 0, 7)
        m.fill()
      }
    })
    /* 湿边（预烘焙模糊层）→ 实色核心（先浅后深沉降）→ 纸纹 multiply → 逐层 destination-in */
    const w2 = ws.getContext('2d')
    w2.globalCompositeOperation = 'source-over'
    w2.clearRect(GBOX.x, GBOX.y, GBOX.w, GBOX.h)
    w2.drawImage(glyphEdgeBlur, GBOX.x, GBOX.y, GBOX.w, GBOX.h, GBOX.x, GBOX.y, GBOX.w, GBOX.h)
    w2.globalAlpha = 0.25 + 0.75 * ss(3350, 3700, tG)
    w2.drawImage(glyphCore, GBOX.x, GBOX.y, GBOX.w, GBOX.h, GBOX.x, GBOX.y, GBOX.w, GBOX.h)
    w2.globalAlpha = 1
    w2.globalCompositeOperation = 'multiply'
    w2.drawImage(paper, gbSrc.x, gbSrc.y, gbSrc.w, gbSrc.h, GBOX.x, GBOX.y, GBOX.w, GBOX.h)
    w2.globalCompositeOperation = 'destination-in'
    w2.drawImage(glyphCoreL, GBOX.x, GBOX.y, GBOX.w, GBOX.h, GBOX.x, GBOX.y, GBOX.w, GBOX.h)
    w2.globalCompositeOperation = 'destination-in'
    w2.drawImage(msk, GBOX.x, GBOX.y, GBOX.w, GBOX.h, GBOX.x, GBOX.y, GBOX.w, GBOX.h)
    w2.globalCompositeOperation = 'source-over'
    if (tG >= 4000) glyphCache = ws
    return ws
  }

  function render(t: number): void {
    const dens = 1
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    ctx.clearRect(0, 0, cssWidth, cssHeight)
    ctx.drawImage(paper, 0, 0, cssWidth, cssHeight)
    ctx.save()
    ctx.translate(offX, offY)
    ctx.scale(scale, scale)

    /* ---- ①②③ 毛笔飞入 / 聚墨 / 拉丝坠墨 ---- */
    ctx.globalAlpha = 0.10 * dens
    ctx.drawImage(mountFar, 0, 0)
    ctx.globalAlpha = 1
    const dx = 330
    const dy = 430
    const tipY = 214
    if (t < 1400) {
      const sway = Math.sin(t * 0.02) * 12 * (1 - ss(0, 400, t))
      const lift = ss(940, 1340, t)
      const dip = 7 * Math.sin(Math.PI * ss(400, 480, t))
      const tip = [dx + sway * (1 - lift), tipY - lift * 320 + dip]
      const press = 1 + 0.14 * Math.sin(Math.PI * ss(400, 490, t))
      drawBrush(ctx, [[tip[0], tip[1] - 192], [tip[0], tip[1] - 58]], { w: 7, tone: 0.72, dry: 0.05, color: '76,54,36', seed: 110 })
      drawBrush(ctx, [[tip[0] - 8, tip[1] - 60], [tip[0] - 10, tip[1] - 28], [tip[0] - 7, tip[1] - 16]], { w: 9, tone: 0.82, dry: 0.05, color: '96,68,42', seed: 111 })
      drawBrush(ctx, [[tip[0] + 8, tip[1] - 60], [tip[0] + 10, tip[1] - 28], [tip[0] + 7, tip[1] - 16]], { w: 9, tone: 0.82, dry: 0.05, color: '96,68,42', seed: 114 })
      drawBrush(ctx, [[tip[0] - 8, tip[1] - 18], [tip[0] - 3, tip[1] - 2], [tip[0], tip[1]]], { w: 9, tone: 0.95, dry: 0.05, color: '40,32,26', seed: 112 })
      drawBrush(ctx, [[tip[0] + 8, tip[1] - 18], [tip[0] + 3, tip[1] - 2], [tip[0], tip[1]]], { w: 9, tone: 0.95, dry: 0.05, color: '40,32,26', seed: 113 })
      ctx.fillStyle = `rgba(${INK},0.95)`
      ctx.beginPath()
      ctx.ellipse(tip[0], tip[1] - 2, 3.2 * press, 5 * press, 0, 0, 7)
      ctx.fill()
      /* ② 聚墨 520-760：墨珠在笔尖长大 */
      const swell = ss(520, 760, t)
      if (swell > 0 && t < 900) {
        const r = 2 + 6.5 * swell
        ctx.fillStyle = `rgba(${INK},0.92)`
        ctx.beginPath()
        ctx.ellipse(dx, tipY + 7 + swell * 4, r * 0.8, r, 0, 0, 7)
        ctx.fill()
      }
      /* 拉丝 760-900：墨珠坠而未脱，墨丝收细 */
      if (t >= 760 && t < 900) {
        const st = clamp((t - 760) / 140, 0, 1)
        ctx.strokeStyle = `rgba(${INK},0.85)`
        ctx.lineWidth = 3 * (1 - st) + 0.8
        ctx.beginPath()
        ctx.moveTo(dx, tipY + 4)
        ctx.lineTo(dx, tipY + 9 + st * 27)
        ctx.stroke()
        ctx.fillStyle = `rgba(${INK},0.92)`
        ctx.beginPath()
        ctx.ellipse(dx, tipY + 10 + st * 27, 4.5, 7 + st * 9, 0, 0, 7)
        ctx.fill()
      }
      /* ③ 坠墨 900-1340：脱离笔尖，重力缓加速，带下坠尾巴 */
      if (t >= 900) {
        const f = clamp((t - 900) / 440, 0, 1)
        const y = (tipY + 36) + (dy - (tipY + 36) - 6) * f * f
        const stretch = 1 + 0.85 * f
        ctx.fillStyle = `rgba(${INK},0.9)`
        ctx.beginPath()
        ctx.ellipse(dx, y, 6.2, 9.5 * stretch, 0, 0, 7)
        ctx.fill()
        ctx.strokeStyle = `rgba(${INK},${0.5 * f})`
        ctx.lineWidth = 2.2 * (1 - f * 0.5)
        ctx.beginPath()
        ctx.moveTo(dx, y - 9.5 * stretch - 4)
        ctx.lineTo(dx, y - 9.5 * stretch - 4 - 16 * f)
        ctx.stroke()
        if (t < 1080) {
          ctx.fillStyle = `rgba(${INK},${0.8 * (1 - (t - 900) / 180)})`
          ctx.beginPath()
          ctx.ellipse(dx, tipY - lift * 320 + 2, 2.6, 3.6, 0, 0, 7)
          ctx.fill()
        }
      }
    }
    /* 落地摊开 1340-1520 */
    if (t >= 1340) {
      const sq = clamp((t - 1340) / 180, 0, 1)
      ctx.fillStyle = `rgba(${INK},0.9)`
      ctx.beginPath()
      ctx.ellipse(dx, dy - 3, 7 + 30 * eo3(sq), Math.max(1.5, 10 * (1 - 0.8 * sq)), 0, 0, 7)
      ctx.fill()
    }
    /* ---- ④ 洇山水 1400-2600 ---- */
    if (t >= 1420) {
      /* 涟漪：残弧+噪声半径+宽度衰减 */
      for (let k = 0; k < 3; k++) {
        const rp = clamp((t - 1420 - k * 170) / 520, 0, 1)
        if (rp > 0 && rp < 1) {
          const rr = 12 + rp * (110 + k * 70) + fbm(k * 3.3, 71) * 12
          const a0 = hash1(k, 61) * 6.28
          const sweep = 3.6 + hash1(k, 67) * 2
          ctx.strokeStyle = `rgba(${INK},${0.26 * (1 - rp) * dens})`
          ctx.lineWidth = 3.2 * (1 - rp * 0.6) + 0.6
          ctx.beginPath()
          ctx.arc(dx, dy, rr, a0, a0 + sweep)
          ctx.stroke()
        }
      }
      /* 溅墨：随机角度/距离/大小 */
      for (let k = 0; k < 7; k++) {
        const sp = clamp((t - 1420 - k * 22) / 380, 0, 1)
        if (sp > 0 && sp < 1) {
          const a = k * 0.9 + hash1(k, 41) * 1.2
          const dist = (18 + hash1(k, 43) * 34) + sp * (26 + hash1(k, 47) * 44)
          const gy = sp * sp * (34 + hash1(k, 53) * 26)
          const rr = (1.6 + hash1(k, 59) * 2.6) * (1 - sp) + 0.4
          ctx.fillStyle = `rgba(${INK},${0.75 * (1 - sp)})`
          ctx.beginPath()
          ctx.ellipse(dx + Math.cos(a) * dist, dy - 8 + Math.sin(a) * dist * 0.55 + gy, rr * 1.25, rr, 0, 0, 7)
          ctx.fill()
        }
      }
      /* 落点墨晕：淡入后溶进雾里淡出 */
      const bp = ss(1420, 1800, t) * (1 - 0.92 * ss(2500, 3050, t))
      if (bp > 0) {
        const g = ctx.createRadialGradient(dx, dy, 0, dx, dy, 34 + bp * 46)
        g.addColorStop(0, `rgba(${INK},${0.5 * bp * dens})`)
        g.addColorStop(1, `rgba(${INK},0)`)
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(dx, dy, 34 + bp * 46, 0, 7)
        ctx.fill()
      }
      /* 山川：p^1.5 缓坡吃满 1.06s */
      const p = clamp((t - 1540) / 1060, 0, 1)
      if (p > 0) {
        const r = 60 + 780 * Math.pow(p, 1.5)
        const x2 = rs.getContext('2d')
        x2.clearRect(0, 0, W, H)
        x2.drawImage(mountFar, 0, 0)
        x2.globalAlpha = clamp((t - 1750) / 850, 0, 1)
        x2.drawImage(mountMid, 0, 0)
        x2.globalAlpha = 1
        x2.globalCompositeOperation = 'destination-in'
        const g = x2.createRadialGradient(dx, dy, 0, dx, dy, r)
        g.addColorStop(0, 'rgba(0,0,0,1)')
        g.addColorStop(0.7, 'rgba(0,0,0,0.9)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        x2.fillStyle = g
        x2.fillRect(0, 0, W, H)
        x2.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = dens * (1 - 0.55 * ss(3200, 4000, t)) * (t > 5500 ? 1 - 0.7 * ss(5500, 6400, t) : 1)
        ctx.drawImage(rs, 0, 0)
        ctx.globalAlpha = 1
      }
    }
    /* ---- ⑤ 雾游 2600-3200 ---- */
    {
      const fa = ss(1560, 2200, t) * (0.62 + (t > 5500 ? 0.38 * ss(5500, 6300, t) : 0))
      for (let k = 0; k < 4; k++) {
        const speed = 0.15 + k * 0.035
        const y = 560 + k * 44 + Math.sin(t / 1700 + k) * 10
        const x = ((t * speed + k * 337) % (W + 560)) - 280
        fogBlob(ctx, x, y, 190, 34, fa * (0.5 + k * 0.12))
      }
    }
    if (t >= 2560 && t <= 3080) {
      const bp = (t - 2560) / 520
      const ba = ss(2560, 2650, t) * (1 - ss(2970, 3080, t))
      const bx = 90 + eio(bp) * 420
      const by = 236 + Math.sin(bp * 4) * 9
      const flap = Math.sin(t * 0.03) * 1.0
      ctx.save()
      ctx.globalAlpha = ba
      ctx.translate(bx, by)
      ctx.scale(0.7 + bp * 0.1, 0.7 + bp * 0.1)
      drawBrush(ctx, [[0, 0], [14, -6 - flap * 6], [30, -2]], { w: 4, tone: 0.55, dry: 0.3, seed: 91 })
      drawBrush(ctx, [[0, 0], [-14, -6 - flap * 6], [-30, -2]], { w: 4, tone: 0.55, dry: 0.3, seed: 92 })
      drawBrush(ctx, [[-6, 2], [6, 2]], { w: 3.5, tone: 0.6, dry: 0.2, seed: 93 })
      ctx.restore()
      ctx.globalAlpha = 1
    }
    /* ---- ⑥ 洇字 3200-4000 ---- */
    const gl = buildGlyphFrame(t)
    if (gl && t <= 5500) ctx.drawImage(gl, 0, 0)
    /* ---- ⑦ 点睛 4000-4400 ---- */
    if (t >= 4000 && t <= 6000) {
      const items = [4000, 4100, 4190].map(a => ss(a, a + 160, t))
      if (items.some(v => v > 0)) {
        ctx.save()
        const pop = 1 + 0.025 * Math.sin(Math.PI * clamp((t - 4000) / 300, 0, 1))
        ctx.translate(430, 620)
        ctx.scale(pop, pop)
        ctx.translate(-430, -620)
        ctx.globalAlpha = items[0]
        ctx.drawImage(illA, 0, 0)
        ctx.globalAlpha = items[1]
        ctx.drawImage(horseC, 0, 0)
        ctx.globalAlpha = items[2]
        ctx.drawImage(cupC, 0, 0)
        ctx.globalAlpha = 1
        ctx.restore()
        /* 高光 #C98A4E 各 80ms */
        ;[[612, 588, 0], [120, 612, 1], [745, 618, 2]].forEach(([hx, hy, i]) => {
          const hp = clamp((t - [4000, 4100, 4190][i]) / 80, 0, 1)
          if (hp > 0 && hp < 1) {
            ctx.fillStyle = `rgba(201,138,78,${0.8 * (1 - hp)})`
            ctx.beginPath()
            ctx.arc(hx, hy, 3.5, 0, 7)
            ctx.fill()
          }
        })
      }
      /* 杯上热气 */
      const cp = ss(4190, 4320, t) * (1 - ss(5300, 5650, t))
      if (cp > 0) {
        const ph = (t - 4190) / 1000
        for (let k = 0; k < 2; k++) {
          const pts: number[][] = []
          for (let j = 0; j <= 6; j++) {
            const yy = 588 - j * 13
            const xx = 745 + (k - 0.5) * 7 + Math.sin(j * 1.1 + ph * 4 + k * 2) * 5
            pts.push([xx, yy])
          }
          ctx.globalAlpha = cp * (0.5 + 0.3 * Math.sin(ph * 6.28 + k))
          drawBrush(ctx, pts, { w: 2.2, tone: 0.28, dry: 0.3, seed: 95 + k })
          ctx.globalAlpha = 1
        }
      }
    }
    /* ---- ⑧ 暖光 4400-4800 ---- */
    const gp = ss(4400, 4800, t)
    if (gp > 0 && gp < 1) {
      const ga = 0.3 * Math.sin(Math.PI * gp)
      const g = ctx.createRadialGradient(412, 520, 0, 412, 520, 470)
      g.addColorStop(0, `rgba(243,227,200,${ga})`)
      g.addColorStop(1, 'rgba(243,227,200,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
    /* ---- ⑨ 钤印 4800-5200 ---- */
    if (t >= 4800) {
      const sp = ss(4800, 5080, t)
      const sc = 1.5 + (1 - 1.5) * back(sp)
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = 0.95 * ss(4800, 5000, t) * (t > 5500 ? 1 - ss(5500, 5900, t) : 1)
      ctx.translate(188, 654)
      ctx.scale(sc, sc)
      ctx.translate(-188, -654)
      ctx.drawImage(sealC, 0, 0)
      ctx.restore()
    }
    /* ---- ⑩ 交棒 5500-6200：字形缩至 0.28 移向屏幕顶部居中 ---- */
    if (t > 5500 && gl) {
      const ph = ss(5500, 6200, t)
      const sEnd = 0.28
      const s = 1 + (sEnd - 1) * ph
      const tx = ph * (handX - 412 * sEnd)
      const ty = ph * (handY - 396 * sEnd)
      ctx.save()
      ctx.translate(tx, ty)
      ctx.scale(s, s)
      ctx.drawImage(gl, 0, 0)
      ctx.restore()
      /* 插画随交棒交叉淡出 */
      const ia = 1 - ss(5500, 5950, t)
      if (ia > 0) {
        ctx.globalAlpha = ia
        ctx.drawImage(illA, 0, 0)
        ctx.drawImage(horseC, 0, 0)
        ctx.drawImage(cupC, 0, 0)
        ctx.globalAlpha = 1
      }
    }
    /* 结尾轻雾收场 */
    if (t > 6300) fogBlob(ctx, W / 2, H * 0.62, W * 0.55, 150, 0.25)
    ctx.restore()
  }

  /* ================= 播放循环 ================= */
  let t = 0
  let playing = true
  let lastNow = 0
  let stopped = false
  let holdTimer: any = null

  function finish(): void {
    if (stopped) return
    playing = false
    if (holdTimer) clearTimeout(holdTimer)
    holdTimer = setTimeout(() => {
      if (!stopped) host.onFinish?.()
    }, HOLD_MS)
  }
  function loop(now: number): void {
    if (stopped) return
    if (lastNow === 0) lastNow = now /* 首帧不产生时间跳变 */
    const dt = Math.min(50, now - lastNow)
    lastNow = now
    if (playing) {
      t += dt
      if (t >= DUR) {
        t = DUR
        render(t)
        finish()
        return
      }
      render(t)
    }
    schedule()
  }
  function schedule(): void {
    if (typeof canvas.requestAnimationFrame === 'function') canvas.requestAnimationFrame(loop)
    else setTimeout(() => loop(lastNow + 16), 16)
  }

  render(0)
  schedule()

  return {
    skip(): void {
      if (stopped) return
      t = DUR
      render(t)
      if (holdTimer) clearTimeout(holdTimer)
      holdTimer = setTimeout(() => {
        if (!stopped) host.onFinish?.()
      }, 180)
    },
    destroy(): void {
      stopped = true
      playing = false
      if (holdTimer) clearTimeout(holdTimer)
    },
  }
}
