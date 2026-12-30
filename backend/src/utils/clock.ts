import type { Pool } from 'pg';
import type { Clock } from '@/types/requests.js';
import type { IsoDate, Queryable } from '@/types/common.js';
import { toIsoDate } from '@/utils/dates.js';

export class SimulatedClock implements Clock {
  constructor(private readonly db: Pool) {}

  async today(db: Queryable = this.db): Promise<IsoDate> {
    const result = await db.query<{ as_of_date: Date | string }>(
      'SELECT as_of_date FROM simulation_clock WHERE id = 1',
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Simulation clock is not initialized');
    }
    return toIsoDate(row.as_of_date);
  }

  async lock(db: Queryable): Promise<IsoDate> {
    const result = await db.query<{ as_of_date: Date | string }>(
      'SELECT as_of_date FROM simulation_clock WHERE id = 1 FOR UPDATE',
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Simulation clock is not initialized');
    }
    return toIsoDate(row.as_of_date);
  }

  async setToday(date: IsoDate, db: Queryable = this.db): Promise<void> {
    await db.query('UPDATE simulation_clock SET as_of_date = $1 WHERE id = 1', [date]);
  }

  async advanceDays(days: number, db: Queryable = this.db): Promise<IsoDate> {
    if (!Number.isInteger(days) || days < 0) {
      throw new Error('days must be a non-negative integer');
    }
    const result = await db.query<{ as_of_date: Date | string }>(
      `UPDATE simulation_clock
       SET as_of_date = as_of_date + $1::integer
       WHERE id = 1
       RETURNING as_of_date`,
      [days],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Simulation clock is not initialized');
    }
    return toIsoDate(row.as_of_date);
  }
}
