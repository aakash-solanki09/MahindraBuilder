import express from 'express';
import path from 'path';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import dns from 'dns';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';

// Prefer IPv4 first to avoid IPv6 connection timeout issues on macOS
dns.setDefaultResultOrder('ipv4first');

import authRoutes from './routes/auth';
import pageRoutes from './routes/page';
import leadRoutes from './routes/lead';
import otpRoutes from './routes/otp';
import customSectionRoutes from './routes/customSections';
import uploadRoutes from './routes/upload';
import utmRoutes from './routes/utm';
import { User } from './models/User';
import { getJwtSecret, noSqlSanitizer } from './utils/security';

dotenv.config();

// Fail fast if JWT_SECRET is missing or weak in production
getJwtSecret();

const app = express();
const PORT = Number(process.env.PORT) || 5011;
const isProduction = process.env.NODE_ENV === 'production';

// Hide Express fingerprint and trust single reverse-proxy hop (Nginx) for real client IPs
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security HTTP headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'same-site' },
    contentSecurityPolicy: false, // Frontend HTML CSP is enforced by Nginx
  })
);

// Strict CORS allowlist
const rawClientUrl = process.env.CLIENT_URL || (isProduction ? '' : 'http://localhost:7001');
const allowedOrigins = rawClientUrl
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);

if (!isProduction && !allowedOrigins.includes('http://localhost:7001')) {
  allowedOrigins.push('http://localhost:7001');
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server / healthcheck requests with no Origin header
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Global & endpoint-specific rate limiting
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again later.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again after 15 minutes.' },
});

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many OTP requests. Please try again later.' },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many verification attempts. Please try again later.' },
});

const leadSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many form submissions. Please try again later.' },
});

const utmLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests.' },
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many uploads. Please try again later.' },
});

// Tightened body limits (uploads use multer directly)
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ limit: '5mb', extended: true }));

// Strip MongoDB operators & prototype-pollution keys
app.use(noSqlSanitizer);

// Safe static media serving (no dotfiles, no directory listings, sandboxed headers)
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox;");
    next();
  },
  express.static(path.join(process.cwd(), 'public/uploads'), {
    dotfiles: 'deny',
    index: false,
    fallthrough: false,
  })
);

// Health check
app.get('/', (_req, res) => {
  res.json({ message: 'Mahindra Logistic API is running successfully!', status: 'online' });
});

// Apply rate limiters
app.use('/api', globalLimiter);
app.use('/api/auth/login', loginLimiter);
app.use('/api/otp/send-otp', otpSendLimiter);
app.use('/api/otp/verify-otp', otpVerifyLimiter);
app.post('/api/leads', leadSubmitLimiter);
app.use('/api/utm', utmLimiter);
app.use('/api/upload', uploadLimiter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/pages', pageRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/otp', otpRoutes);
app.use('/api/custom-sections', customSectionRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/utm', utmRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ message: 'Not found' });
});

// Global Error Handler (never leak stack traces or internal errors in production)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (err?.message === 'Origin not allowed by CORS') {
    return res.status(403).json({ message: 'CORS origin denied' });
  }
  console.error('Global Error Handler:', err?.message || err);
  res.status(status).json({
    message: isProduction ? 'Internal Server Error' : (err?.message || 'Internal Server Error'),
  });
});

mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mahindra-builder')
  .then(async () => {
    console.log('Connected to MongoDB');

    // Only bootstrap initial admin if explicitly provided via environment variables (no hardcoded admin123!)
    const adminExists = await User.findOne({ role: 'admin' }).lean();
    if (!adminExists) {
      const initEmail = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
      const initPassword = process.env.INITIAL_ADMIN_PASSWORD || '';

      if (initEmail && initPassword.length >= 12) {
        const hashedPassword = await bcrypt.hash(initPassword, 12);
        await User.create({
          email: initEmail,
          password: hashedPassword,
          role: 'admin',
          name: 'Admin User',
        });
        console.log('Initial admin user created from environment variables.');
      } else {
        console.warn(
          'No admin user found. Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD (>=12 chars) to bootstrap one.'
        );
      }
    }

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT} (${isProduction ? 'production' : 'development'})`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err?.message || err);
    process.exit(1);
  });
