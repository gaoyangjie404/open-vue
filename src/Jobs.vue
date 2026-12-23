<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElButton, ElDialog, ElInput, ElMessage, ElMessageBox, ElPagination, ElSwitch, ElTable, ElTableColumn } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'

type Job = {
  id: string; name: string; cronExpr: string; enabled: boolean; status: string
  lastRunAt: string; lastRunStatus: string; nextRunAt: string; revision: number
}
type LogItem = { id: string; jobId: string; status: string; message: string; startedAt: string; finishedAt: string }

const props = defineProps<{
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
  canEdit: boolean
}>()

const rows = ref<Job[]>([])
const keyword = ref('')
const busy = ref(false)
const error = ref('')
const editing = ref(false)
const creating = ref(false)
const saving = ref(false)
const running = ref('')
const dialogOpen = ref(false)
const form = ref({ id: '', name: '', cronExpr: '0 0 2 * * ?', enabled: true, revision: 0 })
const logsOpen = ref(false)
const logsJobId = ref('')
const logs = ref<LogItem[]>([])
const logsTotal = ref(0)
const logsPage = ref(1)
const logsBusy = ref(false)

function formatDate(value: string) {
  if (!value) return '—'
  const d = new Date(value)
  if (isNaN(d.getTime())) return value
  return d.toLocaleString('zh-CN', { hour12: false })
}

function validateCron(expr: string): string {
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 6 && parts.length !== 7) return 'Cron 表达式需为 6 或 7 个字段（秒 分 时 日 月 周）'
  return ''
}

async function reload() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ page: '1', size: '100', keyword: keyword.value.trim() })
    const result = await props.request('system/jobs/page?' + params) as { items: Job[]; total: number }
    if (!result || !Array.isArray(result.items)) throw new Error('定时任务响应异常')
    rows.value = result.items
  } catch (e) {
    rows.value = []
    error.value = e instanceof Error ? e.message : '加载定时任务失败'
  } finally { busy.value = false }
}

function openCreate() {
  if (!props.canEdit) return
  form.value = { id: '', name: '', cronExpr: '0 0 2 * * ?', enabled: true, revision: 0 }
  creating.value = true
  editing.value = false
  dialogOpen.value = true
}

function openEdit(job: Job) {
  if (!props.canEdit) return
  form.value = { id: job.id, name: job.name, cronExpr: job.cronExpr, enabled: job.enabled, revision: job.revision }
  creating.value = false
  editing.value = true
  dialogOpen.value = true
}

async function save() {
  const cronError = validateCron(form.value.cronExpr)
  if (cronError) { ElMessage.error(cronError); return }
  if (!form.value.name.trim()) { ElMessage.error('任务名称不能为空'); return }
  saving.value = true
  try {
    const payload = { name: form.value.name.trim(), cronExpr: form.value.cronExpr.trim(), enabled: form.value.enabled }
    if (creating.value) {
      const id = await props.request('system/jobs', payload, false, 'POST') as string
      ElMessage.success(`任务已创建（ID ${id}）`)
    } else {
      await props.request(`system/jobs/${encodeURIComponent(form.value.id)}?revision=${form.value.revision}`, payload, false, 'PUT')
      ElMessage.success('任务已更新')
    }
    dialogOpen.value = false
    await reload()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '保存失败')
  } finally { saving.value = false }
}

async function toggle(job: Job) {
  if (!props.canEdit || busy.value) return
  try {
    await props.request(`system/jobs/${encodeURIComponent(job.id)}/status?enabled=${!job.enabled}`, undefined, false, 'PUT')
    ElMessage.success(job.enabled ? '任务已停用' : '任务已启用')
    await reload()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '状态切换失败')
  }
}

async function runNow(job: Job) {
  if (!props.canEdit || running.value) return
  try {
    await ElMessageBox.confirm(`确认立即执行任务「${job.name}」？`, '立即执行', { type: 'warning', confirmButtonText: '执行' })
  } catch { return }
  running.value = job.id
  try {
    await props.request(`system/jobs/${encodeURIComponent(job.id)}/run`, undefined, false, 'POST')
    ElMessage.success('任务已触发，稍后刷新查看执行日志')
    window.setTimeout(() => { void showLogs(job) }, 1500)
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '触发失败')
  } finally { running.value = '' }
}

async function showLogs(job: Job) {
  logsJobId.value = job.id
  logsPage.value = 1
  await loadLogs(job.id)
}

async function loadLogs(jobId: string) {
  if (logsBusy.value) return
  logsBusy.value = true
  try {
    const params = new URLSearchParams({ page: String(logsPage.value), size: '10' })
    const result = await props.request(`system/jobs/${encodeURIComponent(jobId)}/logs?` + params) as { items: LogItem[]; total: number }
    if (!result || !Array.isArray(result.items)) throw new Error('执行日志响应异常')
    logs.value = result.items
    logsTotal.value = result.total
  } catch (e) {
    logs.value = []
    logsTotal.value = 0
    ElMessage.error(e instanceof Error ? e.message : '加载执行日志失败')
  } finally { logsBusy.value = false }
}

async function remove(job: Job) {
  if (!props.canEdit) return
  try {
    await ElMessageBox.confirm(`确认删除任务「${job.name}」？其执行日志会一并删除。`, '删除任务', { type: 'warning', confirmButtonText: '删除' })
  } catch { return }
  try {
    await props.request(`system/jobs/${encodeURIComponent(job.id)}?revision=${job.revision}`, undefined, false, 'DELETE')
    ElMessage.success('任务已删除')
    await reload()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '删除失败')
  }
}

onMounted(() => { void reload() })
</script>

<template>
  <section class="panel jobs">
    <div class="between">
      <h2>定时任务</h2>
      <div class="actions">
        <button class="pill" :disabled="busy" @click="reload"><Refresh />刷新</button>
        <button v-if="canEdit" class="pill primary" @click="openCreate"><Plus />新增任务</button>
      </div>
    </div>

    <form class="search-row" @submit.prevent="reload">
      <input v-model.trim="keyword" maxlength="60" placeholder="搜索任务名称或 Cron 表达式" aria-label="搜索任务" :disabled="busy">
      <button class="pill primary" type="submit" :disabled="busy"><Search />查询</button>
      <button type="button" class="pill" :disabled="busy" @click="keyword = ''; reload()">重置</button>
    </form>

    <p v-if="error" role="alert">{{ error }} <button @click="reload">重试</button></p>
    <p v-else-if="busy && !rows.length">正在加载定时任务…</p>
    <p v-else-if="!rows.length">暂无定时任务</p>

    <ElTable v-else :data="rows" stripe style="width: 100%">
      <ElTableColumn prop="name" label="任务名称" min-width="140" />
      <ElTableColumn prop="cronExpr" label="Cron 表达式" min-width="150" />
      <ElTableColumn label="状态" width="110" align="center">
        <template #default="{ row }">
          <span class="tag" :class="row.enabled ? 'on' : 'off'">{{ row.enabled ? '启用' : '停用' }}</span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="上次执行" min-width="180">
        <template #default="{ row }">
          <span v-if="row.lastRunAt">{{ formatDate(row.lastRunAt) }} <span class="tag" :class="row.lastRunStatus === 'SUCCESS' ? 'ok' : 'fail'">{{ row.lastRunStatus }}</span></span>
          <span v-else class="muted-text">未执行</span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="下次执行" min-width="180">
        <template #default="{ row }">{{ formatDate(row.nextRunAt) }}</template>
      </ElTableColumn>
      <ElTableColumn label="操作" width="230" align="center" fixed="right">
        <template #default="{ row }">
          <ElButton size="small" :loading="running === row.id" :disabled="!canEdit" @click="runNow(row as Job)">立即执行</ElButton>
          <ElButton size="small" :disabled="!canEdit" @click="openEdit(row as Job)">编辑</ElButton>
          <ElButton size="small" @click="showLogs(row as Job)">日志</ElButton>
        </template>
      </ElTableColumn>
    </ElTable>

    <ElDialog v-model="dialogOpen" :title="creating ? '新增定时任务' : '编辑定时任务'" width="min(92vw, 520px)" align-center append-to-body>
      <form class="job-form" @submit.prevent="save">
        <label>任务名称<ElInput v-model="form.name" maxlength="120" placeholder="如：每日数据同步" /></label>
        <label>Cron 表达式<ElInput v-model="form.cronExpr" maxlength="64" placeholder="0 0 2 * * ?（秒 分 时 日 月 周）" /></label>
        <label class="switch-row">启用<ElSwitch v-model="form.enabled" /></label>
        <div class="form-actions">
          <button type="button" class="pill" :disabled="saving" @click="dialogOpen = false">取消</button>
          <button type="submit" class="pill primary" :disabled="saving">{{ creating ? '创建' : '保存' }}</button>
        </div>
      </form>
    </ElDialog>

    <ElDialog v-model="logsOpen" title="执行日志" width="min(92vw, 720px)" align-center append-to-body>
      <p v-if="logsBusy && !logs.length">正在加载执行日志…</p>
      <p v-else-if="!logs.length">暂无执行记录</p>
      <ElTable v-else :data="logs" stripe style="width: 100%">
        <ElTableColumn label="状态" width="90" align="center">
          <template #default="{ row }"><span class="tag" :class="row.status === 'SUCCESS' ? 'ok' : 'fail'">{{ row.status === 'SUCCESS' ? '成功' : '失败' }}</span></template>
        </ElTableColumn>
        <ElTableColumn prop="message" label="结果" min-width="160" />
        <ElTableColumn label="开始时间" min-width="170">
          <template #default="{ row }">{{ formatDate(row.startedAt) }}</template>
        </ElTableColumn>
        <ElTableColumn label="结束时间" min-width="170">
          <template #default="{ row }">{{ formatDate(row.finishedAt) }}</template>
        </ElTableColumn>
      </ElTable>
      <ElPagination v-if="logsTotal > 10" :current-page="logsPage" :total="logsTotal" :disabled="logsBusy" layout="prev, pager, next" :pager-count="5" @current-change="loadLogs(logsJobId)" />
    </ElDialog>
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
.tag.on { background: var(--success-soft); color: var(--success); }
.tag.off { background: var(--surface-hover); color: var(--muted); }
.tag.ok { background: var(--success-soft); color: var(--success); }
.tag.fail { background: var(--danger-soft); color: var(--danger); }
.muted-text { color: var(--muted); }
.job-form { display: flex; flex-direction: column; gap: 14px; }
.job-form label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--muted); }
.switch-row { flex-direction: row; align-items: center; gap: 10px; }
.form-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 4px; }
@media (max-width: 600px) {
  .search-row input { min-width: 0; flex: 1 1 100%; }
}
</style>
