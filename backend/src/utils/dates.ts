import type { IsoDate } from '@/types/common.js';

export function toIsoDate(value: Date | string): IsoDate {
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  return value.toISOString().slice(0, 10);
}

export function toIsoTimestamp(value: Date | string): string {
  return typeof value === 'string' ? value : value.toISOString();
}

export function simulatedTimestamp(date: IsoDate): string {
  return `${date}T12:00:00.000Z`;
}

export function todayUtc(): IsoDate {
  return new Date().toISOString().slice(0, 10);
}
