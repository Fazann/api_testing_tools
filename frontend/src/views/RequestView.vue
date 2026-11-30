<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';

import BaseButton from '@/components/base/BaseButton.vue';
import EmptyState from '@/components/base/EmptyState.vue';
import TabBar from '@/components/base/TabBar.vue';
import RequestEditor from '@/components/request/RequestEditor.vue';
import RequestTabs from '@/components/request/RequestTabs.vue';
import ResponseViewer from '@/components/response/ResponseViewer.vue';
import SocketConsole from '@/components/socket/SocketConsole.vue';
import { useAsyncAction } from '@/composables/useAsyncAction';
import { isSocket } from '@/services/socket';
import { useRunner } from '@/stores/runner';
import { useUi } from '@/stores/ui';
import { useWorkspace } from '@/stores/workspace';

const ws = useWorkspace();
const ui = useUi();
const { run } = useAsyncAction();
const runner = useRunner();

const split = ref<HTMLElement | null>(null);
const divider = ref<HTMLElement | null>(null);
const topHeight = ref<number | null>(null);
const splitPercent = ref(50);
const resizing = ref(false);

const MIN_REQUEST_HEIGHT = 200;
const MIN_RESPONSE_HEIGHT = 160;
const KEYBOARD_STEP = 24;

let dragStartY = 0;
let dragStartTop = 0;
let dragTotal = 0;
let previousCursor = '';
let previousUserSelect = '';

function paneMeasurements() {
  const handle = divider.value;
  const requestPane = handle?.previousElementSibling as HTMLElement | null;
  const responsePane = handle?.nextElementSibling as HTMLElement | null;
  if (!requestPane || !responsePane) return null;
  const requestHeight = requestPane.getBoundingClientRect().height;
  const responseHeight = responsePane.getBoundingClientRect().height;
  const total = requestHeight + responseHeight;
  return total > 0 ? { requestHeight, total } : null;
}

function resizeRequestPane(height: number, total: number) {
  const min = Math.min(MIN_REQUEST_HEIGHT, total);
  const max = Math.max(min, total - MIN_RESPONSE_HEIGHT);
  topHeight.value = Math.min(max, Math.max(min, height));
  splitPercent.value = Math.round((topHeight.value / total) * 100);
}

function onPointerMove(event: PointerEvent) {
  resizeRequestPane(dragStartTop + event.clientY - dragStartY, dragTotal);
}

function stopResize() {
  if (!resizing.value) return;
  resizing.value = false;
  window.removeEventListener('pointermove', onPointerMove);
  window.removeEventListener('pointerup', stopResize);
  window.removeEventListener('pointercancel', stopResize);
  document.body.style.cursor = previousCursor;
  document.body.style.userSelect = previousUserSelect;
}

function startResize(event: PointerEvent) {
  if (event.button !== 0) return;
  const measurement = paneMeasurements();
  if (!measurement) return;
  event.preventDefault();
  dragStartY = event.clientY;
  dragStartTop = measurement.requestHeight;
  dragTotal = measurement.total;
  resizing.value = true;
  previousCursor = document.body.style.cursor;
  previousUserSelect = document.body.style.userSelect;
  document.body.style.cursor = 'row-resize';
  document.body.style.userSelect = 'none';
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', stopResize);
  window.addEventListener('pointercancel', stopResize);
}

function resetSplit() {
  topHeight.value = null;
  splitPercent.value = 50;
}

function onDividerKeydown(event: KeyboardEvent) {
  const measurement = paneMeasurements();
  if (!measurement) return;
  const current = topHeight.value ?? measurement.requestHeight;
  let next: number | null = null;
  if (event.key === 'ArrowUp') next = current - KEYBOARD_STEP;
  if (event.key === 'ArrowDown') next = current + KEYBOARD_STEP;
  if (event.key === 'Home') next = MIN_REQUEST_HEIGHT;
  if (event.key === 'End') next = measurement.total - MIN_RESPONSE_HEIGHT;
  if (next === null) return;
  event.preventDefault();
  resizeRequestPane(next, measurement.total);
}

onBeforeUnmount(stopResize);

// Socket requests show their live console and the result of the last test run in tabs.
const socket = computed(() => !!ws.draft && isSocket(ws.draft.kind));
const socketTab = ref<'console' | 'result'>('console');
const socketTabs = computed(() => [
  { id: 'console' as const, label: 'Console' },
  { id: 'result' as const, label: 'Test result', disabled: !ws.currentResult },
]);
watch(
  () => ws.currentResult?.id,
  (id) => (socketTab.value = id ? 'result' : 'console'),
);
watch(
  () => ws.draft?.id,
  () => (socketTab.value = 'console'),
);

async function quickStart() {
  const name = await ui.prompt({ title: 'New collection', value: 'My API tests', confirmLabel: 'Create' });
  if (!name) return;
  await run(async () => {
    const c = await ws.createCollection(name);
    await ws.createRequest(c.id);
  });
}
</script>

<template>
  <EmptyState
    v-if="!ws.draft"
    class="welcome"
    :title="ws.collections.length ? 'Select a request' : 'Welcome to API test kits'"
  >
    <p v-if="!ws.collections.length">
      Test HTTP APIs locally, check business rules — not just status codes — and catch regressions by comparing
      responses with an approved baseline. Everything is stored on this computer. No account needed.
    </p>
    <p v-else>Choose a request in the sidebar, or create a new one from a collection's ⋯ menu.</p>
    <ol v-if="!ws.collections.length" class="steps">
      <li>Create an <strong>environment</strong> with <code>base_url</code> and a secret <code>token</code>.</li>
      <li>Create a <strong>collection</strong> and add requests with tests.</li>
      <li>Send against a known-good environment and <strong>approve a baseline</strong>.</li>
      <li>After code or config changes, <strong>run the collection</strong> and review differences.</li>
    </ol>
    <template #actions>
      <BaseButton variant="primary" @click="quickStart">Create collection</BaseButton>
      <BaseButton @click="ui.view = 'environments'">Set up environments</BaseButton>
    </template>
  </EmptyState>
  <div v-else ref="split" class="split" :class="{ resizing }">
    <RequestTabs />
    <RequestEditor class="top" :style="topHeight === null ? undefined : { flex: `0 0 ${topHeight}px` }" />
    <div
      ref="divider"
      class="pane-divider"
      role="separator"
      aria-label="Resize request and response panels"
      aria-orientation="horizontal"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="splitPercent"
      tabindex="0"
      title="Drag to resize request and response panels. Double-click to reset."
      @pointerdown="startResize"
      @dblclick="resetSplit"
      @keydown="onDividerKeydown"
    >
      <span aria-hidden="true" />
    </div>
    <div class="bottom">
      <TabBar v-if="socket" v-model="socketTab" class="socket-tabs" :tabs="socketTabs" />
      <EmptyState v-if="runner.sendingOp && runner.sendingRequestId === ws.draft.id">
        <p>
          {{ socket ? 'Running the test…' : 'Sending…' }}
          <BaseButton small @click="runner.cancelSend()">Cancel (Esc)</BaseButton>
        </p>
      </EmptyState>
      <SocketConsole v-else-if="socket && socketTab === 'console'" :request="ws.draft" />
      <ResponseViewer v-else-if="ws.currentResult" :result="ws.currentResult" :request-id="ws.draft.id" allow-approve />
      <EmptyState v-else small>
        <p v-if="socket">Press <strong>Run test</strong> (Ctrl+Enter) to connect and run the test steps.</p>
        <p v-else>Press <strong>Send</strong> (Ctrl+Enter) to run this request and its tests.</p>
      </EmptyState>
    </div>
  </div>
</template>

<style scoped>
.welcome {
  flex: 1;
}
.steps {
  text-align: left;
  max-width: 460px;
  margin: 0;
  padding-left: 20px;
}
.steps li {
  margin: 4px 0;
}
.split {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.top {
  flex: 1 1 50%;
  min-height: 200px;
}
.pane-divider {
  position: relative;
  z-index: 2;
  flex: 0 0 9px;
  cursor: row-resize;
  touch-action: none;
  outline: none;
}
.pane-divider::before {
  content: '';
  position: absolute;
  inset: 4px 0;
  background: var(--line);
}
.pane-divider span {
  position: absolute;
  top: 2px;
  left: 50%;
  width: 36px;
  height: 5px;
  border-radius: 999px;
  background: var(--line);
  transform: translateX(-50%);
  opacity: 0;
  transition:
    opacity 120ms ease,
    background 120ms ease;
}
.pane-divider:hover span,
.pane-divider:focus-visible span,
.resizing .pane-divider span {
  opacity: 1;
  background: var(--accent);
}
.pane-divider:focus-visible::before,
.resizing .pane-divider::before {
  background: var(--accent);
}
.socket-tabs {
  padding: 0 12px;
}
.bottom {
  flex: 1 1 50%;
  min-height: 160px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
</style>
