"""Probe hair bounding boxes per style to fix camera framing (phase 14)."""
import json
from playwright.sync_api import sync_playwright

STYLES = ['long_straight', 'bob', 'short_crop', 'curly_afro', 'ponytail', 'pixie']

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 700, 'height': 680})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/__hair_probe__', lambda route: route.fulfill(status=200, content_type='text/html', body='<!DOCTYPE html><meta charset="UTF-8"><title>probe</title>'))
    page.goto('http://localhost:3000/__hair_probe__', timeout=45000)
    page.evaluate("""async () => {
      const [THREE, { ModularCharacterAssembly }, { DEFAULT_CHARACTER_CONFIG, HAIR_TEXTURE_CONTROLS }, { evaluateRigPose }, { getPoseCollisionSettings }] = await Promise.all([
        import('/node_modules/.vite/deps/three.js'),
        import('/src/engine/characterBuilder.ts'),
        import('/src/core/catalog.ts'),
        import('/src/engine/rigSystem.ts'),
        import('/src/engine/anatomy/poseCollision.ts')
      ]);
      const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
      config.seed = 'PF-PHASE14-TEX';
      config.artStyle = 'highpoly';
      config.shader.activeShader = 'standard';
      config.shader.outlineEnabled = false;
      config.rig.animation = 'none'; config.rig.pose = 'apose'; config.rig.isPlaying = false;
      config.rig.showBaseMesh = false;
      config.face.facialHair = 'none';
      config.accessories.headwear = 'none'; config.accessories.neckwear = 'none';
      config.accessories.back = 'none'; config.accessories.eyewear = 'none';
      config.accessories.earrings = 'none';
      config.hair.bangs = 'straight';
      const assembly = new ModularCharacterAssembly(config);

      window.probe = (style) => {
        config.hair.style = style;
        config.hair.texture = 'straight';
        config.hair.waveAmount = HAIR_TEXTURE_CONTROLS.straight.waveAmount;
        config.hair.curlAmount = HAIR_TEXTURE_CONTROLS.straight.curlAmount;
        assembly.syncConfig(config, false);
        const { rig, metrics } = assembly;
        evaluateRigPose(rig, metrics, 'apose', 'none', false, 0, 'upright', config.rig.customJoints, 0,
          { gripLeft: 0, collision: getPoseCollisionSettings(config, rig) });
        rig.root.updateMatrixWorld(true);
        const headPos = new THREE.Vector3();
        rig.head.getWorldPosition(headPos);
        const hair = rig.root.getObjectByName('Hair');
        const box = new THREE.Box3().setFromObject(hair);
        let tris = 0;
        hair.traverse((o) => { if (o.isMesh && o.geometry.index) tris += o.geometry.index.count / 3; });
        return {
          headRadius: metrics.headRadius,
          head: headPos.toArray(),
          min: box.min.toArray(),
          max: box.max.toArray(),
          tris,
        };
      };
    }""")
    results = {}
    for style in STYLES:
        results[style] = page.evaluate('(s) => window.probe(s)', style)
    print(json.dumps(results, indent=1))
    assert not errors, errors
    browser.close()
