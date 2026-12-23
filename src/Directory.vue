<script setup lang="ts">
import { onUnmounted, ref, computed } from 'vue'
import { ElTable, ElTableColumn } from 'element-plus'
import { ArrowRight, User, Lock, UserFilled } from '@element-plus/icons-vue'

const props = defineProps<{ users: { id: string; username: string; role: string }[] }>()
const narrow = window.matchMedia('(max-width: 720px)')
const mobile = ref(narrow.matches)
function updateLayout() { mobile.value = narrow.matches }
narrow.addEventListener('change', updateLayout)
onUnmounted(() => narrow.removeEventListener('change', updateLayout))

const admins = computed(() => props.users.filter(u => u.role === 'ADMIN').length)
const members = computed(() => props.users.length - admins.value)
const adminRatio = computed(() => props.users.length ? Math.round(admins.value / props.users.length * 100) : 0)
</script>

<template>
  <section class="panel directory">
    <div class="between">
      <h2>用户概览</h2><a href="#/users">查看全部 <ArrowRight /></a>
    </div>

    <div class="stat-strip">
      <div class="stat-chip"><User /><div><strong>{{ props.users.length }}</strong><small>总用户</small></div></div>
      <div class="stat-chip"><Lock /><div><strong>{{ admins }}</strong><small>管理员</small></div></div>
      <div class="stat-chip"><UserFilled /><div><strong>{{ members }}</strong><small>普通成员</small></div></div>
      <div class="stat-chip ratio"><div class="ring-mini" :style="{ '--r': adminRatio + '%' }"><span>{{ adminRatio }}%</span></div><small>管理员占比</small></div>
    </div>

    <ElTable :data="props.users.slice(0,5)" empty-text="暂无匹配的用户">
      <ElTableColumn label="用户名" min-width="135">
        <template #default="{ row }">
          <span class="avatar">{{ row.username[0].toUpperCase() }}</span>{{ row.username }}
          <small v-if="mobile" class="mobile-id">{{ row.id }}</small>
        </template>
      </ElTableColumn>
      <ElTableColumn v-if="!mobile" prop="id" label="用户 ID" min-width="200" />
      <ElTableColumn label="角色" :width="mobile ? 94 : 130">
        <template #default="{ row }"><span class="tag" :class="{ admin: row.role === 'ADMIN' }">{{ row.role }}</span></template>
      </ElTableColumn>
    </ElTable>
  </section>
</template>

<style scoped>
.stat-strip { display:flex; gap:12px; margin:16px 0; flex-wrap:wrap }
.stat-chip { display:flex; align-items:center; gap:10px; padding:10px 16px; border-radius:12px; background:var(--surface); border:1px solid var(--line); flex:1; min-width:120px }
.stat-chip svg { width:20px; height:20px; color:var(--green); flex-shrink:0 }
.stat-chip strong { font-size:20px; display:block; line-height:1.2 }
.stat-chip small { color:var(--muted); font-size:12px }
.stat-chip.ratio { justify-content:center; flex-direction:column; gap:6px; padding:10px }
.ring-mini { width:48px; height:48px; border-radius:50%; background:conic-gradient(var(--green) var(--r),var(--line) 0); display:grid; place-items:center }
.ring-mini span { width:36px; height:36px; border-radius:50%; background:var(--surface); display:grid; place-items:center; font-size:11px; font-weight:700; color:var(--ink) }
.tag.admin { color:var(--success); background:var(--success-soft) }

@media(max-width:600px) {
  .stat-strip { gap:8px }
  .stat-chip { padding:8px 12px; min-width:0 }
  .stat-chip strong { font-size:17px }
}
</style>
