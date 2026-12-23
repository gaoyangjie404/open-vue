<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ElDialog, ElInput, ElMessage, ElPagination } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'

type Tenant = { id: string; name: string }
type Scope = { home: string; canCreateTenant: boolean; tenants: Tenant[] }
type Option = { code: string; name: string }
type Choices = { roles: Option[]; departments: Option[]; jobs: Option[] }
const choices = ref<Choices>({roles:[], departments:[], jobs:[]})
const editing = ref(choices.value)
const title = (list:Option[], code:string) => list.find(o=>o.code===code)?.name || code || '未分配'
type User = {
  id: string; username: string; nickname: string; role: string; tenantId: string
  enabled: boolean; protectedAccount: boolean; revision: number
  department: string; job: string
}
const props = defineProps<{ query:string; canEdit:boolean; request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown> }>()
const emit = defineEmits(['changed'])
const titles = { create: '新增用户', edit: '编辑用户', detail: '用户详情', reset: '重置密码', remove: '删除用户', toggle: '变更账号状态' }
type Mode = keyof typeof titles
const base = 'system/users'
const scope = ref<Scope>()
const filters = reactive({ tenantId: '', keyword: '', role: '', department:'', job:'', enabled: '' })
const initialQuery = new URLSearchParams(props.query)
const requestedTenant = initialQuery.get('tenantId')
if (requestedTenant && /^[a-z][a-z0-9_-]{1,39}$/.test(requestedTenant)) filters.tenantId = requestedTenant
for (const key of ['role','department','job'] as const) {
  const value = initialQuery.get(key)
  if (value && /^[A-Z][A-Z0-9_-]{0,23}$/.test(value)) filters[key] = value
}
const users = ref<User[]>([])
const total = ref(0)
const page = ref(1)
const busy = ref(false)
const error = ref('')
const mode = ref<Mode>()
const saving = ref(false)
const warning = ref('')
const initial = () => ({ id: '', username: '', nickname: '', tenantId: filters.tenantId, role: 'MEMBER',
  department:'', job:'',
  enabled: true, protectedAccount: false, revision: 0, password: '', confirm: '', newTenantName: '' })
const form = reactive(initial())
const source = ref('')
const creatingTenant = ref(false)
const transferring = computed(() => mode.value === 'edit' && form.tenantId !== source.value)
function tenantName(id: string) {
  const tenant = scope.value?.tenants.find(t => t.id === id)
  return tenant && tenant.name !== id ? tenant.name + ' · ' + id : id
}
function reason(e: unknown) { return e instanceof Error ? e.message : '请求失败，请重试' }
function resetFilters() { Object.assign(filters, { keyword: '', role: '', enabled: '', department:'', job:'' }) }
async function options(tenant: string) {
  return await props.request(base + '/options?tenantId=' + encodeURIComponent(tenant)) as Choices
}
async function bindingChanged() {
  form.role = 'MEMBER'
  form.department = form.job = ''
  editing.value = {roles:[], departments:[], jobs:[]}
  warning.value = ''
  saving.value = true
  try { editing.value = await options(form.tenantId) }
  catch (e) { warning.value = reason(e) }
  finally { saving.value = false }
}
async function reload(next = 1, refreshScope = false) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (!scope.value || refreshScope) {
      scope.value = await props.request(base + '/scope') as Scope
      if (!scope.value.tenants.some(t => t.id === filters.tenantId)) filters.tenantId = scope.value.home
    }
    choices.value = await options(filters.tenantId)
    const params = new URLSearchParams({ ...filters, page: String(next), size: '10' })
    if (!filters.enabled) params.delete('enabled')
    const data = await props.request(base + '/page?' + params) as { items: User[]; total: number }
    if (!Array.isArray(data?.items)) throw new Error('用户目录响应异常')
    users.value = data.items
    total.value = data.total
    page.value = next
  } catch (e) {
    users.value = []
    total.value = 0
    error.value = reason(e)
  } finally { busy.value = false }
}
async function show(action: Mode, user?: User) {
  if (busy.value || mode.value) return
  warning.value = ''
  creatingTenant.value = false
  Object.assign(form, initial())
  editing.value = choices.value
  if (user) {
    busy.value = true
    try {
      const fresh = await props.request(base + '/' + user.id) as User
      if (fresh.revision !== user.revision) throw new Error('资料已变化，请刷新列表')
      Object.assign(form, fresh)
    } catch (e) {
      ElMessage.error(reason(e))
      return
    } finally { busy.value = false }
  }
  source.value = form.tenantId
  mode.value = action
}
function switchTenantMode() {
  editing.value = choices.value
  form.department = form.job = ''
  form.tenantId = creatingTenant.value ? '' : filters.tenantId
  form.role = creatingTenant.value ? 'ADMIN' : 'MEMBER'
  form.enabled = true
}
function close() {
  if (saving.value) return
  mode.value = undefined
  form.password = form.confirm = ''
}
async function save() {
  if (saving.value || !mode.value || mode.value === 'detail') return
  const { username, nickname, tenantId, role, enabled, password, revision, newTenantName } = form
  if (mode.value === 'create' || mode.value === 'reset') {
    if (password !== form.confirm) { warning.value = '两次输入的密码不一致'; return }
    if (password.length < 12 || !password.trim() || new TextEncoder().encode(password).length > 72) {
      warning.value = '密码至少 12 个字符，UTF-8 编码不超过 72 字节'; return
    }
  }
  saving.value = true
  warning.value = ''
  const url = base + '/' + form.id
  try {
    if (mode.value === 'remove') {
      await props.request(url + '?revision=' + revision, undefined, false, 'DELETE')
    } else if (mode.value === 'reset') {
      await props.request(url + '/password', { password, revision }, false, 'PUT')
    } else {
      const data = { username, nickname, tenantId, role, enabled, department:form.department, job:form.job }
      if (mode.value === 'create') {
        await props.request(base, { ...data, password, newTenantName: creatingTenant.value ? newTenantName : undefined })
      } else {
        await props.request(url, { ...data, revision, enabled: mode.value === 'toggle' ? !enabled : enabled }, false, 'PUT')
      }
    }
    ElMessage.success(titles[mode.value] + '成功')
    const first = mode.value === 'create' || transferring.value
    if (first) { filters.tenantId = tenantId; resetFilters() }
    const next = mode.value === 'remove' && users.value.length === 1 ? Math.max(1, page.value - 1) : page.value
    mode.value = undefined
    form.password = form.confirm = ''
    emit('changed')
    await reload(first ? 1 : next, creatingTenant.value)
  } catch (e) { warning.value = reason(e) }
  finally { saving.value = false }
}
reload()
</script>

<template>
  <section class="panel user-admin">
    <form @submit.prevent="reload()">
      <fieldset class="search-row" :disabled="busy">
        <select v-model="filters.tenantId" aria-label="管理租户" @change="resetFilters(); reload()">
          <option v-for="t in scope?.tenants" :key="t.id" :value="t.id">{{ tenantName(t.id) }}</option>
        </select>
        <input v-model.trim="filters.keyword" maxlength="60" placeholder="用户名、昵称或用户 ID">
        <select v-model="filters.role" aria-label="筛选角色" @change="reload()">
          <option value="">全部角色</option><option v-for="o in choices.roles" :key="o.code" :value="o.code">{{o.name}}</option>
        </select>
        <select v-model="filters.department" aria-label="筛选部门" @change="reload()">
          <option value="">全部部门</option><option v-for="o in choices.departments" :key="o.code" :value="o.code">{{o.name}}</option>
        </select>
        <select v-model="filters.job" aria-label="筛选岗位" @change="reload()">
          <option value="">全部岗位</option><option v-for="o in choices.jobs" :key="o.code" :value="o.code">{{o.name}}</option>
        </select>
        <select v-model="filters.enabled" aria-label="筛选状态" @change="reload()">
          <option value="">全部状态</option><option value="true">启用</option><option value="false">停用</option>
        </select>
        <div class="search-actions">
          <button class="pill primary" type="submit"><Search />查询</button>
          <button class="pill" type="button" @click="resetFilters(); reload()">重置</button>
        </div>
      </fieldset>
    </form>
    <div class="between tools">
      <b>用户列表 · {{ total }} 人</b>
      <button :disabled="busy" @click="reload(1,true)"><Refresh />刷新</button>
      <button v-if="canEdit" class="pill primary" :disabled="busy || !scope || !!error" @click="show('create')"><Plus />新增用户</button>
    </div>
    <p v-if="error" role="alert">{{ error }} <button @click="reload(1,true)">重试</button></p>
    <p v-else-if="busy">正在加载用户资料…</p>
    <p v-else-if="!users.length">暂无匹配的用户</p>
    <div v-else class="rows">
      <div class="user-row labels"><span>用户名 / ID</span><span>昵称</span><span>租户 / 部门</span><span>角色 / 岗位</span><span>状态</span><span>操作</span></div>
      <div v-for="u in users" :key="u.id" class="user-row">
        <div><button class="name" @click="show('detail',u)">{{ u.username }}</button><small>{{ u.id }}</small></div>
        <span>{{ u.nickname || '—' }}</span>
        <span>{{ tenantName(u.tenantId) }}<small>{{title(choices.departments,u.department)}}</small></span>
        <span>{{ title(choices.roles,u.role) }}<small>{{title(choices.jobs,u.job)}}</small></span>
        <span><span class="tag" :class="{ off: !u.enabled }">{{ u.enabled ? '启用' : '停用' }}</span></span>
        <div class="ops">
          <button @click="show('detail',u)">详情</button>
          <template v-if="canEdit && !u.protectedAccount">
            <button @click="show('edit',u)">编辑</button>
            <button @click="show('toggle',u)">{{ u.enabled ? '停用' : '启用' }}</button>
            <button @click="show('reset',u)">重置密码</button>
            <button class="danger" @click="show('remove',u)">删除</button>
          </template>
          <small v-else>{{canEdit?'受保护账号':'只读'}}</small>
        </div>
      </div>
    </div>
    <ElPagination v-if="total > 10" :current-page="page" :total="total" :disabled="busy" layout="prev, pager, next"
      :pager-count="5" @current-change="reload($event)" />
    <ElDialog :model-value="!!mode" :title="mode ? titles[mode] : ''" width="min(92vw, 520px)" align-center append-to-body
      :close-on-click-modal="false" :show-close="!saving" @update:model-value="close">
      <form class="user-form" @submit.prevent="save">
        <fieldset :disabled="saving">
          <template v-if="mode === 'create' || mode === 'edit'">
            <label v-if="mode === 'create' && scope?.canCreateTenant" class="check">
              <input v-model="creatingTenant" type="checkbox" @change="switchTenantMode">同时创建租户并开通首位管理员
            </label>
            <template v-if="creatingTenant">
              <label>租户名称<input v-model.trim="form.newTenantName" required maxlength="80"></label>
              <label>租户代码<input v-model.trim="form.tenantId" pattern="[a-z][a-z0-9_\-]{1,39}" required placeholder="小写字母开头，可含数字、下划线和短横线"></label>
            </template>
            <label v-else>绑定租户<select v-model="form.tenantId" required @change="bindingChanged">
              <option v-for="t in scope?.tenants" :key="t.id" :value="t.id">{{ tenantName(t.id) }}</option>
            </select></label>
            <label>用户名<input v-model.trim="form.username" required minlength="2" maxlength="50" autocomplete="off" placeholder="2–50 位中英文、数字、点、下划线或短横线"></label>
            <label>昵称<input v-model.trim="form.nickname" maxlength="60" placeholder="选填"></label>
            <div v-if="!creatingTenant" class="pair">
              <label>角色<select v-model="form.role" required><option v-for="o in editing.roles" :key="o.code" :value="o.code">{{o.name}}</option></select></label>
              <label>状态<select v-model="form.enabled"><option :value="true">启用</option><option :value="false">停用</option></select></label>
              <label>所属部门<select v-model="form.department"><option value="">未分配</option><option v-for="o in editing.departments" :key="o.code" :value="o.code">{{o.name}}</option></select></label>
              <label>岗位<select v-model="form.job"><option value="">未分配</option><option v-for="o in editing.jobs" :key="o.code" :value="o.code">{{o.name}}</option></select></label>
            </div>
            <small v-if="mode === 'edit'">保存后该账号需重新登录。</small>
            <strong v-if="transferring">将从 {{ source }} 转入 {{ form.tenantId }}，原租户访问权限随即失效。请核对目标角色。</strong>
          </template>
          <template v-else>
            <b>{{ form.username }} · {{ tenantName(form.tenantId) }}</b>
            <template v-if="mode === 'detail'">
              <span>用户 ID　{{ form.id }}</span><span>昵称　{{ form.nickname || '未填写' }}</span>
              <span>角色　{{title(choices.roles,form.role)}}</span><span>状态　{{ form.enabled ? '启用' : '停用' }}</span>
              <span>部门　{{title(choices.departments,form.department)}}</span><span>岗位　{{title(choices.jobs,form.job)}}</span>
            </template>
            <span v-if="mode === 'remove'">确认删除该用户？账号将立即退出，原用户名可重新注册，历史审计记录会保留。</span>
            <span v-if="mode === 'toggle'">确认{{ form.enabled ? '停用并注销该用户的所有会话' : '重新启用该用户' }}？</span>
            <span v-if="mode === 'reset'">重置后所有旧会话失效。</span>
          </template>
          <template v-if="mode === 'create' || mode === 'reset'">
            <label>新密码<ElInput v-model="form.password" type="password" autocomplete="new-password" show-password required placeholder="至少 12 个字符，不超过 72 字节" /></label>
            <label>确认密码<ElInput v-model="form.confirm" type="password" autocomplete="new-password" required /></label>
          </template>
          <span v-if="warning" role="alert" class="danger">{{ warning }}</span>
          <div class="footer">
            <button type="button" @click="close">{{ mode === 'detail' ? '关闭' : '取消' }}</button>
            <button v-if="mode !== 'detail'" type="submit" class="pill primary" :class="{ destructive: mode === 'remove' }">
              {{ saving ? '提交中…' : mode === 'remove' ? '确认删除' : '确认保存' }}
            </button>
          </div>
        </fieldset>
      </form>
    </ElDialog>
  </section>
</template>

<style scoped>
fieldset { padding:0; border:none; margin:0; min-width:0 }
.search-row,.ops,.footer { display:flex; gap:12px; align-items:center; flex-wrap:wrap }
.search-row { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)) }
.search-actions { display:flex; gap:10px; align-items:center }
input:not([type=checkbox]),select,.pill { font:inherit; color:var(--ink); border-radius:var(--radius-control); border:1px solid var(--border-strong); background:var(--surface); min-width:0; padding:9px 13px }
.search-row select { width:100% }
.search-row input { grid-column:span 2; width:100%; min-width:0 }
.pill.primary { color:white; background:var(--green); padding:9px 17px }
.tools { border-top:1px solid var(--line); margin:20px 0 14px; padding-top:17px; flex-wrap:wrap }
.tools b { margin-right:auto; font-size:16px }
.user-row { display:grid; grid-template-columns:minmax(110px,1.3fr) minmax(70px,.8fr) minmax(110px,1fr) minmax(80px,.8fr) 60px minmax(200px,1.7fr); gap:10px; align-items:center; padding:16px 12px; border-bottom:1px solid var(--line); overflow-wrap:anywhere }
.labels { background:var(--surface-subtle); border-radius:var(--radius-control) var(--radius-control) 0 0; color:#475569; padding-block:12px }
.user-row small { display:block; font-size:12px }
.user-row:not(.labels):hover { background:var(--surface-subtle) }
.ops,.name { color:var(--green); font-size:13px }
.name { font-size:15px; font-weight:600; text-align:left }
.danger,.user-form strong { color:var(--danger) }
.off { color:var(--muted) }
.off { background:var(--surface-hover) }
.user-form fieldset,.user-form label { display:grid; gap:8px }
.user-form fieldset { gap:15px; max-height:72vh; overflow:auto; padding:3px; overflow-wrap:anywhere }
.user-form label { min-width:0 }
.user-form .check { display:flex; align-items:center }
.user-form strong { font-size:14px; line-height:1.6 }
.user-form .el-input { height:40px }
.pair { display:grid; grid-template-columns:1fr 1fr; gap:15px }
.footer { justify-content:flex-end; gap:20px }
.pill.destructive { background:var(--danger) }
@media(min-width:601px) and (max-width:1200px) {
  .search-row { grid-template-columns:repeat(3,minmax(0,1fr)) }
  .search-actions { grid-column:span 2 }
}
@media(max-width:1100px) {
  .user-row { grid-template-columns:1fr 1fr; background:var(--surface); border-radius:var(--radius-card); padding:15px; margin:10px 0; border:1px solid var(--line) }
  .labels { display:none }
  .ops { grid-column:1/-1; border-top:1px solid var(--line); padding-top:12px }
  .user-row>span:nth-child(5) { grid-row:1; grid-column:2; text-align:right }
  .user-row>span:nth-child(2)::before { content:'昵称 · ' }
  .user-row>span:nth-child(3)::before { content:'租户 · ' }
}
@media(max-width:600px) {
  .pair { grid-template-columns:1fr }
  .search-row input { min-width:0 }
  .search-row select { width:100%; max-width:none }
  .search-row { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)) }
  .search-actions { grid-column:1/-1; display:grid; grid-template-columns:1fr 1fr }
  .search-row input,.search-row select:first-child { grid-column:1/-1; max-width:none }
  .search-row button { justify-content:center }
  .tools b { font-size:14px }
  .ops { gap:14px }
  .el-pagination { flex-wrap:wrap }
}
</style>
