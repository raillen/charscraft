import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(__file__).resolve().parent

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':660,'height':660})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/__phase9__', lambda r: r.fulfill(status=200, content_type='text/html', body='<!DOCTYPE html><meta charset="UTF-8"><title>Ombro e torso</title>'))
    page.goto('http://localhost:3000/__phase9__', timeout=45000)
    page.evaluate("""async () => {
      const [THREE, { ModularCharacterAssembly }, { DEFAULT_CHARACTER_CONFIG }, { evaluateRigPose }, { getPoseCollisionSettings }] = await Promise.all([
        import('/node_modules/.vite/deps/three.js'),
        import('/src/engine/characterBuilder.ts'),
        import('/src/core/catalog.ts'),
        import('/src/engine/rigSystem.ts'),
        import('/src/engine/anatomy/poseCollision.ts')
      ]);
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(640, 640);
      renderer.setClearColor('#20262f');
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 60);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#fff6eb', '#66758d', 1.9));
      for (const [color, power, pos] of [['#fff3e0', 2.2, [2, 4, 3]], ['#a9c6ff', 1.8, [-3, 3, -3]]]) {
        const light = new THREE.DirectionalLight(color, power);
        light.position.set(...pos);
        scene.add(light);
      }
      const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
      config.shader.activeShader = 'standard';
      config.shader.outlineEnabled = false;
      config.rig.animation = 'none';
      config.rig.pose = 'apose';
      config.rig.isPlaying = false;
      config.hair.style = 'bald';
      config.accessories.earrings = 'none';
      config.accessories.headwear = 'none';
      config.accessories.neckwear = 'none';
      config.accessories.back = 'none';
      const assembly = new ModularCharacterAssembly(config);
      scene.add(assembly.rig.root);

      window.renderP9 = (spec) => {
        const [view, musculature, clothed, back] = spec;
        Object.assign(config.body, musculature
          ? { musculature: 1, bodyFat: 0.05, weight: 1.05 }
          : { musculature: 0.45, bodyFat: 0.3 });
        config.rig.showBaseMesh = !clothed;
        if (clothed) {
          config.hair.style = 'short_crop';
          config.top.style = 'tshirt';
          config.bottom.style = 'pants';
          config.footwear.style = 'sneakers';
        } else {
          config.hair.style = 'bald';
        }
        assembly.syncConfig(config, false);
        const { rig, metrics } = assembly;
        evaluateRigPose(rig, metrics, 'apose', 'none', false, 0, 'upright', config.rig.customJoints, 0,
          { gripLeft: 0, collision: getPoseCollisionSettings(config, rig) });
        rig.root.updateMatrixWorld(true);

        const target = new THREE.Vector3();
        if (view === 'corpo') {
          target.set(0, metrics.totalHeight * 0.58, 0);
          camera.position.copy(target).add(new THREE.Vector3(1.7, 0.2, 2.5));
        } else if (view === 'braco') {
          rig.upperArmL.getWorldPosition(target);
          camera.position.set(target.x + 0.36, target.y + 0.1, target.z + 0.2);
        } else {
          rig.shoulderL.getWorldPosition(target);
          target.y -= 0.04;
          camera.position.set(target.x + 0.60, target.y + 0.2, target.z + (back ? -0.55 : 0.55));
        }
        camera.lookAt(target);
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL().split(',')[1];
      };
    }""")

    specs = [
      ('ombro-frente', ['ombro', 0, False, False]),
      ('ombro-costas', ['ombro', 0, False, True]),
      ('ombro-musc', ['ombro', 1, False, False]),
      ('peito-musc', ['corpo', 1, False, False]),
      ('braco-musc', ['braco', 1, False, False]),
      ('vestido-tres', ['corpo', 0, True, False]),
    ]
    for stem, spec in specs:
        data = page.evaluate('(s) => window.renderP9(s)', spec)
        (out / (stem + '.png')).write_bytes(base64.b64decode(data))
        print(stem, flush=True)
    assert not errors, errors
    browser.close()
