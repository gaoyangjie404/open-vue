<script setup lang="ts">
import { ref } from 'vue'
import { ElPagination } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'

type Tenant = { id: string; name: string; userCount: number; enabledUserCount: number; current: boolean; managed: boolean }
const props = defineProps<{ request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown> }>()
const rows = ref<Tenant[]>([])
const keyword = ref('')
const total = ref(0)
const page = ref(1)
const busy = ref(false)
const error = ref('')

async function reload(next = 1) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ keyword: keyword.value.trim(), page: String(next), size: '10' })
    const result = await props.request('system/tenants/page?' + params) as { items: Tenant[]; total: number }
    if (!Array.isArray(result?.items) || typeof result.total !== 'number') throw new Error('租户列表响应异常')
    rows.value = result.items
    total.value = result.total
    page.value = next
  } catch (e) {
    rows.value = []
    total.value = 0
    error.value = e instanceof Error ? e.message : '加载租户列表失败'
  } finally {
    busy.value = false
  }
}

reload()
</script>

<template>
  <section class="panel tenant-list">
    <form class="tenant-search" @submit.prevent="reload()">
      <input v-model.trim="keyword" maxlength="80" placeholder="搜索租户名称或代码" aria-label="搜索租户名称或代码" :disabled="busy">
      <button class="pill" type="submit" :disabled="busy"><Search />查询</button>
      <button type="button" :disabled="busy" @click="keyword = ''; reload()"><Refresh />重置</button>
      <button type="button" :disabled="busy" @click="reload(page)"><Refresh />刷新</button>
    </form>
    <div class="tenant-summary"><b>租户列表</b><span>共 {{ total }} 个 · 仅显示当前账号可管理的租户</span></div>
    <p v-if="error" role="alert" class="tenant-state">{{ error }} <button @click="reload(page)">重试</button></p>
    <p v-else-if="busy" class="tenant-state">正在加载租户…</p>
    <p v-else-if="!rows.length" class="tenant-state">暂无匹配的租户</p>
    <div v-else class="tenant-rows">
      <div class="tenant-row tenant-labels"><span>租户名称 / 代码</span><span>账号数</span><span>启用账号</span><span>范围</span><span>操作</span></div>
      <div v-for="tenant in rows" :key="tenant.id" class="tenant-row">
        <div><strong>{{ tenant.name }}</strong><small>{{ tenant.id }}</small></div>
        <span>{{ tenant.userCount }}</span>
        <span>{{ tenant.enabledUserCount }}</span>
        <span><i class="tenant-tag" :class="{ current: tenant.current }">{{ tenant.current ? '当前租户' : tenant.managed ? '我创建的' : '可管理' }}</i></span>
        <a class="tenant-action" :href="'#/users?tenantId=' + encodeURIComponent(tenant.id)">查看用户</a>
      </div>
    </div>
    <ElPagination v-if="total > 10" :current-page="page" :total="total" :disabled="busy" layout="prev, pager, next"
      :pager-count="5" @current-change="reload($event)" />
  </section>
</template>

<style scoped>
.tenant-search,.tenant-summary,.tenant-row { display:flex; align-items:center; gap:14px; flex-wrap:wrap }
.tenant-search input { flex:1; min-width:180px; padding:9px 14px; border:1px solid #d0e5e8; border-radius:20px; color:var(--ink); background:#f9ffffcb; font:inherit }
.tenant-search button { display:inline-flex; align-items:center; gap:7px; padding:8px 14px; border:1px solid #d0e5e8; border-radius:20px; color:var(--ink); background:#ffffffad; font:inherit; cursor:pointer }
.tenant-search button:disabled { opacity:.55; cursor:wait }
.tenant-search .pill { color:white; background:var(--green) }
.tenant-summary { justify-content:space-between; margin:22px 0 12px; padding-top:17px; border-top:1px solid var(--line) }
.tenant-summary span,.tenant-row small { color:var(--muted); font-size:13px }
.tenant-row { display:grid; grid-template-columns:minmax(180px,2fr) .7fr .8fr 1fr 100px; padding:15px 12px; border-bottom:1px solid var(--line); overflow-wrap:anywhere }
.tenant-row small { display:block; margin-top:4px }
.tenant-labels { border-radius:14px 14px 0 0; color:#37545f; background:#ffffff85; font-size:13px }
.tenant-tag { padding:4px 9px; border-radius:14px; background:#edf3f3; font-size:12px; font-style:normal }
.tenant-tag.current { color:#075f56; background:#dff4ed }
.tenant-action { color:var(--green); font-size:13px; font-weight:600 }
.tenant-state { padding:24px 8px; color:var(--muted) }
.el-pagination { margin-top:18px }
@media(max-width:700px) {
  .tenant-labels { display:none }
  .tenant-row { grid-template-columns:1fr 1fr; border-radius:15px; margin:10px 0; background:#ffffff85 }
  .tenant-row>span:nth-child(2)::before { content:'账号数 · '; color:var(--muted) }
  .tenant-row>span:nth-child(3)::before { content:'启用 · '; color:var(--muted) }
  .tenant-summary { align-items:flex-start; flex-direction:column; gap:5px }
}
</style>
