import { json } from "./data-service.js";
import { mailAtlas } from "./mail-map.js";

// No DOM or learner storage in this worker. Only the four public options,
// their labels and (after checking) the two highlighted IDs cross the boundary.
self.onmessage = async ({data: {id, request}}) => {
  try {
    if (!request) {
      await json("editorial/mail-atlas/layers.json");
      self.postMessage({id});
      return;
    }
    const result = await mailAtlas(request);
    self.postMessage({id, result});
  } catch {
    self.postMessage({id, error: true});
  }
};
