<script setup lang="ts">
import { ref } from 'vue'
import { ElDialog, ElMessage } from 'element-plus'
import { Refresh, Edit } from '@element-plus/icons-vue'

type Detail = {
  id: string; name: string; userCount: number; enabledUserCount: number; adminCount: number
  managedTenantCount: number; canUpdate: boolean
}
const props = defineProps<{
  username: string
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
}>()
const emit = defineEmits(['changed'])
const detail = ref<Detail>()
const busy = ref(false)
const error = ref('')
const showEdit = ref(false)
const saving = ref(false)
const name = ref('')
const formError = ref('')

async function reload() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await props.request('system/tenants/current') as Detail
    if (!result?.id) throw new Error('租户信息响应异常')
    detail.value = result
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载租户信息失败'
  } finally { busy.value = false }
}

function openEdit() {
  if (!detail.value) return
  name.value = detail.value.name
  formError.value = ''
  showEdit.value = true
}

async function save() {
  if (saving.value || !detail.value) return
  const value = name.value.trim()
  if (!value || value.length > 80) { formError.value = '租户名称不能为空且不超过 80 字符'; return }
  saving.value = true
  formError.value = ''
  try {
    await props.request(`system/tenants/${encodeURIComponent(detail.value.id)}`, { tenantName: value }, false, 'PUT')
    showEdit.value = false
    ElMessage.success('租户名称已更新')
    await reload()
    emit('changed')
  } catch (e) {
    formError.value = e instanceof Error ? e.message : '保存失败'
  } finally { saving.value = false }
}

reload()
</script>

<template>
  <section class="panel current-tenant">
    <div class="between">
      <h2>当前租户</h2>
      <div class="actions">
        <button class="pill" :disabled="busy" @click="reload"><Refresh />刷新</button>
        <button v-if="detail?.canUpdate" class="pill" :disabled="busy" @click="openEdit"><Edit />修改名称</button>
      </div>
    </div>

    <p v-if="error" role="alert">{{ error }} <button @click="reload">重试</button></p>
    <p v-else-if="busy && !detail">正在加载租户信息…</p>
    <template v-else-if="detail">
      <div class="identity">
        <strong>{{ detail.name }}</strong>
        <span class="tag">租户代码 {{ detail.id }}</span>
      </div>
      <div class="stats">
        <div class="stat"><small>账号总数</small><strong>{{ detail.userCount }}</strong></div>
        <div class="stat"><small>启用账号</small><strong>{{ detail.enabledUserCount }}</strong></div>
        <div class="stat"><small>管理员</small><strong>{{ detail.adminCount }}</strong></div>
        <div class="stat"><small>我创建的租户</small><strong>{{ detail.managedTenantCount }}</strong></div>
      </div>
      <div class="links">
        <a href="#/users">查看用户目录</a>
        <a href="#/tenants">管理租户列表</a>
      </div>
      <p class="hint">当前登录账号 {{ username }}。租户代码创建后不可修改，名称可以随时调整。</p>
    </template>

    <ElDialog v-model="showEdit" title="修改租户名称" width="min(92vw, 460px)" append-to-body :close-on-click-modal="false">
      <label class="field">租户名称
        <input v-model.trim="name" maxlength="80" :disabled="saving" @keydown.enter.prevent="save" />
      </label>
      <p v-if="formError" role="alert" class="danger">{{ formError }}</p>
      <template #footer>
        <button class="pill" :disabled="saving" @click="showEdit = false">取消</button>
        <button class="pill" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存' }}</button>
      </template>
    </ElDialog>
  </section>
</template>

<style scoped>
.actions { display: flex; gap: 8px; flex-wrap: wrap; }
.identity { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 4px 0 18px; }
.identity strong { font-size: 20px; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 18px; }
.stat { display: grid; gap: 6px; padding: 14px 16px; border: 1px solid var(--line); border-radius: var(--radius-card); background: var(--surface); }
.stat strong { font-size: 22px; }
.links { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 12px; }
.hint { margin: 0; color: var(--muted); }
.field { display: grid; gap: 6px; }
</style>
