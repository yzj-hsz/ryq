import { useEffect, useState } from 'react'
import { adminRequest, adminUpload } from '../../api'
import { SectionIntro } from '../components'
import { fullUrl } from '../utils'

export function MediaLibrarySection() {
  const [rows, setRows] = useState<any[]>([])
  const [type, setType] = useState('')
  const [keyword, setKeyword] = useState('')
  const [uploading, setUploading] = useState(false)

  const load = () => {
    adminRequest<{ items: any[] }>(`/uploads?limit=200${type ? `&type=${encodeURIComponent(type)}` : ''}${keyword ? `&keyword=${encodeURIComponent(keyword)}` : ''}`)
      .then((res) => setRows(res.items || []))
  }

  useEffect(() => {
    load()
  }, [type])

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      await adminUpload(file)
      load()
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  return (
    <div className='stack'>
      <SectionIntro title='媒体库' description='查看已上传的图片与视频，支持筛选、预览和继续复用。' />
      <div className='panel'>
        <div className='panel-header'>
          <div className='row gap'>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value=''>全部类型</option>
              <option value='image'>图片</option>
              <option value='video'>视频</option>
            </select>
            <input className='search-input' value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder='按文件名搜索' />
            <button className='ghost-btn' onClick={load}>搜索</button>
          </div>
          <label className='primary-btn upload-label'>
            {uploading ? '上传中...' : '上传文件'}
            <input type='file' hidden onChange={upload} />
          </label>
        </div>
        <div className='media-grid'>
          {rows.map((item) => (
            <div key={item.url} className='media-card'>
              {item.file_type === 'image' ? (
                <img src={fullUrl(item.url)} className='media-cover' />
              ) : (
                <video src={fullUrl(item.url)} className='media-cover' controls />
              )}
              <div className='media-meta'>
                <div className='media-name'>{item.filename}</div>
                <div className='media-url'>{item.url}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
