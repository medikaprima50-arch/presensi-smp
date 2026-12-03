import { Router } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { ATTENDANCE_STATUS_LABELS, type AttendanceStatus } from '@smp/shared';
import { db } from '../../database/knex.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { getSchoolLocalDateParts } from '../../utils/crypto.js';
import { sendSuccess } from '../../utils/response.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.get('/attendance/reports/dashboard', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const { dateStr } = getSchoolLocalDateParts();
    const targetDate = (req.query.date as string) || dateStr;
    const classId = req.query.classId ? Number(req.query.classId) : null;

    const [studentCountRow] = await db('students').where({ status: 'active' }).count('* as cnt');
    const [teacherCountRow] = await db('teachers').where({ is_active: true }).count('* as cnt');
    const [classCountRow] = await db('classes').where({ status: 'active' }).count('* as cnt');
    const [pendingLeaveRow] = await db('leave_requests').where({ status: 'pending' }).count('* as cnt');

    const statusQb = db('attendance_records')
      .join('attendance_sessions', 'attendance_sessions.id', 'attendance_records.session_id')
      .where('attendance_sessions.attendance_date', targetDate)
      .where('attendance_sessions.session_type', 'daily');

    if (classId) statusQb.where('attendance_sessions.class_id', classId);

    const statusRows = await statusQb
      .select('attendance_records.status')
      .count('* as cnt')
      .groupBy('attendance_records.status');

    const summary: Record<AttendanceStatus, number> = {
      present: 0,
      late: 0,
      sick: 0,
      permitted: 0,
      absent: 0,
      excused: 0,
    };

    for (const r of statusRows) {
      summary[r.status as AttendanceStatus] = Number(r.cnt);
    }

    // 7-day trend
    const trendRows = await db('attendance_records')
      .join('attendance_sessions', 'attendance_sessions.id', 'attendance_records.session_id')
      .where('attendance_sessions.session_type', 'daily')
      .andWhere('attendance_sessions.attendance_date', '>=', db.raw('DATE_SUB(?, INTERVAL 6 DAY)', [targetDate]))
      .andWhere('attendance_sessions.attendance_date', '<=', targetDate)
      .select(
        db.raw('DATE_FORMAT(attendance_sessions.attendance_date, "%Y-%m-%d") as date'),
        db.raw('SUM(CASE WHEN attendance_records.status IN ("present", "late") THEN 1 ELSE 0 END) as hadir'),
        db.raw('SUM(CASE WHEN attendance_records.status = "late" THEN 1 ELSE 0 END) as terlambat'),
        db.raw('SUM(CASE WHEN attendance_records.status IN ("sick", "permitted", "excused") THEN 1 ELSE 0 END) as izin'),
        db.raw('SUM(CASE WHEN attendance_records.status = "absent" THEN 1 ELSE 0 END) as alpha')
      )
      .groupBy('attendance_sessions.attendance_date')
      .orderBy('attendance_sessions.attendance_date', 'asc');

    sendSuccess(res, {
      date: targetDate,
      totals: {
        students: Number(studentCountRow?.cnt || 0),
        teachers: Number(teacherCountRow?.cnt || 0),
        classes: Number(classCountRow?.cnt || 0),
        pendingLeaves: Number(pendingLeaveRow?.cnt || 0),
      },
      todaySummary: summary,
      trend: trendRows.map((t) => ({
        date: t.date,
        hadir: Number(t.hadir || 0),
        terlambat: Number(t.terlambat || 0),
        izin: Number(t.izin || 0),
        alpha: Number(t.alpha || 0),
      })),
    });
  } catch (err) {
    next(err);
  }
});

async function queryReportRows(filters: {
  startDate: string;
  endDate: string;
  classId?: number;
  status?: string;
  sessionType?: string;
}) {
  const qb = db('attendance_records')
    .join('attendance_sessions', 'attendance_sessions.id', 'attendance_records.session_id')
    .join('students', 'students.id', 'attendance_records.student_id')
    .join('classes', 'classes.id', 'attendance_sessions.class_id')
    .leftJoin('class_schedules', 'class_schedules.id', 'attendance_sessions.schedule_id')
    .leftJoin('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
    .leftJoin('subjects', 'subjects.id', 'teacher_assignments.subject_id')
    .whereBetween('attendance_sessions.attendance_date', [filters.startDate, filters.endDate])
    .select(
      'attendance_sessions.attendance_date',
      'attendance_sessions.session_type',
      'classes.name as class_name',
      'subjects.name as subject_name',
      'students.nis',
      'students.full_name as student_name',
      'attendance_records.status',
      'attendance_records.check_in_at',
      'attendance_records.method',
      'attendance_records.notes'
    )
    .orderBy(['attendance_sessions.attendance_date', 'classes.name', 'students.full_name']);

  if (filters.classId) qb.where('attendance_sessions.class_id', filters.classId);
  if (filters.status) qb.where('attendance_records.status', filters.status);
  if (filters.sessionType) qb.where('attendance_sessions.session_type', filters.sessionType);

  return qb.limit(5000);
}

reportsRouter.get('/attendance/reports/daily', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const { dateStr } = getSchoolLocalDateParts();
    const date = (req.query.date as string) || dateStr;
    const rows = await queryReportRows({
      startDate: date,
      endDate: date,
      classId: req.query.classId ? Number(req.query.classId) : undefined,
      status: req.query.status as string | undefined,
      sessionType: req.query.sessionType as string | undefined,
    });
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/attendance/reports/monthly', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const { dateStr } = getSchoolLocalDateParts();
    const month = (req.query.month as string) || dateStr.slice(0, 7);
    const startDate = `${month}-01`;
    const endDate = `${month}-31`;

    const qb = db('attendance_records')
      .join('attendance_sessions', 'attendance_sessions.id', 'attendance_records.session_id')
      .join('students', 'students.id', 'attendance_records.student_id')
      .join('classes', 'classes.id', 'attendance_sessions.class_id')
      .whereBetween('attendance_sessions.attendance_date', [startDate, endDate])
      .select(
        'students.id as student_id',
        'students.nis',
        'students.full_name as student_name',
        'classes.name as class_name',
        db.raw('SUM(CASE WHEN attendance_records.status = "present" THEN 1 ELSE 0 END) as present_count'),
        db.raw('SUM(CASE WHEN attendance_records.status = "late" THEN 1 ELSE 0 END) as late_count'),
        db.raw('SUM(CASE WHEN attendance_records.status = "sick" THEN 1 ELSE 0 END) as sick_count'),
        db.raw('SUM(CASE WHEN attendance_records.status = "permitted" THEN 1 ELSE 0 END) as permitted_count'),
        db.raw('SUM(CASE WHEN attendance_records.status = "absent" THEN 1 ELSE 0 END) as absent_count'),
        db.raw('SUM(CASE WHEN attendance_records.status = "excused" THEN 1 ELSE 0 END) as excused_count')
      )
      .groupBy('students.id', 'students.nis', 'students.full_name', 'classes.name')
      .orderBy(['classes.name', 'students.full_name']);

    if (req.query.classId) qb.where('attendance_sessions.class_id', Number(req.query.classId));

    const rows = await qb;
    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/attendance/reports/export', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const { dateStr } = getSchoolLocalDateParts();
    const format = (req.query.format as string) || 'csv';
    const startDate = (req.query.startDate as string) || dateStr;
    const endDate = (req.query.endDate as string) || dateStr;
    const rows = await queryReportRows({
      startDate,
      endDate,
      classId: req.query.classId ? Number(req.query.classId) : undefined,
      status: req.query.status as string | undefined,
      sessionType: req.query.sessionType as string | undefined,
    });

    if (format === 'xlsx') {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Laporan Presensi');
      ws.columns = [
        { header: 'Tanggal', key: 'date', width: 14 },
        { header: 'Mode', key: 'type', width: 12 },
        { header: 'Kelas', key: 'className', width: 12 },
        { header: 'Mata Pelajaran', key: 'subject', width: 22 },
        { header: 'NIS', key: 'nis', width: 15 },
        { header: 'Nama Siswa', key: 'studentName', width: 28 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Metode', key: 'method', width: 14 },
        { header: 'Catatan', key: 'notes', width: 25 },
      ];
      for (const r of rows) {
        ws.addRow({
          date: String(r.attendance_date).slice(0, 10),
          type: r.session_type === 'daily' ? 'Harian' : 'Mapel',
          className: r.class_name,
          subject: r.subject_name || '-',
          nis: r.nis,
          studentName: r.student_name,
          status: ATTENDANCE_STATUS_LABELS[r.status as AttendanceStatus] || r.status,
          method: r.method,
          notes: r.notes || '',
        });
      }
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="laporan-presensi-${startDate}.xlsx"`);
      await wb.xlsx.write(res);
      res.end();
      return;
    }

    if (format === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="laporan-presensi-${startDate}.pdf"`);
      const doc = new PDFDocument({ margin: 36, size: 'A4' });
      doc.pipe(res);
      doc.fontSize(14).text('Laporan Presensi Siswa SMP', { align: 'center' });
      doc.fontSize(10).text(`Periode: ${startDate} s.d. ${endDate}`, { align: 'center' });
      doc.moveDown();

      for (const r of rows.slice(0, 300)) {
        const label = ATTENDANCE_STATUS_LABELS[r.status as AttendanceStatus] || r.status;
        doc
          .fontSize(9)
          .text(
            `${String(r.attendance_date).slice(0, 10)} | ${r.class_name} | ${r.nis} - ${r.student_name} | ${label} (${r.session_type === 'daily' ? 'Harian' : r.subject_name || 'Mapel'})`
          );
      }
      doc.end();
      return;
    }

    // Default CSV
    const header = 'Tanggal,Mode,Kelas,Mata Pelajaran,NIS,Nama Siswa,Status,Metode,Catatan\n';
    const csvBody = rows
      .map((r) =>
        [
          String(r.attendance_date).slice(0, 10),
          r.session_type,
          r.class_name,
          r.subject_name || '-',
          r.nis,
          `"${String(r.student_name).replace(/"/g, '""')}"`,
          ATTENDANCE_STATUS_LABELS[r.status as AttendanceStatus] || r.status,
          r.method,
          `"${String(r.notes || '').replace(/"/g, '""')}"`,
        ].join(',')
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="laporan-presensi-${startDate}.csv"`);
    res.send(header + csvBody);
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/attendance/students/:id/history', requireRole('admin', 'teacher'), async (req, res, next) => {
  try {
    const studentId = Number(req.params.id);
    const rows = await db('attendance_records')
      .join('attendance_sessions', 'attendance_sessions.id', 'attendance_records.session_id')
      .join('classes', 'classes.id', 'attendance_sessions.class_id')
      .leftJoin('class_schedules', 'class_schedules.id', 'attendance_sessions.schedule_id')
      .leftJoin('teacher_assignments', 'teacher_assignments.id', 'class_schedules.teacher_assignment_id')
      .leftJoin('subjects', 'subjects.id', 'teacher_assignments.subject_id')
      .where('attendance_records.student_id', studentId)
      .select(
        'attendance_records.*',
        'attendance_sessions.session_type',
        'attendance_sessions.attendance_date',
        'classes.name as class_name',
        'subjects.name as subject_name'
      )
      .orderBy('attendance_sessions.attendance_date', 'desc')
      .limit(200);

    sendSuccess(res, rows);
  } catch (err) {
    next(err);
  }
});
