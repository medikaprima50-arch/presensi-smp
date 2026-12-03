import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('notification_outbox', (table) => {
    table.bigIncrements('id').primary();
    table.string('event_key', 180).notNullable().unique();
    table
      .bigInteger('notification_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('notifications')
      .onDelete('RESTRICT');
    table
      .bigInteger('user_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.json('payload_json').notNullable();
    table.enum('status', ['pending', 'processing', 'sent', 'failed']).notNullable().defaultTo('pending');
    table.integer('attempts').unsigned().notNullable().defaultTo(0);
    table.integer('max_attempts').unsigned().notNullable().defaultTo(5);
    table.timestamp('next_attempt_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('sent_at').nullable();
    table.text('last_error').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.index(['status', 'next_attempt_at']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('notification_outbox');
}
