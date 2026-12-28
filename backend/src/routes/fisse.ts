import { Router } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AuthRequest, optionalProtect, protect } from '../middleware/auth';
import { ArtisanProfile, MerchantProfile } from '../models';
import FisseConversation from '../models/FisseConversation';
import FisseLearningInsight from '../models/FisseLearningInsight';
import { anonymizeFisseMessages } from '../services/fisseLearning';
import { generateFisseResponse, getFollowUpFallbackResponse } from '../services/fisseAdvisor';

const router = Router();
const fisseLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skip: () => process.env.NODE_ENV === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Fisse is receiving too many requests. Please try again later.' },
});

const createConversationSchema = z.object({
  problem: z.string().trim().min(1).max(500),
});

const saveMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(4000),
});
const learningConsentSchema = z.object({
  consent: z.boolean(),
});
const assistHistorySchema = z.array(
  z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().max(4000),
  })
).max(12);
const MAX_FISSE_IMAGE_BYTES = 4 * 1024 * 1024;
const imageDataUrlSchema = z
  .string()
  .max(5_600_000)
  .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
  .refine((value) => {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (!match) return false;

    const [, mimeType, encoded] = match;
    const image = Buffer.from(encoded, 'base64');
    if (image.length > MAX_FISSE_IMAGE_BYTES || image.toString('base64') !== encoded) return false;

    if (mimeType === 'image/jpeg') {
      return image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }
    return image.subarray(0, 4).toString('ascii') === 'RIFF' &&
      image.subarray(8, 12).toString('ascii') === 'WEBP';
  }, 'Please upload a valid JPEG, PNG, or WebP image smaller than 4 MB.');

interface Rule {
  keywords: string[];
  trade?: string;
  merchantCategory?: string;
  intent?: 'repair' | 'installation' | 'materials' | 'project' | 'maintenance' | 'question' | 'clarify';
  label: string;
  solutions: string[];
  diyPossible: boolean;
  needsMerchant: boolean;
}

const RULES: Rule[] = [
  {
    keywords: ['wire', 'wiring', 'spark', 'sparks', 'sparking', 'socket', 'light', 'electric', 'electrical', 'electricity', 'power', 'current', 'trip', 'breaker', 'switch', 'burning smell'],
    trade: 'electrician',
    merchantCategory: 'electrical',
    label: 'Electrical issue',
    solutions: [
      'If it is safe, switch off power at the main breaker without touching the affected equipment.',
      'Keep people away from exposed wires, water, sparks, or a burning smell.',
      'Do not attempt to open or repair electrical equipment. Contact a qualified electrician.',
    ],
    diyPossible: false,
    needsMerchant: false,
  },
  {
    keywords: ['leak', 'pipe', 'tap', 'water', 'flood', 'blocked drain', 'clog', 'sewage', 'toilet'],
    trade: 'plumber',
    merchantCategory: 'plumbing',
    label: 'Plumbing issue',
    solutions: [
      'If safe, turn off the nearest water valve and move belongings away from the leak.',
      'Keep water away from electrical outlets and equipment.',
      'Do not loosen fittings or open walls. If the leak continues after shutting off the water, contact a plumber.',
    ],
    diyPossible: true,
    needsMerchant: false,
  },
  {
    keywords: ['ac', 'air conditioner', 'cooling', 'cold air', 'compressor', 'gas refill'],
    trade: 'ac-tech',
    merchantCategory: 'hvac',
    label: 'Air conditioning issue',
    solutions: [
      'Turn off the unit if you hear grinding or smell burning.',
      'Check that the thermostat is set correctly and the air vents are not blocked.',
      'If the manual describes a user-accessible filter, switch the unit off before checking or cleaning it. Do not open the unit.',
    ],
    diyPossible: true,
    needsMerchant: false,
  },
  {
    keywords: ['car', 'vehicle', 'engine', 'brake', 'car battery', 'vehicle battery', 'gear', 'mechanic', 'tyre', 'tire'],
    trade: 'mechanic',
    merchantCategory: 'automotive',
    label: 'Vehicle issue',
    solutions: [
      'Do not continue driving if there are brake, steering, overheating, or warning-light symptoms.',
      'Move to a safe location and switch off the engine.',
      'Do not work under the vehicle or attempt repairs near hot or moving parts. Contact a qualified mechanic.',
    ],
    diyPossible: false,
    needsMerchant: false,
  },
  {
    keywords: ['generator', 'fuel', 'diesel', 'power outage'],
    trade: 'generator-tech',
    merchantCategory: 'tools',
    label: 'Generator or backup power issue',
    solutions: [
      'Switch off the generator and keep it outdoors or in a ventilated area.',
      'Never refuel or repair a hot generator.',
      'Keep away from fuel leaks, smoke, and damaged wiring. Contact a qualified generator technician.',
    ],
    diyPossible: false,
    needsMerchant: false,
  },
  {
    keywords: ['phone', 'screen', 'phone battery', 'charger', 'charging port', 'smartphone'],
    trade: 'phone-repair',
    merchantCategory: 'phone-parts',
    label: 'Phone repair issue',
    solutions: [
      'If the phone is cool and undamaged, try a known-working compatible cable and charger.',
      'Stop charging immediately if the phone is hot, swollen, smoking, or smells unusual.',
      'Do not open the phone or insert anything into its charging port. Contact a phone repair specialist if the issue continues.',
    ],
    diyPossible: true,
    needsMerchant: false,
  },
  {
    keywords: ['fridge', 'refrigerator', 'washing machine', 'washer', 'dryer', 'dishwasher', 'oven', 'stove', 'microwave', 'freezer', 'appliance'],
    trade: 'appliance',
    label: 'Appliance issue',
    solutions: [
      'If the appliance is smoking, sparking, unusually hot, or leaking near electricity, stop using it and keep clear.',
      'Note the model number and any display code; check only the user guidance in its manual.',
      'Do not remove covers or handle internal electrical or gas components. Contact a qualified appliance technician if the issue continues.',
    ],
    diyPossible: false,
    needsMerchant: false,
  },
  {
    keywords: ['cement', 'tile', 'tiles', 'paint', 'wood', 'roof', 'building', 'cement', 'sand', 'blocks', 'furniture'],
    trade: 'carpenter',
    merchantCategory: 'building-materials',
    intent: 'materials',
    label: 'Building or materials need',
    solutions: [
      'Measure the area and write down what you want to build or repair.',
      'Compare material specifications, delivery costs, and return terms before purchasing.',
      'For structural, electrical, or other specialist work, ask a qualified professional to assess the job.',
    ],
    diyPossible: true,
    needsMerchant: true,
  },
  {
    keywords: ['solar', 'solar panel', 'solar panels', 'photovoltaic'],
    trade: 'solar-installer',
    merchantCategory: 'electrical',
    label: 'Solar power issue',
    solutions: [
      'Stop using the system if you notice burning, arcing, smoke, or a swollen battery.',
      'Do not touch wiring, panels, batteries, or the inverter.',
      'Keep people away from the equipment and contact a qualified solar installer.',
    ],
    diyPossible: false,
    needsMerchant: false,
  },
];

const HOME_PROJECT_RULE: Rule = {
  keywords: [],
  intent: 'project',
  label: 'Home renovation or build project',
  solutions: [
    'List the changes that matter most in the space, such as layout, storage, surfaces, lighting, or finishes.',
    'Measure the space and note any existing plumbing or electrical points, and set a rough budget before choosing materials.',
    'For plumbing, electrical, gas, or structural changes, have a qualified professional assess the scope before work begins.',
  ],
  diyPossible: true,
  needsMerchant: false,
};

const HOME_QUESTION_RULE: Rule = {
  keywords: [],
  intent: 'question',
  label: 'Home-improvement question',
  solutions: [],
  diyPossible: true,
  needsMerchant: false,
};

const GENERAL_HOME_REPAIR_RULE: Rule = {
  keywords: [],
  label: 'Home maintenance issue',
  solutions: [
    'Note where the damage is and when you first noticed it.',
    'Avoid touching damaged wiring, wet areas, loose surfaces, or anything unstable.',
    'If the damage is spreading or involves structure or utilities, stop using the area and ask a qualified professional to assess it.',
  ],
  diyPossible: true,
  needsMerchant: false,
};

const HOME_CLARIFY_RULE: Rule = {
  keywords: [],
  intent: 'clarify',
  label: 'Home-improvement request',
  solutions: [],
  diyPossible: true,
  needsMerchant: false,
};

const EMERGENCY_KEYWORDS = [
  'gas smell',
  'gas leak',
  'burning',
  'smoke',
  'sparking',
  'electric shock',
  'flood',
  'live wire',
  'swollen battery',
  'battery swelling',
  'arcing',
  'sewage',
  'toilet overflow',
  'overheating',
];

const SOLAR_INSTALLATION_PATTERN = /\b(?:install(?:ed|ing|ation)?|set[ -]?up|setup|put up|mount(?:ing)?|upgrade)\b/i;
const SOLAR_FAULT_PATTERN = /\b(?:not working|stopped working|not charging|fault|error|warning|smoke|burning|sparking|overheating|swollen battery|battery swelling)\b/i;
const SOLAR_INSTALLATION_SOLUTIONS = [
  'List the appliances and rooms you want powered, including high-power items such as a fridge, water pump, or air conditioner.',
  'Note how many hours you use them and whether you need backup power during outages.',
  'Ask a qualified solar installer to assess your roof, wiring, shading, and backup needs before choosing equipment.',
];
const INSTALLATION_SOLUTIONS = [
  'Confirm the item, location, dimensions, and finish before purchasing equipment or materials.',
  'Check the manufacturer requirements and compatibility with existing fixtures or utilities.',
  'Use a qualified professional for electrical, gas, plumbing, or structural installation work.',
];
const MAINTENANCE_SOLUTIONS = [
  'Check the manufacturer’s maintenance schedule for the specific model or material.',
  'Note when it was last serviced and any changes you have observed.',
  'Use a qualified professional for work involving electrical, gas, refrigerant, plumbing, or structural components.',
];
const HOME_PROJECT_PATTERN =
  /\b(?:construct(?:ion|ing)?|build(?:ing)?|extend(?:ed|ing)?|extension|upgrad(?:e|ed|ing)|updat(?:e|ed|ing)|replac(?:e|ed|ing)|redo|redid|add(?:ed|ing)?|paint(?:ed|ing)?|repaint(?:ed|ing)?|tile(?:d|ing)?|floor(?:ing)?|wallpaper|moderni[sz](?:e|ed|ing))\b/i;
const HOME_PROJECT_AREA_PATTERN =
  /\b(?:kitchen|bathroom|bedroom|living room|dining room|house|home|apartment|office|shop|property|garage|room|space|cabinet|cupboard|shelf|shelves|deck|fence|shed|extension|tile|floor|wall|roof|window|door)\b/i;
const HOME_PROJECT_EXPLICIT_PATTERN =
  /\b(?:renovat(?:e|ion|ing)|remodel(?:ed|ing)?|redesign|redecorate|makeover|refurbish(?:ed|ing)?)\b/i;
const HOME_PROJECT_PLANNING_PATTERN =
  /\b(?:want|wants|plan|planning|thinking of|thinking about|looking to|would like|need to|needs|going to|hope to|considering)\b/i;
const HOME_CONSTRUCTION_PATTERN =
  /\b(?:construct(?:ion|ing)?|build(?:ing)?|extend(?:ed|ing)?|extension)\b/i;
const FAULT_INDICATOR_PATTERN =
  /\b(?:not working|stopped working|stopped cooling|no longer cooling|broken|cracked|crack|damaged|loose|leaking|leak|clogged|jammed|tripped|sparking|burning|overheating|not cooling|no power|fault|error|smoke|peeling|sagging|rotted|rotten|damp|mould|mold|stuck|won't|doesn't|noisy|rattling|grinding|fix|repair|what(?:'s| is) wrong|problem with|having an issue)\b/i;
const MATERIALS_NOUN_PATTERN =
  /\b(?:building materials?|materials?|supplies|cement|tiles?|paint|wood|timber|sand|blocks?|furniture|roofing|flooring|adhesive|grout)\b/i;
const MATERIALS_SHOPPING_PATTERN =
  /\b(?:buy|purchase|order|source|shop|price|cost|how much|for sale|merchant|where can i get|where can i buy)\b/i;
const MATERIALS_NEED_PATTERN =
  /\b(?:need|want|looking for)\s+(?:(?:some|any|building|construction)\s+)?(?:materials?|supplies|cement|tiles?|paint|wood|timber|sand|blocks?|furniture|roofing|flooring|adhesive|grout)\b/i;
const INSTALLATION_PATTERN =
  /\b(?:install(?:ed|ing|ation)?|set[ -]?up|setup|fit(?:ting)?|mount(?:ing)?|upgrade|put in|replace|replacement|add)\b/i;
const MAINTENANCE_PATTERN =
  /\b(?:maintenance|maintain|servic(?:e|ing)|tune[ -]?up|clean(?:ing)?|routine check|preventive|filter)\b/i;
const QUESTION_PATTERN =
  /\b(?:what|why|how|which|can|could|should|is|are|do|does|will|would|where|when|who)\b/i;

function matchesKeyword(text: string, keyword: string) {
  const phrase = keyword
    .split(/\s+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+');
  return new RegExp(`(?:^|\\W)${phrase}(?:$|\\W)`, 'i').test(text);
}

function isSolarInstallationRequest(text: string) {
  const mentionsSolar = /\b(?:solar|photovoltaic)\b/i.test(text);
  return mentionsSolar && SOLAR_INSTALLATION_PATTERN.test(text) && !SOLAR_FAULT_PATTERN.test(text);
}

function isHomeProjectRequest(text: string) {
  return HOME_PROJECT_EXPLICIT_PATTERN.test(text) ||
    (HOME_PROJECT_PATTERN.test(text) &&
      HOME_PROJECT_AREA_PATTERN.test(text) &&
      (HOME_PROJECT_PLANNING_PATTERN.test(text) ||
        HOME_CONSTRUCTION_PATTERN.test(text) ||
        /^\s*(?:please\s+)?(?:construct|build|extend|upgrade|update|replace|redo|add|paint|repaint|tile|floor|wallpaper|moderni[sz]e)\b/i.test(text)));
}

function isMaterialsRequest(text: string) {
  return MATERIALS_NEED_PATTERN.test(text) ||
    (MATERIALS_NOUN_PATTERN.test(text) && MATERIALS_SHOPPING_PATTERN.test(text));
}

function getRequestIntent(text: string, rule: Rule, emergency: boolean, solarInstallationRequest: boolean) {
  if (emergency) return 'repair' as const;
  if (solarInstallationRequest) return 'installation' as const;
  if (FAULT_INDICATOR_PATTERN.test(text)) return 'repair' as const;
  if (rule.intent === 'project') return 'project' as const;
  if (rule.intent === 'materials' && isMaterialsRequest(text)) {
    return 'materials' as const;
  }
  if (MAINTENANCE_PATTERN.test(text)) return 'maintenance' as const;
  if (INSTALLATION_PATTERN.test(text)) return 'installation' as const;
  if (QUESTION_PATTERN.test(text)) return 'question' as const;
  if (rule.intent === 'materials') return 'materials' as const;
  if (rule.label === 'General problem') return 'clarify' as const;
  return 'repair' as const;
}

function getInitialFollowUp(problem: string, rule: Rule) {
  const normalizedProblem = problem.toLowerCase();
  if (rule.label === 'Vehicle issue') {
    return [
      'What happened (did it stop while driving, refuse to start, overheat, or lose power), and what make, model, and year is it?',
      '',
      'When you try to start it, what happens?',
      '- Engine cranks but will not start',
      '- Just clicks',
      '- Nothing happens',
      '- Engine starts but switches off',
      '- Dashboard lights come on, but the engine will not turn',
    ].join('\n');
  }
  if (rule.label === 'Electrical issue') {
    return 'Which part is affected: one light or socket, one room, or the whole property? If you can tell without going near anything unsafe, did it start after an outage or after using a particular appliance?';
  }
  if (rule.label === 'Plumbing issue') {
    return normalizedProblem.includes('blocked') || normalizedProblem.includes('clog')
      ? 'Which drain or fixture is blocked, and is water backing up in just that one place or in several places?'
      : 'Where is the water coming from (tap, pipe, toilet, or ceiling), and is it still flowing or spreading? Keep water away from electrical equipment.';
  }
  if (rule.label === 'Air conditioning issue') {
    return 'What happens when you switch it on: no power, airflow but no cooling, water leaking, or an unusual noise? When did you first notice it?';
  }
  if (rule.label === 'Generator or backup power issue') {
    return 'What happens when you try to use it: it will not start, starts but gives no power, stops after starting, or shows a warning? Is it outdoors in a well-ventilated area? Do not refuel or touch hot parts.';
  }
  if (rule.label === 'Phone repair issue') {
    return 'What is the phone doing: not charging, not turning on, a damaged screen, or something else? If it is hot, swollen, smoking, or smells unusual, stop charging it and keep it away from you.';
  }
  if (rule.label === 'Appliance issue') {
    return 'Which appliance and model is it, and what happens when you use it (for example, no power, an error code, leaking, or an unusual noise)? If it is smoking, sparking, unusually hot, or leaking near electricity, stop using it and keep clear.';
  }
  if (rule.label === 'Solar power issue' && !isSolarInstallationRequest(problem)) {
    return 'Without touching the system, what do you notice: no power, an inverter warning or code, a battery that is not charging, or something else?';
  }
  if (rule.intent === 'clarify') {
    return 'What are you trying to do, and which item or space is involved?';
  }
  if (rule.intent === 'maintenance') {
    return 'What item needs maintenance, and when was it last serviced or checked?';
  }
  if (rule.intent === 'installation' && rule.label !== 'Solar power issue') {
    return 'What are you planning to install, and where will it go?';
  }
  if (rule.intent === 'project') {
    return 'Which changes matter most in the space, and what rough budget or finish are you aiming for?';
  }
  if (rule.intent === 'question') {
    return null;
  }
  if (rule.label === 'Home maintenance issue') {
    return 'Where exactly is the issue, when did you first notice it, and has it changed or spread since then?';
  }
  if (rule.intent === 'materials') {
    return 'What are you building or repairing, and which materials do you need? If you have rough measurements, share those too.';
  }
  if (rule.needsMerchant) {
    return 'What are you building or repairing, and which materials do you need? If you have rough measurements, share those too.';
  }
  if (isSolarInstallationRequest(problem)) {
    return 'To help find the right solar installer, what appliances or rooms do you need to power, and do you need backup during outages?';
  }
  return 'What symptoms are you noticing, or what happens when you use it? I’ll suggest safe checks first.';
}

function classify(text: string) {
  const normalized = text.toLowerCase();
  const solarRule = RULES.find((rule) => rule.label === 'Solar power issue');
  if (solarRule && ['solar', 'solar panel', 'solar panels', 'photovoltaic'].some((keyword) => matchesKeyword(normalized, keyword))) {
    return solarRule;
  }

  let best: Rule | undefined;
  let bestScore = 0;

  for (const rule of RULES) {
    const score = rule.keywords.reduce(
      (total, keyword) => total + (matchesKeyword(normalized, keyword) ? 1 : 0),
      0
    );
    if (score > bestScore) {
      best = rule;
      bestScore = score;
    }
  }

  const faultReported = FAULT_INDICATOR_PATTERN.test(normalized);
  if (faultReported && (!best || best.label === 'Building or materials need')) {
    return GENERAL_HOME_REPAIR_RULE;
  }

  if (isHomeProjectRequest(normalized) && !faultReported && !isMaterialsRequest(normalized)) {
    return HOME_PROJECT_RULE;
  }

  return best || {
    trade: undefined,
    merchantCategory: undefined,
    label: 'General problem',
    solutions: [
      'Check only visible controls or settings that you normally use.',
      'Note when the problem started and any changes you noticed.',
      'Do not open equipment or touch anything hot, wet, sparking, or damaged.',
    ],
    diyPossible: true,
    needsMerchant: false,
  } as Rule;
}

function getSolarSolutions(text: string) {
  if (matchesKeyword(text, 'error') || matchesKeyword(text, 'fault code') || matchesKeyword(text, 'warning')) {
    return [
      'Note the exact warning or error code shown and when it first appeared; do not reset or open the equipment.',
      'Do not touch or disconnect solar panels, wiring, batteries, or the inverter.',
      'Share the displayed code with a qualified solar installer so they can diagnose the fault safely.',
    ];
  }

  if (matchesKeyword(text, 'not charging') || matchesKeyword(text, 'battery')) {
    return [
      'Note whether the inverter display says the battery is charging and when you first noticed the change.',
      'Do not touch battery terminals, wiring, panels, or the inverter.',
      'A qualified solar installer can test the system safely.',
    ];
  }

  if (matchesKeyword(text, 'no power') || matchesKeyword(text, 'power outage') || matchesKeyword(text, 'not working')) {
    return [
      'Without opening any panels or equipment, note whether power is out across the property or only on the solar supply.',
      'Do not touch or disconnect solar panels, wiring, batteries, or the inverter.',
      'Share what stopped working and when with a qualified solar installer.',
    ];
  }

  return [
    'Solar system faults can have different causes. Note whether you have no power, a warning on the inverter, or a battery that is not charging.',
    'Do not touch or disconnect solar panels, wiring, batteries, or the inverter, and do not attempt to isolate or reset the system.',
    'If you notice smoke, arcing, unusual heat, or a swollen battery, move away and seek urgent help; otherwise contact a qualified solar installer.',
  ];
}

router.get('/conversations', protect, async (req, res, next) => {
  try {
    const userId = (req as AuthRequest).user!._id;
    const conversations = await FisseConversation.find({ user: userId })
      .sort({ updatedAt: -1 })
      .limit(30)
      .select('_id title category messages updatedAt')
      .lean();

    res.status(200).json({
      success: true,
      data: conversations.map((conversation) => ({
        _id: conversation._id,
        title: conversation.title,
        category: conversation.category,
        updatedAt: conversation.updatedAt,
        lastMessage: conversation.messages[conversation.messages.length - 1]?.content || '',
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/conversations', protect, async (req, res, next) => {
  try {
    const validation = createConversationSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ success: false, error: validation.error.errors[0].message });
    }

    const problem = validation.data.problem;
    const conversation = await FisseConversation.create({
      user: (req as AuthRequest).user!._id,
      title: problem.slice(0, 120),
      problem,
      symptoms: '',
      messages: [
        { role: 'user', content: problem },
      ],
    });

    res.status(201).json({
      success: true,
      data: { _id: conversation._id, title: conversation.title },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/conversations/:id', protect, async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
    }

    const conversation = await FisseConversation.findOne({
      _id: req.params.id,
      user: (req as AuthRequest).user!._id,
    }).lean();

    if (!conversation) {
      return res.status(404).json({ success: false, error: 'Fisse conversation not found.' });
    }

    res.status(200).json({ success: true, data: conversation });
  } catch (error) {
    next(error);
  }
});

router.put('/conversations/:id/learning-consent', protect, async (req, res, next) => {
  try {
    const validation = learningConsentSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ success: false, error: validation.error.errors[0].message });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
    }

    const conversation = await FisseConversation.findOne({
      _id: req.params.id,
      user: (req as AuthRequest).user!._id,
    });
    if (!conversation) {
      return res.status(404).json({ success: false, error: 'Fisse conversation not found.' });
    }

    if (!validation.data.consent) {
      if (conversation.learningInsightId) {
        await FisseLearningInsight.findByIdAndDelete(conversation.learningInsightId);
      }
      conversation.learningConsent = false;
      conversation.learningConsentAt = undefined;
      conversation.learningInsightId = undefined;
      await conversation.save();
      return res.status(200).json({ success: true, data: { consent: false } });
    }

    if (conversation.learningConsent && conversation.learningInsightId) {
      const existingInsight = await FisseLearningInsight.findById(conversation.learningInsightId)
        .select('_id status')
        .lean();
      if (existingInsight) {
        return res.status(200).json({
          success: true,
          data: { consent: true, status: existingInsight.status },
        });
      }
    }

    const result = conversation.lastResult as { intent?: unknown } | undefined;
    const insight = await FisseLearningInsight.create({
      category: conversation.category || 'General',
      intent: typeof result?.intent === 'string' ? result.intent : 'clarify',
      messages: anonymizeFisseMessages(conversation.messages),
      status: 'pending',
    });
    conversation.learningConsent = true;
    conversation.learningConsentAt = new Date();
    conversation.learningInsightId = insight._id;
    try {
      await conversation.save();
    } catch (error) {
      await FisseLearningInsight.findByIdAndDelete(insight._id);
      throw error;
    }

    res.status(201).json({ success: true, data: { consent: true, status: 'pending' } });
  } catch (error) {
    next(error);
  }
});

router.post('/conversations/:id/messages', protect, async (req, res, next) => {
  try {
    const validation = saveMessageSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ success: false, error: validation.error.errors[0].message });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
    }

    const conversation = await FisseConversation.findOne({
      _id: req.params.id,
      user: (req as AuthRequest).user!._id,
    });
    if (!conversation) {
      return res.status(404).json({ success: false, error: 'Fisse conversation not found.' });
    }

    conversation.messages.push({
      role: validation.data.role,
      content: validation.data.content,
      createdAt: new Date(),
    });
    conversation.messages = conversation.messages.slice(-100);
    await conversation.save();

    res.status(201).json({ success: true });
  } catch (error) {
    next(error);
  }
});

router.delete('/conversations/:id', protect, async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
    }

    const conversation = await FisseConversation.findOne({
      _id: req.params.id,
      user: (req as AuthRequest).user!._id,
    });
    if (!conversation) {
      return res.status(404).json({ success: false, error: 'Fisse conversation not found.' });
    }
    if (conversation.learningInsightId) {
      await FisseLearningInsight.findByIdAndDelete(conversation.learningInsightId);
    }
    await conversation.deleteOne();

    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

router.post('/assist', fisseLimiter, optionalProtect, async (req, res, next) => {
  try {
    const problem = typeof req.body?.problem === 'string' ? req.body.problem.trim().slice(0, 500) : '';
    const symptoms = typeof req.body?.symptoms === 'string' ? req.body.symptoms.trim().slice(0, 500) : '';
    const location = typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 100) : '';
    const conversationId = typeof req.body?.conversationId === 'string' ? req.body.conversationId : '';
    const userMessage = typeof req.body?.userMessage === 'string' ? req.body.userMessage.trim().slice(0, 1000) : '';
    const findProfessionals = req.body?.findProfessionals === true;
    const historyValidation = assistHistorySchema.safeParse(req.body?.history ?? []);
    if (!historyValidation.success) {
      return res.status(400).json({ success: false, error: 'Conversation history is invalid.' });
    }
    const imageValidation = req.body?.image === undefined
      ? undefined
      : imageDataUrlSchema.safeParse(req.body.image);
    if (imageValidation && !imageValidation.success) {
      return res.status(400).json({ success: false, error: imageValidation.error.errors[0].message });
    }
    const imageDataUrl = imageValidation?.success ? imageValidation.data : undefined;
    const authRequest = req as AuthRequest;

    if (!problem) {
      return res.status(400).json({ success: false, error: 'Please describe the problem.' });
    }

    let conversation = null;
    if (conversationId) {
      if (!authRequest.user) {
        return res.status(401).json({ success: false, error: 'Sign in to save this Fisse conversation.' });
      }
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        return res.status(400).json({ success: false, error: 'Invalid conversation ID.' });
      }
      conversation = await FisseConversation.findOne({
        _id: conversationId,
        user: authRequest.user._id,
      });
      if (!conversation) {
        return res.status(404).json({ success: false, error: 'Fisse conversation not found.' });
      }
    }

    const normalized = `${problem} ${symptoms} ${userMessage}`.toLowerCase();
    const emergency = EMERGENCY_KEYWORDS.some((keyword) => normalized.includes(keyword));
    const matchedRule = classify(normalized);
    const solarInstallationRequest =
      matchedRule.label === 'Solar power issue' &&
      isSolarInstallationRequest(normalized) &&
      !emergency;
    const requestIntent = getRequestIntent(normalized, matchedRule, emergency, solarInstallationRequest);
    const rule = requestIntent === 'question'
      ? HOME_QUESTION_RULE
      : requestIntent === 'clarify'
        ? HOME_CLARIFY_RULE
        : matchedRule;
    const responseRule: Rule = requestIntent === 'maintenance'
      ? { ...rule, intent: 'maintenance', label: 'Planned maintenance', diyPossible: true }
      : requestIntent === 'installation' && !solarInstallationRequest
        ? { ...rule, intent: 'installation', label: 'Planned installation', diyPossible: true }
        : rule;
    const materialsRequest = requestIntent === 'materials';
    const projectRequest = requestIntent === 'project';
    const maintenanceRequest = requestIntent === 'maintenance';
    const installationRequest = requestIntent === 'installation';
    const questionRequest = requestIntent === 'question';
    const explicitlyRequestsArtisan =
      /\b(?:artisan|carpenter|builder|contractor|professional|hire|book)\b/i.test(`${problem} ${symptoms} ${userMessage}`);
    let solutions: string[];
    if (solarInstallationRequest) {
      solutions = SOLAR_INSTALLATION_SOLUTIONS;
    } else if (questionRequest || requestIntent === 'clarify') {
      solutions = responseRule.solutions;
    } else if (matchedRule.label === 'Solar power issue') {
      solutions = getSolarSolutions(normalized);
    } else if (installationRequest) {
      solutions = INSTALLATION_SOLUTIONS;
    } else if (maintenanceRequest) {
      solutions = MAINTENANCE_SOLUTIONS;
    } else {
      solutions = responseRule.solutions;
    }

    let message: string;
    if (emergency) {
      message = 'This may be urgent or unsafe. Move away from danger, stop using the affected equipment if safe, and contact emergency services if anyone is at immediate risk.';
    } else if (projectRequest) {
      message = 'A renovation or build can involve very different scopes, so let’s start with what you want to change in the space. I can help you organize the plan before you choose materials or trades.';
    } else if (materialsRequest) {
      message = 'I can help you plan the materials for your project. What are you building or repairing, and do you have measurements or a preferred finish in mind?';
    } else if (solarInstallationRequest) {
      message = 'You’re planning a solar installation, and getting the size right starts with what you want to power and how much backup you need. I can help you work through those requirements; a qualified installer will need to assess the property before recommending equipment.';
    } else if (installationRequest) {
      message = 'It sounds like you’re planning an installation rather than reporting a fault. I can help you prepare the scope and identify when a qualified installer is needed.';
    } else if (maintenanceRequest) {
      message = 'This sounds like planned maintenance rather than a fault. I can help you prepare by checking the maintenance schedule and noting when the item was last serviced.';
    } else if (questionRequest) {
      message = 'I can help with that home-improvement question. I’ll focus on what you asked rather than treating it as a fault.';
    } else if (requestIntent === 'clarify') {
      message = 'I can help with a repair, a project, installation, maintenance, or materials. Tell me what you are trying to do and which item or space is involved.';
    } else if (matchedRule.label === 'Solar power issue') {
      message = 'Solar systems can fail in different ways, so I can’t identify the cause from this description alone. Let’s stick to what you can safely observe without touching the electrical equipment.';
    } else if (matchedRule.label === 'Vehicle issue') {
      message = 'Sorry to hear your car broke down. Let’s figure out what happened before deciding what help you need.\n\nFirst, are you safely off the road? If you’re in traffic, move to a safer spot only if you can do so safely, switch on your hazard lights, and stay clear of traffic. Avoid standing behind the vehicle.\n\nWe’ll work through the safest next step together.';
    } else if (responseRule.diyPossible) {
      message = 'I can help you narrow this down. I can’t tell the exact cause from a message alone, so let’s start with checks that are safe and easy to stop.';
    } else {
      message = 'I understand this can be concerning. I can help you make sense of what you’ve noticed, but this may need a qualified professional rather than a repair attempt at home.';
    }
    let sources: Array<{ title: string; url: string }> = [];
    let imageAnalyzed: boolean | undefined = imageDataUrl ? false : undefined;
    const conversationHistory = (conversation?.messages || historyValidation.data).map((entry) => ({
      role: entry.role,
      content:
        entry.role === 'assistant' &&
        typeof entry.data?.clarifyingQuestion === 'string' &&
        entry.data.clarifyingQuestion
          ? `${entry.content}\nClarifying question asked: ${entry.data.clarifyingQuestion}`
          : entry.content,
    }));
    let clarifyingQuestion: string | null =
      !symptoms &&
      !userMessage &&
      !findProfessionals &&
      !emergency &&
      requestIntent !== 'question'
        ? getInitialFollowUp(problem, responseRule)
        : null;
    if (
      (materialsRequest || symptoms || userMessage) &&
      !findProfessionals &&
      !emergency &&
      !solarInstallationRequest
    ) {
      const fallback = getFollowUpFallbackResponse({
        problem,
        symptoms,
        userMessage,
        history: conversationHistory,
        intent: requestIntent,
        category: responseRule.label,
        approvedSteps: solutions,
      });
      message = fallback.message;
      solutions = fallback.solutions;
      clarifyingQuestion = fallback.clarifyingQuestion;
    }
    if (!findProfessionals && !emergency) {
      if (responseRule.diyPossible) {
        const reviewedGuidance = await FisseLearningInsight.find({
          category: responseRule.label,
          status: 'approved',
        })
          .sort({ reviewedAt: -1 })
          .limit(2)
          .select('guidance')
          .lean();
        solutions = [
          ...solutions,
          ...reviewedGuidance
            .map((insight) => insight.guidance)
            .filter((guidance): guidance is string => Boolean(guidance)),
        ].slice(0, 5);
      }

      const personalized = await generateFisseResponse({
        problem,
        symptoms,
        userMessage,
        category: responseRule.label,
        intent: requestIntent,
        diyPossible: responseRule.diyPossible || solarInstallationRequest,
        approvedSteps: solutions,
        history: conversationHistory,
        imageDataUrl,
      });
      if (personalized) {
        if (personalized.message) message = personalized.message;
        if (responseRule.diyPossible || solarInstallationRequest) solutions = personalized.solutions;
        clarifyingQuestion = personalized.clarifyingQuestion;
        sources = personalized.sources;
        if (imageDataUrl) imageAnalyzed = personalized.imageAnalyzed === true;
      }
    }

    const artisans: any[] = [];
    const merchants: any[] = [];

    if (findProfessionals) {
      const artisanFilter: any = {
        isPublished: true,
        verificationStatus: 'approved',
      };
      if (responseRule.trade) artisanFilter.trade = responseRule.trade;
      if (location) artisanFilter.location = { $regex: location, $options: 'i' };

      const artisanLimit = emergency ? 2 : 4;
      if (responseRule.trade && (!responseRule.needsMerchant || explicitlyRequestsArtisan)) {
        artisans.push(
          ...(await ArtisanProfile.find(artisanFilter)
            .sort({ averageRating: -1, totalReviews: -1, trustScore: -1 })
            .limit(artisanLimit)
            .populate('user', 'firstName lastName avatar'))
        );
      }

      if (responseRule.needsMerchant && responseRule.merchantCategory) {
        const merchantFilter: any = {
          isPublished: true,
          verificationStatus: 'approved',
        };
        merchantFilter.category = rule.merchantCategory;
        if (location) merchantFilter.location = { $regex: location, $options: 'i' };

        merchants.push(
          ...(await MerchantProfile.find(merchantFilter)
            .sort({ averageRating: -1, totalReviews: -1, trustScore: -1 })
            .limit(3)
            .populate('user', 'firstName lastName avatar'))
        );
      }

      const professionalCount = artisans.length + merchants.length;
      const professionalType = solarInstallationRequest
        ? 'solar installers'
        : responseRule.needsMerchant && !explicitlyRequestsArtisan
          ? 'merchants with building materials'
        : responseRule.trade
          ? `${responseRule.trade.replace(/-/g, ' ')} professionals`
          : 'matching professionals';
      message = professionalCount > 0
        ? `I found ${professionalCount} verified ${professionalType}${location ? ` near ${location}` : ''}. Take a look and see which profile feels right for your job.`
        : `I couldn’t find verified ${professionalType}${location ? ` in ${location}` : ' in that area'} right now. You could try a nearby area or broaden the search.`;
    }
    if (imageDataUrl && !imageAnalyzed) {
      message += '\n\nI couldn’t inspect the photo this time, so this guidance is based only on your description. Please try again later or describe what you can see.';
    }

    const result = {
      category: responseRule.label,
      intent: requestIntent,
      trade: responseRule.trade,
      merchantCategory: responseRule.merchantCategory,
      emergency,
      diyPossible: responseRule.diyPossible && !emergency,
      professionalsRequested: findProfessionals,
      message,
      imageAnalyzed,
      solutions,
      clarifyingQuestion,
      sources,
      artisans: artisans.map((artisan) => ({
        _id: artisan._id,
        businessName: artisan.businessName,
        slug: artisan.slug,
        location: artisan.location,
        averageRating: artisan.averageRating,
        totalReviews: artisan.totalReviews,
        trade: artisan.trade,
      })),
      merchants: merchants.map((merchant) => ({
        _id: merchant._id,
        businessName: merchant.businessName,
        slug: merchant.slug,
        location: merchant.location,
        averageRating: merchant.averageRating,
        totalReviews: merchant.totalReviews,
        category: merchant.category,
      })),
    };

    if (conversation) {
      if (userMessage) {
        conversation.messages.push({
          role: 'user',
          content: userMessage,
          createdAt: new Date(),
        });
      }
      conversation.category = rule.label;
      conversation.symptoms = symptoms;
      if (location) conversation.location = location;
      conversation.lastResult = result;
      conversation.messages.push({
        role: 'assistant',
        content: message,
        data: result,
        createdAt: new Date(),
      });
      conversation.messages = conversation.messages.slice(-100);
      await conversation.save();
    }

    res.status(200).json({
      success: true,
      data: {
        ...result,
        conversationId: conversation?._id.toString(),
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
