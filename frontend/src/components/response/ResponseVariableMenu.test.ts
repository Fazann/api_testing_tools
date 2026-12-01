import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useEnvironments } from '@/stores/environments';
import { useUi } from '@/stores/ui';
import type { Environment, RunResult } from '@/types';

import ResponseVariableMenu from './ResponseVariableMenu.vue';
import ResponseViewer from './ResponseViewer.vue';

function environment(): Environment {
  return {
    id: 'env1',
    name: 'Local',
    protected: false,
    variables: [
      { key: 'token', value: 'old', secret: true, enabled: true },
      { key: 'order_id', value: '1', secret: false, enabled: false },
    ],
  };
}

function setupEnvironment() {
  const pinia = createPinia();
  setActivePinia(pinia);
  const envs = useEnvironments();
  envs.list = [environment()];
  envs.selectedId = 'env1';
  return { pinia, envs };
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('ResponseVariableMenu', () => {
  it('copies the response value and closes the menu', async () => {
    const { pinia } = setupEnvironment();
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const wrapper = mount(ResponseVariableMenu, {
      props: { x: 20, y: 30, value: 'ord-42', suggestedName: 'order_id' },
      global: { plugins: [pinia], stubs: { Teleport: true } },
    });

    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Copy value')!
      .trigger('click');
    await flushPromises();

    expect(writeText).toHaveBeenCalledWith('ord-42');
    const toasts = useUi().toasts;
    expect(toasts[toasts.length - 1]).toMatchObject({ text: 'Copied response value', kind: 'success' });
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('reports when the response value cannot be copied', async () => {
    const { pinia } = setupEnvironment();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) },
      configurable: true,
    });
    const wrapper = mount(ResponseVariableMenu, {
      props: { x: 20, y: 30, value: 'ord-42', suggestedName: 'order_id' },
      global: { plugins: [pinia], stubs: { Teleport: true } },
    });

    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Copy value')!
      .trigger('click');
    await flushPromises();

    const toasts = useUi().toasts;
    expect(toasts[toasts.length - 1]).toMatchObject({ text: 'Clipboard is not available', kind: 'error' });
    expect(wrapper.emitted('close')).toBeUndefined();
  });

  it('flips above a response field near the bottom and stays inside the viewport', async () => {
    const { pinia } = setupEnvironment();
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('response-variable-menu')) {
        return { width: 280, height: 240 } as DOMRect;
      }
      return { width: 0, height: 0 } as DOMRect;
    });
    const wrapper = mount(ResponseVariableMenu, {
      props: { x: 990, y: 580, value: '42', suggestedName: 'order_id' },
      global: { plugins: [pinia], stubs: { Teleport: true } },
    });
    await flushPromises();

    const menu = wrapper.find('.response-variable-menu');
    expect(menu.attributes('style')).toContain('left: 712px');
    expect(menu.attributes('style')).toContain('top: 332px');
  });

  it('sets the response value on an existing environment variable', async () => {
    const { pinia, envs } = setupEnvironment();
    const save = vi.spyOn(envs, 'save').mockImplementation(async (value) => value as Environment);
    const wrapper = mount(ResponseVariableMenu, {
      props: { x: 20, y: 30, value: 'new-token', suggestedName: 'access_token' },
      global: { plugins: [pinia], stubs: { Teleport: true } },
    });

    await wrapper
      .findAll('button')
      .find((button) => button.text().includes('token'))!
      .trigger('click');
    await flushPromises();

    const saved = save.mock.calls[0][0] as Environment;
    expect(saved.variables[0]).toEqual({ key: 'token', value: 'new-token', secret: true, enabled: true });
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('creates a variable using the response field name', async () => {
    const { pinia, envs } = setupEnvironment();
    const save = vi.spyOn(envs, 'save').mockImplementation(async (value) => value as Environment);
    const wrapper = mount(ResponseVariableMenu, {
      props: { x: 20, y: 30, value: 'ord-42', suggestedName: 'order id' },
      global: { plugins: [pinia], stubs: { Teleport: true } },
    });

    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'New variable…')!
      .trigger('click');
    expect(useUi().dialog?.value).toBe('order_id');
    useUi().closeDialog('created_order_id');
    await flushPromises();

    const saved = save.mock.calls[0][0] as Environment;
    expect(saved.variables[saved.variables.length - 1]).toEqual({
      key: 'created_order_id',
      value: 'ord-42',
      secret: false,
      enabled: true,
    });
  });
});

describe('ResponseViewer response variables', () => {
  it('opens the variable menu for a right-clicked JSON value', async () => {
    const { pinia } = setupEnvironment();
    const result: RunResult = {
      id: 'result1',
      runId: 'run1',
      requestId: 'request1',
      request: { name: 'Order', method: 'GET', url: 'http://local/order', headers: [] },
      response: {
        statusCode: 200,
        status: '200 OK',
        headers: [],
        body: '{"order_id":"ord-42","count":3}',
        bodyBytes: 31,
        truncated: false,
        contentType: 'application/json',
      },
      assertionResults: [],
      durationMs: 12,
      status: 'passed',
      createdAt: '2026-11-30T00:00:00Z',
    };
    const wrapper = mount(ResponseViewer, {
      props: { result },
      global: { plugins: [pinia], stubs: { Teleport: true } },
    });
    const orderValue = wrapper.findAll('.json-value').find((token) => token.text() === '"ord-42"')!;

    await orderValue.trigger('contextmenu', { clientX: 40, clientY: 50 });

    const menu = wrapper.findComponent(ResponseVariableMenu);
    expect(menu.exists()).toBe(true);
    expect(menu.props()).toMatchObject({ value: 'ord-42', suggestedName: 'order_id', x: 40, y: 50 });
  });
});
