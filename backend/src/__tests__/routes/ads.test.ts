import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import AdCampaign from '../../models/AdCampaign';
import { User } from '../../models';
import adsRoutes from '../../routes/ads';
import { errorHandler } from '../../middleware/errorHandler';

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/v1/ads', adsRoutes);
app.use(errorHandler);

const testJwtSecret = 'test-secret-for-admin-ad-route-tests-32-chars';

beforeAll(() => {
  process.env.JWT_SECRET = testJwtSecret;
});

async function createAdmin() {
  return User.create({
    firstName: 'Ad',
    lastName: 'Admin',
    email: `ad-admin-${Date.now()}@test.local`,
    password: 'TestPass123!',
    role: 'admin',
    roles: ['admin'],
    isEmailVerified: true,
  });
}

function tokenFor(userId: string) {
  return jwt.sign({ id: userId }, testJwtSecret);
}

async function createCampaign(
  createdBy: string,
  overrides: Partial<{
    campaignName: string;
    status: 'draft' | 'active' | 'paused' | 'archived';
    startsAt: Date;
    endsAt: Date;
  }> = {}
) {
  return AdCampaign.create({
    campaignName: overrides.campaignName || 'Test campaign',
    title: 'Test offer',
    description: 'A featured promotion',
    imageUrl: 'https://res.cloudinary.com/test/image/upload/ad.jpg',
    imagePublicId: 'korrectng/ads/test-ad',
    altText: 'A featured offer',
    destinationUrl: 'https://example.com/promotion',
    buttonLabel: 'Learn more',
    placement: 'homepage',
    status: overrides.status || 'active',
    startsAt: overrides.startsAt,
    endsAt: overrides.endsAt,
    createdBy,
  });
}

describe('homepage ads', () => {
  it('serves active campaigns and records impressions, clicks, and CTR', async () => {
    const admin = await createAdmin();
    const active = await createCampaign(admin._id.toString());
    await createCampaign(admin._id.toString(), { status: 'paused', campaignName: 'Paused' });
    await createCampaign(admin._id.toString(), {
      campaignName: 'Scheduled',
      startsAt: new Date(Date.now() + 60_000),
    });
    await createCampaign(admin._id.toString(), {
      campaignName: 'Expired',
      endsAt: new Date(Date.now() - 60_000),
    });

    const homepageResponse = await request(app).get('/api/v1/ads/homepage');
    expect(homepageResponse.status).toBe(200);
    expect(homepageResponse.body.data.map((ad: { _id: string }) => ad._id)).toEqual([
      active._id.toString(),
    ]);

    const impressionResponse = await request(app)
      .post(`/api/v1/ads/${active._id}/impression`);
    expect(impressionResponse.status).toBe(200);

    const clickResponse = await request(app)
      .get(`/api/v1/ads/${active._id}/click`)
      .redirects(0);
    expect(clickResponse.status).toBe(302);
    expect(clickResponse.headers.location).toBe('https://example.com/promotion');

    const adminResponse = await request(app)
      .get('/api/v1/ads/admin')
      .set('Authorization', `Bearer ${tokenFor(admin._id.toString())}`);
    expect(adminResponse.status).toBe(200);
    const activeMetrics = adminResponse.body.data.find((ad: { _id: string }) => ad._id === active._id.toString());
    expect(activeMetrics).toMatchObject({
      impressions: 1,
      clicks: 1,
      clickThroughRate: 100,
    });
  });

  it('rejects unsafe destinations and invalid campaign date ranges', async () => {
    const admin = await createAdmin();
    const token = tokenFor(admin._id.toString());
    const payload = {
      campaignName: 'Unsafe campaign',
      title: 'Unsafe offer',
      imageUrl: 'https://res.cloudinary.com/test/image/upload/ad.jpg',
      altText: 'Unsafe offer',
      destinationUrl: 'javascript:alert(1)',
      buttonLabel: 'Open',
      startsAt: new Date(Date.now() + 60_000).toISOString(),
      endsAt: new Date(Date.now() - 60_000).toISOString(),
    };

    const response = await request(app)
      .post('/api/v1/ads/admin')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(response.status).toBe(400);
    expect(await AdCampaign.countDocuments()).toBe(0);
  });
});
