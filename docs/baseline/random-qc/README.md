# Random visual QC

Every movement/fit correction is checked twice:

1. **Automated batch:** `src/engine/randomizedMotion.test.ts` builds 48 deterministic random characters and validates finite geometry, normalized skin weights, torso rest-space bounds, garment coverage, skirt/cape collision and accessory presence.
2. **Visual batch:** `window.__POLYFORGE_TEST__.randomBatch(...)` generates several random characters in the browser. Each is loaded in an animation pose and captured; contact sheets are stored per correction.

## Batches in this revision

| Folder | Correction | Cases |
|---|---|---|
| `skirt-coverage/` | Remove covered thigh skin so it cannot flash through a moving skirt | 6 random characters, long skirt, run |
| `coat-pants/` | Filter legs below trouser hem and add coat hem motion/collision | 6 random characters, pants + open footwear, run |
| `accessory-fit/` | Curved cape shell, torso-skinned belt, lower fitted fedora | 6 random characters, fedora + cape + utility belt + long skirt, run |
| `geometry-mixed/` | Procedural hair grain, stronger hair/skirt/capa folds, smoother torso | 8 fully random characters, run |
| `hair-headband/` | Headband radius fitted to the cranial envelope | 6 random characters, headband, run |

## Reproduce a browser batch

```js
const rows = window.__POLYFORGE_TEST__.randomBatch({
  count: 6,
  seedPrefix: 'MY-QC',
  camera: 'threeQuarter',
  poseCase: 'run',
  bottomStyle: 'skirt_long',
  topStyle: 'tshirt',
  backStyle: 'cape',
  headwearStyle: 'fedora',
  beltStyle: 'utility',
});

for (const row of rows) {
  window.__POLYFORGE_TEST__.loadConfig(row.config, 'threeQuarter');
  window.__POLYFORGE_TEST__.setPoseCase('run');
  window.__POLYFORGE_TEST__.setAnimTime(0.28);
  // capture the viewport here
}
```

The suite in this revision has **87 tests** passing. The random batches are regression evidence, not a claim that every possible configuration is visually perfect.
