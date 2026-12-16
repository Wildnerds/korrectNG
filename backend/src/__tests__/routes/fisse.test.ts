import express from 'express';
import request from 'supertest';
import fisseRoutes from '../../routes/fisse';
import { ArtisanProfile, User } from '../../models';

const app = express();
app.use(express.json());
app.use('/api/v1/fisse', fisseRoutes);

describe('Fisse DIY assistance', () => {
  it('returns safe DIY steps first and only searches professionals when requested', async () => {
    const id = Date.now();
    const user = await User.create({
      firstName: 'Test',
      lastName: 'Artisan',
      email: `fisse-${id}@test.local`,
      phone: '08087654321',
      password: 'TestPass123!',
      role: 'artisan',
      isEmailVerified: true,
    });
    const profile = await ArtisanProfile.create({
      user: user._id,
      businessName: 'AC Repair Lagos',
      slug: `ac-repair-${id}`,
      trade: 'ac-tech',
      description: 'AC repairs and maintenance',
      location: 'Lagos',
      address: '123 Test Street, Lagos',
      whatsappNumber: '08087654321',
      phoneNumber: '08087654321',
      verificationStatus: 'approved',
      isPublished: true,
    });

    const advice = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'My AC is not cooling', symptoms: 'The room is warm' });

    expect(advice.status).toBe(200);
    expect(advice.body.data.diyPossible).toBe(true);
    expect(advice.body.data.solutions.join(' ')).toContain('filter');
    expect(advice.body.data.artisans).toHaveLength(0);

    const recommendation = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem: 'My AC is not cooling',
        symptoms: 'The room is warm',
        location: 'Lagos',
        findProfessionals: true,
      });

    expect(recommendation.status).toBe(200);
    expect(recommendation.body.data.artisans.map((artisan: { _id: string }) => artisan._id)).toContain(
      profile._id.toString()
    );
  });

  it('does not present electrical hazards as DIY-repairable', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'An electrical wire is sparking' });

    expect(response.status).toBe(200);
    expect(response.body.data.emergency).toBe(true);
    expect(response.body.data.diyPossible).toBe(false);
    expect(response.body.data.solutions.join(' ')).toContain('Do not attempt to open or repair');
  });

  it('avoids overconfident or hazardous guidance for a vague solar issue', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'Solar power issue' });

    expect(response.status).toBe(200);
    expect(response.body.data.category).toBe('Solar power issue');
    expect(response.body.data.diyPossible).toBe(false);
    expect(response.body.data.message).toContain('not enough to identify one');
    expect(response.body.data.solutions.join(' ')).not.toContain('isolate the inverter');
    expect(response.body.data.solutions.join(' ')).toContain('Do not touch or disconnect');
  });
});
