<script setup lang="ts">
import { ref } from 'vue'
import { ElPagination, ElDialog, ElMessage, ElMessageBox } from 'element-plus'
import { Refresh, Search, User, UserFilled, Plus } from '@element-plus/icons-vue'

type Tenant = { id: string; name: string; userCount: number; enabledUserCount: number; current: boolean; managed: boolean }
const props = defineProps<{
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
  canCreate: boolean
}>()
const emit = defineEmits(['changed'])
const rows = ref<Tenant[]>([])
const keyword = ref('')
const total = ref(0)
const page = ref(1)
const busy = ref(false)
const error = ref('')
const showCreate = ref(false)
const creating = ref(false)
const form = ref({ tenantId: '', tenantName: '' })
const formError = ref('')

async function reload(next = 1) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ keyword: keyword.value.trim(), page: String(next), size: '12' })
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

const totalUsers = () => rows.value.reduce((s, t) => s + t.userCount, 0)
const totalEnabled = () => rows.value.reduce((s, t) => s + t.enabledUserCount, 0)

function openCreate() {
  form.value = { tenantId: '', tenantName: '' }
  formError.value = ''
  showCreate.value = true
}

async function submitCreate() {
  if (creating.value) return
  if (!form.value.tenantId.trim() || !/^[a-z][a-z0-9_-]{1,39}$/.test(form.value.tenantId.trim())) {
    formError.value = '租户代码须为小写字母开头，2-40 位，仅含小写字母、数字、下划线和短横线'
    return
  }
  if (!form.value.tenantName.trim()) {
    formError.value = '请填写租户名称'
    return
  }
  creating.value = true
  formError.value = ''
  try {
    await props.request('system/tenants', { tenantId: form.value.tenantId.trim(), tenantName: form.value.tenantName.trim() })
    ElMessage.success('租户创建成功')
    showCreate.value = false
    await reload(1)
    emit('changed')
  } catch (e) {
    formError.value = e instanceof Error ? e.message : '创建失败'
  } finally {
    creating.value = false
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
      <button v-if="canCreate" type="button" class="pill create" @click="openCreate"><Plus />新增租户</button>
    </form>

    <div v-if="rows.length" class="tenant-stats">
      <div class="stat"><User /><span><strong>{{ total }}</strong> 租户</span></div>
      <div class="stat"><UserFilled /><span><strong>{{ totalUsers() }}</strong> 账号</span></div>
      <div class="stat"><UserFilled /><span><strong>{{ totalEnabled() }}</strong> 启用</span></div>
    </div>

    <p v-if="error" role="alert" class="tenant-state">{{ error }} <button @click="reload(page)">重试</button></p>
    <p v-else-if="busy && !rows.length" class="tenant-state">正在加载租户…</p>
    <p v-else-if="!rows.length" class="tenant-state">暂无匹配的租户</p>

    <div v-else class="tenant-grid">
      <article v-for="t in rows" :key="t.id" class="tenant-card" :class="{ current: t.current }">
          <div class="card-top">
            <div class="card-name">
              <strong>{{ t.name }}</strong>
              <small>{{ t.id }}</small>
            </div>
            <span class="badge" :class="{ current: t.current, managed: t.managed && !t.current }">
              {{ t.current ? '当前租户' : t.managed ? '我创建的' : '可管理' }}
            </span>
          </div>
          <div class="card-metrics">
            <div class="metric">
              <User />
              <strong>{{ t.userCount }}</strong>
              <small>总账号</small>
            </div>
            <div class="metric enabled">
              <UserFilled />
              <strong>{{ t.enabledUserCount }}</strong>
              <small>已启用</small>
            </div>
          </div>
          <div class="card-enable-bar">
            <div class="bar"><i :style="{ width: t.userCount ? (t.enabledUserCount / t.userCount * 100) + '%' : '0%' }"></i></div>
            <small>{{ t.userCount ? Math.round(t.enabledUserCount / t.userCount * 100) : 0 }}% 启用率</small>
          </div>
          <a class="card-action" :href="'#/users?tenantId=' + encodeURIComponent(t.id)">查看用户目录 <Refresh /></a>
        </article>
    </div>

    <ElPagination v-if="total > 12" :current-page="page" :total="total" :disabled="busy" layout="prev, pager, next"
      :pager-count="5" @current-change="reload($event)" />

    <ElDialog v-model="showCreate" title="新增租户" width="min(92vw, 460px)" append-to-body>
      <div class="create-form">
        <label>
          租户代码
          <input v-model.trim="form.tenantId" placeholder="例如 acme-corp" maxlength="40" :disabled="creating" />
          <small>小写字母开头，2-40 位，仅含小写字母、数字、下划线和短横线</small>
        </label>
        <label>
          租户名称
          <input v-model.trim="form.tenantName" placeholder="例如 Acme 有限公司" maxlength="80" :disabled="creating" />
          <small>不超过 80 字符</small>
        </label>
        <p v-if="formError" role="alert" class="form-error">{{ formError }}</p>
      </div>
      <template #footer>
        <button class="cancel" :disabled="creating" @click="showCreate = false">取消</button>
        <button class="pill" :disabled="creating" @click="submitCreate">{{ creating ? '创建中…' : '创建租户' }}</button>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.tenant-search { display:flex; gap:10px; margin-bottom:20px; flex-wrap:wrap }
.tenant-search input { flex:1; min-width:180px; padding:9px 14px; border:1px solid #d0e5e8; border-radius:20px; color:var(--ink); background:#f9ffffcb; font:inherit }
.tenant-search button { display:inline-flex; align-items:center; gap:7px; padding:8px 14px; border:1px solid #d0e5e8; border-radius:20px; color:var(--ink); background:#ffffffad; font:inherit; cursor:pointer }
.tenant-search button:disabled { opacity:.55; cursor:wait }
.tenant-search .pill { color:white; background:var(--green) }
.tenant-search .pill.create { background:linear-gradient(165deg,#159b90,#006b69) }

.tenant-stats { display:flex; gap:16px; margin-bottom:18px }
.stat { display:flex; align-items:center; gap:8px; padding:12px 18px; border-radius:14px; background:#ffffff82; border:1px solid var(--line) }
.stat svg { width:20px; height:20px; color:var(--green) }
.stat strong { font-size:20px; margin-right:4px }
.stat small { color:var(--muted); font-size:13px }

.tenant-state { padding:40px 0; text-align:center; color:var(--muted) }
.tenant-state button { color:var(--green); font-weight:600; margin-left:8px }

.tenant-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(280px,1fr)); gap:14px }
.tenant-card { padding:18px; border-radius:16px; border:1px solid #ffffffad; background:#ffffff75; transition:border-color .15s,box-shadow .15s; display:flex; flex-direction:column; gap:14px }
.tenant-card:hover { border-color:var(--green); box-shadow:0 4px 16px #10436712 }
.tenant-card.current { border-color:#57bbae; background:#e9faf6 }

.card-top { display:flex; align-items:flex-start; justify-content:space-between; gap:10px }
.card-name strong { font-size:16px; display:block }
.card-name small { color:var(--muted); font-size:12px; display:block; margin-top:2px }
.badge { font-size:11px; padding:3px 10px; border-radius:10px; white-space:nowrap; flex-shrink:0; background:#edf3f3; color:var(--muted) }
.badge.current { background:#dff4ed; color:#075f56 }
.badge.managed { background:#e8f0ff; color:#3a5fbf }

.card-metrics { display:flex; gap:16px }
.metric { display:flex; flex-direction:column; align-items:center; gap:2px }
.metric svg { width:18px; height:18px; color:var(--green) }
.metric strong { font-size:22px; line-height:1.2 }
.metric.enabled svg { color:#17866b }
.metric small { color:var(--muted); font-size:11px }

.card-enable-bar { display:flex; align-items:center; gap:10px }
.bar { flex:1; height:6px; border-radius:4px; background:#dbe9e8; overflow:hidden }
.bar i { display:block; height:100%; border-radius:inherit; background:linear-gradient(90deg,#19a47f,#63c892); transition:width .25s }
.card-enable-bar small { color:var(--muted); font-size:11px; white-space:nowrap }

.card-action { display:flex; align-items:center; gap:6px; color:var(--green); font-size:13px; font-weight:600; margin-top:auto }
.card-action svg { width:14px; height:14px }

.el-pagination { margin-top:20px; justify-content:center; display:flex }

.create-form { display:grid; gap:16px }
.create-form label { display:grid; gap:6px; font-size:13px; color:#304d59; font-weight:500 }
.create-form input { padding:10px 14px; border:1px solid #ffffffba; border-radius:12px; background:#ffffffad; font:inherit; color:var(--ink); outline:none }
.create-form input:focus { border-color:var(--green) }
.create-form small { color:var(--muted); font-size:11px }
.form-error { color:#a42d28; font-size:13px; margin:0 }
.create-form .cancel { padding:9px 20px; border-radius:12px; border:1px solid var(--line); background:#ffffff82 }

@media(max-width:600px) {
  .tenant-stats { flex-wrap:wrap; gap:10px }
  .stat { padding:10px 14px }
  .tenant-grid { grid-template-columns:1fr }
}
</style>
