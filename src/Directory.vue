<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { ElTable, ElTableColumn } from 'element-plus'
import { ArrowRight } from '@element-plus/icons-vue'

defineProps<{ users: { id: string; username: string; role: string }[] }>()
const narrow = window.matchMedia('(max-width: 720px)')
const mobile = ref(narrow.matches)
function updateLayout() { mobile.value = narrow.matches }
narrow.addEventListener('change', updateLayout)
onUnmounted(() => narrow.removeEventListener('change', updateLayout))
</script>

<template>
  <section class="panel directory">
    <div class="between">
      <h2>用户概览</h2><a href="#/users">查看全部 <ArrowRight /></a>
    </div>
    <ElTable :data="users.slice(0,5)" empty-text="暂无匹配的用户">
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

  </section>
</template>

