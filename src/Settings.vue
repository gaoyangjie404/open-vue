<script setup lang="ts">
import { ref, computed } from 'vue'
import { ElDialog, ElMessage } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'

interface Setting { code: string; name: string; value: string; settingType: string; remark: string; revision: number }

const props = defineProps<{
  canEdit: boolean
  tenant: string
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
}>()
const emit = defineEmits(['changed'])

const items = ref<Setting[]>([])
const query = ref('')
const page = ref(1)
const busy = ref(false)
const error = ref('')
const warning = ref('')
const mode = ref<'新增'|'编辑'|'删除'>()
const empty = (): Setting => ({ code:'', name:'', value:'', settingType:'STRING', remark:'', revision:0 })
const form = ref(empty())

const filtered = computed(() => items.value.filter(s =>
  [s.code,s.name,s.value,s.remark].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const paged = computed(() => filtered.value.slice((page.value-1)*10, page.value*10))

async function reload() {
  busy.value = true; error.value = ''
  try { items.value = await props.request('system/settings') as Setting[]; page.value = 1 }
  catch (e) { error.value = e instanceof Error ? e.message : '加载失败' }
  finally { busy.value = false }
}
function open(action: NonNullable<typeof mode.value>, row?: Setting) {
  warning.value = ''
  form.value = row ? {...row} : {...empty()}
  mode.value = action
}
function close() { if (!busy.value) mode.value = undefined }

async function submit() {
  if (busy.value || !mode.value) return
  busy.value = true
  try {
    const s = form.value
    const path = 'system/settings/' + encodeURIComponent(s.code)
    if (mode.value === '删除') await props.request(path + '?revision=' + s.revision, undefined, false, 'DELETE')
    else if (mode.value === '新增') await props.request('system/settings', s)
    else await props.request(path, s, false, 'PUT')
    ElMessage.success(mode.value + '成功')
    mode.value = undefined; query.value = ''
    emit('changed'); await reload()
  } catch (e) { warning.value = e instanceof Error ? e.message : '操作失败' }
  finally { busy.value = false }
}

const typeNames: Record<string,string> = { STRING:'字符串', NUMBER:'数值', BOOLEAN:'布尔' }
</script>

<template>
  <section class="panel settings">
    <div class="toolbar">
      <label class="finder"><Search/><input type="search" v-model="query" placeholder="搜索参数编码或名称" @input="page=1"></label>
      <button :disabled="busy" @click="reload"><Refresh/>刷新</button>
      <button v-if="canEdit" class="primary" :disabled="busy" @click="open('新增')"><Plus/>新增参数</button>
    </div>
    <div class="summary"><b>参数配置 · {{ filtered.length }}</b><small>租户 · {{ tenant }}{{canEdit?' · 可编辑':' · 只读'}}</small></div>
    <p v-if="busy">正在加载…</p>
    <p v-else-if="error" role="alert">{{ error }} <button @click="reload">重试</button></p>
    <p v-else-if="!filtered.length">暂无参数配置</p>
    <template v-else>
      <div class="grid head"><span>编码 / 名称</span><span>值</span><span>类型</span><span>备注</span><span>操作</span></div>
      <div v-for="s in paged" :key="s.code" class="grid entry">
        <div><b>{{ s.name }}</b><small>{{ s.code }}</small></div>
        <span>{{ s.value }}</span>
        <span><span class="tag">{{typeNames[s.settingType]||s.settingType}}</span></span>
        <small>{{ s.remark || '—' }}</small>
        <div v-if="canEdit" class="ops">
          <button @click="open('编辑',s)">编辑</button>
          <button class="danger" @click="open('删除',s)">删除</button>
        </div>
      </div>
    </template>

    <ElDialog :model-value="!!mode" :title="mode" width="min(92vw,480px)" append-to-body align-center :close-on-click-modal="false" :show-close="!busy" @update:model-value="close">
      <form @submit.prevent="submit">
        <p v-if="mode==='删除'">确认删除参数「{{ form.name }}」？</p>
        <fieldset v-else class="fields" :disabled="busy">
          <div class="pair">
            <label>参数名称<input required maxlength="120" v-model.trim="form.name"></label>
            <label>参数编码<input required maxlength="60" v-model.trim="form.code" :disabled="mode!=='新增'" placeholder="如 site.title"></label>
          </div>
          <div class="pair">
            <label>参数值<input required maxlength="1000" v-model.trim="form.value"></label>
            <label>参数类型<select v-model="form.settingType"><option v-for="(title,id) in typeNames" :key="id" :value="id">{{title}}</option></select></label>
          </div>
          <label>备注<textarea v-model="form.remark" maxlength="300" rows="2"></textarea></label>
        </fieldset>
        <p v-if="warning" role="alert" class="danger">{{warning}}</p>
        <div class="footer">
          <button type="button" @click="close">取消</button>
          <button v-if="mode!=='删除'" type="submit" :disabled="busy" class="primary">确认保存</button>
          <button v-else type="submit" :disabled="busy" class="primary destructive">确认删除</button>
        </div>
      </form>
    </ElDialog>
  </section>
</template>

<style scoped>
.toolbar,.summary,.ops,.footer,.finder { display:flex; align-items:center; gap:12px; flex-wrap:wrap }
.finder,select,input:not([type=checkbox]),textarea,.primary { border:1px solid var(--border-strong); padding:9px 14px; background:var(--surface); border-radius:var(--radius-control); color:var(--ink); font:inherit; min-width:0 }
.finder { flex-wrap:nowrap }
.finder input { border:0; background:none; padding:0; width:170px }
.primary { color:white; background:var(--green) }
.summary { justify-content:space-between; border-top:1px solid var(--line); padding:16px 0 10px; margin-top:14px }
.grid { display:grid; grid-template-columns:1.3fr 1fr .6fr 1.2fr minmax(100px,1fr); padding:12px; gap:10px; align-items:center; border-bottom:1px solid var(--line) }
.head { background:var(--surface-subtle); border-radius:var(--radius-control) var(--radius-control) 0 0; font-size:13px; font-weight:600 }
.grid:not(.head):hover { background:var(--surface-subtle) }
.ops { display:flex; gap:8px }
.ops button { color:var(--green); font-size:13px; background:none; border:0; cursor:pointer }
.ops .danger { color:var(--danger) }
.tag { font-size:12px; padding:2px 8px; border-radius:10px; background:var(--surface-subtle); color:var(--muted) }
.fields { display:grid; gap:14px; border:0; padding:4px; margin:0; max-height:60vh; overflow:auto }
.fields label { display:grid; gap:6px; min-width:0 }
.pair { display:grid; grid-template-columns:1fr 1fr; gap:12px }
.footer { justify-content:flex-end; margin-top:16px }
.danger { color:var(--danger) }
.destructive { background:var(--danger) }
.destructive:hover { background:#8f1c13; color:white }
textarea { resize:vertical; border-radius:12px }
@media(max-width:768px) { .grid { grid-template-columns:1fr 1fr } .head { display:none } }
</style>
