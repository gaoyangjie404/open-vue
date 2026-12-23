<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElDialog, ElMessage, ElMessageBox, ElPagination } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'

type Option = { code: string; name: string }
type UserOption = { id: string; username: string; nickname: string; role: string; department: string }
type Audience = { roles: Option[]; departments: Option[]; users: UserOption[] }
type Notice = { id: string; title: string; content: string; type: string; severity: string; createdAt: string; status: string; recipients: number }
const props = defineProps<{ request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>; canEdit: boolean }>()
const audience = ref<Audience>({ roles: [], departments: [], users: [] })
const items = ref<Notice[]>([])
const total = ref(0)
const page = ref(1)
const busy = ref(false)
const saving = ref(false)
const error = ref('')
const dialog = ref(false)
const expanded = reactive<Record<string, boolean>>({})
const charCount = computed(() => form.content.length)
const filters = reactive({ keyword: '', type: '' })
const form = reactive({ title: '', content: '', type: 'NOTICE', severity: 'NORMAL', audienceType: 'ALL', audienceValues: [] as string[] })
const options = computed(() => form.audienceType === 'ROLE' ? audience.value.roles.map(x => ({ value: x.code, label: x.name }))
  : form.audienceType === 'DEPARTMENT' ? audience.value.departments.map(x => ({ value: x.code, label: x.name }))
    : audience.value.users.map(x => ({ value: x.id, label: `${x.username}${x.nickname ? ' · ' + x.nickname : ''}` })))
const selectedLabels = computed(() => form.audienceValues
  .map(value => options.value.find(o => o.value === value)?.label)
  .filter(Boolean).join('、'))
const reason = (e: unknown) => e instanceof Error ? e.message : '请求失败，请重试'

async function reload(next = 1) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ page: String(next), size: '10', keyword: filters.keyword, type: filters.type })
    const result = await props.request('system/notices/admin/page?' + params) as { items: Notice[]; total: number }
    if (!Array.isArray(result?.items)) throw new Error('通知公告响应异常')
    items.value = result.items
    total.value = result.total
    page.value = next
  } catch (e) { error.value = reason(e); items.value = []; total.value = 0 }
  finally { busy.value = false }
}

async function showCreate() {
  if (!props.canEdit || saving.value) return
  Object.assign(form, { title: '', content: '', type: 'NOTICE', severity: 'NORMAL', audienceType: 'ALL', audienceValues: [] })
  try {
    audience.value = await props.request('system/notices/audience') as Audience
    dialog.value = true
  } catch (e) { ElMessage.error(reason(e)) }
}

async function publish() {
  if (saving.value) return
  if (form.audienceType !== 'ALL' && !form.audienceValues.length) { ElMessage.warning('请选择接收对象'); return }
  saving.value = true
  try {
    await props.request('system/notices', form)
    dialog.value = false
    ElMessage.success('通知已发布')
    await reload(1)
  } catch (e) { ElMessage.error(reason(e)) }
  finally { saving.value = false }
}

function typeName(type: string) { return type === 'ALERT' ? '预警' : '通知' }
function statusName(status: string) { return status === 'PUBLISHED' ? '已发布' : '已撤回' }
function severityName(severity: string) { return severity === 'CRITICAL' ? '严重' : severity === 'WARNING' ? '警告' : '普通' }
async function revoke(item: Notice) {
  if (!props.canEdit || item.status !== 'PUBLISHED') return
  try {
    await ElMessageBox.confirm(`确认撤回「${item.title}」？撤回后接收人将看不到该通知。`, '撤回通知', { type: 'warning', confirmButtonText: '确认撤回' })
    await props.request(`system/notices/${item.id}/revoke`, {}, false, 'PUT')
    ElMessage.success('通知已撤回')
    await reload(page.value)
  } catch (e) { if (e !== 'cancel' && e !== undefined) ElMessage.error(reason(e)) }
}
reload()
</script>

<template>
  <section class="panel notices-admin">
    <form @submit.prevent="reload()">
      <fieldset class="filters" :disabled="busy">
        <input v-model.trim="filters.keyword" maxlength="120" placeholder="搜索标题或内容">
        <select v-model="filters.type" aria-label="通知类型"><option value="">全部类型</option><option value="NOTICE">通知</option><option value="ALERT">预警</option></select>
        <button class="pill" type="submit"><Search />查询</button>
        <button type="button" @click="filters.keyword = ''; filters.type = ''; reload()">重置</button>
      </fieldset>
    </form>
    <div class="between tools"><b>通知公告 · {{ total }} 条</b><button :disabled="busy" @click="reload(page)"><Refresh />刷新</button>
      <button v-if="canEdit" class="pill primary" :disabled="busy" @click="showCreate"><Plus />发布通知</button></div>
    <p v-if="error" role="alert">{{ error }} <button @click="reload(page)">重试</button></p>
    <p v-else-if="busy && !items.length">正在加载通知…</p>
    <p v-else-if="!items.length">暂无通知公告</p>
    <div v-else class="notice-admin-list">
      <article v-for="item in items" :key="item.id" class="notice-admin-item">
        <div class="between"><div><span class="notice-type" :class="item.type.toLowerCase()">{{ typeName(item.type) }}</span><b>{{ item.title }}</b>
          <span v-if="item.type === 'ALERT'" class="tag" :class="`sev-${item.severity.toLowerCase()}`">{{ severityName(item.severity) }}</span></div>
          <span class="tag" :class="{ off: item.status !== 'PUBLISHED' }">{{ statusName(item.status) }}</span></div>
        <p v-if="expanded[item.id]">{{ item.content }}</p>
        <p v-else class="collapsed">{{ item.content }}</p>
        <button v-if="item.content.length > 120" class="expand" @click="expanded[item.id] = !expanded[item.id]">
          {{ expanded[item.id] ? '收起' : '展开全文' }}
        </button>
        <div class="between notice-meta"><small>{{ item.createdAt }} · {{ item.recipients }} 位接收人</small>
          <button v-if="canEdit && item.status === 'PUBLISHED'" class="danger" @click="revoke(item)">撤回</button></div>
      </article>
    </div>
    <ElPagination v-if="total > 10" :current-page="page" :total="total" :disabled="busy" layout="prev, pager, next" :pager-count="5" @current-change="reload($event)" />
  </section>
  <el-dialog v-model="dialog" title="发布通知" width="min(92vw, 620px)" align-center append-to-body :close-on-click-modal="false">
    <form class="notice-form" @submit.prevent="publish">
      <fieldset :disabled="saving">
        <label>标题<input v-model.trim="form.title" required maxlength="120"></label>
        <div class="pair">
          <label>类型<select v-model="form.type"><option value="NOTICE">通知</option><option value="ALERT">预警</option></select></label>
          <label>级别<select v-model="form.severity"><option value="NORMAL">普通</option><option value="WARNING">警告</option><option value="CRITICAL">严重</option></select></label>
        </div>
        <label>接收范围<select v-model="form.audienceType" @change="form.audienceValues = []"><option value="ALL">当前租户全体启用用户</option><option value="ROLE">按角色</option><option value="DEPARTMENT">按部门</option><option value="USERS">指定用户</option></select></label>
        <label v-if="form.audienceType !== 'ALL'">接收对象<select v-model="form.audienceValues" multiple required size="6"><option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option></select><small>按住 Ctrl（Mac 使用 Command）可多选{{ selectedLabels ? '，已选 ' + selectedLabels : '' }}</small></label>
        <label>内容<textarea v-model.trim="form.content" required maxlength="10000" rows="7"></textarea><small class="char-count">{{ charCount }} / 10000 字</small></label>
      </fieldset>
      <div class="between"><small>发布后立即进入接收人的站内通知</small><button class="pill primary" :disabled="saving"><Plus />{{ saving ? '发布中…' : '发布' }}</button></div>
    </form>
  </el-dialog>
</template>
