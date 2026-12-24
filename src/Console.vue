<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElDialog, ElMessage, ElPagination } from 'element-plus'
import { ArrowDown, ArrowRight, SwitchButton, Refresh, Fold, Expand, Search, User, Lock, UserFilled, Bell, Check, House, Calendar, Connection, Notebook, Close } from '@element-plus/icons-vue'
import Organization from './Organization.vue'
import { groups as defaults, pages, shortcuts as quick, type Access, type Page } from './navigation'
import Directory from './Directory.vue'
import Users from './Users.vue'
import Audit from './Audit.vue'
import Tenants from './Tenants.vue'
import CurrentTenant from './CurrentTenant.vue'
import Monitor from './Monitor.vue'
import Alerts from './Alerts.vue'
import AiChat from './AiChat.vue'
import Notices from './Notices.vue'
import Messages from './Messages.vue'
import SupportChat from './SupportChat.vue'
import ApiDoc from './ApiDoc.vue'
import Profile from './Profile.vue'
import OnlineUsers from './OnlineUsers.vue'
import Jobs from './Jobs.vue'
import Dictionary from './Dictionary.vue'
import Settings from './Settings.vue'

const props = defineProps<{
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
  streamRequest: (path: string, payload: object, onEvent: (event: string, data: unknown) => void, signal?: AbortSignal) => Promise<void>
  access: Access
  username: string; tenant: string; busy: boolean; updated: string; error: string
  users: { id: string; username: string; role: string }[]
}>()
const emit = defineEmits(['refresh', 'logout'])
type InboxItem = { id: string; title: string; content: string; type: string; severity: string; read: boolean; createdAt: string }
const unreadCount = ref(0)
const inboxOpen = ref(false)
const inboxItems = ref<InboxItem[]>([])
const inboxTotal = ref(0)
const inboxPage = ref(1)
const inboxBusy = ref(false)
const inboxError = ref('')
const inboxType = ref('')
let pollHandle: number | undefined
const hash = ref(location.hash)
const navigation = computed<Page[]>(() => {
  const items = props.access.menus.filter(menu => menu.menuType !== 'BUTTON' && menu.code !== 'session').map(menu => {
    const original = pages.find(p => p.id === menu.code)
    return { ...original, id: menu.code, title: menu.name, icon: original?.icon || User,
      write: menu.write, remark: menu.remark, groupName: menu.groupName }
  })
  if (props.access.menus.some(m => m.code === 'ai-chat'))
    items.push({ id: 'support-chat', title: '人工客服', icon: User, groupName: 'AI 客服', write: true, remark: '' })
  return items
})
const groups = computed(() => {
  const map = new Map<string, typeof defaults[number]>()
  for (const p of navigation.value) {
    if (p.id === 'dashboard') continue
    const title = p.groupName || '其他'
    if (!map.has(title)) map.set(title, {title, icon: defaults.find(g => g.title === title)?.icon || p.icon, pages: []})
    map.get(title)!.pages.push(p)
  }
  return [...map.values()]
})
const find = (id: string) => navigation.value.find(p => p.id === id)
const home = computed(() => find('dashboard'))
const landing = computed(() => home.value || navigation.value.find(p => p.id !== 'session') || navigation.value[0])
const active = computed<Page>(() => find(hash.value.slice(2).split('?')[0]) ?? landing.value)
const descriptions: Record<string, string> = {
  dashboard: '掌握团队、服务与日常运营的最新状态。',
  users: '管理成员资料、角色与账号状态。',
  tenants: '查看租户与成员概况，管理你的服务范围。',
  tenant: '查看当前工作空间的租户信息。',
  roles: '配置角色与菜单权限，明确成员的访问范围。',
  menus: '管理菜单结构、展示顺序与访问入口。',
  departments: '维护部门结构与成员归属。',
  jobs: '维护岗位信息与组织配置。',
  logins: '查询登录记录，关注账号访问与异常情况。',
  operations: '检索操作记录，追踪关键业务变更。',
  services: '查看应用运行状态与基础服务健康情况。',
  cache: '查看缓存用量、命中率与运行指标。',
  server: '查看操作系统、CPU 负载、进程内存与磁盘使用率。',
  pool: '查看数据库连接池活跃、空闲与等待连接情况。',
  alerts: '按堆内存、CPU、系统内存、MySQL/Redis 可用性与连接池等待配置阈值；触发时自动发通知并记录，恢复后自动结案。',
  'ai-chat': '连接知识与问题，让每一次解答更高效。',
  'support-chat': '接待咨询、恢复会话，及时回应用户。',
  notices: '发布通知与预警，让信息送达合适的成员。',
  messages: '集中查看通知、预警与未读消息。',
  online: '查看当前在线的成员会话，必要时可强制下线。',
  dictionary: '管理数据字典类型与字典项，为下拉选项等提供统一数据源。',
  settings: '维护系统参数配置，包括站点标题、登录策略、上传限制与会话超时等。',
  api: '浏览接口说明与调用要求。'
}
const pageDescription = computed(() => descriptions[active.value.id] || '')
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
  if (e.key === 'Escape') { closeMenu(); inboxOpen.value = false }
}
watch(() => active.value.id, () => {
  const page = active.value
  document.title = page.title + ' · Origin'
  if (section.value && !expanded.value.includes(section.value.title)) expanded.value.push(section.value.title)
  window.scrollTo(0, 0)
  if (page.id === 'dashboard') void loadDashboard()
}, { immediate: true })
watch(() => props.updated, () => { if (active.value.id === 'dashboard') void loadDashboard() })
watch(() => active.value.title, title => { document.title = title + ' · Origin' })
async function refreshUnread() {
  if (document.hidden) return
  try {
    const result = await props.request('system/notices/unread-count') as number
    if (Number.isInteger(result) && result >= 0) unreadCount.value = result
  } catch { /* Keep the last count while the service is temporarily unavailable. */ }
}
async function loadInbox(next = 1) {
  if (inboxBusy.value) return
  inboxBusy.value = true
  inboxError.value = ''
  try {
    const params = new URLSearchParams({ page: String(next), size: '10', type: inboxType.value })
    const result = await props.request('system/notices/inbox?' + params) as { items: InboxItem[]; total: number }
    if (!Array.isArray(result?.items)) throw new Error('通知列表响应异常')
    inboxItems.value = result.items
    inboxTotal.value = result.total
    inboxPage.value = next
    await refreshUnread()
  } catch (e) {
    inboxItems.value = []
    inboxTotal.value = 0
    inboxError.value = e instanceof Error ? e.message : '通知加载失败'
  } finally { inboxBusy.value = false }
}
async function openInbox() {
  inboxOpen.value = true
  await loadInbox(1)
}
async function markNoticeRead(item: InboxItem) {
  if (item.read) return
  try {
    await props.request(`system/notices/${item.id}/read`, {}, false, 'PUT')
    item.read = true
    unreadCount.value = Math.max(0, unreadCount.value - 1)
  } catch (e) { ElMessage.error(e instanceof Error ? e.message : '标记已读失败') }
}
async function markAllRead() {
  try {
    await props.request('system/notices/read-all', {}, false, 'PUT')
    inboxItems.value.forEach(item => { item.read = true })
    unreadCount.value = 0
  } catch (e) { ElMessage.error(e instanceof Error ? e.message : '标记已读失败') }
}
function typeName(type: string) { return type === 'ALERT' ? '预警' : '通知' }
const severityNames: Record<string, string> = { CRITICAL: '严重', WARNING: '警告', NORMAL: '普通' }
function severityName(severity: string) { return severityNames[severity] ?? severity }
function onFocus() {
  void refreshUnread()
  if (inboxOpen.value) void loadInbox(inboxPage.value)
  if (!props.access.admin) emit('refresh')
}
onMounted(() => {
  window.addEventListener('hashchange', navigate)
  window.addEventListener('keydown', escape)
  void refreshUnread()
  pollHandle = window.setInterval(() => { if (!document.hidden) void refreshUnread() }, 30000)
  window.addEventListener('focus', onFocus)
})
onUnmounted(() => {
  window.removeEventListener('hashchange', navigate)
  window.removeEventListener('keydown', escape)
  window.removeEventListener('focus', onFocus)
  if (pollHandle !== undefined) window.clearInterval(pollHandle)
  document.title = 'Origin · 管理控制台'
})
const admins = computed(() => props.users.filter(u => u.role === 'ADMIN').length)
const ratio = computed(() => props.users.length ? admins.value / props.users.length * 100 : 0)
const needsUsers = computed(() => active.value.id === 'dashboard' && !!find('users'))
type DashboardData = {
  users: number | null; admins: number | null; members: number | null; tenants: number
  loginToday: number; loginFailuresToday: number
  services: { instance: { name: string }; components: { name: string; status: string; detail: string; responseTimeMs: number }[] } | null
  cache: { hitRate: number | null } | null
  pendingSupport: number; knowledge: number
  recentNotices: { id: string; title: string; type: string; severity: string; publishedAt: string }[]
}
const dashboard = ref<DashboardData | null>(null)
const dashboardBusy = ref(false)
const dashboardError = ref('')
async function loadDashboard() {
  if (dashboardBusy.value) return
  dashboardBusy.value = true
  dashboardError.value = ''
  try {
    const result = await props.request('system/dashboard') as DashboardData
    dashboard.value = result
  } catch (e) {
    dashboard.value = null
    dashboardError.value = e instanceof Error ? e.message : '看板数据加载失败'
  } finally { dashboardBusy.value = false }
}
const metrics = computed(() => {
  const d = dashboard.value
  if (d && d.users !== null) {
    return [
      { name: '用户总数', count: d.users, icon: User, target: 'users' },
      { name: '管理员', count: d.admins ?? 0, icon: Lock, target: 'users?role=ADMIN' },
      { name: '其他成员', count: d.members ?? 0, icon: UserFilled, target: 'users?role=MEMBER' },
      { name: '租户数', count: d.tenants, icon: House, target: 'tenants' },
      { name: '今日登录', count: d.loginToday, icon: User, target: 'logins' },
      { name: '登录失败', count: d.loginFailuresToday, icon: Lock, target: 'logins' },
      { name: '待接待会话', count: d.pendingSupport, icon: Connection, target: 'support-chat' },
      { name: '知识条目', count: d.knowledge, icon: Notebook, target: 'ai-chat' }
    ]
  }
  return [
    { name: '用户总数', count: props.users.length, icon: User, target: 'users' },
    { name: '管理员', count: admins.value, icon: Lock, target: 'users?role=ADMIN' },
    { name: '其他成员', count: props.users.length - admins.value, icon: UserFilled, target: 'users?role=MEMBER' }
  ]
})
</script>

<template>
  <div class="shell" :class="{ drawer, compact }">
    <button v-if="drawer" class="veil" aria-label="关闭菜单" @click="closeMenu"></button>
    <aside class="sidebar" aria-label="主导航">
      <div class="sidebar-brand">
        <a class="brand" :href="'#/' + landing.id" @click="closeMenu"><i aria-hidden="true"></i>Origin</a>
        <button class="mobile" aria-label="关闭菜单" @click="closeMenu"><Close /></button>
      </div>
      <label class="find"><Search /><input v-model="search" type="search" placeholder="搜索菜单" aria-label="搜索菜单"></label>
      <nav>
        <a v-if="home && ('首页' + home.title).includes(search.trim())" href="#/dashboard" :class="{ selected: active === home }" :aria-current="active === home ? 'page' : undefined" @click="closeMenu">
          <component :is="home.icon" />{{ home.title }}
        </a>
        <div v-for="group in visible" :key="group.title">
          <button :aria-expanded="!!search || expanded.includes(group.title)" @click="toggle(group.title)">
            <component :is="group.icon" />{{ group.title }}
            <component :is="search || expanded.includes(group.title) ? ArrowDown : ArrowRight" class="chevron" />
          </button>
          <div v-if="search || expanded.includes(group.title)" class="children">
            <a v-for="p in group.pages" :key="p.id" :href="'#/' + p.id" :class="{ selected: active === p }" :aria-current="active === p ? 'page' : undefined" @click="closeMenu">
              <component :is="p.icon" />{{ p.title }}<small v-if="p.planned">待接入</small>
            </a>
          </div>
        </div>
        <p v-if="!visible.length && !(home && ('首页' + home.title).includes(search.trim()))">未找到菜单</p>
      </nav>
      <div class="sidebar-footer"><small>当前工作空间</small><b>{{ tenant }}</b></div>
    </aside>
    <div class="workspace">
      <header>
        <button class="desktop" aria-label="展开或收起菜单" @click="compact = !compact"><component :is="compact ? Expand : Fold" /></button>
        <button class="mobile" aria-label="打开菜单" :aria-expanded="drawer" @click="drawer = true"><Expand /></button>
        <div class="breadcrumb"><span class="crumb">{{ section?.title || '首页' }} <ArrowRight /></span><span class="current-page">{{ active.title }}</span></div>
        <button class="bell-button" aria-label="查看通知" :aria-expanded="inboxOpen" @click="openInbox"><Bell /><span v-if="unreadCount" class="unread-badge">{{ unreadCount > 99 ? '99+' : unreadCount }}</span></button>
        <a class="profile" href="#/session"><span class="avatar">{{ username[0].toUpperCase() }}</span><span class="profile-name">{{ username }}</span></a>
        <button class="logout-button" aria-label="退出登录" :disabled="busy" @click="$emit('logout')"><SwitchButton /><span>退出登录</span></button>
      </header>
      <main class="content">
        <div class="between heading">
          <div><h1>{{ active.title }}</h1><p v-if="pageDescription" class="page-description">{{ pageDescription }}</p></div>
          <div class="actions" v-show="needsUsers && active.id !== 'ai-chat'">
            <small v-if="updated">更新于 {{ updated }}</small>
            <button class="refresh" :disabled="busy" @click="$emit('refresh')"><Refresh />{{ busy ? '加载中' : '刷新' }}</button>
          </div>
        </div>
        <section v-if="needsUsers && !updated" class="panel">
          {{ error || '正在加载用户目录…' }}
          <button v-if="error" @click="$emit('refresh')">重试</button>
        </section>
        <template v-else-if="active === home && needsUsers">
          <div v-if="dashboardBusy && !dashboard" class="metrics">
            <div v-for="i in 3" :key="i" class="panel metric skeleton"></div>
          </div>
          <div v-else-if="dashboardError" class="panel">{{ dashboardError }}
            <button @click="loadDashboard">重试</button>
          </div>
          <template v-else>
            <div v-if="dashboard?.services" class="health">
              <span v-for="c in dashboard.services.components" :key="c.name" class="health-chip" :class="{ down: c.status !== 'UP' }">
                <b>{{ c.name }}</b>{{ c.status }}<small>{{ c.detail }} · {{ c.responseTimeMs }}ms</small>
              </span>
              <span v-if="dashboard.cache && dashboard.cache.hitRate !== null" class="health-chip">
                <b>缓存</b>命中率<small>{{ (dashboard.cache.hitRate * 100).toFixed(1) }}%</small>
              </span>
            </div>
            <div class="metrics">
              <a v-for="m in metrics" :key="m.name" :href="'#/' + m.target" class="panel metric">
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
                  <div>
                    管理员<b>{{ dashboard && dashboard.admins !== null ? (dashboard.users ? (dashboard.admins / dashboard.users * 100).toFixed(1) : '0.0') + '%' : '—' }}</b>
                  </div>
                  <div>
                    其他成员<b>{{ dashboard && dashboard.members !== null ? (dashboard.users ? (dashboard.members / dashboard.users * 100).toFixed(1) : '0.0') + '%' : '—' }}</b>
                  </div>
                </div>
              </div>
            </section>
            <section class="panel">
              <div class="between"><h2>最近通知</h2><a v-if="find('notices')" href="#/notices">管理</a></div>
              <p v-if="!dashboard?.recentNotices?.length">暂无已发布通知</p>
              <ul v-else class="notice-list">
                <li v-for="n in dashboard.recentNotices" :key="n.id">
                  <span class="notice-type" :class="n.type.toLowerCase()">{{ n.type === 'ALERT' ? '预警' : '通知' }}</span>
                  <div><b>{{ n.title }}</b><small>{{ n.publishedAt }}<template v-if="n.type === 'ALERT'"> · {{ severityName(n.severity) }}</template></small></div>
                </li>
              </ul>
            </section>
          </div>
          <section class="panel">
            <h2>快捷入口</h2>
            <div class="shortcuts">
              <a v-for="p in shortcuts" :key="p.id" :href="'#/' + p.id">
                <span class="tile"><component :is="p.icon" /></span>{{ p.title }}
              </a>
            </div>
          </section>
          <Directory :users="users" />
          </template>
        </template>
        <section v-else-if="active === home" class="panel"><h2>欢迎回来，{{ username }}</h2>
          <p>当前租户 · {{ tenant }}</p><div class="shortcuts"><a v-for="p in navigation.filter(p => p !== home)" :key="p.id" :href="'#/' + p.id"><span class="tile"><component :is="p.icon" /></span>{{ p.title }}</a></div>
        </section>
        <Users v-else-if="active.id === 'users'" :key="userQuery" :query="userQuery" :can-edit="access.admin" :request="request" @changed="$emit('refresh')" />
        <CurrentTenant v-else-if="active.id === 'tenant'" :key="active.id" :request="request" :username="username" @changed="$emit('refresh')" />
        <Tenants v-else-if="active.id === 'tenants'" :request="request" :can-edit="!!active.write" @changed="$emit('refresh')" />
        <Monitor v-else-if="active.id === 'services' || active.id === 'cache' || active.id === 'server' || active.id === 'pool'" :key="active.id" :kind="active.id" :request="request" />
        <Audit v-else-if="active.id === 'logins' || active.id === 'operations'"
          :key="active.id" :category="active.id" :can-export="!!active.write" :request="request" />
        <Organization v-else-if="['roles','menus','departments','jobs'].includes(active.id)" :key="active.id"
          :kind="active.id" :request="request" :can-edit="!!active.write" :tenant="tenant"
          :users="users" :admin="access.admin" @changed="$emit('refresh')" />
        <AiChat v-else-if="active.id === 'ai-chat'" :key="active.id" :request="request" :stream-request="streamRequest" @changed="$emit('refresh')" />
        <SupportChat v-else-if="active.id === 'support-chat'" :key="active.id" :request="request" />
        <Messages v-else-if="active.id === 'messages'" :key="active.id" :request="request" @changed="$emit('refresh')" />
        <Notices v-else-if="active.id === 'notices'" :key="active.id" :request="request" :can-edit="!!active.write" />
        <Profile v-else-if="active.id === 'session'" :key="active.id" :request="request" :username="username" @changed="$emit('refresh')" @logout="$emit('logout')" />
        <OnlineUsers v-else-if="active.id === 'online'" :key="active.id" :request="request" />
        <Jobs v-else-if="active.id === 'tasks'" :key="active.id" :request="request" :can-edit="!!active.write" />
        <Alerts v-else-if="active.id === 'alerts'" :key="active.id" :request="request" :can-edit="!!active.write" />
        <Dictionary v-else-if="active.id === 'dictionary'" :key="active.id" :request="request" :can-edit="!!active.write" :tenant="tenant" />
        <Settings v-else-if="active.id === 'settings'" :key="active.id" :request="request" :can-edit="!!active.write" :tenant="tenant" />
        <ApiDoc v-else-if="active.id === 'api'" />
        <section v-else-if="active.planned" class="panel planned">
          <span class="tile"><component :is="active.icon" /></span>
          <h2>{{ active.title }} · 待接入</h2>
          <p>计划功能为{{ active.planned }}。当前尚未接入业务接口。</p>
          <a :href="'#/' + landing.id">返回首页</a>
        </section>
        <section v-else class="panel">
          <div class="line">租户代码<b>{{ tenant }}</b></div>
          <div class="line">登录账号<b>{{ username }}</b></div>
          <div v-if="active.id === 'session'" class="line">会话存储<b>当前标签页内，关闭标签页后需重新登录</b></div>
          <div class="line">角色 / 部门 / 岗位<b>{{ access.role }} / {{ access.department || '未分配' }} / {{ access.job || '未分配' }}</b></div>
          <p v-if="active.remark" style="white-space:pre-wrap;overflow-wrap:anywhere">{{ active.remark }}</p>
        </section>
      </main>
    </div>
    <el-dialog v-model="inboxOpen" title="站内通知" width="min(92vw, 680px)" align-center append-to-body>
      <div class="inbox-toolbar">
        <label>类型<select v-model="inboxType" @change="loadInbox(1)"><option value="">全部</option><option value="NOTICE">通知</option><option value="ALERT">预警</option></select></label>
        <button :disabled="!unreadCount" @click="markAllRead"><Check />一键全部已读</button>
      </div>
      <p v-if="inboxError" role="alert">{{ inboxError }} <button @click="loadInbox(inboxPage)">重试</button></p>
      <p v-else-if="inboxBusy && !inboxItems.length">正在加载通知…</p>
      <p v-else-if="!inboxItems.length">暂无通知</p>
      <div v-else class="inbox-list">
        <article v-for="item in inboxItems" :key="item.id" class="inbox-item" :class="{ unread: !item.read }">
          <div class="between"><div><span class="notice-type" :class="item.type.toLowerCase()">{{ typeName(item.type) }}</span><b>{{ item.title }}</b></div>
            <button v-if="!item.read" @click="markNoticeRead(item)"><Check />已读</button><small v-else>已读</small></div>
          <p>{{ item.content }}</p><small>{{ item.createdAt }}<template v-if="item.type === 'ALERT'"> · {{ item.severity }}</template></small>
        </article>
      </div>
      <ElPagination v-if="inboxTotal > 10" :current-page="inboxPage" :total="inboxTotal" :disabled="inboxBusy" layout="prev, pager, next" :pager-count="5" @current-change="loadInbox($event)" />
    </el-dialog>
  </div>
</template>
