import { useState } from 'react'
import { loginAdmin } from '../../api'

export function LoginPage({ onSuccess }: { onSuccess: (token: string, name: string) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await loginAdmin(username.trim(), password)
      onSuccess(response.token, response.admin.display_name || response.admin.username)
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className='login-page'>
      <div className='login-card'>
        <div className='login-title'>饶有趣管理端登录</div>
        <div className='login-subtitle'>使用后台管理员账号登录，统一管理首页内容、商品、任务、色卡和数据分析。</div>
        <label className='field-block'>
          <span>用户名</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder='请输入管理员用户名' />
        </label>
        <label className='field-block'>
          <span>密码</span>
          <input type='password' value={password} onChange={(e) => setPassword(e.target.value)} placeholder='请输入密码' />
        </label>
        {error ? <div className='error-box'>{error}</div> : null}
        <button className='primary-btn large' disabled={loading || !username || !password} onClick={submit}>
          {loading ? '登录中...' : '登录管理端'}
        </button>
        <div className='tips-box'>
          <div>提示：</div>
          <div>1. 管理接口基址：`/api/v1/admin/*`</div>
          <div>2. 登录接口：`/api/v1/admin/auth/login`</div>
        </div>
      </div>
    </div>
  )
}
