import { ATTENDANCE_STATUS_LABELS, type AttendanceStatus, type LeaveStatus } from '@smp/shared';

const ATTENDANCE_STYLES: Record<AttendanceStatus, string> = {
  present: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
  late: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
  sick: 'bg-sky-50 text-sky-700 ring-1 ring-sky-600/20',
  permitted: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/20',
  absent: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
  excused: 'bg-violet-50 text-violet-700 ring-1 ring-violet-600/20',
};

export function AttendanceStatusBadge({ status }: { status?: AttendanceStatus | null }) {
  if (!status) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        Belum Tercatat
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${ATTENDANCE_STYLES[status]}`}>
      {ATTENDANCE_STATUS_LABELS[status]}
    </span>
  );
}

const LEAVE_STYLES: Record<LeaveStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
  approved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
  rejected: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
};

const LEAVE_LABELS: Record<LeaveStatus, string> = {
  pending: 'Menunggu',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${LEAVE_STYLES[status]}`}>
      {LEAVE_LABELS[status]}
    </span>
  );
}
