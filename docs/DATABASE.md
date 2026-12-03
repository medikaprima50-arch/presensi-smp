# Dokumentasi Database (MySQL 8 InnoDB)

Model database menggunakan **Single-School** (tanpa `tenant_id` atau `school_id`) dengan dimensi historis `academic_years` dan `semesters`. Seluruh foreign key menggunakan `ON DELETE RESTRICT` pada tabel historis/transaksional.

## Kelompok Tabel
1. **Auth & Akses (`001`)**: `users`, `roles`, `user_roles`, `refresh_tokens`, `password_resets`
2. **Akademik (`002`, `003`, `006`)**: `academic_years`, `semesters`, `academic_calendars`, `school_holidays`, `grade_levels`, `classes`, `subjects`, `teacher_assignments`, `class_schedules`
3. **Profil & Relasi (`004`, `005`, `007`)**: `students`, `teachers`, `guardians`, `class_students` (riwayat mutasi kelas), `student_guardians`, `student_qr_tokens` (`token_hash CHAR(64) UNIQUE`)
4. **Presensi (`008`, `009`)**: `attendance_sessions`, `attendance_records` (`UNIQUE(session_id, student_id)`), `attendance_corrections`, `attendance_settings`
5. **Wali & Komunikasi (`010`–`013`)**: `leave_requests`, `leave_attachments`, `notifications`, `push_subscriptions`, `notification_outbox` (`event_key UNIQUE`), `announcements`
6. **Operasional (`014`)**: `audit_logs`, `app_settings`, `file_uploads`
