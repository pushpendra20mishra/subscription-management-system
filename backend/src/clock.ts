import type { Pool } from 'pg';
import { addDays } from '@/domain/dates.js';
import type { Clock } from '@/types/requests.js';
import type { IsoDate } from '@/types/common.js';
import { toIsoDate } from '@/utils/dates.js';

export class SimulatedClock implements Clock {
  constructor(private readonly db: Pool) {}

  async today(): Promise<IsoDate> {
    const result = await this.db.query<{ as_of_date: Date | string }>(
      'SELECT as_of_date FROM simulation_clock WHERE id = 1',
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Simulation clock is not initialized');
    }
    return toIsoDate(row.as_of_date);
  }

  async setToday(date: IsoDate): Promise<void> {
    await this.db.query('UPDATE simulation_clock SET as_of_date = $1 WHERE id = 1', [date]);
  }

  async advanceDays(days: number): Promise<IsoDate> {
    if (!Number.isInteger(days) || days < 0) {
      throw new Error('days must be a non-negative integer');
    }
    const next = addDays(await this.today(), days);
    await this.setToday(next);
    return next;
  }
}
