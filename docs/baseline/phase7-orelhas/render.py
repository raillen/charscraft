import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(__file__).resolve().parent
out.mkdir(parents=True, exist_ok=True)

specs = [
  # stem, earrings, earSize, earForward, earTilt, earStyle, hair, camera
  ('hoops-detalhe',   'hoops', 0.96, 0.0,  0,  'normal',  'bald',          'back'),
  ('hoops-forward1',  'hoops', 0.96, 1.0,  0,  'normal',  'bald',          'back'),
  ('hoops-tilt15',    'hoops', 0.96, 0.0, 15,  'normal',  'bald',          'back'),
  ('drops-cabelo',    'drops', 0.96, 0.0,  0,  'normal',  'long_straight', 'back'),
  ('studs-frente',    'studs', 0.96, 0.0,  0,  'normal',  'bald',          'front'),
  ('pointed-large',   'hoops', 1.35, 0.4, -8,  'pointed', 'bald',          'back'),
  ('rosto-3-4',       'hoops', 0.96, 0.0,  0,  'normal',  'bob',           'face'),
]

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':700,'height':680})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/__earrings_review__', lambda route: route.fulfill(status=200, content_type='text/html', body='<!DOCTYPE html><meta charset="UTF-8"><title>Orelhas e brincos</title>'))
    page.goto('http://localhost:3000/__earrings_review__', timeout=45000)
    page.evaluate("""async () => {
      const [THREE, { ModularCharacterAssembly }, { DEFAULT_CHARACTER_CONFIG }, { evaluateRigPose }, { getPoseCollisionSettings }] = await Promise.all([
        import('/node_modules/.vite/deps/three.js'),
        import('/src/engine/characterBuilder.ts'),
        import('/src/core/catalog.ts'),
        import('/src/engine/rigSystem.ts'),
        import('/src/engine/anatomy/poseCollision.ts')
      ]);
      const renderer = new THREE.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });
      renderer.setSize(640, 640);
      renderer.setClearColor('#222833');
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 40);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#fff6eb','#66758d',1.9));
      for (const [color,power,pos] of [['#fff3e0',2.4,[1.6,2.4,2.2]],['#a9c6ff',2.0,[-2.2,1.6,-2.4]]]) {
        const light = new THREE.DirectionalLight(color,power); light.position.set(...pos); scene.add(light);
      }
      const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
      config.shader.activeShader = 'standard';
      config.shader.outlineEnabled = false;
      config.rig.animation = 'none'; config.rig.pose = 'apose'; config.rig.isPlaying = false;
      config.rig.showBaseMesh = false;
      config.face.facialHair = 'none';
      config.accessories.headwear = 'none'; config.accessories.neckwear = 'none';
      config.accessories.back = 'none'; config.accessories.eyewear = 'none';
      const assembly = new ModularCharacterAssembly(config);
      scene.add(assembly.rig.root);

      window.renderEar = (spec) => {
        const [earrings, earSize, earForward, earTilt, earStyle, hair, view] = spec;
        config.accessories.earrings = earrings;
        config.head.earSize = earSize;
        config.head.earForward = earForward;
        config.head.earTilt = earTilt;
        config.head.earStyle = earStyle;
        config.hair.style = hair;
        assembly.syncConfig(config, false);
        const { rig, metrics } = assembly;
        evaluateRigPose(rig, metrics, 'apose', 'none', false, 0, 'upright', config.rig.customJoints, 0,
          { gripLeft: 0, collision: getPoseCollisionSettings(config, rig) });
        rig.root.updateMatrixWorld(true);

        let ear = null;
        rig.root.traverse((o) => { if (o.name === 'Ear_L') ear = o; });
        const target = new THREE.Vector3();
        ear.getWorldPosition(target);
        if (view === 'face') {
          rig.head.getWorldPosition(target);
          target.y += metrics.headRadius * 0.35;
          camera.position.set(target.x + 0.52, target.y + 0.05, target.z + 0.62);
          camera.lookAt(target);
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL().split(',')[1];
        }
        target.z += 0.012; target.y -= 0.01;
        if (view === 'front') {
          camera.position.set(target.x + 0.30, target.y + 0.035, target.z + 0.30);
        } else {
          camera.position.set(target.x + 0.30, target.y + 0.05, target.z - 0.30);
        }
        camera.lookAt(target);
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL().split(',')[1];
      };
    }""")
    for spec in specs:
        data = page.evaluate('(spec) => window.renderEar(spec)', list(spec[1:]))
        (out / (spec[0] + '.png')).write_bytes(base64.b64decode(data))
        print(spec[0], flush=True)
    assert not errors, errors
    browser.close()
