import {inbox} from "../lib/discovery-service.mjs";
import {openDiscoveryStore} from "../lib/discovery-store.mjs";
export const config={path:"/api/discovery/inbox"};
export default request=>inbox(request,name=>Netlify.env.get(name),openDiscoveryStore);
