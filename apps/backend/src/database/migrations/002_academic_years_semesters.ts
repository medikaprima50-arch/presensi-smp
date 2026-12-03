import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('academic_years', (table) => {
    table.bigIncrements('id').primary();
    table.string('name', 50).notNullable().unique();
    table.date('start_date').notNullable();
    table.date('end_date').notNullable();
    table.boolean('is_active').notNullable().defaultTo(false);
    table.timestamps(true, true);
  });

  await knex.schema.createTable('semesters', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('academic_year_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('academic_years')
      .onDelete('RESTRICT');
    table.enum('name', ['ganjil', 'genap']).notNullable();
    table.date('start_date').notNullable();
    table.date('end_date').notNullable();
    table.boolean('is_active').notNullable().defaultTo(false);
    table.timestamps(true, true);
    table.unique(['academic_year_id', 'name']);
  });

  await knex.schema.createTable('academic_calendars', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('academic_year_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('academic_years')
      .onDelete('RESTRICT');
    table.string('title', 180).notNullable();
    table.text('description').nullable();
    table.date('start_date').notNullable();
    table.date('end_date').notNullable();
    table.enum('event_type', ['exam', 'activity', 'holiday', 'other']).notNullable().defaultTo('activity');
    table.timestamps(true, true);
    table.index(['academic_year_id', 'start_date', 'end_date']);
  });

  await knex.schema.createTable('school_holidays', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('academic_year_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('academic_years')
      .onDelete('RESTRICT');
    table.date('holiday_date').notNullable();
    table.string('name', 180).notNullable();
    table.boolean('is_national_holiday').notNullable().defaultTo(true);
    table.timestamps(true, true);
    table.unique(['academic_year_id', 'holiday_date']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('school_holidays');
  await knex.schema.dropTableIfExists('academic_calendars');
  await knex.schema.dropTableIfExists('semesters');
  await knex.schema.dropTableIfExists('academic_years');
}
