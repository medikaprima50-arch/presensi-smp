import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('student_qr_tokens', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('student_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('students')
      .onDelete('RESTRICT');
    table.specificType('token_hash', 'CHAR(64)').notNullable().unique();
    table.string('label', 60).nullable();
    table.timestamp('issued_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('revoked_at').nullable();
    table
      .bigInteger('issued_by')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.index(['student_id', 'revoked_at']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('student_qr_tokens');
}
