import { useState } from 'react'
import { View, Text, Image, ScrollView, RichText } from '@tarojs/components'
import Taro, { useLoad, useRouter } from '@tarojs/taro'
import { fetchCultureArticleDetail } from '@/api/services'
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
