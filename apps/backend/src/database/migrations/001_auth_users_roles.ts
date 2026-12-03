import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('users', (table) => {
    table.bigIncrements('id').primary();
    table.string('name', 150).notNullable();
    table.string('email', 191).nullable().unique();
    table.string('phone', 30).nullable().unique();
    table.string('password_hash', 255).notNullable();
    table.enum('status', ['active', 'inactive', 'suspended']).notNullable().defaultTo('active');
    table.timestamp('last_login_at').nullable();
    table.timestamps(true, true);
    table.timestamp('deleted_at').nullable();
    table.index(['status', 'deleted_at']);
  });

  await knex.schema.createTable('roles', (table) => {
    table.increments('id').primary();
    table.string('name', 50).notNullable().unique();
    table.string('description', 255).nullable();
    table.timestamps(true, true);
  });

  await knex.schema.createTable('user_roles', (table) => {
    table.bigIncrements('id').primary();
    table.bigInteger('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    table.integer('role_id').unsigned().notNullable().references('id').inTable('roles').onDelete('RESTRICT');
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.unique(['user_id', 'role_id']);
  });

  await knex.schema.createTable('refresh_tokens', (table) => {
    table.bigIncrements('id').primary();
    table.bigInteger('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    table.specificType('token_hash', 'CHAR(64)').notNullable().unique();
    table.string('family_id', 64).notNullable();
    table.timestamp('expires_at').notNullable();
    table.timestamp('revoked_at').nullable();
    table.string('replaced_by_hash', 64).nullable();
    table.string('ip_address', 45).nullable();
    table.string('user_agent', 255).nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.index(['user_id', 'revoked_at']);
    table.index(['family_id']);
  });

  await knex.schema.createTable('password_resets', (table) => {
    table.bigIncrements('id').primary();
    table.bigInteger('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('RESTRICT');
    table.specificType('token_hash', 'CHAR(64)').notNullable().unique();
    table.timestamp('expires_at').notNullable();
    table.timestamp('used_at').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('password_resets');
  await knex.schema.dropTableIfExists('refresh_tokens');
  await knex.schema.dropTableIfExists('user_roles');
  await knex.schema.dropTableIfExists('roles');
  await knex.schema.dropTableIfExists('users');
}
