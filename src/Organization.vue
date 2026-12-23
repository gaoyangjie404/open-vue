<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElDialog, ElMessage, ElPagination } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'

interface Item {
  code: string; name: string; sortOrder: number; enabled: boolean; remark: string; revision: number
  parent: string; leaderId: string | null; groupName: string; builtin: boolean; dataScope: string
  menus: string[]; writes: string[]; members: number
}
const props = defineProps<{
  kind: string; tenant: string; canEdit: boolean; admin: boolean
  users: { id: string; username: string }[]
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
}>()
const emit = defineEmits(['changed'])
const { kind } = props
const labels: Record<string,string> = { roles: '角色', menus: '菜单', departments: '部门', jobs: '岗位' }
const label = labels[kind]
const memberKey = ({roles:'role', departments:'department', jobs:'job'} as Record<string,string>)[kind]
const scopeNames: Record<string,string> = { ALL:'本租户全部', DEPARTMENT:'本部门', SELF:'仅本人' }
const writeNames: Record<string,string> = { departments:'维护', jobs:'维护', logins:'导出', operations:'导出' }
const core = ['session','dashboard','roles','menus','users']
const hiddenButtons = new Set(['user:create','user:reset-password','user:delete','user:disable',
  'user:bind-tenant','notice:publish','notice:revoke','org:manage'])
const base = 'system/organization/' + kind
const query = ref('')
const state = ref('')
const page = ref(1)
const items = ref<Item[]>([])
const menus = ref<Item[]>([])
const busy = ref(false)
const error = ref('')
const warning = ref('')
const mode = ref<'新增'|'编辑'|'详情'|'删除'>()
const empty = (): Item => ({ code:'', name:'', sortOrder:100, enabled:true, remark:'', revision:0,
  parent:'', leaderId:null, groupName:'系统管理', builtin:false, dataScope:'SELF', menus:[], writes:[], members:0 })
const form = ref(empty())
const groupNames = computed(() => [...new Set(menus.value.map(m => m.groupName))])
const readonly = computed(() => mode.value === '详情')
const fixed = (row: Item) => (kind === 'roles' && row.builtin) || (kind === 'menus' && core.includes(row.code))
function leader(id: string | null) { return props.users.find(u => u.id === id)?.username ?? id ?? '未指定' }
const hierarchy = computed(() => {
  const sorted: {row:Item; depth:number}[] = []
  function append(parent: string, depth: number) {
    for (const row of items.value.filter(item => item.parent === parent)) {
      sorted.push({row,depth})
      if (kind === 'departments') append(row.code, depth + 1)
    }
  }
  append('',0)
  return sorted
})
const filtered = computed(() => hierarchy.value.filter(({row}) =>
  (!state.value || String(row.enabled) === state.value) &&
  [row.code,row.name,row.groupName,row.remark].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const rows = computed(() => filtered.value.slice((page.value-1)*10,page.value*10))

async function reload() {
  busy.value = true
  error.value = ''
  try {
    const fetched = await props.request(base) as Item[]
    items.value = kind === 'menus' ? fetched.filter(m => !hiddenButtons.has(m.code)) : fetched
    if (kind === 'roles' && props.admin) menus.value = (await props.request('system/organization/menus') as Item[]).filter(m => !hiddenButtons.has(m.code))
    if (kind === 'menus') menus.value = items.value.filter(m => !hiddenButtons.has(m.code))
    page.value = 1
  } catch (e) { error.value = e instanceof Error ? e.message : '加载失败' }
  finally { busy.value = false }
}
function open(action: NonNullable<typeof mode.value>, row?: Item, parent = '') {
  warning.value = ''
  form.value = row ? {...row, menus:[...row.menus], writes:[...row.writes]} : {...empty(), parent}
  mode.value = action
}
function close() { if (!busy.value) mode.value = undefined }
function toggleGroup(group:string) {
  const ids = menus.value.filter(m => m.groupName === group && m.code !== 'session').map(m => m.code)
  const current = form.value.menus
  form.value.menus = ids.every(id => current.includes(id))
    ? current.filter(id => !ids.includes(id)) : [...new Set([...current,...ids])]
}
async function submit() {
  if (busy.value || !mode.value || readonly.value) return
  busy.value = true
  const row = form.value
  try {
    const path = base + '/' + encodeURIComponent(row.code)
    if (mode.value === '删除') await props.request(path + '?revision=' + row.revision, undefined, false, 'DELETE')
    else {
      const data = {...row, writes:row.writes.filter(code => row.menus.includes(code))}
      if (mode.value === '新增') await props.request(base, data)
      else await props.request(path, data, false, 'PUT')
    }
    ElMessage.success(label + mode.value + '成功')
    mode.value = undefined
    query.value = state.value = ''
    emit('changed')
    await reload()
  } catch (e) { warning.value = e instanceof Error ? e.message : '操作失败' }
  finally { busy.value = false }
}
reload()
</script>

<template>
  <section class="panel org">
    <div class="toolbar">
      <label class="finder"><Search/><input type="search" v-model="query" :placeholder="'搜索' + label + '名称或编码'" @input="page=1"></label>
      <select v-model="state" aria-label="筛选状态" @change="page=1">
        <option value="">全部状态</option><option value="true">启用</option><option value="false">停用</option>
      </select>
      <button @click="query=state='';page=1">重置</button>
      <button class="push" :disabled="busy" @click="reload"><Refresh/>刷新</button>
      <button v-if="canEdit" class="primary" :disabled="busy || !!error" @click="open('新增')"><Plus/>新增{{label}}</button>
    </div>
    <div class="summary"><b>{{ label }}列表 · {{ filtered.length }}</b><small>租户 · {{ tenant }}{{ canEdit ? '' : ' · 只读' }}</small></div>
    <p v-if="busy">正在处理…</p>
    <p v-else-if="error" role="alert">{{ error }} <button @click="reload">重试</button></p>
    <p v-else-if="!filtered.length">暂无匹配的{{ label }}</p>
    <template v-else>
      <div class="grid head"><span>{{ label }}名称 / 编码</span><span>{{ kind === 'roles' ? '用户范围 · 授权' : kind === 'menus' ? '分组 / 路径' : kind === 'departments' ? '负责人' : '岗位说明' }}</span>
        <span>{{kind === 'menus' ? '授权角色' : '关联用户'}}</span><span>排序</span><span>状态</span><span>操作</span></div>
      <div v-for="{row,depth} in rows" :key="row.code" class="grid entry">
        <div :style="{paddingLeft:Math.min(depth,5)*13+'px'}">
          <button class="name" @click="open('详情',row)">{{ depth ? '└ ' : '' }}{{row.name}}</button>
          <small>{{row.code}}{{row.builtin ? ' · 内置' : ''}}</small>
        </div>
        <span v-if="kind==='roles'">{{row.code==='ADMIN' ? '全部权限' : scopeNames[row.dataScope] + ' · ' + row.menus.length + ' 项'}}</span>
        <div v-else-if="kind==='menus'">{{row.groupName}}<small>#/{{row.code}}</small></div>
        <span v-else-if="kind==='departments'">负责人 · {{leader(row.leaderId)}}</span>
        <span v-else>{{row.remark || '—'}}</span>
        <a v-if="admin && memberKey && row.enabled" :href="'#/users?' + memberKey + '=' + row.code" class="name" title="查看关联用户">{{row.members}} 人</a>
        <span v-else>{{row.members}} {{kind==='menus' ? '个角色' : '人'}}</span>
        <span class="sort">{{row.sortOrder}}</span>
        <div><span class="tag" :class="{off:!row.enabled}">{{row.enabled ? '启用' : '停用'}}</span></div>
        <div class="ops">
          <button @click="open('详情',row)">详情</button>
          <template v-if="canEdit && !(kind==='roles' && row.code==='ADMIN')">
            <button @click="open('编辑',row)">{{kind==='roles' ? '编辑授权' : '编辑'}}</button>
            <button v-if="kind==='departments' && row.enabled" @click="open('新增',undefined,row.code)">加下级</button>
            <button v-if="!row.builtin" class="danger" @click="open('删除',row)">删除</button>
          </template>
        </div>
      </div>
      <ElPagination v-if="filtered.length>10" v-model:current-page="page" :page-size="10" :total="filtered.length" :pager-count="5" layout="prev,pager,next" />
    </template>
    <ElDialog :model-value="!!mode" :title="mode + label" :width="kind==='roles'?'min(92vw,680px)':'min(92vw,510px)'" append-to-body
      align-center :close-on-click-modal="false" :show-close="!busy" @update:model-value="close">
      <form @submit.prevent="submit">
        <p v-if="mode==='删除'">确认删除{{ label }}「{{ form.name }}」？删除后无法恢复。</p>
        <fieldset v-else class="fields" :disabled="readonly || busy">
          <div class="pair">
            <label>{{label}}名称<input required maxlength="60" v-model.trim="form.name"></label>
            <label>{{label}}编码<input required maxlength="24" v-model.trim="form.code" :disabled="mode!=='新增'"
              :placeholder="kind==='menus'?'小写字母开头':'大写字母开头'" @change="form.code=kind==='menus'?form.code.toLowerCase():form.code.toUpperCase()"></label>
          </div>
          <div class="pair">
            <label>排序<input type="number" v-model.number="form.sortOrder" min="0" max="9999" required></label>
            <label>状态<select v-model="form.enabled" :disabled="fixed(form)"><option :value="true">启用</option><option :value="false">停用</option></select></label>
          </div>
          <template v-if="kind==='departments'">
            <label>上级部门<select v-model="form.parent"><option value="">顶级部门</option>
              <option v-for="d in hierarchy.filter(d=>d.row.enabled && d.row.code!==form.code)" :key="d.row.code" :value="d.row.code">{{'　'.repeat(d.depth)}}{{d.row.name}}</option>
            </select></label>
            <label>部门负责人<select v-model="form.leaderId">
              <option :value="null">未指定</option>
              <option v-if="form.leaderId && !users.some(u=>u.id===form.leaderId)" :value="form.leaderId">{{form.leaderId}}</option>
              <option v-for="u in users" :key="u.id" :value="u.id">{{u.username}}</option>
            </select></label>
          </template>
          <template v-if="kind==='menus'">
            <label>菜单分组<input v-model.trim="form.groupName" maxlength="40" list="menu-groups" required :disabled="form.code==='dashboard'"></label>
            <datalist id="menu-groups"><option v-for="g in groupNames" :key="g">{{g}}</option></datalist>
            <small>路径 #/{{ form.code || '编码' }} · {{form.builtin ? '绑定已有页面' : '新增菜单展示下方文本内容，不执行脚本或外部链接'}}</small>
          </template>
          <template v-if="kind==='roles' && form.code!=='ADMIN'">
            <label>用户目录数据范围<select v-model="form.dataScope"><option v-for="(title,id) in scopeNames" :key="id" :value="id">{{title}}</option></select></label>
            <small>本部门不含下级，无部门时仅本人。当前会话始终可见。账号写操作与权限配置限管理员。日志授权可查看整个租户的相应日志。</small>
            <b>菜单授权</b>
            <div v-if="!admin">{{ form.menus.join('、') || '未授权' }}</div>
            <div v-for="g in groupNames" :key="g" class="grant">
              <button type="button" @click="toggleGroup(g)">{{g}} · 全选 / 取消</button>
              <div v-for="m in menus.filter(m=>m.groupName===g)" :key="m.code">
                <label v-if="m.code!=='session'"><input type="checkbox" v-model="form.menus" :value="m.code">{{m.name}}{{m.enabled?'':'（停用）'}}</label>
                <label v-if="writeNames[m.code] && form.menus.includes(m.code)"><input type="checkbox" v-model="form.writes" :value="m.code">{{writeNames[m.code]}}</label>
              </div>
            </div>
          </template>
          <label>{{kind==='menus' && !form.builtin?'页面内容':'备注'}}<textarea v-model="form.remark" maxlength="300" rows="2"></textarea></label>
        </fieldset>
        <p v-if="warning" role="alert" class="danger">{{warning}}</p>
        <div class="footer">
          <button type="button" @click="close">{{readonly?'关闭':'取消'}}</button>
          <button v-if="!readonly" type="submit" :disabled="busy" class="primary" :class="{destructive:mode==='删除'}">{{mode==='删除'?'确认删除':'确认保存'}}</button>
        </div>
      </form>
    </ElDialog>
  </section>
</template>

<style scoped>
.toolbar,.summary,.ops,.footer,.finder,.grant div { display:flex; align-items:center; gap:12px; flex-wrap:wrap }
.finder,select,input:not([type=checkbox]),textarea,.primary { border:1px solid var(--border-strong); padding:9px 14px; background:var(--surface); border-radius:var(--radius-control); color:var(--ink); font:inherit; min-width:0 }
.finder { flex-wrap:nowrap }
.finder input { border:0; background:none; padding:0; width:190px }
.push { margin-left:auto }
.primary { color:white; background:var(--green) }
.summary { justify-content:space-between; border-top:1px solid var(--line); padding:20px 0 12px; margin-top:18px }
.grid { display:grid; grid-template-columns:1.2fr 1.2fr .65fr .45fr .5fr minmax(176px,1fr); padding:15px 12px; gap:10px; align-items:center; border-bottom:1px solid var(--line); overflow-wrap:anywhere }
.head { background:var(--surface-subtle); border-radius:var(--radius-control) var(--radius-control) 0 0 }
.grid:not(.head):hover { background:var(--surface-subtle) }
.name,.ops,.grant button { color:var(--green); font-size:13px }
.name { font-size:15px; font-weight:600; text-align:left }
small { display:block; font-size:12px }
.danger { color:var(--danger) }
.off { color:var(--muted) }
.off { background:var(--surface-hover) }
.fields { display:grid; gap:14px; min-width:0; border:0; padding:4px; margin:0; max-height:65vh; overflow:auto }
.fields label { display:grid; gap:6px; min-width:0 }
.pair { display:grid; grid-template-columns:1fr 1fr; gap:12px }
.grant { display:flex; flex-wrap:wrap; gap:8px 16px; padding:12px; background:var(--surface-subtle); border-radius:15px }
.grant button { width:100% }
.grant label { display:flex; align-items:center }
.grant input { accent-color:var(--green) }
.footer { justify-content:flex-end; margin-top:16px }
.destructive { background:var(--danger) }
.destructive:hover { background:#8f1c13; color:white }
textarea { resize:vertical; border-radius:12px }
@media(max-width:1080px) {
  .grid { grid-template-columns:1fr 1fr; background:var(--surface-subtle); border-radius:var(--radius-card); margin-top:10px }
  .head { display:none }
  .ops { grid-column:1/-1; border-top:1px solid var(--line); padding-top:10px }
  .sort::before { content:'排序 · ' }
}
@media(max-width:560px) {
  .finder,.finder input { width:100% }
  .toolbar { gap:9px; font-size:13px }
  .toolbar select,.primary { padding:8px 10px }
  .pair { grid-template-columns:1fr }
}
</style>
