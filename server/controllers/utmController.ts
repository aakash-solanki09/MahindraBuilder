import { Request, Response } from 'express';
import { UTM } from '../models/UTM';
import { getParamString, isValidObjectId } from '../utils/security';

const safeStr = (val: unknown, maxLen = 300): string => {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
};

export const captureUTM = async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const utmData = {
      pageId: isValidObjectId(body.pageId) ? body.pageId : undefined,
      pageName: safeStr(body.pageName, 200),
      pageSlug: safeStr(body.pageSlug, 200),
      sourcePath: safeStr(body.sourcePath, 500),
      utm_source: safeStr(body.utm_source, 200),
      utm_medium: safeStr(body.utm_medium, 200),
      utm_campaign: safeStr(body.utm_campaign, 200),
      utm_id: safeStr(body.utm_id, 200),
      utm_term: safeStr(body.utm_term, 200),
      utm_content: safeStr(body.utm_content, 200),
      fullUrl: safeStr(body.fullUrl, 1000),
      referrer: safeStr(req.headers.referer, 1000),
      userAgent: safeStr(req.headers['user-agent'], 500),
      ip: safeStr(req.ip || req.socket.remoteAddress, 64),
    };

    const utm = new UTM(utmData);
    await utm.save();

    res.status(201).json({ message: 'UTM captured', id: utm._id });
  } catch (err) {
    console.error('[UTM] captureUTM error:', err);
    res.status(500).json({ message: 'Failed to capture UTM.' });
  }
};

export const getAllUTMs = async (_req: Request, res: Response) => {
  try {
    const utms = await UTM.find().sort({ createdAt: -1 });
    res.json(utms);
  } catch (err) {
    console.error('[UTM] getAllUTMs error:', err);
    res.status(500).json({ message: 'Failed to fetch UTM records.' });
  }
};

export const getUTMsByPage = async (req: Request, res: Response) => {
  try {
    const pageSlug = getParamString(req.params.pageSlug).trim();
    if (!pageSlug || pageSlug.length > 200) {
      return res.status(400).json({ message: 'Invalid page slug.' });
    }
    const utms = await UTM.find({ pageSlug }).sort({ createdAt: -1 });
    res.json(utms);
  } catch (err) {
    console.error('[UTM] getUTMsByPage error:', err);
    res.status(500).json({ message: 'Failed to fetch UTM records.' });
  }
};
