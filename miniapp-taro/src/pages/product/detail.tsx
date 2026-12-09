import { useMemo, useState } from 'react'
import { View, Text, Image, Swiper, SwiperItem, ScrollView, RichText, Button } from '@tarojs/components'
import Taro, { useLoad, useRouter, useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import {
  addFavorite,
  fetchMyFavorites,
  fetchProductDetail,
  fetchWantQrcode,
  postAnalyticsEvent,
  postFootprint,
  postWantClick,
  removeFavorite,
} from '@/api/services'
import type { ProductDetail } from '@/api/types'
import { formatUrl } from '@/utils/url'
import { navigateBackOrRelaunch } from '@/utils/navigation'
import { isLoggedIn } from '@/utils/auth'
import { tapFeedback, successFeedback, failFeedback, pressHoverClass } from '@/utils/feedback'
import Skeleton from '@/components/Skeleton'
import chevronLeft from '@/assets/icons/chevron-left.png'
import { COLORS } from '@/styles/tokens'
import './detail.scss'

export default function ProductDetailPage() {
  const router = useRouter()
  const [statusPad, setStatusPad] = useState(20)
  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [faved, setFaved] = useState(false)
  const [favLoading, setFavLoading] = useState(false)
  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [qrLoading, setQrLoading] = useState(false)

  useLoad(() => {
    setStatusPad(Taro.getWindowInfo().statusBarHeight || 20)
    const id = Number(router.params.id)
    if (!id) return
    void postAnalyticsEvent({
      event_type: 'page_view',
      page_path: '/pages/product/detail',
      target_type: 'product',
      target_id: id,
    }).catch(() => {})
    fetchProductDetail(id).then(setProduct).catch(() => Taro.showToast({ title: '加载失败', icon: 'none' }))
    // 浏览足迹：仅登录用户记录，静默失败不打断浏览
    if (id && isLoggedIn()) {
      postFootprint('product', id).catch(() => {})
    }
    // 状态持久化：进入页面读取后端收藏记录，回显爱心点亮状态
    fetchMyFavorites('product')
      .then((res) => setFaved(res.items.some((item) => item.target_id === id)))
      .catch(() => {})
  })

  /* E-A 分享：商品卡（带封面图，好友打开直达本商品） */
  useShareAppMessage(() => {
    if (product) {
      void postAnalyticsEvent({
        event_type: 'share',
        page_path: '/pages/product/detail',
        target_type: 'product',
        target_id: product.id,
        meta: { from: 'menu' },
      }).catch(() => {})
      return {
        title: product.name,
        path: `/pages/product/detail?id=${product.id}`,
        imageUrl: product.cover_url ? formatUrl(product.cover_url) : undefined,
      }
    }
    return { title: '饶有趣 · 文创好物', path: '/pages/index/index' }
  })
  useShareTimeline(() => (product ? { title: product.name, query: `id=${product.id}` } : { title: '饶有趣 · 文创好物' }))

  const gallery = product?.gallery?.length ? product.gallery : product?.cover_url ? [{ url: product.cover_url, sort_order: 0 }] : []
  const processSteps = useMemo(
    () => (product?.process_text ? product.process_text.split(/\s*->\s*|\s*→\s*/) : []),
    [product?.process_text]
  )

  const onToggleFav = async () => {
    if (!product || favLoading) return
    setFavLoading(true)
    try {
      if (faved) {
        await removeFavorite('product', product.id)
        setFaved(false)
        tapFeedback()
        Taro.showToast({ title: '已取消收藏', icon: 'none' })
      } else {
        await addFavorite('product', product.id)
        setFaved(true)
        successFeedback()
        Taro.showToast({ title: '收藏成功', icon: 'none' })
      }
    } catch {
      failFeedback()
      Taro.showToast({ title: faved ? '取消收藏失败，请稍后重试' : '收藏失败，请稍后重试', icon: 'none' })
    } finally {
      setFavLoading(false)
    }
  }

  const onWant = () => {
    if (!product || qrLoading) return
    tapFeedback()
    setQrLoading(true)
    // 打开二维码视为一次「我想要」行为：同步上报埋点
    Promise.all([
      fetchWantQrcode(product.id),
      postWantClick(product.id).catch(() => {}),
    ])
      .then(([qr]) => setQrUrl(qr.qrcode_url))
      .catch(() => {
        failFeedback()
        Taro.showToast({ title: '二维码获取失败，请稍后重试', icon: 'none' })
      })
      .finally(() => setQrLoading(false))
  }

  if (!product) {
    return (
      <View className='page'>
        <Skeleton type='detail' />
      </View>
    )
  }

  return (
    <View className='page' style={{ paddingTop: `${statusPad}px` }}>
      {/* 浮动玻璃返回钮：覆盖在图集上层，44px 级命中区 */}
      <View
        className='back-fab tap-feedback'
        hoverClass={pressHoverClass()}
        style={{ top: `${statusPad + 12}px` }}
        onClick={() => navigateBackOrRelaunch()}
      >
        <Image className='back-fab-icon' src={chevronLeft} />
      </View>
      <ScrollView scrollY className='scroll'>
        {gallery.length > 0 && (
          <Swiper className='gallery' circular indicatorDots indicatorColor='rgba(255,255,255,0.4)' indicatorActiveColor={COLORS.swiperDotActive}>
            {gallery.map((item, index) => (
              <SwiperItem key={index}>
                <Image className='g-img' src={formatUrl(item.url)} mode='aspectFill' lazyLoad />
              </SwiperItem>
            ))}
          </Swiper>
        )}
        <View className='fav-row'>
          <View
            className={`fav-btn tap-feedback ${faved ? 'on' : ''}`}
            hoverClass={pressHoverClass()}
            onClick={onToggleFav}
          >
            <Text className={`fav-heart ${faved ? 'on' : ''}`}>{faved ? '♥' : '♡'}</Text>
            <Text className='fav-label'>{faved ? '已收藏' : '收藏'}</Text>
          </View>
          <View className='want-btn tap-feedback' hoverClass={pressHoverClass()} onClick={onWant}>
            <Text className='want-label'>我想要</Text>
          </View>
        </View>
        <View className='pad'>
          <Text className='title'>{product.name}</Text>
          <Text className='summary'>{product.summary}</Text>
          {product.product_type === '礼盒' && (
            <View className='card gift-entry'>
              <Text className='ch'>礼盒选配</Text>
              <Text className='cp'>固定方形礼盒，直接进入搭配盒内好物。</Text>
              <Button
                type='primary'
                className='gift-btn'
                onClick={() => Taro.navigateTo({ url: `/pages/giftbox/custom` })}
              >
                进入礼盒详情选配
              </Button>
            </View>
          )}
          {product.origin && <View className='card'><Text className='ch'>产地溯源</Text><Text className='cp'>{product.origin}</Text></View>}
          {product.producer && <View className='card'><Text className='ch'>出品方</Text><Text className='cp'>{product.producer}</Text></View>}
          {processSteps.length > 0 && (
            <View className='card'>
              <Text className='ch'>制作流程</Text>
              <View className='flow'>
                {processSteps.map((step, index) => (
                  <Text key={index} className='flow-chip'>{step}</Text>
                ))}
              </View>
            </View>
          )}
          {product.flow_steps?.length > 0 && (
            <View className='card'>
              <Text className='ch'>工序图示</Text>
              {product.flow_steps.map((step) => (
                <View key={step.step_order} className='step'>
                  <Image className='s-img' src={formatUrl(step.image_url)} mode='widthFix' lazyLoad />
                  {step.caption && <Text className='s-cap'>{step.caption}</Text>}
                </View>
              ))}
            </View>
          )}
          {product.detail_html && <View className='card'><Text className='ch'>图文详解</Text><RichText nodes={product.detail_html} /></View>}
        </View>
      </ScrollView>

      {/* 「我想要」二维码弹层：扫码联系获取同款（含默认二维码兜底） */}
      {qrUrl && (
        <View className='qr-mask' onClick={() => setQrUrl(null)}>
          <View className='qr-card' onClick={(e) => e.stopPropagation()}>
            <Text className='qr-title'>扫码联系 · 获取同款</Text>
            <Image className='qr-img' src={formatUrl(qrUrl)} mode='aspectFit' showMenuByLongpress />
            <Text className='qr-tip'>长按或截图保存二维码，通过微信扫码与我们联系</Text>
            <Text className='qr-close' onClick={() => setQrUrl(null)}>关闭</Text>
          </View>
        </View>
      )}
    </View>
  )
}
