import { useEffect, useState } from 'react'
import { adminRequest } from '../../api'
import { SectionIntro, SimpleTable } from '../components'

export function UserManagementSection() {
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const load = () => {
    setLoading(true)
    adminRequest<{ items: any[] }>('/users')
      .then((res) => setRows(res.items || []))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const updateRole = async (user: any, role: string) => {
    if (!window.confirm(`确认将用户「${user.username}」的权限修改为 ${role === 'admin' ? '管理员' : role === 'worker' ? '工作者' : '游客'} 吗？`)) return
    try {
      const payload: Record<string, string> = { role }
      if (role === 'admin') {
        const password = window.prompt(`请为管理员「${user.username}」设置登录密码`)
        if (password === null) return
        if (!password.trim()) {
          window.alert('管理员密码不能为空')
          return
        }
        payload.password = password.trim()
      }
      await adminRequest(`/users/${user.id}/role`, 'PATCH', payload)
      load()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : '权限更新失败')
    }
  }

  return (
    <div className='stack'>
      <SectionIntro title='用户管理' description='查看所有注册用户，并修改其权限等级（游客、工作者、管理员）。' />
      <div className='panel'>
        <SimpleTable
          columns={[
            { key: 'id', label: 'ID' },
            { key: 'avatar_url', label: '头像' },
            { key: 'username', label: '用户名' },
            { key: 'email', label: '邮箱' },
            { key: 'role_label', label: '当前权限' },
            { key: 'created_at', label: '注册时间' },
            { key: '__actions', label: '操作' },
          ]}
          rows={rows.map((row) => ({
            ...row,
            avatar_url: row.avatar_url ? <img src={row.avatar_url} className='mini-avatar' /> : '-',
            role_label: (
              <span className={`role-badge ${row.role}`}>
                {row.role === 'admin' ? '管理员' : row.role === 'worker' ? '工作者' : '游客'}
              </span>
            ),
            __actions: (
              <div className='row-actions'>
                <button className='link-btn' onClick={() => updateRole(row, 'tourist')}>设为游客</button>
                <button className='link-btn' onClick={() => updateRole(row, 'worker')}>设为工作者</button>
                <button className='link-btn' onClick={() => updateRole(row, 'admin')}>设为管理员</button>
              </div>
            ),
          }))}
          loading={loading}
        />
      </div>
    </div>
  )
}
