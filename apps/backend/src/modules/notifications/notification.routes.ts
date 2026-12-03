import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { db } from '../../database/knex.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/error.js';
import { sendSuccess } from '../../utils/response.js';

export const notificationRouter = Router();
notificationRouter.use(requireAuth);

notificationRouter.get('/notifications', async (req, res, next) => {
  try {
    const rows = await db('notifications')
      .where({ user_id: req.user!.id })
      .orderBy('created_at', 'desc')
      .limit(50);

    const unreadCountRow = await db('notifications')
      .where({ user_id: req.user!.id })
      .whereNull('read_at')
      .count('* as cnt')
      .first();

    sendSuccess(res, {
      notifications: rows,
      unreadCount: Number(unreadCountRow?.cnt || 0),
      vapidPublicKey: env.VAPID_PUBLIC_KEY || null,
    });
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch('/notifications/:id/read', async (req, res, next) => {
  try {
    await db('notifications')
      .where({ id: Number(req.params.id), user_id: req.user!.id })
      .whereNull('read_at')
      .update({ read_at: db.fn.now() });
    sendSuccess(res, null, 'Notifikasi ditandai sudah dibaca');
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/notifications/read-all', async (req, res, next) => {
  try {
    await db('notifications')
      .where({ user_id: req.user!.id })
      .whereNull('read_at')
      .update({ read_at: db.fn.now() });
    sendSuccess(res, null, 'Semua notifikasi ditandai sudah dibaca');
  } catch (err) {
    next(err);
  }
});

const pushSubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(10),
    auth: z.string().min(5),
  }),
});

notificationRouter.post('/push-subscriptions', validateBody(pushSubscribeSchema), async (req, res, next) => {
  try {
    const { endpoint, keys } = req.body;
    await db('push_subscriptions')
      .insert({
        user_id: req.user!.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: req.get('user-agent')?.slice(0, 255) ?? null,
      })
      .onConflict('endpoint')
      .merge({
        user_id: req.user!.id,
        p256dh: keys.p256dh,
        auth: keys.auth,
        revoked_at: null,
      });

    sendSuccess(res, null, 'Langganan Web Push tersimpan', 201);
  } catch (err) {
    next(err);
  }
});
