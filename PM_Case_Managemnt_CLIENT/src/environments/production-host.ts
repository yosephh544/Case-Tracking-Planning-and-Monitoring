// The production server, used by both portal builds. The portal ports must match
// Cors:Origins in the API's appsettings.Production.json and the IIS site bindings.
const host = 'http://196.190.251.194';
const apiPort = 5163;
const publicPortalPort = 4210;

export const productionHost = {
  apiUrl: `${host}:${apiPort}/api`,
  assetsUrl: `${host}:${apiPort}/assets`,
  publicPortalUrl: `${host}:${publicPortalPort}/track`,
};
