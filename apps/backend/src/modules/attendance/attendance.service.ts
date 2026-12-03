import type { AttendanceStatus, SessionType } from '@smp/shared';
import type { Knex } from 'knex';
import { db } from '../../database/knex.js';
import type { AuthenticatedUser } from '../../middleware/auth.js';
import { writeAuditLog } from '../../utils/audit.js';
import { generateOpaqueToken, getSchoolLocalDateParts, hashQrToken } from '../../utils/crypto.js';
import { AppError } from '../../utils/response.js';
import { enqueueNotificationInTrx, processNotificationOutboxBatch } from '../notifications/notification.service.js';

export function timeToSeconds(timeStr: string): number {
  const [h = '0', m = '0', s = '0'] = timeStr.split(':');
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

export function determineAttendanceStatus(
  sessionType: SessionType,
  checkInTimeStr: string,
  cutoffTimeStr: string
): 'present' | 'late' {
  return timeToSeconds(checkInTimeStr) > timeToSeconds(cutoffTimeStr) ? 'late' : 'present';
}

export function addMinutesToTime(timeStr: string, minutes: number): string {
  const totalSec = timeToSeconds(timeStr) + minutes * 60;
  const h = Math.floor(totalSec / 3600) % 24;
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

async function assertTeacherCanAccessClass(
  user: AuthenticatedUser,
  classId: number,
  sessionType: SessionType,
  scheduleId?: number | null
): Promise<number> {
  if (user.roles.includes('admin')) {
    const cls = await db('classes').where({ id: classId }).first();
    if (!cls) throw new AppError(404, 'CLASS_NOT_FOUND', 'Kelas tidak ditemukan');
    if (cls.homeroom_teacher_id) return cls.homeroom_teacher_id;
    const anyTeacher = await db('teachers').where({ is_active: true }).first();
    if (!anyTeacher) throw new AppError(400, 'NO_TEACHER', 'Belum ada data guru aktif');
    return anyTeacher.id;
  }

  if (!user.teacherId) {
    throw new AppError(403, 'NOT_A_TEACHER', 'Akun ini tidak memiliki profil guru aktif');
  }

  if (sessionType === 'daily') {
    const cls = await db('classes').where({ id: classId }).first();
    if (!cls) throw new AppError(404, 'CLASS_NOT_FOUND', 'Kelas tidak ditemukan');
    if (!user.canDailyGate && cls.homeroom_teacher_id !== user.teacherId) {
      throw new AppError(403, 'FORBIDDEN_DAILY_GATE', 'Anda tidak memiliki akses presensi harian/gerbang untuk kelas ini');
    }
    return user.teacherId;
  }

  if (!user.canSubjectAttendance) {
    throw new AppError(403, 'FORBIDDEN_SUBJECT_ATTENDANCE', 'Akun guru ini tidak ditugaskan untuk presensi mata pelajaran');
  }

  if (!scheduleId) {
    throw new AppError(400, 'SCHEDULE_REQUIRED', 'Sesi mata pelajaran wajib memilih jadwal');
  }

  const schedule = await db('class_schedules')
    .join('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
    .where('class_schedules.id', scheduleId)
    .where('teacher_assignments.class_id', classId)
    .where('teacher_assignments.teacher_id', user.teacherId)
    .where('class_schedules.is_active', true)
    .first();

  if (!schedule) {
    throw new AppError(403, 'FORBIDDEN_SCHEDULE', 'Anda tidak memiliki penugasan untuk jadwal kelas ini');
  }

  return user.teacherId;
}

async function notifyStudentGuardiansInTrx(
  trx: Knex.Transaction,
  sessionId: number,
  studentId: number,
  studentName: string,
  status: AttendanceStatus,
  sessionLabel: string,
  attendanceDate: string
) {
  const settings = await trx('attendance_settings').first();
  const notifyAll = settings ? Boolean(settings.notify_all_guardians) : true;

  const qb = trx('student_guardians')
    .join('guardians', 'guardians.id', 'student_guardians.guardian_id')
    .where('student_guardians.student_id', studentId)
    .select('guardians.user_id', 'student_guardians.is_primary');

  if (!notifyAll) {
    qb.where('student_guardians.is_primary', true);
  }

  const guardians = await qb;
  const statusLabels: Record<AttendanceStatus, string> = {
    present: 'Hadir',
    late: 'Terlambat',
    sick: 'Sakit',
    permitted: 'Izin',
    absent: 'Alpha (Tanpa Keterangan)',
    excused: 'Dispensasi',
  };

  for (const g of guardians) {
    await enqueueNotificationInTrx(trx, {
      eventKey: `attendance:${sessionId}:student:${studentId}:user:${g.user_id}`,
      userId: g.user_id,
      type: 'attendance_recorded',
      title: `Presensi ${studentName}: ${statusLabels[status]}`,
      body: `${studentName} tercatat ${statusLabels[status]} pada ${sessionLabel} (${attendanceDate}).`,
      data: { sessionId, studentId, status, attendanceDate },
    });
  }
}

export async function createAttendanceSession(
  user: AuthenticatedUser,
  input: {
    sessionType: SessionType;
    classId: number;
    scheduleId?: number | null;
    attendanceDate: string;
    startTime?: string;
  }
) {
  const teacherId = await assertTeacherCanAccessClass(user, input.classId, input.sessionType, input.scheduleId);

  const cls = await db('classes').where({ id: input.classId }).first();
  if (!cls) throw new AppError(404, 'CLASS_NOT_FOUND', 'Kelas tidak ditemukan');

  const activeSemester = await db('semesters')
    .where({ academic_year_id: cls.academic_year_id, is_active: true })
    .first();

  // Check duplicate session
  const existingQb = db('attendance_sessions')
    .where({
      class_id: input.classId,
      attendance_date: input.attendanceDate,
      session_type: input.sessionType,
    })
    .whereNot('status', 'cancelled');

  if (input.sessionType === 'subject') {
    if (!input.scheduleId) throw new AppError(400, 'SCHEDULE_REQUIRED', 'Schedule ID wajib untuk sesi mapel');
    existingQb.where({ schedule_id: input.scheduleId });
  }

  const existing = await existingQb.first();
  if (existing) {
    return existing;
  }

  const localNow = getSchoolLocalDateParts();
  const sessionCode = `SES-${input.attendanceDate.replace(/-/g, '')}-${generateOpaqueToken(4).toUpperCase()}`;

  const [sessionId] = await db('attendance_sessions').insert({
    session_code: sessionCode,
    session_type: input.sessionType,
    class_id: input.classId,
    schedule_id: input.sessionType === 'subject' ? input.scheduleId : null,
    teacher_id: teacherId,
    academic_year_id: cls.academic_year_id,
    semester_id: activeSemester?.id ?? null,
    attendance_date: input.attendanceDate,
    start_time: input.startTime || localNow.timeStr,
    status: 'open',
  });

  return db('attendance_sessions').where({ id: sessionId }).first();
}

export async function scanStudentQr(
  user: AuthenticatedUser,
  sessionId: number,
  rawQrToken: string
) {
  const session = await db('attendance_sessions').where({ id: sessionId }).first();
  if (!session) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sesi presensi tidak ditemukan');
  if (session.status !== 'open') {
    throw new AppError(400, 'SESSION_NOT_OPEN', 'Sesi presensi sudah ditutup atau dibatalkan');
  }

  await assertTeacherCanAccessClass(user, session.class_id, session.session_type, session.schedule_id);

  const tokenHash = hashQrToken(rawQrToken.trim());
  const qrRecord = await db('student_qr_tokens')
    .where({ token_hash: tokenHash })
    .whereNull('revoked_at')
    .first();

  if (!qrRecord) {
    throw new AppError(400, 'INVALID_QR_TOKEN', 'QR Code tidak valid atau telah dicabut');
  }

  const student = await db('students').where({ id: qrRecord.student_id }).first();
  if (!student || student.status !== 'active') {
    throw new AppError(400, 'STUDENT_INACTIVE', 'Siswa tidak aktif');
  }

  // Validasi keanggotaan kelas berdasarkan tanggal sesi
  const enrollment = await db('class_students')
    .where({ class_id: session.class_id, student_id: student.id })
    .andWhere('enrolled_at', '<=', session.attendance_date)
    .andWhere((qb) => {
      qb.whereNull('ended_at').orWhere('ended_at', '>=', session.attendance_date);
    })
    .first();

  if (!enrollment) {
    throw new AppError(400, 'STUDENT_NOT_IN_CLASS', `${student.full_name} tidak terdaftar di kelas ini pada tanggal ${session.attendance_date}`);
  }

  const settings = await db('attendance_settings').first();
  const timezone = settings?.timezone || 'Asia/Jakarta';
  const localNow = getSchoolLocalDateParts(timezone);

  let cutoffTime = settings?.daily_late_cutoff || '07:15:00';
  let sessionLabel = 'Presensi Harian';
  if (session.session_type === 'subject' && session.schedule_id) {
    const sched = await db('class_schedules')
      .join('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
      .join('subjects', 'subjects.id', 'teacher_assignments.subject_id')
      .where('class_schedules.id', session.schedule_id)
      .select('class_schedules.start_time', 'subjects.name as subject_name')
      .first();
    if (sched) {
      cutoffTime = addMinutesToTime(sched.start_time, settings?.subject_late_grace_minutes ?? 15);
      sessionLabel = `Mapel ${sched.subject_name}`;
    }
  }

  const status = determineAttendanceStatus(session.session_type, localNow.timeStr, cutoffTime);

  const record = await db.transaction(async (trx) => {
    try {
      const [recordId] = await trx('attendance_records').insert({
        session_id: sessionId,
        student_id: student.id,
        status,
        check_in_at: trx.fn.now(),
        recorded_by: user.id,
        method: 'qr',
      });

      await notifyStudentGuardiansInTrx(
        trx,
        sessionId,
        student.id,
        student.full_name,
        status,
        sessionLabel,
        String(session.attendance_date).slice(0, 10)
      );

      return await trx('attendance_records').where({ id: recordId }).first();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'ER_DUP_ENTRY') {
        throw new AppError(409, 'ALREADY_SCANNED', `${student.full_name} sudah melakukan presensi pada sesi ini`);
      }
      throw err;
    }
  });

  // Kirim push di background tanpa memblokir atau membatalkan commit presensi
  void processNotificationOutboxBatch(10);

  return {
    record,
    student: {
      id: student.id,
      nis: student.nis,
      fullName: student.full_name,
      gender: student.gender,
    },
    status,
  };
}

export async function recordManualAttendance(
  user: AuthenticatedUser,
  sessionId: number,
  input: { studentId: number; status: AttendanceStatus; notes?: string | null }
) {
  const session = await db('attendance_sessions').where({ id: sessionId }).first();
  if (!session) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sesi presensi tidak ditemukan');
  if (session.status !== 'open') {
    throw new AppError(400, 'SESSION_NOT_OPEN', 'Sesi sudah ditutup, gunakan fitur koreksi');
  }

  await assertTeacherCanAccessClass(user, session.class_id, session.session_type, session.schedule_id);

  const student = await db('students').where({ id: input.studentId }).first();
  if (!student) throw new AppError(404, 'STUDENT_NOT_FOUND', 'Siswa tidak ditemukan');

  const record = await db.transaction(async (trx) => {
    const existing = await trx('attendance_records')
      .where({ session_id: sessionId, student_id: input.studentId })
      .first();

    if (existing) {
      await trx('attendance_records')
        .where({ id: existing.id })
        .update({
          status: input.status,
          notes: input.notes ?? existing.notes,
          recorded_by: user.id,
          method: 'manual',
          updated_at: trx.fn.now(),
        });

      if (existing.status !== input.status) {
        await trx('attendance_corrections').insert({
          attendance_record_id: existing.id,
          old_status: existing.status,
          new_status: input.status,
          reason: input.notes || 'Pembaruan input manual oleh guru',
          changed_by: user.id,
        });
      }
      return trx('attendance_records').where({ id: existing.id }).first();
    }

    const [recordId] = await trx('attendance_records').insert({
      session_id: sessionId,
      student_id: input.studentId,
      status: input.status,
      check_in_at: ['present', 'late'].includes(input.status) ? trx.fn.now() : null,
      recorded_by: user.id,
      method: 'manual',
      notes: input.notes ?? null,
    });

    await notifyStudentGuardiansInTrx(
      trx,
      sessionId,
      student.id,
      student.full_name,
      input.status,
      session.session_type === 'daily' ? 'Presensi Harian' : 'Presensi Mata Pelajaran',
      String(session.attendance_date).slice(0, 10)
    );

    return trx('attendance_records').where({ id: recordId }).first();
  });

  void processNotificationOutboxBatch(10);
  return record;
}

export async function closeAttendanceSession(user: AuthenticatedUser, sessionId: number) {
  const session = await db('attendance_sessions').where({ id: sessionId }).first();
  if (!session) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sesi presensi tidak ditemukan');

  await assertTeacherCanAccessClass(user, session.class_id, session.session_type, session.schedule_id);

  if (session.status === 'closed') {
    return { session, markedAbsentCount: 0, alreadyClosed: true };
  }

  let markedCount = 0;

  await db.transaction(async (trx) => {
    const lockedSession = await trx('attendance_sessions').where({ id: sessionId }).forUpdate().first();
    if (!lockedSession || lockedSession.status === 'closed') return;

    const enrolledStudents = await trx('class_students')
      .join('students', 'students.id', 'class_students.student_id')
      .where('class_students.class_id', lockedSession.class_id)
      .where('students.status', 'active')
      .andWhere('class_students.enrolled_at', '<=', lockedSession.attendance_date)
      .andWhere((qb) => {
        qb.whereNull('class_students.ended_at').orWhere('class_students.ended_at', '>=', lockedSession.attendance_date);
      })
      .select('students.id', 'students.full_name');

    const existingRecords = await trx('attendance_records')
      .where({ session_id: sessionId })
      .select('student_id');
    const recordedSet = new Set(existingRecords.map((r) => r.student_id));

    for (const student of enrolledStudents) {
      if (recordedSet.has(student.id)) continue;

      const approvedLeave = await trx('leave_requests')
        .where({ student_id: student.id, status: 'approved' })
        .andWhere('start_date', '<=', lockedSession.attendance_date)
        .andWhere('end_date', '>=', lockedSession.attendance_date)
        .first();

      const status: AttendanceStatus = approvedLeave ? approvedLeave.leave_type : 'absent';
      const method = approvedLeave ? 'approved_leave' : 'system';

      await trx('attendance_records')
        .insert({
          session_id: sessionId,
          student_id: student.id,
          status,
          recorded_by: user.id,
          method,
          notes: approvedLeave ? `Izin disetujui (#${approvedLeave.id})` : 'Otomatis alpha saat tutup sesi',
        })
        .onConflict(['session_id', 'student_id'])
        .ignore();

      await notifyStudentGuardiansInTrx(
        trx,
        sessionId,
        student.id,
        student.full_name,
        status,
        lockedSession.session_type === 'daily' ? 'Presensi Harian' : 'Presensi Mata Pelajaran',
        String(lockedSession.attendance_date).slice(0, 10)
      );
      markedCount++;
    }

    const localNow = getSchoolLocalDateParts();
    await trx('attendance_sessions').where({ id: sessionId }).update({
      status: 'closed',
      end_time: lockedSession.end_time || localNow.timeStr,
      closed_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    });

    await writeAuditLog({
      actorUserId: user.id,
      action: 'CLOSE_ATTENDANCE_SESSION',
      entityType: 'attendance_sessions',
      entityId: sessionId,
      after: { markedCount },
      trx,
    });
  });

  void processNotificationOutboxBatch(20);
  const updated = await db('attendance_sessions').where({ id: sessionId }).first();
  return { session: updated, markedAbsentCount: markedCount, alreadyClosed: false };
}
