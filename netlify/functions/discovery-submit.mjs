import {submit} from "../lib/discovery-service.mjs";
import {openDiscoveryStore} from "../lib/discovery-store.mjs";
export const config={path:"/api/discovery/submit",rateLimit:{action:"rate_limit",aggregateBy:["ip"],windowSize:60,windowLimit:10}};
export default request=>submit(request,name=>Netlify.env.get(name),openDiscoveryStore);
