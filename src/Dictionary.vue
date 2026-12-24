<script setup lang="ts">
import { ref, computed } from 'vue'
import { ElDialog, ElMessage } from 'element-plus'
import { Plus, Refresh, Search } from '@element-plus/icons-vue'

interface TypeItem { code: string; name: string; sortOrder: number; enabled: boolean; remark: string; revision: number; itemCount: number }
interface DictItem { typeCode: string; code: string; label: string; value: string; sortOrder: number; enabled: boolean; remark: string }

const props = defineProps<{
  canEdit: boolean
  tenant: string
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
}>()
const emit = defineEmits(['changed'])

const types = ref<TypeItem[]>([])
const items = ref<DictItem[]>([])
const activeType = ref('')
const query = ref('')
const page = ref(1)
const busy = ref(false)
const error = ref('')
const warning = ref('')
const mode = ref<'新增类型'|'编辑类型'|'删除类型'|'新增项'|'编辑项'|'删除项'>()
const isItem = computed(() => mode.value?.includes('项'))
const emptyType = (): TypeItem => ({ code:'', name:'', sortOrder:100, enabled:true, remark:'', revision:0, itemCount:0 })
const emptyItem = (): DictItem => ({ typeCode:activeType.value, code:'', label:'', value:'', sortOrder:100, enabled:true, remark:'' })
const form = ref<TypeItem | DictItem>(emptyType())

const filteredTypes = computed(() => types.value.filter(t =>
  [t.code,t.name,t.remark].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const filteredItems = computed(() => items.value.filter(i =>
  [i.code,i.label,i.value,i.remark].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const pagedTypes = computed(() => filteredTypes.value.slice((page.value-1)*10, page.value*10))

async function reloadTypes() {
  busy.value = true; error.value = ''
  try { types.value = await props.request('system/dict/types') as TypeItem[]; page.value = 1 }
  catch (e) { error.value = e instanceof Error ? e.message : '加载失败' }
  finally { busy.value = false }
}
async function loadItems(code: string) {
  if (!code) return
  try { items.value = await props.request('system/dict/items?typeCode=' + encodeURIComponent(code)) as DictItem[] }
  catch { items.value = [] }
}
function selectType(code: string) { activeType.value = code; query.value = ''; loadItems(code) }

function open(action: NonNullable<typeof mode.value>, row?: TypeItem | DictItem) {
  warning.value = ''
  if (isItem.value) {
    const it = row as DictItem
    form.value = row ? {...it} : {...emptyItem()}
  } else {
    const t = row as TypeItem
    form.value = row ? {...t} : {...emptyType()}
  }
  mode.value = action
}
function close() { if (!busy.value) mode.value = undefined }

async function submit() {
  if (busy.value || !mode.value) return
  busy.value = true
  try {
    if (isItem.value) {
      const it = form.value as DictItem
      const base = 'system/dict/items?typeCode=' + encodeURIComponent(it.typeCode)
      if (mode.value === '删除项') await props.request(base + '/' + encodeURIComponent(it.code), undefined, false, 'DELETE')
      else if (mode.value === '新增项') await props.request(base, it)
      else await props.request(base + '/' + encodeURIComponent(it.code), it, false, 'PUT')
    } else {
      const t = form.value as TypeItem
      const path = 'system/dict/types/' + encodeURIComponent(t.code)
      if (mode.value === '删除类型') await props.request(path + '?revision=' + t.revision, undefined, false, 'DELETE')
      else if (mode.value === '新增类型') await props.request('system/dict/types', t)
      else await props.request(path, t, false, 'PUT')
    }
    ElMessage.success(isItem.value ? '字典项' + mode.value.replace('新增','').replace('编辑','') + '成功' : '字典类型' + mode.value.replace('新增','').replace('编辑','') + '成功')
    mode.value = undefined; query.value = ''
    emit('changed'); await reloadTypes()
    if (activeType.value) await loadItems(activeType.value)
  } catch (e) { warning.value = e instanceof Error ? e.message : '操作失败' }
  finally { busy.value = false }
}

reloadTypes()
</script>

<template>
  <section class="panel dict">
    <div class="split">
      <div class="left">
        <div class="toolbar">
          <label class="finder"><Search/><input type="search" v-model="query" placeholder="搜索字典类型" @input="page=1"></label>
          <button :disabled="busy" @click="reloadTypes"><Refresh/>刷新</button>
          <button v-if="canEdit" class="primary" :disabled="busy" @click="open('新增类型')"><Plus/>新增类型</button>
        </div>
        <div class="summary"><b>字典类型 · {{ filteredTypes.length }}</b><small>租户 · {{ tenant }}{{canEdit?' · 可编辑':' · 只读'}}</small></div>
        <p v-if="busy">正在加载…</p>
        <p v-else-if="error" role="alert">{{ error }} <button @click="reloadTypes">重试</button></p>
        <p v-else-if="!filteredTypes.length">暂无字典类型</p>
        <template v-else>
          <div v-for="t in pagedTypes" :key="t.code" class="type-row" :class="{ active: t.code === activeType }" @click="selectType(t.code)">
            <div><b>{{ t.name }}</b><small>{{ t.code }} · {{ t.itemCount }} 项 · {{ t.enabled ? '启用' : '停用' }}</small></div>
            <div v-if="canEdit" class="ops">
              <button @click.stop="open('编辑类型',t)">编辑</button>
              <button v-if="!t.itemCount" class="danger" @click.stop="open('删除类型',t)">删除</button>
            </div>
          </div>
        </template>
      </div>
      <div class="right" v-if="activeType">
        <div class="toolbar">
          <label class="finder"><Search/><input type="search" v-model="query" placeholder="搜索字典项" @input="page=1"></label>
          <button v-if="canEdit" class="primary" :disabled="busy" @click="open('新增项')"><Plus/>新增项</button>
        </div>
        <div class="summary"><b>字典项 · {{ filteredItems.length }}</b><small>类型 · {{ activeType }}</small></div>
        <p v-if="!filteredItems.length">暂无字典项</p>
        <template v-else>
          <div class="grid head"><span>标签 / 编码</span><span>值</span><span>排序</span><span>状态</span><span>操作</span></div>
          <div v-for="i in filteredItems" :key="i.code" class="grid entry">
            <div><b>{{ i.label }}</b><small>{{ i.code }}</small></div>
            <span>{{ i.value }}</span>
            <span class="sort">{{ i.sortOrder }}</span>
            <div><span class="tag" :class="{off:!i.enabled}">{{i.enabled?'启用':'停用'}}</span></div>
            <div v-if="canEdit" class="ops">
              <button @click="open('编辑项',i)">编辑</button>
              <button class="danger" @click="open('删除项',i)">删除</button>
            </div>
          </div>
        </template>
      </div>
      <div v-else class="right empty"><p>← 选择左侧字典类型查看字典项</p></div>
    </div>

    <ElDialog :model-value="!!mode" :title="mode" width="min(92vw,480px)" append-to-body align-center :close-on-click-modal="false" :show-close="!busy" @update:model-value="close">
      <form @submit.prevent="submit">
        <p v-if="mode?.includes('删除')">确认删除{{ isItem ? '字典项' : '字典类型' }}「{{ (form as any).label || (form as any).name }}」？</p>
        <fieldset v-else class="fields" :disabled="busy">
          <template v-if="!isItem">
            <div class="pair">
              <label>类型名称<input required maxlength="60" v-model.trim="(form as TypeItem).name"></label>
              <label>类型编码<input required maxlength="24" v-model.trim="(form as TypeItem).code" :disabled="mode!=='新增类型'" placeholder="小写字母开头"></label>
            </div>
            <div class="pair">
              <label>排序<input type="number" v-model.number="(form as TypeItem).sortOrder" min="0" max="9999" required></label>
              <label>状态<select v-model="(form as TypeItem).enabled"><option :value="true">启用</option><option :value="false">停用</option></select></label>
            </div>
            <label>备注<textarea v-model="(form as TypeItem).remark" maxlength="300" rows="2"></textarea></label>
          </template>
          <template v-else>
            <div class="pair">
              <label>标签<input required maxlength="60" v-model.trim="(form as DictItem).label"></label>
              <label>编码<input required maxlength="24" v-model.trim="(form as DictItem).code" :disabled="mode!=='新增项'" placeholder="小写字母开头"></label>
            </div>
            <div class="pair">
              <label>值<input required maxlength="200" v-model.trim="(form as DictItem).value"></label>
              <label>排序<input type="number" v-model.number="(form as DictItem).sortOrder" min="0" max="9999" required></label>
            </div>
            <div class="pair">
              <label>状态<select v-model="(form as DictItem).enabled"><option :value="true">启用</option><option :value="false">停用</option></select></label>
            </div>
            <label>备注<textarea v-model="(form as DictItem).remark" maxlength="300" rows="2"></textarea></label>
          </template>
        </fieldset>
        <p v-if="warning" role="alert" class="danger">{{warning}}</p>
        <div class="footer">
          <button type="button" @click="close">取消</button>
          <button v-if="!mode?.includes('删除')" type="submit" :disabled="busy" class="primary">确认保存</button>
          <button v-else type="submit" :disabled="busy" class="primary destructive">确认删除</button>
        </div>
      </form>
    </ElDialog>
  </section>
</template>

<style scoped>
.split { display:grid; grid-template-columns: 280px 1fr; gap:20px; align-items:start }
.left,.right { min-width:0 }
.toolbar,.summary,.ops,.footer,.finder { display:flex; align-items:center; gap:12px; flex-wrap:wrap }
.finder,select,input:not([type=checkbox]),textarea,.primary { border:1px solid var(--border-strong); padding:9px 14px; background:var(--surface); border-radius:var(--radius-control); color:var(--ink); font:inherit; min-width:0 }
.finder { flex-wrap:nowrap }
.finder input { border:0; background:none; padding:0; width:150px }
.primary { color:white; background:var(--green) }
.summary { justify-content:space-between; border-top:1px solid var(--line); padding:16px 0 10px; margin-top:14px }
.type-row { display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border-radius:var(--radius-control); cursor:pointer; border:1px solid transparent }
.type-row:hover { background:var(--surface-subtle) }
.type-row.active { background:var(--surface-subtle); border-color:var(--border-strong) }
.type-row b { font-size:14px }
.type-row small { display:block; font-size:12px; color:var(--muted) }
.ops { display:flex; gap:8px }
.ops button { color:var(--green); font-size:13px; background:none; border:0; cursor:pointer }
.ops .danger { color:var(--danger) }
.grid { display:grid; grid-template-columns:1.2fr 1fr .5fr .5fr minmax(120px,1fr); padding:12px; gap:10px; align-items:center; border-bottom:1px solid var(--line) }
.head { background:var(--surface-subtle); border-radius:var(--radius-control) var(--radius-control) 0 0; font-size:13px; font-weight:600 }
.grid:not(.head):hover { background:var(--surface-subtle) }
.sort { color:var(--muted) }
.tag { font-size:12px; padding:2px 8px; border-radius:10px; background:var(--green); color:white }
.tag.off { background:var(--surface-hover); color:var(--muted) }
.fields { display:grid; gap:14px; border:0; padding:4px; margin:0; max-height:60vh; overflow:auto }
.fields label { display:grid; gap:6px; min-width:0 }
.pair { display:grid; grid-template-columns:1fr 1fr; gap:12px }
.footer { justify-content:flex-end; margin-top:16px }
.danger { color:var(--danger) }
.destructive { background:var(--danger) }
.destructive:hover { background:#8f1c13; color:white }
textarea { resize:vertical; border-radius:12px }
.empty { display:flex; align-items:center; justify-content:center; min-height:200px; color:var(--muted) }
@media(max-width:768px) { .split { grid-template-columns:1fr } .grid { grid-template-columns:1fr 1fr } .head { display:none } }
</style>
