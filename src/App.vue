<script setup lang="ts">
import { reactive, ref, onMounted } from 'vue'
import { ElButton, ElInput, ElMessage } from 'element-plus'
import Console from './Console.vue'
import type { Access } from './navigation'

const STORAGE_KEY = 'origin_session'

const access = ref<Access>()

const form = reactive({ tenant: 'default', username: 'admin', password: '' })
const session = ref<{ token: string; tenant: string; username: string }>()
const users = ref<{ id: string; username: string; role: string }[]>([])
const busy = ref(false)
const error = ref('')
const updated = ref('')
const REQUEST_TIMEOUT = 20000

function timedFetch(path: string, init: RequestInit, timeout = REQUEST_TIMEOUT, outer?: AbortSignal) {
  const controller = new AbortController()
  const stop = () => controller.abort()
  outer?.addEventListener('abort', stop, { once: true })
  const timer = setTimeout(stop, timeout)
  return fetch('/api/' + path, { ...init, signal: controller.signal })
    .catch(e => { throw controller.signal.aborted ? new Error('请求超时或已取消，请稍后重试') : e })
    .finally(() => { clearTimeout(timer); outer?.removeEventListener('abort', stop) })
}

function clearSession() {
  access.value = undefined
  session.value = undefined
  users.value = []
  updated.value = ''
  error.value = ''
  sessionStorage.removeItem(STORAGE_KEY)
  history.replaceState(null, '', location.pathname + location.search)
}

function saveSession(data: { token: string; tenant: string; username: string }) {
  session.value = data
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

async function request(path: string, payload?: object, download = false, method = payload ? 'POST' : 'GET') {
  const current = session.value
  const multipart = payload instanceof FormData
  const response = await timedFetch(path, {
    method,
    headers: { ...(multipart ? {} : { 'Content-Type': 'application/json' }), 'origin-token': session.value?.token ?? '' },
    body: payload ? (payload instanceof FormData ? payload : JSON.stringify(payload)) : undefined
  }, download ? 60000 : REQUEST_TIMEOUT)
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

async function streamRequest(path: string, payload: object, onEvent: (event: string, data: unknown) => void, outer?: AbortSignal) {
  const current = session.value
  const controller = new AbortController()
  const stop = () => controller.abort()
  outer?.addEventListener('abort', stop)
  const response = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'text/event-stream', 'origin-token': current?.token ?? '' },
    body: JSON.stringify(payload),
    signal: controller.signal
  })
  if (!response.ok) {
    outer?.removeEventListener('abort', stop)
    const result = await response.json().catch(() => null)
    if (response.status === 401 && current === session.value) clearSession()
    throw new Error(result?.message || `请求失败（${response.status}）`)
  }
  if (!response.body) { outer?.removeEventListener('abort', stop); throw new Error('浏览器不支持流式响应') }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const dispatch = (block: string) => {
    let event = 'message'
    const data: string[] = []
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) data.push(line.slice(5).trim())
    }
    if (!data.length) return
    let parsed: unknown
    try { parsed = JSON.parse(data.join('\n')) } catch { throw new Error('服务返回了无法解析的数据') }
    onEvent(event, parsed)
  }
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
      const events = buffer.split(/\r?\n\r?\n/)
      buffer = events.pop() ?? ''
      for (const block of events) dispatch(block)
      if (done) { if (buffer.trim()) dispatch(buffer); break }
    }
  } finally {
    // Releases the connection when the caller leaves the page or the stream fails.
    outer?.removeEventListener('abort', stop)
    reader.cancel().catch(() => {})
  }
}

async function run(action: 'login' | 'refresh' | 'logout') {
  if (busy.value) return
  busy.value = true
  try {
    if (action === 'logout') {
      try { await request('auth/logout', {}) } catch { /* the local session is cleared even when the server is unreachable */ }
      clearSession()
      return
    }
    if (action === 'login') {
      const data = await request('auth/login', form) as { token: string; tenant: string; username: string }
      saveSession(data)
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

onMounted(() => {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    if (saved) {
      session.value = JSON.parse(saved)
      void run('refresh')
    }
  } catch { sessionStorage.removeItem(STORAGE_KEY) }
})
</script>

<template>
  <Console v-if="session && access" :access="access" :tenant="session.tenant" :username="session.username" :request="request" :stream-request="streamRequest"
    :users="users" :busy="busy" :error="error" :updated="updated"
    @refresh="run('refresh')" @logout="run('logout')" />
  <main v-else-if="session" class="login">
    <section class="panel">{{ error || '正在加载工作空间…' }}
      <template v-if="error"><button @click="run('refresh')">重试</button><button @click="run('logout')">退出登录</button></template>
    </section>
  </main>
  <main v-else class="login">
    <form @submit.prevent="run('login')">
      <div class="brand"><i aria-hidden="true"></i>Origin</div>
      <h1>登录工作空间</h1>
      <p class="login-description">欢迎回来，登录后继续管理你的工作空间。</p>
      <label>租户代码<ElInput v-model="form.tenant" required /></label>
      <label>用户名<ElInput v-model="form.username" autocomplete="username" required /></label>
      <label>密码<ElInput v-model="form.password" type="password" autocomplete="current-password" show-password required /></label>
      <ElButton type="primary" native-type="submit" :loading="busy">登录</ElButton>
      <small class="login-footer">Origin · 管理控制台</small>
    </form>
  </main>
</template>
