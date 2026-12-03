import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('grade_levels', (table) => {
    table.increments('id').primary();
    table.string('name', 20).notNullable().unique(); // VII, VIII, IX
    table.integer('level_order').notNullable().unique();
    table.timestamps(true, true);
  });

  await knex.schema.createTable('classes', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('academic_year_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('academic_years')
      .onDelete('RESTRICT');
    table
      .integer('grade_level_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('grade_levels')
      .onDelete('RESTRICT');
    table.bigInteger('homeroom_teacher_id').unsigned().nullable();
    table.string('name', 50).notNullable();
    table.integer('capacity').unsigned().notNullable().defaultTo(32);
    table.enum('status', ['active', 'inactive']).notNullable().defaultTo('active');
    table.timestamps(true, true);
    table.unique(['academic_year_id', 'name']);
    table.index(['academic_year_id', 'grade_level_id', 'status']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('classes');
  await knex.schema.dropTableIfExists('grade_levels');
}
