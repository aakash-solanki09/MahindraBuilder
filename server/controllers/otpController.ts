import { Request, Response } from 'express';
import { Otp } from '../models/Otp';
import https from 'https';
import dns from 'dns';
import net from 'net';
import crypto from 'crypto';

// Prefer IPv4 first to avoid IPv6 connection timeout issues
dns.setDefaultResultOrder('ipv4first');

const MAX_OTP_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30s per mobile number
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes

const getSmsConfig = () => {
  const apiUrl = process.env.SMS_API_URL || 'https://mahindralogistics.com/sms-sending/sms-api.php';
  const authToken = process.env.SMS_AUTH_TOKEN || '';
  const senderId = process.env.SMS_SENDER_ID || 'ALYTEP';
  const rejectUnauthorized = process.env.SMS_ALLOW_INSECURE_TLS !== 'true';
  return { apiUrl, authToken, senderId, rejectUnauthorized };
};

/**
 * Cryptographically secure 4-digit OTP generator
 */
const generateOtp = (): string => {
  return String(crypto.randomInt(1000, 10000));
};

const timingSafeEquals = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * Send OTP via the configured Mahindra Logistics SMS API
 */
const sendSmsOtp = async (mobile: string, otp: string): Promise<boolean> => {
  const { apiUrl, authToken, senderId, rejectUnauthorized } = getSmsConfig();

  if (!authToken) {
    console.error('[SMS OTP] SMS_AUTH_TOKEN is not configured.');
    return false;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(apiUrl);
    if (parsedUrl.protocol !== 'https:') {
      console.error('[SMS OTP] Refusing insecure non-HTTPS SMS_API_URL.');
      return false;
    }
  } catch {
    console.error('[SMS OTP] Invalid SMS_API_URL.');
    return false;
  }

  return new Promise((resolve) => {
    try {
      const message = `Use OTP ${otp} to log in to the Alyte App. Please do not share this OTP with anyone for security reasons.`;

      const postData = JSON.stringify({
        mobile,
        message,
        senderId,
      });

      const options: https.RequestOptions = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port ? Number(parsedUrl.port) : 443,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: 'POST',
        headers: {
          'X-AUTH': authToken,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
          'Connection': 'close',
          'User-Agent': 'MahindraLogistics-Server/1.0',
        },
        rejectUnauthorized,
        timeout: 45000,
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            if (res.statusCode === 200 && json.success === true && json.providerResponse?.status === 'OK') {
              resolve(true);
            } else {
              resolve(false);
            }
          } catch {
            resolve(res.statusCode === 200);
          }
        });
      });

      req.on('error', (err) => {
        console.error('[SMS OTP] Request error:', err.message);
        resolve(false);
      });

      req.on('timeout', () => {
        console.error('[SMS OTP] Request timeout');
        req.destroy();
        resolve(false);
      });

      req.write(postData);
      req.end();
    } catch (err) {
      console.error('[SMS OTP] Failed to send SMS:', err);
      resolve(false);
    }
  });
};

/**
 * POST /api/otp/send-otp
 */
export const sendOtp = async (req: Request, res: Response) => {
  try {
    const mobile = req.body?.mobile;

    if (typeof mobile !== 'string' || !mobile.trim()) {
      return res.status(400).json({ message: 'Mobile number is required.' });
    }

    const cleanMobile = mobile.replace(/\D/g, '');
    const isValid =
      cleanMobile.length === 10 ||
      (cleanMobile.length === 12 && cleanMobile.startsWith('91'));

    if (!isValid) {
      return res.status(400).json({
        message: 'Invalid mobile number. Please enter a valid 10-digit Indian mobile number.',
      });
    }

    const normalizedMobile =
      cleanMobile.length === 12 && cleanMobile.startsWith('91')
        ? cleanMobile.slice(2)
        : cleanMobile;

    // Enforce per-mobile resend cooldown to stop SMS bombing
    const recentOtp = await Otp.findOne({
      mobile: normalizedMobile,
      createdAt: { $gte: new Date(Date.now() - OTP_RESEND_COOLDOWN_MS) },
    }).lean();

    if (recentOtp) {
      return res.status(429).json({
        message: 'Please wait 30 seconds before requesting another OTP.',
      });
    }

    // Invalidate any previous unverified OTPs for this mobile
    await Otp.deleteMany({ mobile: normalizedMobile, verified: false });

    const otpCode = generateOtp();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await Otp.create({
      mobile: normalizedMobile,
      otp: otpCode,
      verified: false,
      attempts: 0,
      expiresAt,
    });

    const smsSent = await sendSmsOtp(normalizedMobile, otpCode);
    if (!smsSent) {
      await Otp.deleteMany({ mobile: normalizedMobile, verified: false });
      return res.status(502).json({ message: 'Failed to send OTP via SMS. Please try again.' });
    }

    return res.status(200).json({
      message: 'OTP sent successfully to your mobile number.',
      expiresIn: '5 minutes',
    });
  } catch (err) {
    console.error('[OTP] sendOtp error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

/**
 * POST /api/otp/verify-otp
 */
export const verifyOtp = async (req: Request, res: Response) => {
  try {
    const mobile = req.body?.mobile;
    const otp = req.body?.otp;

    if (typeof mobile !== 'string' || (typeof otp !== 'string' && typeof otp !== 'number')) {
      return res.status(400).json({ message: 'Mobile number and OTP are required.' });
    }

    const cleanMobile = mobile.replace(/\D/g, '');
    const normalizedMobile =
      cleanMobile.length === 12 && cleanMobile.startsWith('91')
        ? cleanMobile.slice(2)
        : cleanMobile;

    const cleanOtp = String(otp).trim();
    if (!/^\d{4}$/.test(cleanOtp)) {
      return res.status(400).json({ message: 'Invalid OTP format.' });
    }

    const otpRecord = await Otp.findOne({
      mobile: normalizedMobile,
      verified: false,
    }).sort({ createdAt: -1 });

    if (!otpRecord) {
      return res.status(400).json({
        message: 'No OTP found for this mobile number. Please request a new OTP.',
      });
    }

    if (new Date() > otpRecord.expiresAt) {
      await otpRecord.deleteOne();
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    const currentAttempts = otpRecord.attempts || 0;
    if (currentAttempts >= MAX_OTP_ATTEMPTS) {
      await otpRecord.deleteOne();
      return res.status(429).json({
        message: 'Too many invalid attempts. Please request a new OTP.',
      });
    }

    if (!timingSafeEquals(otpRecord.otp, cleanOtp)) {
      otpRecord.attempts = currentAttempts + 1;
      if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
        await otpRecord.deleteOne();
        return res.status(429).json({
          message: 'Too many invalid attempts. Please request a new OTP.',
        });
      }
      await otpRecord.save();
      return res.status(400).json({ message: 'Invalid OTP. Please check and try again.' });
    }

    otpRecord.verified = true;
    await otpRecord.save();

    return res.status(200).json({
      message: 'OTP verified successfully.',
      mobile: normalizedMobile,
    });
  } catch (err) {
    console.error('[OTP] verifyOtp error:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
};

/**
 * GET /api/otp/diagnose (Admin-only, disabled in production unless explicitly enabled)
 */
export const diagnoseSms = async (_req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_DIAGNOSTICS !== 'true') {
    return res.status(404).json({ message: 'Not found' });
  }

  const { apiUrl, rejectUnauthorized } = getSmsConfig();
  let hostname = 'mahindralogistics.com';
  try {
    hostname = new URL(apiUrl).hostname;
  } catch {
    // Keep default
  }

  const diagnostics: any = {
    timestamp: new Date().toISOString(),
    dns: {},
    connection: {},
    httpRequest: {},
  };

  try {
    diagnostics.dns.ipv4 = await new Promise((resolve) => {
      dns.resolve4(hostname, (err, addresses) => {
        if (err) resolve({ error: err.message, code: (err as any).code });
        else resolve(addresses);
      });
    });
    diagnostics.dns.defaultOrder = dns.getDefaultResultOrder ? dns.getDefaultResultOrder() : 'unknown';
  } catch (dnsErr: any) {
    diagnostics.dns.error = dnsErr.message;
  }

  try {
    const start = Date.now();
    diagnostics.connection = await new Promise((resolve) => {
      const socket = new net.Socket();
      socket.setTimeout(5000);
      socket.connect(443, hostname, () => {
        const duration = Date.now() - start;
        socket.destroy();
        resolve({ success: true, durationMs: duration });
      });
      socket.on('error', (err) => {
        resolve({ success: false, error: err.message, code: (err as any).code });
      });
      socket.on('timeout', () => {
        socket.destroy();
        resolve({ success: false, error: 'Connection timed out' });
      });
    });
  } catch (connErr: any) {
    diagnostics.connection.error = connErr.message;
  }

  try {
    const start = Date.now();
    diagnostics.httpRequest = await new Promise((resolve) => {
      const options: https.RequestOptions = {
        hostname,
        port: 443,
        path: '/sms-sending/sms-api.php',
        method: 'HEAD',
        rejectUnauthorized,
        timeout: 10000,
      };
      const request = https.request(options, (response) => {
        resolve({ statusCode: response.statusCode, durationMs: Date.now() - start });
      });
      request.on('error', (err: any) => {
        resolve({ error: err.message, code: err.code, durationMs: Date.now() - start });
      });
      request.on('timeout', () => {
        request.destroy();
        resolve({ error: 'Request timed out', durationMs: Date.now() - start });
      });
      request.end();
    });
  } catch (httpErr: any) {
    diagnostics.httpRequest.error = httpErr.message;
  }

  return res.status(200).json(diagnostics);
};
