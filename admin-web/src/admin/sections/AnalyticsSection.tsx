import { useEffect, useState } from 'react'
import { adminRequest } from '../../api'
import { Metric, SectionIntro, SimpleTable } from '../components'
import { summarizePages, summarizeTop } from '../utils'

export function AnalyticsSection() {
  const [summary, setSummary] = useState<Record<string, number>>({})
  const [events, setEvents] = useState<any[]>([])
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      adminRequest<{ summary: Record<string, number> }>('/dashboard/summary'),
      adminRequest<{ items: any[] }>(`/analytics/events?limit=500${filter ? `&event_type=${encodeURIComponent(filter)}` : ''}`),
    ])
      .then(([summaryRes, eventRes]) => {
        setSummary(summaryRes.summary || {})
        setEvents(eventRes.items || [])
      })
      .finally(() => setLoading(false))
  }, [filter])

  const pageViews = events.filter((item) => item.event_type === 'page_view')
  const clicks = events.filter((item) => item.event_type !== 'page_view')
  const topTargets = summarizeTop(events)
  const pageStats = summarizePages(pageViews)

  return (
    <div className='stack'>
      <SectionIntro title='数据分析' description='查看前端浏览量、点击量、热门内容和原始埋点记录。' />
      <div className='card-grid'>
        <Metric label='今日 PV' value={summary.today_pv} />
        <Metric label='今日 UV' value={summary.today_uv} />
        <Metric label='商品我想要点击' value={summary.total_want_clicks} />
        <Metric label='色卡工具使用' value={summary.total_color_card_uses} />
      </div>
      <div className='panel'>
        <div className='panel-header'>
          <div className='panel-title'>筛选与统计</div>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value=''>全部事件</option>
            <option value='page_view'>页面浏览</option>
            <option value='want_click'>我想要点击</option>
            <option value='color_card_use'>色卡使用</option>
          </select>
        </div>
        <div className='mini-stats'>
          <div>原始事件数：{loading ? '...' : events.length}</div>
          <div>浏览事件数：{loading ? '...' : pageViews.length}</div>
          <div>点击事件数：{loading ? '...' : clicks.length}</div>
        </div>
      </div>
      <div className='two-col'>
        <div className='panel'>
          <div className='panel-title'>热门内容排行</div>
          <SimpleTable
            columns={[
              { key: 'target', label: '内容' },
              { key: 'count', label: '次数' },
            ]}
            rows={topTargets}
          />
        </div>
        <div className='panel'>
          <div className='panel-title'>页面浏览排行</div>
          <SimpleTable
            columns={[
              { key: 'page', label: '页面路径' },
              { key: 'count', label: '浏览量' },
            ]}
            rows={pageStats}
          />
        </div>
      </div>
      <div className='panel'>
        <div className='panel-title'>原始埋点记录</div>
        <SimpleTable
          columns={[
            { key: 'event_type', label: '事件类型' },
            { key: 'page_path', label: '页面路径' },
            { key: 'target_type', label: '目标类型' },
            { key: 'target_id', label: '目标 ID' },
            { key: 'created_at', label: '时间' },
          ]}
          rows={events}
        />
      </div>
    </div>
  )
}
