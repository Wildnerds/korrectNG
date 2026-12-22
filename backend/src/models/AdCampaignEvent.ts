import mongoose, { Document, Schema } from 'mongoose';

export type AdCampaignEventType = 'impression' | 'click';

export interface IAdCampaignEvent extends Document {
  campaignId: mongoose.Types.ObjectId;
  eventType: AdCampaignEventType;
  visitorId: string;
  occurredAt: Date;
}

const adCampaignEventSchema = new Schema<IAdCampaignEvent>(
  {
    campaignId: { type: Schema.Types.ObjectId, ref: 'AdCampaign', required: true },
    eventType: { type: String, enum: ['impression', 'click'], required: true },
    visitorId: { type: String, required: true, maxlength: 36 },
    occurredAt: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false }
);

adCampaignEventSchema.index({ campaignId: 1, occurredAt: 1, eventType: 1 });
adCampaignEventSchema.index({ occurredAt: 1 });

export default mongoose.model<IAdCampaignEvent>('AdCampaignEvent', adCampaignEventSchema);
