import { defineStore } from 'pinia'
import api from '../services/api'
import type { UserSummary } from '../types/models'
import { getApiErrorMessage } from '../types/api'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: localStorage.getItem('love_token') || '',
    user: JSON.parse(localStorage.getItem('love_user') || 'null') as UserSummary | null,
    loading: false,
    error: '',
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.token && state.user),
  },
  actions: {
    async login(username: string, password: string) {
      this.loading = true
      this.error = ''
      try {
        const { data } = await api.post<{ accessToken: string; user: UserSummary }>('/auth/login', { username, password })
        this.token = data.accessToken
        this.user = data.user
        localStorage.setItem('love_token', data.accessToken)
        localStorage.setItem('love_user', JSON.stringify(data.user))
        return true
      } catch (error) {
        this.error = getApiErrorMessage(error, 'Không thể đăng nhập. Kiểm tra API và PostgreSQL.')
        return false
      } finally {
        this.loading = false
      }
    },
    logout() {
      this.token = ''
      this.user = null
      localStorage.removeItem('love_token')
      localStorage.removeItem('love_user')
    },
  },
})
