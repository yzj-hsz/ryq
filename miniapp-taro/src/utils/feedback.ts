import Taro from '@tarojs/taro'
import tapSrc from '@/assets/sounds/tap.wav'
import successSrc from '@/assets/sounds/success.wav'
import failSrc from '@/assets/sounds/fail.wav'

/**
 * 轻量操作音效 + 触感反馈（借鉴 math-mind-mp / zhuo-yin-niao 方案）：
 * - 单例 InnerAudioContext，stop→play 重播防快速连点叠加
 * - 启动预热（App.useLaunch 调 warmupFeedback）消除首次播放延迟
 * - onError 静默失败，任何环境异常不影响业务
 * - 「操作音效」开关存 storage，默认开；振动始终保留（静音环境下的兜底通道）
 * - obeyMuteSwitch=true 跟随系统静音开关（iOS）
 */

const SOUND_ENABLED_KEY = 'ryq_sound_enabled'

let player: Taro.InnerAudioContext | null = null
let currentSrc = ''

function getPlayer(): Taro.InnerAudioContext | null {
  if (player) return player
  try {
    player = Taro.createInnerAudioContext()
    player.obeyMuteSwitch = true
    player.volume = 0.25
    player.onError(() => {
      /* 静默失败：音效属增强体验，任何错误不打断业务 */
    })
    return player
  } catch {
    return null
  }
}

export function isSoundEnabled(): boolean {
  try {
    return Taro.getStorageSync(SOUND_ENABLED_KEY) !== false
  } catch {
    return true
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    Taro.setStorageSync(SOUND_ENABLED_KEY, !!enabled)
  } catch {
    /* storage 不可用时开关降级为默认开 */
  }
}

function playSound(src: string): void {
  if (!isSoundEnabled()) return
  const ctx = getPlayer()
  if (!ctx) return
  try {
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

function buzz(type: 'light' | 'medium' | 'heavy' = 'light'): void {
  try {
    Taro.vibrateShort({ type })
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
  buzz('light')
}

/** 失败反馈：低沉「噗」+ 双轻振（间隔 120ms，与成功明确区分）。 */
export function failFeedback(): void {
  playSound(failSrc)
  buzz('light')
  setTimeout(() => buzz('light'), 120)
}
