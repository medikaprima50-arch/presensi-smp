import type { Request } from 'express';
import type { Knex } from 'knex';
import { db } from '../database/knex.js';

interface AuditInput {
  actorUserId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
  req?: Request;
  trx?: Knex.Transaction;
}

export async function writeAuditLog(input: AuditInput): Promise<void> {
  const executor = input.trx ?? db;
  await executor('audit_logs').insert({
    actor_user_id: input.actorUserId ?? input.req?.user?.id ?? null,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId !== undefined && input.entityId !== null ? String(input.entityId) : null,
    before_json: input.before !== undefined ? JSON.stringify(input.before) : null,
    after_json: input.after !== undefined ? JSON.stringify(input.after) : null,
    ip_address: input.req?.ip ?? null,
    user_agent: input.req?.get('user-agent')?.slice(0, 255) ?? null,
  });
}
