<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { ElButton, ElMessage, ElMessageBox, ElTable, ElTableColumn } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'

type OnlineUser = {
  id: string; username: string; nickname: string; role: string
  department: string; job: string; loginAt: string
  sessions: number; current: boolean; canKick: boolean
}

const props = defineProps<{
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
}>()

const rows = ref<OnlineUser[]>([])
const keyword = ref('')
const busy = ref(false)
const error = ref('')
const kicking = ref('')

let pollHandle: number | undefined

function formatDate(value: string) {
  if (!value) return '—'
  const d = new Date(value)
  if (isNaN(d.getTime())) return value
  return d.toLocaleString('zh-CN', { hour12: false })
}

async function reload() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ keyword: keyword.value.trim() })
    const result = await props.request('system/online?' + params) as OnlineUser[]
    if (!Array.isArray(result)) throw new Error('在线用户响应异常')
    rows.value = result
  } catch (e) {
    rows.value = []
    error.value = e instanceof Error ? e.message : '加载在线用户失败'
  } finally { busy.value = false }
}

async function kick(user: OnlineUser) {
  if (kicking.value) return
  try {
    await ElMessageBox.confirm(
      `确认强制下线用户「${user.username}」？该用户的所有会话将立即失效。`,
      '强制下线', { type: 'warning', confirmButtonText: '确认下线' }
    )
  } catch { return }
  kicking.value = user.id
  try {
    await props.request(`system/online/${encodeURIComponent(user.id)}`, undefined, false, 'DELETE')
    ElMessage.success(`已强制下线 ${user.username}`)
    await reload()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '强制下线失败')
  } finally { kicking.value = '' }
}

onMounted(() => {
  void reload()
  pollHandle = window.setInterval(() => { if (!document.hidden) void reload() }, 30000)
})

onUnmounted(() => {
  if (pollHandle !== undefined) window.clearInterval(pollHandle)
})
</script>

<template>
  <section class="panel online-users">
    <div class="between">
      <h2>在线用户</h2>
      <div class="actions">
        <button class="pill" :disabled="busy" @click="reload"><Refresh />刷新</button>
      </div>
    </div>

    <form class="search-row" @submit.prevent="reload">
      <input v-model.trim="keyword" maxlength="60" placeholder="搜索用户名或昵称" aria-label="搜索用户名或昵称" :disabled="busy">
      <button class="pill primary" type="submit" :disabled="busy"><Search />查询</button>
      <button type="button" class="pill" :disabled="busy" @click="keyword = ''; reload()">重置</button>
    </form>

    <p v-if="error" role="alert">{{ error }} <button @click="reload">重试</button></p>
    <p v-else-if="busy && !rows.length">正在加载在线用户…</p>
    <p v-else-if="!rows.length">暂无在线用户</p>

    <ElTable v-else :data="rows" stripe style="width: 100%">
      <ElTableColumn prop="username" label="用户名" min-width="120" />
      <ElTableColumn prop="nickname" label="昵称" min-width="100" />
      <ElTableColumn prop="role" label="角色" min-width="80" />
      <ElTableColumn prop="department" label="部门" min-width="100" />
      <ElTableColumn prop="job" label="岗位" min-width="100" />
      <ElTableColumn label="登录时间" min-width="160">
        <template #default="{ row }">{{ formatDate(row.loginAt) }}</template>
      </ElTableColumn>
      <ElTableColumn prop="sessions" label="会话数" width="80" align="center" />
      <ElTableColumn label="当前会话" width="100" align="center">
        <template #default="{ row }">
          <span v-if="row.current" class="tag current">当前</span>
          <span v-else class="tag muted">—</span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="操作" width="100" align="center" fixed="right">
        <template #default="{ row }">
          <ElButton
            v-if="row.canKick && !row.current"
            type="danger"
            size="small"
            :loading="kicking === row.id"
            @click="kick(row as OnlineUser)"
          >强制下线</ElButton>
          <span v-else class="muted-text">—</span>
        </template>
      </ElTableColumn>
    </ElTable>
  </section>
</template>

<style scoped>
.between { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.between h2 { margin: 0; font-size: 20px; }
.actions { display: flex; gap: 8px; }
.search-row { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
.search-row input { flex: 1; min-width: 180px; padding: 9px 14px; border: 1px solid var(--border-strong); border-radius: var(--radius-control); color: var(--ink); background: var(--surface); font: inherit; }
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border: 1px solid var(--border-strong); border-radius: var(--radius-control); color: var(--ink); background: var(--surface); font: inherit; cursor: pointer; }
.pill.primary { color: white; background: var(--green); border-color: var(--green); }
.pill:disabled { opacity: .55; cursor: wait; }
.tag { display: inline-block; padding: 2px 10px; border-radius: var(--radius-control); font-size: 12px; }
.tag.current { background: var(--success-soft); color: var(--success); }
.tag.muted { background: var(--surface-hover); color: var(--muted); }
.muted-text { color: var(--muted); }
@media (max-width: 600px) {
  .search-row input { min-width: 0; flex: 1 1 100%; }
}
</style>
