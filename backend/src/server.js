import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import mongoose from 'mongoose';
import { Car, Category, Release, PriceHistory, RarityRecord, Wishlist, Settings } from './models.js';

const app = express();
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    const error = new Error('Origin is not allowed by CORS');
    error.status = 403;
    callback(error);
  }
}));
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
const fail = (res, message, status = 400) => res.status(status).json({ success: false, error: { message } });

app.get('/api/health', (req,res) => ok(res,{ status:'ok', timestamp:new Date().toISOString() }));

const OFFICIAL_RELEASE_SOURCES = [
  'https://shop.mattel.com/collections/hot-wheels-new-arrivals/products.json?limit=250',
  'https://shop.mattel.com/collections/hot-wheels-premium/products.json?limit=250',
  'https://shop.mattel.com/collections/hot-wheels-collectors/products.json?limit=250'
];
const ALLOWED_RELEASE_HOSTS = new Set(['shop.mattel.com']);
const KNOWN_BRANDS = [
  'Mercedes-Benz','Aston Martin','Lamborghini','Koenigsegg','Chevrolet','McLaren','Bugatti','Pagani','Ferrari','Porsche','Toyota','Nissan','Honda','Mazda','Dodge','Ford','BMW','Audi','Subaru','Volkswagen','Cadillac','Jeep'
];
const BRAND_ALIASES = { Chevy:'Chevrolet' };

function getReleaseSourceUrls() {
  const values = process.env.HOT_WHEELS_RELEASE_SOURCE_URL
    ? process.env.HOT_WHEELS_RELEASE_SOURCE_URL.split(',').map(value => value.trim()).filter(Boolean)
    : OFFICIAL_RELEASE_SOURCES;
  return values.map(value => {
    const url = new URL(value);
    if (!ALLOWED_RELEASE_HOSTS.has(url.hostname)) throw new Error('Release source host is not an approved official Mattel host');
    return url.toString();
  });
}

function isLikelyVehicle(title) {
  const value = normalize(title);
  if (!value.includes('hot wheels')) return false;
  const excluded = ['track builder','playset','garage','stunt box','transporter','skate','storage','set of','car pack','trackset','racing circuit','t-rex','multipack','pack of','trophy champions','coffret','2 voitures','2 cars'];
  if (excluded.some(term => value.includes(term))) return false;
  return [' car',' vehicle',' die-cast','diecast',' 1:64','premium','car culture','mainline','monster truck','formula 1','superstar speeders','team transport','boulevard','vehiculo','veículo','carro','auto','cultura automotriz','modelo'].some(term => value.includes(term));
}

function parseOfficialProduct(product) {
  const title = String(product?.title || '').trim();
  if (!isLikelyVehicle(title)) return null;
  const lower = title.toLowerCase();
  const brandAlias = Object.keys(BRAND_ALIASES).find(name => lower.includes(name.toLowerCase()));
  const brand = brandAlias ? BRAND_ALIASES[brandAlias] : (KNOWN_BRANDS.find(name => lower.includes(name.toLowerCase())) || 'Hot Wheels');
  let series = '';
  if (lower.includes('racing culture')) series = 'Racing Culture';
  else if (lower.includes('car culture') || lower.includes('cultura automotriz')) series = 'Car Culture';
  else if (lower.includes('team transport')) series = 'Team Transport';
  else if (lower.includes('boulevard')) series = 'Boulevard';
  else if (lower.includes('monster truck')) series = 'Monster Trucks';
  else if (lower.includes('formula 1')) series = 'Formula 1';
  else if (lower.includes('superstar speeders')) series = 'Superstar Speeders';
  else if (lower.includes('premium')) series = 'Premium';
  else if (lower.includes('mainline')) series = 'Mainline';

  let modelName = title.replace(/^hot wheels\s*/i,'').trim();
  for (const phrase of [series, brand, brandAlias, 'Collector', 'Collectible', 'Premium', 'Mainline', '1:64', 'Die-Cast', 'Collectible Car', 'Cultura Automotriz', 'Cultura Automotiva', 'Cultura motiva', 'Cultura', 'Coleção', 'Colección', 'Coleccion', 'de Coleção', 'de Colección', 'de Coleccion', 'Veículo de Coleção', 'Vehículo de Colección', 'Veiculo de Coleção', 'Vehiculo de Coleccion', 'Véhicule', 'Vehicule', 'Carro', 'Vehículo', 'Veículo', 'Vehiculo', 'Auto']) {
    if (phrase) modelName = modelName.replace(new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'ig'),'').trim();
  }
  modelName = modelName.replace(/\s+/g,' ').replace(/^[-:]+\s*/,'').trim();
  modelName = modelName.replace(/^de\s+/i,'').trim();
  if (/^\d+$/.test(modelName) || modelName.length < 3) modelName = title;
  if (!modelName) modelName = title;

  const variant = product.variants?.find(item => item?.sku) || product.variants?.[0] || {};
  const sourceDate = product.published_at || product.created_at;
  const releaseYear = sourceDate ? new Date(sourceDate).getUTCFullYear() : undefined;
  const sourceUrl = `https://shop.mattel.com/products/${product.handle}`;
  const price = variant.price ? Number(variant.price) : null;
  const sourceNotes = [
    'Official Mattel Shop source.',
    price ? `Official source price: $${price.toFixed(2)} USD.` : '',
    variant.sku ? `Official source SKU: ${variant.sku}.` : ''
  ].filter(Boolean).join(' ');

  return {
    modelName,
    brand,
    series,
    releaseYear,
    castingNumber: variant.sku || '',
    status: 'Released',
    expectedRetailPrice: 0,
    referenceUrl: sourceUrl,
    sourceKey: `mattel:${product.id}`,
    sourceName: 'Mattel Official Shop',
    notes: sourceNotes
  };
}

async function fetchOfficialReleases() {
  const sourceUrls = getReleaseSourceUrls();
  const products = [];
  for (const sourceUrl of sourceUrls) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let response;
    try {
      response = await fetch(sourceUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'HOT-WHEELS-GARAGE/1.0' },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) throw new Error(`Official release source returned ${response.status} from ${sourceUrl}`);
    const body = await response.json();
    if (Array.isArray(body?.products)) products.push(...body.products);
  }
  const releases = products.map(parseOfficialProduct).filter(Boolean);
  const acceptedSourceKeys = releases.map(release => release.sourceKey);
  let added = 0;
  let existing = 0;
  for (const release of releases) {
    const result = await Release.updateOne(
      { sourceKey: release.sourceKey },
      { $set: release },
      { upsert: true }
    );
    if (result.upsertedCount) added += 1;
    else existing += 1;
  }
  const removedResult = await Release.deleteMany({
    sourceKey: { $exists:true, $ne:'' },
    sourceKey: { $nin: acceptedSourceKeys }
  });
  const fetchedAt = new Date();
  await Settings.findOneAndUpdate(
    { key: 'releaseSync' },
    { key: 'releaseSync', value: { lastFetchedAt:fetchedAt, sourceUrls, scanned:products.length, accepted:releases.length, added, existing, removed:removedResult.deletedCount, error:'' } },
    { upsert:true, returnDocument:'after' }
  );
  return { sourceUrls, scanned:products.length, accepted:releases.length, added, existing, removed:removedResult.deletedCount, fetchedAt };
}

async function syncOfficialReleases() {
  try {
    return await fetchOfficialReleases();
  } catch(error) {
    await Settings.findOneAndUpdate(
      { key: 'releaseSync' },
      { key: 'releaseSync', value: { lastAttemptAt:new Date(), error:error.message } },
      { upsert:true, returnDocument:'after' }
    );
    throw error;
  }
}

const normalize = value => String(value || '').trim().toLowerCase();
const makeMatchKey = item => [
  normalize(item.modelName),
  normalize(item.brand),
  normalize(item.castingNumber),
  item.releaseYear ? String(item.releaseYear) : ''
].join('|');

function releaseMatches(item, release) {
  if (!item || !release) return false;
  if (item.releaseId && String(item.releaseId) === String(release._id)) return true;
  if (item.matchKey && makeMatchKey(release) === item.matchKey) return true;
  if (normalize(item.modelName) !== normalize(release.modelName)) return false;
  if (normalize(item.brand) !== normalize(release.brand)) return false;
  if (item.releaseYear && release.releaseYear && Number(item.releaseYear) !== Number(release.releaseYear)) return false;
  if (item.castingNumber && release.castingNumber && normalize(item.castingNumber) !== normalize(release.castingNumber)) return false;
  return true;
}

async function findWishlistMatch(data, excludeId) {
  if (data.releaseId) {
    const exact = await Wishlist.findOne({ releaseId: data.releaseId, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
    if (exact) return exact;
  }
  const matchKey = makeMatchKey(data);
  if (matchKey && data.matchKey !== matchKey) {
    const keyed = await Wishlist.findOne({ matchKey, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
    if (keyed) return keyed;
  }
  if (!data.modelName || !data.brand) return null;
  const filter = {
    modelName: new RegExp(`^${normalize(data.modelName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    brand: new RegExp(`^${normalize(data.brand).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    ...(excludeId ? { _id: { $ne: excludeId } } : {})
  };
  if (data.releaseYear) filter.releaseYear = Number(data.releaseYear);
  if (data.castingNumber) {
    filter.$or = [
      { castingNumber: new RegExp(`^${normalize(data.castingNumber).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      { castingNumber: '' },
      { castingNumber: { $exists: false } }
    ];
  }
  return Wishlist.findOne(filter);
}

const defaultCategories = [
  ['Lamborghini','Brand'],['Ferrari','Brand'],['Porsche','Brand'],['McLaren','Brand'],['Bugatti','Brand'],['Koenigsegg','Brand'],['Pagani','Brand'],['Mercedes-Benz','Brand'],['BMW','Brand'],['Audi','Brand'],['Aston Martin','Brand'],['Chevrolet','Brand'],['Ford','Brand'],['Dodge','Brand'],['Nissan','Brand'],['Toyota','Brand'],['Honda','Brand'],['Mazda','Brand'],
  ['Mainline','Series'],['Premium','Series'],['Silver Series','Series'],['Color Shifters','Series'],['Monster Trucks','Series'],['Team Transport','Series'],['Car Culture','Series'],['Boulevard','Series'],['Fast & Furious','Series'],['Track Fleet','Series'],
  ['Treasure Hunt','Special Edition'],['Super Treasure Hunt','Special Edition'],['RLC','Special Edition'],['Convention Exclusive','Special Edition'],['Store Exclusive','Special Edition'],['Limited Edition','Special Edition'],
  ['Supercars','Theme'],['Hypercars','Theme'],['American Muscle','Theme'],['Formula 1','Theme'],['Motorsport','Theme'],['Rally','Theme'],['Classic Cars','Theme'],['Movie Cars','Theme'],['Concept Cars','Theme'],['JDM','Theme']
];

async function seedCategories() {
  for (const [name, type] of defaultCategories) {
    await Category.updateOne({ name, type }, { $setOnInsert: { name, type } }, { upsert: true });
  }
}

const resourceRoutes = [
  ['cars', Car], ['categories', Category], ['releases', Release], ['rarity', RarityRecord], ['wishlist', Wishlist]
];

for (const [route, Model] of resourceRoutes) {
  app.get(`/api/${route}`, async (req,res,next) => {
    try {
      const query = req.query;
      const filter = {};
      for (const key of ['brand','series','status','releaseYear','type','priority','verificationStatus','rarityClassification']) {
        if (query[key]) filter[key] = query[key];
      }
      if (query.category) filter.categories = query.category;
      if (query.search) {
        const regex = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');
        filter.$or = ['modelName','brand','castingNumber','name'].map(k => ({ [k]: regex }));
      }
      const page = Math.max(1, Number(query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
      const [items,total] = await Promise.all([
        Model.find(filter).sort({ createdAt:-1 }).skip((page-1)*limit).limit(limit).lean(),
        Model.countDocuments(filter)
      ]);
      ok(res,{items,total,page,pages:Math.ceil(total/limit)});
    } catch(e) { next(e); }
  });
  app.post(`/api/${route}`, async (req,res,next) => {
    try {
      if (route === 'wishlist') {
        const duplicate = await findWishlistMatch(req.body);
        if (duplicate) return fail(res,'This item is already in the wishlist',409);
      }
      ok(res, await Model.create(req.body), 201);
    } catch(e) { next(e); }
  });
  app.put(`/api/${route}/:id`, async (req,res,next) => {
    try {
      if (route === 'wishlist') {
        const duplicate = await findWishlistMatch(req.body, req.params.id);
        if (duplicate) return fail(res,'This item is already in the wishlist',409);
      }
      const item = await Model.findByIdAndUpdate(req.params.id, req.body, { new:true, runValidators:true });
      if (!item) return fail(res,'Record not found',404);
      ok(res,item);
    } catch(e) { next(e); }
  });
  app.delete(`/api/${route}/:id`, async (req,res,next) => {
    try {
      const item = await Model.findByIdAndDelete(req.params.id);
      if (!item) return fail(res,'Record not found',404);
      if (route === 'categories') await Car.updateMany({ categories: req.params.id }, { $pull: { categories: req.params.id } });
      ok(res,{id:item._id});
    } catch(e) { next(e); }
  });
}

app.post('/api/releases/fetch', async (req,res,next) => {
  try {
    ok(res, await syncOfficialReleases());
  } catch(e) {
    e.status = 502;
    next(e);
  }
});

app.get('/api/releases/notifications', async (req,res,next) => {
  try {
    const filter = {
      sourceKey: { $exists:true, $ne:'' },
      alertHandled: { $ne:true }
    };
    const [items,unreadCount] = await Promise.all([
      Release.find(filter).sort({ createdAt:-1 }).limit(10).lean(),
      Release.countDocuments(filter)
    ]);
    ok(res,{ items, unreadCount });
  } catch(e) { next(e); }
});

app.post('/api/releases/:id/alert-action', async (req,res,next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return fail(res,'Invalid release ID',400);
    const action = normalize(req.body.action);
    if (!['dismiss','wishlist'].includes(action)) return fail(res,'Action must be dismiss or wishlist',400);

    const release = await Release.findById(req.params.id).lean();
    if (!release) return fail(res,'Release not found',404);

    if (action === 'wishlist') {
      const owned = await Car.find({ status:'Owned' }).lean().then(items => items.find(car => releaseMatches(car, release)));
      if (owned) return fail(res,'This release is already owned in My Collection',409);

      const existing = await Wishlist.findOne({ releaseId:release._id }).lean();
      const legacyExisting = existing || await Wishlist.find().lean().then(items => items.find(item => releaseMatches(item, release)));
      if (!legacyExisting) {
        await Wishlist.create({
          modelName:release.modelName,
          brand:release.brand,
          series:release.series || '',
          releaseId:release._id,
          castingNumber:release.castingNumber || '',
          expectedPrice:release.expectedRetailPrice || 0,
          priority:'Medium',
          releaseYear:release.releaseYear,
          referenceUrl:release.referenceUrl || '',
          matchKey:makeMatchKey(release),
          notes:release.notes || ''
        });
      }
    }

    await Release.findByIdAndUpdate(req.params.id, {
      alertHandled:true,
      alertHandledAt:new Date()
    });
    ok(res,{ action, releaseId:String(release._id) });
  } catch(e) { next(e); }
});

app.get('/api/wishlist/release-state', async (req,res,next) => {
  try {
    const [releases,wishlist,cars] = await Promise.all([
      Release.find().lean(),
      Wishlist.find().lean(),
      Car.find({ status: 'Owned' }).lean()
    ]);
    const states = releases.map(release => {
      const wishlisted = wishlist.find(item => releaseMatches(item, release));
      const owned = cars.find(car => releaseMatches(car, release));
      return {
        releaseId: String(release._id),
        wishlisted: Boolean(wishlisted),
        wishlistId: wishlisted ? String(wishlisted._id) : null,
        owned: Boolean(owned),
        ownedCarId: owned ? String(owned._id) : null
      };
    });
    ok(res,{ states });
  } catch(e) { next(e); }
});

app.post('/api/wishlist/toggle', async (req,res,next) => {
  try {
    const releaseId = req.body.releaseId;
    if (!mongoose.isValidObjectId(releaseId)) return fail(res,'A valid release ID is required',400);
    const release = await Release.findById(releaseId).lean();
    if (!release) return fail(res,'Release not found',404);

    const existing = await Wishlist.findOne({ releaseId }).lean();
    const legacyExisting = existing || await Wishlist.find().lean().then(items => items.find(item => releaseMatches(item, release)));
    if (legacyExisting) {
      await Wishlist.findByIdAndDelete(legacyExisting._id);
      return ok(res,{ wishlisted:false, owned:false, removedId:String(legacyExisting._id) });
    }

    const owned = await Car.find({ status:'Owned' }).lean().then(items => items.find(car => releaseMatches(car, release)));
    if (owned) {
      return ok(res,{ wishlisted:false, owned:true, ownedCarId:String(owned._id), message:'This release is already owned in My Collection.' });
    }

    const item = {
      modelName: release.modelName,
      brand: release.brand,
      series: release.series || '',
      releaseId: release._id,
      castingNumber: release.castingNumber || '',
      expectedPrice: release.expectedRetailPrice || 0,
      priority: 'Medium',
      releaseYear: release.releaseYear,
      referenceUrl: release.referenceUrl || '',
      matchKey: makeMatchKey(release),
      notes: release.notes || ''
    };
    try {
      const created = await Wishlist.create(item);
      ok(res,{ wishlisted:true, owned:false, wishlist:created });
    } catch(e) {
      if (e.code === 11000) {
        const duplicate = await Wishlist.findOne({ releaseId }).lean();
        return ok(res,{ wishlisted:true, owned:false, wishlist:duplicate });
      }
      throw e;
    }
  } catch(e) { next(e); }
});

app.get('/api/prices', async (req,res,next) => {
  try {
    const filter = req.query.car ? { car:req.query.car } : {};
    ok(res, await PriceHistory.find(filter).populate('car','modelName brand').sort({date:-1}));
  } catch(e) { next(e); }
});
app.post('/api/prices', async (req,res,next) => {
  try { ok(res, await PriceHistory.create(req.body), 201); } catch(e) { next(e); }
});
app.put('/api/prices/:id', async (req,res,next) => {
  try { const x=await PriceHistory.findByIdAndUpdate(req.params.id,req.body,{new:true,runValidators:true}); if(!x)return fail(res,'Record not found',404); ok(res,x); } catch(e){next(e);}
});
app.delete('/api/prices/:id', async (req,res,next) => {
  try { const x=await PriceHistory.findByIdAndDelete(req.params.id); if(!x)return fail(res,'Record not found',404); ok(res,{id:x._id}); } catch(e){next(e);}
});

app.get('/api/settings', async (req,res,next) => {
  try {
    const settings = await Settings.find().lean();
    ok(res,Object.fromEntries(settings.map(x=>[x.key,x.value])));
  } catch(e){next(e);}
});
app.put('/api/settings', async (req,res,next) => {
  try {
    for(const [key,value] of Object.entries(req.body)) await Settings.findOneAndUpdate({key},{key,value},{upsert:true,returnDocument:'after'});
    ok(res,req.body);
  } catch(e){next(e);}
});

app.get('/api/dashboard', async (req,res,next) => {
  try {
    const cars=await Car.find().lean();
    const wishlist=await Wishlist.countDocuments();
    const owned=cars.filter(c=>c.status==='Owned');
    const by=(field)=>Object.entries(owned.reduce((a,c)=>{const k=c[field]||'Unspecified';a[k]=(a[k]||0)+1;return a;},{})).map(([name,value])=>({name,value}));
    const monthStart=new Date(new Date().getFullYear(),new Date().getMonth(),1);
    const monthSpent=owned.filter(c=>c.purchaseDate&&new Date(c.purchaseDate)>=monthStart).reduce((s,c)=>s+(c.purchasePrice||0),0);
    const allSpent=owned.reduce((s,c)=>s+(c.purchasePrice||0),0);
    const most=[...owned].sort((a,b)=>(b.purchasePrice||0)-(a.purchasePrice||0))[0]||null;
    const latest=[...owned].sort((a,b)=>new Date(b.purchaseDate||0)-new Date(a.purchaseDate||0))[0]||null;
    const duplicateCount=owned.filter((c,i,a)=>a.some((x,j)=>j<i&&x.brand===c.brand&&x.modelName===c.modelName&&x.castingNumber===c.castingNumber&&x.releaseYear===c.releaseYear)).length;
    ok(res,{
      totalCars:owned.length,totalBrands:new Set(owned.map(c=>c.brand)).size,totalCategories:new Set(owned.flatMap(c=>c.categories||[]).map(String)).size,
      totalSpent:allSpent,averagePurchase:owned.length?allSpent/owned.length:0,mostExpensive:most,latestAddition:latest,wishlistCount:wishlist,
      duplicateCastingCount:duplicateCount,rareEditionCount:owned.filter(c=>/treasure|super|rlc|exclusive|limited/i.test(`${c.editionType} ${c.notes}`)).length,
      currentMonthSpending:monthSpent,carsByBrand:by('brand'),carsBySeries:by('series'),carsByCategory:[],
      ownedVsWishlist:[{name:'Owned',value:owned.length},{name:'Wishlist',value:wishlist}],
      rarityDistribution:[{name:'Regular',value:owned.length},{name:'Rare',value:owned.filter(c=>/treasure|super|rlc|exclusive|limited/i.test(`${c.editionType} ${c.notes}`)).length}]
    });
  } catch(e){next(e);}
});

app.get('/api/analytics', async(req,res,next)=>{
  try {
    const cars=await Car.find({status:'Owned'}).lean();
    const by=(field)=>Object.entries(cars.reduce((a,c)=>{const k=c[field]||'Unspecified';a[k]=(a[k]||0)+1;return a;},{})).map(([name,value])=>({name,value}));
    const monthly=Object.entries(cars.reduce((a,c)=>{if(c.purchaseDate){const k=new Date(c.purchaseDate).toISOString().slice(0,7);a[k]=(a[k]||0)+(c.purchasePrice||0);}return a;},{})).map(([month,value])=>({month,value})).sort((a,b)=>a.month.localeCompare(b.month));
    const spendingByBrand=Object.entries(cars.reduce((a,c)=>{a[c.brand]=(a[c.brand]||0)+(c.purchasePrice||0);return a;},{})).map(([name,value])=>({name,value}));
    ok(res,{byBrand:by('brand'),bySeries:by('series'),byYear:by('releaseYear'),monthly,spendingByBrand,totalSpent:cars.reduce((s,c)=>s+(c.purchasePrice||0),0),average:cars.length?cars.reduce((s,c)=>s+(c.purchasePrice||0),0)/cars.length:0});
  } catch(e){next(e);}
});

app.get('/api/duplicates', async(req,res,next)=>{
  try {
    const cars=await Car.find().lean();
    const groups=[];
    for(let i=0;i<cars.length;i++) for(let j=i+1;j<cars.length;j++){
      const a=cars[i],b=cars[j];
      const exact=a.brand===b.brand&&a.modelName===b.modelName&&a.castingNumber===b.castingNumber&&a.releaseYear===b.releaseYear;
      const possible=a.brand===b.brand&&a.castingNumber&&a.castingNumber===b.castingNumber;
      if(exact||possible) groups.push({type:exact?'Exact duplicate':'Possible duplicate',records:[a,b]});
    }
    ok(res,groups);
  }catch(e){next(e);}
});

app.get('/api/backup', async(req,res,next)=>{
  try {
    const [cars,categories,releases,rarity,prices,wishlist,settings]=await Promise.all([Car.find().lean(),Category.find().lean(),Release.find().lean(),RarityRecord.find().lean(),PriceHistory.find().lean(),Wishlist.find().lean(),Settings.find().lean()]);
    ok(res,{version:1,createdAt:new Date().toISOString(),cars,categories,releases,rarity,prices,wishlist,settings});
  }catch(e){next(e);}
});
app.post('/api/restore', async(req,res,next)=>{
  try {
    const b=req.body;
    const keys=['cars','categories','releases','rarity','prices','wishlist','settings'];
    if(!b||b.version!==1||keys.some(k=>!Array.isArray(b[k]))) return fail(res,'Invalid backup structure',400);
    const mode=req.query.mode||'merge';
    if(!['merge','replace'].includes(mode)) return fail(res,'Restore mode must be merge or replace',400);
    const map=[['cars',Car],['categories',Category],['releases',Release],['rarity',RarityRecord],['prices',PriceHistory],['wishlist',Wishlist]];
    for(const [k,M] of map) for(const doc of b[k]) await new M(doc).validate();
    for(const doc of b.settings) await new Settings(doc).validate();
    const snapshots={
      cars:await Car.find().lean(),categories:await Category.find().lean(),releases:await Release.find().lean(),
      rarity:await RarityRecord.find().lean(),prices:await PriceHistory.find().lean(),wishlist:await Wishlist.find().lean(),settings:await Settings.find().lean()
    };
    const restoreSnapshots=async()=>{
      await Promise.all([Car.deleteMany({}),Category.deleteMany({}),Release.deleteMany({}),RarityRecord.deleteMany({}),PriceHistory.deleteMany({}),Wishlist.deleteMany({}),Settings.deleteMany({})]);
      await Promise.all([Car.insertMany(snapshots.cars),Category.insertMany(snapshots.categories),Release.insertMany(snapshots.releases),RarityRecord.insertMany(snapshots.rarity),PriceHistory.insertMany(snapshots.prices),Wishlist.insertMany(snapshots.wishlist),Settings.insertMany(snapshots.settings)]);
    };
    try {
      if(mode==='replace') await Promise.all([Car.deleteMany({}),Category.deleteMany({}),Release.deleteMany({}),RarityRecord.deleteMany({}),PriceHistory.deleteMany({}),Wishlist.deleteMany({}),Settings.deleteMany({})]);
      const counts={};
      for(const [k,M] of map){if(b[k].length){const docs=b[k].map(({_id,...x})=>x);await M.insertMany(docs,{ordered:false});counts[k]=docs.length;}}
      if(b.settings?.length) for(const s of b.settings) await Settings.findOneAndUpdate({key:s.key},{key:s.key,value:s.value},{upsert:true});
      ok(res,{mode,counts});
    } catch(err) {
      await restoreSnapshots();
      throw err;
    }
  }catch(e){next(e);}
});

app.get('/api/export/csv', async(req,res,next)=>{
  try {
    const cars=await Car.find().lean();
    const headers=['modelName','brand','series','castingNumber','releaseYear','status','purchasePrice','purchaseDate','notes'];
    const csv=[headers.join(','),...cars.map(c=>headers.map(h=>`"${String(c[h]??'').replace(/"/g,'""')}"`).join(','))].join('\n');
    res.header('Content-Type','text/csv').attachment('hot-wheels-garage.csv').send(csv);
  }catch(e){next(e);}
});

app.use((req,res)=>fail(res,'Endpoint not found',404));
app.use((err,req,res,next)=>{
  console.error(err);
  if(err.name==='ValidationError') return fail(res,Object.values(err.errors).map(x=>x.message).join(', '),400);
  if(err.code===11000) return fail(res,'A record with that unique value already exists',409);
  fail(res,err.message||'Server error',err.status||500);
});

const mongoUri=process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/hot-wheels-garage';
mongoose.connect(mongoUri).then(async()=>{
  await seedCategories();
  const port=process.env.PORT||5000;
  app.listen(port,()=>console.log(`HOT WHEELS GARAGE API on ${port}`));
  syncOfficialReleases().catch(error=>console.error('Initial official release sync failed:',error.message));
  setInterval(()=>syncOfficialReleases().catch(error=>console.error('Scheduled official release sync failed:',error.message)),60*60*1000);
}).catch(err=>{console.error('MongoDB connection failed:',err.message);process.exit(1);});
