import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('students', (table) => {
    table.bigIncrements('id').primary();
    table.bigInteger('user_id').unsigned().nullable(); // Tidak dipakai untuk login siswa
    table.string('nis', 30).notNullable().unique();
    table.string('nisn', 30).nullable().unique();
    table.string('full_name', 150).notNullable();
    table.enum('gender', ['L', 'P']).notNullable();
    table.string('birth_place', 100).nullable();
    table.date('birth_date').nullable();
    table.text('address').nullable();
    table.string('photo_path', 255).nullable();
    table.integer('admission_year').unsigned().notNullable();
    table.enum('status', ['active', 'graduated', 'transferred', 'inactive']).notNullable().defaultTo('active');
    table.timestamps(true, true);
    table.index(['full_name', 'status']);
  });

  await knex.schema.createTable('teachers', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('user_id')
      .unsigned()
      .notNullable()
      .unique()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.string('nip', 30).nullable().unique();
    table.string('full_name', 150).notNullable();
    table.enum('gender', ['L', 'P']).notNullable();
    table.string('phone', 30).nullable();
    table.text('address').nullable();
    table.string('photo_path', 255).nullable();
    table.enum('employment_status', ['pns', 'pppk', 'honorer', 'tetap']).notNullable().defaultTo('tetap');
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamps(true, true);
    table.index(['is_active']);
  });

  await knex.schema.createTable('guardians', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('user_id')
      .unsigned()
      .notNullable()
      .unique()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.string('full_name', 150).notNullable();
    table.string('phone', 30).notNullable();
    table.text('address').nullable();
    table.timestamps(true, true);
  });

  await knex.schema.alterTable('classes', (table) => {
    table
      .foreign('homeroom_teacher_id')
      .references('id')
      .inTable('teachers')
      .onDelete('RESTRICT');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('classes', (table) => {
    table.dropForeign(['homeroom_teacher_id']);
  });
  await knex.schema.dropTableIfExists('guardians');
  await knex.schema.dropTableIfExists('teachers');
  await knex.schema.dropTableIfExists('students');
}
