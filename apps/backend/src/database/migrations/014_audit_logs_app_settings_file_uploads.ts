import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('audit_logs', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('actor_user_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.string('action', 100).notNullable();
    table.string('entity_type', 80).notNullable();
    table.string('entity_id', 80).nullable();
    table.json('before_json').nullable();
    table.json('after_json').nullable();
    table.string('ip_address', 45).nullable();
    table.string('user_agent', 255).nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.index(['entity_type', 'entity_id']);
    table.index(['actor_user_id', 'created_at']);
  });

  await knex.schema.createTable('app_settings', (table) => {
    table.string('setting_key', 100).primary();
    table.text('setting_value').nullable();
    table.string('description', 255).nullable();
    table.timestamps(true, true);
  });

  await knex.schema.createTable('file_uploads', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('uploaded_by')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.string('category', 60).notNullable();
    table.string('original_name', 255).notNullable();
    table.string('stored_name', 255).notNullable().unique();
    table.string('mime_type', 100).notNullable();
    table.integer('file_size').unsigned().notNullable();
    table.string('storage_path', 255).notNullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('file_uploads');
  await knex.schema.dropTableIfExists('app_settings');
  await knex.schema.dropTableIfExists('audit_logs');
}
