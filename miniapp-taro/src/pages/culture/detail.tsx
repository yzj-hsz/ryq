import { useState } from 'react'
import { View, Text, Image, ScrollView, RichText } from '@tarojs/components'
import Taro, { useLoad, useRouter, useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import { fetchCultureArticleDetail, postAnalyticsEvent } from '@/api/services'
import Skeleton from '@/components/Skeleton'
import { formatUrl } from '@/utils/url'
import { navigateBackOrRelaunch } from '@/utils/navigation'
import './detail.scss'

export default function CultureDetailPage() {
  const router = useRouter()
  const [article, setArticle] = useState<{ title: string; cover_url: string; summary: string; body_html: string } | null>(null)

  useLoad(() => {
    const id = Number(router.params.id)
    if (!id) return
    fetchCultureArticleDetail(id).then(setArticle).catch(() => Taro.showToast({ title: '加载失败', icon: 'none' }))
  })

  /* E-A 分享：文化文章卡（带封面图） */
  useShareAppMessage(() => {
    if (article) {
      void postAnalyticsEvent({
        event_type: 'share',
        page_path: '/pages/culture/detail',
        target_type: 'culture_article',
        target_id: Number(router.params.id),
        meta: { from: 'menu' },
      }).catch(() => {})
      return {
        title: article.title,
        path: `/pages/culture/detail?id=${router.params.id}`,
        ...(article.cover_url ? { imageUrl: formatUrl(article.cover_url) } : {}),
      }
    }
    return { title: '饶有趣 · 文化', path: '/pages/index/index' }
  })
  useShareTimeline(() => (article ? { title: article.title } : { title: '饶有趣 · 文化' }))

  if (!article) {
    return (
      <View className='sub-page'>
        <Skeleton type='detail' />
      </View>
    )
  }

  return (
    <View className='sub-page'>
      <Text className='back' onClick={() => navigateBackOrRelaunch()}>返回</Text>
      <ScrollView scrollY>
        <Image className='cover' src={formatUrl(article.cover_url)} mode='aspectFill' lazyLoad />
        <View className='body'>
          <Text className='title'>{article.title}</Text>
          <Text className='summary'>{article.summary}</Text>
          <RichText nodes={article.body_html} />
        </View>
      </ScrollView>
    </View>
  )
}
