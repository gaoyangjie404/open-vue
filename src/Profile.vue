<script setup lang="ts">
import { ref } from 'vue'
import { ElButton, ElCard, ElForm, ElFormItem, ElInput, ElMessage } from 'element-plus'

type Me = {
  id: string; username: string; nickname: string; tenant: string
  role: string; department: string; job: string; lastLoginAt: string
}

const props = defineProps<{
  username: string
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
}>()
const emit = defineEmits(['changed', 'logout'])

const me = ref<Me>()
const busy = ref(false)
const error = ref('')

const nicknameForm = ref({ nickname: '' })
const nicknameBusy = ref(false)
const nicknameError = ref('')

const passwordForm = ref({ oldPassword: '', newPassword: '', confirmPassword: '' })
const passwordBusy = ref(false)
const passwordError = ref('')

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
    const result = await props.request('auth/me') as Me
    if (!result?.id || !result?.username) throw new Error('个人资料响应异常')
    me.value = result
    nicknameForm.value.nickname = result.nickname || ''
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载个人资料失败'
  } finally { busy.value = false }
}

async function saveNickname() {
  if (nicknameBusy.value || !me.value) return
  const value = nicknameForm.value.nickname.trim()
  if (!value) { nicknameError.value = '昵称不能为空'; return }
  if (value.length > 60) { nicknameError.value = '昵称不超过 60 字符'; return }
  nicknameBusy.value = true
  nicknameError.value = ''
  try {
    const updated = await props.request('auth/profile', { nickname: value }, false, 'PUT') as Me
    if (!updated?.id) throw new Error('昵称更新响应异常')
    me.value = updated
    ElMessage.success('昵称已更新')
    emit('changed')
  } catch (e) {
    nicknameError.value = e instanceof Error ? e.message : '昵称更新失败'
  } finally { nicknameBusy.value = false }
}

async function changePassword() {
  if (passwordBusy.value || !me.value) return
  const { oldPassword, newPassword, confirmPassword } = passwordForm.value
  if (!oldPassword) { passwordError.value = '请输入原密码'; return }
  if (!newPassword) { passwordError.value = '请输入新密码'; return }
  if (newPassword.length < 12) { passwordError.value = '新密码至少 12 个字符'; return }
  if (newPassword.length > 72) { passwordError.value = '新密码不超过 72 字符'; return }
  if (newPassword !== confirmPassword) { passwordError.value = '两次输入的新密码不一致'; return }
  if (newPassword === oldPassword) { passwordError.value = '新密码不能与原密码相同'; return }
  passwordBusy.value = true
  passwordError.value = ''
  try {
    await props.request('auth/password', { oldPassword, newPassword }, false, 'PUT')
    ElMessage.success('密码已修改，会话已刷新')
    passwordForm.value = { oldPassword: '', newPassword: '', confirmPassword: '' }
    emit('changed')
  } catch (e) {
    passwordError.value = e instanceof Error ? e.message : '密码修改失败'
  } finally { passwordBusy.value = false }
}

reload()
</script>

<template>
  <section class="panel profile">
    <div class="between">
      <h2>个人中心</h2>
      <div class="actions">
        <button class="pill" :disabled="busy" @click="reload">刷新</button>
        <button class="pill danger" :disabled="busy" @click="emit('logout')">退出登录</button>
      </div>
    </div>

    <p v-if="error" role="alert">{{ error }} <button @click="reload">重试</button></p>
    <p v-else-if="busy && !me">正在加载个人资料…</p>

    <template v-else-if="me">
      <ElCard class="info-card" shadow="never">
        <template #header><b>基本信息</b></template>
        <div class="info-grid">
          <div class="info-item"><small>用户 ID</small><strong>{{ me.id }}</strong></div>
          <div class="info-item"><small>用户名</small><strong>{{ me.username }}</strong></div>
          <div class="info-item"><small>租户</small><strong>{{ me.tenant }}</strong></div>
          <div class="info-item"><small>角色</small><strong>{{ me.role }}</strong></div>
          <div class="info-item"><small>部门</small><strong>{{ me.department || '未分配' }}</strong></div>
          <div class="info-item"><small>岗位</small><strong>{{ me.job || '未分配' }}</strong></div>
          <div class="info-item"><small>最近登录</small><strong>{{ formatDate(me.lastLoginAt) }}</strong></div>
        </div>
      </ElCard>

      <ElCard class="form-card" shadow="never">
        <template #header><b>修改昵称</b></template>
        <ElForm label-width="80px" @submit.prevent="saveNickname">
          <ElFormItem label="昵称">
            <ElInput v-model="nicknameForm.nickname" maxlength="60" placeholder="请输入新昵称" :disabled="nicknameBusy" />
          </ElFormItem>
          <p v-if="nicknameError" role="alert" class="danger">{{ nicknameError }}</p>
          <ElFormItem>
            <ElButton type="primary" :loading="nicknameBusy" @click="saveNickname">保存昵称</ElButton>
          </ElFormItem>
        </ElForm>
      </ElCard>

      <ElCard class="form-card" shadow="never">
        <template #header><b>修改密码</b></template>
        <ElForm label-width="100px" @submit.prevent="changePassword">
          <ElFormItem label="原密码">
            <ElInput v-model="passwordForm.oldPassword" type="password" show-password autocomplete="current-password" placeholder="请输入原密码" :disabled="passwordBusy" />
          </ElFormItem>
          <ElFormItem label="新密码">
            <ElInput v-model="passwordForm.newPassword" type="password" show-password autocomplete="new-password" placeholder="至少 12 个字符，不超过 72 字符" :disabled="passwordBusy" />
          </ElFormItem>
          <ElFormItem label="确认新密码">
            <ElInput v-model="passwordForm.confirmPassword" type="password" show-password autocomplete="new-password" placeholder="再次输入新密码" :disabled="passwordBusy" />
          </ElFormItem>
          <p v-if="passwordError" role="alert" class="danger">{{ passwordError }}</p>
          <ElFormItem>
            <ElButton type="primary" :loading="passwordBusy" @click="changePassword">修改密码</ElButton>
          </ElFormItem>
        </ElForm>
      </ElCard>
    </template>
  </section>
</template>

<style scoped>
.between { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.between h2 { margin: 0; font-size: 20px; }
.actions { display: flex; gap: 10px; }
.actions .pill.danger { color: var(--danger); background: var(--danger-soft); border-color: var(--danger-soft); }
.actions .pill.danger:hover { color: var(--danger); border-color: var(--danger); }
.info-card { margin-bottom: 16px; }
.info-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px 24px; }
.info-item { display: grid; gap: 4px; }
.info-item small { color: var(--muted); font-size: 12px; }
.info-item strong { font-size: 15px; }
.form-card { margin-bottom: 16px; }
.danger { color: var(--danger); font-size: 13px; margin: 0 0 12px; }
@media (max-width: 600px) {
  .info-grid { grid-template-columns: 1fr; }
}
</style>
