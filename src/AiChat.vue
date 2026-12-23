<script setup lang="ts">
import { ref, nextTick, onMounted, onUnmounted, reactive, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Refresh, Delete, Edit, Document, ChatDotRound, Service, Upload, Close } from '@element-plus/icons-vue'

type Message = { role: 'user' | 'assistant'; content: string; sources?: string[]; error?: string }
type Knowledge = { id: string; tenantId: string; title: string; content: string; enabled: boolean; revision: number }

const props = defineProps<{
  request: (path: string, payload?: object, download?: boolean, method?: string) => Promise<unknown>
  streamRequest: (path: string, payload: object, onEvent: (event: string, data: unknown) => void, signal?: AbortSignal) => Promise<void>
}>()
const emit = defineEmits(['changed'])
let abort: AbortController | undefined
onUnmounted(() => abort?.abort())

const messages = ref<Message[]>([])
const input = ref('')
const loading = ref(false)
const sending = ref(false)
const conversationId = ref('')
const conversationTitle = ref('新对话')
const knowledgeList = ref<Knowledge[]>([])
const knowledgeLoading = ref(false)
const showKnowledge = ref(false)
const showEditModal = ref(false)
const editingId = ref<string | null>(null)
const editForm = ref({ title: '', content: '', enabled: true })
const chatBody = ref<HTMLElement>()
const fileInput = ref<HTMLElement>()
const handoffId = ref('')

const suggestions = [
  '如何重置密码？',
  '如何创建新租户？',
  '如何给用户分配角色？',
  '如何查看操作日志？',
]

function scrollToBottom() {
  nextTick(() => {
    if (chatBody.value) chatBody.value.scrollTop = chatBody.value.scrollHeight
  })
}

async function send(text?: string) {
  const question = (text ?? input.value).trim()
  if (!question || loading.value || sending.value) return
  input.value = ''
  sending.value = true
  if (messages.value.length === 0 && !conversationId.value) {
    conversationTitle.value = question.length > 20 ? question.substring(0, 20) + '…' : question
  }
  messages.value.push({ role: 'user', content: question })
  // Must be reactive: mutating the raw object after push() would not trigger a re-render.
  const answer = reactive<Message>({ role: 'assistant', content: '' })
  messages.value.push(answer)
  loading.value = true
  abort = new AbortController()
  scrollToBottom()
  try {
    await props.streamRequest('ai/chat', { message: question, conversationId: conversationId.value || undefined }, (event, value) => {
      const data = value as { text?: string; conversationId?: string; sources?: string[]; message?: string }
      if (event === 'meta') {
        conversationId.value = data.conversationId || ''
        handoffId.value = ''
        if (data.sources?.length) answer.sources = data.sources
      } else if (event === 'delta') answer.content += data.text || ''
      else if (event === 'handoff') {
        handoffId.value = data.conversationId || conversationId.value
        answer.content = '知识库暂未找到可靠答案，已为你创建人工客服排队会话。点击下方按钮查看进度并与客服沟通。'
      }
      else if (event === 'error') throw new Error(data.message || 'AI 请求失败')
      scrollToBottom()
    }, abort.signal)
    if (!answer.content) answer.content = 'AI 未返回内容'
  } catch (e) {
    answer.error = abort.signal.aborted ? '回答已取消' : e instanceof Error ? e.message : '请求失败'
  } finally {
    loading.value = false
    sending.value = false
    scrollToBottom()
  }
}

async function requestAgent() {
  if (!conversationId.value) return
  try {
    await props.request(`ai/support/${conversationId.value}/transfer`, { reason: '客户主动请求人工客服' })
    handoffId.value = conversationId.value
    location.hash = `#/support-chat?conversationId=${encodeURIComponent(conversationId.value)}`
  } catch (e) { ElMessage.error(e instanceof Error ? e.message : '转接失败') }
}

async function uploadKnowledge(event: Event) {
  const el = event.target as HTMLInputElement
  const file = el.files?.[0]
  if (!file) return
  const form = new FormData()
  form.append('file', file)
  try {
    await props.request('ai/knowledge/upload', form)
    ElMessage.success('文件已导入并建立索引')
    await loadKnowledge()
  } catch (e) { ElMessage.error(e instanceof Error ? e.message : '文件导入失败') }
  finally { el.value = '' }
}

async function loadKnowledge() {
  knowledgeLoading.value = true
  try {
    const data = await props.request('ai/knowledge')
    knowledgeList.value = data as Knowledge[]
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '加载知识库失败')
  } finally {
    knowledgeLoading.value = false
  }
}

function openCreate() {
  editingId.value = null
  editForm.value = { title: '', content: '', enabled: true }
  showEditModal.value = true
}

function openEdit(k: Knowledge) {
  editingId.value = k.id
  editForm.value = { title: k.title, content: k.content, enabled: k.enabled }
  showEditModal.value = true
}

async function saveKnowledge() {
  if (!editForm.value.title.trim() || !editForm.value.content.trim()) {
    ElMessage.warning('请填写标题和内容')
    return
  }
  try {
    if (editingId.value) {
      await props.request(`ai/knowledge/${editingId.value}`, editForm.value, false, 'PUT')
    } else {
      await props.request('ai/knowledge', editForm.value)
    }
    showEditModal.value = false
    await loadKnowledge()
    emit('changed')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '保存失败')
  }
}

async function removeKnowledge(k: Knowledge) {
  try {
    await ElMessageBox.confirm(`确定删除「${k.title}」吗？`, '提示', { type: 'warning' })
    await props.request(`ai/knowledge/${k.id}`, undefined, false, 'DELETE')
    await loadKnowledge()
    emit('changed')
  } catch (e) {
    if (e !== 'cancel') ElMessage.error(e instanceof Error ? e.message : '删除失败')
  }
}

async function reindexKnowledge(k: Knowledge) {
  try {
    await props.request(`ai/knowledge/${k.id}/reindex`, undefined, false, 'POST')
    ElMessage.success('重新索引成功')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : '重新索引失败')
  }
}

function clearChat() {
  messages.value = []
  conversationId.value = ''
  conversationTitle.value = '新对话'
  handoffId.value = ''
}

const hasMessages = computed(() => messages.value.length > 0)

onMounted(() => {
  loadKnowledge()
})
</script>

<template>
  <div class="ai-page">
    <main class="ai-main">
      <header class="chat-topbar">
        <div class="topbar-title">
          <ChatDotRound class="topbar-icon" />
          <span>{{ conversationTitle }}</span>
        </div>
        <div class="topbar-actions">
          <button class="topbar-btn" :disabled="sending" @click="clearChat" title="新对话"><Plus /> 新对话</button>
          <button class="topbar-btn" @click="showKnowledge = true" title="知识库"><Document /> 知识库</button>
        </div>
      </header>

      <div ref="chatBody" class="chat-scroll">
        <!-- Welcome screen -->
        <div v-if="!hasMessages" class="welcome">
          <div class="welcome-logo">
            <ChatDotRound />
          </div>
          <h1>有什么可以帮你的？</h1>
          <p>AI 客服将根据知识库回答你的问题，也可以转接人工客服。</p>
          <div class="suggestion-grid">
            <button v-for="s in suggestions" :key="s" class="suggestion-card" :disabled="loading" @click="send(s)">
              {{ s }}
            </button>
          </div>
        </div>

        <!-- Messages -->
        <div v-else class="message-list">
          <div v-for="(msg, i) in messages" :key="i" class="message-row" :class="msg.role">
            <div class="message-avatar" v-if="msg.role === 'assistant'">
              <ChatDotRound />
            </div>
            <div class="message-content">
              <div class="message-bubble" :class="msg.role">{{ msg.content }}</div>
              <p v-if="msg.error" class="message-error" role="alert">{{ msg.error }}<template v-if="msg.content">（以上回答未完成）</template></p>
              <div v-if="msg.sources?.length" class="message-sources">
                <span v-for="s in msg.sources" :key="s" class="source-chip">📄 {{ s }}</span>
              </div>
            </div>
          </div>

          <!-- Handoff banner -->
          <div v-if="handoffId" class="handoff-banner">
            <Service />
            <div class="handoff-text">
              <strong>已转接人工客服</strong>
              <span>会话记录已保存，客服将尽快接入</span>
            </div>
            <button class="handoff-btn" @click="requestAgent">打开客服页面</button>
          </div>
          <div v-else-if="conversationId && messages.length >= 2 && !loading" class="handoff-banner manual">
            <button class="handoff-btn" @click="requestAgent">
              <Service /> 转接人工客服
            </button>
          </div>

          <!-- Loading indicator -->
          <div v-if="loading" class="message-row assistant">
            <div class="message-avatar"><ChatDotRound /></div>
            <div class="message-content">
              <div class="typing-indicator">
                <span></span><span></span><span></span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Input area -->
      <div class="chat-input-area">
        <div class="input-wrapper">
          <textarea
            v-model="input"
            class="chat-textarea"
            placeholder="给 AI 客服发送消息…"
            rows="1"
            maxlength="2000"
            :disabled="loading"
            @keydown.enter.exact.prevent="send()"
            @input="($event.target as HTMLTextAreaElement).style.height = 'auto'; ($event.target as HTMLTextAreaElement).style.height = ($event.target as HTMLTextAreaElement).scrollHeight + 'px'"
          ></textarea>
          <button class="send-btn" :disabled="loading || sending || !input.trim()" @click="send()">
            <span v-if="loading" class="send-spinner"></span>
            <span v-else>发送</span>
          </button>
        </div>
        <p class="input-hint">AI 回答仅供参考，也可能出错。回答基于知识库内容。</p>
      </div>
    </main>

    <!-- Knowledge management panel (slide-over) -->
    <div v-if="showKnowledge" class="kb-overlay" @click="showKnowledge = false">
      <aside class="kb-panel" @click.stop>
        <div class="kb-header">
          <h2><Document /> 知识库管理</h2>
          <div class="kb-header-actions">
            <button class="kb-icon-btn" @click="fileInput?.click()" title="上传文件"><Upload /></button>
            <button class="kb-icon-btn" @click="showKnowledge = false" title="关闭"><Close /></button>
          </div>
          <input ref="fileInput" type="file" accept=".txt,.md,text/plain,text/markdown" class="hidden-input" @change="uploadKnowledge" />
        </div>
        <div class="kb-actions-bar">
          <button class="kb-btn primary" @click="openCreate"><Plus /> 新增知识</button>
        </div>
        <div class="kb-list-scroll">
          <div v-if="knowledgeLoading" class="kb-empty">加载中…</div>
          <div v-else-if="!knowledgeList.length" class="kb-empty">暂无知识条目，点击上方新增或上传文件</div>
          <div v-else class="kb-list">
            <div v-for="k in knowledgeList" :key="k.id" class="kb-item">
              <div class="kb-item-main" @click="openEdit(k)">
                <div class="kb-item-title">{{ k.title }}</div>
                <div class="kb-item-preview">{{ k.content.substring(0, 80) }}{{ k.content.length > 80 ? '…' : '' }}</div>
                <div class="kb-item-meta">
                  <span class="kb-tag" :class="{ off: !k.enabled }">{{ k.enabled ? '启用' : '停用' }}</span>
                  <span class="kb-tag muted">v{{ k.revision }}</span>
                </div>
              </div>
              <div class="kb-item-actions">
                <button class="kb-icon-btn" title="重新索引" @click="reindexKnowledge(k)"><Refresh /></button>
                <button class="kb-icon-btn" title="编辑" @click="openEdit(k)"><Edit /></button>
                <button class="kb-icon-btn danger" title="删除" @click="removeKnowledge(k)"><Delete /></button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <!-- Knowledge edit modal -->
    <div v-if="showEditModal" class="modal-veil" @click="showEditModal = false">
      <div class="modal" @click.stop>
        <h2>{{ editingId ? '编辑知识' : '新增知识' }}</h2>
        <label>标题<input v-model="editForm.title" type="text" maxlength="200" /></label>
        <label>内容<textarea v-model="editForm.content" rows="6" maxlength="10000"></textarea></label>
        <label class="checkbox"><input v-model="editForm.enabled" type="checkbox" /> 启用</label>
        <div class="modal-actions">
          <button @click="showEditModal = false">取消</button>
          <button class="primary" @click="saveKnowledge">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ai-page {
  height: max(520px, calc(100dvh - 200px));
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius-card);
  background: var(--surface);
  overflow: clip;
  display: flex;
}

/* ===== Main chat area ===== */
.ai-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.chat-topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 20px;
  border-bottom: 1px solid var(--line);
  flex-shrink: 0;
}
.topbar-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 15px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
.topbar-title span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.topbar-icon { width: 20px; height: 20px; color: var(--green); flex-shrink: 0; }
.topbar-actions { display: flex; gap: 6px; }
.topbar-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius:var(--radius-control);
  border: 1px solid var(--line);
  background: var(--surface);
  font-size: 13px;
  color: var(--ink);
}
.topbar-btn:hover { border-color: var(--green); color: var(--green); }

/* ===== Chat scroll area ===== */
.chat-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 24px 0;
  min-height: 0;
}

/* Welcome screen */
.welcome {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: 8px 24px;
  text-align: center;
}
.welcome-logo {
  width: 44px;
  height: 44px;
  border-radius:var(--radius-card);
  background: var(--primary-soft);
  display: grid;
  place-items: center;
  color: var(--green);
  box-shadow: none;
  margin-bottom: 12px;
}
.welcome-logo svg { width: 24px; height: 24px; }
.welcome h1 { font-size: 24px; margin-bottom: 8px; }
.welcome p { color: var(--muted); font-size: 13px; max-width: 560px; margin: 0; }
.suggestion-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 16px;
  width: 100%;
  max-width: 560px;
}
.suggestion-card {
  padding: 10px 16px;
  border-radius:var(--radius-card);
  border: 1px solid var(--line);
  background: var(--surface);
  text-align: left;
  font-size: 14px;
  color: var(--ink);
  transition: border-color .15s, background .15s;
}
.suggestion-card:hover { border-color: var(--green); background: var(--surface); }
.suggestion-card:disabled { opacity: .5; cursor: wait; }

/* Message list */
.message-list {
  max-width: 760px;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.message-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.message-row.user { justify-content: flex-end; }
.message-avatar {
  width: 32px;
  height: 32px;
  border-radius:var(--radius-control);
  background: var(--green);
  color: white;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.message-avatar svg { width: 18px; height: 18px; }
.message-content {
  max-width: 80%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.message-row.user .message-content { align-items: flex-end; }
.message-bubble {
  padding: 12px 16px;
  border-radius:var(--radius-card);
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 14px;
}
.message-row.assistant .message-bubble {
  background: var(--surface-subtle);
  border: 1px solid var(--line);
  border-top-left-radius: 4px;
  color: var(--ink);
}
.message-row.user .message-bubble {
  background: var(--green);
  color: white;
  border-top-right-radius: 4px;
}
.message-sources { display: flex; flex-wrap: wrap; gap: 6px; }
.message-error { color: var(--danger); font-size: 13px; white-space: pre-wrap; }
.source-chip {
  font-size: 12px;
  color: var(--green);
  background: var(--primary-soft);
  padding: 3px 10px;
  border-radius: 8px;
}

/* Typing indicator */
.typing-indicator {
  display: flex;
  gap: 5px;
  padding: 14px 16px;
}
.typing-indicator span {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--green);
  animation: typing 1.2s infinite;
}
.typing-indicator span:nth-child(2) { animation-delay: .2s; }
.typing-indicator span:nth-child(3) { animation-delay: .4s; }
@keyframes typing {
  0%, 60%, 100% { opacity: .3; transform: translateY(0); }
  30% { opacity: 1; transform: translateY(-4px); }
}

/* Handoff banner */
.handoff-banner {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 18px;
  border-radius:var(--radius-card);
  background: var(--warning-soft);
  border: 1px solid #f0dfad;
  margin-top: 4px;
}
.handoff-banner svg { width: 22px; height: 22px; color: #b8860b; flex-shrink: 0; }
.handoff-text { flex: 1; display: flex; flex-direction: column; gap: 2px; }
.handoff-text strong { font-size: 14px; color: var(--warning); }
.handoff-text span { font-size: 12px; color: var(--warning); }
.handoff-btn {
  padding: 8px 16px;
  border-radius:var(--radius-control);
  background: var(--green);
  color: white;
  font-size: 13px;
  white-space: nowrap;
  flex-shrink: 0;
}
.handoff-btn:hover { filter: brightness(1.1); }
.handoff-banner.manual {
  justify-content: center;
  background: transparent;
  border: 1px dashed var(--line);
  padding: 8px;
}
.handoff-banner.manual .handoff-btn { padding: 6px 14px; font-size: 12px; }

/* ===== Input area ===== */
.chat-input-area {
  flex-shrink: 0;
  padding: 12px 24px 16px;
  border-top: 1px solid var(--line);
}
.input-wrapper {
  max-width: 760px;
  margin: 0 auto;
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 6px 6px 6px 18px;
  border: 1px solid var(--line);
  border-radius:var(--radius-card);
  background: var(--surface-subtle);
  box-shadow: var(--shadow-sm);
  transition: border-color .15s;
}
.input-wrapper:focus-within { border-color: var(--green); }
.chat-textarea {
  flex: 1;
  border: 0;
  background: none;
  outline: none;
  resize: none;
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  color: var(--ink);
  min-width: 0;
  max-height: 160px;
  padding: 8px 0;
}
.chat-textarea::placeholder { color: var(--muted); }
.send-btn {
  padding: 10px 18px;
  border-radius:var(--radius-control);
  background: var(--green);
  color: white;
  font-weight: 500;
  font-size: 14px;
  white-space: nowrap;
  flex-shrink: 0;
  box-shadow: none;
}
.send-btn:hover:not(:disabled) { filter: brightness(1.09); }
.send-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid #ffffff55;
  border-top-color: white;
  border-radius: 50%;
  animation: spin .7s linear infinite;
  display: inline-block;
}
@keyframes spin { to { transform: rotate(360deg); } }
.input-hint {
  text-align: center;
  font-size: 11px;
  color: var(--muted);
  margin-top: 8px;
  max-width: 760px;
  margin-left: auto;
  margin-right: auto;
}

/* ===== Knowledge slide-over ===== */
.kb-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: #0f172a66;
}
.kb-panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 400px;
  background: var(--surface);
  border-left: 1px solid var(--line);
  box-shadow: var(--shadow-dialog);
  display: flex;
  flex-direction: column;
  animation: slideIn .2s ease;
}
@keyframes slideIn { from { transform: translateX(100%); } }
.kb-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px;
  border-bottom: 1px solid var(--line);
}
.kb-header h2 { display: flex; align-items: center; gap: 8px; font-size: 17px; }
.kb-header-actions { display: flex; gap: 4px; }
.kb-actions-bar {
  display: flex;
  gap: 8px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--line);
}
.kb-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: var(--radius-control);
  border: 1px solid var(--line);
  background: var(--surface);
  font-size: 13px;
}
.kb-btn.primary {
  background: var(--green);
  color: white;
  border-color: transparent;
}
.kb-list-scroll { flex: 1; overflow-y: auto; padding: 12px 16px; }
.kb-empty { text-align: center; color: var(--muted); padding: 40px 0; font-size: 13px; }
.kb-list { display: grid; gap: 8px; }
.kb-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-radius:var(--radius-card);
  border: 1px solid var(--line);
  background: var(--surface);
  transition: border-color .15s;
}
.kb-item:hover { border-color: var(--green); }
.kb-item-main { flex: 1; min-width: 0; cursor: pointer; }
.kb-item-title { font-size: 14px; font-weight: 600; margin-bottom: 4px; }
.kb-item-preview { font-size: 12px; color: var(--muted); line-height: 1.4; margin-bottom: 6px; }
.kb-item-meta { display: flex; gap: 6px; }
.kb-tag { font-size: 11px; color: var(--green); background: var(--primary-soft); padding: 2px 8px; border-radius: 6px; }
.kb-tag.off { color: var(--muted); background: var(--surface-hover); }
.kb-tag.muted { color: var(--muted); background: var(--surface-hover); }
.kb-item-actions { display: flex; gap: 2px; flex-shrink: 0; }
.kb-icon-btn {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  color: var(--muted);
}
.kb-icon-btn:hover { background: var(--surface-hover); color: var(--green); }
.kb-icon-btn.danger:hover { color: var(--danger); }
.hidden-input { display: none; }

/* ===== Modal ===== */
.modal-veil {
  position: fixed;
  inset: 0;
  background: #0f172a66;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}
.modal {
  background: var(--surface);
  border-radius:var(--radius-dialog);
  padding: 24px;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-dialog);
  width: 480px;
  max-width: 90vw;
  max-height: 85vh;
  overflow-y: auto;
}
.modal h2 { margin-bottom: 16px; }
.modal label { display: block; margin: 12px 0; }
.modal label span { font-size: 13px; color: var(--muted); font-weight: 500; }
.modal input, .modal textarea {
  width: 100%;
  margin-top: 6px;
  padding: 10px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--surface);
  font: inherit;
  color: var(--ink);
}
.modal textarea { resize: vertical; min-height: 120px; }
.modal .checkbox { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.modal .checkbox input { width: auto; margin: 0; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
.modal-actions button {
  padding: 9px 20px;
  border-radius: var(--radius-control);
  border: 1px solid var(--line);
  background: var(--surface);
}
.modal-actions button.primary {
  background: var(--green);
  color: white;
  border-color: transparent;
}

/* ===== Responsive ===== */
@media (max-width: 600px) {
  .chat-topbar { padding: 12px; flex-wrap: wrap; }
  .topbar-title { flex-basis:100%; }
  .topbar-actions { width:100%; }
  .welcome { padding: 28px 16px; }
  .welcome h1 { font-size: 22px; }
  .message-content { max-width: 88%; }
  .handoff-banner { flex-wrap: wrap; }
  .suggestion-grid { grid-template-columns: 1fr; }
  .message-list { padding: 0 16px; }
  .chat-input-area { padding: 10px 16px 14px; }
  .input-wrapper { border-radius:var(--radius-card); }
  .topbar-btn span { display: none; }
  .kb-panel { width: 100%; }
}
@media (prefers-reduced-transparency:reduce), (prefers-contrast:more) {
  .message-row.assistant .message-bubble { background: var(--surface-subtle); }
}
</style>
