import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('leave_requests', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('student_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('students')
      .onDelete('RESTRICT');
    table
      .bigInteger('submitted_by')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.enum('leave_type', ['sick', 'permitted', 'excused']).notNullable();
    table.date('start_date').notNullable();
    table.date('end_date').notNullable();
    table.text('reason').notNullable();
    table.enum('status', ['pending', 'approved', 'rejected']).notNullable().defaultTo('pending');
    table
      .bigInteger('reviewed_by')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('RESTRICT');
    table.timestamp('reviewed_at').nullable();
    table.string('review_note', 500).nullable();
    table.timestamps(true, true);
    table.index(['student_id', 'status']);
    table.index(['start_date', 'end_date']);
  });

  await knex.schema.createTable('leave_attachments', (table) => {
    table.bigIncrements('id').primary();
    table
      .bigInteger('leave_request_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('leave_requests')
      .onDelete('RESTRICT');
    table.string('original_name', 255).notNullable();
    table.string('stored_path', 255).notNullable();
    table.string('mime_type', 100).notNullable();
    table.integer('file_size').unsigned().notNullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('leave_attachments');
  await knex.schema.dropTableIfExists('leave_requests');
}
