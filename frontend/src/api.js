const API = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');
async function request(path, options={}) {
  const res=await fetch(API+path,{headers:{'Content-Type':'application/json'},...options});
  const body=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(body?.error?.message||`Request failed (${res.status})`);
  return body.data;
}
export const api={
  get:(p)=>request(p),
  post:(p,b)=>request(p,{method:'POST',body:JSON.stringify(b)}),
  put:(p,b)=>request(p,{method:'PUT',body:JSON.stringify(b)}),
  del:(p)=>request(p,{method:'DELETE'})
};
