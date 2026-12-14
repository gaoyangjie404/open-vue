<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { ElInput, ElPagination, ElTable, ElTableColumn } from 'element-plus'
import { Search, ArrowRight } from '@element-plus/icons-vue'

const props = defineProps<{ users: { id: string; username: string; role: string }[]; preview: boolean }>()
const query = ref('')
const role = ref('')
const page = ref(1)
const narrow = window.matchMedia('(max-width: 720px)')
const mobile = ref(narrow.matches)
function updateLayout() { mobile.value = narrow.matches }
narrow.addEventListener('change', updateLayout)
onUnmounted(() => narrow.removeEventListener('change', updateLayout))
const roles = computed(() => [...new Set(props.users.map(user => user.role))])
const filtered = computed(() => props.users.filter(user =>
  (!role.value || user.role === role.value) &&
  [user.username, user.id].some(field => field.toLowerCase().includes(query.value.trim().toLowerCase()))
))
watch([query, role, () => props.users], () => {
  page.value = 1
  if (!roles.value.includes(role.value)) role.value = ''
})
const rows = computed(() => props.preview ? props.users.slice(0, 5)
  : filtered.value.slice((page.value - 1) * 10, page.value * 10))
</script>

<template>
  <section class="panel directory">
    <div v-if="preview" class="between">
      <h2>用户概览</h2><a href="#/users">查看全部 <ArrowRight /></a>
    </div>
    <div v-else class="filters">
      <ElInput v-model="query" placeholder="搜索用户名或用户 ID" clearable :prefix-icon="Search" />
      <select v-model="role" aria-label="筛选角色">
        <option value="">全部角色</option>
        <option v-for="item in roles" :key="item">{{ item }}</option>
      </select>
      <button @click="query = ''; role = ''">重置</button>
      <small>共 {{ filtered.length }} 人 · 只读</small>
    </div>
    <ElTable :data="rows" empty-text="暂无匹配的用户">
      <ElTableColumn label="用户名" min-width="135">
        <template #default="{ row }">
          <span class="avatar">{{ row.username[0].toUpperCase() }}</span>{{ row.username }}
          <small v-if="mobile" class="mobile-id">{{ row.id }}</small>
        </template>
      </ElTableColumn>
      <ElTableColumn v-if="!mobile" prop="id" label="用户 ID" min-width="200" />
      <ElTableColumn label="角色" :width="mobile ? 94 : 130">
        <template #default="{ row }"><span class="tag">{{ row.role }}</span></template>
      </ElTableColumn>
    </ElTable>
    <ElPagination v-if="!preview && filtered.length > 10" v-model:current-page="page"
      :page-size="10" :total="filtered.length" layout="prev, pager, next" />
  </section>
</template>
