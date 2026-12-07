import { useEffect, useState } from 'react'
import { adminRequest } from '../../api'
import { SectionIntro } from '../components'
import type { MenuKey } from '../types'

export function DashboardSection({ onJump }: { onJump: (key: MenuKey) => void }) {
  const [summary, setSummary] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    adminRequest<{ summary: Record<string, number> }>('/dashboard/summary')
      .then((res) => setSummary(res.summary || {}))
      .finally(() => setLoading(false))
  }, [])

  const cards = [
    ['总用户数', summary.total_users],
    ['今日新增用户', summary.new_users_today],
    ['今日 PV', summary.today_pv],
    ['今日 UV', summary.today_uv],
    ['商品我想要点击', summary.total_want_clicks],
    ['色卡工具使用量', summary.total_color_card_uses],
  ]

  return (
    <div className='stack'>
      <SectionIntro
        title='工作台'
        description='查看管理端概览、访问数据和快捷入口。'
        actions={
          <>
            <button className='ghost-btn' onClick={() => onJump('analytics')}>查看数据分析</button>
            <button className='ghost-btn' onClick={() => onJump('preview')}>打开前端预览中心</button>
          </>
        }
      />
      <div className='card-grid'>
        {cards.map(([label, value]) => (
          <div className='metric-card' key={label}>
            <div className='metric-label'>{label}</div>
            <div className='metric-value'>{loading ? '...' : value ?? 0}</div>
          </div>
        ))}
      </div>
      <div className='panel'>
        <div className='panel-title'>快捷操作</div>
        <div className='shortcut-row'>
          <button className='primary-btn' onClick={() => onJump('products')}>进入商品管理</button>
          <button className='ghost-btn' onClick={() => onJump('home-banners')}>管理精选推荐</button>
          <button className='ghost-btn' onClick={() => onJump('task-showcases')}>管理茶染任务</button>
          <button className='ghost-btn' onClick={() => onJump('media')}>打开媒体库</button>
        </div>
      </div>
    </div>
  )
}
