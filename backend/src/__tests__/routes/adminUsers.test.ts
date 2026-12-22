import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { User } from '../../models';
import adminRoutes from '../../routes/admin';
import authRoutes from '../../routes/auth';
import { errorHandler } from '../../middleware/errorHandler';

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

async function createUser(role: 'admin' | 'customer', email: string) {
  return User.create({
    firstName: 'Test',
    lastName: role,
    email,
    password: 'TestPass123!',
    role,
    roles: [role],
    isEmailVerified: true,
  });
}

function tokenFor(userId: string) {
  return jwt.sign({ id: userId }, testJwtSecret);
}

describe('admin user management', () => {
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
});
