import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('announcements', (table) => {
    table.bigIncrements('id').primary();
    table.string('title', 200).notNullable();
    table.text('content').notNullable();
    table
      .enum('target_audience', ['all', 'guardians', 'teachers', 'grade', 'class'])
      .notNullable()
      .defaultTo('all');
    table
      .integer('target_grade_level_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('grade_levels')
      .onDelete('RESTRICT');
    table
      .bigInteger('target_class_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('classes')
      .onDelete('RESTRICT');
    table.boolean('is_pinned').notNullable().defaultTo(false);
    table.timestamp('published_at').nullable();
    table
      .bigInteger('created_by')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.timestamps(true, true);
    table.index(['published_at', 'target_audience']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('announcements');
}
