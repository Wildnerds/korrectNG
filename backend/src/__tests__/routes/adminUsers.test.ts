import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { ArtisanProfile, MaterialOrder, MerchantProfile, Review, User } from '../../models';
import adminRoutes from '../../routes/admin';
import authRoutes from '../../routes/auth';
import { errorHandler } from '../../middleware/errorHandler';
import Booking from '../../models/Booking';

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/auth', authRoutes);
app.use(errorHandler);
const testJwtSecret = 'test-secret-for-admin-user-route-tests-32-chars';

beforeAll(() => {
  process.env.JWT_SECRET = testJwtSecret;
});

async function createUser(role: 'admin' | 'customer' | 'artisan', email: string, phone?: string) {
  return User.create({
    firstName: 'Test',
    lastName: role,
    email,
    password: 'TestPass123!',
    role,
    roles: [role],
    isEmailVerified: true,
    phone,
  });
}

async function createArtisanProfile(userId: string, phoneNumber = '08000000000') {
  return ArtisanProfile.create({
    user: userId,
    businessName: 'Test Tailor',
    slug: `test-tailor-${userId}`,
    trade: 'tailor',
    description: 'Test artisan profile',
    location: 'Ibadan',
    address: 'Test address',
    whatsappNumber: '08000000000',
    phoneNumber,
  });
}

function tokenFor(userId: string) {
  return jwt.sign({ id: userId }, testJwtSecret);
}

describe('admin user management', () => {
  it('finds professionals by their linked mobile number', async () => {
    const suffix = Date.now();
    const admin = await createUser('admin', `admin-phone-search-${suffix}@test.local`);
    const artisan = await createUser(
      'artisan',
      `artisan-phone-search-${suffix}@test.local`,
      '08031234567'
    );
    await createArtisanProfile(artisan._id.toString(), '08031234567');

    const response = await request(app)
      .get('/api/v1/admin/artisans?phone=0803-123-4567')
      .set('Authorization', `Bearer ${tokenFor(admin._id.toString())}`);

    expect(response.status).toBe(200);
    expect(response.body.data.data).toHaveLength(1);
    expect(response.body.data.data[0].user.email).toBe(artisan.email);
  });

  it('deactivates accounts, blocks login, and allows admin reactivation', async () => {
    const suffix = Date.now();
    const admin = await createUser('admin', `admin-status-${suffix}@test.local`);
    const customer = await createUser('customer', `customer-status-${suffix}@test.local`);
    const adminToken = tokenFor(admin._id.toString());
    const customerToken = tokenFor(customer._id.toString());

    const selfDeactivation = await request(app)
      .patch(`/api/v1/admin/users/${admin._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfDeactivation.status).toBe(400);

    const deactivation = await request(app)
      .patch(`/api/v1/admin/users/${customer._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });

    expect(deactivation.status).toBe(200);
    expect((await User.findById(customer._id))?.deactivationSource).toBe('admin');

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: customer.email, password: 'TestPass123!' });
    expect(login.status).toBe(403);

    const protectedRequest = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(protectedRequest.status).toBe(403);

    const reactivation = await request(app)
      .patch(`/api/v1/admin/users/${customer._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true });

    expect(reactivation.status).toBe(200);
    expect((await User.findById(customer._id))?.deactivationSource).toBeUndefined();
    expect((await User.findById(customer._id))?.isActive).toBe(true);
  });

  it('permanently deletes a placeholder account without marketplace history', async () => {
    const suffix = Date.now();
    const admin = await createUser('admin', `admin-delete-${suffix}@test.local`);
    const placeholder = await createUser('customer', `placeholder-${suffix}@test.local`);

    const adminToken = tokenFor(admin._id.toString());
    const rejectedDeletion = await request(app)
      .delete(`/api/v1/admin/users/${placeholder._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmEmail: 'someone-else@test.local' });
    expect(rejectedDeletion.status).toBe(400);
    expect(await User.findById(placeholder._id)).not.toBeNull();

    const response = await request(app)
      .delete(`/api/v1/admin/users/${placeholder._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ confirmEmail: placeholder.email });

    expect(response.status).toBe(200);
    expect(await User.findById(placeholder._id)).toBeNull();
  });

  it('deletes an artisan profile when it has no marketplace history', async () => {
    const suffix = Date.now();
    const admin = await createUser('admin', `admin-artisan-delete-${suffix}@test.local`);
    const artisan = await createUser('artisan', `artisan-delete-${suffix}@test.local`, '08031234567');
    const profile = await createArtisanProfile(artisan._id.toString(), '08031234567');

    const response = await request(app)
      .delete(`/api/v1/admin/users/${artisan._id}`)
      .set('Authorization', `Bearer ${tokenFor(admin._id.toString())}`)
      .send({ confirmPhone: '0803 123 4567' });

    expect(response.status).toBe(200);
    expect(await User.findById(artisan._id)).toBeNull();
    expect(await ArtisanProfile.findById(profile._id)).toBeNull();
  });

  it('preserves artisan accounts and profiles that have reviews', async () => {
    const suffix = Date.now();
    const admin = await createUser('admin', `admin-reviewed-${suffix}@test.local`);
    const artisan = await createUser('artisan', `artisan-reviewed-${suffix}@test.local`);
    const customer = await createUser('customer', `customer-reviewed-${suffix}@test.local`);
    const profile = await createArtisanProfile(artisan._id.toString());
    await Review.create({
      artisan: profile._id,
      customer: customer._id,
      rating: 5,
      title: 'Excellent work',
      text: 'Completed the job well.',
      jobType: 'Tailoring',
    });

    const response = await request(app)
      .delete(`/api/v1/admin/users/${artisan._id}`)
      .set('Authorization', `Bearer ${tokenFor(admin._id.toString())}`)
      .send({ confirmEmail: artisan.email });

    expect(response.status).toBe(409);
    expect(await User.findById(artisan._id)).not.toBeNull();
    expect(await ArtisanProfile.findById(profile._id)).not.toBeNull();
  });
});

describe('admin analytics', () => {
  it('ranks professionals by accepted bookings and merchants by material orders', async () => {
    const suffix = Date.now();
    const admin = await createUser('admin', `admin-analytics-${suffix}@test.local`);
    const customer = await createUser('customer', `customer-analytics-${suffix}@test.local`);
    const bookedArtisan = await createUser('artisan', `booked-artisan-${suffix}@test.local`);
    const otherArtisan = await createUser('artisan', `other-artisan-${suffix}@test.local`);
    const bookedProfile = await createArtisanProfile(bookedArtisan._id.toString());
    const otherProfile = await createArtisanProfile(otherArtisan._id.toString());

    await Booking.create([
      {
        customer: customer._id,
        artisan: bookedArtisan._id,
        artisanProfile: bookedProfile._id,
        jobType: 'Tailoring',
        description: 'Accepted booking',
        location: 'Ibadan',
        address: 'Test address',
        status: 'completed',
      },
      {
        customer: customer._id,
        artisan: bookedArtisan._id,
        artisanProfile: bookedProfile._id,
        jobType: 'Tailoring',
        description: 'Accepted, then cancelled booking',
        location: 'Ibadan',
        address: 'Test address',
        status: 'cancelled',
        statusHistory: [{ status: 'payment_pending', by: customer._id }],
      },
      {
        customer: customer._id,
        artisan: otherArtisan._id,
        artisanProfile: otherProfile._id,
        jobType: 'Tailoring',
        description: 'Unaccepted booking',
        location: 'Ibadan',
        address: 'Test address',
        status: 'pending',
      },
    ]);

    const popularMerchantUser = await createUser('customer', `popular-merchant-${suffix}@test.local`);
    const otherMerchantUser = await createUser('customer', `other-merchant-${suffix}@test.local`);
    const popularMerchant = await MerchantProfile.create({
      user: popularMerchantUser._id,
      businessName: 'Popular Supplies',
      slug: `popular-supplies-${suffix}`,
      category: 'building-materials',
      description: 'Building materials',
      location: 'Ibadan',
      address: 'Merchant address',
      whatsappNumber: '08000000000',
      phoneNumber: '08000000000',
    });
    const otherMerchant = await MerchantProfile.create({
      user: otherMerchantUser._id,
      businessName: 'Other Supplies',
      slug: `other-supplies-${suffix}`,
      category: 'building-materials',
      description: 'Building materials',
      location: 'Ibadan',
      address: 'Merchant address',
      whatsappNumber: '08000000000',
      phoneNumber: '08000000000',
    });

    const createOrder = (
      merchantUserId: string,
      merchantProfileId: string,
      status: 'pending' | 'cancelled' = 'pending'
    ) => ({
      customer: customer._id,
      merchant: merchantUserId,
      merchantProfile: merchantProfileId,
      items: [],
      subtotal: 0,
      totalAmount: 0,
      deliveryType: 'pickup' as const,
      deliveryAddress: 'Pickup',
      status,
    });
    await MaterialOrder.create([
      createOrder(popularMerchantUser._id.toString(), popularMerchant._id.toString()),
      createOrder(popularMerchantUser._id.toString(), popularMerchant._id.toString(), 'cancelled'),
      createOrder(otherMerchantUser._id.toString(), otherMerchant._id.toString()),
    ]);

    const response = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${tokenFor(admin._id.toString())}`);

    expect(response.status).toBe(200);
    expect(response.body.data.topBookedProfessionals[0]).toMatchObject({
      _id: bookedArtisan._id.toString(),
      name: 'Test Tailor',
      count: 2,
    });
    expect(response.body.data.topMerchants[0]).toMatchObject({
      _id: popularMerchant._id.toString(),
      name: 'Popular Supplies',
      count: 2,
    });
  });
});
