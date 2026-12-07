import { useEffect, useMemo, useState } from 'react'
import { adminRequest } from '../../api'
import { FieldEditor, FormGroup, ProductPreview, SectionIntro, SimpleTable } from '../components'
import { emptyProduct, nextSortOrder } from '../utils'

export function ProductSection() {
  const [rows, setRows] = useState<any[]>([])
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<any | null>(null)
  const [form, setForm] = useState<any>(emptyProduct())

  const load = () => {
    setLoading(true)
    adminRequest<{ items: any[] }>('/products')
      .then((res) => setRows(res.items || []))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const filteredRows = useMemo(() => {
    if (!keyword.trim()) return rows
    const text = keyword.trim().toLowerCase()
    return rows.filter((row) => JSON.stringify(row).toLowerCase().includes(text))
  }, [rows, keyword])

  const openCreate = () => {
    setEditing({ id: null })
    setForm({ ...emptyProduct(), sort_order: nextSortOrder(rows) })
  }

  const openEdit = async (row: any) => {
    const detail = await adminRequest<any>(`/products/${row.id}`)
    setEditing(row)
    setForm({
      ...emptyProduct(),
      ...detail,
      flow_steps: detail.flow_steps || [],
      gallery: detail.gallery || [],
    })
  }

  const save = async () => {
    const payload = {
      ...form,
      sort_order: Number(form.sort_order || 0),
      gallery: (form.gallery || []).map((item: any, index: number) => ({
        url: item.url,
        sort_order: Number(item.sort_order ?? index),
      })),
      flow_steps: (form.flow_steps || []).map((item: any, index: number) => ({
        step_order: Number(item.step_order ?? index + 1),
        image_url: item.image_url,
        caption: item.caption,
      })),
    }

    if (!window.confirm(editing?.id ? '确认保存对该商品的修改吗？' : '确认新增该商品吗？')) return
    if (editing?.id) {
      await adminRequest(`/products/${editing.id}`, 'PATCH', payload)
    } else {
      await adminRequest('/products', 'POST', payload)
    }
    setEditing(null)
    load()
  }

  const remove = async (row: any) => {
    if (!window.confirm(`确认删除该商品吗？删除后前端列表与详情页将不可访问。`)) return
    await adminRequest(`/products/${row.id}`, 'DELETE')
    load()
  }

  const updateGallery = (index: number, patch: Record<string, any>) => {
    const gallery = [...form.gallery]
    gallery[index] = { ...gallery[index], ...patch }
    setForm({ ...form, gallery })
  }

  const updateFlowStep = (index: number, patch: Record<string, any>) => {
    const flowSteps = [...form.flow_steps]
    flowSteps[index] = { ...flowSteps[index], ...patch }
    setForm({ ...form, flow_steps: flowSteps })
  }

  return (
    <div className='stack'>
      <SectionIntro
        title='商品管理'
        description='重点模块：支持商品基础信息、图集、工序图示、纯文本详情文案和二维码配置，并提供前端详情页预览。'
        actions={<button className='primary-btn' onClick={openCreate}>新增商品</button>}
      />
      <div className='panel'>
        <div className='panel-header'>
          <div className='panel-title'>商品列表</div>
          <input className='search-input' value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder='搜索商品名、类型、分类' />
        </div>
        <SimpleTable
          columns={[
            { key: 'name', label: '商品名称' },
            { key: 'product_type', label: '商品类型' },
            { key: 'list_category', label: '列表分类' },
            { key: 'status', label: '状态' },
            { key: 'sort_order', label: '排序' },
            { key: '__actions', label: '操作' },
          ]}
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
          <div className='modal-card xwide'>
            <div className='modal-header'>
              <div>{editing.id ? `编辑商品：${editing.name || ''}` : '新增商品'}</div>
              <button className='ghost-btn' onClick={() => setEditing(null)}>关闭</button>
            </div>
            <div className='product-layout'>
              <div className='product-form'>
                <FormGroup title='基础信息'>
                  <FieldEditor field={{ key: 'name', label: '商品名称', type: 'text' }} value={form.name} onChange={(value) => setForm({ ...form, name: value })} />
                  <FieldEditor field={{ key: 'summary', label: '商品简介', type: 'textarea' }} value={form.summary} onChange={(value) => setForm({ ...form, summary: value })} />
                  <FieldEditor field={{ key: 'producer', label: '出品方', type: 'text' }} value={form.producer} onChange={(value) => setForm({ ...form, producer: value })} />
                  <FieldEditor field={{ key: 'origin', label: '产地', type: 'text' }} value={form.origin} onChange={(value) => setForm({ ...form, origin: value })} />
                  <FieldEditor
                    field={{
                      key: 'product_type',
                      label: '商品类型',
                      type: 'select',
                      options: [
                        { label: '礼盒', value: '礼盒' },
                        { label: '助农', value: '助农' },
                        { label: '匠心', value: '匠心' },
                      ],
                    }}
                    value={form.product_type}
                    onChange={(value) => setForm({ ...form, product_type: value })}
                  />
                </FormGroup>
                <FormGroup title='列表展示设置'>
                  <FieldEditor
                    field={{
                      key: 'list_category',
                      label: '列表分类',
                      type: 'select',
                      options: [
                        { label: '礼盒定制 brand', value: 'brand' },
                        { label: '联农助农 farm', value: 'farm' },
                        { label: '扶残助残 assist', value: 'assist' },
                        { label: '匠心手作 handmade', value: 'handmade' },
                      ],
                    }}
                    value={form.list_category}
                    onChange={(value) => setForm({ ...form, list_category: value })}
                  />
                  <FieldEditor field={{ key: 'primary_category', label: '一级分类', type: 'text' }} value={form.primary_category} onChange={(value) => setForm({ ...form, primary_category: value })} />
                  <FieldEditor field={{ key: 'cover_url', label: '商品封面图', type: 'image' }} value={form.cover_url} onChange={(value) => setForm({ ...form, cover_url: value })} />
                  <FieldEditor field={{ key: 'sort_order', label: '排序值', type: 'number' }} value={form.sort_order} onChange={(value) => setForm({ ...form, sort_order: value })} />
                  <FieldEditor
                    field={{
                      key: 'status',
                      label: '状态',
                      type: 'select',
                      options: [
                        { label: '已发布', value: 'published' },
                        { label: '草稿', value: 'draft' },
                        { label: '归档', value: 'archived' },
                      ],
                    }}
                    value={form.status}
                    onChange={(value) => setForm({ ...form, status: value })}
                  />
                </FormGroup>
                <FormGroup title='详情主体内容'>
                  <FieldEditor field={{ key: 'process_text', label: '制作流程文本', type: 'textarea', help: '建议格式：采茶 -> 晒青 -> 茶染 -> 晾晒' }} value={form.process_text} onChange={(value) => setForm({ ...form, process_text: value })} />
                  <FieldEditor field={{ key: 'detail_html', label: '详情文案', type: 'textarea', help: '输入纯文本即可，前端自动生成好看的图文区块。' }} value={form.detail_html} onChange={(value) => setForm({ ...form, detail_html: value })} />
                  <FieldEditor field={{ key: 'qr_code_url', label: '我想要二维码', type: 'image' }} value={form.qr_code_url} onChange={(value) => setForm({ ...form, qr_code_url: value })} />
                </FormGroup>
                <FormGroup title='图集管理'>
                  {(form.gallery || []).map((item: any, index: number) => (
                    <div className='array-card' key={`gallery-${index}`}>
                      <div className='array-card-header'>
                        <div>图集 #{index + 1}</div>
                        <button className='link-btn danger' onClick={() => setForm({ ...form, gallery: form.gallery.filter((_: any, idx: number) => idx !== index) })}>删除</button>
                      </div>
                      <FieldEditor field={{ key: 'url', label: '图片', type: 'image' }} value={item.url} onChange={(value) => updateGallery(index, { url: value })} />
                      <FieldEditor field={{ key: 'sort_order', label: '排序', type: 'number' }} value={item.sort_order} onChange={(value) => updateGallery(index, { sort_order: value })} />
                    </div>
                  ))}
                  <button className='ghost-btn' onClick={() => setForm({ ...form, gallery: [...form.gallery, { url: '', sort_order: form.gallery.length }] })}>新增图集图片</button>
                </FormGroup>
                <FormGroup title='工序图示管理'>
                  {(form.flow_steps || []).map((item: any, index: number) => (
                    <div className='array-card' key={`step-${index}`}>
                      <div className='array-card-header'>
                        <div>工序步骤 #{index + 1}</div>
                        <button className='link-btn danger' onClick={() => setForm({ ...form, flow_steps: form.flow_steps.filter((_: any, idx: number) => idx !== index) })}>删除</button>
                      </div>
                      <FieldEditor field={{ key: 'step_order', label: '步骤序号', type: 'number' }} value={item.step_order} onChange={(value) => updateFlowStep(index, { step_order: value })} />
                      <FieldEditor field={{ key: 'image_url', label: '工序图片', type: 'image' }} value={item.image_url} onChange={(value) => updateFlowStep(index, { image_url: value })} />
                      <FieldEditor field={{ key: 'caption', label: '说明文字', type: 'text' }} value={item.caption} onChange={(value) => updateFlowStep(index, { caption: value })} />
                    </div>
                  ))}
                  <button className='ghost-btn' onClick={() => setForm({ ...form, flow_steps: [...form.flow_steps, { step_order: form.flow_steps.length + 1, image_url: '', caption: '' }] })}>新增工序步骤</button>
                </FormGroup>
              </div>
              <div className='product-preview'>
                <div className='panel sticky'>
                  <div className='panel-title'>前端效果预览</div>
                  <ProductPreview product={form} />
                </div>
              </div>
            </div>
            <div className='form-actions'>
              <button className='ghost-btn' onClick={() => setEditing(null)}>取消</button>
              <button className='primary-btn' onClick={save}>保存商品</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
