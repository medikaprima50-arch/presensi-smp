import type { Request, Response } from 'express';

let cachedApp: ((req: Request, res: Response) => unknown) | null = null;

export default async function handler(req: Request, res: Response) {
  try {
    if (!cachedApp) {
      const { createApp } = await import('../src/app.js');
      cachedApp = createApp();
    }
    return cachedApp(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      success: false,
      message: 'Backend gagal diinisialisasi',
      error: { code: 'BACKEND_INIT_ERROR', details: message },
    });
  }
}
