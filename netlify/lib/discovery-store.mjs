// A deploy-specific store is intentionally used for the synthetic pilot only.
// Do not switch to a site-wide store until live data retention and release gates pass.
import {getDeployStore} from "@netlify/blobs";
export const openDiscoveryStore=()=>getDeployStore({name:"marin-discovery-synthetic-v1",consistency:"strong"});
