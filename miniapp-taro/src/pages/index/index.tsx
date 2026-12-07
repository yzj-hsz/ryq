import { useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, View } from '@tarojs/components'
import Taro, { useDidShow, useReady } from '@tarojs/taro'
import FloatBottomNav from '@/components/FloatBottomNav'
import HomeTab from '@/components/tabs/HomeTab'
import CultureTab from '@/components/tabs/CultureTab'
import PlayTab from '@/components/tabs/PlayTab'
import KnowTab from '@/components/tabs/KnowTab'
import ProfileTab from '@/components/tabs/ProfileTab'
import { startSplash, type SplashController } from '@/utils/splash-engine'
import { postAnalyticsEvent } from '@/api/services'
import { isLoggedIn } from '@/utils/auth'
import './index.scss'

export default function IndexPage() {
  const [tab, setTab] = useState(0)
  const [cultureCat, setCultureCat] = useState('all')
  const [statusPad, setStatusPad] = useState(20)
  /* 启动水墨动画：每次冷启动到首页播放一次 */
  const [splashOn, setSplashOn] = useState(false)
  const [splashFading, setSplashFading] = useState(false)
  const splashCtrlRef = useRef<SplashController | null>(null)
  const splashStartedRef = useRef(false)

  const onSwitchTab = (index: number, cat?: string) => {
    setTab(index)
    if (index === 1 && cat) {
      setCultureCat(cat)
    }
  }

  const dismissSplash = useCallback((fadeMs: number) => {
    setSplashFading(true)
    setTimeout(() => {
      setSplashOn(false)
      setSplashFading(false)
    }, fadeMs)
  }, [])

  useReady(() => {
    if (splashStartedRef.current) return
    splashStartedRef.current = true
    setSplashOn(true)
  })

  useEffect(() => {
    if (!splashOn) return
    let ctrl: SplashController | null = null
    try {
      Taro.createSelectorQuery()
        .select('#splashCanvas')
        .fields({ node: true })
        .exec((res) => {
          const info = res && res[0]
          if (!info || !info.node) {
            setSplashOn(false)
            return
          }
          /* 尺寸不取节点 size（部分环境返回值与真实 CSS 尺寸不符，会导致 x/y 缩放不一致），
             固定用窗口尺寸：覆盖层 100vw×100vh 与窗口一致 */
          const win = Taro.getWindowInfo()
          console.log('[splash] v5-20261207 启动', win.windowWidth, 'x', win.windowHeight, 'dpr', win.pixelRatio)
          ctrl = startSplash({
            canvas: info.node,
            cssWidth: win.windowWidth,
            cssHeight: win.windowHeight,
            dpr: win.pixelRatio || 2,
            createLayer: (w, h) => Taro.createOffscreenCanvas({ type: '2d', width: w, height: h }),
            onFinish: () => dismissSplash(420),
          })
          splashCtrlRef.current = ctrl
        })
    } catch {
      setSplashOn(false)
    }
    return () => {
      ctrl?.destroy()
      splashCtrlRef.current = null
    }
  }, [splashOn, dismissSplash])

  const skipSplash = useCallback(() => {
    if (splashCtrlRef.current) splashCtrlRef.current.skip()
    else dismissSplash(0)
  }, [dismissSplash])

  useDidShow(() => {
    if (!isLoggedIn()) {
      Taro.redirectTo({ url: '/pages/login/login' })
      return
    }
    void postAnalyticsEvent({
      event_type: 'page_view',
      page_path: '/pages/index/index',
      meta: { tab },
    }).catch(() => {})
    try {
      const sys = Taro.getSystemInfoSync()
      setStatusPad(sys.statusBarHeight || 20)
    } catch {
      setStatusPad(24)
    }
  })

  return (
    <View className='shell' style={{ paddingTop: `${statusPad}px` }}>
      <View className='body'>
        {tab === 0 && <HomeTab active onSwitchTab={onSwitchTab} />}
        {tab === 1 && <CultureTab active initialCategory={cultureCat} />}
        {tab === 2 && <PlayTab active />}
        {tab === 3 && <KnowTab active />}
        {tab === 4 && <ProfileTab active />}
      </View>
      <FloatBottomNav current={tab} onChange={setTab} />
      {splashOn && (
        <View
          className={`splash-overlay${splashFading ? ' splash-fading' : ''}`}
          onClick={skipSplash}
        >
          <Canvas
            type='2d'
            id='splashCanvas'
            className='splash-canvas'
            style={{ width: '100%', height: '100%' }}
          />
        </View>
      )}
    </View>
  )
}
