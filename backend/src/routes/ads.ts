import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import AdCampaign, { IAdCampaign } from '../models/AdCampaign';
import { protect, authorize, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { adminLimiter, searchLimiter } from '../middleware/rateLimiter';

const router = Router();

function usesAllowedProtocol(value: string, protocols: string[]) {
  try {
    return protocols.includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

const imageUrlSchema = z.string().trim().url().refine(
  (value) => usesAllowedProtocol(value, ['https:']),
  'Use a secure HTTPS image URL.'
);
const destinationUrlSchema = z.string().trim().url().refine(
  (value) => usesAllowedProtocol(value, ['http:', 'https:']),
  'Destination must use HTTP or HTTPS.'
);

const campaignFieldsSchema = z.object({
  campaignName: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).optional(),
  imageUrl: imageUrlSchema,
  imagePublicId: z.string().trim().max(255).optional(),
  altText: z.string().trim().min(1).max(180),
  destinationUrl: destinationUrlSchema,
  buttonLabel: z.string().trim().min(1).max(40).default('Learn more'),
  status: z.enum(['draft', 'active', 'paused', 'archived']).default('draft'),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
});

const createCampaignSchema = campaignFieldsSchema.refine(
  ({ startsAt, endsAt }) => !startsAt || !endsAt || startsAt < endsAt,
  { message: 'End date must be after the start date.', path: ['endsAt'] }
);
const updateCampaignSchema = campaignFieldsSchema.partial();

function activeHomepageFilter(now: Date) {
  return {
    placement: 'homepage',
    status: 'active',
    $and: [
      { $or: [{ startsAt: { $exists: false } }, { startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: { $exists: false } }, { endsAt: null }, { endsAt: { $gt: now } }] },
    ],
  };
}

function withCampaignMetrics(campaign: IAdCampaign) {
  const data = campaign.toObject();
  return {
    ...data,
    clickThroughRate: data.impressions ? Math.round((data.clicks / data.impressions) * 10000) / 100 : 0,
  };
}

function validationError(error: z.ZodError) {
  return new AppError(error.issues[0]?.message || 'Invalid ad campaign details.', 400);
}

router.get('/homepage', searchLimiter, async (_req, res, next) => {
  try {
    const ads = await AdCampaign.find(activeHomepageFilter(new Date()))
      .select('title description imageUrl altText buttonLabel')
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();

    res.status(200).json({ success: true, data: ads });
  } catch (error) {
    next(error);
  }
});

router.post('/:id/impression', searchLimiter, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ad campaign ID.' });
    }

    const result = await AdCampaign.updateOne(
      { _id: req.params.id, ...activeHomepageFilter(new Date()) },
      { $inc: { impressions: 1 } }
    );
    if (!result.matchedCount) {
      return res.status(404).json({ success: false, error: 'Ad campaign is not active.' });
    }

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

router.get('/:id/click', searchLimiter, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid ad campaign ID.' });
    }

    const campaign = await AdCampaign.findOneAndUpdate(
      { _id: req.params.id, ...activeHomepageFilter(new Date()) },
      { $inc: { clicks: 1 } },
      { new: true }
    )
      .select('destinationUrl')
      .lean();

    if (!campaign) {
      return res.status(404).json({ success: false, error: 'Ad campaign is not active.' });
    }

    res.redirect(302, campaign.destinationUrl);
  } catch (error) {
    next(error);
  }
});

router.use('/admin', adminLimiter, protect, authorize('admin'));

router.get('/admin', async (_req, res, next) => {
  try {
    const campaigns = await AdCampaign.find({ placement: 'homepage' }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: campaigns.map(withCampaignMetrics) });
  } catch (error) {
    next(error);
  }
});

router.post('/admin', async (req: AuthRequest, res, next) => {
  try {
    const validation = createCampaignSchema.safeParse(req.body);
    if (!validation.success) throw validationError(validation.error);

    const { startsAt, endsAt, ...fields } = validation.data;
    const campaign = await AdCampaign.create({
      ...fields,
      placement: 'homepage',
      startsAt: startsAt || undefined,
      endsAt: endsAt || undefined,
      createdBy: req.user!._id,
    });

    res.status(201).json({ success: true, data: withCampaignMetrics(campaign) });
  } catch (error) {
    next(error);
  }
});

router.patch('/admin/:id', async (req: AuthRequest, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw new AppError('Invalid ad campaign ID.', 400);
    }

    const validation = updateCampaignSchema.safeParse(req.body);
    if (!validation.success) throw validationError(validation.error);

    const campaign = await AdCampaign.findById(req.params.id);
    if (!campaign) throw new AppError('Ad campaign not found.', 404);

    const update = validation.data;
    const startsAt = update.startsAt === undefined ? campaign.startsAt : update.startsAt;
    const endsAt = update.endsAt === undefined ? campaign.endsAt : update.endsAt;
    if (startsAt && endsAt && startsAt >= endsAt) {
      throw new AppError('End date must be after the start date.', 400);
    }

    Object.assign(campaign, update, { updatedBy: req.user!._id });
    await campaign.save();

    res.status(200).json({ success: true, data: withCampaignMetrics(campaign) });
  } catch (error) {
    next(error);
  }
});

export default router;
