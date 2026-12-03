import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('subjects', (table) => {
    table.bigIncrements('id').primary();
    table.string('code', 30).notNullable().unique();
    table.string('name', 120).notNullable();
    table.text('description').nullable();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);
  });

  await knex.schema.createTable('teacher_assignments', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('teacher_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('teachers')
      .onDelete('RESTRICT');
    table
      .bigInteger('class_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('classes')
      .onDelete('RESTRICT');
    table
      .bigInteger('subject_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('subjects')
      .onDelete('RESTRICT');
    table
      .bigInteger('semester_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('semesters')
      .onDelete('RESTRICT');
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);
    table.unique(['teacher_id', 'class_id', 'subject_id', 'semester_id'], 'uq_teacher_class_subj_sem');
    table.index(['teacher_id', 'is_active']);
  });

  await knex.schema.createTable('class_schedules', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('teacher_assignment_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('teacher_assignments')
      .onDelete('RESTRICT');
    table.tinyint('day_of_week').unsigned().notNullable(); // 1=Senin .. 7=Minggu
    table.time('start_time').notNullable();
    table.time('end_time').notNullable();
    table.string('room', 60).nullable();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);
    table.index(['day_of_week', 'is_active']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('class_schedules');
  await knex.schema.dropTableIfExists('teacher_assignments');
  await knex.schema.dropTableIfExists('subjects');
}
