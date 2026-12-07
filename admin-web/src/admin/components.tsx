import { adminUpload } from '../api'
import { fullUrl, splitTemplateParagraphs } from './utils'
import type { FieldConfig } from './types'

export function SectionIntro({ title, description, actions }: { title: string; description: string; actions?: React.ReactNode }) {
  return (
    <div className='section-intro'>
      <div>
        <div className='section-title'>{title}</div>
        <div className='section-desc'>{description}</div>
      </div>
      {actions ? <div className='row gap'>{actions}</div> : null}
    </div>
  )
}

export function FormGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className='panel'>
      <div className='panel-title'>{title}</div>
      <div className='form-list'>{children}</div>
    </div>
  )
}

export function FieldEditor({ field, value, onChange }: { field: FieldConfig; value: any; onChange: (value: any) => void }) {
  const uploadFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const uploaded = await adminUpload(file)
    onChange(uploaded.url)
    event.target.value = ''
  }

  return (
    <label className='field-block'>
      <span>{field.label}</span>
      {field.type === 'textarea' ? (
        <textarea value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder || ''} />
      ) : field.type === 'number' ? (
        <input type='number' value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder || ''} />
      ) : field.type === 'checkbox' ? (
        <input type='checkbox' checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
      ) : field.type === 'select' ? (
        <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
          <option value=''>请选择</option>
          {(field.options || []).map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      ) : (
        <input value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder={field.placeholder || ''} />
      )}
      {field.type === 'image' || field.type === 'video' ? (
        <div className='upload-helper'>
          <label className='ghost-btn upload-label'>
            上传{field.type === 'image' ? '图片' : '视频'}
            <input type='file' accept={field.type === 'image' ? 'image/*' : 'video/*'} hidden onChange={uploadFile} />
          </label>
          {value ? (
            field.type === 'image' ? (
              <img src={fullUrl(value)} className='inline-preview' />
            ) : (
              <video src={fullUrl(value)} className='inline-preview' controls />
            )
          ) : null}
        </div>
      ) : null}
      {field.help ? <div className='field-help'>{field.help}</div> : null}
    </label>
  )
}

export function TextTemplatePreview({ text }: { text?: string }) {
  const blocks = splitTemplateParagraphs(text)
  if (blocks.length === 0) {
    return <div className='preview-sub'>输入文案后，这里会按照前端模板排版预览。</div>
  }

  return (
    <div className='text-template-list'>
      {blocks.map((block, index) => (
        <div className='text-template-block' key={`${block}-${index}`}>
          {block.split('\n').filter(Boolean).map((line, lineIndex) => (
            <p className='text-template-line' key={`${line}-${lineIndex}`}>{line}</p>
          ))}
        </div>
      ))}
    </div>
  )
}

export function GenericPreview({ form }: { form: Record<string, any> }) {
  return (
    <div className='preview-card'>
      {form.image_url || form.cover_url ? <img className='preview-main-img' src={fullUrl(form.image_url || form.cover_url)} /> : null}
      <div className='preview-title'>{form.title || form.name || '未填写标题'}</div>
      {form.summary ? <div className='preview-sub'>{form.summary}</div> : null}
      {form.subtitle ? <div className='preview-sub'>{form.subtitle}</div> : null}
      {form.icon ? <div className='preview-sub'>图标：{form.icon}</div> : null}
      {form.link_type ? <div className='preview-sub'>跳转：{form.link_type}</div> : null}
      {form.detail_html ? <TextTemplatePreview text={form.detail_html} /> : null}
      {form.body_html ? <TextTemplatePreview text={form.body_html} /> : null}
      {form.notice_html ? <TextTemplatePreview text={form.notice_html} /> : null}
    </div>
  )
}

export function ProductPreview({ product }: { product: any }) {
  const steps = String(product.process_text || '')
    .split(/\s*->\s*|\s*→\s*/)
    .filter(Boolean)

  return (
    <div className='product-preview-card'>
      {(product.gallery?.length || 0) > 0 ? (
        <div className='preview-strip'>
          {product.gallery.map((item: any, index: number) => (
            <img key={`${item.url}-${index}`} src={fullUrl(item.url)} className='preview-thumb' />
          ))}
        </div>
      ) : product.cover_url ? (
        <img className='preview-main-img' src={fullUrl(product.cover_url)} />
      ) : null}
      <div className='preview-title'>{product.name || '未填写商品名称'}</div>
      <div className='preview-sub'>{product.summary || '这里显示商品简介。'}</div>
      <div className='preview-meta'>产地：{product.origin || '未填写'}</div>
      <div className='preview-meta'>出品方：{product.producer || '未填写'}</div>
      {steps.length ? (
        <div className='chip-row'>
          {steps.map((step) => (
            <span className='chip' key={step}>{step}</span>
          ))}
        </div>
      ) : null}
      {(product.flow_steps || []).map((item: any, index: number) => (
        <div className='step-preview' key={`${item.image_url}-${index}`}>
          {item.image_url ? <img src={fullUrl(item.image_url)} className='step-preview-img' /> : null}
          <div className='preview-sub'>{item.caption || '步骤说明'}</div>
        </div>
      ))}
      {product.detail_html ? <TextTemplatePreview text={product.detail_html} /> : null}
      {product.qr_code_url ? <img src={fullUrl(product.qr_code_url)} className='qr-preview' /> : null}
    </div>
  )
}

export function PreviewBlock({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className='panel'>
      <div className='panel-header'>
        <div className='panel-title'>{title}</div>
        {action}
      </div>
      {children}
    </div>
  )
}

export function PreviewCard({ title, subtitle, image }: { title?: string; subtitle?: string; image?: string }) {
  return (
    <div className='preview-tile'>
      {image ? <img src={fullUrl(image)} className='preview-tile-img' /> : null}
      <div className='preview-tile-title'>{title || '未命名内容'}</div>
      {subtitle ? <div className='preview-tile-sub'>{subtitle}</div> : null}
    </div>
  )
}

export function SimpleTable({
  columns,
  rows,
  loading,
}: {
  columns: Array<{ key: string; label: string }>
  rows: any[]
  loading?: boolean
}) {
  return (
    <div className='table-wrap'>
      <table className='data-table'>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={columns.length}>加载中...</td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>暂无数据</td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={row.id || row.key || index}>
                {columns.map((column) => (
                  <td key={column.key}>
                    {typeof row[column.key] === 'boolean'
                      ? row[column.key]
                        ? '是'
                        : '否'
                      : row[column.key] ?? '-'}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

export function Metric({ label, value }: { label: string; value?: number }) {
  return (
    <div className='metric-card'>
      <div className='metric-label'>{label}</div>
      <div className='metric-value'>{value ?? 0}</div>
    </div>
  )
}
