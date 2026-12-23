<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ChatDotRound, Refresh, Promotion, User } from '@element-plus/icons-vue'

type SupportMessage = { id: string; conversationId: string; senderType: string; senderName: string; content: string; createdAt: string }
type Conversation = { id: string; customer: string; status: string; reason: string; agent: string; updatedAt: string }
const props = defineProps<{ request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown> }>()
const conversations = ref<Conversation[]>([])
const activeId = ref(new URLSearchParams(location.hash.split('?')[1] || '').get('conversationId') || '')
const messages = ref<SupportMessage[]>([])
const input = ref('')
const loading = ref(false)
const connecting = ref(false)
const status = ref('')
const error = ref('')
let socket: WebSocket | undefined
let poll: number | undefined

function cleanup() {
  if (poll) window.clearInterval(poll)
  poll = undefined
  socket?.close()
  socket = undefined
}

async function loadQueue() {
  try { conversations.value = await props.request('ai/support/queue') as Conversation[] }
  catch (e) { error.value = e instanceof Error ? e.message : '无法读取人工客服队列' }
}

async function openConversation(id: string, agent = false) {
  cleanup()
  activeId.value = id
  location.hash = `#/support-chat?conversationId=${encodeURIComponent(id)}`
  error.value = ''
  loading.value = true
  try {
    if (agent) await props.request(`ai/support/${id}/claim`, {})
    messages.value = await props.request(`ai/support/${id}/messages`) as SupportMessage[]
    await connect()
    await refreshStatus()
    poll = window.setInterval(() => { void refreshStatus() }, 4000)
  } catch (e) { error.value = e instanceof Error ? e.message : '打开会话失败' }
  finally { loading.value = false }
}

async function connect() {
  connecting.value = true
  try {
    const result = await props.request(`ai/support/${activeId.value}/ticket`, {}) as { ticket: string }
    const url = new URL('/ws/ai/support', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    url.searchParams.set('ticket', result.ticket)
    socket = new WebSocket(url)
    socket.onopen = () => { connecting.value = false }
    socket.onmessage = event => {
      try {
        const data = JSON.parse(event.data) as { type: string; message: SupportMessage }
        if (data.type === 'message' && data.message.conversationId === activeId.value && !messages.value.some(m => m.id === data.message.id))
          messages.value.push(data.message)
      } catch { /* Ignore malformed events and keep the socket alive. */ }
    }
    socket.onclose = () => { connecting.value = false }
    socket.onerror = () => { connecting.value = false; error.value = '实时连接断开，可重新打开会话' }
  } finally { connecting.value = false }
}

async function refreshStatus() {
  if (!activeId.value) return
  try {
    const result = await props.request(`ai/support/${activeId.value}/status`) as { status: string }
    status.value = result.status
  } catch { /* Keep the current state during transient network errors. */ }
}

async function send() {
  const text = input.value.trim()
  if (!text || !socket || socket.readyState !== WebSocket.OPEN) return
  socket.send(JSON.stringify({ type: 'message', content: text }))
  input.value = ''
}

function back() { cleanup(); activeId.value = ''; messages.value = []; location.hash = '#/ai-chat' }
onMounted(async () => {
  if (activeId.value) await openConversation(activeId.value)
  else await loadQueue()
})
onUnmounted(cleanup)
</script>

<template>
  <section class="panel support-page">
    <div class="between heading">
      <h2><ChatDotRound /> 人工客服</h2>
      <div class="actions"><button class="refresh" @click="activeId ? openConversation(activeId) : loadQueue()"><Refresh />刷新</button><button v-if="activeId" class="refresh" @click="back">返回智能问答</button></div>
    </div>
    <p v-if="error" class="error">{{ error }}</p>
    <template v-if="activeId">
      <div class="session-state">{{ status === 'ACTIVE' ? '客服已接入' : status === 'QUEUED' ? '等待客服接入，聊天记录已保存' : status || '正在读取会话…' }} · {{ connecting ? '正在连接实时消息' : 'WebSocket 已连接或等待接入' }}</div>
      <div class="messages">
        <div v-if="loading" class="empty">正在恢复会话记录…</div>
        <article v-for="m in messages" :key="m.id" class="message" :class="m.senderType.toLowerCase()">
          <small><User /> {{ m.senderName || (m.senderType === 'AI' ? 'AI 客服' : m.senderType) }} · {{ new Date(m.createdAt).toLocaleString() }}</small>
          <div>{{ m.content }}</div>
        </article>
        <div v-if="!loading && !messages.length" class="empty">暂无消息</div>
      </div>
      <form class="composer" @submit.prevent="send"><input v-model="input" maxlength="4000" placeholder="输入消息…" :disabled="status !== 'ACTIVE' || connecting" /><button class="send" :disabled="!input.trim() || status !== 'ACTIVE' || connecting"><Promotion />发送</button></form>
      <small v-if="status !== 'ACTIVE'">客服接入后即可发送消息；此页面会自动检查接入状态。</small>
    </template>
    <template v-else>
      <div class="queue-title"><h2>待接待与进行中的会话</h2></div>
      <div v-if="!conversations.length" class="empty">当前没有待接待会话</div>
      <button v-for="item in conversations" :key="item.id" class="queue-item" @click="openConversation(item.id, item.status === 'QUEUED')">
        <span><b>{{ item.customer }}</b><small>{{ item.reason || '等待人工客服' }} · {{ item.updatedAt }}</small></span><strong>{{ item.status === 'QUEUED' ? '待接待' : item.agent ? `客服 ${item.agent}` : '进行中' }}</strong>
      </button>
    </template>
  </section>
</template>

<style scoped>
.support-page { min-height: min(72vh,760px); display:flex; flex-direction:column; gap:14px; }
.heading h2 { display:flex; align-items:center; gap:10px; }
.session-state,.queue-title { display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border-radius:12px; background:var(--surface-subtle); }
.messages { flex:1; min-height:260px; max-height:55vh; overflow:auto; padding:8px; }
.message { margin:10px 0; max-width:78%; border-radius:var(--radius-card); padding:10px 14px; background:var(--surface-subtle); white-space:pre-wrap; overflow-wrap:anywhere; }
.message.customer { margin-left:auto; background:var(--primary-soft); }
.message small { display:flex; align-items:center; gap:5px; margin-bottom:5px; }
.message small svg { width:14px; height:14px; }
.composer { display:flex; gap:8px; border-top:1px solid var(--line); padding-top:12px; }
.composer input { flex:1; min-width:0; padding:9px 12px; border:1px solid var(--border-strong); border-radius:var(--radius-control); background:var(--surface); color:var(--ink); }
.send { padding:8px 16px; border-radius:var(--radius-control); background:var(--green); color:white; }
.queue-item { display:flex; width:100%; justify-content:space-between; text-align:left; padding:14px; border-bottom:1px solid var(--line); }
.queue-item:hover { background:var(--surface-subtle); }
.queue-item span { display:grid; gap:3px; }.queue-item strong { font-size:14px; }
.empty { color:var(--muted); text-align:center; padding:34px; }.error { color:var(--danger); }

@media(max-width:600px) { .queue-item { gap:12px; flex-wrap:wrap; } .queue-item span { min-width:0; overflow-wrap:anywhere; } .message { max-width:92%; } .heading h2 { font-size:16px; } }
</style>
