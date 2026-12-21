import mongoose, { Document, Schema } from 'mongoose';

export interface IFisseMessage {
  role: 'user' | 'assistant';
  content: string;
  data?: Record<string, unknown>;
  createdAt: Date;
}

export interface IFisseConversation extends Document {
  user: mongoose.Types.ObjectId;
  title: string;
  problem: string;
  symptoms: string;
  location?: string;
  category?: string;
  messages: IFisseMessage[];
  lastResult?: Record<string, unknown>;
  learningConsent: boolean;
  learningConsentAt?: Date;
  learningInsightId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const fisseMessageSchema = new Schema<IFisseMessage>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true, maxlength: 4000 },
    data: { type: Schema.Types.Mixed },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const fisseConversationSchema = new Schema<IFisseConversation>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    problem: { type: String, required: true, maxlength: 500 },
    symptoms: { type: String, default: '', maxlength: 1000 },
    location: { type: String, maxlength: 100 },
    category: { type: String, maxlength: 100 },
    messages: { type: [fisseMessageSchema], default: [] },
    lastResult: { type: Schema.Types.Mixed },
    learningConsent: { type: Boolean, default: false },
    learningConsentAt: { type: Date },
    learningInsightId: { type: Schema.Types.ObjectId, ref: 'FisseLearningInsight' },
  },
  { timestamps: true }
);

fisseConversationSchema.index({ user: 1, updatedAt: -1 });

export default mongoose.model<IFisseConversation>('FisseConversation', fisseConversationSchema);
