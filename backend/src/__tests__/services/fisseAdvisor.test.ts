import axios from 'axios';
import { generateFisseResponse } from '../../services/fisseAdvisor';
import { log } from '../../utils/logger';

const originalEnv = {
  apiKey: process.env.VENICE_API_KEY,
  baseUrl: process.env.VENICE_BASE_URL,
  firstModel: process.env.VENICE_FIRST_MODEL,
  researchModel: process.env.VENICE_RESEARCH_MODEL,
  visionModel: process.env.VENICE_VISION_MODEL,
};
let post: jest.SpyInstance;

const approvedSteps = [
  'Check the thermostat setting.',
  'Check that the air vents are not blocked.',
];

const firstPassResponse = (needsDeeperSearch: boolean) => ({
  message: 'A few safe checks may help narrow this down.',
  relevantStepIndexes: [1, 99, 1],
  clarifyingQuestion: 'Does the unit blow air at all?',
  trade: 'hvac',
  severity: 'moderate',
  confidence: 0.8,
  permitLikely: false,
  toolsNeeded: [],
  proBrief: 'Air conditioning is not cooling.',
  needsDeeperSearch,
});

beforeEach(() => {
  process.env.VENICE_API_KEY = 'test-venice-key';
  process.env.VENICE_BASE_URL = 'https://api.venice.ai/api/v1';
  process.env.VENICE_FIRST_MODEL = 'test-first-model';
  process.env.VENICE_RESEARCH_MODEL = 'test-specialist-model';
  process.env.VENICE_VISION_MODEL = 'test-specialist-model';
  post = jest.spyOn(axios, 'post');
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  if (originalEnv.apiKey) process.env.VENICE_API_KEY = originalEnv.apiKey;
  else delete process.env.VENICE_API_KEY;
  if (originalEnv.baseUrl) process.env.VENICE_BASE_URL = originalEnv.baseUrl;
  else delete process.env.VENICE_BASE_URL;
  if (originalEnv.firstModel) process.env.VENICE_FIRST_MODEL = originalEnv.firstModel;
  else delete process.env.VENICE_FIRST_MODEL;
  if (originalEnv.researchModel) process.env.VENICE_RESEARCH_MODEL = originalEnv.researchModel;
  else delete process.env.VENICE_RESEARCH_MODEL;
  if (originalEnv.visionModel) process.env.VENICE_VISION_MODEL = originalEnv.visionModel;
  else delete process.env.VENICE_VISION_MODEL;
});

describe('generateFisseResponse', () => {
  it('uses the first-response model alone for straightforward text requests', async () => {
    post.mockResolvedValueOnce({
      data: {
        choices: [{
          message: { content: JSON.stringify(firstPassResponse(false)) },
        }],
      },
    } as never);

    const result = await generateFisseResponse({
      problem: 'My AC is not cooling',
      symptoms: 'The room is warm',
      userMessage: 'It still blows air.',
      category: 'Air conditioning issue',
      intent: 'repair',
      diyPossible: true,
      approvedSteps,
      history: [{ role: 'user', content: 'My AC is not cooling' }],
    });

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(
      'https://api.venice.ai/api/v1/chat/completions',
      expect.objectContaining({
        model: 'test-first-model',
        response_format: expect.objectContaining({
          type: 'json_schema',
          json_schema: expect.objectContaining({ name: 'fisse_first_response', strict: true }),
        }),
        venice_parameters: { include_venice_system_prompt: false },
      }),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-venice-key' }),
        timeout: 25000,
      })
    );
    expect(result).toEqual({
      message: 'A few safe checks may help narrow this down.',
      solutions: [approvedSteps[1]],
      clarifyingQuestion: 'Does the unit blow air at all?',
      sources: [],
    });
  });

  it('keeps informational questions out of repair framing', async () => {
    post
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: JSON.stringify(firstPassResponse(false)) },
          }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                message: 'Ceramic and porcelain tiles differ in density and water absorption.',
                relevantStepIndexes: [],
                clarifyingQuestion: null,
              }),
            },
          }],
        },
      } as never);

    await generateFisseResponse({
      problem: 'What is the difference between ceramic and porcelain tiles?',
      symptoms: '',
      userMessage: '',
      category: 'Home-improvement question',
      intent: 'question',
      diyPossible: true,
      approvedSteps: [],
      history: [],
    });

    const systemPrompt = post.mock.calls[0][1].messages[0].content as string;
    expect(systemPrompt).toContain('The user is asking a general home-improvement question');
    expect(systemPrompt).not.toContain('For repair requests');
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][1].venice_parameters.enable_web_search).toBe('on');
  });

  it('always uses Venice web search for questions even when triage does not request it', async () => {
    post
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: JSON.stringify(firstPassResponse(false)) },
          }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                message: 'The exact requirements depend on the product model. Check its official manual before choosing a compatible part.^1^',
                relevantStepIndexes: [],
                clarifyingQuestion: 'What is the model number?',
              }),
            },
          }],
          venice_parameters: {
            web_search_citations: [
              { title: 'Official product manual', url: 'https://example.com/manual' },
            ],
          },
        },
      } as never);

    const result = await generateFisseResponse({
      problem: 'Which replacement filter fits this AC model?',
      symptoms: '',
      userMessage: 'I need the correct filter size.',
      category: 'Home-improvement question',
      intent: 'question',
      diyPossible: true,
      approvedSteps: [],
      history: [],
    });

    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0][1].messages[0].content).toContain('authoritative source would materially improve accuracy');
    expect(post.mock.calls[1][1].model).toBe('test-specialist-model');
    expect(post.mock.calls[1][1].venice_parameters).toEqual({
      include_venice_system_prompt: false,
      enable_web_search: 'on',
      enable_web_citations: true,
      web_search_provider: 'exa',
    });
    expect(result?.sources).toEqual([{ title: 'Official product manual', url: 'https://example.com/manual' }]);
  });

  it('preserves Markdown structure in concise, safety-first follow-ups', async () => {
    const message = 'Sorry to hear that. Let’s check immediate safety first.\n\nWe can narrow it down step by step.';
    const clarifyingQuestion = [
      'What happens when you try to start it?',
      '',
      '- It cranks but will not start',
      '- It just clicks',
      '- Nothing happens',
    ].join('\n');
    post.mockResolvedValueOnce({
      data: {
        choices: [{
          message: {
            content: JSON.stringify({
              ...firstPassResponse(false),
              message,
              clarifyingQuestion,
            }),
          },
        }],
      },
    } as never);

    const result = await generateFisseResponse({
      problem: 'My car broke down',
      symptoms: '',
      userMessage: '',
      category: 'Vehicle issue',
      intent: 'repair',
      diyPossible: false,
      approvedSteps: [],
      history: [],
    });

    expect(result?.message).toBe(message);
    expect(result?.clarifyingQuestion).toBe(clarifyingQuestion);
    expect(post.mock.calls[0][1].messages[0].content).toContain('Markdown list of concrete observable answer choices');
  });

  it('escalates flagged research and attached photos to the specialist model', async () => {
    post
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: JSON.stringify(firstPassResponse(true)) },
          }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: `\`\`\`json\n${JSON.stringify({
                message: 'The photo appears to show a damaged vent, but it does not confirm the cause.^1^',
                relevantStepIndexes: [0],
                clarifyingQuestion: null,
              })}\n\`\`\``,
            },
          }],
          venice_parameters: {
            web_search_citations: [
              { title: 'Official AC guidance', url: 'https://example.com/ac', date: '2026-12-17' },
            ],
          },
        },
      } as never);

    const imageDataUrl = 'data:image/jpeg;base64,/9j/2Q==';
    const result = await generateFisseResponse({
      problem: 'My AC is not cooling',
      symptoms: 'The room is warm',
      userMessage: 'Can you identify this vent?',
      category: 'Air conditioning issue',
      intent: 'repair',
      diyPossible: true,
      approvedSteps,
      history: [{ role: 'user', content: 'My AC is not cooling' }],
      imageDataUrl,
    });

    expect(post).toHaveBeenCalledTimes(2);
    const firstCall = post.mock.calls[0];
    expect(firstCall[1].model).toBe('test-first-model');
    expect(firstCall[1].messages[1].content).toContain('"imageAttached":true');
    expect(firstCall[1].messages[1].content).not.toContain(imageDataUrl);
    expect(firstCall[1].venice_parameters.enable_web_search).toBeUndefined();

    const specialistCall = post.mock.calls[1];
    expect(specialistCall[1].model).toBe('test-specialist-model');
    expect(specialistCall[1].messages[1].content).toEqual([
      expect.objectContaining({ type: 'text' }),
      { type: 'image_url', image_url: { url: imageDataUrl } },
    ]);
    expect(specialistCall[1].venice_parameters).toEqual({
      include_venice_system_prompt: false,
      enable_web_search: 'on',
      enable_web_citations: true,
      web_search_provider: 'exa',
    });
    expect(result).toEqual({
      message: 'The photo appears to show a damaged vent, but it does not confirm the cause.^1^',
      solutions: [approvedSteps[0]],
      clarifyingQuestion: null,
      sources: [{ title: 'Official AC guidance', url: 'https://example.com/ac' }],
      imageAnalyzed: true,
    });
  });

  it('accepts a vision message without step indexes and adds no unapproved solutions', async () => {
    post
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: JSON.stringify(firstPassResponse(false)) },
          }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                message: 'The photo shows visible damage to the front bumper; it cannot confirm internal mechanical damage.',
                clarifyingQuestion: null,
              }),
            },
          }],
        },
      } as never);

    const result = await generateFisseResponse({
      problem: 'Please inspect this damaged car',
      symptoms: '',
      userMessage: '',
      category: 'Vehicle issue',
      intent: 'repair',
      diyPossible: false,
      approvedSteps,
      history: [],
      imageDataUrl: 'data:image/jpeg;base64,/9j/2Q==',
    });

    expect(result).toEqual({
      message: 'The photo shows visible damage to the front bumper; it cannot confirm internal mechanical damage.',
      solutions: [],
      clarifyingQuestion: null,
      sources: [],
      imageAnalyzed: true,
    });
  });

  it('retries an empty vision response once in JSON-object mode', async () => {
    post
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: JSON.stringify(firstPassResponse(false)) },
          }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: '' },
            finish_reason: 'stop',
          }],
          usage: { completion_tokens: 0 },
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                message: 'The photo shows visible damage to the front bumper.',
                relevantStepIndexes: [],
                clarifyingQuestion: null,
              }),
            },
          }],
        },
      } as never);

    const result = await generateFisseResponse({
      problem: 'Please inspect this damaged car',
      symptoms: '',
      userMessage: '',
      category: 'Vehicle issue',
      intent: 'repair',
      diyPossible: false,
      approvedSteps: [],
      history: [],
      imageDataUrl: 'data:image/jpeg;base64,/9j/2Q==',
    });

    expect(post).toHaveBeenCalledTimes(3);
    expect(post.mock.calls[2][1].response_format).toEqual({ type: 'json_object' });
    expect(post.mock.calls[2][1].messages[1].content).toEqual([
      expect.objectContaining({ type: 'text' }),
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,/9j/2Q==' } },
    ]);
    expect(result?.imageAnalyzed).toBe(true);
    expect(result?.message).toBe('The photo shows visible damage to the front bumper.');
  });

  it('still sends an attached image to vision when the first text response fails', async () => {
    post
      .mockRejectedValueOnce(new Error('Text model unavailable'))
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                message: 'The photo shows a visibly damaged vent, but it does not confirm the cause.',
                relevantStepIndexes: [0],
                clarifyingQuestion: null,
              }),
            },
          }],
        },
      } as never);

    const result = await generateFisseResponse({
      problem: 'My AC is not cooling',
      symptoms: '',
      userMessage: 'Please inspect this photo.',
      category: 'Air conditioning issue',
      intent: 'repair',
      diyPossible: true,
      approvedSteps,
      history: [],
      imageDataUrl: 'data:image/jpeg;base64,/9j/2Q==',
    });

    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][1].model).toBe('test-specialist-model');
    expect(post.mock.calls[1][1].messages[1].content).toEqual([
      expect.objectContaining({ type: 'text' }),
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,/9j/2Q==' } },
    ]);
    expect(result?.imageAnalyzed).toBe(true);
    expect(result?.solutions).toEqual([approvedSteps[0]]);
  });

  it('marks an image uninspected when the vision request fails', async () => {
    const warn = jest.spyOn(log, 'warn').mockImplementation(() => {});
    const providerError = Object.assign(new Error('Request failed'), {
      isAxiosError: true,
      response: {
        status: 401,
        data: { error: { code: 'invalid_api_key', message: 'Invalid API key' } },
      },
      code: 'ERR_BAD_REQUEST',
    });
    post
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: JSON.stringify(firstPassResponse(false)) },
          }],
        },
      } as never)
      .mockRejectedValueOnce(providerError);

    const result = await generateFisseResponse({
      problem: 'My AC is not cooling',
      symptoms: '',
      userMessage: '',
      category: 'Air conditioning issue',
      intent: 'repair',
      diyPossible: true,
      approvedSteps,
      history: [],
      imageDataUrl: 'data:image/jpeg;base64,/9j/2Q==',
    });

    expect(result?.imageAnalyzed).toBe(false);
    expect(result?.solutions).toEqual([approvedSteps[1]]);
    expect(warn).toHaveBeenCalledWith(
      'Venice specialist response generation failed; keeping the previous safe response',
      expect.objectContaining({
        model: 'test-specialist-model',
        stage: 'vision',
        status: 401,
        code: 'invalid_api_key',
        message: 'Invalid API key',
      })
    );
    expect(JSON.stringify(warn.mock.calls)).not.toContain('test-venice-key');
  });

  it('logs only the response shape when the vision model returns invalid structured data', async () => {
    const warn = jest.spyOn(log, 'warn').mockImplementation(() => {});
    post
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: { content: JSON.stringify(firstPassResponse(false)) },
          }],
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          choices: [{
            message: {
              content: JSON.stringify({
                clarifyingQuestion: null,
                relevantStepIndexes: [],
              }),
            },
          }],
        },
      } as never);

    const result = await generateFisseResponse({
      problem: 'Please inspect this damaged car',
      symptoms: '',
      userMessage: '',
      category: 'Vehicle issue',
      intent: 'repair',
      diyPossible: false,
      approvedSteps: [],
      history: [],
      imageDataUrl: 'data:image/jpeg;base64,/9j/2Q==',
    });

    expect(result?.imageAnalyzed).toBe(false);
    expect(warn).toHaveBeenCalledWith(
      'Venice specialist model returned invalid structured data; keeping the previous safe response',
      expect.objectContaining({
        stage: 'vision',
        format: 'json_object',
        keys: ['clarifyingQuestion', 'relevantStepIndexes'],
        messageType: 'undefined',
        relevantStepIndexesType: 'array',
      })
    );
  });

  it('does not make a Venice request when the API key is missing', async () => {
    delete process.env.VENICE_API_KEY;

    const result = await generateFisseResponse({
      problem: 'A leaking tap',
      symptoms: '',
      userMessage: '',
      category: 'Plumbing issue',
      intent: 'repair',
      diyPossible: true,
      approvedSteps,
      history: [],
    });

    expect(result).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});
