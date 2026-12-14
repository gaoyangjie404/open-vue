<script setup lang="ts">
import { reactive, ref } from 'vue'
import { ElButton, ElInput, ElMessage } from 'element-plus'
import Console from './Console.vue'
import type { Access } from './navigation'

const access = ref<Access>()

const form = reactive({ tenant: 'default', username: 'admin', password: '' })
const session = ref<{ token: string; tenant: string; username: string }>()
const users = ref<{ id: string; username: string; role: string }[]>([])
const busy = ref(false)
const error = ref('')
const updated = ref('')

function clearSession() {
  access.value = undefined
  session.value = undefined
  users.value = []
  updated.value = ''
  error.value = ''
  history.replaceState(null, '', location.pathname + location.search)
}

async function request(path: string, payload?: object, download = false, method = payload ? 'POST' : 'GET') {
  const current = session.value
  const response = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'origin-token': session.value?.token ?? '' },
    body: JSON.stringify(payload)
  })
  if (download && response.ok && response.headers.get('content-type')?.includes('text/csv'))
    return response.blob()
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && current === session.value) clearSession()
    if (response.status === 403 && current === session.value && !busy.value && path !== 'system/access') {
      void run('refresh')
    }
    throw new Error(result?.message || '请求失败，请检查输入和服务状态')
  }
  return result
}

async function run(action: 'login' | 'refresh' | 'logout') {
  if (busy.value) return
  busy.value = true
  try {
    if (action === 'logout') {
      await request('auth/logout', {})
      clearSession()
      return
    }
    if (action === 'login') {
      session.value = await request('auth/login', form)
      form.password = ''
    }
    error.value = ''
    access.value = await request('system/access')
    const data = access.value?.menus.some(m => m.code === 'users') ? await request('system/users') : []
    if (!Array.isArray(data)) throw new Error('用户目录响应格式异常')
    users.value = data
    updated.value = new Date().toLocaleTimeString('zh-CN', { hour12: false })
  } catch (e) {
    const message = e instanceof Error ? e.message : '服务不可用'
    if (session.value && action !== 'logout') {
      users.value = []
      updated.value = ''
      error.value = message
    } else ElMessage.error(message)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Console v-if="session && access" :access="access" :tenant="session.tenant" :username="session.username" :request="request"
    :users="users" :busy="busy" :error="error" :updated="updated"
    @refresh="run('refresh')" @logout="run('logout')" />
  <main v-else-if="session" class="login">
    <section class="panel">{{ error || '正在加载工作空间…' }}
      <template v-if="error"><button @click="run('refresh')">重试</button><button @click="run('logout')">退出登录</button></template>
    </section>
  </main>
  <main v-else class="login">
    <form @submit.prevent="run('login')">
      <div class="brand"><i></i>Origin</div>
      <h1>登录工作空间</h1>
      <label>租户代码<ElInput v-model="form.tenant" required /></label>
      <label>用户名<ElInput v-model="form.username" autocomplete="username" required /></label>
      <label>密码<ElInput v-model="form.password" type="password" autocomplete="current-password" show-password required /></label>
      <ElButton type="primary" native-type="submit" :loading="busy">登录</ElButton>
    </form>
  </main>
</template>
