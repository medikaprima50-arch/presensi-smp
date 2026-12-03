import type {
  AttendanceStatus,
  LeaveStatus,
  LeaveType,
  RecordMethod,
  RoleName,
  SessionStatus,
  SessionType,
} from '../constants/index.js';

export interface ApiSuccessResponse<T = unknown> {
  success: true;
  message: string;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    [key: string]: unknown;
  };
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  error: {
    code: string;
    details?: unknown;
  };
}

export interface AuthUser {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  status: 'active' | 'inactive' | 'suspended';
  roles: RoleName[];
  teacherId?: number | null;
  guardianId?: number | null;
  canDailyGate?: boolean;
  canSubjectAttendance?: boolean;
}

export interface AttendanceSessionSummary {
  id: number;
  session_code: string;
  session_type: SessionType;
  class_id: number;
  class_name: string;
  schedule_id: number | null;
  subject_name: string | null;
  teacher_id: number;
  teacher_name: string;
  academic_year_id: number;
  semester_id: number | null;
  attendance_date: string;
  start_time: string;
  end_time: string | null;
  status: SessionStatus;
  total_students?: number;
  recorded_count?: number;
}

export interface AttendanceRecordItem {
  id: number;
  session_id: number;
  student_id: number;
  nis: string;
  full_name: string;
  gender: 'L' | 'P';
  status: AttendanceStatus;
  check_in_at: string | null;
  method: RecordMethod;
  notes: string | null;
  updated_at: string;
}

export interface LeaveRequestItem {
  id: number;
  student_id: number;
  student_name: string;
  nis: string;
  class_name?: string;
  submitted_by: number;
  submitted_by_name?: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  reason: string;
  status: LeaveStatus;
  reviewed_by: number | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}
