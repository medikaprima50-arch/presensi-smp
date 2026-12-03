import type { SessionType } from '@smp/shared';

export function timeToSeconds(timeStr: string): number {
  const [h = '0', m = '0', s = '0'] = timeStr.split(':');
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

export function determineAttendanceStatus(
  _sessionType: SessionType,
  checkInTimeStr: string,
  cutoffTimeStr: string
): 'present' | 'late' {
  return timeToSeconds(checkInTimeStr) > timeToSeconds(cutoffTimeStr) ? 'late' : 'present';
}

export function addMinutesToTime(timeStr: string, minutes: number): string {
  const totalSec = timeToSeconds(timeStr) + minutes * 60;
  const h = Math.floor(totalSec / 3600) % 24;
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}
