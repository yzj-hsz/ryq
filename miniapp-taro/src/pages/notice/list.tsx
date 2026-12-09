import { useEffect, useState } from 'react'
import { View, Text, ScrollView } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { fetchNotices, type NoticeItem } from '@/api/services'
import { pressHoverClass } from '@/utils/feedback'
import { navigateBackOrRelaunch } from '@/utils/navigation'
import EmptyState from '@/components/ui/EmptyState'
import Skeleton from '@/components/Skeleton'
import './list.scss'

function formatTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export default function NoticeListPage() {
  const [items, setItems] = useState<NoticeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  const load = () => {
    setLoading(true)
    setLoadError(false)
    fetchNotices()
      .then((res) => setItems(res.items))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const openNotice = (item: NoticeItem) => {
    Taro.navigateTo({ url: `/pages/common/rich-detail?type=notice&id=${item.id}` })
  }

  return (
    <View className='notice-page'>
      {loading ? (
        <Skeleton type='card-grid' />
      ) : loadError ? (
        <EmptyState title='加载失败' description='网络不太顺畅，点击重试' />
      ) : items.length === 0 ? (
        <EmptyState title='暂无公告' description='平台动态和活动通知会发布在这里' />
      ) : (
        <ScrollView scrollY className='notice-scroll' showScrollbar={false}>
          {items.map((item, idx) => (
            <View
              key={item.id}
              className='notice-card tap-feedback animate-slide-up'
              hoverClass={pressHoverClass()}
              style={{ animationDelay: `${idx * 0.05}s` }}
              onClick={() => openNotice(item)}
            >
              <View className='notice-head'>
                {item.pinned && <Text className='pin-badge'>置顶</Text>}
                <Text className='notice-title'>{item.title}</Text>
              </View>
              <Text className='notice-time'>{formatTime(item.published_at)}</Text>
              <Text className='notice-arrow'>›</Text>
            </View>
          ))}
          <View className='bottom-pad' />
        </ScrollView>
      )}
      <View className='notice-back-row'>
        <Text className='notice-back' onClick={() => navigateBackOrRelaunch()}>返回</Text>
      </View>
    </View>
  )
}
