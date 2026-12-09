import { useEffect, useState } from 'react'
import { Button, Image, View, Text } from '@tarojs/components'
import Taro, { useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import { fetchDailyCard, fetchMyFavorites, addFavorite, removeFavorite, postAnalyticsEvent, type DailyCardPayload } from '@/api/services'
import { pressHoverClass, tapFeedback, successFeedback } from '@/utils/feedback'
import { formatUrl } from '@/utils/url'
import { navigateBackOrRelaunch } from '@/utils/navigation'
import Skeleton from '@/components/Skeleton'
import './index.scss'

const FALLBACK_COPY: DailyCardPayload = {
  date: '',
  copy_id: null,
  title: '日签 · 今天的一抹茶色',
  content: '愿今日如茶染：初时清淡，遇水愈浓，久而不褪。',
  image_url: null,
}

function formatDate(iso: string): string {
  const d = iso ? new Date(`${iso}T00:00:00`) : new Date()
  if (Number.isNaN(d.getTime())) return ''
  const weekdays = ['日', '一', '二', '三', '四', '五', '六']
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · 星期${weekdays[d.getDay()]}`
}

export default function DailyCardPage() {
  const [card, setCard] = useState<DailyCardPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [favId, setFavId] = useState<number | null>(null)

  const display = card ?? FALLBACK_COPY

  useEffect(() => {
    Taro.setNavigationBarTitle({ title: '今日日签' }).catch(() => {})
    fetchDailyCard()
      .then(async (res) => {
        setCard(res)
        void postAnalyticsEvent({ event_type: 'page_view', page_path: '/pages/daily/index', target_type: 'daily', target_id: res.copy_id ?? undefined }).catch(() => {})
        // 已收藏检查（未登录静默跳过）
        if (res.copy_id) {
          try {
            const favRes = await fetchMyFavorites('daily')
            const hit = favRes.items.find((it) => it.target_id === res.copy_id)
            if (hit) setFavId(hit.id)
          } catch {
            /* 忽略收藏态获取失败 */
          }
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }, [])

  /* E-A 分享：日签卡（同日全用户同卡，分享出去大家看到同一张） */
  useShareAppMessage(() => {
    void postAnalyticsEvent({ event_type: 'share', page_path: '/pages/daily/index', target_type: 'daily', target_id: display.copy_id ?? undefined, meta: { from: 'menu' } }).catch(() => {})
    return {
      title: `饶有趣日签 · ${display.title}`,
      path: '/pages/daily/index',
      imageUrl: display.image_url ? formatUrl(display.image_url) : undefined,
    }
  })
  useShareTimeline(() => ({ title: `饶有趣日签 · ${display.title}` }))

  const toggleFavorite = async () => {
    if (!display.copy_id) return
    tapFeedback()
    try {
      if (favId) {
        await removeFavorite('daily', display.copy_id)
        setFavId(null)
        Taro.showToast({ title: '已取消收藏', icon: 'none' })
      } else {
        const res = await addFavorite('daily', display.copy_id)
        setFavId(res.id ?? 0)
        successFeedback()
        Taro.showToast({ title: '已收藏', icon: 'success' })
      }
    } catch {
      Taro.showToast({ title: '操作失败，请先登录', icon: 'none' })
    }
  }

  return (
    <View className='daily-page'>
      <View className='daily-canvas'>
        {loading ? (
          <Skeleton type='detail' />
        ) : loadError ? (
          <View className='daily-error' onClick={() => { setLoadError(false); setLoading(true); fetchDailyCard().then(setCard).catch(() => setLoadError(true)).finally(() => setLoading(false)) }}>
            <Text>加载失败，点击重试</Text>
          </View>
        ) : (
          <View className='daily-card'>
            <View className='card-top'>
              <Text className='card-date'>{formatDate(display.date)}</Text>
              <Text className='card-brand'>饶有趣 · 日签</Text>
            </View>
            {display.image_url ? (
              <Image className='card-img' src={formatUrl(display.image_url)} mode='aspectFill' lazyLoad />
            ) : (
              <View className='card-img card-img-empty'>
                <Text className='empty-mark'>染</Text>
              </View>
            )}
            <View className='card-body'>
              <Text className='card-title'>{display.title}</Text>
              <Text className='card-content'>{display.content}</Text>
            </View>
            <View className='card-seal'>
              <Text className='seal-text'>饶\n有趣</Text>
            </View>
          </View>
        )}
      </View>

      {!loading && !loadError && (
        <View className='daily-actions'>
          <View
            className={`action-btn ${favId ? 'faved' : ''} tap-feedback`}
            hoverClass={pressHoverClass()}
            onClick={toggleFavorite}
          >
            <Text className='action-icon'>{favId ? '♥' : '♡'}</Text>
            <Text className='action-label'>{favId ? '已收藏' : '收藏'}</Text>
          </View>
          <Button
            className='action-btn share-btn tap-feedback'
            hoverClass={pressHoverClass()}
            openType='share'
          >
            <Text className='action-icon'>⇪</Text>
            <Text className='action-label'>分享给好友</Text>
          </Button>
        </View>
      )}

      <View className='daily-back-row'>
        <Text className='daily-back' onClick={() => navigateBackOrRelaunch()}>返回</Text>
      </View>
    </View>
  )
}
