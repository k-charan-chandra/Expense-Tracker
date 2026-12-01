import axios from 'axios'

const rawApiUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
export const API_BASE_URL = rawApiUrl.trim().replace(/\/+$/, '')

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const url = error.config?.url || ''
    if (status === 401 && !url.includes('/auth/login') && !url.includes('/auth/register')) {
      localStorage.removeItem('access_token')
      localStorage.removeItem('auth_user')
      if (window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export function getApiError(error, fallback = 'An unexpected error occurred') {
  const detail = error?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d.msg || String(d)).join(', ')
  }
  if (!error?.response) {
    return `Unable to reach API server (${API_BASE_URL}). Check that the backend is live, VITE_API_URL is configured without a trailing slash, and backend ALLOWED_ORIGINS includes ${window.location.origin}.`
  }
  return error?.message || fallback
}

export default api
