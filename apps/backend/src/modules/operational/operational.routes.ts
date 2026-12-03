import { Router } from 'express';
import { createAnnouncementSchema } from '@smp/shared';
import { db } from '../../database/knex.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/error.js';
import { writeAuditLog } from '../../utils/audit.js';
import { sendSuccess } from '../../utils/response.js';

export const operationalRouter = Router();
operationalRouter.use(requireAuth);

operationalRouter.get('/announcements', async (req, res, next) => {
  try {
    const qb = db('announcements')
      .join('users', 'users.id', 'announcements.created_by')
      .whereNotNull('announcements.published_at')
      .select('announcements.*', 'users.name as author_name')
      .orderBy([
        { column: 'announcements.is_pinned', order: 'desc' },
        { column: 'announcements.published_at', order: 'desc' },
      ])
      .limit(50);

    if (req.user!.roles.includes('guardian') && !req.user!.roles.includes('admin')) {
      qb.whereIn('announcements.target_audience', ['all', 'guardians', 'grade', 'class']);
    } else if (req.user!.roles.includes('teacher') && !req.user!.roles.includes('admin')) {
      qb.whereIn('announcements.target_audience', ['all', 'teachers', 'grade', 'class']);
    }

    const rows = await qb;
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

operationalRouter.post(
  '/announcements',
  requireRole('admin'),
  validateBody(createAnnouncementSchema),
  async (req, res, next) => {
    try {
      const data = req.body;
      const [id] = await db('announcements').insert({
        title: data.title,
        content: data.content,
        target_audience: data.targetAudience,
        target_grade_level_id: data.targetGradeLevelId ?? null,
        target_class_id: data.targetClassId ?? null,
        is_pinned: data.isPinned,
        published_at: data.publishNow ? db.fn.now() : null,
        created_by: req.user!.id,
      });

      await writeAuditLog({
        action: 'CREATE_ANNOUNCEMENT',
        entityType: 'announcements',
        entityId: id,
        after: data,
        req,
      });

      sendSuccess(res, { id }, 'Pengumuman berhasil dipublikasikan', 201);
    } catch (err) {
      next(err);
    }
  }
);

operationalRouter.delete('/announcements/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await db('announcements').where({ id }).delete();
    await writeAuditLog({ action: 'DELETE_ANNOUNCEMENT', entityType: 'announcements', entityId: id, req });
    sendSuccess(res, null, 'Pengumuman dihapus');
  } catch (err) {
    next(err);
  }
});

operationalRouter.get('/audit-logs', requireRole('admin'), async (req, res, next) => {
  try {
    const limit = Math.min(200, Number(req.query.limit || 100));
    const rows = await db('audit_logs')
      .leftJoin('users', 'users.id', 'audit_logs.actor_user_id')
      .select('audit_logs.*', 'users.name as actor_name', 'users.email as actor_email')
      .orderBy('audit_logs.created_at', 'desc')
      .limit(limit);

    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});
