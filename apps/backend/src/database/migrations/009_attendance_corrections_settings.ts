import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('attendance_corrections', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('attendance_record_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('attendance_records')
      .onDelete('RESTRICT');
    table.enum('old_status', ['present', 'late', 'sick', 'permitted', 'absent', 'excused']).notNullable();
    table.enum('new_status', ['present', 'late', 'sick', 'permitted', 'absent', 'excused']).notNullable();
    table.string('reason', 500).notNullable();
    table
      .bigInteger('changed_by')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.timestamp('changed_at').notNullable().defaultTo(knex.fn.now());
    table.index(['attendance_record_id']);
  });

  await knex.schema.createTable('attendance_settings', (table) => {
    table.increments('id').primary();
    table.time('daily_open_time').notNullable().defaultTo('06:30:00');
    table.time('daily_late_cutoff').notNullable().defaultTo('07:15:00');
    table.time('daily_close_time').notNullable().defaultTo('09:00:00');
    table.integer('subject_late_grace_minutes').unsigned().notNullable().defaultTo(15);
    table.string('timezone', 64).notNullable().defaultTo('Asia/Jakarta');
    table.boolean('notify_all_guardians').notNullable().defaultTo(true);
    table.timestamps(true, true);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('attendance_settings');
  await knex.schema.dropTableIfExists('attendance_corrections');
}
