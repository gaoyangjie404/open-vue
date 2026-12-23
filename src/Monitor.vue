<script setup lang="ts">
import { ref } from 'vue'
import { Refresh } from '@element-plus/icons-vue'

type Component = { name: string; status: string; detail: string; responseTimeMs: number }
type Services = {
  checkedAt: string
  instance: { name: string; status: string; javaVersion: string; uptimeMs: number; heapUsedBytes: number;
    heapCommittedBytes: number; heapMaxBytes: number; nonHeapUsedBytes: number; threadCount: number;
    peakThreadCount: number; availableProcessors: number }
  components: Component[]
}
type Cache = { status: string; scope: string; redisVersion: string | null; uptimeSeconds: number | null;
  databaseKeys: number | null; usedMemoryBytes: number | null; peakMemoryBytes: number | null;
  maxMemoryBytes: number | null; connectedClients: number | null; totalCommandsProcessed: number | null;
  instantaneousOpsPerSecond: number | null; keyspaceHits: number | null; keyspaceMisses: number | null; hitRate: number | null }
type Disk = { path: string; totalBytes: number | null; freeBytes: number | null; usableBytes: number | null; usedPercent: number }
type Server = { status: string; osName: string; osVersion: string; availableProcessors: number;
  systemLoadAverage: number; systemCpuLoad: number; uptimeMs: number; processResidentBytes: number;
  processVirtualBytes: number; systemTotalBytes: number; systemFreeBytes: number; disks: Disk[] }
type Pool = { poolName: string; activeConnections: number; idleConnections: number; totalConnections: number;
  threadsAwaitingConnection: number; maxPoolSize: number; minIdle: number; connectionTimeoutMs: number }
const props = defineProps<{ kind: 'services' | 'cache' | 'server' | 'pool'; request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown> }>()
const services = ref<Services>()
const cache = ref<Cache>()
const server = ref<Server>()
const pool = ref<Pool>()
const busy = ref(false)
const error = ref('')
const checkedAt = ref('')
const endpoint = { services: 'system/monitor/services', cache: 'system/monitor/cache',
  server: 'system/monitor/server', pool: 'system/monitor/pool' }[props.kind]
const titles = { services: '服务与运行环境', cache: 'Redis 缓存概况', server: '服务器资源', pool: '数据库连接池' }
const number = (value: number | null | undefined, digits = 0) => value == null ? '—' : value.toLocaleString('zh-CN', { maximumFractionDigits: digits })
const bytes = (value: number | null | undefined) => {
  if (value == null) return '—'
  if (value < 1024) return value + ' B'
  const units = ['KB','MB','GB','TB']
  let size = value / 1024, index = 0
  while (size >= 1024 && index < units.length - 1) { size /= 1024; index++ }
  return size.toLocaleString('zh-CN', { maximumFractionDigits: 1 }) + ' ' + units[index]
}
function duration(ms: number | null | undefined) {
  if (ms == null) return '—'
  const seconds = Math.floor(ms / 1000)
  const days = Math.floor(seconds / 86400), hours = Math.floor(seconds % 86400 / 3600)
  const minutes = Math.floor(seconds % 3600 / 60), rest = seconds % 60
  return [days ? `${days} 天` : '', hours ? `${hours} 小时` : '', minutes ? `${minutes} 分` : '', `${rest} 秒`].filter(Boolean).join(' ')
}
async function reload() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await props.request(endpoint) as Services | Cache | Server | Pool
    if (props.kind === 'services') {
      if (!('instance' in result) || !Array.isArray(result.components)) throw new Error('服务监控响应异常')
      services.value = result
    } else if (props.kind === 'cache') {
      if (!('databaseKeys' in result)) throw new Error('缓存监控响应异常')
      cache.value = result
    } else if (props.kind === 'server') {
      if (!Array.isArray((result as Server).disks)) throw new Error('服务器资源响应异常')
      server.value = result as Server
    } else {
      if (!('activeConnections' in result)) throw new Error('连接池响应异常')
      pool.value = result as Pool
    }
    checkedAt.value = new Date().toLocaleString('zh-CN', { hour12: false })
  } catch (e) {
    error.value = e instanceof Error ? e.message : '获取监控数据失败'
  } finally { busy.value = false }
}
reload()
</script>

<template>
  <section class="panel monitor">
    <div class="monitor-toolbar">
      <div><strong>{{ titles[kind] }}</strong><small v-if="checkedAt">采集于 {{ checkedAt }}</small></div>
      <button :disabled="busy" @click="reload"><Refresh />{{ busy ? '采集中…' : '刷新' }}</button>
    </div>
    <p v-if="error" role="alert" class="monitor-state">{{ error }} <button @click="reload">重试</button></p>
    <p v-else-if="busy && !services && !cache && !server && !pool" class="monitor-state">正在采集监控数据…</p>
    <template v-else-if="kind === 'services' && services">
      <div class="monitor-grid">
        <article class="monitor-card instance-card">
          <div class="status-title"><span class="status-dot up"></span><span>{{ services.instance.name }}</span><b>运行中</b></div>
          <div class="monitor-kpis">
            <div><small>运行时间</small><strong>{{ duration(services.instance.uptimeMs) }}</strong></div>
            <div><small>Java 版本</small><strong>{{ services.instance.javaVersion }}</strong></div>
            <div><small>线程 / 峰值</small><strong>{{ services.instance.threadCount }} / {{ services.instance.peakThreadCount }}</strong></div>
            <div><small>可用处理器</small><strong>{{ services.instance.availableProcessors }}</strong></div>
          </div>
        </article>
        <article v-for="component in services.components" :key="component.name" class="monitor-card">
          <div class="status-title"><span class="status-dot" :class="component.status === 'UP' ? 'up' : 'down'"></span><span>{{ component.name }}</span><b :class="component.status === 'UP' ? 'good' : 'bad'">{{ component.status === 'UP' ? '正常' : '异常' }}</b></div>
          <p>{{ component.detail }}</p><small>探测耗时 · {{ component.responseTimeMs }} ms</small>
        </article>
      </div>
      <article class="monitor-card memory-card">
        <div class="between"><div><strong>JVM 堆内存</strong><small>已用 {{ bytes(services.instance.heapUsedBytes) }} / 上限 {{ bytes(services.instance.heapMaxBytes) }}</small></div><b>{{ services.instance.heapMaxBytes > 0 ? number(services.instance.heapUsedBytes / services.instance.heapMaxBytes * 100, 1) : '—' }}{{ services.instance.heapMaxBytes > 0 ? '%' : '' }}</b></div>
        <div class="meter"><i :style="{ width: (services.instance.heapMaxBytes > 0 ? Math.min(100, services.instance.heapUsedBytes / services.instance.heapMaxBytes * 100) : 0) + '%' }"></i></div>
        <div class="memory-foot"><span>已提交 {{ bytes(services.instance.heapCommittedBytes) }}</span><span>非堆 {{ bytes(services.instance.nonHeapUsedBytes) }}</span></div>
      </article>
    </template>
    <template v-else-if="kind === 'cache' && cache">
      <div class="cache-banner"><span class="status-dot" :class="cache.status === 'UP' ? 'up' : 'down'"></span><strong>Redis {{ cache.status === 'UP' ? '连接正常' : '不可用' }}</strong><span>{{ cache.scope }}</span></div>
      <div v-if="cache.status === 'UP'" class="monitor-grid cache-grid">
        <article class="monitor-card"><small>数据库键总数</small><strong>{{ number(cache.databaseKeys) }}</strong><span>不显示键名及键值</span></article>
        <article class="monitor-card"><small>当前占用</small><strong>{{ bytes(cache.usedMemoryBytes) }}</strong><span>历史峰值 {{ bytes(cache.peakMemoryBytes) }}</span></article>
        <article class="monitor-card"><small>内存上限</small><strong>{{ cache.maxMemoryBytes ? bytes(cache.maxMemoryBytes) : '未设置' }}</strong><span>Redis 配置值</span></article>
        <article class="monitor-card"><small>连接客户端</small><strong>{{ number(cache.connectedClients) }}</strong><span>Redis 服务器当前值</span></article>
        <article class="monitor-card"><small>缓存命中率</small><strong>{{ cache.hitRate == null ? '—' : number(cache.hitRate * 100, 2) + '%' }}</strong><span>命中 {{ number(cache.keyspaceHits) }} · 未命中 {{ number(cache.keyspaceMisses) }}</span></article>
        <article class="monitor-card"><small>命令处理</small><strong>{{ number(cache.totalCommandsProcessed) }}</strong><span>当前 {{ number(cache.instantaneousOpsPerSecond) }} 次 / 秒</span></article>
        <article class="monitor-card"><small>Redis 版本</small><strong>{{ cache.redisVersion || '—' }}</strong><span>运行 {{ duration((cache.uptimeSeconds || 0) * 1000) }}</span></article>
      </div>
      <p v-else class="monitor-state">Redis 监控数据暂不可用。检查 Redis 服务后重试。</p>
    </template>
    <template v-else-if="kind === 'server' && server">
      <div class="monitor-grid">
        <article class="monitor-card"><small>操作系统</small><strong>{{ server.osName }}</strong><span>版本 {{ server.osVersion || '—' }}</span></article>
        <article class="monitor-card"><small>CPU 负载</small><strong>{{ number(server.systemCpuLoad * 100, 1) }}%</strong><span>系统平均负载 {{ number(server.systemLoadAverage, 2) }}</span></article>
        <article class="monitor-card"><small>系统内存</small><strong>{{ bytes(server.systemTotalBytes) }}</strong><span>剩余 {{ bytes(server.systemFreeBytes) }}</span></article>
        <article class="monitor-card"><small>进程内存</small><strong>{{ bytes(server.processResidentBytes) }}</strong><span>虚拟 {{ bytes(server.processVirtualBytes) }}</span></article>
      </div>
      <article class="monitor-card memory-card">
        <div class="between"><div><strong>磁盘使用</strong><small>{{ server.disks.length }} 个挂载点</small></div></div>
        <div v-for="disk in server.disks" :key="disk.path" class="disk-row">
          <div class="disk-head"><span>{{ disk.path }}</span><b>{{ disk.totalBytes == null ? '—' : bytes(disk.totalBytes) }} · 已用 {{ number(disk.usedPercent, 1) }}%</b></div>
          <div class="meter"><i :class="{ warn: disk.usedPercent >= 90 }" :style="{ width: Math.min(100, disk.usedPercent) + '%' }"></i></div>
          <small>剩余 {{ disk.freeBytes == null ? '—' : bytes(disk.freeBytes) }} · 可用 {{ disk.usableBytes == null ? '—' : bytes(disk.usableBytes) }}</small>
        </div>
        <p v-if="!server.disks.length" class="monitor-state">未读取到磁盘信息</p>
      </article>
    </template>
    <template v-else-if="kind === 'pool' && pool">
      <div class="monitor-grid">
        <article class="monitor-card"><small>活跃连接</small><strong>{{ pool.activeConnections < 0 ? '—' : number(pool.activeConnections) }}</strong><span>正在执行查询</span></article>
        <article class="monitor-card"><small>空闲连接</small><strong>{{ pool.idleConnections < 0 ? '—' : number(pool.idleConnections) }}</strong><span>池内待用连接</span></article>
        <article class="monitor-card"><small>总连接数</small><strong>{{ pool.totalConnections < 0 ? '—' : number(pool.totalConnections) }}</strong><span>活跃 + 空闲</span></article>
        <article class="monitor-card"><small>等待线程</small><strong :class="{ bad: pool.threadsAwaitingConnection > 0 }">{{ pool.threadsAwaitingConnection < 0 ? '—' : number(pool.threadsAwaitingConnection) }}</strong><span>阻塞在获取连接上</span></article>
        <article class="monitor-card"><small>池上限</small><strong>{{ pool.maxPoolSize < 0 ? '—' : number(pool.maxPoolSize) }}</strong><span>最小空闲 {{ pool.minIdle < 0 ? '—' : number(pool.minIdle) }}</span></article>
        <article class="monitor-card"><small>获取超时</small><strong>{{ pool.connectionTimeoutMs < 0 ? '—' : number(pool.connectionTimeoutMs) }} ms</strong><span>HikariCP 配置值</span></article>
      </div>
      <article class="monitor-card memory-card">
        <div class="between"><div><strong>连接占用</strong><small>活跃 {{ pool.activeConnections < 0 ? '—' : number(pool.activeConnections) }} / 上限 {{ pool.maxPoolSize < 0 ? '—' : number(pool.maxPoolSize) }}</small></div>
          <b>{{ pool.maxPoolSize > 0 && pool.activeConnections >= 0 ? number(pool.activeConnections / pool.maxPoolSize * 100, 1) : '—' }}{{ pool.maxPoolSize > 0 && pool.activeConnections >= 0 ? '%' : '' }}</b></div>
        <div class="meter"><i :style="{ width: (pool.maxPoolSize > 0 && pool.activeConnections >= 0 ? Math.min(100, pool.activeConnections / pool.maxPoolSize * 100) : 0) + '%' }"></i></div>
      </article>
    </template>
  </section>
</template>

<style scoped>
.monitor-toolbar,.monitor-toolbar>div,.status-title,.cache-banner,.memory-foot,.disk-head { display:flex; align-items:center; gap:12px }
.monitor-toolbar { justify-content:space-between; margin-bottom:18px }
.monitor-toolbar>div { align-items:flex-start; flex-direction:column; gap:4px }
.monitor-toolbar button { display:inline-flex; align-items:center; gap:8px; padding:8px 14px; border:1px solid var(--border-strong); border-radius:var(--radius-control); background:var(--surface); color:var(--ink); font:inherit; cursor:pointer }
.monitor-toolbar button:disabled { opacity:.55; cursor:wait }
.monitor-toolbar small,.monitor-card small,.monitor-card span,.memory-foot { color:var(--muted); font-size:13px }
.monitor-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px }
.monitor-card { min-width:0; padding:18px; border:1px solid var(--line); border-radius:var(--radius-card); background:var(--surface); overflow-wrap:anywhere }
.status-title { font-weight:650 }
.status-title b { margin-left:auto; font-size:13px }
.status-title .good { color:#16775f }.status-title .bad { color:var(--danger) }
.status-dot { width:10px; height:10px; flex:0 0 auto; border-radius:50%; background:#b33b32; box-shadow:0 0 0 4px #b33b321b }
.status-dot.up { background:#17866b; box-shadow:0 0 0 4px #17866b1c }
.status-dot.down { background:#b33b32 }
.monitor-card p { margin:13px 0 5px }
.monitor-kpis { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; margin-top:20px }
.monitor-kpis>div { display:grid; gap:6px }
.monitor-kpis strong,.cache-grid>article>strong { font-size:18px; overflow-wrap:anywhere }
.memory-card { margin-top:14px }
.memory-card .between { gap:18px; align-items:flex-end }
.memory-card .between>div { display:grid; gap:6px }
.meter { height:10px; margin:16px 0 11px; border-radius:8px; background:var(--line); overflow:hidden }
.meter i { display:block; height:100%; border-radius:inherit; background:var(--green); transition:width .25s ease }
.meter i.warn { background:var(--danger) }
.cache-banner { flex-wrap:wrap; padding:15px 17px; margin-bottom:14px; border-radius:var(--radius-card); background:var(--surface) }
.cache-banner span:last-child { color:var(--muted); font-size:13px }
.cache-grid { grid-template-columns:repeat(3,minmax(0,1fr)) }
.cache-grid>article { display:grid; align-content:start; gap:9px }
.cache-grid>article>span { line-height:1.5 }
.disk-row { margin-top:10px }
.disk-row:first-of-type { margin-top:16px }
.disk-head { display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap }
.disk-head span { font-weight:600 }
.disk-head b { color:var(--muted); font-size:13px }
.disk-row .meter { margin:8px 0 6px }
.disk-row small { color:var(--muted); font-size:12px }
.monitor-state { padding:24px 8px; color:var(--muted) }
@media(max-width:800px) { .cache-grid { grid-template-columns:repeat(2,minmax(0,1fr)) } }
@media(max-width:600px) { .monitor-grid,.cache-grid { grid-template-columns:1fr } .monitor-kpis { gap:13px } }
</style>
