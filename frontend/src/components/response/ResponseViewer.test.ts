import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import type { RunResult } from '@/types';

import ResponseViewer from './ResponseViewer.vue';

const result: RunResult = {
  id: 'result-1',
  runId: 'run-1',
  requestId: 'request-1',
  request: { name: 'Long response', method: 'GET', url: 'https://example.test', headers: [] },
  response: {
    statusCode: 200,
    status: '200 OK',
    headers: [],
    body: JSON.stringify({ value: 'a'.repeat(200) }),
    bodyBytes: 212,
    truncated: false,
    contentType: 'application/json',
  },
  assertionResults: [],
  durationMs: 12,
  status: 'passed',
  createdAt: new Date(2026, 11, 1).toISOString(),
};

describe('ResponseViewer', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('toggles wrapping for long response body lines', async () => {
    const wrapper = mount(ResponseViewer, { props: { result } });
    const toggle = wrapper.get('button.wrap-toggle');
    const body = wrapper.get('pre.body');

    expect(toggle.attributes('aria-pressed')).toBe('false');
    expect(body.classes()).not.toContain('wrap-lines');

    await toggle.trigger('click');

    expect(toggle.attributes('aria-pressed')).toBe('true');
    expect(toggle.classes()).toContain('active');
    expect(body.classes()).toContain('wrap-lines');
  });
});
