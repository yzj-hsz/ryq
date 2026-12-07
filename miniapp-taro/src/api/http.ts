import Taro from '@tarojs/taro'
import { API_BASE } from '@/config'
import { clearAdminToken, clearToken, getAdminToken, getToken } from '@/utils/auth'

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'
type TokenType = 'user' | 'admin'

function extractErrorMessage(data: unknown, statusCode: number) {
  if (data && typeof data === 'object') {
    const payload = data as Record<string, unknown>
    const message = payload.message
    const detail = payload.detail
    const error = payload.error
    if (typeof message === 'string' && message.trim()) return message
    if (typeof detail === 'string' && detail.trim()) return detail
    if (typeof error === 'string' && error.trim()) return error
  }
  return `HTTP ${statusCode}`
}

export function request<T>(
  path: string,
  method: Method = 'GET',
  data?: unknown,
  options?: { auth?: boolean; tokenType?: TokenType }
): Promise<T> {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const needAuth = options?.auth !== false
  if (needAuth) {
    const t = options?.tokenType === 'admin' ? getAdminToken() : getToken()
    if (t) headers.Authorization = `Bearer ${t}`
  }

  return Taro.request({
    url,
    method,
    timeout: 30000,
    data: method !== 'GET' ? data : undefined,
    header: headers,
  }).then((res) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      return res.data as T
    }
    // token 失效统一处理：清除本地凭证并抛出可识别错误，避免各页面重复判断
    if (res.statusCode === 401) {
      if (options?.tokenType === 'admin') {
        clearAdminToken()
      } else {
        clearToken()
      }
      const err = new Error('登录已过期，请重新登录')
      err.name = 'AuthExpiredError'
      throw err
    }
    console.error(`API Error [${method}] ${url}:`, res.statusCode, res.data)
    throw new Error(extractErrorMessage(res.data, res.statusCode))
  }).catch((err) => {
    console.error(`Network Error [${method}] ${url}:`, err)
    const msg = err?.errMsg || err?.message || '网络请求失败'
    if (url.includes('example.invalid')) {
      throw new Error('当前小程序未配置可用后端地址，请在构建时注入 TARO_APP_API_BASE 或改用本地开发地址')
    }
    if (msg.includes('timeout')) {
      throw new Error(`请求超时(${url})，请确认后端服务已启动且网络可达`)
    }
    throw new Error(msg)
  })
}
