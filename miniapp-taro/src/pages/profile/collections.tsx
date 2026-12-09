import { useEffect, useState } from 'react'
import { pressHoverClass } from '@/utils/feedback'
import { View, Text, Image } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { tapFeedback } from '@/utils/feedback'
import { fetchMyFavorites, fetchMyFootprints, type FavoriteItem } from '@/api/services'
import { formatUrl } from '@/utils/url'
import { navigateBackOrRelaunch } from '@/utils/navigation'
import EmptyState from '@/components/ui/EmptyState'
import Skeleton from '@/components/Skeleton'
import './collections.scss'

type Mode = 'favorites' | 'footprints'

const META: Record<Mode, { title: string; emptyDesc: string; timeLabel: string }> = {
  favorites: { title: '我的收藏', emptyDesc: '浏览商品时点击收藏，喜欢的内容会出现在这里', timeLabel: '收藏于' },
  footprints: { title: '最近足迹', emptyDesc: '浏览过的商品会留下足迹，方便你随时回看', timeLabel: '浏览于' },
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export default function CollectionsPage() {
  const router = useRouter()
  const mode: Mode = router.params?.type === 'footprints' ? 'footprints' : 'favorites'
  const meta = META[mode]

  /* 收藏模式支持按内容类型筛选；足迹模式固定为商品 */
  const [favType, setFavType] = useState<'product' | 'daily'>('product')
  const [items, setItems] = useState<FavoriteItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    Taro.setNavigationBarTitle({ title: meta.title }).catch(() => {})
    setLoading(true)
    const loader = mode === 'favorites' ? fetchMyFavorites(favType) : fetchMyFootprints()
    loader
      .then((res) => setItems(res.items as FavoriteItem[]))
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, favType])

  const openItem = (item: FavoriteItem) => {
    if (item.exists === false) {
      Taro.showToast({ title: '该内容已下线', icon: 'none' })
      return
    }
    if (item.target_type === 'product') {
      Taro.navigateTo({ url: `/pages/product/detail?id=${item.target_id}` })
    } else if (item.target_type === 'daily') {
      Taro.navigateTo({ url: '/pages/daily/index' })
    }
  }

  const switchFavType = (t: 'product' | 'daily') => {
    if (t === favType) return
    tapFeedback()
    setLoadError(false)
    setItems([])
    setFavType(t)
  }

  if (loading) {
    return (
      <View className='col-page'>
        <Skeleton type='card-grid' />
      </View>
    )
  }

  if (loadError) {
    return (
      <View className='col-page'>
        <EmptyState title='加载失败' description='网络不太顺畅，稍后再试试' />
      </View>
    )
  }

  if (items.length === 0) {
    return (
      <View className='col-page'>
        <EmptyState title={meta.title} description={meta.emptyDesc} />
      </View>
    )
  }

  return (
    <View className='col-page'>
      {mode === 'favorites' && (
        <View className='fav-filter'>
          <View
            className={`fav-chip tap-feedback ${favType === 'product' ? 'on' : ''}`}
            hoverClass={pressHoverClass()}
            onClick={() => switchFavType('product')}
          >
            <Text>商品</Text>
          </View>
          <View
            className={`fav-chip tap-feedback ${favType === 'daily' ? 'on' : ''}`}
            hoverClass={pressHoverClass()}
            onClick={() => switchFavType('daily')}
          >
            <Text>日签</Text>
          </View>
        </View>
      )}
      <View className='col-list'>
        {items.map((item) => (
          <View
            key={item.id}
            className='col-card tap-feedback'
            hoverClass={pressHoverClass()}
            onClick={() => openItem(item)}
          >
            {item.cover_url ? (
              <Image className='col-cover' src={formatUrl(item.cover_url)} mode='aspectFill' lazyLoad />
            ) : (
              <View className='col-cover col-cover-empty'>
                <Text>暂无图</Text>
              </View>
            )}
            <View className='col-info'>
              <Text className={`col-title ${item.exists === false ? 'off' : ''}`}>
                {item.exists === false ? '该内容已下线' : item.title || '未命名内容'}
              </Text>
              <Text className='col-time'>
                {meta.timeLabel} {formatTime(mode === 'favorites' ? item.created_at : (item as any).visited_at)}
              </Text>
            </View>
            {item.exists !== false && <Text className='col-arrow'>›</Text>}
          </View>
        ))}
      </View>
      <View className='col-back-row'>
        <Text className='col-back' onClick={() => navigateBackOrRelaunch()}>返回</Text>
      </View>
    </View>
  )
}
