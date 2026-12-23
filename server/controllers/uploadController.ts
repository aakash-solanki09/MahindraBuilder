import { Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

// Ensure directory exists
const uploadDir = path.join(process.cwd(), 'public/uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Strict allowlist (SVG/HTML/JS/PHP/executables are explicitly blocked to prevent stored XSS & RCE)
const ALLOWED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif',
  '.mp4', '.webm', '.mov', '.m4v',
]);

const ALLOWED_MIMES = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v',
]);

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif']);
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15MB
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100MB

const hasValidMagicBytes = (filePath: string, ext: string): boolean => {
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    if (bytesRead < 8) return false;

    if (ext === '.jpg' || ext === '.jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (ext === '.png') {
      return (
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
        buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
      );
    }
    if (ext === '.gif') {
      const header = buf.subarray(0, 4).toString('ascii');
      return header === 'GIF8';
    }
    if (ext === '.webp') {
      return (
        bytesRead >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    if (ext === '.avif' || ext === '.mp4' || ext === '.m4v') {
      return buf.subarray(4, 8).toString('ascii') === 'ftyp';
    }
    if (ext === '.mov') {
      const box = buf.subarray(4, 8).toString('ascii');
      return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(box);
    }
    if (ext === '.webm') {
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
};

const safeUnlink = (filePath: string) => {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup errors
  }
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: MAX_VIDEO_BYTES,
    files: 1,
    fields: 5,
    fieldNameSize: 64,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(mime)) {
      return cb(new Error('Unsupported file type. Only standard image and video files are allowed.'));
    }
    cb(null, true);
  },
});

export const handleUpload = (req: Request, res: Response) => {
  upload.any()(req, res, (err: any) => {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ message: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ message: err.message || 'Invalid file upload.' });
    }

    try {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        return res.status(400).json({ message: 'No file uploaded' });
      }

      const file = files[0];
      const ext = path.extname(file.filename).toLowerCase();

      // Remove any unexpected extra files
      for (let i = 1; i < files.length; i++) {
        safeUnlink(files[i].path);
      }

      // Enforce stricter size limit for images
      if (IMAGE_EXTENSIONS.has(ext) && file.size > MAX_IMAGE_BYTES) {
        safeUnlink(file.path);
        return res.status(400).json({ message: 'Image size must be 15MB or smaller.' });
      }

      // Verify actual file magic bytes match declared extension
      if (!hasValidMagicBytes(file.path, ext)) {
        safeUnlink(file.path);
        return res.status(400).json({ message: 'Uploaded file content does not match a valid image or video format.' });
      }

      // Ensure resolved path stays strictly inside uploadDir
      const resolved = path.resolve(file.path);
      const base = path.resolve(uploadDir);
      if (!resolved.startsWith(base + path.sep)) {
        safeUnlink(file.path);
        return res.status(400).json({ message: 'Invalid upload path.' });
      }

      res.json({ url: `/uploads/${file.filename}` });
    } catch (e) {
      console.error('[Upload] error:', e);
      res.status(500).json({ message: 'Upload failed.' });
    }
  });
};
