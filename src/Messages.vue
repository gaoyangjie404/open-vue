<script setup lang="ts">
import { computed, onUnmounted, reactive, ref } from 'vue'
import { ElMessage, ElPagination } from 'element-plus'
import { Refresh, Search, Check, Bell } from '@element-plus/icons-vue'

type InboxItem = { id: string; title: string; content: string; type: string; severity: string; read: boolean; createdAt: string }
const props = defineProps<{ request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown> }>()
const emit = defineEmits<{ changed: [] }>()

const items = ref<InboxItem[]>([])
const total = ref(0)
const page = ref(1)
const busy = ref(false)
const error = ref('')
const unread = ref(0)
const filters = reactive({ type: '', unreadOnly: false })
let pollHandle: number | undefined

const reason = (e: unknown) => e instanceof Error ? e.message : '请求失败，请重试'
const typeName = (type: string) => type === 'ALERT' ? '预警' : '通知'
const severityNames: Record<string, string> = { CRITICAL: '严重', WARNING: '警告', NORMAL: '普通' }
const severityName = (severity: string) => severityNames[severity] ?? severity

async function loadUnread() {
  try {
    const result = await props.request('system/notices/unread-count') as number
    if (Number.isInteger(result) && result >= 0) unread.value = result
  } catch { /* Keep the last count while the service is temporarily unavailable. */ }
}

async function reload(next = 1) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ page: String(next), size: '10', type: filters.type,
      unreadOnly: filters.unreadOnly ? 'true' : 'false' })
    const result = await props.request('system/notices/inbox?' + params) as { items: InboxItem[]; total: number }
    if (!Array.isArray(result?.items)) throw new Error('收件箱响应异常')
    items.value = result.items
    total.value = result.total
    page.value = next
    await loadUnread()
  } catch (e) { error.value = reason(e); items.value = []; total.value = 0 }
  finally { busy.value = false }
}

async function markRead(item: InboxItem) {
  if (item.read) return
  try {
    await props.request(`system/notices/${item.id}/read`, {}, false, 'PUT')
    item.read = true
    unread.value = Math.max(0, unread.value - 1)
    emit('changed')
  } catch (e) { ElMessage.error(reason(e)) }
}

async function markAllRead() {
  if (!unread.value) return
  try {
    await props.request('system/notices/read-all', {}, false, 'PUT')
    items.value.forEach(item => { item.read = true })
    unread.value = 0
    emit('changed')
  } catch (e) { ElMessage.error(reason(e)) }
}

function applyFilters() { reload(1) }

onUnmounted(() => { if (pollHandle !== undefined) window.clearInterval(pollHandle) })
pollHandle = window.setInterval(() => { if (!document.hidden) void loadUnread() }, 30000)
reload()
</script>

<template>
  <section class="panel messages-center">
    <form class="filters" @submit.prevent="applyFilters">
      <select v-model="filters.type" aria-label="通知类型" @change="applyFilters">
        <option value="">全部类型</option><option value="NOTICE">通知</option><option value="ALERT">预警</option>
      </select>
      <label class="unread-toggle"><input v-model="filters.unreadOnly" type="checkbox" @change="applyFilters">只看未读</label>
      <button class="pill" type="submit"><Search />查询</button>
      <button type="button" class="pill" @click="filters.type = ''; filters.unreadOnly = false; applyFilters()">重置</button>
      <span class="spacer"></span>
      <button class="pill" :disabled="busy" @click="reload(page)"><Refresh />刷新</button>
      <button class="pill primary" :disabled="!unread" @click="markAllRead"><Check />全部已读</button>
    </form>
    <div class="between tools"><b>收件箱 · {{ total }} 条<template v-if="unread"> · 未读 {{ unread }}</template></b></div>
    <p v-if="error" role="alert">{{ error }} <button @click="reload(page)">重试</button></p>
    <p v-else-if="busy && !items.length">正在加载收件箱…</p>
    <p v-else-if="!items.length">暂无消息</p>
    <div v-else class="inbox-list">
      <article v-for="item in items" :key="item.id" class="inbox-item" :class="{ unread: !item.read }">
        <div class="between">
          <div><span class="notice-type" :class="item.type.toLowerCase()">{{ typeName(item.type) }}</span>
            <b>{{ item.title }}</b>
            <span v-if="item.type === 'ALERT'" class="tag">{{ severityName(item.severity) }}</span></div>
          <button v-if="!item.read" class="read" @click="markRead(item)"><Check />标为已读</button>
          <small v-else>已读</small>
        </div>
        <p>{{ item.content }}</p>
        <small class="time">{{ item.createdAt }}</small>
      </article>
    </div>
    <ElPagination v-if="total > 10" :current-page="page" :total="total" :disabled="busy" layout="prev, pager, next" :pager-count="5" @current-change="reload($event)" />
  </section>
</template>
