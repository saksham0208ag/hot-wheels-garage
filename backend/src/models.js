import mongoose from 'mongoose';

const { Schema } = mongoose;
const timestamps = { timestamps: true };

const categorySchema = new Schema({
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: ['Brand', 'Series', 'Special Edition', 'Theme', 'Custom'], required: true },
  description: { type: String, default: '' }
}, timestamps);
categorySchema.index({ name: 1, type: 1 }, { unique: true });

const carSchema = new Schema({
  modelName: { type: String, required: true, trim: true },
  brand: { type: String, required: true, trim: true },
  series: { type: String, default: '' },
  categories: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
  castingNumber: { type: String, default: '' },
  releaseYear: Number,
  colourLivery: { type: String, default: '' },
  editionType: { type: String, default: 'Regular' },
  purchaseDate: Date,
  purchasePrice: { type: Number, min: 0, default: 0 },
  sellerStore: { type: String, default: '' },
  packagingCondition: { type: String, enum: ['Mint', 'Near Mint', 'Good', 'Damaged', 'Opened'], default: 'Mint' },
  carCondition: { type: String, enum: ['Mint', 'Near Mint', 'Good', 'Damaged'], default: 'Mint' },
  status: { type: String, enum: ['Owned', 'Ordered', 'Wishlist', 'Sold', 'Traded'], default: 'Owned' },
  countryOfManufacture: { type: String, default: '' },
  skuBarcode: { type: String, default: '' },
  referenceUrl: { type: String, default: '' },
  notes: { type: String, default: '' }
}, timestamps);
carSchema.index({ brand: 1, modelName: 1, castingNumber: 1, releaseYear: 1 });

const releaseSchema = new Schema({
  modelName: { type: String, required: true },
  brand: { type: String, required: true },
  series: { type: String, default: '' },
  releaseYear: Number,
  expectedReleaseDate: Date,
  actualReleaseDate: Date,
  caseAssortment: { type: String, default: '' },
  castingNumber: { type: String, default: '' },
  status: { type: String, enum: ['Rumoured', 'Announced', 'Upcoming', 'Released', 'Available in India', 'Discontinued', 'Cancelled', 'Unverified'], default: 'Unverified' },
  expectedRetailPrice: { type: Number, min: 0, default: 0 },
  referenceUrl: { type: String, default: '' },
  sourceKey: { type: String },
  sourceName: { type: String, default: '' },
  alertHandled: { type: Boolean, default: false },
  alertHandledAt: Date,
  notes: { type: String, default: '' },
  favourite: { type: Boolean, default: false }
}, timestamps);
releaseSchema.index({ sourceKey: 1 }, { unique: true, sparse: true });

const priceHistorySchema = new Schema({
  car: { type: Schema.Types.ObjectId, ref: 'Car', required: true },
  date: { type: Date, required: true },
  price: { type: Number, required: true, min: 0 },
  priceType: { type: String, enum: ['Purchase price', 'Retail price', 'Resale asking price', 'Actual resale price', 'Estimated market price'], required: true },
  sellerSource: { type: String, default: '' },
  notes: { type: String, default: '' }
}, timestamps);
priceHistorySchema.index({ car: 1, date: -1 });

const raritySchema = new Schema({
  modelName: { type: String, required: true },
  brand: { type: String, required: true },
  releaseYear: Number,
  series: { type: String, default: '' },
  castingNumber: { type: String, default: '' },
  rarityClassification: { type: String, enum: ['Regular Mainline', 'Treasure Hunt', 'Super Treasure Hunt', 'RLC', 'Convention Exclusive', 'Store Exclusive', 'Limited Edition', 'Unknown/Unverified'], default: 'Unknown/Unverified' },
  verificationStatus: { type: String, enum: ['Verified', 'Unverified'], default: 'Unverified' },
  referenceUrl: { type: String, default: '' },
  notes: { type: String, default: '' }
}, timestamps);

const wishlistSchema = new Schema({
  modelName: { type: String, required: true },
  brand: { type: String, required: true },
  series: { type: String, default: '' },
  releaseId: { type: Schema.Types.ObjectId, ref: 'Release' },
  castingNumber: { type: String, default: '' },
  expectedPrice: { type: Number, min: 0, default: 0 },
  priority: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
  releaseYear: Number,
  referenceUrl: { type: String, default: '' },
  matchKey: { type: String },
  notes: { type: String, default: '' }
}, timestamps);
wishlistSchema.index({ releaseId: 1 }, { unique: true, sparse: true });
wishlistSchema.index({ matchKey: 1 }, { unique: true, sparse: true });

const settingsSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: Schema.Types.Mixed
}, timestamps);

export const Category = mongoose.model('Category', categorySchema);
export const Car = mongoose.model('Car', carSchema);
export const Release = mongoose.model('Release', releaseSchema);
export const PriceHistory = mongoose.model('PriceHistory', priceHistorySchema);
export const RarityRecord = mongoose.model('RarityRecord', raritySchema);
export const Wishlist = mongoose.model('Wishlist', wishlistSchema);
export const Settings = mongoose.model('Settings', settingsSchema);
