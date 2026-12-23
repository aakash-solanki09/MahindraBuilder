import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';
import { escapeRegex, getJwtSecret, isSafeUrl } from '../utils/security';

const BCRYPT_ROUNDS = 12;
const MIN_PASSWORD_LENGTH = 8;
const ALLOWED_ROLES = new Set(['admin', 'client']);

const signToken = (userId: unknown, role: string): string => {
  return jwt.sign(
    { id: String(userId), role },
    getJwtSecret(),
    { algorithm: 'HS256', expiresIn: '8h' }
  );
};

export const login = async (req: Request, res: Response) => {
  try {
    const rawEmail = req.body?.email;
    const rawPassword = req.body?.password;

    if (typeof rawEmail !== 'string' || typeof rawPassword !== 'string') {
      return res.status(400).json({ message: 'Valid email and password are required.' });
    }

    const email = rawEmail.trim();
    const password = rawPassword;

    if (!email || !password || email.length > 254 || password.length > 256) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    const user = await User.findOne({
      email: { $regex: new RegExp(`^${escapeRegex(email)}$`, 'i') },
    });

    // Generic error message prevents email/user enumeration
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = signToken(user._id, user.role);

    res.json({
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        name: user.name,
        brandName: user.brandName,
        brandLogo: user.brandLogo,
      },
    });
  } catch (err) {
    console.error('[Auth] login error:', err);
    res.status(500).json({ message: 'Authentication error.' });
  }
};

export const register = async (req: Request, res: Response) => {
  try {
    const { email, password, role, name } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Valid email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 254) {
      return res.status(400).json({ message: 'Invalid email format.' });
    }

    if (password.length < MIN_PASSWORD_LENGTH || password.length > 256) {
      return res.status(400).json({
        message: `Password must be between ${MIN_PASSWORD_LENGTH} and 256 characters.`,
      });
    }

    const safeRole = typeof role === 'string' && ALLOWED_ROLES.has(role) ? role : 'client';
    const safeName = typeof name === 'string' ? name.trim().slice(0, 100) : '';

    const existing = await User.findOne({
      email: { $regex: new RegExp(`^${escapeRegex(normalizedEmail)}$`, 'i') },
    });
    if (existing) {
      return res.status(409).json({ message: 'A user with this email already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = new User({
      email: normalizedEmail,
      password: hashedPassword,
      role: safeRole,
      name: safeName,
    });
    await user.save();

    res.status(201).json({ message: 'User created' });
  } catch (err) {
    console.error('[Auth] register error:', err);
    res.status(500).json({ message: 'Failed to create user.' });
  }
};

export const updateProfile = async (req: any, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { email, name, currentPassword, newPassword, brandName, brandLogo } = req.body || {};

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (email !== undefined) {
      if (typeof email !== 'string' || email.trim().length === 0 || email.length > 254) {
        return res.status(400).json({ message: 'Invalid email address.' });
      }
      const trimmedEmail = email.trim();
      if (trimmedEmail.toLowerCase() !== user.email.toLowerCase()) {
        const emailExists = await User.findOne({
          email: { $regex: new RegExp(`^${escapeRegex(trimmedEmail)}$`, 'i') },
        });
        if (emailExists && String(emailExists._id) !== String(user._id)) {
          return res.status(400).json({ message: 'Email/Username is already in use' });
        }
        user.email = trimmedEmail;
      }
    }

    if (name !== undefined) {
      if (typeof name !== 'string') {
        return res.status(400).json({ message: 'Invalid name.' });
      }
      user.name = name.trim().slice(0, 100);
    }

    if (brandName !== undefined) {
      if (typeof brandName !== 'string') {
        return res.status(400).json({ message: 'Invalid brand name.' });
      }
      user.brandName = brandName.trim().slice(0, 100);
    }

    if (brandLogo !== undefined) {
      if (typeof brandLogo !== 'string' || !isSafeUrl(brandLogo)) {
        return res.status(400).json({ message: 'Invalid brand logo URL.' });
      }
      user.brandLogo = brandLogo.trim().slice(0, 500);
    }

    if (currentPassword || newPassword) {
      if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
        return res.status(400).json({ message: 'Both current password and new password are required' });
      }

      if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > 256) {
        return res.status(400).json({
          message: `New password must be between ${MIN_PASSWORD_LENGTH} and 256 characters.`,
        });
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(400).json({ message: 'Incorrect current password' });
      }

      user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    }

    await user.save();

    const token = signToken(user._id, user.role);

    res.json({
      message: 'Profile updated successfully',
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        name: user.name,
        brandName: user.brandName,
        brandLogo: user.brandLogo,
      },
    });
  } catch (err) {
    console.error('[Auth] updateProfile error:', err);
    res.status(500).json({ message: 'Failed to update profile.' });
  }
};
