import { useState } from 'react'
import { View, Text, Image, ScrollView, RichText } from '@tarojs/components'
import Taro, { useLoad, useRouter, useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import { fetchExperienceDetail, postAnalyticsEvent } from '@/api/services'
import Skeleton from '@/components/Skeleton'
import { formatUrl } from '@/utils/url'
import { navigateBackOrRelaunch } from '@/utils/navigation'
import './detail-page.scss'

export default function ExperienceDetailPage() {
  const router = useRouter()
  const [data, setData] = useState<Record<string, unknown> | null>(null)

  useLoad(() => {
    const id = Number(router.params.id)
    if (!id) return
    fetchExperienceDetail(id).then(setData).catch(() => Taro.showToast({ title: '加载失败', icon: 'none' }))
  })

  /* E-A 分享：体验活动卡（带封面图） */
  useShareAppMessage(() => {
    if (data) {
      void postAnalyticsEvent({
        event_type: 'share',
        page_path: '/pages/experience/detail',
        target_type: 'experience',
        target_id: Number(router.params.id),
        meta: { from: 'menu' },
      }).catch(() => {})
      return {
        title: String(data.name || '饶有趣 · 体验活动'),
        path: `/pages/experience/detail?id=${router.params.id}`,
        ...(data.cover_url ? { imageUrl: formatUrl(String(data.cover_url)) } : {}),
      }
    }
    return { title: '饶有趣 · 体验活动', path: '/pages/index/index' }
  })
  useShareTimeline(() => (data ? { title: String(data.name || '饶有趣 · 体验活动') } : { title: '饶有趣 · 体验活动' }))

  if (!data) {
    return (
      <View className='exp-detail-page'>
        <Skeleton type='detail' />
      </View>
    )
  }

  return (
    <View className='exp-detail-page'>
      <Text className='exp-detail-back' onClick={() => navigateBackOrRelaunch()}>返回</Text>
      <ScrollView scrollY className='exp-detail-scroll'>
        <Image className='exp-detail-cover' src={formatUrl(String(data.cover_url || ''))} mode='aspectFill' lazyLoad />
        <View className='exp-detail-body'>
          <Text className='exp-detail-title'>{String(data.name || '')}</Text>
          <Text className='exp-detail-meta'>地点：{String(data.location || '')} · 时长：{String(data.duration_note || '')}</Text>
          <Text className='exp-detail-summary'>{String(data.summary || '')}</Text>
          {Boolean(data.flow_text) && <View className='exp-detail-card'><Text className='exp-detail-card-title'>体验流程</Text><Text>{String(data.flow_text)}</Text></View>}
          {Boolean(data.value_text) && <View className='exp-detail-card'><Text className='exp-detail-card-title'>非遗价值</Text><Text>{String(data.value_text)}</Text></View>}
          {Boolean(data.notice_html) && <View className='exp-detail-card'><RichText className='exp-detail-rich-content' nodes={String(data.notice_html)} /></View>}
        </View>
      </ScrollView>
    </View>
  )
}
