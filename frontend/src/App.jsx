import React,{useEffect,useMemo,useState} from 'react';
import {NavLink,Route,Routes,useNavigate,useLocation} from 'react-router-dom';
import {LayoutDashboard,CarFront,ListPlus,Heart,Bell,ShieldCheck,History,BarChart3,Copy,DatabaseBackup,Settings as SettingsIcon,Menu,X,Plus,Search,Edit3,Trash2,Eye,ChevronLeft,ChevronRight,Download,Upload,AlertTriangle,CheckCircle,RefreshCw} from 'lucide-react';
import {ResponsiveContainer,BarChart,Bar,XAxis,YAxis,Tooltip,PieChart,Pie,Cell,LineChart,Line,CartesianGrid} from 'recharts';
import {api} from './api';

const COLORS=['#ef4444','#f97316','#eab308','#22c55e','#3b82f6','#a855f7'];
const NAV=[
  ['/','Dashboard',LayoutDashboard],  ['/collection','My Collection',CarFront],['/add','Add a Car',ListPlus],['/categories','Categories',ShieldCheck],
  ['/wishlist','Wishlist',Heart],['/rarity','Rarity Tracker',ShieldCheck],
  ['/prices','Price History',History],['/analytics','Collection Analytics',BarChart3],['/duplicates','Duplicate Detector',Copy],
  ['/backup','Backup & Restore',DatabaseBackup],['/settings','Settings',SettingsIcon]
];

function useData(path, deps=[]){const [data,setData]=useState(null);const [error,setError]=useState('');const [loading,setLoading]=useState(true);const reload=()=>{setLoading(true);setError('');api.get(path).then(setData).catch(e=>setError(e.message)).finally(()=>setLoading(false));};useEffect(reload,deps);return {data,error,loading,reload};}
function PageHeader({title,sub,action}){return <header className="page-header"><div><h1>{title}</h1>{sub&&<p>{sub}</p>}</div>{action}</header>}
function Panel({title,children,className=''}){return <section className={'panel '+className}>{title&&<h3>{title}</h3>}{children}</section>}
function Empty({text='No records yet'}){return <div className="empty"><CarFront/><p>{text}</p></div>}
function Loading(){return <div className="loading"><RefreshCw/> Loading garage...</div>}
function ErrorBox({error}){return error?<div className="error-box"><AlertTriangle/> {error}</div>:null}
function Confirm({text,onYes,onNo}){return <div className="modal-backdrop"><div className="modal"><AlertTriangle/><h3>Confirm action</h3><p>{text}</p><div><button className="btn ghost" onClick={onNo}>Cancel</button><button className="btn danger" onClick={onYes}>Delete</button></div></div></div>}

function App(){
  const [open,setOpen]=useState(false);const loc=useLocation();
  useEffect(()=>setOpen(false),[loc.pathname]);
  return <div className="app-shell"><aside className={'sidebar '+(open?'open':'')}><div className="brand"><span>HOT WHEELS</span><strong>GARAGE</strong><small>YOUR COLLECTION. YOUR LEGACY.</small></div><button className="close" onClick={()=>setOpen(false)}><X/></button><nav>{NAV.map(([p,l,I])=> <NavLink key={p} to={p} end={p==='/'}><I/><span>{l}</span></NavLink>)}</nav><div className="sidebar-foot">PRIVATE GARAGE · SINGLE USER</div></aside><div className="main"><button className="menu" onClick={()=>setOpen(true)}><Menu/></button><Routes><Route path="/" element={<Dashboard/>}/><Route path="/collection" element={<Collection/>}/><Route path="/add" element={<CarForm/>}/><Route path="/edit/:id" element={<CarForm/>}/><Route path="/categories" element={<Categories/>}/><Route path="/wishlist" element={<Wishlist/>}/><Route path="/rarity" element={<Rarity/>}/><Route path="/prices" element={<Prices/>}/><Route path="/analytics" element={<Analytics/>}/><Route path="/duplicates" element={<Duplicates/>}/><Route path="/backup" element={<Backup/>}/><Route path="/settings" element={<Settings/>}/><Route path="*" element={<Empty text="Page not found"/>}/></Routes></div></div>
}

function ReleaseBell(){
  const {data,error,loading,reload}=useData('/releases/notifications');
  const [open,setOpen]=useState(false);
  const [fetching,setFetching]=useState(false);
  const [actionError,setActionError]=useState('');
  const [pendingId,setPendingId]=useState('');
  const unread=data?.unreadCount||0;

  const refresh=async()=>{
    setFetching(true);
    setActionError('');
    try {
      await api.post('/releases/fetch', {});
      reload();
    } catch(e) {
      setActionError(e.message);
    } finally {
      setFetching(false);
    }
  };

  const handleAlert=async(release,action)=>{
    if(pendingId) return;
    setPendingId(release._id);
    setActionError('');
    try {
      await api.post('/releases/'+release._id+'/alert-action',{ action });
      reload();
    } catch(e) {
      setActionError(e.message);
    } finally {
      setPendingId('');
    }
  };

  return <div className="release-bell">
    <button className="bell-button" aria-label="Official release notifications" onClick={()=>setOpen(value=>!value)}>
      <Bell/>
      {unread>0&&<span className="bell-dot"/>}
    </button>
    {open&&<div className="release-popover">
      <div className="release-popover-head"><strong>Official release updates</strong><button onClick={refresh} disabled={fetching}>{fetching?'Fetching...':'Refresh now'}</button></div>
      {(error||actionError)&&<div className="error-box"><AlertTriangle/> {error||actionError}</div>}
      {loading?<Loading/>:(data?.items?.length?data.items.map(release=><article key={release._id}>
        <strong>{release.modelName}</strong>
        <p>{release.brand} · {release.series||'Series not listed'} · {release.releaseYear||'Year not listed'}</p>
        <small>{release.sourceName||'Official source'} · {release.castingNumber||'SKU not listed'}</small>
        {release.referenceUrl&&<a href={release.referenceUrl} target="_blank" rel="noreferrer">View official source</a>}
        <div className="alert-actions">
          <button
            className="alert-dismiss"
            disabled={pendingId===release._id}
            title="Dismiss alert"
            aria-label="Dismiss alert"
            onClick={()=>handleAlert(release,'dismiss')}
          ><X/></button>
          <button
            className="alert-wishlist"
            disabled={pendingId===release._id}
            title="Save to wishlist"
            aria-label="Save to wishlist"
            onClick={()=>handleAlert(release,'wishlist')}
          ><Heart/></button>
        </div>
      </article>):<p className="release-empty">No new official releases yet.</p>)}
    </div>}
  </div>
}

function Dashboard(){
  const {data,error,loading}=useData('/dashboard');
  if(loading)return <Loading/>;if(error)return <ErrorBox error={error}/>;
  const d=data||{};const stats=[['Total Cars',d.totalCars],['Total Brands',d.totalBrands],['Categories',d.totalCategories],['Money Spent',`₹${(d.totalSpent||0).toLocaleString('en-IN')}`],['Average Price',`₹${Math.round(d.averagePurchase||0).toLocaleString('en-IN')}`],['This Month',`₹${(d.currentMonthSpending||0).toLocaleString('en-IN')}`],['Wishlist',d.wishlistCount],['Duplicates',d.duplicateCastingCount],['Rare Editions',d.rareEditionCount]];
  return <div className="content"><PageHeader title="Garage Overview" sub="Live performance from your collection" action={<ReleaseBell/>}/><div className="stats-grid">{stats.map(([l,v])=> <div className="stat" key={l}><span>{l}</span><strong>{v}</strong></div>)}</div>{d.totalCars===0?<Panel><Empty text="Your garage is empty. Use the Add a Car tab to start your collection."/></Panel>:<><div className="chart-grid"><ChartPanel title="Cars by Brand" data={d.carsByBrand||[]} type="bar"/><ChartPanel title="Owned vs Wishlist" data={d.ownedVsWishlist||[]} type="pie"/><ChartPanel title="Cars by Series" data={d.carsBySeries||[]} type="bar"/><ChartPanel title="Rarity Distribution" data={d.rarityDistribution||[]} type="pie"/></div><div className="detail-grid"><Panel title="Most Expensive"><strong>{d.mostExpensive?.modelName||'—'}</strong><p>{d.mostExpensive?.brand} · ₹{(d.mostExpensive?.purchasePrice||0).toLocaleString('en-IN')}</p></Panel><Panel title="Latest Addition"><strong>{d.latestAddition?.modelName||'—'}</strong><p>{d.latestAddition?.brand} · {d.latestAddition?.purchaseDate?new Date(d.latestAddition.purchaseDate).toLocaleDateString():''}</p></Panel></div></>}</div>
}

function ChartPanel({title,data,type}) {
  return <Panel title={title}><div className="chart">{data.length ? <ResponsiveContainer width="100%" height={220}>
    {type === 'pie' ? (
      <PieChart><Pie data={data} dataKey="value" nameKey="name" outerRadius={75}>
        {data.map((_,i) => <Cell key={i} fill={COLORS[i%COLORS.length]}/>)}
      </Pie><Tooltip/></PieChart>
    ) : (
      <BarChart data={data}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name" hide/><YAxis/><Tooltip/><Bar dataKey="value" fill="#ef4444" radius={[5,5,0,0]}/></BarChart>
    )}
  </ResponsiveContainer> : <Empty text="No chart data"/>}</div></Panel>;
}

function Collection(){
  const [query,setQuery]=useState('');const [status,setStatus]=useState('');const [category,setCategory]=useState('');const [page,setPage]=useState(1);const [confirm,setConfirm]=useState(null);const [categories,setCategories]=useState([]);
  useEffect(()=>{ api.get('/categories?limit=100').then(d=>setCategories(d.items||[])); },[]);
  const path=`/cars?search=${encodeURIComponent(query)}&status=${status}&category=${category}&page=${page}&limit=12`;
  const {data,error,loading,reload}=useData(path,[query,status,page]);
  const nav=useNavigate();const items=data?.items||[];
  const remove=async()=>{await api.del('/cars/'+confirm);setConfirm(null);reload();};
  return <div className="content"><PageHeader title="My Collection" sub="Manage every car in your garage"/><ErrorBox error={error}/><Panel><div className="toolbar"><label className="search"><Search/><input placeholder="Search model, brand or casting..." value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{['Owned','Ordered','Wishlist','Sold','Traded'].map(x=><option key={x}>{x}</option>)}</select><select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></div>{loading?<Loading/>:items.length?<><div className="table-wrap"><table><thead><tr><th>Model</th><th>Brand</th><th>Series</th><th>Year</th><th>Status</th><th>Price</th><th>Actions</th></tr></thead><tbody>{items.map(c=><tr key={c._id}><td><strong>{c.modelName}</strong><small>{c.castingNumber}</small></td><td>{c.brand}</td><td>{c.series||'—'}</td><td>{c.releaseYear||'—'}</td><td><span className={'badge '+c.status.toLowerCase()}>{c.status}</span></td><td>₹{(c.purchasePrice||0).toLocaleString('en-IN')}</td><td><div className="actions"><button title="Edit" onClick={()=>nav('/edit/'+c._id)}><Edit3/></button><button title="Delete" onClick={()=>setConfirm(c._id)}><Trash2/></button></div></td></tr>)}</tbody></table></div><div className="pagination"><button disabled={page<=1} onClick={()=>setPage(page-1)}><ChevronLeft/></button><span>Page {page} of {data.pages||1}</span><button disabled={page>=data.pages} onClick={()=>setPage(page+1)}><ChevronRight/></button></div></>:<Empty text="No cars match your filters"/>}</Panel>{confirm&&<Confirm text="This car will be permanently removed." onYes={remove} onNo={()=>setConfirm(null)}/>}</div>
}

function CarForm(){
  const nav=useNavigate();const loc=useLocation();const id=loc.pathname.split('/').pop();const editing=id!== 'add';      const [form,setForm]=useState({modelName:'',brand:'',series:'',categories:[],castingNumber:'',releaseYear:'',colourLivery:'',editionType:'Regular',purchaseDate:'',purchasePrice:'',sellerStore:'',packagingCondition:'Mint',carCondition:'Mint',status:'Owned',countryOfManufacture:'',skuBarcode:'',referenceUrl:'',notes:''});const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const [categoryOptions,setCategoryOptions]=useState([]);
  useEffect(()=>{api.get('/categories?limit=100').then(d=>setCategoryOptions(d.items||[]));if(editing)api.get('/cars?limit=100').then(d=>{const c=d.items.find(x=>x._id===id);if(c)setForm({...c,purchaseDate:c.purchaseDate?.slice(0,10)||'',releaseYear:c.releaseYear||'',categories:(c.categories||[]).map(x=>String(x))});});},[id]);
  const submit=async e=>{e.preventDefault();setBusy(true);setError('');try{const payload={...form,releaseYear:Number(form.releaseYear)||undefined,purchasePrice:Number(form.purchasePrice)||0};if(editing)await api.put('/cars/'+id,payload);else await api.post('/cars',payload);nav('/collection');}catch(e){setError(e.message);}finally{setBusy(false);}};
  const fields=[['modelName','Model name *'],['brand','Brand / manufacturer *'],['series','Series'],['castingNumber','Casting number'],['releaseYear','Manufacturing / release year'],['colourLivery','Colour / livery'],['editionType','Edition type'],['purchaseDate','Purchase date'],['purchasePrice','Purchase price (INR)'],['sellerStore','Seller / store'],['countryOfManufacture','Country of manufacture'],['skuBarcode','SKU / barcode'],['referenceUrl','Reference URL']];
  return <div className="content"><PageHeader title={editing?'Edit Car':'Add a Car'} sub="Capture the details that make this car unique"/><form className="form panel" onSubmit={submit}><ErrorBox error={error}/><div className="form-grid">{fields.map(([k,l])=> <label key={k}>{l}<input type={k==='purchaseDate'?'date':k==='releaseYear'||k==='purchasePrice'?'number':'text'} value={form[k]||''} required={k==='modelName'||k==='brand'} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}<label>Packaging condition<select value={form.packagingCondition} onChange={e=>setForm({...form,packagingCondition:e.target.value})}>{['Mint','Near Mint','Good','Damaged','Opened'].map(x => <option key={x}>{x}</option>)}</select></label><label>Car condition<select value={form.carCondition} onChange={e=>setForm({...form,carCondition:e.target.value})}>{['Mint','Near Mint','Good','Damaged'].map(x => <option key={x}>{x}</option>)}</select></label><label>Collection status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{['Owned','Ordered','Wishlist','Sold','Traded'].map(x => <option key={x}>{x}</option>)}</select></label></div><label>Categories<select multiple value={form.categories||[]} onChange={e=>setForm({...form,categories:[...e.target.selectedOptions].map(x=>x.value)})}>{categoryOptions.map(c=><option key={c._id} value={c._id}>{c.name} · {c.type}</option>)}</select><small>Hold Ctrl/Cmd to select multiple categories.</small></label><label>Personal notes<textarea rows="4" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label><div className="form-actions"><button type="button" className="btn ghost" onClick={()=>nav('/collection')}>Cancel</button><button className="btn primary" disabled={busy}>{busy?'Saving...':'Save Car'}</button></div></form></div>
}

function GenericCrud({title,sub,route,fields,emptyText}){
  const {data,error,loading,reload}=useData('/'+route);const [show,setShow]=useState(false);const [edit,setEdit]=useState(null);  const [form,setForm]=useState({});const [confirm,setConfirm]=useState(null);
  const open=(x=null)=>{setEdit(x);setForm(x?{...x}:Object.fromEntries(fields.map(f=>[f[0],f[3]||''])));setShow(true)};
  const save=async e=>{e.preventDefault();const payload={...form};for(const [k,,type]of fields)if(type==='number')payload[k]=Number(payload[k])||0;edit?await api.put('/'+route+'/'+edit._id,payload):await api.post('/'+route,payload);setShow(false);reload();};
  const remove=async()=>{await api.del('/'+route+'/'+confirm);setConfirm(null);reload();};
  const items=data?.items||[];
  return <div className="content"><PageHeader title={title} sub={sub} action={<button className="btn primary" onClick={()=>open()}><Plus/> Add</button>}/><ErrorBox error={error}/><Panel>{loading?<Loading/>:items.length?<div className="card-grid">{items.map(x=><article className="record-card" key={x._id}><div><h3>{x.modelName||x.name}</h3><p>{x.brand||x.type||x.priority||''}</p></div><div className="actions"><button onClick={()=>open(x)}><Edit3/></button><button onClick={()=>setConfirm(x._id)}><Trash2/></button></div><dl>{fields.filter(f=>f[0]!=='notes').slice(0,4).map(([k,l])=> <div key={k}><dt>{l}</dt><dd>{x[k]||'—'}</dd></div>)}</dl></article>)}</div>:<Empty text={emptyText}/>}</Panel>{show&&<div className="modal-backdrop"><form className="modal wide" onSubmit={save}><h3>{edit?'Edit':'Add'} record</h3><div className="form-grid">{fields.map(([k,l,type,def,opts])=> <label key={k}>{l}{opts?<select value={form[k]||''} onChange={e=>setForm({...form,[k]:e.target.value})}>{opts.map(x=><option key={x}>{x}</option>)}</select>:<input type={type||'text'} value={form[k]||''} onChange={e=>setForm({...form,[k]:e.target.value})}/>}</label>)}</div><div><button type="button" className="btn ghost" onClick={()=>setShow(false)}>Cancel</button><button className="btn primary">Save</button></div></form></div>}{confirm&&<Confirm text="This record will be permanently removed." onYes={remove} onNo={()=>setConfirm(null)}/>}</div>
}

function Categories(){return <GenericCrud title="Categories" sub="Manage brands, series, special editions and custom themes" route="categories" emptyText="No categories" fields={[['name','Category name','text',''],['type','Category type','text','Custom',['Brand','Series','Special Edition','Theme','Custom']],['description','Description']]}/>}
function Wishlist(){return <GenericCrud title="Wishlist" sub="Plan future additions and monitor affordability" route="wishlist" emptyText="Your wishlist is empty" fields={[['modelName','Model name','text',''],['brand','Brand','text',''],['series','Series'],['castingNumber','Casting number'],['expectedPrice','Expected price','number','0'],['priority','Priority','text','Medium',['High','Medium','Low']],['releaseYear','Release year','number',''],['referenceUrl','Reference URL'],['notes','Notes']]}/>}

function Rarity(){return <GenericCrud title="Rarity Tracker" sub="Classifications are manual and should be verified against a source" route="rarity" emptyText="No rarity records" fields={[['modelName','Model name','text',''],['brand','Brand','text',''],['releaseYear','Release year','number',''],['series','Series'],['castingNumber','Casting number'],['rarityClassification','Rarity classification','text','Unknown/Unverified',['Regular Mainline','Treasure Hunt','Super Treasure Hunt','RLC','Convention Exclusive','Store Exclusive','Limited Edition','Unknown/Unverified']],['verificationStatus','Verification status','text','Unverified',['Verified','Unverified']],['referenceUrl','Reference URL'],['notes','Notes']]}/>}

function Prices(){
  const {data,error,loading,reload}=useData('/prices');
  const [show,setShow]=useState(false);
  const [form,setForm]=useState({car:'',date:'',price:'',priceType:'Purchase price',sellerSource:'',notes:''});
  const [cars,setCars]=useState([]);
  const save=async e=>{e.preventDefault();await api.post('/prices',{...form,price:Number(form.price)});setShow(false);reload();};
  useEffect(()=>{ api.get('/cars?limit=100').then(d=>setCars(d.items)); },[]);
  const rows=(data||[]).map(p => (
    <tr key={p._id}><td>{p.car && p.car.modelName ? p.car.modelName : 'Unknown'}</td><td>{new Date(p.date).toLocaleDateString()}</td><td>{p.priceType}</td><td>₹{p.price.toLocaleString('en-IN')}</td><td>{p.sellerSource||'—'}</td></tr>
  ));
  return <div className="content">
    <PageHeader title="Price History" sub="Manual price records — asking prices are not completed sales" action={<button className="btn primary" onClick={()=>setShow(true)}><Plus/> Add Price</button>}/>
    <ErrorBox error={error}/>
    <Panel>{(loading ? <Loading/> : (data||[]).length ? <div className="table-wrap"><table><thead><tr><th>Car</th><th>Date</th><th>Type</th><th>Price</th><th>Source</th></tr></thead><tbody>{rows}</tbody></table></div> : <Empty text="No price history"/>)}</Panel>
    {show&&<div className="modal-backdrop"><form className="modal wide" onSubmit={save}>
      <h3>Add price record</h3><div className="form-grid">
        <label>Car<select required value={form.car} onChange={e=>setForm({...form,car:e.target.value})}><option value="">Select car</option>{cars.map(c=><option key={c._id} value={c._id}>{c.modelName} — {c.brand}</option>)}</select></label>
        <label>Date<input required type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label>
        <label>Price<input required type="number" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/></label>
        <label>Price type<select value={form.priceType} onChange={e=>setForm({...form,priceType:e.target.value})}>{['Purchase price','Retail price','Resale asking price','Actual resale price','Estimated market price'].map(x => <option key={x}>{x}</option>)}</select></label>
        <label>Seller / source<input value={form.sellerSource} onChange={e=>setForm({...form,sellerSource:e.target.value})}/></label>
        <label>Notes<input value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
      </div><div><button type="button" className="btn ghost" onClick={()=>setShow(false)}>Cancel</button><button className="btn primary">Save</button></div>
    </form></div>}
  </div>
}

function Analytics(){
 const {data,error,loading}=useData('/analytics');
 return <div className="content"><PageHeader title="Collection Analytics" sub="Dynamic insights calculated from MongoDB records"/><ErrorBox error={error}/>{loading?<Loading/>:<><div className="stats-grid"><div className="stat"><span>Total Spending</span><strong>₹{(data.totalSpent||0).toLocaleString('en-IN')}</strong></div><div className="stat"><span>Average Purchase</span><strong>₹{Math.round(data.average||0).toLocaleString('en-IN')}</strong></div></div><div className="chart-grid"><ChartPanel title="Collection by Brand" data={data.byBrand||[]} type="bar"/><ChartPanel title="Collection by Series" data={data.bySeries||[]} type="bar"/><ChartPanel title="Collection by Year" data={data.byYear||[]} type="bar"/><ChartPanel title="Spending by Brand" data={data.spendingByBrand||[]} type="bar"/></div><Panel title="Monthly Spending"><div className="chart"><ResponsiveContainer width="100%" height={280}><LineChart data={data.monthly||[]}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="month"/><YAxis/><Tooltip/><Line type="monotone" dataKey="value" stroke="#ef4444" strokeWidth={3}/></LineChart></ResponsiveContainer></div></Panel></>}
 </div>
}

function Duplicates(){
  const {data,error,loading}=useData('/duplicates');
  const groups=data||[];
  return <div className="content">
    <PageHeader title="Duplicate Detector" sub="Review matches — records are never deleted automatically"/>
    <ErrorBox error={error}/>
    <Panel>{loading ? <Loading/> : groups.length ? groups.map((g,i) => (
      <article className="duplicate" key={i}>
        <div><span className="badge">{g.type}</span><h3>{g.records[0].modelName}</h3></div>
        {g.records.map(r => <div className="compare" key={r._id}><strong>{r.brand} · {r.series||'No series'}</strong><p>Casting {r.castingNumber||'—'} · {r.releaseYear||'Year unknown'} · {r.colourLivery||'No colour'}</p></div>)}
      </article>
    )) : <Empty text="No duplicate matches found"/>}</Panel>
  </div>;
}

function Backup(){
 const [preview,setPreview]=useState(null);const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const exportJson=async()=>{const d=await api.get('/backup');const blob=new Blob([JSON.stringify(d,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='hot-wheels-garage-backup.json';a.click();URL.revokeObjectURL(a.href)};
 const read=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(d.version!==1||!['cars','categories','releases','rarity','prices','wishlist','settings'].every(k=>Array.isArray(d[k])))throw new Error('Invalid backup structure');setPreview(d);setMessage('');}catch(x){setMessage(x.message);setPreview(null);}};r.readAsText(f)};
 const restore=async mode=>{setBusy(true);try{await api.post('/restore?mode='+mode,preview);setMessage('Restore completed successfully');setPreview(null);}catch(e){setMessage(e.message);}finally{setBusy(false)}};
 return <div className="content"><PageHeader title="Backup & Restore" sub="Portable JSON backups and CSV collection exports"/><div className="backup-grid"><Panel title="Export"><p>Create a complete JSON backup of all garage data.</p><button className="btn primary" onClick={exportJson}><Download/> Download JSON</button><a className="btn ghost" href="/api/export/csv"><Download/> Download CSV</a></Panel><Panel title="Restore"><p>Upload a validated HOT WHEELS GARAGE JSON backup.</p><label className="upload"><Upload/> Choose JSON backup<input type="file" accept=".json,application/json" onChange={read}/></label></Panel></div>{message&&<div className={message.includes('success')?'success-box':'error-box'}>{message}</div>}{preview&&<Panel title="Backup Preview"><div className="counts">{['cars','categories','releases','rarity','prices','wishlist','settings'].map(k=><div key={k}><strong>{preview[k].length}</strong><span>{k}</span></div>)}</div><p>Created {new Date(preview.createdAt).toLocaleString()}</p><div className="form-actions"><button className="btn ghost" disabled={busy} onClick={()=>restore('merge')}>Merge records</button><button className="btn danger" disabled={busy} onClick={()=>{if(confirm('Full replacement deletes existing data. Continue?'))restore('replace')}}>Replace all data</button></div></Panel>}</div>
}

function Settings(){
 const {data,error,loading,reload}=useData('/settings');const [budget,setBudget]=useState(500);const [saved,setSaved]=useState('');
 useEffect(()=>{if(data?.monthlyBudget)setBudget(data.monthlyBudget)},[data]);
 const save=async e=>{e.preventDefault();await api.put('/settings',{monthlyBudget:Number(budget)});setSaved('Budget saved');reload();};
 return <div className="content"><PageHeader title="Settings" sub="Garage preferences and monthly budget"/><ErrorBox error={error}/>{loading?<Loading/>:<form className="panel form" onSubmit={save}><h3>Monthly Collecting Budget</h3><p>Purchases are never blocked when the budget is exceeded.</p><label>Monthly budget (INR)<input type="number" min="0" value={budget} onChange={e=>setBudget(e.target.value)}/></label><button className="btn primary">Save budget</button>{saved&&<div className="success-box"><CheckCircle/> {saved}</div>}</form>}</div>
}

export default App;
