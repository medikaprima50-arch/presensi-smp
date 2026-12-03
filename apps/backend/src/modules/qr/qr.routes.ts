import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { db } from '../../database/knex.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/error.js';
import { writeAuditLog } from '../../utils/audit.js';
import { generateOpaqueToken, hashQrToken } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/response.js';

export const qrRouter = Router();
qrRouter.use(requireAuth, requireRole('admin'));

async function issueQrForStudent(studentId: number, issuedBy: number, label = 'Kartu Pelajar') {
  const rawToken = generateOpaqueToken(24);
  const tokenHash = hashQrToken(rawToken);

  await db.transaction(async (trx) => {
    const student = await trx('students').where({ id: studentId }).first();
    if (!student) {
      throw new AppError(404, 'STUDENT_NOT_FOUND', 'Siswa tidak ditemukan');
    }

    await trx('student_qr_tokens')
      .where({ student_id: studentId })
      .whereNull('revoked_at')
      .update({ revoked_at: trx.fn.now() });

    await trx('student_qr_tokens').insert({
      student_id: studentId,
      token_hash: tokenHash,
      label,
      issued_by: issuedBy,
    });
  });

  const qrDataUrl = await QRCode.toDataURL(rawToken, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
  });

  return { rawToken, qrDataUrl };
}

qrRouter.post('/students/:id/qr/issue', async (req, res, next) => {
  try {
    const studentId = Number(req.params.id);
    const result = await issueQrForStudent(studentId, req.user!.id);
    await writeAuditLog({
      action: 'ISSUE_STUDENT_QR',
      entityType: 'student_qr_tokens',
      entityId: studentId,
      req,
    });

    sendSuccess(res, result, 'Token QR siswa berhasil diterbitkan', 201);
  } catch (err) {
    next(err);
  }
});

qrRouter.post('/students/:id/qr/revoke', async (req, res, next) => {
  try {
    const studentId = Number(req.params.id);
    const updated = await db('student_qr_tokens')
      .where({ student_id: studentId })
      .whereNull('revoked_at')
      .update({ revoked_at: db.fn.now() });

    await writeAuditLog({
      action: 'REVOKE_STUDENT_QR',
      entityType: 'student_qr_tokens',
      entityId: studentId,
      after: { revokedCount: updated },
      req,
    });

    sendSuccess(res, { revokedCount: updated }, 'Token QR siswa berhasil dicabut');
  } catch (err) {
    next(err);
  }
});

const bulkPrintSchema = z.object({
  studentIds: z.array(z.coerce.number().int().positive()).optional(),
  classId: z.coerce.number().int().positive().optional(),
});

qrRouter.post('/students/qr/bulk-print', validateBody(bulkPrintSchema), async (req, res, next) => {
  try {
    const { studentIds, classId } = req.body;
    const qb = db('students')
      .leftJoin('class_students', function () {
        this.on('class_students.student_id', 'students.id').andOnVal('class_students.status', 'active');
      })
      .leftJoin('classes', 'classes.id', 'class_students.class_id')
      .where('students.status', 'active')
      .select('students.id', 'students.nis', 'students.nisn', 'students.full_name', 'students.gender', 'classes.name as class_name');

    if (studentIds?.length) {
      qb.whereIn('students.id', studentIds);
    } else if (classId) {
      qb.where('classes.id', classId);
    }

    const students = await qb.orderBy('students.full_name', 'asc');
    if (students.length === 0) {
      throw new AppError(404, 'NO_STUDENTS', 'Tidak ada siswa aktif untuk dicetak');
    }

    const schoolRow = await db('app_settings').where({ setting_key: 'school_name' }).first();
    const schoolName = schoolRow?.setting_value || 'SMP Negeri 1 Harapan Bangsa';

    const cards = [];
    for (const s of students) {
      const { rawToken, qrDataUrl } = await issueQrForStudent(s.id, req.user!.id, 'Cetak Massal');
      cards.push({
        studentId: s.id,
        nis: s.nis,
        nisn: s.nisn,
        fullName: s.full_name,
        gender: s.gender,
        className: s.class_name || '-',
        schoolName,
        qrToken: rawToken,
        qrDataUrl,
      });
    }

    await writeAuditLog({
      action: 'BULK_PRINT_QR_CARDS',
      entityType: 'student_qr_tokens',
      after: { count: cards.length, classId: classId ?? null },
      req,
    });

    sendSuccess(res, cards, `Berhasil menyiapkan ${cards.length} kartu pelajar QR`);
  } catch (err) {
    next(err);
  }
});
