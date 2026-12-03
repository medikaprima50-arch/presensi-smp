import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('class_students', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('class_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('classes')
      .onDelete('RESTRICT');
    table
      .bigInteger('student_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('students')
      .onDelete('RESTRICT');
    table.date('enrolled_at').notNullable();
    table.date('ended_at').nullable();
    table.enum('status', ['active', 'moved', 'completed']).notNullable().defaultTo('active');
    table.timestamps(true, true);
    table.index(['student_id', 'status']);
    table.index(['class_id', 'status']);
    table.index(['class_id', 'enrolled_at', 'ended_at']);
  });

  await knex.schema.createTable('student_guardians', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('student_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('students')
      .onDelete('RESTRICT');
    table
      .bigInteger('guardian_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('guardians')
      .onDelete('RESTRICT');
    table.enum('relationship', ['ayah', 'ibu', 'wali']).notNullable().defaultTo('wali');
    table.boolean('is_primary').notNullable().defaultTo(true);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.unique(['student_id', 'guardian_id']);
    table.index(['guardian_id', 'student_id']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('student_guardians');
  await knex.schema.dropTableIfExists('class_students');
}
