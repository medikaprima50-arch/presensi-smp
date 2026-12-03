import webpush from 'web-push';
import type { Knex } from 'knex';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { db } from '../../database/knex.js';

let vapidConfigured = false;
if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  vapidConfigured = true;
}

export interface QueueNotificationInput {
  eventKey: string;
  userId: number;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

/**
 * Menyimpan in-app notification dan outbox event di MySQL dalam transaksi yang sama.
 * Menggunakan event_key unik untuk mencegah notifikasi ganda.
 */
export async function enqueueNotificationInTrx(
  trx: Knex.Transaction,
  input: QueueNotificationInput
): Promise<void> {
  const existing = await trx('notification_outbox').where({ event_key: input.eventKey }).first();
  if (existing) {
    return; // Idempotent
  }

  const [notificationId] = await trx('notifications').insert({
    user_id: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    data_json: input.data ? JSON.stringify(input.data) : null,
  });

  await trx('notification_outbox').insert({
    event_key: input.eventKey,
    notification_id: notificationId,
    user_id: input.userId,
    payload_json: JSON.stringify({
      title: input.title,
      body: input.body,
      type: input.type,
      data: input.data ?? {},
    }),
    status: 'pending',
    attempts: 0,
    max_attempts: 5,
    next_attempt_at: trx.fn.now(),
  });
}

/**
 * Memproses outbox yang pending untuk mengirim Web Push.
 * Kegagalan push tidak membatalkan transaksi presensi yang sudah commit.
 */
export async function processNotificationOutboxBatch(limit = 20): Promise<number> {
  const jobs = await db('notification_outbox')
    .whereIn('status', ['pending', 'failed'])
    .andWhere('attempts', '<', db.ref('max_attempts'))
    .andWhere('next_attempt_at', '<=', db.fn.now())
    .orderBy('id', 'asc')
    .limit(limit);

  let processed = 0;

  for (const job of jobs) {
    const claimed = await db('notification_outbox')
      .where({ id: job.id })
      .whereIn('status', ['pending', 'failed'])
      .update({ status: 'processing' });

    if (!claimed) continue;

    try {
      const subscriptions = await db('push_subscriptions')
        .where({ user_id: job.user_id })
        .whereNull('revoked_at');

      if (vapidConfigured && subscriptions.length > 0) {
        const payload = typeof job.payload_json === 'string' ? job.payload_json : JSON.stringify(job.payload_json);

        for (const sub of subscriptions) {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              payload
            );
          } catch (pushErr: unknown) {
            const statusCode = (pushErr as { statusCode?: number })?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              await db('push_subscriptions').where({ id: sub.id }).update({ revoked_at: db.fn.now() });
            } else {
              throw pushErr;
            }
          }
        }
      }

      await db('notification_outbox').where({ id: job.id }).update({
        status: 'sent',
        attempts: job.attempts + 1,
        sent_at: db.fn.now(),
        last_error: null,
      });
      processed++;
    } catch (err) {
      const attempts = job.attempts + 1;
      const backoffSeconds = Math.min(3600, 30 * Math.pow(2, attempts));
      const message = err instanceof Error ? err.message : 'Push delivery failed';
      logger.warn({ err, outboxId: job.id, attempts }, 'Outbox push delivery failed, scheduling retry');

      await db('notification_outbox').where({ id: job.id }).update({
        status: 'failed',
        attempts,
        last_error: message.slice(0, 1000),
        next_attempt_at: db.raw('DATE_ADD(NOW(), INTERVAL ? SECOND)', [backoffSeconds]),
      });
    }
  }

  return processed;
}
