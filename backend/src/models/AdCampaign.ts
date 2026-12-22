import mongoose, { Document, Schema } from 'mongoose';

export type AdCampaignStatus = 'draft' | 'active' | 'paused' | 'archived';

export interface IAdCampaign extends Document {
  campaignName: string;
  title: string;
  description?: string;
  imageUrl: string;
  imagePublicId?: string;
  altText: string;
  destinationUrl: string;
  buttonLabel: string;
  placement: 'homepage';
  status: AdCampaignStatus;
  startsAt?: Date;
  endsAt?: Date;
  impressions: number;
  clicks: number;
  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const adCampaignSchema = new Schema<IAdCampaign>(
  {
    campaignName: { type: String, required: true, trim: true, maxlength: 100 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 300 },
    imageUrl: { type: String, required: true, trim: true },
    imagePublicId: { type: String, trim: true },
    altText: { type: String, required: true, trim: true, maxlength: 180 },
    destinationUrl: { type: String, required: true, trim: true, maxlength: 2048 },
    buttonLabel: { type: String, required: true, trim: true, maxlength: 40, default: 'Learn more' },
    placement: { type: String, enum: ['homepage'], required: true, default: 'homepage' },
    status: {
      type: String,
      enum: ['draft', 'active', 'paused', 'archived'],
      required: true,
      default: 'draft',
      index: true,
    },
    startsAt: Date,
    endsAt: Date,
    impressions: { type: Number, default: 0, min: 0 },
    clicks: { type: Number, default: 0, min: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

adCampaignSchema.index({ placement: 1, status: 1, startsAt: 1, endsAt: 1 });

export default mongoose.model<IAdCampaign>('AdCampaign', adCampaignSchema);
