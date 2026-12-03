import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { db } from '../../database/knex.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/error.js';
import { writeAuditLog } from '../../utils/audit.js';
import { normalizeIdentifier } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/response.js';

export const academicRouter = Router();
academicRouter.use(requireAuth);

// 1. Academic Years & Semesters
academicRouter.get('/academic-years', async (_req, res, next) => {
  try {
    const years = await db('academic_years').orderBy('start_date', 'desc');
    const semesters = await db('semesters').orderBy('start_date', 'asc');
    sendSuccess(res, { years, semesters });
  } catch (err) {
    next(err);
  }
});

const createYearSchema = z.object({
  name: z.string().trim().min(4).max(50),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isActive: z.boolean().optional().default(false),
});

academicRouter.post('/academic-years', requireRole('admin'), validateBody(createYearSchema), async (req, res, next) => {
  try {
    const { name, startDate, endDate, isActive } = req.body;
    const id = await db.transaction(async (trx) => {
      if (isActive) {
        await trx('academic_years').update({ is_active: false });
      }
      const [insertedId] = await trx('academic_years').insert({
        name,
        start_date: startDate,
        end_date: endDate,
        is_active: isActive,
      });
      await writeAuditLog({ action: 'CREATE_ACADEMIC_YEAR', entityType: 'academic_years', entityId: insertedId, after: req.body, req, trx });
      return insertedId;
    });
    sendSuccess(res, { id }, 'Tahun ajaran berhasil dibuat', 201);
  } catch (err) {
    next(err);
  }
});

academicRouter.patch('/academic-years/:id/activate', requireRole('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await db.transaction(async (trx) => {
      const target = await trx('academic_years').where({ id }).first();
      if (!target) throw new AppError(404, 'NOT_FOUND', 'Tahun ajaran tidak ditemukan');
      await trx('academic_years').update({ is_active: false });
      await trx('academic_years').where({ id }).update({ is_active: true });
      await writeAuditLog({ action: 'ACTIVATE_ACADEMIC_YEAR', entityType: 'academic_years', entityId: id, req, trx });
    });
    sendSuccess(res, { id }, 'Tahun ajaran diaktifkan');
  } catch (err) {
    next(err);
  }
});

academicRouter.get('/semesters', async (_req, res, next) => {
  try {
    const rows = await db('semesters')
      .join('academic_years', 'academic_years.id', 'semesters.academic_year_id')
      .select('semesters.*', 'academic_years.name as academic_year_name')
      .orderBy('semesters.start_date', 'desc');
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

const createSemesterSchema = z.object({
  academicYearId: z.coerce.number().int().positive(),
  name: z.enum(['ganjil', 'genap']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isActive: z.boolean().optional().default(false),
});

academicRouter.post('/semesters', requireRole('admin'), validateBody(createSemesterSchema), async (req, res, next) => {
  try {
    const { academicYearId, name, startDate, endDate, isActive } = req.body;
    const id = await db.transaction(async (trx) => {
      if (isActive) {
        await trx('semesters').update({ is_active: false });
      }
      const [insertedId] = await trx('semesters').insert({
        academic_year_id: academicYearId,
        name,
        start_date: startDate,
        end_date: endDate,
        is_active: isActive,
      });
      await writeAuditLog({ action: 'CREATE_SEMESTER', entityType: 'semesters', entityId: insertedId, after: req.body, req, trx });
      return insertedId;
    });
    sendSuccess(res, { id }, 'Semester berhasil dibuat', 201);
  } catch (err) {
    next(err);
  }
});

academicRouter.patch('/semesters/:id/activate', requireRole('admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await db.transaction(async (trx) => {
      const target = await trx('semesters').where({ id }).first();
      if (!target) throw new AppError(404, 'NOT_FOUND', 'Semester tidak ditemukan');
      await trx('semesters').update({ is_active: false });
      await trx('semesters').where({ id }).update({ is_active: true });
      await trx('academic_years').update({ is_active: false });
      await trx('academic_years').where({ id: target.academic_year_id }).update({ is_active: true });
    });
    sendSuccess(res, { id }, 'Semester diaktifkan');
  } catch (err) {
    next(err);
  }
});

// 2. Grade Levels & Classes
academicRouter.get('/grade-levels', async (_req, res, next) => {
  try {
    const rows = await db('grade_levels').orderBy('level_order', 'asc');
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

academicRouter.get('/classes', async (req, res, next) => {
  try {
    const { academicYearId } = req.query;
    const qb = db('classes')
      .join('grade_levels', 'grade_levels.id', 'classes.grade_level_id')
      .join('academic_years', 'academic_years.id', 'classes.academic_year_id')
      .leftJoin('teachers', 'teachers.id', 'classes.homeroom_teacher_id')
      .select(
        'classes.*',
        'grade_levels.name as grade_level_name',
        'academic_years.name as academic_year_name',
        'teachers.full_name as homeroom_teacher_name',
        db.raw('(SELECT COUNT(*) FROM class_students cs WHERE cs.class_id = classes.id AND cs.status = "active") as student_count')
      )
      .orderBy(['grade_levels.level_order', 'classes.name']);

    if (academicYearId) {
      qb.where('classes.academic_year_id', Number(academicYearId));
    }

    // Teacher only sees assigned/homeroom classes unless authorized for daily gate attendance
    if (
      req.user!.roles.includes('teacher') &&
      !req.user!.roles.includes('admin') &&
      req.user!.teacherId &&
      !req.user!.canDailyGate
    ) {
      const teacherId = req.user!.teacherId;
      qb.where((sub) => {
        sub
          .where('classes.homeroom_teacher_id', teacherId)
          .orWhereIn('classes.id', function () {
            this.select('class_id').from('teacher_assignments').where({ teacher_id: teacherId, is_active: true });
          });
      });
    }

    const rows = await qb;
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

const createClassSchema = z.object({
  academicYearId: z.coerce.number().int().positive(),
  gradeLevelId: z.coerce.number().int().positive(),
  homeroomTeacherId: z.coerce.number().int().positive().nullable().optional(),
  name: z.string().trim().min(1).max(50),
  capacity: z.coerce.number().int().min(1).max(60).default(32),
});

academicRouter.post('/classes', requireRole('admin'), validateBody(createClassSchema), async (req, res, next) => {
  try {
    const { academicYearId, gradeLevelId, homeroomTeacherId, name, capacity } = req.body;
    const [id] = await db('classes').insert({
      academic_year_id: academicYearId,
      grade_level_id: gradeLevelId,
      homeroom_teacher_id: homeroomTeacherId ?? null,
      name,
      capacity,
      status: 'active',
    });
    await writeAuditLog({ action: 'CREATE_CLASS', entityType: 'classes', entityId: id, after: req.body, req });
    sendSuccess(res, { id }, 'Kelas berhasil dibuat', 201);
  } catch (err) {
    next(err);
  }
});

academicRouter.get('/classes/:id/students', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const classId = Number(req.params.id);
    const rows = await db('class_students')
      .join('students', 'students.id', 'class_students.student_id')
      .where('class_students.class_id', classId)
      .where('class_students.status', 'active')
      .select('students.*', 'class_students.enrolled_at', 'class_students.id as enrollment_id')
      .orderBy('students.full_name', 'asc');
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

const enrollStudentSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  enrolledAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

academicRouter.post('/classes/:id/enroll', requireRole('admin'), validateBody(enrollStudentSchema), async (req, res, next) => {
  try {
    const classId = Number(req.params.id);
    const { studentId, enrolledAt } = req.body;

    await db.transaction(async (trx) => {
      // Pertahankan riwayat mutasi: tutup enrollment aktif sebelumnya
      await trx('class_students')
        .where({ student_id: studentId, status: 'active' })
        .update({ status: 'moved', ended_at: enrolledAt, updated_at: trx.fn.now() });

      await trx('class_students').insert({
        class_id: classId,
        student_id: studentId,
        enrolled_at: enrolledAt,
        status: 'active',
      });

      await writeAuditLog({
        action: 'ENROLL_STUDENT',
        entityType: 'class_students',
        entityId: studentId,
        after: { classId, studentId, enrolledAt },
        req,
        trx,
      });
    });

    sendSuccess(res, null, 'Siswa berhasil ditempatkan ke kelas');
  } catch (err) {
    next(err);
  }
});

// 3. Students
academicRouter.get('/students', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const { search, classId, status } = req.query;
    const qb = db('students')
      .leftJoin('class_students', function () {
        this.on('class_students.student_id', 'students.id').andOnVal('class_students.status', 'active');
      })
      .leftJoin('classes', 'classes.id', 'class_students.class_id')
      .leftJoin('student_qr_tokens', function () {
        this.on('student_qr_tokens.student_id', 'students.id').andOnNull('student_qr_tokens.revoked_at');
      })
      .select(
        'students.*',
        'classes.id as current_class_id',
        'classes.name as current_class_name',
        db.raw('MAX(student_qr_tokens.id) as active_qr_id'),
        db.raw('MAX(student_qr_tokens.issued_at) as qr_issued_at')
      )
      .groupBy('students.id', 'classes.id', 'classes.name')
      .orderBy('students.full_name', 'asc');

    if (search && typeof search === 'string') {
      const q = `%${search.trim()}%`;
      qb.where((sub) => sub.where('students.full_name', 'like', q).orWhere('students.nis', 'like', q));
    }
    if (classId) qb.where('classes.id', Number(classId));
    if (status) qb.where('students.status', String(status));

    const rows = await qb;
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

const createStudentSchema = z.object({
  nis: z.string().trim().min(3).max(30),
  nisn: z.string().trim().max(30).optional().nullable(),
  fullName: z.string().trim().min(2).max(150),
  gender: z.enum(['L', 'P']),
  birthPlace: z.string().max(100).optional().nullable(),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  admissionYear: z.coerce.number().int().min(2000).max(2100),
  classId: z.coerce.number().int().positive().optional().nullable(),
});

academicRouter.post('/students', requireRole('admin'), validateBody(createStudentSchema), async (req, res, next) => {
  try {
    const data = req.body;
    const id = await db.transaction(async (trx) => {
      const [studentId] = await trx('students').insert({
        nis: data.nis,
        nisn: data.nisn || null,
        full_name: data.fullName,
        gender: data.gender,
        birth_place: data.birthPlace || null,
        birth_date: data.birthDate || null,
        address: data.address || null,
        admission_year: data.admissionYear,
        status: 'active',
      });

      if (data.classId) {
        await trx('class_students').insert({
          class_id: data.classId,
          student_id: studentId,
          enrolled_at: new Date().toISOString().slice(0, 10),
          status: 'active',
        });
      }

      await writeAuditLog({ action: 'CREATE_STUDENT', entityType: 'students', entityId: studentId, after: data, req, trx });
      return studentId;
    });

    sendSuccess(res, { id }, 'Data siswa berhasil ditambahkan', 201);
  } catch (err) {
    next(err);
  }
});

// 4. Teachers
academicRouter.get('/teachers', requireRole('admin', 'teacher'), async (_req, res, next) => {
  try {
    const rows = await db('teachers')
      .join('users', 'users.id', 'teachers.user_id')
      .select('teachers.*', 'users.email', 'users.status as user_status')
      .orderBy('teachers.full_name', 'asc');
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

const createTeacherSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  email: z.string().email(),
  phone: z.string().min(6).max(30).optional().nullable(),
  password: z.string().min(8),
  nip: z.string().max(30).optional().nullable(),
  gender: z.enum(['L', 'P']),
  employmentStatus: z.enum(['pns', 'pppk', 'honorer', 'tetap']).default('tetap'),
  canDailyGate: z.boolean().optional().default(false),
  canSubjectAttendance: z.boolean().optional().default(true),
});

academicRouter.post('/teachers', requireRole('admin'), validateBody(createTeacherSchema), async (req, res, next) => {
  try {
    const data = req.body;
    const passwordHash = await argon2.hash(data.password, { type: argon2.argon2id });
    const teacherRole = await db('roles').where({ name: 'teacher' }).first();
    if (!teacherRole) throw new AppError(500, 'ROLE_MISSING', 'Role teacher belum di-seed');

    const id = await db.transaction(async (trx) => {
      const [userId] = await trx('users').insert({
        name: data.fullName,
        email: normalizeIdentifier(data.email),
        phone: data.phone || null,
        password_hash: passwordHash,
        status: 'active',
      });
      await trx('user_roles').insert({ user_id: userId, role_id: teacherRole.id });
      const [teacherId] = await trx('teachers').insert({
        user_id: userId,
        nip: data.nip || null,
        full_name: data.fullName,
        gender: data.gender,
        phone: data.phone || null,
        employment_status: data.employmentStatus,
        can_daily_gate: data.canDailyGate,
        can_subject_attendance: data.canSubjectAttendance,
        is_active: true,
      });
      await writeAuditLog({ action: 'CREATE_TEACHER', entityType: 'teachers', entityId: teacherId, after: { fullName: data.fullName, email: data.email }, req, trx });
      return teacherId;
    });

    sendSuccess(res, { id }, 'Data guru berhasil ditambahkan', 201);
  } catch (err) {
    next(err);
  }
});

const updateTeacherPermissionsSchema = z.object({
  canDailyGate: z.boolean().optional(),
  canSubjectAttendance: z.boolean().optional(),
});

academicRouter.patch(
  '/teachers/:id/permissions',
  requireRole('admin'),
  validateBody(updateTeacherPermissionsSchema),
  async (req, res, next) => {
    try {
      const teacherId = Number(req.params.id);
      const current = await db('teachers').where({ id: teacherId }).first();
      if (!current) throw new AppError(404, 'TEACHER_NOT_FOUND', 'Guru tidak ditemukan');

      const nextDaily = req.body.canDailyGate ?? Boolean(current.can_daily_gate);
      const nextSubject = req.body.canSubjectAttendance ?? Boolean(current.can_subject_attendance);

      await db('teachers').where({ id: teacherId }).update({
        can_daily_gate: nextDaily,
        can_subject_attendance: nextSubject,
        updated_at: db.fn.now(),
      });

      await writeAuditLog({
        action: 'UPDATE_TEACHER_PERMISSIONS',
        entityType: 'teachers',
        entityId: teacherId,
        before: {
          can_daily_gate: current.can_daily_gate,
          can_subject_attendance: current.can_subject_attendance,
        },
        after: { can_daily_gate: nextDaily, can_subject_attendance: nextSubject },
        req,
      });

      sendSuccess(res, { id: teacherId, canDailyGate: nextDaily, canSubjectAttendance: nextSubject }, 'Tugas presensi guru diperbarui');
    } catch (err) {
      next(err);
    }
  }
);

// 5. Guardians & Student-Guardian Links
academicRouter.get('/guardians', requireRole('admin'), async (_req, res, next) => {
  try {
    const guardians = await db('guardians')
      .join('users', 'users.id', 'guardians.user_id')
      .select('guardians.*', 'users.email', 'users.status as user_status')
      .orderBy('guardians.full_name', 'asc');

    const links = await db('student_guardians')
      .join('students', 'students.id', 'student_guardians.student_id')
      .select('student_guardians.*', 'students.full_name as student_name', 'students.nis');

    const map = new Map<number, typeof links>();
    for (const l of links) {
      const arr = map.get(l.guardian_id) || [];
      arr.push(l);
      map.set(l.guardian_id, arr);
    }

    sendSuccess(
      res,
      guardians.map((g) => ({ ...g, students: map.get(g.id) || [] }))
    );
  } catch (err) {
    next(err);
  }
});

const createGuardianSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  email: z.string().email().optional().nullable(),
  phone: z.string().trim().min(6).max(30),
  password: z.string().min(8),
  address: z.string().max(500).optional().nullable(),
  studentIds: z.array(z.coerce.number().int().positive()).optional().default([]),
  relationship: z.enum(['ayah', 'ibu', 'wali']).optional().default('wali'),
});

academicRouter.post('/guardians', requireRole('admin'), validateBody(createGuardianSchema), async (req, res, next) => {
  try {
    const data = req.body;
    const passwordHash = await argon2.hash(data.password, { type: argon2.argon2id });
    const guardianRole = await db('roles').where({ name: 'guardian' }).first();
    if (!guardianRole) throw new AppError(500, 'ROLE_MISSING', 'Role guardian belum di-seed');

    const id = await db.transaction(async (trx) => {
      const [userId] = await trx('users').insert({
        name: data.fullName,
        email: data.email ? normalizeIdentifier(data.email) : null,
        phone: data.phone,
        password_hash: passwordHash,
        status: 'active',
      });
      await trx('user_roles').insert({ user_id: userId, role_id: guardianRole.id });
      const [guardianId] = await trx('guardians').insert({
        user_id: userId,
        full_name: data.fullName,
        phone: data.phone,
        address: data.address || null,
      });

      for (const studentId of data.studentIds) {
        await trx('student_guardians').insert({
          student_id: studentId,
          guardian_id: guardianId,
          relationship: data.relationship,
          is_primary: true,
        });
      }

      await writeAuditLog({ action: 'CREATE_GUARDIAN', entityType: 'guardians', entityId: guardianId, req, trx });
      return guardianId;
    });

    sendSuccess(res, { id }, 'Akun wali murid berhasil dibuat', 201);
  } catch (err) {
    next(err);
  }
});

// 6. Subjects, Teacher Assignments, Schedules
academicRouter.get('/subjects', async (_req, res, next) => {
  try {
    const rows = await db('subjects').orderBy('name', 'asc');
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

const createSubjectSchema = z.object({
  code: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(120),
  description: z.string().max(500).optional().nullable(),
});

academicRouter.post('/subjects', requireRole('admin'), validateBody(createSubjectSchema), async (req, res, next) => {
  try {
    const [id] = await db('subjects').insert({
      code: req.body.code.toUpperCase(),
      name: req.body.name,
      description: req.body.description || null,
      is_active: true,
    });
    sendSuccess(res, { id }, 'Mata pelajaran ditambahkan', 201);
  } catch (err) {
    next(err);
  }
});

academicRouter.get('/teacher-assignments', async (req, res, next) => {
  try {
    const qb = db('teacher_assignments')
      .join('teachers', 'teachers.id', 'teacher_assignments.teacher_id')
      .join('classes', 'classes.id', 'teacher_assignments.class_id')
      .join('subjects', 'subjects.id', 'teacher_assignments.subject_id')
      .join('semesters', 'semesters.id', 'teacher_assignments.semester_id')
      .select(
        'teacher_assignments.*',
        'teachers.full_name as teacher_name',
        'classes.name as class_name',
        'subjects.name as subject_name',
        'subjects.code as subject_code',
        'semesters.name as semester_name'
      );

    if (req.user!.roles.includes('teacher') && !req.user!.roles.includes('admin') && req.user!.teacherId) {
      qb.where('teacher_assignments.teacher_id', req.user!.teacherId);
    }

    const rows = await qb;
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

const createAssignmentSchema = z.object({
  teacherId: z.coerce.number().int().positive(),
  classId: z.coerce.number().int().positive(),
  subjectId: z.coerce.number().int().positive(),
  semesterId: z.coerce.number().int().positive(),
});

academicRouter.post('/teacher-assignments', requireRole('admin'), validateBody(createAssignmentSchema), async (req, res, next) => {
  try {
    const [id] = await db('teacher_assignments').insert({
      teacher_id: req.body.teacherId,
      class_id: req.body.classId,
      subject_id: req.body.subjectId,
      semester_id: req.body.semesterId,
      is_active: true,
    });
    sendSuccess(res, { id }, 'Penugasan guru ditambahkan', 201);
  } catch (err) {
    next(err);
  }
});

academicRouter.get('/schedules', async (req, res, next) => {
  try {
    const qb = db('class_schedules')
      .join('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
      .join('teachers', 'teachers.id', 'teacher_assignments.teacher_id')
      .join('classes', 'classes.id', 'teacher_assignments.class_id')
      .join('subjects', 'subjects.id', 'teacher_assignments.subject_id')
      .where('class_schedules.is_active', true)
      .select(
        'class_schedules.*',
        'teacher_assignments.teacher_id',
        'teacher_assignments.class_id',
        'teacher_assignments.subject_id',
        'teacher_assignments.semester_id',
        'teachers.full_name as teacher_name',
        'classes.name as class_name',
        'subjects.name as subject_name',
        'subjects.code as subject_code'
      )
      .orderBy(['class_schedules.day_of_week', 'class_schedules.start_time']);

    if (req.user!.roles.includes('teacher') && !req.user!.roles.includes('admin') && req.user!.teacherId) {
      qb.where('teacher_assignments.teacher_id', req.user!.teacherId);
    }

    const rows = await qb;
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

const createScheduleSchema = z.object({
  teacherAssignmentId: z.coerce.number().int().positive(),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  room: z.string().max(60).optional().nullable(),
});

academicRouter.post('/schedules', requireRole('admin'), validateBody(createScheduleSchema), async (req, res, next) => {
  try {
    const [id] = await db('class_schedules').insert({
      teacher_assignment_id: req.body.teacherAssignmentId,
      day_of_week: req.body.dayOfWeek,
      start_time: req.body.startTime,
      end_time: req.body.endTime,
      room: req.body.room || null,
      is_active: true,
    });
    sendSuccess(res, { id }, 'Jadwal pelajaran ditambahkan', 201);
  } catch (err) {
    next(err);
  }
});

// 7. Attendance & App Settings
academicRouter.get('/settings', requireRole('admin'), async (_req, res, next) => {
  try {
    const attendanceSettings = await db('attendance_settings').first();
    const appSettingsRows = await db('app_settings').select('*');
    const appSettings = Object.fromEntries(appSettingsRows.map((r) => [r.setting_key, r.setting_value]));
    sendSuccess(res, { attendanceSettings, appSettings });
  } catch (err) {
    next(err);
  }
});

const updateSettingsSchema = z.object({
  dailyOpenTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  dailyLateCutoff: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  dailyCloseTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  subjectLateGraceMinutes: z.coerce.number().int().min(0).max(120).optional(),
  timezone: z.string().min(3).max(64).optional(),
  notifyAllGuardians: z.boolean().optional(),
});

academicRouter.patch('/settings/attendance', requireRole('admin'), validateBody(updateSettingsSchema), async (req, res, next) => {
  try {
    const current = await db('attendance_settings').first();
    if (!current) throw new AppError(404, 'SETTINGS_NOT_FOUND', 'Pengaturan presensi belum ada');

    await db('attendance_settings').where({ id: current.id }).update({
      daily_open_time: req.body.dailyOpenTime ?? current.daily_open_time,
      daily_late_cutoff: req.body.dailyLateCutoff ?? current.daily_late_cutoff,
      daily_close_time: req.body.dailyCloseTime ?? current.daily_close_time,
      subject_late_grace_minutes: req.body.subjectLateGraceMinutes ?? current.subject_late_grace_minutes,
      timezone: req.body.timezone ?? current.timezone,
      notify_all_guardians: req.body.notifyAllGuardians ?? current.notify_all_guardians,
      updated_at: db.fn.now(),
    });
    await writeAuditLog({ action: 'UPDATE_ATTENDANCE_SETTINGS', entityType: 'attendance_settings', entityId: current.id, before: current, after: req.body, req });
    sendSuccess(res, null, 'Pengaturan presensi diperbarui');
  } catch (err) {
    next(err);
  }
});
