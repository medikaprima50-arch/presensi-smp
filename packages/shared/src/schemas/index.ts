import { z } from 'zod';

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Email atau nomor HP wajib diisi'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Password saat ini wajib diisi'),
  newPassword: z.string().min(8, 'Password baru minimal 8 karakter'),
});

export const createSessionSchema = z.object({
  sessionType: z.enum(['daily', 'subject']),
  classId: z.coerce.number().int().positive(),
  scheduleId: z.coerce.number().int().positive().optional().nullable(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Format jam HH:mm').optional(),
});

export const scanQrSchema = z.object({
  qrToken: z.string().trim().min(16, 'Token QR tidak valid'),
});

export const manualAttendanceSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  status: z.enum(['present', 'late', 'sick', 'permitted', 'absent', 'excused']),
  notes: z.string().max(500).optional().nullable(),
});

export const correctAttendanceSchema = z.object({
  newStatus: z.enum(['present', 'late', 'sick', 'permitted', 'absent', 'excused']),
  reason: z.string().trim().min(3, 'Alasan koreksi wajib diisi').max(500),
});

export const createLeaveRequestSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  leaveType: z.enum(['sick', 'permitted', 'excused']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(5, 'Alasan minimal 5 karakter').max(1000),
});

export const reviewLeaveRequestSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  reviewNote: z.string().max(500).optional().nullable(),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(200),
  content: z.string().trim().min(5),
  targetAudience: z.enum(['all', 'guardians', 'teachers', 'grade', 'class']),
  targetGradeLevelId: z.coerce.number().int().positive().optional().nullable(),
  targetClassId: z.coerce.number().int().positive().optional().nullable(),
  isPinned: z.boolean().optional().default(false),
  publishNow: z.boolean().optional().default(true),
});
