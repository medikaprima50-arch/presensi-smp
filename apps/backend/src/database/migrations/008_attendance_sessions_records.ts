import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('attendance_sessions', (table) => {
    table.bigIncrements('id').primary();
    table.string('session_code', 64).notNullable().unique();
    table.enum('session_type', ['daily', 'subject']).notNullable();
    table
      .bigInteger('class_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('classes')
      .onDelete('RESTRICT');
    table
      .bigInteger('schedule_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('class_schedules')
      .onDelete('RESTRICT');
    table
      .bigInteger('teacher_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('teachers')
      .onDelete('RESTRICT');
    table
      .bigInteger('academic_year_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('academic_years')
      .onDelete('RESTRICT');
    table
      .bigInteger('semester_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('semesters')
      .onDelete('RESTRICT');
    table.date('attendance_date').notNullable();
    table.time('start_time').notNullable();
    table.time('end_time').nullable();
    table.enum('status', ['open', 'closed', 'cancelled']).notNullable().defaultTo('open');
    table.timestamp('closed_at').nullable();
    table.timestamps(true, true);

    table.index(['class_id', 'attendance_date', 'session_type'], 'idx_att_sess_class_date_type');
    table.index(['teacher_id', 'attendance_date'], 'idx_att_sess_teacher_date');
  });

  await knex.schema.createTable('attendance_records', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('session_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('attendance_sessions')
      .onDelete('RESTRICT');
    table
      .bigInteger('student_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('students')
      .onDelete('RESTRICT');
    table
      .enum('status', ['present', 'late', 'sick', 'permitted', 'absent', 'excused'])
      .notNullable();
    table.timestamp('check_in_at').nullable();
    table
      .bigInteger('recorded_by')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.enum('method', ['qr', 'manual', 'approved_leave', 'system']).notNullable().defaultTo('qr');
    table.string('notes', 500).nullable();
    table.timestamps(true, true);

    table.unique(['session_id', 'student_id'], 'uq_attendance_session_student');
    table.index(['session_id']);
    table.index(['student_id']);
    table.index(['status']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('attendance_records');
  await knex.schema.dropTableIfExists('attendance_sessions');
}
