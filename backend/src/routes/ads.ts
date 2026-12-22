import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import AdCampaign, { IAdCampaign } from '../models/AdCampaign';
import AdCampaignEvent from '../models/AdCampaignEvent';
import HomepageAdSettings from '../models/HomepageAdSettings';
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
const visitorIdSchema = z.string().uuid();
const reportDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Use a valid date in YYYY-MM-DD format.');
const reportQuerySchema = z.object({
  from: reportDateSchema,
  to: reportDateSchema,
}).refine(({ from, to }) => {
  const days = (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000;
  return days >= 0 && days <= 364;
}, 'Date range must be ordered and no longer than 365 days.');
const homepageAdsSettingsSchema = z.object({
  homepageAdsEnabled: z.boolean(),
}).strict();

async function homepageAdsAreEnabled() {
  const settings = await HomepageAdSettings.findById('homepage-ads').select('homepageAdsEnabled').lean();
  return settings?.homepageAdsEnabled ?? true;
}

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
    if (!(await homepageAdsAreEnabled())) {
      return res.status(200).json({ success: true, data: [] });
    }

    const ads = await AdCampaign.find(activeHomepageFilter(new Date()))
      .select('title description imageUrl altText buttonLabel')
      .sort({ createdAt: -1 })
      .limit(3)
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
    const visitorId = visitorIdSchema.safeParse(req.body?.visitorId);
    if (!visitorId.success) {
      return res.status(400).json({ success: false, error: 'A valid visitor session ID is required.' });
    }
    if (!(await homepageAdsAreEnabled())) {
      return res.status(404).json({ success: false, error: 'Homepage ads are currently disabled.' });
    }

    const result = await AdCampaign.updateOne(
      { _id: req.params.id, ...activeHomepageFilter(new Date()) },
      { $inc: { impressions: 1 } }
    );
    if (!result.matchedCount) {
      return res.status(404).json({ success: false, error: 'Ad campaign is not active.' });
    }

    await AdCampaignEvent.create({
      campaignId: req.params.id,
      eventType: 'impression',
      visitorId: visitorId.data,
    });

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
    if (!(await homepageAdsAreEnabled())) {
      return res.status(404).json({ success: false, error: 'Homepage ads are currently disabled.' });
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

    const visitorId = visitorIdSchema.safeParse(req.query.visitorId);
    if (visitorId.success) {
      await AdCampaignEvent.create({
        campaignId: req.params.id,
        eventType: 'click',
        visitorId: visitorId.data,
      });
    }

    res.set('Referrer-Policy', 'no-referrer');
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

router.get('/admin/settings', async (_req, res, next) => {
  try {
    res.status(200).json({
      success: true,
      data: { homepageAdsEnabled: await homepageAdsAreEnabled() },
    });
  } catch (error) {
    next(error);
  }
});

router.patch('/admin/settings', async (req: AuthRequest, res, next) => {
  try {
    const validation = homepageAdsSettingsSchema.safeParse(req.body);
    if (!validation.success) throw validationError(validation.error);

    const settings = await HomepageAdSettings.findByIdAndUpdate(
      'homepage-ads',
      {
        $set: {
          homepageAdsEnabled: validation.data.homepageAdsEnabled,
          updatedBy: req.user!._id,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      data: { homepageAdsEnabled: settings.homepageAdsEnabled },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/admin/reports', async (req, res, next) => {
  try {
    const validation = reportQuerySchema.safeParse(req.query);
    if (!validation.success) throw validationError(validation.error);

    const { from, to } = validation.data;
    const start = new Date(`${from}T00:00:00.000Z`);
    const end = new Date(Date.parse(`${to}T00:00:00.000Z`) + 86_400_000);
    const match = { occurredAt: { $gte: start, $lt: end } };

    const [dailyGroups, summaryGroups, campaignGroups] = await Promise.all([
      AdCampaignEvent.aggregate([
        { $match: match },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: '%Y-%m-%d', date: '$occurredAt', timezone: 'UTC' } },
              eventType: '$eventType',
              visitorId: '$visitorId',
            },
            total: { $sum: 1 },
          },
        },
        {
          $group: {
            _id: { date: '$_id.date', eventType: '$_id.eventType' },
            total: { $sum: '$total' },
            uniqueSessions: { $sum: 1 },
          },
        },
        { $sort: { '_id.date': 1 } },
      ]),
      AdCampaignEvent.aggregate([
        { $match: match },
        {
          $group: {
            _id: { eventType: '$eventType', visitorId: '$visitorId' },
            total: { $sum: 1 },
          },
        },
        {
          $group: {
            _id: '$_id.eventType',
            total: { $sum: '$total' },
            uniqueSessions: { $sum: 1 },
          },
        },
      ]),
      AdCampaignEvent.aggregate([
        { $match: match },
        {
          $group: {
            _id: {
              campaignId: '$campaignId',
              eventType: '$eventType',
              visitorId: '$visitorId',
            },
            total: { $sum: 1 },
          },
        },
        {
          $group: {
            _id: { campaignId: '$_id.campaignId', eventType: '$_id.eventType' },
            total: { $sum: '$total' },
            uniqueSessions: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: AdCampaign.collection.name,
            localField: '_id.campaignId',
            foreignField: '_id',
            as: 'campaign',
          },
        },
        { $unwind: '$campaign' },
        {
          $project: {
            _id: 0,
            campaignId: '$_id.campaignId',
            campaignName: '$campaign.campaignName',
            eventType: '$_id.eventType',
            total: 1,
            uniqueSessions: 1,
          },
        },
        { $sort: { campaignName: 1 } },
      ]),
    ]);

    const dailyByDate = new Map<string, {
      impressions: number;
      clicks: number;
      uniqueViews: number;
      uniqueClicks: number;
    }>();
    for (const group of dailyGroups) {
      const current = dailyByDate.get(group._id.date) || {
        impressions: 0,
        clicks: 0,
        uniqueViews: 0,
        uniqueClicks: 0,
      };
      if (group._id.eventType === 'impression') {
        current.impressions = group.total;
        current.uniqueViews = group.uniqueSessions;
      } else {
        current.clicks = group.total;
        current.uniqueClicks = group.uniqueSessions;
      }
      dailyByDate.set(group._id.date, current);
    }

    const daily = [];
    for (let day = start.getTime(); day < end.getTime(); day += 86_400_000) {
      const date = new Date(day).toISOString().slice(0, 10);
      daily.push({ date, ...dailyByDate.get(date) || {
        impressions: 0,
        clicks: 0,
        uniqueViews: 0,
        uniqueClicks: 0,
      } });
    }

    const summary = {
      impressions: 0,
      clicks: 0,
      uniqueViews: 0,
      uniqueClicks: 0,
    };
    for (const group of summaryGroups) {
      if (group._id === 'impression') {
        summary.impressions = group.total;
        summary.uniqueViews = group.uniqueSessions;
      } else {
        summary.clicks = group.total;
        summary.uniqueClicks = group.uniqueSessions;
      }
    }

    const campaignsById = new Map<string, {
      campaignId: string;
      campaignName: string;
      impressions: number;
      clicks: number;
      uniqueViews: number;
      uniqueClicks: number;
    }>();
    for (const group of campaignGroups) {
      const campaignId = group.campaignId.toString();
      const current = campaignsById.get(campaignId) || {
        campaignId,
        campaignName: group.campaignName,
        impressions: 0,
        clicks: 0,
        uniqueViews: 0,
        uniqueClicks: 0,
      };
      if (group.eventType === 'impression') {
        current.impressions = group.total;
        current.uniqueViews = group.uniqueSessions;
      } else {
        current.clicks = group.total;
        current.uniqueClicks = group.uniqueSessions;
      }
      campaignsById.set(campaignId, current);
    }

    res.status(200).json({
      success: true,
      data: {
        from,
        to,
        summary: {
          ...summary,
          clickThroughRate: summary.impressions
            ? Math.round((summary.clicks / summary.impressions) * 10000) / 100
            : 0,
        },
        daily,
        campaigns: Array.from(campaignsById.values()),
      },
    });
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
