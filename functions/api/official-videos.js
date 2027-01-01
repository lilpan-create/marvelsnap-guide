import {cachedOfficialVideos} from '../../lib/official-videos.js';

export async function onRequestGet({request,env}) {
  // Only the canonical Pages site uses the operator's production quota/cache.
  const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
  if(new URL(request.url).hostname!=='snapguide-kr.pages.dev')
    return new Response(JSON.stringify({error:'unavailable'}),{status:503,headers});
  const result=await cachedOfficialVideos(env);
  return new Response(JSON.stringify(result??{error:'unavailable'}),{status:result?200:503,headers});
}
