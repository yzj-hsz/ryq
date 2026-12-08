import { View, Text, Image } from '@tarojs/components'
import { tapFeedback } from '@/utils/feedback'
import homeOff from '@/assets/icons/home-off.png'
import homeOn from '@/assets/icons/home-on.png'
import craftOff from '@/assets/icons/craft-off.png'
import craftOn from '@/assets/icons/craft-on.png'
import playOff from '@/assets/icons/play-off.png'
import playOn from '@/assets/icons/play-on.png'
import knowOff from '@/assets/icons/know-off.png'
import knowOn from '@/assets/icons/know-on.png'
import profileOff from '@/assets/icons/profile-off.png'
import profileOn from '@/assets/icons/profile-on.png'
import './index.scss'

/* 纸墨线条风矢量图标（scripts/gen_icons.py 生成，@3x PNG 透明底），
   替代原 emoji：跨设备渲染一致，与文创视觉统一 */
const ITEMS = [
  { label: '首页', off: homeOff, on: homeOn },
  { label: '饶平文创', off: craftOff, on: craftOn },
  { label: '玩转饶平', off: playOff, on: playOn },
  { label: '认识饶平', off: knowOff, on: knowOn },
  { label: '我的', off: profileOff, on: profileOn },
]

interface Props {
  current: number
  onChange: (index: number) => void
}

export default function FloatBottomNav({ current, onChange }: Props) {
  return (
    <View className='bottom-nav-float'>
      {ITEMS.map((item, idx) => (
        <View
          key={item.label}
          className={`nav-item ${current === idx ? 'active' : ''}`}
          onClick={() => {
            if (idx !== current) tapFeedback()
            onChange(idx)
          }}
        >
          <View className='nav-icon-wrap'>
            <Image className='nav-icon' src={current === idx ? item.on : item.off} />
          </View>
          <Text className='nav-label'>{item.label}</Text>
        </View>
      ))}
    </View>
  )
}
