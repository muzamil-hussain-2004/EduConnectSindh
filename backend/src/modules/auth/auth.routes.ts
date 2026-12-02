import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import {
  loginLimiter,
  refreshLimiter,
  registerLimiter,
} from '../../middlewares/rateLimit.middleware';
import { validateBody } from '../../middlewares/validate.middleware';
import { authController } from './auth.controller';
import { loginSchema, registerSchema } from './auth.schema';

export const authRoutes = Router();

authRoutes.post(
  '/register',
  registerLimiter,
  validateBody(registerSchema),
  authController.register,
);
authRoutes.post('/login', loginLimiter, validateBody(loginSchema), authController.login);
authRoutes.post('/refresh', refreshLimiter, authController.refresh);
authRoutes.post('/logout', authController.logout);
authRoutes.get('/me', authenticate, authController.me);
