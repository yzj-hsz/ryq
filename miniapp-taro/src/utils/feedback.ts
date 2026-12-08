import Taro from '@tarojs/taro'
import tapSrc from '@/assets/sounds/tap.wav'
import successSrc from '@/assets/sounds/success.wav'
import failSrc from '@/assets/sounds/fail.wav'

/**
 * 轻量操作音效 + 触感反馈（借鉴 math-mind-mp / zhuo-yin-niao / Makros 方案）：
 * - 单例 InnerAudioContext，stop→play 重播防快速连点叠加
 * - 启动预热（App.useLaunch 调 warmupFeedback）消除首次播放延迟
 * - onError 静默失败，任何环境异常不影响业务
 * - 设置集中在本模块（借鉴 Makros）：内存缓存 + storage 持久化，
 *   音效开关/音量/按压反馈开关/按压幅度四项设置全局即时生效，调用方零改动
 * - obeyMuteSwitch=true 跟随系统静音开关（iOS）
 */

export interface FeedbackSettings {
  /** 操作音效开关 */
  soundEnabled: boolean
  /** 音效音量 0-100（映射播放器 volume 0-1） */
  soundVolume: number
  /** 按压反馈开关（hover-class 是否生效） */
  pressEnabled: boolean
  /** 按压幅度档位：1 轻 / 2 中 / 3 重 */
  pressLevel: 1 | 2 | 3
}

const SETTINGS_KEY = 'ryq_feedback_settings'
/** 旧版单 key 开关，读取后迁移进设置对象 */
const LEGACY_SOUND_KEY = 'ryq_sound_enabled'

const DEFAULT_SETTINGS: FeedbackSettings = {
  soundEnabled: true,
  soundVolume: 25,
  pressEnabled: true,
  pressLevel: 2,
}

const PRESS_CLASS_BY_LEVEL: Record<1 | 2 | 3, string> = {
  1: 'pressed-sm',
  2: 'pressed',
  3: 'pressed-lg',
}

const VIBRATE_BY_LEVEL: Record<1 | 2 | 3, 'light' | 'medium' | 'heavy'> = {
  1: 'light',
  2: 'medium',
  3: 'heavy',
}

let cachedSettings: FeedbackSettings | null = null
let player: Taro.InnerAudioContext | null = null
let currentSrc = ''

function loadSettings(): FeedbackSettings {
  try {
    const raw = Taro.getStorageSync(SETTINGS_KEY)
    // 兼容旧版单 key：迁移进设置对象后清除
    let settings: FeedbackSettings = { ...DEFAULT_SETTINGS }
    if (raw && typeof raw === 'object') {
      settings = { ...DEFAULT_SETTINGS, ...raw }
    } else {
      const legacy = Taro.getStorageSync(LEGACY_SOUND_KEY)
      if (legacy !== '') {
        settings.soundEnabled = legacy !== false
        Taro.removeStorageSync(LEGACY_SOUND_KEY)
      }
    }
    // 音量夹取到合法区间
    settings.soundVolume = Math.min(100, Math.max(0, Math.round(Number(settings.soundVolume) || 0)))
    if (![1, 2, 3].includes(settings.pressLevel)) settings.pressLevel = 2
    return settings
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** 读取反馈设置（内存缓存，首次从 storage 读并迁移旧数据）。 */
export function getFeedbackSettings(): FeedbackSettings {
  if (!cachedSettings) cachedSettings = loadSettings()
  return { ...cachedSettings }
}

/** 更新反馈设置：写内存缓存 + storage，全 app 即时生效。 */
export function updateFeedbackSettings(patch: Partial<FeedbackSettings>): FeedbackSettings {
  const next = { ...getFeedbackSettings(), ...patch }
  next.soundVolume = Math.min(100, Math.max(0, Math.round(Number(next.soundVolume) || 0)))
  if (![1, 2, 3].includes(next.pressLevel)) next.pressLevel = 2
  cachedSettings = next
  try {
    Taro.setStorageSync(SETTINGS_KEY, next)
  } catch {
    /* storage 不可用时设置降级为会话内生效 */
  }
  return { ...next }
}

function getPlayer(): Taro.InnerAudioContext | null {
  if (player) return player
  try {
    player = Taro.createInnerAudioContext()
    player.obeyMuteSwitch = true
    player.onError(() => {
      /* 静默失败：音效属增强体验，任何错误不打断业务 */
    })
    return player
  } catch {
    return null
  }
}

/* —— 旧 API 兼容层（ProfileTab 迁移前仍可能引用）—— */

export function isSoundEnabled(): boolean {
  return getFeedbackSettings().soundEnabled
}

export function setSoundEnabled(enabled: boolean): void {
  updateFeedbackSettings({ soundEnabled: !!enabled })
}

/* —— 声音与振动 —— */

function playSound(src: string): void {
  const { soundEnabled, soundVolume } = getFeedbackSettings()
  if (!soundEnabled) return
  const ctx = getPlayer()
  if (!ctx) return
  try {
    ctx.volume = Math.min(1, Math.max(0, soundVolume / 100))
    if (currentSrc !== src) {
      currentSrc = src
      ctx.src = src
    }
    ctx.stop()
    ctx.play()
  } catch {
    /* 同上，静默降级 */
  }
}

/** 按当前档位短振动（供设置页试听档位差异等场景使用）。 */
export function buzz(): void {
  try {
    Taro.vibrateShort({ type: VIBRATE_BY_LEVEL[getFeedbackSettings().pressLevel] })
  } catch {
    /* 无振动能力的环境静默跳过 */
  }
}

/** 启动预热：提前加载 tap 音效，消除首次点击的播放延迟。 */
export function warmupFeedback(): void {
  const ctx = getPlayer()
  if (!ctx) return
  try {
    currentSrc = tapSrc
    ctx.src = tapSrc
  } catch {
    /* 预热失败不影响后续按需加载 */
  }
}

/** 轻点反馈：Tab 切换等高频轻操作，仅音效不加振动。 */
export function tapFeedback(): void {
  playSound(tapSrc)
}

/** 成功反馈：柔和「叮」+ 轻振（静音环境下的触感兜底）。 */
export function successFeedback(): void {
  playSound(successSrc)
  buzz()
}

/** 失败反馈：低沉「噗」+ 双振（间隔 120ms，与成功明确区分）。 */
export function failFeedback(): void {
  playSound(failSrc)
  buzz()
  setTimeout(() => buzz(), 120)
}

/* —— 按压反馈 —— */

/**
 * 全站 hover-class 取值：
 * 按压反馈开 → 返回当前档位类（pressed-sm/pressed/pressed-lg）；关 → 'none'（官方禁用语义）。
 * 业务侧写法：hoverClass={pressHoverClass()}，设置变更即时生效。
 */
export function pressHoverClass(): string {
  const { pressEnabled, pressLevel } = getFeedbackSettings()
  return pressEnabled ? PRESS_CLASS_BY_LEVEL[pressLevel] : 'none'
}
