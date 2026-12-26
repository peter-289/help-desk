import type { HelpdeskApi } from './ports';
import { createMockApi } from './mock';
import { createHttpApi } from './http';

export interface ApiConfig {
  mode: 'mock' | 'http';
  baseUrl: string;
  timeoutMs: number;
  mockLatency: 'off' | 'fast' | 'realistic' | 'slow';
}

export function normalizeHttpBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, '');
  if (trimmed === '/v1' || trimmed === '') {
    return '';
  }
  if (trimmed.endsWith('/v1')) {
    return trimmed.slice(0, -3);
  }
  return trimmed;
}

export function createApi(config: ApiConfig): HelpdeskApi {
  if (config.mode === 'http') {
    return createHttpApi({
      baseUrl: normalizeHttpBaseUrl(config.baseUrl),
      timeoutMs: config.timeoutMs,
    });
  }
  return createMockApi({ latency: config.mockLatency });
}
