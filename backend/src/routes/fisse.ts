import { Router } from 'express';
import { ArtisanProfile, MerchantProfile } from '../models';

const router = Router();

interface Rule {
  keywords: string[];
  trade?: string;
  merchantCategory?: string;
  label: string;
  solutions: string[];
  needsProfessional: boolean;
  needsMerchant: boolean;
}

const RULES: Rule[] = [
  {
    keywords: ['wire', 'wiring', 'spark', 'socket', 'light', 'electric', 'power', 'current', 'trip', 'breaker', 'switch', 'burning smell'],
    trade: 'electrician',
    merchantCategory: 'electrical',
    label: 'Electrical issue',
    solutions: [
      'Switch off power at the main breaker if it is safe to do so.',
      'Keep people away from exposed wires, water, or a sparking socket.',
      'A licensed electrician should inspect the fault before the power is restored.',
    ],
    needsProfessional: true,
    needsMerchant: false,
  },
  {
    keywords: ['leak', 'pipe', 'tap', 'water', 'flood', 'blocked drain', 'clog', 'sewage', 'toilet'],
    trade: 'plumber',
    merchantCategory: 'plumbing',
    label: 'Plumbing issue',
    solutions: [
      'Turn off the nearest isolation valve or the main water valve if the leak is active.',
      'Move valuables away from water and avoid electrical equipment near the leak.',
      'A plumber should diagnose the source and check hidden pipe damage.',
    ],
    needsProfessional: true,
    needsMerchant: false,
  },
  {
    keywords: ['ac', 'air conditioner', 'cooling', 'cold air', 'compressor', 'gas refill'],
    trade: 'ac-tech',
    merchantCategory: 'hvac',
    label: 'Air conditioning issue',
    solutions: [
      'Turn off the unit if you hear grinding or smell burning.',
      'Clean or replace an accessible filter only if the unit is switched off.',
      'An AC technician can test airflow, refrigerant pressure, and electrical components.',
    ],
    needsProfessional: true,
    needsMerchant: false,
  },
  {
    keywords: ['car', 'vehicle', 'engine', 'brake', 'battery', 'gear', 'mechanic', 'tyre', 'tire'],
    trade: 'mechanic',
    merchantCategory: 'automotive',
    label: 'Vehicle issue',
    solutions: [
      'Do not continue driving if there are brake, steering, overheating, or warning-light symptoms.',
      'Move to a safe location and switch off the engine.',
      'A mechanic can diagnose the fault and estimate parts and labor.',
    ],
    needsProfessional: true,
    needsMerchant: false,
  },
  {
    keywords: ['generator', 'fuel', 'diesel', 'power outage', 'inverter'],
    trade: 'generator-tech',
    merchantCategory: 'tools',
    label: 'Generator or backup power issue',
    solutions: [
      'Switch off the generator and keep it outdoors or in a ventilated area.',
      'Never refuel or repair a hot generator.',
      'A generator technician can inspect fuel delivery, ignition, and load handling.',
    ],
    needsProfessional: true,
    needsMerchant: false,
  },
  {
    keywords: ['phone', 'screen', 'battery', 'charger', 'charging port', 'smartphone'],
    trade: 'phone-repair',
    merchantCategory: 'phone-parts',
    label: 'Phone repair issue',
    solutions: [
      'Back up important data and stop charging if the phone is hot or swollen.',
      'Do not attempt to open a swollen battery.',
      'A phone repair specialist can test the board, battery, and charging port.',
    ],
    needsProfessional: true,
    needsMerchant: false,
  },
  {
    keywords: ['cement', 'tile', 'tiles', 'paint', 'wood', 'roof', 'building', 'cement', 'sand', 'blocks', 'furniture'],
    trade: 'carpenter',
    merchantCategory: 'building-materials',
    label: 'Building or materials need',
    solutions: [
      'Measure the area and list the required materials before purchasing.',
      'Ask the merchant for quality, delivery, and return terms.',
      'Use a verified professional for installation or structural work.',
    ],
    needsProfessional: true,
    needsMerchant: true,
  },
  {
    keywords: ['solar', 'panel', 'battery bank', 'inverter'],
    trade: 'solar-installer',
    merchantCategory: 'electrical',
    label: 'Solar power issue',
    solutions: [
      'Stop using the system if there is burning, arcing, or damaged battery swelling.',
      'Check panels only after isolating the inverter, following manufacturer guidance.',
      'A solar installer can test voltage, connections, batteries, and load capacity.',
    ],
    needsProfessional: true,
    needsMerchant: false,
  },
];

const EMERGENCY_KEYWORDS = [
  'gas smell',
  'gas leak',
  'burning',
  'smoke',
  'sparking',
  'electric shock',
  'flood',
  'live wire',
];

function classify(text: string) {
  const normalized = text.toLowerCase();
  let best: Rule | undefined;
  let bestScore = 0;

  for (const rule of RULES) {
    const score = rule.keywords.reduce(
      (total, keyword) => total + (normalized.includes(keyword) ? 1 : 0),
      0
    );
    if (score > bestScore) {
      best = rule;
      bestScore = score;
    }
  }

  return best || {
    trade: undefined,
    merchantCategory: undefined,
    label: 'General problem',
    solutions: [
      'Describe the issue clearly and note when it started.',
      'Avoid unsafe attempts at repair, especially around fire, water, or electricity.',
      'A verified professional can inspect the problem and provide a quote.',
    ],
    needsProfessional: true,
    needsMerchant: false,
  } as Rule;
}

router.post('/assist', async (req, res, next) => {
  try {
    const problem = typeof req.body?.problem === 'string' ? req.body.problem.trim().slice(0, 500) : '';
    const symptoms = typeof req.body?.symptoms === 'string' ? req.body.symptoms.trim().slice(0, 500) : '';
    const location = typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 100) : '';

    if (!problem) {
      return res.status(400).json({ success: false, error: 'Please describe the problem.' });
    }

    const rule = classify(`${problem} ${symptoms}`);
    const normalized = `${problem} ${symptoms}`.toLowerCase();
    const emergency = EMERGENCY_KEYWORDS.some((keyword) => normalized.includes(keyword));

    const artisanFilter: any = {
      isPublished: true,
      verificationStatus: 'approved',
    };
    if (rule.trade) artisanFilter.trade = rule.trade;
    if (location) artisanFilter.location = { $regex: location, $options: 'i' };

    const artisanLimit = emergency ? 2 : 4;
    const artisans = rule.trade
      ? await ArtisanProfile.find(artisanFilter)
          .sort({ averageRating: -1, totalReviews: -1, trustScore: -1 })
          .limit(artisanLimit)
          .populate('user', 'firstName lastName avatar')
      : [];

    let merchants: any[] = [];
    if (rule.needsMerchant && rule.merchantCategory) {
      const merchantFilter: any = {
        isPublished: true,
        verificationStatus: 'approved',
      };
      merchantFilter.category = rule.merchantCategory;
      if (location) merchantFilter.location = { $regex: location, $options: 'i' };

      merchants = await MerchantProfile.find(merchantFilter)
        .sort({ averageRating: -1, totalReviews: -1, trustScore: -1 })
        .limit(3)
        .populate('user', 'firstName lastName avatar');
    }

    const message = emergency
      ? `This sounds urgent or potentially unsafe. Please leave the area, stop using the affected equipment, and contact emergency services or a qualified responder if there is immediate danger.`
      : `Based on what you described, this looks like ${rule.label.toLowerCase()}.`;

    res.status(200).json({
      success: true,
      data: {
        category: rule.label,
        trade: rule.trade,
        merchantCategory: rule.merchantCategory,
        emergency,
        message,
        solutions: rule.solutions,
        artisans,
        merchants,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
