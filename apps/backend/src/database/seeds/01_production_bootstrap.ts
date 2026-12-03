import argon2 from 'argon2';
import type { Knex } from 'knex';

export async function seed(knex: Knex): Promise<void> {
  // 1. Base Roles
  const roles = [
    { name: 'admin', description: 'Administrator sekolah dengan akses penuh' },
    { name: 'teacher', description: 'Guru / Wali Kelas untuk presensi harian & mata pelajaran' },
    { name: 'guardian', description: 'Wali Murid untuk memantau kehadiran dan mengajukan izin' },
  ];

  for (const role of roles) {
    await knex('roles')
      .insert(role)
      .onConflict('name')
      .ignore();
  }

  // 2. Grade Levels (SMP: VII, VIII, IX)
  const gradeLevels = [
    { name: 'VII', level_order: 7 },
    { name: 'VIII', level_order: 8 },
    { name: 'IX', level_order: 9 },
  ];

  for (const gl of gradeLevels) {
    await knex('grade_levels')
      .insert(gl)
      .onConflict('name')
      .ignore();
  }

  // 3. Default Attendance Settings
  const existingSettings = await knex('attendance_settings').first();
  if (!existingSettings) {
    await knex('attendance_settings').insert({
      daily_open_time: '06:30:00',
      daily_late_cutoff: '07:15:00',
      daily_close_time: '09:00:00',
      subject_late_grace_minutes: 15,
      timezone: process.env.SCHOOL_TIMEZONE || 'Asia/Jakarta',
      notify_all_guardians: true,
    });
  }

  // 4. Default App Settings
  const defaultAppSettings = [
    {
      setting_key: 'school_name',
      setting_value: 'SMP Negeri 1 Harapan Bangsa',
      description: 'Nama resmi sekolah pada kartu pelajar dan laporan',
    },
    {
      setting_key: 'school_address',
      setting_value: 'Jl. Pendidikan No. 1, Jakarta',
      description: 'Alamat sekolah',
    },
    {
      setting_key: 'school_npsn',
      setting_value: '20100001',
      description: 'NPSN Sekolah',
    },
  ];

  for (const setting of defaultAppSettings) {
    await knex('app_settings')
      .insert(setting)
      .onConflict('setting_key')
      .ignore();
  }

  // 5. Bootstrap First Admin User (aman melalui env)
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@smp.sch.id').trim().toLowerCase();
  const adminName = process.env.SEED_ADMIN_NAME || 'Administrator Sekolah';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  const existingAdmin = await knex('users').where({ email: adminEmail }).first();
  if (!existingAdmin) {
    if (!adminPassword || adminPassword.length < 8) {
      throw new Error(
        'SEED_ADMIN_PASSWORD wajib diisi (min 8 karakter) saat bootstrap admin pertama.'
      );
    }

    const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
    const [userId] = await knex('users').insert({
      name: adminName,
      email: adminEmail,
      password_hash: passwordHash,
      status: 'active',
    });

    const adminRole = await knex('roles').where({ name: 'admin' }).first();
    if (adminRole) {
      await knex('user_roles').insert({
        user_id: userId,
        role_id: adminRole.id,
      });
    }
  }
}
