import type { NextFunction, Request, Response } from 'express';
import type { RoleName } from '@smp/shared';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db } from '../database/knex.js';
import { AppError, sendError } from '../utils/response.js';

export interface AuthenticatedUser {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  roles: RoleName[];
  teacherId: number | null;
  guardianId: number | null;
  canDailyGate: boolean;
  canSubjectAttendance: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface AccessTokenPayload {
  sub: string;
  roles: RoleName[];
  type: 'access';
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Token autentikasi tidak ditemukan');
    }

    const token = header.slice(7).trim();
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.type !== 'access') {
      throw new AppError(401, 'INVALID_TOKEN', 'Jenis token tidak valid');
    }

    const userId = Number(decoded.sub);
    const user = await db('users')
      .where({ id: userId, status: 'active' })
      .whereNull('deleted_at')
      .first();

    if (!user) {
      throw new AppError(401, 'USER_INACTIVE', 'Akun tidak aktif atau tidak ditemukan');
    }

    const roleRows = await db('user_roles')
      .join('roles', 'roles.id', 'user_roles.role_id')
      .where('user_roles.user_id', userId)
      .select('roles.name');

    const teacher = await db('teachers').where({ user_id: userId, is_active: true }).first();
    const guardian = await db('guardians').where({ user_id: userId }).first();

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      roles: roleRows.map((r) => r.name as RoleName),
      teacherId: teacher?.id ?? null,
      guardianId: guardian?.id ?? null,
      canDailyGate: Boolean(teacher?.can_daily_gate),
      canSubjectAttendance: teacher ? Boolean(teacher.can_subject_attendance) : false,
    };

    next();
  } catch (err) {
    if (err instanceof AppError) {
      sendError(res, err.statusCode, err.code, err.message);
      return;
    }
    sendError(res, 401, 'UNAUTHORIZED', 'Sesi autentikasi tidak valid atau kedaluwarsa');
  }
}

export function requireRole(...allowedRoles: RoleName[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 401, 'UNAUTHORIZED', 'Autentikasi diperlukan');
      return;
    }
    const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      sendError(res, 403, 'FORBIDDEN', 'Anda tidak memiliki izin untuk mengakses resource ini');
      return;
    }
    next();
  };
}
