import { mapPlan } from '@/helpers/db-mappers.js';
import type { PlanRecord } from '@/types/records.js';
import type { PlanRow } from '@/types/rows.js';
import type { Queryable } from '@/types/common.js';

export class PlansRepository {
  constructor(private readonly db: Queryable) {}

  async list(): Promise<PlanRecord[]> {
    const result = await this.db.query<PlanRow>(
      `SELECT id, name, monthly_price_cents, yearly_price_cents, project_limit, features_json, rank, sort_order
       FROM plans
       ORDER BY sort_order ASC`,
    );
    return result.rows.map(mapPlan);
  }

  async getById(id: string): Promise<PlanRecord | null> {
    const result = await this.db.query<PlanRow>(
      `SELECT id, name, monthly_price_cents, yearly_price_cents, project_limit, features_json, rank, sort_order
       FROM plans
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapPlan(row) : null;
  }
}
