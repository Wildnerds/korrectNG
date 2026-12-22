import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import AdCampaign from '../../models/AdCampaign';
import AdCampaignEvent from '../../models/AdCampaignEvent';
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

    const visitorId = 'c6af4e4f-c3c3-4f4b-9a9d-cdb2cc8dbf1f';
    const impressionResponse = await request(app)
      .post(`/api/v1/ads/${active._id}/impression`)
      .send({ visitorId });
    expect(impressionResponse.status).toBe(200);

    const clickResponse = await request(app)
      .get(`/api/v1/ads/${active._id}/click?visitorId=${visitorId}`)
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

    const reportDate = new Date().toISOString().slice(0, 10);
    const reportResponse = await request(app)
      .get(`/api/v1/ads/admin/reports?from=${reportDate}&to=${reportDate}`)
      .set('Authorization', `Bearer ${tokenFor(admin._id.toString())}`);
    expect(reportResponse.status).toBe(200);
    expect(reportResponse.body.data.summary).toMatchObject({
      impressions: 1,
      clicks: 1,
      uniqueViews: 1,
      uniqueClicks: 1,
    });
  });

  it('limits homepage campaigns and reports unique sessions in the selected date range', async () => {
    const admin = await createAdmin();
    const campaign = await createCampaign(admin._id.toString());
    await Promise.all([
      createCampaign(admin._id.toString(), { campaignName: 'Second active' }),
      createCampaign(admin._id.toString(), { campaignName: 'Third active' }),
      createCampaign(admin._id.toString(), { campaignName: 'Fourth active' }),
    ]);

    const homepageResponse = await request(app).get('/api/v1/ads/homepage');
    expect(homepageResponse.status).toBe(200);
    expect(homepageResponse.body.data).toHaveLength(3);

    const firstVisitor = 'f7aa6fc8-2b36-4d34-a54f-75e240ca9c00';
    const secondVisitor = 'f88bf394-1c86-44a7-ae04-bb59288f2b9f';
    for (const visitorId of [firstVisitor, firstVisitor, secondVisitor]) {
      const response = await request(app)
        .post(`/api/v1/ads/${campaign._id}/impression`)
        .send({ visitorId });
      expect(response.status).toBe(200);
    }

    for (let click = 0; click < 2; click += 1) {
      const response = await request(app)
        .get(`/api/v1/ads/${campaign._id}/click?visitorId=${firstVisitor}`)
        .redirects(0);
      expect(response.status).toBe(302);
    }

    const today = new Date().toISOString().slice(0, 10);
    await AdCampaignEvent.create({
      campaignId: campaign._id,
      eventType: 'impression',
      visitorId: '4dd38d73-980f-4d3e-9055-2cd57fd56f10',
      occurredAt: new Date(`${today}T00:00:00.000Z`).getTime() - 1,
    });

    const reportResponse = await request(app)
      .get(`/api/v1/ads/admin/reports?from=${today}&to=${today}`)
      .set('Authorization', `Bearer ${tokenFor(admin._id.toString())}`);
    expect(reportResponse.status).toBe(200);
    expect(reportResponse.body.data.summary).toMatchObject({
      impressions: 3,
      clicks: 2,
      uniqueViews: 2,
      uniqueClicks: 1,
      clickThroughRate: 66.67,
    });
    expect(reportResponse.body.data.daily).toHaveLength(1);
    expect(reportResponse.body.data.campaigns[0]).toMatchObject({
      campaignName: 'Test campaign',
      impressions: 3,
      clicks: 2,
      uniqueViews: 2,
      uniqueClicks: 1,
    });

    const invalidRangeResponse = await request(app)
      .get('/api/v1/ads/admin/reports?from=2026-12-22&to=2026-12-21')
      .set('Authorization', `Bearer ${tokenFor(admin._id.toString())}`);
    expect(invalidRangeResponse.status).toBe(400);
  });

  it('lets an admin disable homepage ads without changing campaign statuses', async () => {
    const admin = await createAdmin();
    const campaign = await createCampaign(admin._id.toString());
    const token = tokenFor(admin._id.toString());

    const settingsResponse = await request(app)
      .get('/api/v1/ads/admin/settings')
      .set('Authorization', `Bearer ${token}`);
    expect(settingsResponse.status).toBe(200);
    expect(settingsResponse.body.data.homepageAdsEnabled).toBe(true);

    const disableResponse = await request(app)
      .patch('/api/v1/ads/admin/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ homepageAdsEnabled: false });
    expect(disableResponse.status).toBe(200);
    expect(disableResponse.body.data.homepageAdsEnabled).toBe(false);

    const homepageResponse = await request(app).get('/api/v1/ads/homepage');
    expect(homepageResponse.status).toBe(200);
    expect(homepageResponse.body.data).toEqual([]);

    const impressionResponse = await request(app)
      .post(`/api/v1/ads/${campaign._id}/impression`)
      .send({ visitorId: '4dd38d73-980f-4d3e-9055-2cd57fd56f10' });
    expect(impressionResponse.status).toBe(404);
    const clickResponse = await request(app)
      .get(`/api/v1/ads/${campaign._id}/click`)
      .redirects(0);
    expect(clickResponse.status).toBe(404);

    const stillActiveCampaign = await AdCampaign.findById(campaign._id);
    expect(stillActiveCampaign?.status).toBe('active');
    expect(stillActiveCampaign?.impressions).toBe(0);
    expect(stillActiveCampaign?.clicks).toBe(0);

    const enableResponse = await request(app)
      .patch('/api/v1/ads/admin/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({ homepageAdsEnabled: true });
    expect(enableResponse.status).toBe(200);
    expect((await request(app).get('/api/v1/ads/homepage')).body.data).toHaveLength(1);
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
