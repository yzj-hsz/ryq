import { useEffect, useState } from 'react'
import { publicRequest } from '../../api'
import { PreviewBlock, PreviewCard, SectionIntro } from '../components'
import type { MenuKey } from '../types'

export function PreviewCenterSection({ onJump }: { onJump: (key: MenuKey) => void }) {
  const [data, setData] = useState<{
    home?: any
    products?: any[]
    handmade?: any[]
    articles?: any[]
    promo?: any
    experiences?: any[]
    tasks?: any[]
  }>({})

  useEffect(() => {
    Promise.all([
      publicRequest<any>('/home'),
      publicRequest<{ items: any[] }>('/products'),
      publicRequest<{ items: any[] }>('/products?list_category=handmade'),
      publicRequest<{ items: any[] }>('/culture/articles'),
      publicRequest<any>('/culture/promo'),
      publicRequest<{ items: any[] }>('/experiences?region=shenzhen'),
      publicRequest<{ items: any[] }>('/task-showcases'),
    ]).then(([home, products, handmade, articles, promo, experiences, tasks]) => {
      setData({
        home,
        products: products.items || [],
        handmade: handmade.items || [],
        articles: articles.items || [],
        promo,
        experiences: experiences.items || [],
        tasks: tasks.items || [],
      })
    })
  }, [])

  return (
    <div className='stack'>
      <SectionIntro title='前端预览中心' description='直接预览当前前端展示内容，并快速跳转到对应管理模块。' />
      <PreviewBlock
        title='首页内容'
        action={<button className='ghost-btn' onClick={() => onJump('home-banners')}>去管理首页</button>}
      >
        <div className='preview-strip'>
          {(data.home?.intro?.ppts || []).slice(0, 3).map((item: any) => (
            <img key={item.id} src={item.image_url} className='preview-thumb' />
          ))}
        </div>
        <div className='preview-grid'>
          {(data.home?.banners || []).slice(0, 4).map((item: any) => (
            <PreviewCard key={item.id} title={item.title} image={item.image_url} />
          ))}
        </div>
      </PreviewBlock>
      <PreviewBlock
        title='饶平文创'
        action={<button className='ghost-btn' onClick={() => onJump('products')}>去管理商品</button>}
      >
        <div className='preview-grid'>
          {(data.products || []).slice(0, 4).map((item) => (
            <PreviewCard key={item.id} title={item.name} subtitle={item.summary} image={item.cover_url} />
          ))}
        </div>
      </PreviewBlock>
      <PreviewBlock
        title='匠心手作'
        action={<button className='ghost-btn' onClick={() => onJump('products')}>查看 handmade 商品</button>}
      >
        <div className='preview-grid'>
          {(data.handmade || []).slice(0, 4).map((item) => (
            <PreviewCard key={item.id} title={item.name} subtitle={item.summary} image={item.cover_url} />
          ))}
        </div>
      </PreviewBlock>
      <PreviewBlock
        title='认识饶平'
        action={<button className='ghost-btn' onClick={() => onJump('culture-articles')}>去管理文化图文</button>}
      >
        <div className='preview-hero'>
          <PreviewCard title={data.promo?.title} subtitle={data.promo?.subtitle} image={data.promo?.cover_url} />
        </div>
        <div className='preview-grid'>
          {(data.articles || []).slice(0, 4).map((item) => (
            <PreviewCard key={item.id} title={item.title} subtitle={item.summary} image={item.cover_url} />
          ))}
        </div>
      </PreviewBlock>
      <PreviewBlock
        title='玩转饶平'
        action={<button className='ghost-btn' onClick={() => onJump('experiences')}>去管理体验项目</button>}
      >
        <div className='preview-grid'>
          {(data.experiences || []).slice(0, 4).map((item) => (
            <PreviewCard key={item.id} title={item.name} subtitle={item.summary} image={item.cover_url} />
          ))}
        </div>
      </PreviewBlock>
      <PreviewBlock
        title='茶染任务'
        action={<button className='ghost-btn' onClick={() => onJump('task-showcases')}>去管理任务</button>}
      >
        <div className='preview-grid'>
          {(data.tasks || []).slice(0, 4).map((item) => (
            <PreviewCard key={item.id} title={item.name} subtitle={item.deadline_note} image={item.cover_url} />
          ))}
        </div>
      </PreviewBlock>
    </div>
  )
}
