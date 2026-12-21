import mongoose, { Document, Schema } from 'mongoose';

export interface IFisseLearningMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface IFisseLearningInsight extends Document {
  category: string;
  intent: string;
  messages: IFisseLearningMessage[];
  status: 'pending' | 'approved';
  guidance?: string;
  createdAt: Date;
  reviewedAt?: Date;
}

const fisseLearningMessageSchema = new Schema<IFisseLearningMessage>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true, maxlength: 1200 },
  },
  { _id: false }
);

const fisseLearningInsightSchema = new Schema<IFisseLearningInsight>(
  {
    category: { type: String, required: true, maxlength: 100 },
    intent: { type: String, required: true, maxlength: 30 },
    messages: { type: [fisseLearningMessageSchema], default: [] },
    status: { type: String, enum: ['pending', 'approved'], default: 'pending', index: true },
    guidance: { type: String, maxlength: 1000 },
    reviewedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.model<IFisseLearningInsight>(
  'FisseLearningInsight',
  fisseLearningInsightSchema
);
