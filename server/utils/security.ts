import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new Error('CRITICAL: JWT_SECRET environment variable is not set.');
  }
  if (process.env.NODE_ENV === 'production' && secret.length < 32) {
    throw new Error('CRITICAL: JWT_SECRET must be at least 32 characters in production.');
  }
  return secret;
};

export const isSafeKey = (key: string): boolean => {
  if (!key || FORBIDDEN_KEYS.has(key)) return false;
  if (key.startsWith('$') || key.includes('.')) return false;
  return true;
};

/**
 * Recursively strips MongoDB operator keys ($ne, $gt, etc.), dotted paths,
 * and prototype-pollution keys (__proto__, constructor, prototype).
 */
export const sanitizeValue = (value: any, depth = 0): any => {
  if (depth > 15 || value === null || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  const clean: Record<string, any> = {};
  for (const key of Object.keys(value)) {
    if (!isSafeKey(key)) continue;
    clean[key] = sanitizeValue(value[key], depth + 1);
  }
  return clean;
};

const sanitizeInPlace = (obj: any, depth = 0): void => {
  if (depth > 15 || !obj || typeof obj !== 'object') return;

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      sanitizeInPlace(obj[i], depth + 1);
    }
    return;
  }

  for (const key of Object.keys(obj)) {
    if (!isSafeKey(key)) {
      delete obj[key];
      continue;
    }
    const val = obj[key];
    if (val && typeof val === 'object') {
      sanitizeInPlace(val, depth + 1);
    }
  }
};

export const noSqlSanitizer = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    sanitizeInPlace(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeInPlace(req.params);
  }
  // Express 5 exposes req.query as a read-only getter — mutate nested objects safely if mutable
  if (req.query && typeof req.query === 'object') {
    try {
      sanitizeInPlace(req.query);
    } catch {
      // Ignore if getter returns frozen snapshot; controllers validate string types explicitly
    }
  }
  next();
};

export const escapeRegex = (str: string): string => {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

export const isValidObjectId = (id: unknown): id is string => {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
};

export const getParamString = (param: string | string[] | undefined): string => {
  if (typeof param === 'string') return param;
  if (Array.isArray(param) && typeof param[0] === 'string') return param[0];
  return '';
};

export const isSafeUrl = (value: string): boolean => {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * Strict SSRF protection for Salesforce Web-To-Lead outbound POST requests.
 */
export const isAllowedSalesforceUrl = (urlStr: string): boolean => {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;

  const hostname = parsed.hostname.toLowerCase();
  const envHosts = (process.env.SALESFORCE_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  const allowedHosts = new Set([
    'webto.salesforce.com',
    'test.salesforce.com',
    'webtolead.salesforce.com',
    ...envHosts,
  ]);

  if (allowedHosts.has(hostname)) return true;
  return false;
};
