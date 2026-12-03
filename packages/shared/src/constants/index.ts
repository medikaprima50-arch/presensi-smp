export const ROLES = {
  ADMIN: 'admin',
  TEACHER: 'teacher',
  GUARDIAN: 'guardian',
} as const;

export type RoleName = (typeof ROLES)[keyof typeof ROLES];

export const ATTENDANCE_STATUS = {
  PRESENT: 'present',
  LATE: 'late',
  SICK: 'sick',
  PERMITTED: 'permitted',
  ABSENT: 'absent',
  EXCUSED: 'excused',
} as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUS)[keyof typeof ATTENDANCE_STATUS];

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Hadir',
  late: 'Terlambat',
  sick: 'Sakit',
  permitted: 'Izin',
  absent: 'Alpha',
  excused: 'Dispensasi',
};

export const SESSION_TYPE = {
  DAILY: 'daily',
  SUBJECT: 'subject',
} as const;

export type SessionType = (typeof SESSION_TYPE)[keyof typeof SESSION_TYPE];

export const SESSION_STATUS = {
  OPEN: 'open',
  CLOSED: 'closed',
  CANCELLED: 'cancelled',
} as const;

export type SessionStatus = (typeof SESSION_STATUS)[keyof typeof SESSION_STATUS];

export const RECORD_METHOD = {
  QR: 'qr',
  MANUAL: 'manual',
  APPROVED_LEAVE: 'approved_leave',
  SYSTEM: 'system',
} as const;

export type RecordMethod = (typeof RECORD_METHOD)[keyof typeof RECORD_METHOD];

export const LEAVE_TYPE = {
  SICK: 'sick',
  PERMITTED: 'permitted',
  EXCUSED: 'excused',
} as const;

export type LeaveType = (typeof LEAVE_TYPE)[keyof typeof LEAVE_TYPE];

export const LEAVE_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
} as const;

export type LeaveStatus = (typeof LEAVE_STATUS)[keyof typeof LEAVE_STATUS];

export const DAY_OF_WEEK_LABELS: Record<number, string> = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
  7: 'Minggu',
};
