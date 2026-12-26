import type { HelpdeskApi } from './ports';
import { createMockApi } from './mock';
import { createHttpApi } from './http';

export interface ApiConfig {
  mode: 'mock' | 'http';
  baseUrl: string;
  timeoutMs: number;
  mockLatency: 'off' | 'fast' | 'realistic' | 'slow';
}

export function createApi(config: ApiConfig): HelpdeskApi {
  if (config.mode === 'http') {
    return createHttpApi({ baseUrl: config.baseUrl, timeoutMs: config.timeoutMs });
  }
  return createMockApi({ latency: config.mockLatency });
}
