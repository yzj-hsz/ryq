/**
 * TSX 侧颜色 token —— 与 styles/theme.scss 对齐。
 * SCSS 变量无法被 TS 直接引用，组件 props 需要的颜色值统一在此维护；
 * 修改任一侧时必须同步另一侧。
 */

export const COLORS = {
  /** 轮播指示点选中色：与 theme.scss 的 $nav-active 同源琥珀 */
  swiperDotActive: '#F0CB78',
} as const
