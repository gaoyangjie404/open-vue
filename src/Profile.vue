<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElButton, ElCard, ElForm, ElFormItem, ElInput, ElMessage, ElTooltip } from 'element-plus'
import { User, Lock, CopyDocument, Timer, Monitor, Cpu, OfficeBuilding, Briefcase, Refresh, SwitchButton } from '@element-plus/icons-vue'

type Me = {
  id: string; username: string; nickname: string; tenant: string
  role: string; department: string; job: string; lastLoginAt: number
  loginIp: string; loginDevice: string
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

const copied = ref(false)

const avatarLetter = computed(() => (me.value?.username || props.username || '?')[0].toUpperCase())

function formatDate(value: number | string) {
  if (!value) return '—'
  const d = new Date(typeof value === 'number' ? value : value)
  if (isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', { hour12: false })
}

function relativeTime(value: number | string) {
  if (!value) return '—'
  const ts = typeof value === 'number' ? value : new Date(value).getTime()
  if (isNaN(ts)) return String(value)
  const diff = Date.now() - ts
  if (diff < 0) return '刚刚'
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return `${mins} 分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} 天前`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months} 个月前`
  return `${Math.floor(months / 12)} 年前`
}

const passwordStrength = computed(() => {
  const pwd = passwordForm.value.newPassword
  if (!pwd) return { score: 0, label: '', color: '' }
  let score = 0
  if (pwd.length >= 12) score++
  if (pwd.length >= 20) score++
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) score++
  if (/\d/.test(pwd)) score++
  if (/[^a-zA-Z0-9]/.test(pwd)) score++
  const labels = ['', '弱', '弱', '中', '强', '极强']
  const colors = ['', '#f56c6c', '#f56c6c', '#e6a23c', '#67c23a', '#67c23a']
  return { score, label: labels[score], color: colors[score] }
})

async function copyId() {
  if (!me.value) return
  try {
    await navigator.clipboard.writeText(me.value.id)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
    ElMessage.success('用户 ID 已复制')
  } catch {
    ElMessage.error('复制失败')
  }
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
      <h2>当前会话</h2>
      <div class="actions">
        <button class="pill" :disabled="busy" @click="reload"><Refresh />刷新</button>
        <button class="pill danger" :disabled="busy" @click="emit('logout')"><SwitchButton />退出登录</button>
      </div>
    </div>

    <p v-if="error" role="alert">{{ error }} <button @click="reload">重试</button></p>
    <p v-else-if="busy && !me">正在加载个人资料…</p>

    <template v-else-if="me">
      <div class="profile-layout">
        <!-- 左栏：基本信息 -->
        <div class="left-col">
          <ElCard class="info-card" shadow="never">
            <div class="user-header">
              <div class="avatar">{{ avatarLetter }}</div>
              <div class="user-meta">
                <strong>{{ me.nickname || me.username }}</strong>
                <small>@{{ me.username }}</small>
              </div>
            </div>
            <div class="info-list">
              <div class="info-row">
                <span class="info-icon"><User /></span>
                <div class="info-body">
                  <small>用户 ID</small>
                  <div class="info-value">
                    <strong>{{ me.id }}</strong>
                    <ElTooltip content="复制" placement="top">
                      <button class="copy-btn" @click="copyId"><CopyDocument /></button>
                    </ElTooltip>
                    <span v-if="copied" class="copied-tip">已复制</span>
                  </div>
                </div>
              </div>
              <div class="info-row">
                <span class="info-icon"><OfficeBuilding /></span>
                <div class="info-body">
                  <small>租户</small>
                  <strong>{{ me.tenant }}</strong>
                </div>
              </div>
              <div class="info-row">
                <span class="info-icon"><Lock /></span>
                <div class="info-body">
                  <small>角色</small>
                  <strong>{{ me.role }}</strong>
                </div>
              </div>
              <div class="info-row">
                <span class="info-icon"><OfficeBuilding /></span>
                <div class="info-body">
                  <small>部门</small>
                  <strong>{{ me.department || '未分配' }}</strong>
                </div>
              </div>
              <div class="info-row">
                <span class="info-icon"><Briefcase /></span>
                <div class="info-body">
                  <small>岗位</small>
                  <strong>{{ me.job || '未分配' }}</strong>
                </div>
              </div>
            </div>
          </ElCard>

          <!-- 会话状态卡片 -->
          <ElCard class="session-card" shadow="never">
            <template #header><b>会话状态</b></template>
            <div class="info-list">
              <div class="info-row">
                <span class="info-icon"><Timer /></span>
                <div class="info-body">
                  <small>最近登录</small>
                  <strong>{{ relativeTime(me.lastLoginAt) }}</strong>
                  <small class="muted-time">{{ formatDate(me.lastLoginAt) }}</small>
                </div>
              </div>
              <div class="info-row">
                <span class="info-icon"><Monitor /></span>
                <div class="info-body">
                  <small>登录 IP</small>
                  <strong>{{ me.loginIp || '—' }}</strong>
                </div>
              </div>
              <div class="info-row">
                <span class="info-icon"><Cpu /></span>
                <div class="info-body">
                  <small>登录设备</small>
                  <strong class="device-text">{{ me.loginDevice || '—' }}</strong>
                </div>
              </div>
            </div>
          </ElCard>
        </div>

        <!-- 右栏：表单 -->
        <div class="right-col">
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
                <div v-if="passwordForm.newPassword" class="strength-bar">
                  <div class="strength-track">
                    <div class="strength-fill" :style="{ width: (passwordStrength.score / 5 * 100) + '%', background: passwordStrength.color }"></div>
                  </div>
                  <span class="strength-label" :style="{ color: passwordStrength.color }">{{ passwordStrength.label }}</span>
                </div>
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
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.between { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
.between h2 { margin: 0; font-size: 20px; display: flex; align-items: center; gap: 8px; }
.actions { display: flex; gap: 10px; align-items: center; }
.actions .pill { display: inline-flex; align-items: center; gap: 4px; }
.actions .pill.danger { color: var(--danger); background: var(--danger-soft); border-color: var(--danger-soft); }
.actions .pill.danger:hover { color: var(--danger); border-color: var(--danger); }

.profile-layout { display: grid; grid-template-columns: 340px 1fr; gap: 16px; align-items: start; }
.left-col { display: flex; flex-direction: column; gap: 16px; }
.right-col { display: flex; flex-direction: column; gap: 16px; }

.user-header { display: flex; align-items: center; gap: 16px; margin-bottom: 20px; }
.avatar { width: 64px; height: 64px; border-radius: 50%; background: linear-gradient(135deg, #409eff, #67c23a); display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700; color: #fff; flex-shrink: 0; }
.user-meta { display: flex; flex-direction: column; gap: 4px; }
.user-meta strong { font-size: 18px; }
.user-meta small { color: var(--muted); font-size: 13px; }

.info-list { display: flex; flex-direction: column; gap: 0; }
.info-row { display: flex; align-items: flex-start; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--border-light, #f0f0f0); }
.info-row:last-child { border-bottom: none; }
.info-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--bg-soft, #f5f7fa); display: flex; align-items: center; justify-content: center; color: var(--muted); flex-shrink: 0; font-size: 16px; }
.info-body { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.info-body small { color: var(--muted); font-size: 12px; }
.info-body strong { font-size: 14px; word-break: break-all; }
.info-value { display: flex; align-items: center; gap: 8px; }
.copy-btn { border: none; background: none; cursor: pointer; color: var(--muted); padding: 2px; display: flex; align-items: center; }
.copy-btn:hover { color: var(--accent, #409eff); }
.copied-tip { font-size: 12px; color: var(--accent, #409eff); }
.muted-time { font-size: 11px; color: var(--muted); }
.device-text { font-size: 12px; word-break: break-all; }

.strength-bar { display: flex; align-items: center; gap: 8px; margin-top: 8px; width: 100%; }
.strength-track { flex: 1; height: 6px; border-radius: 3px; background: var(--border-light, #f0f0f0); overflow: hidden; }
.strength-fill { height: 100%; border-radius: 3px; transition: width 0.3s, background 0.3s; }
.strength-label { font-size: 12px; font-weight: 600; white-space: nowrap; }

.danger { color: var(--danger); font-size: 13px; margin: 0 0 12px; }

@media (max-width: 768px) {
  .profile-layout { grid-template-columns: 1fr; }
}
</style>
