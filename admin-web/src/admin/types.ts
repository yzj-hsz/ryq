export type MenuKey =
  | 'dashboard'
  | 'analytics'
  | 'preview'
  | 'home-videos'
  | 'home-ppts'
  | 'home-intro-text'
  | 'home-banners'
  | 'home-highlights'
  | 'products'
  | 'giftboxes'
  | 'giftbox-goods'
  | 'culture-promo'
  | 'culture-articles'
  | 'notices'
  | 'daily-cards'
  | 'experiences'
  | 'task-showcases'
  | 'color-card'
  | 'media'
  | 'user-tasks'
  | 'user-diy'
  | 'user-giftboxes'
  | 'users'
  | 'site-config'

export type FieldType = 'text' | 'textarea' | 'number' | 'checkbox' | 'select' | 'image' | 'video'

export interface FieldConfig {
  key: string
  label: string
  type: FieldType
  placeholder?: string
  options?: Array<{ label: string; value: string }>
  help?: string
}

export interface CrudConfig {
  key: MenuKey
  title: string
  description: string
  listPath: string
  detailPath?: string
  createPath: string
  updatePath: string
  deletePath: string
  columns: Array<{ key: string; label: string }>
  fields: FieldConfig[]
}
