import { useEffect, useMemo, useState } from 'react'
import { adminRequest } from '../../api'
import { FieldEditor, GenericPreview, SectionIntro, SimpleTable } from '../components'
import { initialForm, nextSortOrder, replaceId, serializeForm } from '../utils'
import type { CrudConfig } from '../types'

export function GenericCrudSection({ config }: { config: CrudConfig }) {
  const [rows, setRows] = useState<any[]>([])
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<any | null>(null)
  const [form, setForm] = useState<Record<string, any>>({})

  const loadRows = () => {
    setLoading(true)
    adminRequest<{ items: any[] }>(config.listPath)
      .then((res) => setRows(res.items || []))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadRows()
  }, [config.key])

  const filteredRows = useMemo(() => {
    if (!keyword.trim()) return rows
    const text = keyword.trim().toLowerCase()
    return rows.filter((row) => JSON.stringify(row).toLowerCase().includes(text))
  }, [rows, keyword])

  const openCreate = () => {
    setEditing({ id: null })
    const base = initialForm(config.fields, {})
    if (config.fields.some((f) => f.key === 'sort_order')) {
      base.sort_order = nextSortOrder(rows)
    }
    setForm(base)
  }

  const openEdit = async (row: any) => {
    let detail = row
    if (config.detailPath) {
      detail = await adminRequest<any>(replaceId(config.detailPath, row.id))
    }
    setEditing(row)
    setForm(initialForm(config.fields, detail))
  }

  const save = async () => {
    const message = editing?.id ? '确认保存本次修改吗？' : '确认新增该内容吗？'
    if (!window.confirm(message)) return
    const payload = serializeForm(config.fields, form)
    if (editing?.id) {
      await adminRequest(replaceId(config.updatePath, editing.id), 'PATCH', payload)
    } else {
      await adminRequest(config.createPath, 'POST', payload)
    }
    setEditing(null)
    loadRows()
  }

  const remove = async (row: any) => {
    if (!window.confirm(`确认删除「${row.title || row.name || row.id}」吗？删除后前端将不再展示。`)) return
    await adminRequest(replaceId(config.deletePath, row.id), 'DELETE')
    loadRows()
  }

  return (
    <div className='stack'>
      <SectionIntro
        title={config.title}
        description={config.description}
        actions={<button className='primary-btn' onClick={openCreate}>新增内容</button>}
      />
      <div className='panel'>
        <div className='panel-header'>
          <div className='panel-title'>内容列表</div>
          <input className='search-input' value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder='按标题、名称、字段搜索' />
        </div>
        <SimpleTable
          columns={[...config.columns, { key: '__actions', label: '操作' }]}
          rows={filteredRows.map((row) => ({
            ...row,
            __actions: (
              <div className='row-actions'>
                <button className='link-btn' onClick={() => openEdit(row)}>修改</button>
                <button className='link-btn danger' onClick={() => remove(row)}>删除</button>
              </div>
            ),
          }))}
          loading={loading}
        />
      </div>
      {editing ? (
        <div className='modal-mask'>
          <div className='modal-card wide'>
            <div className='modal-header'>
              <div>{editing.id ? `编辑：${config.title}` : `新增：${config.title}`}</div>
              <button className='ghost-btn' onClick={() => setEditing(null)}>关闭</button>
            </div>
            <div className='two-col'>
              <div className='form-list'>
                {config.fields.map((field) => (
                  <FieldEditor
                    key={field.key}
                    field={field}
                    value={form[field.key]}
                    onChange={(value) => setForm({ ...form, [field.key]: value })}
                  />
                ))}
              </div>
              <div className='panel preview-panel'>
                <div className='panel-title'>内容预览</div>
                <GenericPreview form={form} />
              </div>
            </div>
            <div className='form-actions'>
              <button className='ghost-btn' onClick={() => setEditing(null)}>取消</button>
              <button className='primary-btn' onClick={save}>保存</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
