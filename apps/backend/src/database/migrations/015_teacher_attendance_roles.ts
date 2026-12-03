import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('teachers', (table) => {
    table.boolean('can_daily_gate').notNullable().defaultTo(false);
    table.boolean('can_subject_attendance').notNullable().defaultTo(true);
  });

  // Backfill: wali kelas tetap memiliki izin presensi harian secara default
  await knex.raw(`
    UPDATE teachers t
    INNER JOIN classes c ON c.homeroom_teacher_id = t.id
    SET t.can_daily_gate = 1
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('teachers', (table) => {
    table.dropColumn('can_subject_attendance');
    table.dropColumn('can_daily_gate');
  });
}
