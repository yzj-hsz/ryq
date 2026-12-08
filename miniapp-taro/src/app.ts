import React, { PropsWithChildren } from 'react'
import { useLaunch } from '@tarojs/taro'
import { warmupFeedback } from '@/utils/feedback'
import './app.scss'

function App({ children }: PropsWithChildren) {
  useLaunch(() => {
    // 预热操作音效播放器，消除首次点击的播放延迟
    warmupFeedback()
  })
  return children
}

export default App

