// The library entry point: the pipeline as functions, for a host that is not the
// CLI. Nothing in here touches the filesystem, the DOM, three.js or process.argv
// — it takes typed arrays and numbers and returns typed arrays and numbers,
// which is what lets a Node tool and a browser page import the same copy.
//
// buildFromCloud() is the whole route in one call. The individual stages are
// exported too, because the interesting part of this pipeline is which stage you
// swap out, and a caller experimenting with that should not have to fork it.
//
// Reading files, writing GLBs and parsing flags stay with whichever host is
// doing them; splat2glb.mjs is the reference host.

export {
  buildFromCloud,
  cull,
  spacingOf,
  density,
  despeckle,
  silhouetteHull,
  surfaceNets,
  smooth,
  decimate,
  colorize,
  orient,
} from './build.js';

export { wrap, icosphere, subdivide } from './wrap.js';
