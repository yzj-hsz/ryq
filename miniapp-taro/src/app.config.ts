export default defineAppConfig({
  lazyCodeLoading: 'requiredComponents',
  pages: [
    'pages/login/login',
    'pages/login/email-login',
    'pages/index/index',
    'pages/product/detail',
    'pages/giftbox/custom',
    'pages/giftbox/select',
    'pages/giftbox/mine',
    'pages/giftbox/detail',
    'pages/tools/color-card',
    'pages/daily/index',
    'pages/experience/detail',
    'pages/assist/tasks',
    'pages/assist/task-detail',
    'pages/assist/my-tasks',
    'pages/culture/detail',
    'pages/culture/promo-player',
    'pages/culture/handmade',
    'pages/common/rich-detail',
    'pages/notice/list',
    'pages/profile/collections',
    'pages/profile/settings',
  ],
  /* 管理后台仅管理员使用，拆入分包减小主包体积；
     跳转引用均为绝对路径，分包后无需调整 */
  subPackages: [
    {
      root: 'pages/admin',
      pages: ['login', 'dashboard', 'module'],
    },
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#FBF5ED',
    navigationBarTitleText: '饶有趣',
    navigationBarTextStyle: 'black',
    backgroundColor: '#FBF5ED',
  },
})
