<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowDown, ArrowRight, SwitchButton, Refresh, Fold, Expand, Search, User, Lock, UserFilled } from '@element-plus/icons-vue'
import Organization from './Organization.vue'
import { groups as defaults, pages, shortcuts as quick, endpoints, type Access, type Page } from './navigation'
import Directory from './Directory.vue'
import Users from './Users.vue'
import Audit from './Audit.vue'
import Tenants from './Tenants.vue'
import Monitor from './Monitor.vue'

const props = defineProps<{
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
  access: Access
  username: string; tenant: string; busy: boolean; updated: string; error: string
  users: { id: string; username: string; role: string }[]
}>()
const emit = defineEmits(['refresh', 'logout'])
const hash = ref(location.hash)
const navigation = computed(() => props.access.menus.map(menu => {
  const original = pages.find(p => p.id === menu.code)
  return { ...original, id: menu.code, title: menu.name, icon: original?.icon || User,
    write: menu.write, remark: menu.remark, groupName: menu.groupName }
}))
const groups = computed(() => {
  const map = new Map<string, typeof defaults[number]>()
  for (const p of navigation.value) {
    if (p.id === 'dashboard') continue
    const title = p.groupName
    if (!map.has(title)) map.set(title, {title, icon: defaults.find(g => g.title === title)?.icon || p.icon, pages: []})
    map.get(title)!.pages.push(p)
  }
  return [...map.values()]
})
const find = (id: string) => navigation.value.find(p => p.id === id)
const home = computed(() => find('dashboard'))
const landing = computed(() => home.value || navigation.value.find(p => p.id !== 'session') || find('session')!)
const active = computed<Page>(() => find(hash.value.slice(2).split('?')[0]) ?? landing.value)
const userQuery = computed(() => hash.value.split('?')[1] || '')
const section = computed(() => groups.value.find(g => g.pages.includes(active.value)))
const shortcuts = computed(() => navigation.value.filter(p => quick.some(q => q.id === p.id)))
const expanded = ref(['系统管理'])
const search = ref('')
const drawer = ref(false)
const compact = ref(false)
const visible = computed(() => groups.value.map(g => ({
  ...g, pages: g.pages.filter(p => (g.title + p.title).includes(search.value.trim()))
})).filter(g => g.pages.length))
function toggle(title: string) {
  expanded.value = expanded.value.includes(title)
    ? expanded.value.filter(t => t !== title) : [...expanded.value, title]
}
function closeMenu() {
  drawer.value = false
  search.value = ''
}
function navigate() {
  hash.value = location.hash
  if (!props.access.admin) emit('refresh')
  closeMenu()
}
function escape(e: KeyboardEvent) {
  if (e.key === 'Escape') closeMenu()
}
watch(() => active.value.id, () => {
  const page = active.value
  document.title = page.title + ' · Origin'
  if (section.value && !expanded.value.includes(section.value.title)) expanded.value.push(section.value.title)
  window.scrollTo(0, 0)
}, { immediate: true })
watch(() => active.value.title, title => { document.title = title + ' · Origin' })
onMounted(() => {
  window.addEventListener('hashchange', navigate)
  window.addEventListener('keydown', escape)
})
onUnmounted(() => {
  window.removeEventListener('hashchange', navigate)
  window.removeEventListener('keydown', escape)
  document.title = 'Origin · 管理控制台'
})
const admins = computed(() => props.users.filter(u => u.role === 'ADMIN').length)
const metrics = computed(() => [
  { name: '用户总数', count: props.users.length, icon: User, target: 'users' },
  { name: '管理员', count: admins.value, icon: Lock, target: 'roles' },
  { name: '其他成员', count: props.users.length - admins.value, icon: UserFilled, target: 'roles' }
])
const ratio = computed(() => props.users.length ? admins.value / props.users.length * 100 : 0)
const needsUsers = computed(() => active.value.id === 'dashboard' && !!find('users'))
function onFocus() { if (!props.access.admin) emit('refresh') }
onMounted(() => window.addEventListener('focus', onFocus))
onUnmounted(() => window.removeEventListener('focus', onFocus))
</script>

<template>
  <div class="shell" :class="{ drawer, compact }">
    <button v-if="drawer" class="veil" aria-label="关闭菜单" @click="closeMenu"></button>
    <aside>
      <a class="brand" :href="'#/' + landing.id" @click="closeMenu"><i></i>Origin</a>
      <label class="find"><Search /><input v-model="search" type="search" placeholder="搜索菜单" aria-label="搜索菜单"></label>
      <nav>
        <a v-if="home && ('首页' + home.title).includes(search.trim())" href="#/dashboard" :class="{ selected: active === home }" @click="closeMenu">
          <component :is="home.icon" />{{ home.title }}
        </a>
        <div v-for="group in visible" :key="group.title">
          <button :aria-expanded="!!search || expanded.includes(group.title)" @click="toggle(group.title)">
            <component :is="group.icon" />{{ group.title }}
            <component :is="search || expanded.includes(group.title) ? ArrowDown : ArrowRight" class="chevron" />
          </button>
          <div v-if="search || expanded.includes(group.title)" class="children">
            <a v-for="p in group.pages" :key="p.id" :href="'#/' + p.id" :class="{ selected: active === p }" @click="closeMenu">
              {{ p.title }}<small v-if="p.planned">待接入</small>
            </a>
          </div>
        </div>
        <p v-if="!visible.length && !(home && ('首页' + home.title).includes(search.trim()))">未找到菜单</p>
      </nav>
    </aside>
    <div class="workspace">
      <header>
        <button class="desktop" aria-label="展开或收起菜单" @click="compact = !compact"><component :is="compact ? Expand : Fold" /></button>
        <button class="mobile" aria-label="打开菜单" @click="drawer = true"><Expand /></button>
        <span class="crumb">{{ section?.title || '首页' }} <ArrowRight /></span>{{ active.title }}
        <a class="profile" href="#/session"><span class="avatar">{{ username[0].toUpperCase() }}</span>{{ username }}</a>
        <button :disabled="busy" @click="$emit('logout')"><SwitchButton />退出登录</button>
      </header>
      <main class="content">
        <div class="between heading">
          <h1>{{ active.title }}</h1>
          <div class="actions" v-if="needsUsers">
            <small v-if="updated">更新于 {{ updated }}</small>
            <button class="refresh" :disabled="busy" @click="$emit('refresh')"><Refresh />{{ busy ? '加载中' : '刷新' }}</button>
          </div>
        </div>
        <section v-if="needsUsers && !updated" class="panel">
          {{ error || '正在加载用户目录…' }}
          <button v-if="error" @click="$emit('refresh')">重试</button>
        </section>
        <template v-else-if="active === home && needsUsers">
          <div class="metrics">
            <a v-for="m in metrics" :key="m.name" :href="'#/' + (find(m.target) ? m.target : 'users')" class="panel metric">
              <span class="tile"><component :is="m.icon" /></span>
              <div>{{ m.name }}<strong>{{ m.count }}</strong></div><ArrowRight />
            </a>
          </div>
          <div class="overview">
            <section class="panel">
              <div class="between"><h2>角色分布</h2><small>租户 · {{ tenant }}</small></div>
              <div class="chart">
                <div class="ring" :style="{ '--ratio': ratio + '%' }" :class="{ empty: !users.length }">
                  <div><strong>{{ users.length }}</strong>用户总数</div>
                </div>
                <div class="legend">
                  <div v-for="(m,i) in metrics.slice(1)" :key="m.name">
                    {{ m.name }}<b>{{ users.length ? Number((i ? 100 - ratio : ratio).toFixed(1)) + '%' : '—' }}</b>
                  </div>
                </div>
              </div>
            </section>
            <section class="panel">
              <h2>快捷入口</h2>
              <div class="shortcuts">
                <a v-for="p in shortcuts" :key="p.id" :href="'#/' + p.id">
                  <span class="tile"><component :is="p.icon" /></span>{{ p.title }}
                </a>
              </div>
            </section>
          </div>
          <Directory :users="users" />
        </template>
        <section v-else-if="active === home" class="panel"><h2>欢迎回来，{{ username }}</h2>
          <p>当前租户 · {{ tenant }}</p><div class="shortcuts"><a v-for="p in navigation.filter(p => p !== home)" :key="p.id" :href="'#/' + p.id"><span class="tile"><component :is="p.icon" /></span>{{ p.title }}</a></div>
        </section>
        <Users v-else-if="active.id === 'users'" :key="userQuery" :query="userQuery" :can-edit="access.admin" :request="request" @changed="$emit('refresh')" />
        <Tenants v-else-if="active.id === 'tenants'" :request="request" />
        <Monitor v-else-if="active.id === 'services' || active.id === 'cache'" :key="active.id" :kind="active.id" :request="request" />
        <Audit v-else-if="active.id === 'logins' || active.id === 'operations'"
          :key="active.id" :category="active.id" :can-export="!!active.write" :request="request" />
        <Organization v-else-if="['roles','menus','departments','jobs'].includes(active.id)" :key="active.id"
          :kind="active.id" :request="request" :can-edit="!!active.write" :tenant="tenant"
          :users="users" :admin="access.admin" @changed="$emit('refresh')" />
        <section v-else-if="active.id === 'api'" class="panel">
          <h2>后台接口清单</h2>
          <div v-for="[method,path,input,output] in endpoints" :key="path" class="line">
            <code>{{ method }} {{ path }}</code><span>{{ input }}</span><span>{{ output }}</span>
          </div>
        </section>
        <section v-else-if="active.planned" class="panel planned">
          <span class="tile"><component :is="active.icon" /></span>
          <h2>{{ active.title }} · 待接入</h2>
          <p>计划功能为{{ active.planned }}。当前尚未接入业务接口。</p>
          <a :href="'#/' + landing.id">返回首页</a>
        </section>
        <section v-else class="panel">
          <div class="line">租户代码<b>{{ tenant }}</b></div>
          <div class="line">登录账号<b>{{ username }}</b></div>
          <div v-if="active.id === 'session'" class="line">会话存储<b>页面内存，刷新后需重新登录</b></div>
          <div class="line">角色 / 部门 / 岗位<b>{{ access.role }} / {{ access.department || '未分配' }} / {{ access.job || '未分配' }}</b></div>
          <p v-if="active.remark" style="white-space:pre-wrap;overflow-wrap:anywhere">{{ active.remark }}</p>
          <div v-if="active.id === 'tenant' && find('users')" class="line">租户成员<a href="#/users">查看用户目录</a></div>
        </section>
      </main>
    </div>
  </div>
</template>
