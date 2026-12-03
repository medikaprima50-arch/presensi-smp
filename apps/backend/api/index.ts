import express, { type Express, type Request, type Response } from 'express';

const wrapper: Express = express();
let cachedApp: Express | null = null;

wrapper.use(async (req: Request, res: Response, next) => {
  try {
    if (!cachedApp) {
      const { createApp } = await import('../src/app.js');
      cachedApp = createApp();
    }
    return cachedApp(req, res, next);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      success: false,
      message: 'Backend gagal diinisialisasi',
      error: { code: 'BACKEND_INIT_ERROR', details: message },
    });
  }
});

export default wrapper;
