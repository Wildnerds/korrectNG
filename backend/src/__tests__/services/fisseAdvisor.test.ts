import axios from 'axios';
import { generateFisseResponse } from '../../services/fisseAdvisor';

const originalApiKey = process.env.VENICE_API_KEY;
const originalModel = process.env.VENICE_MODEL;
let post: jest.SpyInstance;

const approvedSteps = [
  'Check the thermostat setting.',
  'Check that the air vents are not blocked.',
];

beforeEach(() => {
  process.env.VENICE_API_KEY = 'test-venice-key';
  process.env.VENICE_MODEL = 'test-chat-model';
  post = jest.spyOn(axios, 'post');
});

afterEach(() => {
  post.mockRestore();
});

afterAll(() => {
  if (originalApiKey) process.env.VENICE_API_KEY = originalApiKey;
  else delete process.env.VENICE_API_KEY;
  if (originalModel) process.env.VENICE_MODEL = originalModel;
  else delete process.env.VENICE_MODEL;
});

describe('generateFisseResponse', () => {
  it('uses Venice and maps only approved steps from its structured response', async () => {
    post.mockResolvedValue({
      data: {
        choices: [{
          message: {
            content: JSON.stringify({
              message: 'The room staying warm can have several causes.^1^',
              relevantStepIndexes: [1, 99, 1],
              clarifyingQuestion: 'Does the unit blow air at all?',
            }),
          },
        }],
        venice_parameters: {
          web_search_citations: [
            { title: 'Official AC guidance', url: 'https://example.com/ac', date: '2026-12-17' },
            { title: 'Unsafe URL', url: 'javascript:alert(1)' },
          ],
        },
      },
    } as never);

    const result = await generateFisseResponse({
      problem: 'My AC is not cooling',
      symptoms: 'The room is warm',
      userMessage: 'It still blows air.',
      category: 'Air conditioning issue',
      diyPossible: true,
      approvedSteps,
      history: [{ role: 'user', content: 'My AC is not cooling' }],
    });

    expect(post).toHaveBeenCalledWith(
      'https://api.venice.ai/api/v1/chat/completions',
      expect.objectContaining({
        model: 'test-chat-model',
        response_format: expect.objectContaining({
          type: 'json_schema',
          json_schema: expect.objectContaining({ name: 'fisse_response', strict: true }),
        }),
        venice_parameters: {
          include_venice_system_prompt: false,
          enable_web_search: 'auto',
          enable_web_citations: true,
          web_search_provider: 'exa',
        },
      }),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-venice-key' }),
        timeout: 12000,
      })
    );
    expect(result).toEqual({
      message: 'The room staying warm can have several causes.^1^',
      solutions: [approvedSteps[1]],
      clarifyingQuestion: 'Does the unit blow air at all?',
      sources: [{ title: 'Official AC guidance', url: 'https://example.com/ac' }],
    });
  });

  it('does not make a Venice request when the API key is missing', async () => {
    delete process.env.VENICE_API_KEY;

    const result = await generateFisseResponse({
      problem: 'A leaking tap',
      symptoms: '',
      userMessage: '',
      category: 'Plumbing issue',
      diyPossible: true,
      approvedSteps,
      history: [],
    });

    expect(result).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});
