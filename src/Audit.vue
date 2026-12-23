<script setup lang="ts">
import { onUnmounted, reactive, ref } from 'vue'
import { ElConfigProvider, ElDialog, ElMessage, ElPagination } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { Download, Refresh, Search } from '@element-plus/icons-vue'

type Entry = {
  id: string; actorId: string | null; username: string | null; action: string; status: number
  ip: string; browser: string; os: string; method: string; route: string
  time: number; duration: number; requestId: string
}
type Result = { items: Entry[]; total: number; failures: number; snapshot: string }
const props = defineProps<{
  canExport: boolean
  category: 'logins' | 'operations'
  request: (path: string, payload?: object, download?: boolean) => Promise<unknown>
}>()
const login = props.category === 'logins'
const base = 'system/audit/' + props.category
const empty = { username: '', ip: '', action: '', requestId: '', result: '', from: '', until: '' }
const filters = reactive({ ...empty })
const applied = ref('')
const current = ref<Result>()
const page = ref(1)
const size = ref(10)
const detail = ref<Entry>()
const error = ref('')
const busy = ref(false)
let disposed = false
onUnmounted(() => { disposed = true })
const timeFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
})
const format = (ms: number) => timeFormat.format(ms)
function outcome(status: number) {
  if (status < 400) return '成功'
  if (status === 401) return login ? '登录凭据错误' : '会话无效'
  if (status === 403) return '权限不足'
  if (status === 400) return '请求参数错误'
  return status >= 500 ? '服务处理失败' : '请求失败'
}
function statusBadgeClass(status: number) {
  if (status < 400) return 'ok'
  if (status < 500) return 'warn'
  return 'err'
}
function methodBadgeClass(method: string) {
  return method.toLowerCase()
}
function message(e: unknown) { return e instanceof Error ? e.message : '无法读取审计日志' }

function search() {
  if (filters.from && filters.until && filters.from > filters.until) {
    ElMessage.warning('开始日期不能晚于结束日期')
    return
  }
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (!value.trim()) continue
    if (key === 'from' || key === 'until') {
      const start = Date.parse(value + 'T00:00:00+08:00')
      query.set(key, String(start + (key === 'until' ? 86400000 : 0)))
    } else query.set(key, value.trim())
  }
  applied.value = query.toString()
  load(1, true)
}

async function load(next: number, refresh = false) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  const query = new URLSearchParams(applied.value)
  if (!refresh && current.value) query.set('snapshot', current.value.snapshot)
  query.set('page', String(next))
  query.set('size', String(size.value))
  try {
    const data = await props.request(base + '?' + query) as Result
    if (!Array.isArray(data?.items)) throw new Error('日志响应格式异常')
    current.value = data
    page.value = next
  } catch (e) {
    current.value = undefined
    error.value = message(e)
  } finally { busy.value = false }
}

async function download() {
  if (!current.value || busy.value) return
  busy.value = true
  const query = new URLSearchParams(applied.value)
  query.set('snapshot', current.value.snapshot)
  try {
    const blob = await props.request(base + '/export?' + query, undefined, true)
    if (disposed) return
    if (!(blob instanceof Blob)) throw new Error('导出失败')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = props.category + '-' + format(Date.now()).slice(0, 10) + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  } catch (e) {
    if (!disposed) ElMessage.error(message(e))
  } finally { busy.value = false }
}
search()
</script>

<template>
  <section class="panel audit">
    <form @submit.prevent="search">
      <fieldset :disabled="busy">
        <label>账号<input v-model="filters.username" maxlength="50" placeholder="用户名"></label>
        <label>连接 IP<input v-model="filters.ip" maxlength="64" placeholder="输入 IP 地址"></label>
        <label v-if="!login">操作名称<input v-model="filters.action" maxlength="48" placeholder="例如 查询用户目录"></label>
        <label>结果<select v-model="filters.result">
          <option value="">全部结果</option><option value="success">成功</option><option value="failure">失败</option>
        </select></label>
        <label>请求 ID<input v-model="filters.requestId" maxlength="36" placeholder="完整或部分 ID"></label>
        <label>开始日期<input v-model="filters.from" type="date"></label>
        <label>结束日期<input v-model="filters.until" type="date"></label>
        <div class="buttons">
          <button type="submit" class="primary"><Search />查询</button>
          <button type="button" @click="Object.assign(filters, empty); search()">重置</button>
        </div>
      </fieldset>
    </form>
    <div class="toolbar">
      <div v-if="current" class="counts">
        <span class="count-chip total">共 <b>{{ current.total }}</b> 条</span>
        <span class="count-chip ok">成功 {{ current.total - current.failures }}</span>
        <span class="count-chip err">失败 {{ current.failures }}</span>
      </div>
      <div class="buttons">
        <button :disabled="busy" @click="load(1,true)"><Refresh />刷新</button>
        <button v-if="canExport" :disabled="busy || !current?.total || current.total > 5000" @click="download"><Download />导出结果</button>
      </div>
    </div>
    <div v-if="busy" class="notice" role="status">正在处理日志…</div>
    <div v-else-if="error" class="notice" role="alert">{{ error }} <button @click="load(1,true)">重试</button></div>
    <div v-else-if="!current?.items.length" class="notice">没有符合条件的记录</div>
    <div v-else class="scroll">
      <table>
        <thead><tr><th>时间 · 北京时间</th><th>账号</th><th>{{ login ? '浏览器 / 系统' : '操作名称' }}</th>
          <th>结果</th><th>连接 IP</th><th>耗时</th><th>详情</th></tr></thead>
        <tbody><tr v-for="row in current.items" :key="row.id">
          <td>{{ format(row.time) }}</td><td>{{ row.username || '未匹配账号' }}</td>
          <td>{{ login ? row.browser + ' / ' + row.os : row.action }}</td>
          <td><span class="status-badge" :class="statusBadgeClass(row.status)">{{ row.status < 400 ? '成功' : '失败' }} · {{ row.status }}</span></td>
          <td>{{ row.ip }}</td><td>{{ row.duration }} ms</td>
          <td><button class="link" @click="detail = row">查看</button></td>
        </tr></tbody>
      </table>
    </div>
    <ElConfigProvider :locale="zhCn">
      <ElPagination v-if="current && current.total > 0" :disabled="busy" :total="current.total"
        :current-page="page" :page-size="size" :page-sizes="[10, 20, 50, 100]" :pager-count="5"
        layout="sizes, prev, pager, next" @current-change="load($event)" @size-change="size = $event; load(1)" />
    </ElConfigProvider>
    <small>日期包含首尾两天。导出当前查询的全部结果，最多 5000 条。连接 IP 可能为代理地址。</small>

    <ElDialog :model-value="!!detail" :title="login ? '登录详情' : '操作详情'" width="min(92vw, 560px)" append-to-body
      @update:model-value="detail = undefined">
      <div v-if="detail" class="detail-card">
        <div class="detail-header">
          <span class="status-badge lg" :class="statusBadgeClass(detail.status)">{{ outcome(detail.status) }}</span>
          <span class="detail-meta">HTTP {{ detail.status }} · {{ detail.duration }} ms</span>
        </div>
        <div class="detail-section">
          <div class="detail-label">发生时间</div>
          <div class="detail-value">{{ format(detail.time) }}（北京时间）</div>
        </div>
        <div class="detail-section">
          <div class="detail-label">账号</div>
          <div class="detail-value">{{ detail.username || '未匹配账号' }} · ID {{ detail.actorId || '—' }}</div>
        </div>
        <div class="detail-section" v-if="!login">
          <div class="detail-label">操作名称</div>
          <div class="detail-value">{{ detail.action }}</div>
        </div>
        <div class="detail-row">
          <div class="detail-section half">
            <div class="detail-label">请求方式</div>
            <span class="method-badge" :class="methodBadgeClass(detail.method)">{{ detail.method }}</span>
          </div>
          <div class="detail-section half">
            <div class="detail-label">连接 IP</div>
            <div class="detail-value">{{ detail.ip }}</div>
          </div>
        </div>
        <div class="detail-section">
          <div class="detail-label">接口路径</div>
          <code class="detail-code">{{ detail.route }}</code>
        </div>
        <div class="detail-row">
          <div class="detail-section half">
            <div class="detail-label">客户端</div>
            <div class="detail-value">{{ detail.browser }} / {{ detail.os }}</div>
          </div>
          <div class="detail-section half">
            <div class="detail-label">请求 ID</div>
            <code class="detail-code small">{{ detail.requestId }}</code>
          </div>
        </div>
      </div>
    </ElDialog>
  </section>
</template>

<style scoped>
fieldset { border:0; padding:0; margin:0; display:grid; grid-template-columns:repeat(auto-fit,minmax(184px,1fr)); gap:14px; min-width:0 }
label { display:grid; gap:6px; font-size:13px; color:#475569; min-width:0 }
input,select,.buttons button { background:var(--surface); border:1px solid var(--border-strong); border-radius:var(--radius-control); font:inherit; height:38px; padding:0 14px; min-width:0; color:var(--ink) }
.buttons,.toolbar,.counts { display:flex; align-items:center; gap:10px; flex-wrap:wrap }
.buttons { align-self:end }
.buttons .primary { background:var(--green); color:white }
.buttons button:hover { box-shadow:var(--depth) }
.toolbar { justify-content:space-between; margin:22px 0 14px; padding-top:18px; border-top:1px solid var(--line) }

.count-chip { padding:5px 12px; border-radius:var(--radius-control); font-size:13px }
.count-chip.total { background:var(--surface-hover) }
.count-chip.ok { background:var(--success-soft); color:var(--success) }
.count-chip.err { background:var(--danger-soft); color:var(--danger) }

.scroll { overflow:auto; border-radius:15px }
table { width:100%; text-align:left; border-collapse:collapse; font-size:13px; white-space:nowrap; font-variant-numeric:tabular-nums }
th,td { padding:13px 12px; border-bottom:1px solid var(--line) }
th { background:var(--surface-hover); font-weight:600; color:#475569 }
tr:hover { background:var(--surface-subtle) }
th:last-child,td:last-child { position:sticky; right:0; background:var(--surface) }
th:last-child { background:var(--surface-hover) }
tr:hover td:last-child { background:var(--surface-subtle) }

.status-badge { font-size:12px; padding:3px 10px; border-radius:8px; font-weight:600 }
.status-badge.ok { color:var(--success); background:var(--success-soft) }
.status-badge.warn { color:var(--warning); background:var(--warning-soft) }
.status-badge.err { color:var(--danger); background:var(--danger-soft) }
.status-badge.lg { font-size:14px; padding:5px 14px }

.link { color:var(--green); font-weight:600 }
.notice { padding:54px 0; text-align:center }
small { display:block; margin-top:18px; font-size:12px }

.detail-card { display:flex; flex-direction:column; gap:16px }
.detail-header { display:flex; align-items:center; gap:14px; padding-bottom:14px; border-bottom:1px solid var(--line) }
.detail-meta { color:var(--muted); font-size:14px }
.detail-section { display:grid; grid-template-columns:72px 1fr; gap:12px; align-items:start }
.detail-section.half { grid-template-columns:1fr }
.detail-label { font-size:13px; color:var(--muted); font-weight:600; padding-top:2px }
.detail-value { font-size:14px; line-height:1.5; overflow-wrap:anywhere }
.detail-code { font-family:'Cascadia Code','Fira Code','Consolas',monospace; font-size:13px; background:var(--surface-subtle); padding:6px 10px; border-radius:8px; overflow-wrap:anywhere }
.detail-code.small { font-size:11px }
.detail-row { display:flex; gap:16px }
.detail-row .detail-section { flex:1 }

.method-badge { font-size:12px; font-weight:700; padding:3px 10px; border-radius:6px; display:inline-block }
.method-badge.get { color:#1a7f37; background:#dafbe1 }
.method-badge.post { color:#8250df; background:#fbe5ff }
.method-badge.put { color:var(--warning); background:var(--warning-soft) }
.method-badge.delete { color:#cf222e; background:#ffebe9 }

.el-pagination { flex-wrap:wrap; gap:6px }
@media(max-width:760px) {
  thead { position:absolute; clip-path:inset(50%); width:1px; height:1px; overflow:hidden }
  table,tbody { display:block }
  tbody tr { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px; padding:14px; margin-bottom:10px; border-radius:15px; background:var(--surface); border:1px solid var(--line) }
  td,td:last-child { padding:0; position:static; border:0; background:none; white-space:normal; overflow-wrap:anywhere }
  td:first-child { grid-column:1/-1; font-size:12px; color:var(--muted) }
  td:nth-child(2) { font-weight:600 }
  td:nth-child(4) { grid-area:2/2; text-align:right }
  td:nth-child(5) { grid-area:4/1; color:var(--muted) }
  td:nth-child(6),td:last-child { text-align:right }
}
@media(max-width:560px) {
  fieldset { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px }
  .buttons { grid-column:1/-1 }
  input,select { width:100%; padding:0 8px }
  .el-pagination { justify-content:center }
  :deep(.el-pagination__sizes) { width:100%; display:flex; justify-content:center }
  .detail-row { flex-direction:column; gap:0 }
}
</style>
