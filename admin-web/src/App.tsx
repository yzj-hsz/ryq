import { useState } from 'react'
import { API_BASE, clearAdminToken, getAdminToken, setAdminToken } from './api'
import { getMenuLabel, genericConfigs, menuGroups } from './admin/config'
import type { MenuKey } from './admin/types'
import { LoginPage } from './admin/sections/LoginPage'
import { DashboardSection } from './admin/sections/DashboardSection'
import { AnalyticsSection } from './admin/sections/AnalyticsSection'
import { PreviewCenterSection } from './admin/sections/PreviewCenterSection'
import { SingletonTextSection } from './admin/sections/SingletonTextSection'
import { CulturePromoSection } from './admin/sections/CulturePromoSection'
import { GenericCrudSection } from './admin/sections/GenericCrudSection'
import { ProductSection } from './admin/sections/ProductSection'
import { ColorCardSection } from './admin/sections/ColorCardSection'
import { MediaLibrarySection } from './admin/sections/MediaLibrarySection'
import { UserTasksSection, UserDiySection } from './admin/sections/UserContentSections'
import { UserGiftboxViewerSection } from './admin/sections/UserGiftboxViewerSection'
import { UserManagementSection } from './admin/sections/UserManagementSection'
import { SiteConfigSection } from './admin/sections/SiteConfigSection'

function SectionRenderer({ activeMenu, onJump }: { activeMenu: MenuKey; onJump: (key: MenuKey) => void }) {
  const genericConfig = genericConfigs.find((item) => item.key === activeMenu)
  if (genericConfig) return <GenericCrudSection config={genericConfig} />
  if (activeMenu === 'dashboard') return <DashboardSection onJump={onJump} />
  if (activeMenu === 'analytics') return <AnalyticsSection />
  if (activeMenu === 'preview') return <PreviewCenterSection onJump={onJump} />
  if (activeMenu === 'home-intro-text') return <SingletonTextSection />
  if (activeMenu === 'products') return <ProductSection />
  if (activeMenu === 'culture-promo') return <CulturePromoSection />
  if (activeMenu === 'color-card') return <ColorCardSection />
  if (activeMenu === 'media') return <MediaLibrarySection />
  if (activeMenu === 'user-tasks') return <UserTasksSection />
  if (activeMenu === 'user-diy') return <UserDiySection />
  if (activeMenu === 'user-giftboxes') return <UserGiftboxViewerSection />
  if (activeMenu === 'users') return <UserManagementSection />
  if (activeMenu === 'site-config') return <SiteConfigSection />
  return <div>未实现的页面</div>
}

function App() {
  const [tokenReady, setTokenReady] = useState(Boolean(getAdminToken()))
  const [adminName, setAdminName] = useState(localStorage.getItem('ryq_admin_name') || '')
  const [activeMenu, setActiveMenu] = useState<MenuKey>('dashboard')

  const onLoginSuccess = (token: string, name: string) => {
    setAdminToken(token)
    localStorage.setItem('ryq_admin_name', name)
    setAdminName(name)
    setTokenReady(true)
  }

  const onLogout = () => {
    clearAdminToken()
    localStorage.removeItem('ryq_admin_name')
    setTokenReady(false)
    setAdminName('')
  }

  if (!tokenReady) {
    return <LoginPage onSuccess={onLoginSuccess} />
  }

  return (
    <div className='app-shell'>
      <aside className='sidebar'>
        <div className='brand-card'>
          <div className='brand-title'>饶有趣管理端</div>
          <div className='brand-sub'>内容管理 + 数据分析 + v1.1</div>
        </div>
        {menuGroups.map((group) => (
          <div key={group.title} className='menu-group'>
            <div className='menu-group-title'>{group.title}</div>
            {group.items.map((item) => (
              <button
                key={item.key}
                className={`menu-btn ${activeMenu === item.key ? 'active' : ''}`}
                onClick={() => setActiveMenu(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        ))}
      </aside>
      <main className='main-panel'>
        <header className='topbar'>
          <div>
            <div className='page-title'>{getMenuLabel(activeMenu)}</div>
            <div className='page-subtitle'>接口基址：{API_BASE}</div>
          </div>
          <div className='topbar-actions'>
            <span className='admin-badge'>{adminName || '管理员'}</span>
            <button className='ghost-btn' onClick={onLogout}>退出登录</button>
          </div>
        </header>
        <section className='content-panel'>
          <SectionRenderer activeMenu={activeMenu} onJump={setActiveMenu} />
        </section>
      </main>
    </div>
  )
}

export default App
