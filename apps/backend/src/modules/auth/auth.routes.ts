import { Router } from 'express';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { changePasswordSchema, loginSchema, type RoleName } from '@smp/shared';
import { env } from '../../config/env.js';
import { db } from '../../database/knex.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/error.js';
import { writeAuditLog } from '../../utils/audit.js';
import { generateOpaqueToken, normalizeIdentifier, sha256 } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/response.js';

export const authRouter = Router();

function signAccessToken(userId: number, roles: RoleName[]): string {
  return jwt.sign({ sub: String(userId), roles, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

function getRefreshExpiryDate(): Date {
  const days = Number.parseInt(env.JWT_REFRESH_EXPIRES_IN, 10) || 7;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function getUserProfile(userId: number) {
  const user = await db('users').where({ id: userId }).whereNull('deleted_at').first();
  if (!user) return null;

  const roleRows = await db('user_roles')
    .join('roles', 'roles.id', 'user_roles.role_id')
    .where('user_roles.user_id', userId)
    .select('roles.name');

  const teacher = await db('teachers').where({ user_id: userId, is_active: true }).first();
  const guardian = await db('guardians').where({ user_id: userId }).first();

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    status: user.status,
    roles: roleRows.map((r) => r.name as RoleName),
    teacherId: teacher?.id ?? null,
    guardianId: guardian?.id ?? null,
    canDailyGate: Boolean(teacher?.can_daily_gate),
    canSubjectAttendance: teacher ? Boolean(teacher.can_subject_attendance) : false,
  };
}

authRouter.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { identifier, password } = req.body;
    const normalized = normalizeIdentifier(identifier);

    const user = await db('users')
      .whereNull('deleted_at')
      .andWhere((qb) => {
        qb.whereRaw('LOWER(email) = ?', [normalized]).orWhere('phone', identifier.trim());
      })
      .first();

    if (!user || !(await argon2.verify(user.password_hash, password))) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email/HP atau password salah');
    }

    if (user.status !== 'active') {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'Akun tidak aktif, hubungi administrator');
    }

    const profile = await getUserProfile(user.id);
    if (!profile) {
      throw new AppError(401, 'USER_NOT_FOUND', 'Profil pengguna tidak ditemukan');
    }

    const accessToken = signAccessToken(user.id, profile.roles);
    const rawRefresh = generateOpaqueToken(32);
    const refreshHash = sha256(rawRefresh);
    const familyId = generateOpaqueToken(16);

    await db.transaction(async (trx) => {
      await trx('refresh_tokens').insert({
        user_id: user.id,
        token_hash: refreshHash,
        family_id: familyId,
        expires_at: getRefreshExpiryDate(),
        ip_address: req.ip ?? null,
        user_agent: req.get('user-agent')?.slice(0, 255) ?? null,
      });

      await trx('users').where({ id: user.id }).update({ last_login_at: trx.fn.now() });
      await writeAuditLog({
        actorUserId: user.id,
        action: 'AUTH_LOGIN',
        entityType: 'users',
        entityId: user.id,
        req,
        trx,
      });
    });

    res.cookie('refreshToken', rawRefresh, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/api/v1/auth',
    });

    sendSuccess(res, { accessToken, user: profile }, 'Login berhasil');
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!rawRefresh || typeof rawRefresh !== 'string') {
      throw new AppError(401, 'MISSING_REFRESH_TOKEN', 'Refresh token tidak ditemukan');
    }

    const tokenHash = sha256(rawRefresh);
    const existing = await db('refresh_tokens').where({ token_hash: tokenHash }).first();

    if (!existing) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token tidak valid');
    }

    // Deteksi token reuse: jika sudah dicabut, cabut seluruh family
    if (existing.revoked_at) {
      await db('refresh_tokens')
        .where({ family_id: existing.family_id })
        .whereNull('revoked_at')
        .update({ revoked_at: db.fn.now() });
      throw new AppError(401, 'TOKEN_REUSE_DETECTED', 'Sesi tidak valid, silakan login ulang');
    }

    if (new Date(existing.expires_at).getTime() < Date.now()) {
      throw new AppError(401, 'REFRESH_EXPIRED', 'Refresh token telah kedaluwarsa');
    }

    const profile = await getUserProfile(existing.user_id);
    if (!profile || profile.status !== 'active') {
      throw new AppError(401, 'USER_INACTIVE', 'Akun tidak aktif');
    }

    const newRawRefresh = generateOpaqueToken(32);
    const newRefreshHash = sha256(newRawRefresh);
    const accessToken = signAccessToken(profile.id, profile.roles);

    await db.transaction(async (trx) => {
      await trx('refresh_tokens').where({ id: existing.id }).update({
        revoked_at: trx.fn.now(),
        replaced_by_hash: newRefreshHash,
      });

      await trx('refresh_tokens').insert({
        user_id: profile.id,
        token_hash: newRefreshHash,
        family_id: existing.family_id,
        expires_at: getRefreshExpiryDate(),
        ip_address: req.ip ?? null,
        user_agent: req.get('user-agent')?.slice(0, 255) ?? null,
      });
    });

    res.cookie('refreshToken', newRawRefresh, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/api/v1/auth',
    });

    sendSuccess(res, { accessToken, user: profile }, 'Token berhasil diperbarui');
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const rawRefresh = req.cookies?.refreshToken || req.body?.refreshToken;
    if (rawRefresh && typeof rawRefresh === 'string') {
      const tokenHash = sha256(rawRefresh);
      await db('refresh_tokens').where({ token_hash: tokenHash }).update({ revoked_at: db.fn.now() });
    }
    res.clearCookie('refreshToken', { path: '/api/v1/auth' });
    sendSuccess(res, null, 'Logout berhasil');
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  sendSuccess(res, { user: req.user }, 'Profil pengguna');
});

authRouter.post('/change-password', requireAuth, validateBody(changePasswordSchema), async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const { currentPassword, newPassword } = req.body;

    const user = await db('users').where({ id: userId }).first();
    if (!user || !(await argon2.verify(user.password_hash, currentPassword))) {
      throw new AppError(400, 'INVALID_PASSWORD', 'Password saat ini salah');
    }

    const newHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await db.transaction(async (trx) => {
      await trx('users').where({ id: userId }).update({ password_hash: newHash, updated_at: trx.fn.now() });
      await trx('refresh_tokens').where({ user_id: userId }).whereNull('revoked_at').update({ revoked_at: trx.fn.now() });
      await writeAuditLog({
        actorUserId: userId,
        action: 'AUTH_CHANGE_PASSWORD',
        entityType: 'users',
        entityId: userId,
        req,
        trx,
      });
    });

    sendSuccess(res, null, 'Password berhasil diperbarui');
  } catch (err) {
    next(err);
  }
});
