import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import fisseRoutes from '../../routes/fisse';
import { csrfProtection } from '../../middleware/csrf';
import { ArtisanProfile, FisseConversation, FisseLearningInsight, User } from '../../models';

const app = express();
app.use(express.json());
app.use('/api/v1/fisse', fisseRoutes);
const csrfProtectedApp = express();
csrfProtectedApp.use(express.json());
csrfProtectedApp.use(cookieParser());
csrfProtectedApp.use(csrfProtection);
csrfProtectedApp.use('/api/v1/fisse', fisseRoutes);
process.env.JWT_SECRET = 'test-secret-key';
const configuredVeniceSettings = {
  apiKey: process.env.VENICE_API_KEY,
  firstModel: process.env.VENICE_FIRST_MODEL,
  researchModel: process.env.VENICE_RESEARCH_MODEL,
  visionModel: process.env.VENICE_VISION_MODEL,
};
delete process.env.VENICE_API_KEY;
delete process.env.VENICE_FIRST_MODEL;
delete process.env.VENICE_RESEARCH_MODEL;
delete process.env.VENICE_VISION_MODEL;

afterAll(() => {
  if (configuredVeniceSettings.apiKey) process.env.VENICE_API_KEY = configuredVeniceSettings.apiKey;
  if (configuredVeniceSettings.firstModel) process.env.VENICE_FIRST_MODEL = configuredVeniceSettings.firstModel;
  if (configuredVeniceSettings.researchModel) process.env.VENICE_RESEARCH_MODEL = configuredVeniceSettings.researchModel;
  if (configuredVeniceSettings.visionModel) process.env.VENICE_VISION_MODEL = configuredVeniceSettings.visionModel;
});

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

  it('allows guest Fisse assistance without CSRF while keeping cookie-authenticated requests protected', async () => {
    const guestResponse = await request(csrfProtectedApp)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I want to renovate my kitchen' });

    expect(guestResponse.status).toBe(200);
    expect(guestResponse.body.data.intent).toBe('project');

    const authenticatedResponse = await request(csrfProtectedApp)
      .post('/api/v1/fisse/assist')
      .set('Cookie', 'token=authenticated-session; csrf_token=stale-token')
      .set('X-CSRF-Token', 'different-token')
      .send({ problem: 'I want to renovate my kitchen' });

    expect(authenticatedResponse.status).toBe(403);
    expect(authenticatedResponse.body.error).toBe('CSRF token invalid');
  });

  it('starts a vehicle breakdown chat with empathy, a safety check, and concrete questions', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'My car broke down' });

    expect(response.status).toBe(200);
    expect(response.body.data.message).toContain('Sorry to hear your car broke down');
    expect(response.body.data.message).toContain('hazard lights');
    expect(response.body.data.message).toContain('Avoid standing behind the vehicle');
    expect(response.body.data.message).toContain('safest next step together');
    expect(response.body.data.clarifyingQuestion).toContain('make, model, and year');
    expect(response.body.data.clarifyingQuestion).toContain('Just clicks');
    expect(response.body.data.clarifyingQuestion).toContain('- Nothing happens');
  });

  it('asks different, item-specific follow-up questions for electrical, plumbing, AC, and appliance faults', async () => {
    const cases = [
      {
        problem: 'My bedroom light is not working',
        expectedCategory: 'Electrical issue',
        expectedQuestion: 'one light or socket',
      },
      {
        problem: 'Water is leaking from my kitchen tap',
        expectedCategory: 'Plumbing issue',
        expectedQuestion: 'Where is the water coming from',
      },
      {
        problem: 'My AC is not cooling',
        expectedCategory: 'Air conditioning issue',
        expectedQuestion: 'airflow but no cooling',
      },
      {
        problem: 'My washing machine is making a grinding noise',
        expectedCategory: 'Appliance issue',
        expectedQuestion: 'Which appliance and model',
      },
      {
        problem: 'Solar power issue',
        expectedCategory: 'Solar power issue',
        expectedQuestion: 'Without touching the system',
      },
    ];

    for (const testCase of cases) {
      const response = await request(app)
        .post('/api/v1/fisse/assist')
        .send({ problem: testCase.problem });

      expect(response.status).toBe(200);
      expect(response.body.data.category).toBe(testCase.expectedCategory);
      expect(response.body.data.clarifyingQuestion).toContain(testCase.expectedQuestion);
    }
  });

  it('rejects image data with a MIME type that does not match the actual image bytes', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem: 'What is wrong with this?',
        image: 'data:image/jpeg;base64,aGVsbG8=',
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('valid JPEG, PNG, or WebP');
  });

  it('clearly says when a photo could not be inspected', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem: 'My AC is not cooling',
        image: 'data:image/jpeg;base64,/9j/2Q==',
      });

    expect(response.status).toBe(200);
    expect(response.body.data.imageAnalyzed).toBe(false);
    expect(response.body.data.message).toContain('I couldn’t inspect the photo this time');
    expect(response.body.data.message).toContain('based only on your description');
  });

  it('does not claim to find a professional when no verified match exists', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem: 'My tap is leaking',
        location: 'A location without listed profiles',
        findProfessionals: true,
      });

    expect(response.status).toBe(200);
    expect(response.body.data.artisans).toHaveLength(0);
    expect(response.body.data.message).toContain('couldn’t find verified');
  });

  it('avoids overconfident or hazardous guidance for a vague solar issue', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'Solar power issue' });

    expect(response.status).toBe(200);
    expect(response.body.data.category).toBe('Solar power issue');
    expect(response.body.data.diyPossible).toBe(false);
    expect(response.body.data.message).toContain('identify the cause from this description alone');
    expect(response.body.data.solutions.join(' ')).not.toContain('isolate the inverter');
    expect(response.body.data.solutions.join(' ')).toContain('Do not touch or disconnect');
  });

  it('handles a solar installation as a project rather than a fault', async () => {
    const initialResponse = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I want to install a solar panel in my home' });

    expect(initialResponse.status).toBe(200);
    expect(initialResponse.body.data.clarifyingQuestion).toContain('appliances or rooms');

    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem: 'I want to install a solar panel in my home',
        symptoms: 'I need to power lights, a fridge, and a water pump, with backup when there is no power',
      });

    expect(response.status).toBe(200);
    expect(response.body.data.intent).toBe('installation');
    expect(response.body.data.diyPossible).toBe(false);
    expect(response.body.data.message).toContain('planning a solar installation');
    expect(response.body.data.solutions.join(' ')).toContain('appliances and rooms');
    expect(response.body.data.solutions.join(' ')).not.toContain('fault');

    const existingFault = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I installed solar panels and they are not working' });

    expect(existingFault.status).toBe(200);
    expect(existingFault.body.data.intent).toBe('repair');
    expect(existingFault.body.data.message).toContain('identify the cause from this description alone');
  });

  it('handles a materials request as project planning rather than troubleshooting', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I need building materials' });

    expect(response.status).toBe(200);
    expect(response.body.data.intent).toBe('materials');
    expect(response.body.data.message).toContain('estimate what to buy');
    expect(response.body.data.message).not.toContain('narrow this down');
    expect(response.body.data.clarifyingQuestion).toContain('what area or measurements');
    expect(response.body.data.clarifyingQuestion).not.toContain('symptoms');

    const followUp = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem: 'I need building materials',
        symptoms: 'the measurement is 450 square meter',
        userMessage: 'the measurement is 450 square meter',
        history: [
          { role: 'user', content: 'I need building materials' },
          {
            role: 'assistant',
            content: `${response.body.data.message}\nClarifying question asked: ${response.body.data.clarifyingQuestion}`,
          },
        ],
      });

    expect(followUp.status).toBe(200);
    expect(followUp.body.data.intent).toBe('materials');
    expect(followUp.body.data.message).toContain('450 square meter');
    expect(followUp.body.data.message).not.toBe(response.body.data.message);
    expect(followUp.body.data.clarifyingQuestion).toContain('floor tiling');
    expect(followUp.body.data.solutions.join(' ')).toContain('Area noted: 450 square meter');

    const projectDetails = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem: 'I need building materials',
        symptoms: 'the space measurement is 450 sqm; it is for floor tiling',
        userMessage: 'it is for floor tiling',
        history: [
          { role: 'user', content: 'I need building materials' },
          {
            role: 'assistant',
            content: `${response.body.data.message}\nClarifying question asked: ${response.body.data.clarifyingQuestion}`,
          },
          { role: 'user', content: 'the space measurement is 450 sqm' },
          {
            role: 'assistant',
            content: `${followUp.body.data.message}\nClarifying question asked: ${followUp.body.data.clarifyingQuestion}`,
          },
        ],
      });

    expect(projectDetails.status).toBe(200);
    expect(projectDetails.body.data.message).toContain('450 sqm of floor tiling');
    expect(projectDetails.body.data.message).not.toContain('what the area is for');
    expect(projectDetails.body.data.clarifyingQuestion).toContain('tile size');
    expect(projectDetails.body.data.solutions.join(' ')).toContain('adhesive, grout, and spacers');
  });

  it('uses new details in follow-ups for repair, project, installation, maintenance, and question requests', async () => {
    const cases = [
      {
        problem: 'My AC is not cooling',
        answer: 'The airflow is normal but the room stays warm',
        expectedIntent: 'repair',
        expectedQuestion: 'When did this change start',
      },
      {
        problem: 'I want to renovate my kitchen',
        answer: 'I want new cabinets and more storage',
        expectedIntent: 'project',
        expectedQuestion: 'current layout and plumbing',
      },
      {
        problem: 'I want to install a ceiling fan in my bedroom',
        answer: 'It will go in the main bedroom',
        expectedIntent: 'installation',
        expectedQuestion: 'make or model',
      },
      {
        problem: 'I need maintenance for my air conditioner',
        answer: 'It was last serviced six months ago',
        expectedIntent: 'maintenance',
        expectedQuestion: 'make or model',
      },
      {
        problem: 'What tile should I use for a bathroom floor?',
        answer: 'It is a wet bathroom floor used daily',
        expectedIntent: 'question',
        expectedQuestion: 'brand or model',
      },
      {
        problem: 'Help me with something at home',
        answer: 'I am planning something',
        expectedIntent: 'clarify',
        expectedQuestion: 'Which item or space is involved',
      },
    ];

    for (const testCase of cases) {
      const initial = await request(app)
        .post('/api/v1/fisse/assist')
        .send({ problem: testCase.problem });
      expect(initial.status).toBe(200);

      const followUp = await request(app)
        .post('/api/v1/fisse/assist')
        .send({
          problem: testCase.problem,
          symptoms: testCase.answer,
          userMessage: testCase.answer,
          history: [
            { role: 'user', content: testCase.problem },
            {
              role: 'assistant',
              content: `${initial.body.data.message}\nClarifying question asked: ${initial.body.data.clarifyingQuestion || ''}`,
            },
          ],
        });

      expect(followUp.status).toBe(200);
      expect(followUp.body.data.intent).toBe(testCase.expectedIntent);
      expect(followUp.body.data.message).not.toBe(initial.body.data.message);
      expect(followUp.body.data.clarifyingQuestion).toContain(testCase.expectedQuestion);
    }
  });

  it('uses earlier clarifying questions to avoid repeating them in later turns', async () => {
    const problem = 'My AC is not cooling';
    const initial = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem });
    const firstAnswer = 'The airflow is normal but the room stays warm';
    const firstFollowUp = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem,
        symptoms: firstAnswer,
        userMessage: firstAnswer,
        history: [
          { role: 'user', content: problem },
          {
            role: 'assistant',
            content: `${initial.body.data.message}\nClarifying question asked: ${initial.body.data.clarifyingQuestion}`,
          },
        ],
      });

    const secondFollowUp = await request(app)
      .post('/api/v1/fisse/assist')
      .send({
        problem,
        symptoms: `${firstAnswer}; it began yesterday`,
        userMessage: 'It began yesterday',
        history: [
          { role: 'user', content: problem },
          {
            role: 'assistant',
            content: `${initial.body.data.message}\nClarifying question asked: ${initial.body.data.clarifyingQuestion}`,
          },
          { role: 'user', content: firstAnswer },
          {
            role: 'assistant',
            content: `${firstFollowUp.body.data.message}\nClarifying question asked: ${firstFollowUp.body.data.clarifyingQuestion}`,
          },
        ],
      });

    expect(secondFollowUp.status).toBe(200);
    expect(secondFollowUp.body.data.message).not.toBe(firstFollowUp.body.data.message);
    expect(secondFollowUp.body.data.clarifyingQuestion).toContain('Does the issue happen in every mode');
    expect(secondFollowUp.body.data.clarifyingQuestion).not.toContain('When did this change start');
  });

  it('handles a kitchen renovation as a planning request rather than a repair problem', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I want to renovate my kitchen' });

    expect(response.status).toBe(200);
    expect(response.body.data.intent).toBe('project');
    expect(response.body.data.category).toBe('Home renovation or build project');
    expect(response.body.data.message).toContain('A renovation or build can involve very different scopes');
    expect(response.body.data.clarifyingQuestion).toContain('Which changes matter most in the space');
    expect(response.body.data.clarifyingQuestion).not.toContain('symptoms');
    expect(response.body.data.solutions.join(' ')).toContain('layout');

    const indirectProject = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I am thinking about updating my kitchen' });

    expect(indirectProject.status).toBe(200);
    expect(indirectProject.body.data.intent).toBe('project');
    expect(indirectProject.body.data.message).not.toContain('troubleshooting');

    const urgentFault = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I want to renovate my kitchen, but the socket is sparking' });

    expect(urgentFault.status).toBe(200);
    expect(urgentFault.body.data.category).toBe('Electrical issue');
    expect(urgentFault.body.data.intent).toBe('repair');
    expect(urgentFault.body.data.emergency).toBe(true);
    expect(urgentFault.body.data.diyPossible).toBe(false);
  });

  it('distinguishes questions, installations, maintenance, and material shopping', async () => {
    const question = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'What is the difference between ceramic and porcelain tiles?' });

    expect(question.status).toBe(200);
    expect(question.body.data.intent).toBe('question');
    expect(question.body.data.category).toBe('Home-improvement question');
    expect(question.body.data.solutions).toHaveLength(0);
    expect(question.body.data.clarifyingQuestion).toBeNull();

    const shopping = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I need to buy floor tiles' });

    expect(shopping.status).toBe(200);
    expect(shopping.body.data.intent).toBe('materials');

    const installation = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I want to install a ceiling fan in my bedroom' });

    expect(installation.status).toBe(200);
    expect(installation.body.data.intent).toBe('installation');
    expect(installation.body.data.message).toContain('planning an installation rather than reporting a fault');
    expect(installation.body.data.solutions.join(' ')).toContain('qualified professional');

    const maintenance = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'My air conditioner needs routine servicing' });

    expect(maintenance.status).toBe(200);
    expect(maintenance.body.data.intent).toBe('maintenance');
    expect(maintenance.body.data.message).toContain('planned maintenance rather than a fault');
    expect(maintenance.body.data.solutions.join(' ')).toContain('maintenance schedule');

    const applianceFault = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'My washing machine is making a grinding noise' });

    expect(applianceFault.status).toBe(200);
    expect(applianceFault.body.data.category).toBe('Appliance issue');
    expect(applianceFault.body.data.intent).toBe('repair');
    expect(applianceFault.body.data.solutions.join(' ')).toContain('Do not remove covers');
  });

  it('asks for context instead of assuming an unclear request is a repair', async () => {
    const response = await request(app)
      .post('/api/v1/fisse/assist')
      .send({ problem: 'I need help' });

    expect(response.status).toBe(200);
    expect(response.body.data.intent).toBe('clarify');
    expect(response.body.data.message).toContain('repair, a project, installation, maintenance, or materials');
    expect(response.body.data.clarifyingQuestion).toContain('What are you trying to do');
    expect(response.body.data.message).not.toContain('narrow this down');
  });

  it('saves account-owned topic history and prevents another account from reading it', async () => {
    const id = Date.now();
    const owner = await User.create({
      firstName: 'Fisse',
      lastName: 'Owner',
      email: `fisse-owner-${id}@test.local`,
      phone: `080${String(id).slice(-8)}`,
      password: 'TestPass123!',
      role: 'customer',
      isEmailVerified: true,
    });
    const otherUser = await User.create({
      firstName: 'Other',
      lastName: 'User',
      email: `fisse-other-${id}@test.local`,
      phone: `081${String(id).slice(-8)}`,
      password: 'TestPass123!',
      role: 'customer',
      isEmailVerified: true,
    });
    const ownerToken = jwt.sign({ id: owner._id.toString() }, process.env.JWT_SECRET || 'test-secret-key');
    const otherToken = jwt.sign({ id: otherUser._id.toString() }, process.env.JWT_SECRET || 'test-secret-key');

    const created = await request(app)
      .post('/api/v1/fisse/conversations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ problem: 'I want to install a solar panel in my home' });

    expect(created.status).toBe(201);
    const conversationId = created.body.data._id;
    const startedConversation = await FisseConversation.findById(conversationId).lean();
    expect(startedConversation?.messages.map((message) => message.role)).toEqual(['user']);

    const firstResponse = await request(app)
      .post('/api/v1/fisse/assist')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        problem: 'I want to install a solar panel in my home',
        conversationId,
      });

    expect(firstResponse.status).toBe(200);
    expect(firstResponse.body.data.clarifyingQuestion).toContain('appliances or rooms');

    const advice = await request(app)
      .post('/api/v1/fisse/assist')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        problem: 'I want to install a solar panel in my home',
        symptoms: 'I need to power lights and a fridge',
        conversationId,
        userMessage: 'I need to power lights and a fridge',
      });

    expect(advice.status).toBe(200);
    const conversation = await FisseConversation.findById(conversationId).lean();
    expect(conversation?.messages.map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
    ]);

    const unauthorizedRead = await request(app)
      .get(`/api/v1/fisse/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${otherToken}`);

    expect(unauthorizedRead.status).toBe(404);
  });

  it('only queues an opted-in conversation and removes its contribution when consent is withdrawn', async () => {
    const id = Date.now();
    const owner = await User.create({
      firstName: 'Fisse',
      lastName: 'Consent',
      email: `fisse-consent-${id}@test.local`,
      phone: `082${String(id).slice(-8)}`,
      password: 'TestPass123!',
      role: 'customer',
      isEmailVerified: true,
    });
    const token = jwt.sign({ id: owner._id.toString() }, process.env.JWT_SECRET || 'test-secret-key');
    const conversation = await FisseConversation.create({
      user: owner._id,
      title: 'Air conditioning help',
      problem: 'My air conditioner is not cooling',
      category: 'Air conditioning issue',
      lastResult: { intent: 'repair' },
      messages: [
        {
          role: 'user',
          content: 'My name is Ada Smith. Email ada@example.com, phone 08012345678, address 12 Example Street.',
        },
        { role: 'assistant', content: 'What happens when you switch it on?' },
      ],
    });

    expect(await FisseLearningInsight.countDocuments()).toBe(0);

    const consent = await request(app)
      .put(`/api/v1/fisse/conversations/${conversation._id}/learning-consent`)
      .set('Authorization', `Bearer ${token}`)
      .send({ consent: true });

    expect(consent.status).toBe(201);
    expect(consent.body.data).toEqual({ consent: true, status: 'pending' });
    const optedInConversation = await FisseConversation.findById(conversation._id);
    expect(optedInConversation?.learningConsent).toBe(true);

    const insight = await FisseLearningInsight.findById(optedInConversation?.learningInsightId).lean();
    expect(insight?.messages[0].content).not.toContain('Ada Smith');
    expect(insight?.messages[0].content).not.toContain('ada@example.com');
    expect(insight?.messages[0].content).not.toContain('08012345678');
    expect(insight?.messages[0].content).not.toContain('12 Example Street');
    expect(insight).not.toHaveProperty('user');

    const withdrawal = await request(app)
      .put(`/api/v1/fisse/conversations/${conversation._id}/learning-consent`)
      .set('Authorization', `Bearer ${token}`)
      .send({ consent: false });

    expect(withdrawal.status).toBe(200);
    expect(withdrawal.body.data.consent).toBe(false);
    expect(await FisseLearningInsight.countDocuments()).toBe(0);
    const withdrawnConversation = await FisseConversation.findById(conversation._id).lean();
    expect(withdrawnConversation?.learningConsent).toBe(false);
    expect(withdrawnConversation?.learningInsightId).toBeUndefined();

    const renewedConsent = await request(app)
      .put(`/api/v1/fisse/conversations/${conversation._id}/learning-consent`)
      .set('Authorization', `Bearer ${token}`)
      .send({ consent: true });

    expect(renewedConsent.status).toBe(201);
    const conversationDeletion = await request(app)
      .delete(`/api/v1/fisse/conversations/${conversation._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(conversationDeletion.status).toBe(200);
    expect(await FisseLearningInsight.countDocuments()).toBe(0);
    expect(await FisseConversation.findById(conversation._id)).toBeNull();
  });
});
