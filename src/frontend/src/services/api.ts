import axios from 'axios'

// Development: .env.development đặt VITE_API_URL=http://localhost:5075
// Production: để trống để dùng cùng origin/domain với ASP.NET Core.
const configuredApiUrl = (import.meta.env.VITE_API_URL || '').trim()
export const API_URL = configuredApiUrl || window.location.origin

const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('love_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('love_token')
      localStorage.removeItem('love_user')
    }
    return Promise.reject(error)
  },
)

export default api
