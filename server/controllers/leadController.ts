import { Request, Response } from 'express';
import { Lead } from '../models/Lead';
import { getParamString, isAllowedSalesforceUrl, isSafeKey, isValidObjectId } from '../utils/security';

const STANDARD_SF_FIELDS = ['first_name', 'last_name', 'email', 'company', 'city', 'zip', 'mobile', 'phone'];
const BLOCKED_SURVEY_KEYS = new Set(['_id', 'name', 'email', 'phone', 'mobile', 'createdAt', 'updatedAt', '__v', 'surveyAnswers', 'surveyCompleted', 'surveyCompletedAt']);
const MAX_LEAD_KEYS = 40;
const MAX_VALUE_LENGTH = 2000;
const SURVEY_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

const sanitizeFlatLeadFields = (body: Record<string, any>): Record<string, any> => {
  const clean: Record<string, any> = {};
  const keys = Object.keys(body).slice(0, MAX_LEAD_KEYS);

  for (const key of keys) {
    if (!isSafeKey(key) || key.startsWith('_')) continue;
    const val = body[key];
    if (typeof val === 'string') {
      clean[key] = val.trim().slice(0, MAX_VALUE_LENGTH);
    } else if (typeof val === 'number' || typeof val === 'boolean') {
      clean[key] = val;
    } else if (Array.isArray(val)) {
      clean[key] = val
        .slice(0, 20)
        .filter((item) => typeof item === 'string')
        .map((item) => item.trim().slice(0, 200));
    }
  }
  return clean;
};

export const createLead = async (req: Request, res: Response) => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ message: 'Invalid request payload.' });
    }

    const fieldMap: Record<string, string> =
      req.body._fieldMap && typeof req.body._fieldMap === 'object' ? req.body._fieldMap : {};
    const sfConfig: Record<string, any> =
      req.body._salesforce && typeof req.body._salesforce === 'object' ? req.body._salesforce : {};
    const computedRemarks =
      typeof req.body._computedRemarks === 'string' ? req.body._computedRemarks.trim().slice(0, MAX_VALUE_LENGTH) : '';

    const cleanBody = sanitizeFlatLeadFields(req.body);

    const fullName = String(
      cleanBody.name || `${cleanBody.first_name || ''} ${cleanBody.last_name || ''}`
    ).trim().slice(0, 200);

    const remarks = String(
      computedRemarks || cleanBody.needs || cleanBody.remarks || cleanBody.message || ''
    ).trim().slice(0, MAX_VALUE_LENGTH);

    const email = String(cleanBody.email || '').trim().slice(0, 254);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Valid email address is required.' });
    }

    if (cleanBody.pageId && !isValidObjectId(cleanBody.pageId)) {
      delete cleanBody.pageId;
    }

    const leadPayload = {
      ...cleanBody,
      name: fullName || 'Not specified',
      email,
      phone: String(cleanBody.phone || cleanBody.mobile || '').slice(0, 30),
      needs: String(cleanBody.needs || remarks).slice(0, MAX_VALUE_LENGTH),
      message: String(cleanBody.message || remarks).slice(0, MAX_VALUE_LENGTH),
      interestedIn: String(cleanBody.interestedIn || cleanBody.interest || '').slice(0, 200),
    };

    const lead = new Lead(leadPayload);
    await lead.save();

    // Salesforce Web-To-Lead integration (with strict SSRF allowlist!)
    try {
      const candidateSfUrl =
        typeof sfConfig.url === 'string' && sfConfig.url.trim()
          ? sfConfig.url.trim()
          : (process.env.SALESFORCE_URL || '').trim();
      const sfOrgId = String(
        sfConfig.orgId || process.env.SALESFORCE_ORG_ID || cleanBody.oid || ''
      ).trim();

      if (!candidateSfUrl || !sfOrgId) {
        throw new Error('Missing critical Salesforce Configuration (URL or Org ID).');
      }

      if (!isAllowedSalesforceUrl(candidateSfUrl)) {
        console.warn('[Salesforce] Blocked disallowed URL (SSRF guard):', candidateSfUrl);
        throw new Error('Invalid Salesforce target URL.');
      }

      let sfUrl = candidateSfUrl;
      if (!sfUrl.includes('orgId=') && !sfUrl.includes('oid=')) {
        const separator = sfUrl.includes('?') ? '&' : '?';
        sfUrl = `${sfUrl}${separator}orgId=${encodeURIComponent(sfOrgId)}`;
      }

      const params = new URLSearchParams();
      params.append('oid', sfOrgId);

      const retURL = cleanBody.retURL || process.env.SALESFORCE_RET_URL;
      if (retURL) params.append('retURL', String(retURL));

      const recordType = sfConfig.recordType || process.env.SALESFORCE_RECORD_TYPE || cleanBody.recordType;
      if (recordType) params.append('recordType', String(recordType));

      const leadSource = sfConfig.lead_source || process.env.SALESFORCE_LEAD_SOURCE || cleanBody.lead_source || 'Campaign';
      if (leadSource && !params.has('lead_source')) params.append('lead_source', String(leadSource));

      const entity = cleanBody.Entity__c || 'MESPL';
      if (entity && !params.has('Entity__c')) params.append('Entity__c', String(entity));

      const verticalDh = cleanBody.Vertical_DH__c || 'Not specified';
      if (verticalDh && !params.has('Vertical_DH__c')) params.append('Vertical_DH__c', String(verticalDh));

      const debugFlag =
        process.env.SALESFORCE_DEBUG !== undefined
          ? process.env.SALESFORCE_DEBUG
          : (sfConfig.debug !== undefined ? String(sfConfig.debug) : undefined);
      if (debugFlag !== undefined) {
        params.append('debug', debugFlag);
      }

      const debugEmail = process.env.SALESFORCE_DEBUG_EMAIL || sfConfig.debugEmail;
      if (debugEmail) params.append('debugEmail', String(debugEmail));

      let firstName = String(cleanBody.first_name || '').trim();
      let lastName = String(cleanBody.last_name || '').trim();
      if (fullName && !firstName && !lastName) {
        const parts = fullName.split(/\s+/);
        firstName = parts[0] || '';
        lastName = parts.slice(1).join(' ') || '';
      }
      if (!firstName) firstName = 'Not specified';
      if (!lastName) lastName = 'Not specified';

      params.append('first_name', firstName);
      params.append('last_name', lastName);
      params.append('email', email);
      params.append('company', String(cleanBody.company || 'Not specified'));
      params.append('city', String(cleanBody.city || ''));
      params.append('zip', String(cleanBody.zip || cleanBody.pincode || cleanBody.pin || ''));

      const rawMobile = String(cleanBody.mobile || cleanBody.phone || '');
      const cleanMobile = rawMobile.replace(/\D/g, '');
      const mobile =
        cleanMobile.length === 12 && cleanMobile.startsWith('91')
          ? cleanMobile.slice(2)
          : cleanMobile.length === 11 && cleanMobile.startsWith('0')
            ? cleanMobile.slice(1)
            : cleanMobile.length === 10
              ? cleanMobile
              : '';

      if (mobile) {
        params.append('mobile', mobile);
        params.append('phone', mobile);
      }

      const mapEntries = Object.entries(fieldMap).slice(0, 30);
      for (const [formFieldName, sfFieldId] of mapEntries) {
        if (!isSafeKey(formFieldName) || typeof sfFieldId !== 'string' || !sfFieldId.trim()) continue;
        if (STANDARD_SF_FIELDS.includes(formFieldName)) continue;

        const value = cleanBody[formFieldName];
        if (value !== undefined && value !== null && !params.has(sfFieldId)) {
          params.append(sfFieldId.slice(0, 64), String(value).slice(0, MAX_VALUE_LENGTH));
        }
      }

      if (!params.has('00N4x00000bbbE3')) {
        params.append(
          '00N4x00000bbbE3',
          String(cleanBody['00N4x00000bbbE3'] || cleanBody.interestedIn || cleanBody.interest || 'Surface Express')
        );
      }
      if (!params.has('00N4x00000bbbEM') && remarks) {
        params.append('00N4x00000bbbEM', remarks);
      }

      const sfRes = await fetch(sfUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'MahindraLogistics-WebToLead/1.0',
        },
        body: params.toString(),
        signal: AbortSignal.timeout(10000),
      });

      if (process.env.NODE_ENV !== 'production') {
        const sfResText = await sfRes.text();
        console.log('[Salesforce] Lead forwarded. Status:', sfRes.status, 'Preview:', sfResText.slice(0, 300));
      } else {
        console.log('[Salesforce] Lead forwarded. Status:', sfRes.status);
      }
    } catch (sfEx: any) {
      console.error('[Salesforce] Lead forwarding error:', sfEx?.message || sfEx);
      return res.status(400).json({ message: 'Salesforce integration error.' });
    }

    res.status(201).json({ message: 'Lead captured successfully', leadId: lead._id });
  } catch (err) {
    console.error('[Lead] createLead error:', err);
    res.status(500).json({ message: 'Failed to capture lead.' });
  }
};

export const updateLeadAdditionalDetails = async (req: Request, res: Response) => {
  try {
    const id = getParamString(req.params.id);
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid inquiry ID' });
    }

    const { surveyAnswers } = req.body || {};
    if (!surveyAnswers || typeof surveyAnswers !== 'object' || Array.isArray(surveyAnswers)) {
      return res.status(400).json({ message: 'Survey answers payload is required' });
    }

    const sanitizedAnswers: Record<string, string | string[]> = {};
    const updateFields: Record<string, any> = {};

    const entries = Object.entries(surveyAnswers).slice(0, 30);
    for (const [key, val] of entries) {
      if (!isSafeKey(key) || BLOCKED_SURVEY_KEYS.has(key) || key.length > 100) continue;

      if (typeof val === 'string') {
        const cleanVal = val.trim().slice(0, 1000);
        sanitizedAnswers[key] = cleanVal;
        updateFields[key] = cleanVal;
      } else if (Array.isArray(val)) {
        const cleanArr = val
          .slice(0, 20)
          .filter((item) => typeof item === 'string')
          .map((item) => item.trim().slice(0, 300));
        sanitizedAnswers[key] = cleanArr;
        updateFields[key] = cleanArr;
      }
    }

    if (Object.keys(sanitizedAnswers).length === 0) {
      return res.status(400).json({ message: 'No valid survey answers provided.' });
    }

    updateFields.surveyAnswers = sanitizedAnswers;
    updateFields.surveyCompleted = true;
    updateFields.surveyCompletedAt = new Date();

    // Only allow one-time survey submission within 24h of lead creation (prevents tampering with historical leads)
    const updatedLead = await Lead.findOneAndUpdate(
      {
        _id: id,
        surveyCompleted: { $ne: true },
        createdAt: { $gte: new Date(Date.now() - SURVEY_WINDOW_MS) },
      },
      { $set: updateFields },
      { new: true }
    );

    if (!updatedLead) {
      return res.status(404).json({ message: 'Inquiry not found or survey already submitted.' });
    }

    return res.json({
      success: true,
      message: 'Additional details saved successfully',
      leadId: updatedLead._id,
    });
  } catch (err) {
    console.error('[Survey] Error updating additional details:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const getAllLeads = async (_req: Request, res: Response) => {
  try {
    const leads = await Lead.find().sort({ createdAt: -1 });
    res.json(leads);
  } catch (err) {
    console.error('[Lead] getAllLeads error:', err);
    res.status(500).json({ message: 'Failed to fetch leads.' });
  }
};
