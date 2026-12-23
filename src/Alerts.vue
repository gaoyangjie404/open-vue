<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElButton, ElDialog, ElInput, ElMessage, ElMessageBox, ElOption, ElPagination, ElSelect, ElSwitch, ElTable, ElTableColumn } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'

type Rule = { id: string; tenantId: string; name: string; metric: string; operator: string; threshold: number;
  severity: string; enabled: boolean; revision: number }
type Event = { id: string; tenantId: string; ruleId: string; ruleName: string; metric: string; severity: string;
  message: string; status: string; firedAt: string; resolvedAt: string }

const props = defineProps<{
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
  canEdit: boolean
}>()

const METRICS = [
  { value: 'heap-used-percent', label: '堆内存使用率（%）' },
  { value: 'cpu-load', label: 'CPU 使用率（%）' },
  { value: 'system-memory-used-percent', label: '系统内存使用率（%）' },
  { value: 'mysql-up', label: 'MySQL 可用性（1 可用 / 0 不可用）' },
  { value: 'redis-up', label: 'Redis 可用性（1 可用 / 0 不可用）' },
  { value: 'pool-waiting', label: '连接池等待线程数' },
]
const OPERATORS = [
  { value: 'gt', label: '大于' }, { value: 'gte', label: '大于等于' },
  { value: 'lt', label: '小于' }, { value: 'lte', label: '小于等于' }, { value: 'eq', label: '等于' },
]
const SEVERITIES = [
  { value: 'NORMAL', label: '普通' }, { value: 'WARNING', label: '警告' }, { value: 'CRITICAL', label: '严重' },
]
const METRIC_LABEL = Object.fromEntries(METRICS.map(m => [m.value, m.label]))
const OPERATOR_LABEL = Object.fromEntries(OPERATORS.map(o => [o.value, o.label]))
const SEVERITY_LABEL = Object.fromEntries(SEVERITIES.map(s => [s.value, s.label]))

const rows = ref<Rule[]>([])
const events = ref<Event[]>([])
const keyword = ref('')
const eventStatus = ref('')
const busy = ref(false)
const eventsBusy = ref(false)
const error = ref('')
const tab = ref<'rules' | 'events'>('rules')
const dialogOpen = ref(false)
const creating = ref(false)
const saving = ref(false)
const form = ref({ id: '', name: '', metric: 'heap-used-percent', operator: 'gt', threshold: 90, severity: 'WARNING', enabled: true, revision: 0 })
const eventTotal = ref(0)
const eventPage = ref(1)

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
    const params = new URLSearchParams({ page: '1', size: '100', keyword: keyword.value.trim() })
    const result = await props.request('system/alerts/rules/page?' + params) as { items: Rule[]; total: number }
    if (!result || !Array.isArray(result.items)) throw new Error('告警规则响应异常')
    rows.value = result.items
  } catch (e) {
    rows.value = []
    error.value = e instanceof Error ? e.message : '加载告警规则失败'
  } finally { busy.value = false }
}

async function loadEvents() {
  if (eventsBusy.value) return
  eventsBusy.value = true
  try {
    const params = new URLSearchParams({ page: String(eventPage.value), size: '10', status: eventStatus.value.trim() })
    const result = await props.request('system/alerts/events/page?' + params) as { items: Event[]; total: number }
    if (!result || !Array.isArray(result.items)) throw new Error('告警事件响应异常')
    events.value = result.items
    eventTotal.value = result.total
  } catch (e) {
    events.value = []
    eventTotal.value = 0
    error.value = e instanceof Error ? e.message : '加载告警事件失败'
  } finally { eventsBusy.value = false }
}

function openCreate() {
  if (!props.canEdit) return
  form.value = { id: '', name: '', metric: 'heap-used-percent', operator: 'gt', threshold: 90, severity: 'WARNING', enabled: true, revision: 0 }
  creating.value = true
  dialogOpen.value = true
}

function openEdit(rule: Rule) {
  if (!props.canEdit) return
  form.value = { id: rule.id, name: rule.name, metric: rule.metric, operator: rule.operator, threshold: rule.threshold,
    severity: rule.severity, enabled: rule.enabled, revision: rule.revision }
  creating.value = false
  dialogOpen.value = true
}

async function save() {
  if (!form.value.name.trim()) { ElMessage.error('规则名称不能为空'); return }
  if (form.value.threshold < 0) { ElMessage.error('阈值不能为负'); return }
  saving.value = true
  try {
    const payload = { name: form.value.name.trim(), metric: form.value.metric, operator: form.value.operator,
      threshold: Number(form.value.threshold), severity: form.value.severity, enabled: form.value.enabled }
    if (creating.value) {
      const id = await props.request('system/alerts/rules', payload, false, 'POST') as string
      ElMessage.success(`规则已创建（ID ${id}）`)
    } else {
      await props.request(`system/alerts/rules/${encodeURIComponent(form.value.id)}?revision=${form.value.revision}`, payload, false, 'PUT')
      ElMessage.success('规则已更新')
    }
    dialogOpen.value = false
    await reload()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '保存失败')
  } finally { saving.value = false }
}

async function toggle(rule: Rule) {
  if (!props.canEdit || busy.value) return
  try {
    await props.request(`system/alerts/rules/${encodeURIComponent(rule.id)}?revision=${rule.revision}`, {
      name: rule.name, metric: rule.metric, operator: rule.operator, threshold: rule.threshold,
      severity: rule.severity, enabled: !rule.enabled,
    }, false, 'PUT')
    ElMessage.success(rule.enabled ? '规则已停用' : '规则已启用')
    await reload()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '状态切换失败')
  }
}

async function remove(rule: Rule) {
  if (!props.canEdit) return
  try {
    await ElMessageBox.confirm(`确认删除规则「${rule.name}」？其告警事件会一并删除。`, '删除规则', { type: 'warning', confirmButtonText: '删除' })
  } catch { return }
  try {
    await props.request(`system/alerts/rules/${encodeURIComponent(rule.id)}?revision=${rule.revision}`, undefined, false, 'DELETE')
    ElMessage.success('规则已删除')
    await reload()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '删除失败')
  }
}

onMounted(() => { void reload() })
</script>

<template>
  <section class="panel alerts">
    <div class="between">
      <h2>告警规则</h2>
      <div class="actions">
        <button class="tab" :class="{ active: tab === 'rules' }" @click="tab = 'rules'">规则</button>
        <button class="tab" :class="{ active: tab === 'events' }" @click="tab = 'events'">告警记录</button>
        <button v-if="tab === 'rules'" class="pill" :disabled="busy" @click="reload"><Refresh />刷新</button>
        <button v-if="tab === 'events'" class="pill" :disabled="eventsBusy" @click="loadEvents"><Refresh />刷新</button>
        <button v-if="tab === 'rules' && canEdit" class="pill primary" @click="openCreate"><Plus />新增规则</button>
      </div>
    </div>

    <template v-if="tab === 'rules'">
      <form class="search-row" @submit.prevent="reload">
        <input v-model.trim="keyword" maxlength="60" placeholder="搜索规则名称" aria-label="搜索规则" :disabled="busy">
        <button class="pill primary" type="submit" :disabled="busy"><Search />查询</button>
        <button type="button" class="pill" :disabled="busy" @click="keyword = ''; reload()">重置</button>
      </form>

      <p v-if="error" role="alert">{{ error }} <button @click="reload">重试</button></p>
      <p v-else-if="busy && !rows.length">正在加载告警规则…</p>
      <p v-else-if="!rows.length">暂无告警规则，点击右上角新增</p>

      <ElTable v-else :data="rows" stripe style="width: 100%">
        <ElTableColumn prop="name" label="规则名称" min-width="150" />
        <ElTableColumn label="监控指标" min-width="200">
          <template #default="{ row }">{{ METRIC_LABEL[row.metric as Rule['metric']] || row.metric }}</template>
        </ElTableColumn>
        <ElTableColumn label="条件" min-width="120">
          <template #default="{ row }">{{ OPERATOR_LABEL[row.operator as Rule['operator']] || row.operator }} {{ row.threshold }}</template>
        </ElTableColumn>
        <ElTableColumn label="级别" width="90" align="center">
          <template #default="{ row }">
            <span class="tag" :class="{ critical: row.severity === 'CRITICAL', warning: row.severity === 'WARNING' }">{{ SEVERITY_LABEL[row.severity as Rule['severity']] || row.severity }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="启用" width="100" align="center">
          <template #default="{ row }">
            <ElSwitch :model-value="row.enabled" :disabled="!canEdit || busy" @change="toggle(row as Rule)" />
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="170" align="center" fixed="right">
          <template #default="{ row }">
            <ElButton size="small" :disabled="!canEdit" @click="openEdit(row as Rule)">编辑</ElButton>
            <ElButton size="small" :disabled="!canEdit" @click="remove(row as Rule)">删除</ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </template>

    <template v-else>
      <div class="filter-row">
        <ElSelect v-model="eventStatus" style="width: 180px" placeholder="全部状态" clearable @change="eventPage = 1; loadEvents()">
          <ElOption label="触发中（FIRING）" value="FIRING" />
          <ElOption label="已恢复（RESOLVED）" value="RESOLVED" />
        </ElSelect>
      </div>
      <p v-if="error" role="alert">{{ error }} <button @click="loadEvents">重试</button></p>
      <p v-else-if="eventsBusy && !events.length">正在加载告警记录…</p>
      <p v-else-if="!events.length">暂无告警记录</p>
      <ElTable v-else :data="events" stripe style="width: 100%">
        <ElTableColumn prop="ruleName" label="规则名称" min-width="140" />
        <ElTableColumn label="级别" width="90" align="center">
          <template #default="{ row }">
            <span class="tag" :class="{ critical: row.severity === 'CRITICAL', warning: row.severity === 'WARNING' }">{{ SEVERITY_LABEL[row.severity as Event['severity']] || row.severity }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="message" label="告警详情" min-width="260" />
        <ElTableColumn label="状态" width="100" align="center">
          <template #default="{ row }">
            <span class="tag" :class="row.status === 'FIRING' ? 'firing' : 'resolved'">{{ row.status === 'FIRING' ? '触发中' : '已恢复' }}</span>
          </template>
        </ElTableColumn>
        <ElTableColumn label="触发时间" min-width="180">
          <template #default="{ row }">{{ formatDate(row.firedAt) }}</template>
        </ElTableColumn>
        <ElTableColumn label="恢复时间" min-width="180">
          <template #default="{ row }">{{ formatDate(row.resolvedAt) }}</template>
        </ElTableColumn>
      </ElTable>
      <ElPagination v-if="eventTotal > 10" :current-page="eventPage" :total="eventTotal" :disabled="eventsBusy"
        layout="prev, pager, next" :pager-count="5" @current-change="eventPage = $event; loadEvents()" />
    </template>

    <ElDialog v-model="dialogOpen" :title="creating ? '新增告警规则' : '编辑告警规则'" width="min(92vw, 560px)" align-center append-to-body>
      <form class="alert-form" @submit.prevent="save">
        <label>规则名称<ElInput v-model="form.name" maxlength="120" placeholder="如：堆内存超限告警" /></label>
        <label>监控指标<ElSelect v-model="form.metric" style="width: 100%">
          <ElOption v-for="m in METRICS" :key="m.value" :label="m.label" :value="m.value" />
        </ElSelect></label>
        <div class="form-row">
          <label>比较操作<ElSelect v-model="form.operator" style="width: 100%">
            <ElOption v-for="o in OPERATORS" :key="o.value" :label="o.label" :value="o.value" />
          </ElSelect></label>
          <label>阈值<ElInput v-model.number="form.threshold" type="number" min="0" step="0.1" /></label>
        </div>
        <label>告警级别<ElSelect v-model="form.severity" style="width: 100%">
          <ElOption v-for="s in SEVERITIES" :key="s.value" :label="s.label" :value="s.value" />
        </ElSelect></label>
        <label class="switch-row">启用<ElSwitch v-model="form.enabled" /></label>
        <div class="form-actions">
          <button type="button" class="pill" :disabled="saving" @click="dialogOpen = false">取消</button>
          <button type="submit" class="pill primary" :disabled="saving">{{ creating ? '创建' : '保存' }}</button>
        </div>
      </form>
    </ElDialog>
  </section>
</template>

<style scoped>
.between { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.between h2 { margin: 0; font-size: 20px; }
.actions { display: flex; gap: 8px; flex-wrap: wrap; }
.tab { padding: 8px 16px; border: 1px solid var(--border-strong); border-radius: var(--radius-control); background: var(--surface); color: var(--muted); font: inherit; cursor: pointer; }
.tab.active { color: var(--ink); border-color: var(--green); font-weight: 600; }
.search-row { display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; }
.search-row input { flex: 1; min-width: 180px; padding: 9px 14px; border: 1px solid var(--border-strong); border-radius: var(--radius-control); color: var(--ink); background: var(--surface); font: inherit; }
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border: 1px solid var(--border-strong); border-radius: var(--radius-control); color: var(--ink); background: var(--surface); font: inherit; cursor: pointer; }
.pill.primary { color: white; background: var(--green); border-color: var(--green); }
.pill:disabled { opacity: .55; cursor: wait; }
.tag { display: inline-block; padding: 2px 10px; border-radius: var(--radius-control); font-size: 12px; }
.tag.warning { background: #f59e0b1f; color: #b45309; }
.tag.critical { background: #dc26261f; color: #b91c1c; }
.tag.firing { background: #dc26261f; color: #b91c1c; }
.tag.resolved { background: var(--success-soft); color: var(--success); }
.filter-row { margin-bottom: 16px; }
.alert-form { display: flex; flex-direction: column; gap: 14px; }
.alert-form label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--muted); }
.alert-form .switch-row { flex-direction: row; align-items: center; gap: 10px; }
.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.form-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 4px; }
@media (max-width: 600px) {
  .search-row input { min-width: 0; flex: 1 1 100%; }
  .form-row { grid-template-columns: 1fr; }
}
</style>
