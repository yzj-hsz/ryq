import { View } from '@tarojs/components'
import './index.scss'

/**
 * 文创风骨架屏：奶油底 + 茶棕 shimmer 线条，
 * 设计语言与 ui-empty（app.scss）同源。
 * - carousel：首页轮播区占位（大图块 + 圆点）
 * - card-grid：双列卡片占位 ×4（图块 + 两行文字线）
 * - detail：详情页占位（大图 + 标题线 + 三行正文线）
 */
interface Props {
  type: 'carousel' | 'card-grid' | 'detail'
}

export default function Skeleton({ type }: Props) {
  if (type === 'carousel') {
    return (
      <View className='sk sk-carousel'>
        <View className='sk-banner sk-shimmer' />
        <View className='sk-dots'>
          {[0, 1, 2].map((i) => (
            <View key={i} className='sk-dot' />
          ))}
        </View>
      </View>
    )
  }

  if (type === 'detail') {
    return (
      <View className='sk sk-detail'>
        <View className='sk-hero sk-shimmer' />
        <View className='sk-detail-pad'>
          <View className='sk-line sk-w60 sk-shimmer' />
          <View className='sk-line sk-w90 sk-shimmer' />
          <View className='sk-line sk-w80 sk-shimmer' />
          <View className='sk-line sk-w40 sk-shimmer' />
        </View>
      </View>
    )
  }

  return (
    <View className='sk sk-grid'>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} className='sk-card'>
          <View className='sk-thumb sk-shimmer' />
          <View className='sk-line sk-w80 sk-shimmer' />
          <View className='sk-line sk-w50 sk-shimmer' />
        </View>
      ))}
    </View>
  )
}
