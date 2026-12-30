import type { ApiErrorBody } from '@/types/api';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const inflightGets = new Map<string, Promise<unknown>>();

async function executeRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const body = (await response.json().catch(() => ({}))) as T & ApiErrorBody;

  if (!response.ok) {
    throw new ApiError(body.error?.message ?? 'Request failed', response.status);
  }

  return body;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const method = init?.method?.toUpperCase() ?? 'GET';
  if (method !== 'GET') {
    return executeRequest<T>(path, init);
  }

  const pending = inflightGets.get(path);
  if (pending) {
    return pending as Promise<T>;
  }

  const request = executeRequest<T>(path, init).finally(() => {
    inflightGets.delete(path);
  });
  inflightGets.set(path, request);
  return request;
}

export function jsonHeaders(idempotencyKey?: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
  };
}
