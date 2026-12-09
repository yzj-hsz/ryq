import { useEffect, useState } from 'react'
import { pressHoverClass } from '@/utils/feedback'
import { View, Text, Image, Swiper, SwiperItem, Video, ScrollView, RichText } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { fetchHome, fetchNotices, type NoticeItem } from '@/api/services'
import { fetchMe } from '@/api/auth'
import type { HomePayload } from '@/api/types'
import { formatUrl } from '@/utils/url'
import Skeleton from '@/components/Skeleton'
import './HomeTab.scss'

interface Props {
  active: boolean
  onSwitchTab: (index: number, cat?: string) => void
}

const emptyHome: HomePayload = {
  intro: { videos: [], ppts: [], text_html: '', video_cover: '', ppt_slides: [] },
  banners: [],
  highlights: [],
}

function looksLikeVideo(url: string) {
  return /\.(mp4|mov|m4v|webm)$/i.test(url)
}

type IntroVideo = HomePayload['intro']['videos'][0]

/**
 * 首页视频轮播：支持图片 + 视频混合。
 * - 仅当前项挂载 <Video>，切换 Swiper 时上一个视频随组件卸载自动停止，避免多视频同时播放；
 * - 当前视频静音自动播放（muted + autoplay，小程序/H5 均可自动播）；
 * - 加载中显示 loading，播放异常时降级为封面图 + 提示。
 */
function VideoCarousel({ videos }: { videos: IntroVideo[] }) {
  const [current, setCurrent] = useState(0)
  const [loadingId, setLoadingId] = useState<number | null>(null)
  const [errorIds, setErrorIds] = useState<number[]>([])

  if (!videos.length) {
    return (
      <View className='ppt-empty'><Text className='empty-text'>暂无视频资源</Text></View>
    )
  }
  const safeIndex = Math.min(current, videos.length - 1)

  return (
    <View className='ppt-wrap'>
      <Swiper
        className='ppt-swiper'
        circular
        current={safeIndex}
        onChange={(e) => {
          setCurrent(e.detail.current)
          setLoadingId(null)
        }}
      >
        {videos.map((video, index) => {
          const isCurrent = index === safeIndex
          const failed = errorIds.includes(video.id)
          const showPlayer = isCurrent && looksLikeVideo(video.video_url) && !failed
          return (
            <SwiperItem key={video.id}>
              <View className='video-cell'>
                {showPlayer ? (
                  <Video
                    className='ppt-img'
                    src={formatUrl(video.video_url)}
                    poster={video.cover_url ? formatUrl(video.cover_url) : undefined}
                    controls
                    showCenterPlayBtn
                    showMuteBtn
                    muted
                    autoplay
                    loop={videos.length < 2}
                    autoPauseIfNavigate
                    autoPauseIfOpenNative
                    onWaiting={() => setLoadingId(video.id)}
                    onPlay={() => setLoadingId((id) => (id === video.id ? null : id))}
                    // 拖进度条后小程序可能只发 onTimeUpdate/onSeeked 而不重发 onPlay，
                    // 这里同样清除 loading，防止“视频加载中”卡住不消失
                    onTimeUpdate={() => setLoadingId((id) => (id === video.id ? null : id))}
                    onSeeked={() => setLoadingId((id) => (id === video.id ? null : id))}
                    onEnded={() => {
                      // 播完自动切下一个（末尾循环回开头），新挂载的 Video 自动播放
                      if (videos.length < 2) return
                      setLoadingId(null)
                      setCurrent((safeIndex + 1) % videos.length)
                    }}
                    onError={() => {
                      setLoadingId((id) => (id === video.id ? null : id))
                      setErrorIds((ids) => (ids.includes(video.id) ? ids : [...ids, video.id]))
                    }}
                  />
                ) : (
                  <Image
                    className='ppt-img'
                    src={formatUrl(video.cover_url || video.video_url)}
                    mode='aspectFit'
                    lazyLoad
                  />
                )}
                {showPlayer && loadingId === video.id && (
                  <View className='video-loading'><Text>视频加载中...</Text></View>
                )}
                {failed && (
                  <View className='video-fallback'><Text>视频暂不可播放</Text></View>
                )}
              </View>
            </SwiperItem>
          )
        })}
      </Swiper>
      {videos.length > 1 && (
        <View className='ppt-dots'>
          {videos.map((video, index) => (
            <View key={video.id} className={`dot ${index === safeIndex ? 'on' : ''}`} />
          ))}
        </View>
      )}
    </View>
  )
}

export default function HomeTab({ active, onSwitchTab }: Props) {
  const [introTab, setIntroTab] = useState<'video' | 'ppt' | 'text'>('ppt')
  const [pptIndex, setPptIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [data, setData] = useState<HomePayload>(emptyHome)
  /* C1 公告横幅：最新置顶公告，显示 3 秒自动淡出，可手动关闭 */
  const [pinnedNotice, setPinnedNotice] = useState<NoticeItem | null>(null)
  const [noticeVisible, setNoticeVisible] = useState(false)

  const loadData = async (force = false) => {
    if (loading) return
    if (!force && loaded && !loadError) return

    setLoading(true)
    setLoadError(false)
    try {
      const result = await fetchHome()
      setData(result)
      setLoaded(true)
    } catch {
      setLoadError(true)
      if (data.banners.length === 0) {
        Taro.showToast({ title: '首页数据加载失败', icon: 'none' })
      }
    } finally {
      setLoading(false)
    }

    // 置顶公告横幅（失败静默，不影响首页主数据）
    try {
      const res = await fetchNotices()
      const pinned = res.items.find((n) => n.pinned)
      if (pinned) {
        setPinnedNotice(pinned)
        setNoticeVisible(true)
      }
    } catch {
      /* 忽略公告拉取失败 */
    }
  }

  useEffect(() => {
    if (!noticeVisible) return
    const timer = setTimeout(() => setNoticeVisible(false), 3000)
    return () => clearTimeout(timer)
  }, [noticeVisible, pinnedNotice])

  useEffect(() => {
    if (active) {
      void loadData()
    }
  }, [active])

  const onBannerTap = async (banner: HomePayload['banners'][0]) => {
    if (banner.has_detail) {
      Taro.navigateTo({ url: `/pages/common/rich-detail?type=banner&id=${banner.id}` })
      return
    }

    if (banner.link_type === 'miniprogram_page') {
      const value = banner.link_value || ''
      if (value.includes('assist/tasks') || value.includes('tools/color-card')) {
        try {
          const user = await fetchMe()
          if (value.includes('tools/color-card') && user.role === 'tourist' && user.username?.startsWith('访客')) {
            await Taro.showModal({
              title: '访客受限',
              content: '访客身份无法使用色卡 DIY 功能，请使用微信号或邮箱登录。',
              showCancel: false,
              confirmText: '我知道了',
            })
            return
          }
          if (value.includes('assist/tasks') && user.role === 'tourist') {
            await Taro.showModal({
              title: '权限受限',
              content: '任务功能仅限“工作者”或“管理员”使用，请联系管理员修改权限。',
              showCancel: false,
              confirmText: '我知道了',
            })
            return
          }
        } catch {
          // Ignore auth failures here and continue with the default navigation behavior.
        }
      }

      if (value.startsWith('/pages/')) {
        Taro.navigateTo({ url: value })
      } else if (value === 'culture') {
        onSwitchTab(1)
      } else if (value === 'play') {
        onSwitchTab(2)
      } else if (value === 'know') {
        onSwitchTab(3)
      }
    } else {
      onSwitchTab(1)
    }
  }

  return (
    <ScrollView scrollY className='tab-scroll home-tab' showScrollbar={false}>
      <View className='home-header'>
        <Text className='brand-title'>饶有趣</Text>
        <Text className='brand-sub'>非遗文化传播 · 助农助残公益展示 · 深饶文旅联动</Text>
        <View className='intro-tabs'>
          {(['video', 'ppt', 'text'] as const).map((tab) => (
            <View key={tab} className={`intro-tab ${introTab === tab ? 'active' : ''}`} onClick={() => setIntroTab(tab)}>
              {tab === 'video' ? '视频' : tab === 'ppt' ? 'PPT' : '图文'}
            </View>
          ))}
        </View>
        <View className='intro-content'>
          {loading && !loaded ? (
            <Skeleton type='carousel' />
          ) : loadError && !loaded ? (
            <View className='loading-box' onClick={() => loadData(true)}><Text>加载失败，点击重试</Text></View>
          ) : introTab === 'video' ? (
            <VideoCarousel videos={data.intro.videos} />
          ) : introTab === 'ppt' ? (
            data.intro.ppts.length ? (
              <View className='ppt-wrap'>
                <Swiper className='ppt-swiper' autoplay={data.intro.ppts.length > 1} interval={5000} duration={500} onChange={(e) => setPptIndex(e.detail.current)}>
                  {data.intro.ppts.map((ppt) => (
                    <SwiperItem key={ppt.id}>
                      <Image className='ppt-img' src={formatUrl(ppt.image_url)} mode='aspectFit' lazyLoad />
                    </SwiperItem>
                  ))}
                </Swiper>
                <View className='ppt-dots'>
                  {data.intro.ppts.map((_, index) => (
                    <View key={index} className={`dot ${pptIndex === index ? 'on' : ''}`} />
                  ))}
                </View>
              </View>
            ) : (
              <View className='ppt-empty'><Text className='empty-text'>暂无 PPT 资源</Text></View>
            )
          ) : (
            <View className='text-intro'>
              <RichText className='intro-rich' nodes={data.intro.text_html} />
            </View>
          )}
        </View>
      </View>

      {pinnedNotice && noticeVisible && (
        <View className='notice-banner animate-slide-up' onClick={() => Taro.navigateTo({ url: '/pages/notice/list' })}>
          <Text className='notice-banner-icon'>📢</Text>
          <Text className='notice-banner-title'>{pinnedNotice.title}</Text>
          <Text
            className='notice-banner-close'
            onClick={(e) => { e.stopPropagation(); setNoticeVisible(false) }}
          >
            ✕
          </Text>
        </View>
      )}

      <View className='quick-entries animate-slide-up' style={{ animationDelay: '0.1s' }}>
        <View className='quick-entry tap-feedback' hoverClass={pressHoverClass()} onClick={() => Taro.navigateTo({ url: '/pages/daily/index' })}>
          <View className='icon-wrap w5'>签</View>
          <Text className='entry-label'>今日日签</Text>
        </View>
        <View className='quick-entry tap-feedback' hoverClass={pressHoverClass()} onClick={() => onSwitchTab(1)}>
          <View className='icon-wrap w1'>文</View>
          <Text className='entry-label'>饶平文创</Text>
        </View>
        <View className='quick-entry tap-feedback' hoverClass={pressHoverClass()} onClick={() => onSwitchTab(3)}>
          <View className='icon-wrap w2'>知</View>
          <Text className='entry-label'>认识饶平</Text>
        </View>
        <View className='quick-entry tap-feedback' hoverClass={pressHoverClass()} onClick={() => onSwitchTab(1, 'assist')}>
          <View className='icon-wrap w3'>助</View>
          <Text className='entry-label'>茶染任务</Text>
        </View>
        <View className='quick-entry tap-feedback' hoverClass={pressHoverClass()} onClick={() => onSwitchTab(2)}>
          <View className='icon-wrap w4'>玩</View>
          <Text className='entry-label'>玩转饶平</Text>
        </View>
      </View>

      <View className='section-title animate-slide-up' style={{ animationDelay: '0.2s' }}><Text className='t'>精选推荐</Text></View>
      {loading && !loaded && data.banners.length === 0 && <Skeleton type='card-grid' />}
      {data.banners.length > 0 && (
        <View className='banner-grid animate-slide-up' style={{ animationDelay: '0.2s' }}>
          {data.banners.map((banner) => (
            <View key={banner.id} className='banner-item tap-feedback' hoverClass={pressHoverClass()} onClick={() => onBannerTap(banner)}>
              <Image className='banner-img' src={formatUrl(banner.image_url)} mode='aspectFill' lazyLoad />
              <View className='banner-info'><Text className='banner-title'>{banner.title}</Text></View>
            </View>
          ))}
        </View>
      )}

      <View className='section-title animate-slide-up' style={{ animationDelay: '0.3s' }}><Text className='t'>项目亮点</Text></View>
      {data.highlights.length > 0 && (
        <View className='highlight-grid animate-slide-up' style={{ animationDelay: '0.3s' }}>
          {data.highlights.map((highlight) => (
            <View key={highlight.id} className='h-card tap-feedback' hoverClass={pressHoverClass()} onClick={() => Taro.navigateTo({ url: `/pages/common/rich-detail?type=highlight&id=${highlight.id}` })}>
              <Text className='h-icon'>{highlight.icon}</Text>
              <Text className='h-title'>{highlight.title}</Text>
              <Text className='h-sum'>{highlight.summary}</Text>
            </View>
          ))}
        </View>
      )}
      <View className='bottom-pad' />
    </ScrollView>
  )
}
