import { Router } from 'express';
import { createLeaveRequestSchema, reviewLeaveRequestSchema } from '@smp/shared';
import { db } from '../../database/knex.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/error.js';
import { writeAuditLog } from '../../utils/audit.js';
import { getSchoolLocalDateParts } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/response.js';
import { enqueueNotificationInTrx, processNotificationOutboxBatch } from '../notifications/notification.service.js';

export const parentRouter = Router();
parentRouter.use(requireAuth);

async function assertGuardianOwnsStudent(guardianId: number, studentId: number) {
  const link = await db('student_guardians').where({ guardian_id: guardianId, student_id: studentId }).first();
  if (!link) {
    throw new AppError(403, 'FORBIDDEN_STUDENT', 'Anda tidak memiliki akses ke data siswa ini');
  }
}

parentRouter.get('/parent/children', requireRole('guardian'), async (req, res, next) => {
  try {
    const guardianId = req.user!.guardianId;
    if (!guardianId) throw new AppError(403, 'NOT_A_GUARDIAN', 'Profil wali murid tidak ditemukan');

    const { dateStr } = getSchoolLocalDateParts();

    const children = await db('student_guardians')
      .join('students', 'students.id', 'student_guardians.student_id')
      .leftJoin('class_students', function () {
        this.on('class_students.student_id', 'students.id').andOnVal('class_students.status', 'active');
      })
      .leftJoin('classes', 'classes.id', 'class_students.class_id')
      .where('student_guardians.guardian_id', guardianId)
      .select(
        'students.*',
        'student_guardians.relationship',
        'student_guardians.is_primary',
        'classes.id as class_id',
        'classes.name as class_name'
      );

    // Fetch today's attendance for each child
    const childIds = children.map((c) => c.id);
    const todayRecords = childIds.length
      ? await db('attendance_records')
          .join('attendance_sessions', 'attendance_sessions.id', 'attendance_records.session_id')
          .leftJoin('class_schedules', 'class_schedules.id', 'attendance_sessions.schedule_id')
          .leftJoin('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
          .leftJoin('subjects', 'subjects.id', 'teacher_assignments.subject_id')
          .whereIn('attendance_records.student_id', childIds)
          .andWhere('attendance_sessions.attendance_date', dateStr)
          .select(
            'attendance_records.*',
            'attendance_sessions.session_type',
            'attendance_sessions.attendance_date',
            'subjects.name as subject_name'
          )
      : [];

    const data = children.map((child) => ({
      ...child,
      todayAttendance: todayRecords.filter((r) => r.student_id === child.id),
    }));

    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

parentRouter.get('/parent/children/:id/attendance', requireRole('guardian'), async (req, res, next) => {
  try {
    const guardianId = req.user!.guardianId;
    if (!guardianId) throw new AppError(403, 'NOT_A_GUARDIAN', 'Profil wali murid tidak ditemukan');

    const studentId = Number(req.params.id);
    await assertGuardianOwnsStudent(guardianId, studentId);

    const { month } = req.query; // YYYY-MM
    const qb = db('attendance_records')
      .join('attendance_sessions', 'attendance_sessions.id', 'attendance_records.session_id')
      .join('classes', 'classes.id', 'attendance_sessions.class_id')
      .leftJoin('class_schedules', 'class_schedules.id', 'attendance_sessions.schedule_id')
      .leftJoin('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
      .leftJoin('subjects', 'subjects.id', 'teacher_assignments.subject_id')
      .where('attendance_records.student_id', studentId)
      .select(
        'attendance_records.*',
        'attendance_sessions.session_type',
        'attendance_sessions.attendance_date',
        'classes.name as class_name',
        'subjects.name as subject_name'
      )
      .orderBy('attendance_sessions.attendance_date', 'desc');

    if (month && typeof month === 'string' && /^\d{4}-\d{2}$/.test(month)) {
      qb.whereRaw('DATE_FORMAT(attendance_sessions.attendance_date, "%Y-%m") = ?', [month]);
    }

    const records = await qb.limit(200);
    sendSuccess(res, records);
  } catch (err) {
    next(err);
  }
});

parentRouter.get('/parent/leave-requests', requireRole('guardian'), async (req, res, next) => {
  try {
    const guardianId = req.user!.guardianId;
    if (!guardianId) throw new AppError(403, 'NOT_A_GUARDIAN', 'Profil wali murid tidak ditemukan');

    const rows = await db('leave_requests')
      .join('students', 'students.id', 'leave_requests.student_id')
      .join('student_guardians', 'student_guardians.student_id', 'students.id')
      .where('student_guardians.guardian_id', guardianId)
      .select('leave_requests.*', 'students.full_name as student_name', 'students.nis')
      .orderBy('leave_requests.created_at', 'desc');

    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

parentRouter.post(
  '/parent/leave-requests',
  requireRole('guardian'),
  validateBody(createLeaveRequestSchema),
  async (req, res, next) => {
    try {
      const guardianId = req.user!.guardianId;
      if (!guardianId) throw new AppError(403, 'NOT_A_GUARDIAN', 'Profil wali murid tidak ditemukan');

      const { studentId, leaveType, startDate, endDate, reason } = req.body;
      await assertGuardianOwnsStudent(guardianId, studentId);

      if (endDate < startDate) {
        throw new AppError(400, 'INVALID_DATE_RANGE', 'Tanggal selesai tidak boleh sebelum tanggal mulai');
      }

      const [id] = await db('leave_requests').insert({
        student_id: studentId,
        submitted_by: req.user!.id,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason,
        status: 'pending',
      });

      await writeAuditLog({
        action: 'CREATE_LEAVE_REQUEST',
        entityType: 'leave_requests',
        entityId: id,
        after: req.body,
        req,
      });

      sendSuccess(res, { id }, 'Pengajuan izin berhasil dikirim', 201);
    } catch (err) {
      next(err);
    }
  }
);

parentRouter.get('/leave-requests', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const { status } = req.query;
    const qb = db('leave_requests')
      .join('students', 'students.id', 'leave_requests.student_id')
      .join('users', 'users.id', 'leave_requests.submitted_by')
      .leftJoin('class_students', function () {
        this.on('class_students.student_id', 'students.id').andOnVal('class_students.status', 'active');
      })
      .leftJoin('classes', 'classes.id', 'class_students.class_id')
      .select(
        'leave_requests.*',
        'students.full_name as student_name',
        'students.nis',
        'classes.name as class_name',
        'users.name as submitted_by_name'
      )
      .orderBy('leave_requests.created_at', 'desc');

    if (status) qb.where('leave_requests.status', String(status));

    if (req.user!.roles.includes('teacher') && !req.user!.roles.includes('admin') && req.user!.teacherId) {
      qb.where('classes.homeroom_teacher_id', req.user!.teacherId);
    }

    const rows = await qb;
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

parentRouter.patch(
  '/leave-requests/:id/review',
  requireRole('admin', 'teacher'),
  validateBody(reviewLeaveRequestSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { status, reviewNote } = req.body;

      await db.transaction(async (trx) => {
        const leave = await trx('leave_requests').where({ id }).first();
        if (!leave) throw new AppError(404, 'LEAVE_NOT_FOUND', 'Pengajuan izin tidak ditemukan');
        if (leave.status !== 'pending') {
          throw new AppError(400, 'ALREADY_REVIEWED', 'Pengajuan izin sudah diproses sebelumnya');
        }

        await trx('leave_requests').where({ id }).update({
          status,
          reviewed_by: req.user!.id,
          reviewed_at: trx.fn.now(),
          review_note: reviewNote ?? null,
          updated_at: trx.fn.now(),
        });

        const student = await trx('students').where({ id: leave.student_id }).first();
        await enqueueNotificationInTrx(trx, {
          eventKey: `leave:${id}:${status}`,
          userId: leave.submitted_by,
          type: 'leave_reviewed',
          title: `Pengajuan Izin ${status === 'approved' ? 'Disetujui' : 'Ditolak'}`,
          body: `Pengajuan izin untuk ${student?.full_name || 'siswa'} (${leave.start_date} s.d. ${leave.end_date}) telah ${status === 'approved' ? 'disetujui' : 'ditolak'}.`,
          data: { leaveRequestId: id, status },
        });

        await writeAuditLog({
          action: 'REVIEW_LEAVE_REQUEST',
          entityType: 'leave_requests',
          entityId: id,
          before: { status: leave.status },
          after: { status, reviewNote },
          req,
          trx,
        });
      });

      void processNotificationOutboxBatch(10);
      sendSuccess(res, null, `Pengajuan izin ${status === 'approved' ? 'disetujui' : 'ditolak'}`);
    } catch (err) {
      next(err);
    }
  }
);
