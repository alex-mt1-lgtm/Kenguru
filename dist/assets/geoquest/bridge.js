'use strict';
window.connectGeoData = function (api) {
  window.geoRequest = api;
  parent.postMessage('geoquest-data-ready', location.origin);
};
