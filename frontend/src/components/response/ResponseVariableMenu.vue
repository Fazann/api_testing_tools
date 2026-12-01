<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { useAsyncAction } from '@/composables/useAsyncAction';
import { useEnvironments } from '@/stores/environments';
import { useUi } from '@/stores/ui';
import type { Variable } from '@/types';
import { clone } from '@/utils/object';

const props = defineProps<{ x: number; y: number; value: string; suggestedName: string }>();
const emit = defineEmits<{ close: [] }>();
const envs = useEnvironments();
const ui = useUi();
const { busy: saving, run } = useAsyncAction();
const root = ref<HTMLElement | null>(null);
const left = ref(props.x);
const top = ref(props.y);

const variables = computed(() => envs.selected?.variables ?? []);
const style = computed(() => ({
  left: `${left.value}px`,
  top: `${top.value}px`,
}));

const VIEWPORT_MARGIN = 8;
const CURSOR_GAP = 8;

function placeMenu() {
  if (!root.value) return;
  const rect = root.value.getBoundingClientRect();
  const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - rect.width - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - rect.height - VIEWPORT_MARGIN);
  left.value = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN, props.x));

  // Prefer opening below the clicked value. Near the bottom, flip above it like a native context menu.
  const below = props.y + CURSOR_GAP;
  const preferredTop =
    below + rect.height <= window.innerHeight - VIEWPORT_MARGIN ? below : props.y - rect.height - CURSOR_GAP;
  top.value = Math.min(maxTop, Math.max(VIEWPORT_MARGIN, preferredTop));
}

function close() {
  emit('close');
}

async function copyValue() {
  try {
    await navigator.clipboard.writeText(props.value);
    ui.toast('Copied response value', 'success');
    close();
  } catch {
    ui.toast('Clipboard is not available', 'error');
  }
}

function onDocumentPointerDown(event: MouseEvent) {
  if (!root.value?.contains(event.target as Node)) close();
}

onMounted(() => {
  document.addEventListener('mousedown', onDocumentPointerDown);
  window.addEventListener('resize', close);
  nextTick(() => {
    placeMenu();
    root.value?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  });
});

watch(
  () => [props.x, props.y],
  () => nextTick(placeMenu),
);

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentPointerDown);
  window.removeEventListener('resize', close);
});

async function setVariable(name: string) {
  if (!envs.selected) return;
  const updated = clone(envs.selected);
  const existing = updated.variables.find((variable) => variable.key === name);
  const created = !existing;
  if (existing) {
    existing.value = props.value;
    existing.enabled = true;
  } else {
    const variable: Variable = {
      key: name,
      value: props.value,
      secret: /token|secret|password|key/i.test(name),
      enabled: true,
    };
    updated.variables.push(variable);
  }
  const saved = await run(() => envs.save(updated));
  if (!saved) return;
  ui.toast(`${created ? 'Created' : 'Updated'} {{${name}}} in ${updated.name}`, 'success');
  close();
}

function validVariableName(value: string) {
  let name = value.trim().replace(/[^A-Za-z0-9_.-]/g, '_');
  if (!/^[A-Za-z_]/.test(name)) name = `_${name}`;
  return name.slice(0, 128) || 'response_value';
}

async function createVariable() {
  const name = await ui.prompt({
    title: 'Create variable from response',
    message: `Save this value in ${envs.selected?.name ?? 'an environment'}.`,
    value: validVariableName(props.suggestedName),
    confirmLabel: 'Create',
  });
  if (!name) return;
  await setVariable(validVariableName(name));
}

function openEnvironments() {
  ui.view = 'environments';
  close();
}
</script>

<template>
  <Teleport to="body">
    <div
      ref="root"
      class="response-variable-menu"
      :style="style"
      role="menu"
      aria-label="Set response value as variable"
      @keydown.esc.stop="close"
    >
      <p class="menu-title">Set value as variable</p>
      <button class="copy" role="menuitem" @click="copyValue">Copy value</button>
      <template v-if="envs.selected">
        <p class="scope">{{ envs.selected.name }}</p>
        <div v-if="variables.length" class="variable-list">
          <button
            v-for="variable in variables"
            :key="variable.key"
            role="menuitem"
            :disabled="saving"
            @click="setVariable(variable.key)"
          >
            <code>{{ variable.key }}</code>
            <span v-if="variable.secret" class="muted">Secret</span>
          </button>
        </div>
        <p v-else class="empty muted">No variables in this environment</p>
        <button class="create" role="menuitem" :disabled="saving" @click="createVariable">New variable…</button>
      </template>
      <template v-else>
        <p class="empty muted">Select an environment before saving a response value.</p>
        <button role="menuitem" @click="openEnvironments">Open environments</button>
      </template>
    </div>
  </Teleport>
</template>

<style scoped>
.response-variable-menu {
  position: fixed;
  z-index: 80;
  width: 280px;
  max-height: calc(100vh - 16px);
  overflow-y: auto;
  padding: 5px;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow-md);
}
.menu-title,
.scope,
.empty {
  margin: 0;
  padding: 6px 10px;
}
.menu-title {
  font-weight: 600;
}
.scope {
  color: var(--fg-muted);
  font-size: 12px;
  border-top: 1px solid var(--line);
}
.copy {
  border-top: 1px solid var(--line);
  border-radius: 0;
}
.variable-list {
  max-height: 220px;
  overflow: auto;
}
button {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 10px;
  text-align: left;
  border: 0;
  background: transparent;
}
button:hover:not(:disabled),
button:focus-visible {
  background: var(--bg-muted);
}
.create {
  margin-top: 4px;
  border-top: 1px solid var(--line);
  border-radius: 0;
}
</style>
