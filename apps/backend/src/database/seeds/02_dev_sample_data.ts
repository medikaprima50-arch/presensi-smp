import crypto from 'node:crypto';
import argon2 from 'argon2';
import type { Knex } from 'knex';

function hashQrToken(rawToken: string): string {
  const pepper = process.env.QR_TOKEN_PEPPER || 'dev-pepper';
  return crypto.createHmac('sha256', pepper).update(rawToken).digest('hex');
}

export async function seed(knex: Knex): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    return;
  }

  const existingYear = await knex('academic_years').where({ name: '2026/2027' }).first();
  if (existingYear) {
    return; // Sudah ter-seed
  }

  const teacherRole = await knex('roles').where({ name: 'teacher' }).first();
  const guardianRole = await knex('roles').where({ name: 'guardian' }).first();
  const grade7 = await knex('grade_levels').where({ name: 'VII' }).first();
  const grade8 = await knex('grade_levels').where({ name: 'VIII' }).first();
  const grade9 = await knex('grade_levels').where({ name: 'IX' }).first();

  if (!teacherRole || !guardianRole || !grade7 || !grade8 || !grade9) {
    throw new Error('Jalankan 01_production_bootstrap terlebih dahulu.');
  }

  // Academic Year & Semester
  const [yearId] = await knex('academic_years').insert({
    name: '2026/2027',
    start_date: '2026-07-13',
    end_date: '2027-06-18',
    is_active: true,
  });

  const [semGanjilId] = await knex('semesters').insert({
    academic_year_id: yearId,
    name: 'ganjil',
    start_date: '2026-07-13',
    end_date: '2026-12-18',
    is_active: true,
  });

  await knex('semesters').insert({
    academic_year_id: yearId,
    name: 'genap',
    start_date: '2027-01-04',
    end_date: '2027-06-18',
    is_active: false,
  });

  // Sample Teachers
  const devPasswordHash = await argon2.hash('GuruSMP#2026', { type: argon2.argon2id });
  const [guru1UserId] = await knex('users').insert({
    name: 'Budi Santoso, S.Pd.',
    email: 'budi.guru@smp.sch.id',
    phone: '081234567801',
    password_hash: devPasswordHash,
    status: 'active',
  });
  await knex('user_roles').insert({ user_id: guru1UserId, role_id: teacherRole.id });

  const [guru1Id] = await knex('teachers').insert({
    user_id: guru1UserId,
    nip: '198504122010011001',
    full_name: 'Budi Santoso, S.Pd.',
    gender: 'L',
    phone: '081234567801',
    employment_status: 'pns',
    is_active: true,
  });

  const [guru2UserId] = await knex('users').insert({
    name: 'Siti Aminah, M.Pd.',
    email: 'siti.guru@smp.sch.id',
    phone: '081234567802',
    password_hash: devPasswordHash,
    status: 'active',
  });
  await knex('user_roles').insert({ user_id: guru2UserId, role_id: teacherRole.id });

  const [guru2Id] = await knex('teachers').insert({
    user_id: guru2UserId,
    nip: '198809212014022003',
    full_name: 'Siti Aminah, M.Pd.',
    gender: 'P',
    phone: '081234567802',
    employment_status: 'pns',
    is_active: true,
  });

  // Classes
  const [class7aId] = await knex('classes').insert({
    academic_year_id: yearId,
    grade_level_id: grade7.id,
    homeroom_teacher_id: guru1Id,
    name: 'VII-A',
    capacity: 32,
    status: 'active',
  });

  const [class8aId] = await knex('classes').insert({
    academic_year_id: yearId,
    grade_level_id: grade8.id,
    homeroom_teacher_id: guru2Id,
    name: 'VIII-A',
    capacity: 32,
    status: 'active',
  });

  await knex('classes').insert({
    academic_year_id: yearId,
    grade_level_id: grade9.id,
    homeroom_teacher_id: null,
    name: 'IX-A',
    capacity: 32,
    status: 'active',
  });

  // Subjects
  const [mathId] = await knex('subjects').insert({
    code: 'MTK',
    name: 'Matematika',
    description: 'Matematika SMP',
    is_active: true,
  });
  const [ipaId] = await knex('subjects').insert({
    code: 'IPA',
    name: 'Ilmu Pengetahuan Alam',
    description: 'IPA Terpadu SMP',
    is_active: true,
  });

  // Teacher Assignments & Schedules
  const [assign1Id] = await knex('teacher_assignments').insert({
    teacher_id: guru1Id,
    class_id: class7aId,
    subject_id: mathId,
    semester_id: semGanjilId,
    is_active: true,
  });

  const [assign2Id] = await knex('teacher_assignments').insert({
    teacher_id: guru2Id,
    class_id: class8aId,
    subject_id: ipaId,
    semester_id: semGanjilId,
    is_active: true,
  });

  for (const day of [1, 2, 3, 4, 5]) {
    await knex('class_schedules').insert([
      {
        teacher_assignment_id: assign1Id,
        day_of_week: day,
        start_time: '07:30:00',
        end_time: '09:00:00',
        room: 'R. VII-A',
        is_active: true,
      },
      {
        teacher_assignment_id: assign2Id,
        day_of_week: day,
        start_time: '09:15:00',
        end_time: '10:45:00',
        room: 'Lab IPA',
        is_active: true,
      },
    ]);
  }

  // Guardian & Students
  const waliPasswordHash = await argon2.hash('WaliSMP#2026', { type: argon2.argon2id });
  const [waliUserId] = await knex('users').insert({
    name: 'Hendra Wijaya',
    email: 'hendra.wali@smp.sch.id',
    phone: '081398765432',
    password_hash: waliPasswordHash,
    status: 'active',
  });
  await knex('user_roles').insert({ user_id: waliUserId, role_id: guardianRole.id });

  const [guardianId] = await knex('guardians').insert({
    user_id: waliUserId,
    full_name: 'Hendra Wijaya',
    phone: '081398765432',
    address: 'Jl. Melati No. 12, Jakarta',
  });

  const sampleStudents = [
    { nis: '202607001', nisn: '0123456701', full_name: 'Ahmad Rizky Wijaya', gender: 'L', classId: class7aId, linkWali: true },
    { nis: '202607002', nisn: '0123456702', full_name: 'Nadia Putri Pratama', gender: 'P', classId: class7aId, linkWali: false },
    { nis: '202607003', nisn: '0123456703', full_name: 'Dimas Arya Saputra', gender: 'L', classId: class7aId, linkWali: false },
    { nis: '202608001', nisn: '0113456701', full_name: 'Citra Ayu Wijaya', gender: 'P', classId: class8aId, linkWali: true },
  ];

  for (const s of sampleStudents) {
    const [studentId] = await knex('students').insert({
      nis: s.nis,
      nisn: s.nisn,
      full_name: s.full_name,
      gender: s.gender,
      birth_place: 'Jakarta',
      birth_date: '2013-05-14',
      admission_year: 2026,
      status: 'active',
    });

    await knex('class_students').insert({
      class_id: s.classId,
      student_id: studentId,
      enrolled_at: '2026-07-13',
      status: 'active',
    });

    const rawToken = crypto.randomBytes(24).toString('base64url');
    await knex('student_qr_tokens').insert({
      student_id: studentId,
      token_hash: hashQrToken(rawToken),
      label: 'Kartu Pelajar Awal',
    });

    if (s.linkWali) {
      await knex('student_guardians').insert({
        student_id: studentId,
        guardian_id: guardianId,
        relationship: 'ayah',
        is_primary: true,
      });
    }
  }

  // Sample Announcement
  const adminUser = await knex('users').orderBy('id', 'asc').first();
  if (adminUser) {
    await knex('announcements').insert({
      title: 'Selamat Datang di Tahun Ajaran 2026/2027',
      content: 'Seluruh siswa diharapkan membawa kartu pelajar ber-QR setiap hari untuk presensi gerbang dan presensi mata pelajaran.',
      target_audience: 'all',
      is_pinned: true,
      published_at: knex.fn.now(),
      created_by: adminUser.id,
    });
  }
}
