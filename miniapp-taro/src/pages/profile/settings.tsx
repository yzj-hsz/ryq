import { useState } from 'react'
import { View, Text, Switch, Slider } from '@tarojs/components'
import Taro from '@tarojs/taro'
import {
  getFeedbackSettings,
  updateFeedbackSettings,
  tapFeedback,
  buzz,
  type FeedbackSettings,
} from '@/utils/feedback'
import './settings.scss'

const LEVELS: Array<{ value: 1 | 2 | 3; label: string; desc: string }> = [
  { value: 1, label: '轻', desc: '细微缩放' },
  { value: 2, label: '中', desc: '标准反馈' },
  { value: 3, label: '重', desc: '明显按压' },
]

export default function SettingsPage() {
  const [settings, setSettings] = useState<FeedbackSettings>(getFeedbackSettings())
  // 滑杆拖动中的临时音量（松手前不落盘，仅内存预览）
  const [dragVolume, setDragVolume] = useState<number | null>(null)
  const lastPreviewAt = { current: 0 }

  const patch = (p: Partial<FeedbackSettings>) => {
    setSettings(updateFeedbackSettings(p))
  }

  const toggleSound = (on: boolean) => {
    patch({ soundEnabled: on })
    if (on) tapFeedback()
  }

  // 拖动中：实时预览音量（内存生效 + 节流试听），松手才写存储
  const onVolumeChanging = (v: number) => {
    setDragVolume(v)
    setSettings({ ...settings, soundVolume: v })
    const now = Date.now()
    if (now - lastPreviewAt.current > 160 && settings.soundEnabled && v > 0) {
      lastPreviewAt.current = now
      tapFeedback()
    }
  }

  const onVolumeChanged = (v: number) => {
    setDragVolume(null)
    patch({ soundVolume: v })
    if (settings.soundEnabled && v > 0) tapFeedback()
  }

  const pickLevel = (level: 1 | 2 | 3) => {
    patch({ pressLevel: level })
    // 切档瞬间音效+新档位振动，让用户直接感受差异
    tapFeedback()
    setTimeout(() => buzz(), 180)
  }

  const shownVolume = dragVolume ?? settings.soundVolume

  return (
    <View className='set-page'>
      <View className='set-group card'>
        <View className='set-group-title'><Text>声音与振动</Text></View>

        <View className='set-row'>
          <View className='set-row-info'>
            <Text className='set-row-label'>操作音效</Text>
            <Text className='set-row-desc'>点击、收藏、登录时的提示音</Text>
          </View>
          <Switch checked={settings.soundEnabled} color='#c48044' onChange={(e) => toggleSound(e.detail.value)} />
        </View>

        <View className={`set-row ${settings.soundEnabled ? '' : 'disabled'}`}>
          <View className='set-row-info'>
            <Text className='set-row-label'>音效大小</Text>
            <Text className='set-row-desc'>{settings.soundEnabled ? '拖动试听，松手保存' : '开启音效后可调节'}</Text>
          </View>
          <Text className='set-volume-num'>{shownVolume}%</Text>
        </View>
        <View className={`set-slider-row ${settings.soundEnabled ? '' : 'disabled'}`}>
          <Slider
            value={shownVolume}
            min={0}
            max={100}
            step={5}
            activeColor='#c48044'
            backgroundColor='#ede4da'
            blockSize={22}
            disabled={!settings.soundEnabled}
            onChanging={(e) => onVolumeChanging(e.detail.value)}
            onChange={(e) => onVolumeChanged(e.detail.value)}
          />
        </View>

        <View className='set-tip'>
          <Text>音效跟随系统静音开关（iPhone 静音拨片打开时不发声，振动不受影响）</Text>
        </View>
      </View>

      <View className='set-group card'>
        <View className='set-group-title'><Text>按压反馈</Text></View>

        <View className='set-row'>
          <View className='set-row-info'>
            <Text className='set-row-label'>点击反馈</Text>
            <Text className='set-row-desc'>按钮按下时的缩放与振动</Text>
          </View>
          <Switch
            checked={settings.pressEnabled}
            color='#c48044'
            onChange={(e) => {
              patch({ pressEnabled: e.detail.value })
              if (e.detail.value) {
                tapFeedback()
                setTimeout(() => buzz(), 180)
              }
            }}
          />
        </View>

        <View className={`set-row-col ${settings.pressEnabled ? '' : 'disabled'}`}>
          <Text className='set-row-label'>反馈强度</Text>
          <View className='set-levels'>
            {LEVELS.map((lv) => (
              <View
                key={lv.value}
                className={`set-level ${settings.pressLevel === lv.value ? 'on' : ''}`}
                onClick={() => settings.pressEnabled && settings.pressLevel !== lv.value && pickLevel(lv.value)}
              >
                <Text className='set-level-label'>{lv.label}</Text>
                <Text className='set-level-desc'>{lv.desc}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View className='set-footnote'>
        <Text>设置即时生效，无需重启</Text>
      </View>
    </View>
  )
}
