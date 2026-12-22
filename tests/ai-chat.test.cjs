const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const vue = require('vue')

function chat(streamRequest) {
  const source = fs.readFileSync(path.join(__dirname, '../src/AiChat.vue'), 'utf8')
    .split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm, '')
  const compiled = ts.transpile(source + '\nreturn { send, messages, loading, sending };', {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS
  })
  const context = { ...vue, onMounted: () => {}, onUnmounted: () => {}, nextTick: fn => fn(),
    defineProps: () => ({ streamRequest }), defineEmits: () => () => {}, ElMessage: {}, ElMessageBox: {} }
  return new Function(...Object.keys(context), compiled)(...Object.values(context))
}

test('partial answers keep text and display an upstream error', async () => {
  const view = chat(async (_path, _payload, emit) => {
    emit('delta', { text: 'Partial answer' })
    emit('error', { message: 'Generation failed' })
  })
  await view.send('Question')
  assert.equal(view.messages.value[1].content, 'Partial answer')
  assert.equal(view.messages.value[1].error, 'Generation failed')
  assert.equal(view.loading.value, false)
  assert.equal(view.sending.value, false)
})

test('transport failure after partial output is visible', async () => {
  const view = chat(async (_path, _payload, emit) => {
    emit('delta', { text: 'Partial answer' })
    throw new Error('Connection lost')
  })
  await view.send('Question')
  assert.equal(view.messages.value[1].error, 'Connection lost')
})

test('failure before the first delta is visible', async () => {
  const view = chat(async () => { throw new Error('Service unavailable') })
  await view.send('Question')
  assert.equal(view.messages.value[1].error, 'Service unavailable')
})

test('successful streaming has no failure marker', async () => {
  const view = chat(async (_path, _payload, emit) => {
    emit('delta', { text: 'Complete answer' })
    emit('done', {})
  })
  await view.send('Question')
  assert.equal(view.messages.value[1].content, 'Complete answer')
  assert.equal(view.messages.value[1].error, undefined)
})
