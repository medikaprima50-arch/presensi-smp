import { Router } from 'express';
import {
  correctAttendanceSchema,
  createSessionSchema,
  manualAttendanceSchema,
  scanQrSchema,
} from '@smp/shared';
import { db } from '../../database/knex.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/error.js';
import { emitAttendanceUpdate } from '../../sockets/index.js';
import { writeAuditLog } from '../../utils/audit.js';
import { getSchoolLocalDateParts } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/response.js';
import { timeToSeconds } from './attendance.rules.js';
import {
  closeAttendanceSession,
  createAttendanceSession,
  recordManualAttendance,
  scanStudentQr,
} from './attendance.service.js';

export const attendanceRouter = Router();
attendanceRouter.use(requireAuth);

attendanceRouter.get('/my-current-schedule', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const settings = await db('attendance_settings').first();
    const timezone = settings?.timezone || 'Asia/Jakarta';
    const now = getSchoolLocalDateParts(timezone);

    const qb = db('class_schedules')
      .join('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
      .join('teachers', 'teachers.id', 'teacher_assignments.teacher_id')
      .join('classes', 'classes.id', 'teacher_assignments.class_id')
      .join('subjects', 'subjects.id', 'teacher_assignments.subject_id')
      .where('class_schedules.is_active', true)
      .where('teacher_assignments.is_active', true)
      .select(
        'class_schedules.*',
        'teacher_assignments.teacher_id',
        'teacher_assignments.class_id',
        'teacher_assignments.subject_id',
        'teachers.full_name as teacher_name',
        'classes.name as class_name',
        'subjects.name as subject_name',
        'subjects.code as subject_code'
      )
      .orderBy(['class_schedules.day_of_week', 'class_schedules.start_time']);

    if (req.user!.roles.includes('teacher') && !req.user!.roles.includes('admin') && req.user!.teacherId) {
      qb.where('teacher_assignments.teacher_id', req.user!.teacherId);
    }

    const allSchedules = await qb;
    const todaySchedules = allSchedules.filter((s) => s.day_of_week === now.dayOfWeek);
    const nowSec = timeToSeconds(now.timeStr);

    // Toleransi 15 menit sebelum jam pelajaran dimulai hingga jam selesai
    const activeSchedule =
      todaySchedules.find((s) => {
        const startSec = timeToSeconds(s.start_time) - 15 * 60;
        const endSec = timeToSeconds(s.end_time);
        return nowSec >= startSec && nowSec <= endSec;
      }) ?? null;

    const upcomingSchedule =
      !activeSchedule
        ? todaySchedules.find((s) => timeToSeconds(s.start_time) > nowSec) ?? null
        : null;

    sendSuccess(res, {
      now,
      activeSchedule,
      upcomingSchedule,
      todaySchedules,
      allSchedules,
    });
  } catch (err) {
    next(err);
  }
});

attendanceRouter.get('/sessions', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const { date, classId, sessionType } = req.query;
    const qb = db('attendance_sessions')
      .join('classes', 'classes.id', 'attendance_sessions.class_id')
      .join('teachers', 'teachers.id', 'attendance_sessions.teacher_id')
      .leftJoin('class_schedules', 'class_schedules.id', 'attendance_sessions.schedule_id')
      .leftJoin('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
      .leftJoin('subjects', 'subjects.id', 'teacher_assignments.subject_id')
      .select(
        'attendance_sessions.*',
        'classes.name as class_name',
        'teachers.full_name as teacher_name',
        'subjects.name as subject_name',
        db.raw('(SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = attendance_sessions.id) as recorded_count'),
        db.raw('(SELECT COUNT(*) FROM class_students cs WHERE cs.class_id = attendance_sessions.class_id AND cs.status = "active") as total_students')
      )
      .orderBy([
        { column: 'attendance_sessions.attendance_date', order: 'desc' },
        { column: 'attendance_sessions.id', order: 'desc' },
      ]);

    if (date) qb.where('attendance_sessions.attendance_date', String(date));
    if (classId) qb.where('attendance_sessions.class_id', Number(classId));
    if (sessionType) qb.where('attendance_sessions.session_type', String(sessionType));

    if (req.user!.roles.includes('teacher') && !req.user!.roles.includes('admin') && req.user!.teacherId) {
      qb.where((sub) => {
        sub
          .where('attendance_sessions.teacher_id', req.user!.teacherId!)
          .orWhere('classes.homeroom_teacher_id', req.user!.teacherId!);
      });
    }

    const rows = await qb.limit(100);
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

attendanceRouter.post(
  '/sessions',
  requireRole('admin', 'teacher'),
  validateBody(createSessionSchema),
  async (req, res, next) => {
    try {
      const session = await createAttendanceSession(req.user!, req.body);
      sendSuccess(res, session, 'Sesi presensi siap digunakan', 201);
    } catch (err) {
      next(err);
    }
  }
);

attendanceRouter.get('/sessions/:id', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const sessionId = Number(req.params.id);
    const session = await db('attendance_sessions')
      .join('classes', 'classes.id', 'attendance_sessions.class_id')
      .join('teachers', 'teachers.id', 'attendance_sessions.teacher_id')
      .leftJoin('class_schedules', 'class_schedules.id', 'attendance_sessions.schedule_id')
      .leftJoin('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
      .leftJoin('subjects', 'subjects.id', 'teacher_assignments.subject_id')
      .where('attendance_sessions.id', sessionId)
      .select(
        'attendance_sessions.*',
        'classes.name as class_name',
        'teachers.full_name as teacher_name',
        'subjects.name as subject_name'
      )
      .first();

    if (!session) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sesi tidak ditemukan');

    const students = await db('class_students')
      .join('students', 'students.id', 'class_students.student_id')
      .leftJoin('attendance_records', function () {
        this.on('attendance_records.student_id', 'students.id').andOnVal('attendance_records.session_id', sessionId);
      })
      .where('class_students.class_id', session.class_id)
      .andWhere('class_students.enrolled_at', '<=', session.attendance_date)
      .andWhere((qb) => {
        qb.whereNull('class_students.ended_at').orWhere('class_students.ended_at', '>=', session.attendance_date);
      })
      .select(
        'students.id as student_id',
        'students.nis',
        'students.full_name',
        'students.gender',
        'attendance_records.id as record_id',
        'attendance_records.status',
        'attendance_records.check_in_at',
        'attendance_records.method',
        'attendance_records.notes'
      )
      .orderBy('students.full_name', 'asc');

    sendSuccess(res, { session, students });
  } catch (err) {
    next(err);
  }
});

attendanceRouter.post(
  '/sessions/:id/scan',
  requireRole('admin', 'teacher'),
  validateBody(scanQrSchema),
  async (req, res, next) => {
    try {
      const sessionId = Number(req.params.id);
      const result = await scanStudentQr(req.user!, sessionId, req.body.qrToken);
      emitAttendanceUpdate(sessionId, {
        type: 'scan',
        studentId: result.student.id,
        fullName: result.student.fullName,
        status: result.status,
      });
      sendSuccess(res, result, `Presensi ${result.student.fullName} berhasil dicatat (${result.status})`);
    } catch (err) {
      next(err);
    }
  }
);

attendanceRouter.post(
  '/sessions/:id/manual',
  requireRole('admin', 'teacher'),
  validateBody(manualAttendanceSchema),
  async (req, res, next) => {
    try {
      const sessionId = Number(req.params.id);
      const record = await recordManualAttendance(req.user!, sessionId, req.body);
      emitAttendanceUpdate(sessionId, { type: 'manual', studentId: req.body.studentId, status: req.body.status });
      sendSuccess(res, record, 'Presensi manual berhasil disimpan');
    } catch (err) {
      next(err);
    }
  }
);

attendanceRouter.post('/sessions/:id/close', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const sessionId = Number(req.params.id);
    const result = await closeAttendanceSession(req.user!, sessionId);
    emitAttendanceUpdate(sessionId, { type: 'closed' });
    sendSuccess(res, result, 'Sesi presensi berhasil ditutup');
  } catch (err) {
    next(err);
  }
});

attendanceRouter.patch(
  '/sessions/:id/records/:recordId',
  requireRole('admin', 'teacher'),
  validateBody(correctAttendanceSchema),
  async (req, res, next) => {
    try {
      const sessionId = Number(req.params.id);
      const recordId = Number(req.params.recordId);
      const { newStatus, reason } = req.body;

      const updated = await db.transaction(async (trx) => {
        const record = await trx('attendance_records').where({ id: recordId, session_id: sessionId }).first();
        if (!record) throw new AppError(404, 'RECORD_NOT_FOUND', 'Catatan presensi tidak ditemukan');

        await trx('attendance_corrections').insert({
          attendance_record_id: recordId,
          old_status: record.status,
          new_status: newStatus,
          reason,
          changed_by: req.user!.id,
        });

        await trx('attendance_records').where({ id: recordId }).update({
          status: newStatus,
          notes: reason,
          updated_at: trx.fn.now(),
        });

        await writeAuditLog({
          actorUserId: req.user!.id,
          action: 'CORRECT_ATTENDANCE_RECORD',
          entityType: 'attendance_records',
          entityId: recordId,
          before: { status: record.status },
          after: { status: newStatus, reason },
          req,
          trx,
        });

        return trx('attendance_records').where({ id: recordId }).first();
      });

      sendSuccess(res, updated, 'Koreksi presensi berhasil disimpan');
    } catch (err) {
      next(err);
    }
  }
);
