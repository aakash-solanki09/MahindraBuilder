import { Request, Response } from 'express';
import { Page } from '../models/Page';
import { getParamString, isValidObjectId } from '../utils/security';

const buildPublishedSnapshot = (payload: any) => ({
  pageName: payload.pageName,
  slug: payload.slug,
  meta: payload.meta,
  sections: payload.sections,
});

const buildPersistedPayload = (payload: any, existing?: any) => {
  const isPublishRequest = payload.published === true;
  const persisted: any = { ...payload };

  if (isPublishRequest) {
    persisted.published = true;
    persisted.publishedAt = payload.publishedAt || new Date();
    persisted.publishedSnapshot = buildPublishedSnapshot(payload);
    return persisted;
  }

  if (existing?.published) {
    persisted.published = true;
    persisted.publishedAt = existing.publishedAt;
    persisted.publishedSnapshot = existing.publishedSnapshot;
    return persisted;
  }

  persisted.published = false;
  return persisted;
};

export const getPageBySlug = async (req: Request, res: Response) => {
  try {
    const slug = getParamString(req.params.slug).trim();
    if (!slug || slug.length > 200) {
      return res.status(400).json({ message: 'Invalid slug' });
    }
    const page = await Page.findOne({ slug });
    if (!page) return res.status(404).json({ message: 'Page not found' });
    res.json(page);
  } catch (err) {
    console.error('[Page] getPageBySlug error:', err);
    res.status(500).json({ message: 'Failed to fetch page.' });
  }
};

export const getPublishedPage = async (req: Request, res: Response) => {
  try {
    const rawSlug = req.query.slug;
    const query: Record<string, any> = { published: true };

    if (rawSlug !== undefined) {
      if (typeof rawSlug !== 'string' || rawSlug.trim().length > 200) {
        return res.status(400).json({ message: 'Invalid slug parameter.' });
      }
      query.slug = rawSlug.trim();
    }

    const page = await Page.findOne(query).lean();
    if (!page) return res.status(404).json({ message: 'No published page found' });

    if (page.publishedSnapshot) {
      return res.json({
        ...page,
        ...page.publishedSnapshot,
        published: true,
      });
    }

    res.json(page);
  } catch (err) {
    console.error('[Page] getPublishedPage error:', err);
    res.status(500).json({ message: 'Failed to fetch published page.' });
  }
};

export const getAllPages = async (_req: Request, res: Response) => {
  try {
    const pages = await Page.find().sort({ updatedAt: -1 });
    res.json(pages);
  } catch (err) {
    console.error('[Page] getAllPages error:', err);
    res.status(500).json({ message: 'Failed to fetch pages.' });
  }
};

export const getPageById = async (req: Request, res: Response) => {
  try {
    const id = getParamString(req.params.id);
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid page ID' });
    }
    const page = await Page.findById(id);
    if (!page) return res.status(404).json({ message: 'Page not found' });
    res.json(page);
  } catch (err) {
    console.error('[Page] getPageById error:', err);
    res.status(500).json({ message: 'Failed to fetch page.' });
  }
};

export const createOrUpdatePage = async (req: Request, res: Response) => {
  try {
    const { id, meta, ...data } = req.body || {};
    const targetId = id || data._id;
    const incomingPayload = { ...data, meta };

    if (targetId) {
      if (!isValidObjectId(targetId)) {
        return res.status(400).json({ message: 'Invalid page ID' });
      }

      const existingById = await Page.findById(targetId);
      if (!existingById) {
        return res.status(404).json({ message: 'Page not found for update' });
      }

      if (typeof data.slug === 'string' && data.slug.trim()) {
        const slugTakenByAnother = await Page.findOne({
          slug: data.slug.trim(),
          _id: { $ne: targetId },
        });
        if (slugTakenByAnother) {
          return res.status(409).json({ message: 'Slug already in use by another page' });
        }
      }

      const payloadById = buildPersistedPayload(incomingPayload, existingById);
      const page = await Page.findByIdAndUpdate(targetId, payloadById, { new: true });
      if (page) return res.json(page);
    }

    if (typeof data.slug === 'string' && data.slug.trim()) {
      const slug = data.slug.trim();
      const existing = await Page.findOne({ slug });
      if (existing) {
        if (slug === 'preview') {
          const payloadBySlug = buildPersistedPayload(incomingPayload, existing);
          const updated = await Page.findOneAndUpdate({ slug }, payloadBySlug, { new: true });
          return res.json(updated);
        }
        return res.status(409).json({ message: 'Slug already in use' });
      }
    }

    const payloadForCreate = buildPersistedPayload(incomingPayload);
    const page = new Page(payloadForCreate);
    await page.save();
    res.status(201).json(page);
  } catch (err) {
    console.error('[Page] Save Page Error:', err);
    res.status(500).json({ message: 'Failed to save page.' });
  }
};

export const deletePage = async (req: Request, res: Response) => {
  try {
    const id = getParamString(req.params.id);
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid page ID' });
    }
    const page = await Page.findByIdAndDelete(id);
    if (!page) return res.status(404).json({ message: 'Page not found' });
    res.json({ message: 'Page deleted successfully' });
  } catch (err) {
    console.error('[Page] deletePage error:', err);
    res.status(500).json({ message: 'Failed to delete page.' });
  }
};
