import { API_BASE } from '../api'
import type { FieldConfig } from './types'

export function fullUrl(url?: string) {
  if (!url) return ''
  if (/^https?:\/\//.test(url)) return url
  const base = API_BASE.replace(/\/api\/v1$/, '')
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`
}

export function replaceId(path: string, id: string | number) {
  return path.replace(':id', String(id))
}

export function initialForm(fields: FieldConfig[], source: Record<string, any>) {
  const result: Record<string, any> = {}
  fields.forEach((field) => {
    if (field.type === 'checkbox') result[field.key] = Boolean(source[field.key])
    else result[field.key] = source[field.key] ?? ''
  })
  return result
}

/** 新增表单默认排序：列表当前最大 sort_order + 1，空列表返回 0 */
export function nextSortOrder(rows: Array<Record<string, any>>) {
  return rows.reduce((max, row) => Math.max(max, Number(row.sort_order ?? -1)), -1) + 1
}

export function serializeForm(fields: FieldConfig[], form: Record<string, any>) {
  const result: Record<string, any> = {}
  fields.forEach((field) => {
    const value = form[field.key]
    if (field.type === 'number') result[field.key] = Number(value || 0)
    else if (field.type === 'checkbox') result[field.key] = Boolean(value)
    else result[field.key] = value
  })
  return result
}

export function splitTemplateParagraphs(text?: string) {
  return String(text || '')
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function summarizeTop(events: any[]) {
  const counter = new Map<string, number>()
  events.forEach((item) => {
    const key = `${item.target_type || item.event_type}:${item.target_id || item.page_path || 'unknown'}`
    counter.set(key, (counter.get(key) || 0) + 1)
  })
  return [...counter.entries()]
    .map(([target, count]) => ({ target, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
}

export function summarizePages(events: any[]) {
  const counter = new Map<string, number>()
  events.forEach((item) => {
    const key = item.page_path || 'unknown'
    counter.set(key, (counter.get(key) || 0) + 1)
  })
  return [...counter.entries()]
    .map(([page, count]) => ({ page, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
}

export function emptyProduct() {
  return {
    name: '',
    summary: '',
    cover_url: '',
    product_type: '礼盒',
    list_category: 'brand',
    primary_category: '',
    producer: '',
    origin: '',
    process_text: '',
    detail_html: '',
    qr_code_url: '',
    sort_order: 0,
    status: 'published',
    flow_steps: [],
    gallery: [],
  }
}
