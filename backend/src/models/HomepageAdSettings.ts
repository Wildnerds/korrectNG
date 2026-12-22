import mongoose, { Document, Schema } from 'mongoose';

export interface IHomepageAdSettings extends Document<string> {
  homepageAdsEnabled: boolean;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const homepageAdSettingsSchema = new Schema<IHomepageAdSettings>(
  {
    _id: { type: String, default: 'homepage-ads' },
    homepageAdsEnabled: { type: Boolean, required: true, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model<IHomepageAdSettings>('HomepageAdSettings', homepageAdSettingsSchema);
