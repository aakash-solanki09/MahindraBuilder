import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';
import { getJwtSecret, isValidObjectId } from '../utils/security';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    role: string;
  };
}

export const authenticate = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required. No token provided.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ message: 'Authentication required. Empty token.' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    }) as { id?: unknown; role?: unknown };

    if (!decoded || !isValidObjectId(decoded.id)) {
      return res.status(401).json({ message: 'Authentication failed. Invalid token payload.' });
    }

    // Verify user still exists and always trust the current DB role (prevents stale privilege escalation)
    const user = await User.findById(decoded.id).select('_id role').lean();
    if (!user) {
      return res.status(401).json({ message: 'Authentication failed. User no longer exists.' });
    }

    req.user = {
      id: String(user._id),
      role: user.role,
    };
    next();
  } catch {
    return res.status(401).json({ message: 'Authentication failed. Invalid or expired token.' });
  }
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required.' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Forbidden. Admin privileges required.' });
  }
  next();
};
