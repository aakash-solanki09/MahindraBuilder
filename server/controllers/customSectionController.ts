import { Request, Response } from 'express';
import { CustomSection } from '../models/CustomSection';
import { getParamString, isValidObjectId } from '../utils/security';

export const getAllTemplates = async (_req: Request, res: Response) => {
  try {
    const templates = await CustomSection.find().sort({ createdAt: -1 });
    res.json(templates);
  } catch (err) {
    console.error('[CustomSection] getAllTemplates error:', err);
    res.status(500).json({ message: 'Failed to fetch templates.' });
  }
};

export const createTemplate = async (req: Request, res: Response) => {
  try {
    const { name, content, styles, type } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Template name is required.' });
    }
    const template = new CustomSection({
      name: name.trim().slice(0, 150),
      content,
      styles,
      type: typeof type === 'string' ? type.slice(0, 50) : 'custom',
    });
    const saved = await template.save();
    res.status(201).json(saved);
  } catch (err) {
    console.error('[CustomSection] createTemplate error:', err);
    res.status(400).json({ message: 'Failed to create template.' });
  }
};

export const updateTemplate = async (req: Request, res: Response) => {
  try {
    const id = getParamString(req.params.id);
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid template ID.' });
    }
    const { name, content, styles, type } = req.body || {};
    const updated = await CustomSection.findByIdAndUpdate(
      id,
      {
        ...(typeof name === 'string' ? { name: name.trim().slice(0, 150) } : {}),
        content,
        styles,
        type: typeof type === 'string' ? type.slice(0, 50) : 'custom',
      },
      { new: true }
    );
    if (!updated) return res.status(404).json({ message: 'Template not found' });
    res.json(updated);
  } catch (err) {
    console.error('[CustomSection] updateTemplate error:', err);
    res.status(400).json({ message: 'Failed to update template.' });
  }
};

export const deleteTemplate = async (req: Request, res: Response) => {
  try {
    const id = getParamString(req.params.id);
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid template ID.' });
    }
    await CustomSection.findByIdAndDelete(id);
    res.json({ message: 'Template deleted' });
  } catch (err) {
    console.error('[CustomSection] deleteTemplate error:', err);
    res.status(500).json({ message: 'Failed to delete template.' });
  }
};
