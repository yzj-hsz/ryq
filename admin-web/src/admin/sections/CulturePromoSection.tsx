import { useEffect, useState } from 'react'
import { adminRequest } from '../../api'
import { FieldEditor, PreviewCard, SectionIntro } from '../components'

export function CulturePromoSection() {
  const [form, setForm] = useState<any>({ title: '', subtitle: '', cover_url: '', video_url: '' })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    adminRequest<any>('/culture/promo')
      .then((res) => setForm({ ...res }))
      .finally(() => setLoading(false))
  }, [])

  const save = async () => {
    if (!window.confirm('确认保存认识饶平宣传区吗？')) return
    await adminRequest('/culture/promo', 'PATCH', form)
    window.alert('保存成功')
  }

  return (
    <div className='stack'>
      <SectionIntro title='认识饶平宣传区' description='管理宣传视频封面区，支持本地上传封面图和视频地址。' />
      <div className='two-col'>
        <div className='panel'>
          <div className='panel-title'>编辑表单</div>
          <FieldEditor field={{ key: 'title', label: '标题', type: 'text' }} value={form.title} onChange={(value) => setForm({ ...form, title: value })} />
          <FieldEditor field={{ key: 'subtitle', label: '副标题', type: 'textarea' }} value={form.subtitle} onChange={(value) => setForm({ ...form, subtitle: value })} />
          <FieldEditor field={{ key: 'cover_url', label: '封面图', type: 'image' }} value={form.cover_url} onChange={(value) => setForm({ ...form, cover_url: value })} />
          <FieldEditor field={{ key: 'video_url', label: '视频地址', type: 'video' }} value={form.video_url} onChange={(value) => setForm({ ...form, video_url: value })} />
          <div className='form-actions'>
            <button className='primary-btn' onClick={save} disabled={loading}>保存宣传区</button>
          </div>
        </div>
        <div className='panel'>
          <div className='panel-title'>前端预览</div>
          <PreviewCard title={form.title} subtitle={form.subtitle} image={form.cover_url} />
          <div className='muted-text'>视频地址：{form.video_url || '未配置'}</div>
        </div>
      </div>
    </div>
  )
}
