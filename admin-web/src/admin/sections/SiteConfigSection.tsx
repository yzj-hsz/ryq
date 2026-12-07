import { useEffect, useState } from 'react'
import { adminRequest } from '../../api'
import { SectionIntro } from '../components'

export function SiteConfigSection() {
  const [rows, setRows] = useState<Array<{ key: string; value: string }>>([])

  const load = () => {
    adminRequest<{ items: Array<{ key: string; value: string }> }>('/site-config').then((res) => setRows(res.items || []))
  }

  useEffect(() => {
    load()
  }, [])

  const save = async () => {
    if (!window.confirm('确认保存站点配置吗？')) return
    await adminRequest('/site-config', 'PATCH', { items: rows })
    window.alert('保存成功')
  }

  return (
    <div className='stack'>
      <SectionIntro title='站点配置' description='管理默认二维码等基础配置项。' />
      <div className='panel'>
        {rows.map((row, index) => (
          <div className='config-row' key={`${row.key}-${index}`}>
            <input
              value={row.key}
              onChange={(e) => {
                const next = [...rows]
                next[index] = { ...next[index], key: e.target.value }
                setRows(next)
              }}
              placeholder='配置键'
            />
            <textarea
              value={row.value}
              onChange={(e) => {
                const next = [...rows]
                next[index] = { ...next[index], value: e.target.value }
                setRows(next)
              }}
              placeholder='配置值'
            />
          </div>
        ))}
        <div className='form-actions'>
          <button className='ghost-btn' onClick={() => setRows([...rows, { key: '', value: '' }])}>新增配置项</button>
          <button className='primary-btn' onClick={save}>保存配置</button>
        </div>
      </div>
    </div>
  )
}
