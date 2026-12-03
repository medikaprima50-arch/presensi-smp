import { describe, expect, it } from 'vitest';
import { addMinutesToTime, determineAttendanceStatus, timeToSeconds } from '../attendance.rules.js';

describe('Attendance Rules', () => {
  it('converts HH:mm:ss to seconds accurately', () => {
    expect(timeToSeconds('07:15:00')).toBe(26100);
    expect(timeToSeconds('00:00:05')).toBe(5);
  });

  it('adds grace minutes to schedule start time', () => {
    expect(addMinutesToTime('07:30:00', 15)).toBe('07:45:00');
    expect(addMinutesToTime('09:50:00', 20)).toBe('10:10:00');
  });

  it('marks present when check-in is on or before cutoff', () => {
    expect(determineAttendanceStatus('daily', '07:00:00', '07:15:00')).toBe('present');
    expect(determineAttendanceStatus('daily', '07:15:00', '07:15:00')).toBe('present');
  });

  it('marks late when check-in is strictly after cutoff', () => {
    expect(determineAttendanceStatus('daily', '07:15:01', '07:15:00')).toBe('late');
    expect(determineAttendanceStatus('subject', '08:05:00', '07:45:00')).toBe('late');
  });
});
