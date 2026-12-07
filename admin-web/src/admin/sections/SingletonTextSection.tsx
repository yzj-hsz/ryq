import { useEffect, useState } from 'react'
import { fetchHomeIntroText, saveHomeIntroText } from '../../api'
import { SectionIntro, TextTemplatePreview } from '../components'

export function SingletonTextSection() {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchHomeIntroText()
      .then((res) => setText(res.text || ''))
      .finally(() => setLoading(false))
  }, [])

  const save = async () => {
    if (!window.confirm('确认保存首页图文介绍吗？')) return
    await saveHomeIntroText(text)
    window.alert('保存成功')
  }

  return (
    <div className='stack'>
      <SectionIntro title='首页图文介绍' description='后台只需输入纯文本，前端会自动套用统一图文模板。' />
      <div className='two-col'>
        <div className='panel'>
          <div className='panel-title'>文案编辑</div>
          <textarea className='big-textarea' value={text} onChange={(e) => setText(e.target.value)} />
          <div className='form-actions'>
            <button className='primary-btn' onClick={save} disabled={loading}>保存首页图文</button>
          </div>
        </div>
        <div className='panel'>
          <div className='panel-title'>模板预览</div>
          <TextTemplatePreview text={text} />
        </div>
      </div>
    </div>
  )
}
