import React, { PropsWithChildren } from 'react'
import Taro, { useLaunch } from '@tarojs/taro'
import { warmupFeedback } from '@/utils/feedback'
import './app.scss'

function App({ children }: PropsWithChildren) {
  useLaunch(() => {
    // 预热操作音效播放器，消除首次点击的播放延迟
    warmupFeedback()
    // 开启右上角菜单的「发送给朋友 / 分享到朋友圈」入口；
    // 各页面的分享卡片内容由 useShareAppMessage / useShareTimeline 注册。
    // menus 参数微信官方文档支持，但 Taro 4 类型定义未收录，此处断言传入。
    try {
      Taro.showShareMenu({
        withShareTicket: false,
        menus: ['shareAppMessage', 'shareTimeline'],
      } as Taro.showShareMenu.Option)
    } catch {
      /* 个别环境不支持 menus 参数时静默降级，页面转发按钮仍可用 */
    }
  })
  return children
}

export default App

