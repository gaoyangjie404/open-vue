<script setup lang="ts">
import { ref, computed } from 'vue'
import { endpoints } from './navigation'

type Endpoint = [string, string, string, string]
const eps = endpoints as Endpoint[]

const groups = [
  { name: '认证', tag: 'Auth', filter: (e: Endpoint) => e[1].startsWith('/api/auth') },
  { name: '用户管理', tag: 'Users', filter: (e: Endpoint) => e[1].includes('/users') },
  { name: '组织与权限', tag: 'Org', filter: (e: Endpoint) => e[1].includes('/organization') || e[1].includes('/access') },
  { name: '租户管理', tag: 'Tenant', filter: (e: Endpoint) => e[1].includes('/tenants') },
  { name: '日志审计', tag: 'Audit', filter: (e: Endpoint) => e[1].includes('/audit') },
  { name: '监控', tag: 'Monitor', filter: (e: Endpoint) => e[1].includes('/monitor') },
  { name: 'AI 客服', tag: 'AI', filter: (e: Endpoint) => e[1].startsWith('/api/ai') },
  { name: '站内通知', tag: 'Notice', filter: (e: Endpoint) => e[1].includes('/notices') },
]

const expanded = ref<Record<string, boolean>>({})
const search = ref('')

const filteredGroups = computed(() => {
  const term = search.value.trim().toLowerCase()
  return groups
    .map(g => ({
      ...g,
      items: eps.filter(g.filter).filter(e =>
        !term || e[1].toLowerCase().includes(term) || e[0].toLowerCase().includes(term) || e[2].toLowerCase().includes(term)
      ),
    })).filter(g => g.items.length > 0)
})

function toggle(key: string) {
  expanded.value[key] = !expanded.value[key]
}
</script>

<template>
  <div class="swagger-page">
    <div class="swagger-toolbar">
      <input v-model="search" type="search" placeholder="搜索接口路径、方法或描述…" class="swagger-search" />
    </div>
    <div class="swagger-body">
      <div v-for="g in filteredGroups" :key="g.name" class="swagger-group">
        <button class="swagger-group-header" @click="toggle(g.name)">
          <span class="swagger-tag">{{ g.tag }}</span>
          <span class="swagger-group-name">{{ g.name }}</span>
          <span class="swagger-count">{{ g.items.length }}</span>
          <span class="swagger-arrow" :class="{ open: expanded[g.name] }">▸</span>
        </button>
        <div v-show="expanded[g.name]" class="swagger-items">
          <div v-for="[method, path, input, output] in g.items" :key="path" class="swagger-item">
            <div class="swagger-item-header">
              <span class="swagger-method" :class="method.toLowerCase()">{{ method }}</span>
              <code class="swagger-path">{{ path }}</code>
            </div>
            <div class="swagger-item-body">
              <div class="swagger-field">
                <span class="swagger-label">权限/输入</span>
                <span class="swagger-value">{{ input }}</span>
              </div>
              <div class="swagger-field">
                <span class="swagger-label">响应</span>
                <span class="swagger-value">{{ output }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.swagger-page {
  padding: 22px 24px;
  border: 1px solid var(--line);
  border-radius: var(--radius-card);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.swagger-toolbar {
  padding: 0 0 14px;
  flex-shrink: 0;
}
.swagger-search {
  width: 100%;
  max-width: 420px;
  padding: 9px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  font: inherit;
  font-size: 13px;
  color: var(--ink);
  outline: none;
}
.swagger-search:focus { border-color: var(--green); }
.swagger-search::placeholder { color: var(--muted); }
.swagger-body {
  flex: 1;
  overflow-y: auto;
  padding: 4px 0;
}
.swagger-group {
  margin-bottom: 8px;
}
.swagger-group-header {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
  font-size: 14px;
  color: var(--ink);
  text-align: left;
}
.swagger-group-header:hover { background: var(--surface); }
.swagger-tag {
  font-size: 11px;
  font-weight: 700;
  color: var(--green);
  background: var(--primary-soft);
  padding: 3px 10px;
  border-radius: 6px;
  text-transform: uppercase;
  letter-spacing: .04em;
  flex-shrink: 0;
}
.swagger-group-name { font-weight: 600; flex: 1; }
.swagger-count {
  font-size: 12px;
  color: var(--muted);
  background: var(--surface-hover);
  padding: 2px 8px;
  border-radius: 6px;
}
.swagger-arrow {
  font-size: 12px;
  color: var(--muted);
  transition: transform .15s;
  flex-shrink: 0;
}
.swagger-arrow.open { transform: rotate(90deg); }
.swagger-items {
  padding: 6px 0 6px 14px;
  display: grid;
  gap: 6px;
}
.swagger-item {
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  overflow: hidden;
}
.swagger-item-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
}
.swagger-method {
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 5px;
  flex-shrink: 0;
  letter-spacing: .03em;
}
.swagger-method.get { color: #1a7f37; background: #dafbe1; }
.swagger-method.post { color: #8250df; background: #fbe5ff; }
.swagger-method.put { color: var(--warning); background: var(--warning-soft); }
.swagger-method.delete { color: #cf222e; background: #ffebe9; }
.swagger-path {
  font-size: 13px;
  color: var(--ink);
  font-family: 'Cascadia Code', 'Fira Code', 'Consolas', monospace;
  word-break: break-all;
}
.swagger-item-body {
  padding: 0 14px 12px 44px;
  display: grid;
  gap: 8px;
}
.swagger-field {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}
.swagger-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  white-space: nowrap;
  padding-top: 2px;
  min-width: 60px;
}
.swagger-value {
  font-size: 13px;
  color: var(--ink);
  line-height: 1.5;
}
@media (max-width: 600px) {
  .swagger-page { padding: 16px; }
  .swagger-group-header { flex-wrap: wrap; }
  .swagger-item-body { padding-left: 14px; }
  .swagger-search { max-width: 100%; }
}
</style>
