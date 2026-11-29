import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(__file__).resolve().parent
out.mkdir(parents=True, exist_ok=True)

views = ['corpo-frente', 'corpo-costas', 'maos-frente', 'mao-esq-dorso', 'mao-dir-dorso', 'palma-esq', 'preensao']

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':700,'height':700})
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/__hands_review__', lambda r: r.fulfill(status=200, content_type='text/html', body='<!DOCTYPE html><meta charset="UTF-8"><title>Mãos</title>'))
    page.goto('http://localhost:3000/__hands_review__', timeout=45000)
    page.evaluate("""async () => {
      const [THREE, { ModularCharacterAssembly }, { DEFAULT_CHARACTER_CONFIG }, { evaluateRigPose }, { getPoseCollisionSettings }] = await Promise.all([
        import('/node_modules/.vite/deps/three.js'),
        import('/src/engine/characterBuilder.ts'),
        import('/src/core/catalog.ts'),
        import('/src/engine/rigSystem.ts'),
        import('/src/engine/anatomy/poseCollision.ts')
      ]);
      const renderer = new THREE.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });
      renderer.setSize(660, 660);
      renderer.setClearColor('#20262f');
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const camera = new THREE.PerspectiveCamera(32, 1, 0.001, 60);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#fff6eb','#66758d',1.85));
      for (const [color,power,pos] of [['#fff3e0',2.3,[2,4,3]],['#a9c6ff',1.9,[-3,3,-3]]]) {
        const light = new THREE.DirectionalLight(color,power); light.position.set(...pos); scene.add(light);
      }
      const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
      config.shader.activeShader='standard';
      config.shader.outlineEnabled=false;
      config.rig.animation='none'; config.rig.pose='apose'; config.rig.isPlaying=false;
      config.rig.showBaseMesh=true;
      config.hair.style='bald';
      config.accessories.earrings='none';
      const assembly = new ModularCharacterAssembly(config);
      scene.add(assembly.rig.root);
      window.renderHands = (view) => {
        config.rig.gripLeft = view === 'preensao' ? 0.86 : 0;
        config.rig.gripRight = view === 'preensao' ? 0.86 : 0;
        assembly.syncConfig(config, false);
        const { rig, metrics } = assembly;
        evaluateRigPose(rig, metrics, 'apose', 'none', false, 0, 'upright', config.rig.customJoints, 0,
          { gripLeft: config.rig.gripLeft, gripRight: config.rig.gripRight, collision: getPoseCollisionSettings(config, rig) });
        rig.root.updateMatrixWorld(true);
        const target = new THREE.Vector3();
        if (view === 'corpo-frente') {
          target.set(0, metrics.totalHeight * 0.52, 0);
          camera.position.set(0, target.y, 3.1);
        } else if (view === 'corpo-costas') {
          target.set(0, metrics.totalHeight * 0.52, 0);
          camera.position.set(0, target.y, -3.1);
        } else if (view === 'preensao') {
          rig.handL.getWorldPosition(target);
          target.y -= 0.03; target.x += 0.01;
          camera.position.set(target.x + 0.10, target.y + 0.05, target.z + 0.30);
        } else if (view === 'maos-frente') {
          const a = new THREE.Vector3(); const b = new THREE.Vector3();
          rig.handL.getWorldPosition(a); rig.handR.getWorldPosition(b);
          target.copy(a).add(b).multiplyScalar(0.5);
          target.y -= 0.02;
          camera.position.set(0, target.y + 0.05, target.z + 1.95);
        } else {
          const hand = view === 'mao-dir-dorso' ? rig.handR : rig.handL;
          hand.getWorldPosition(target);
          target.y -= 0.035;
          const side = view === 'mao-dir-dorso' ? -1 : 1;
          if (view === 'palma-esq') {
            camera.position.set(target.x - side * 0.16, target.y + 0.02, target.z + 0.30);
          } else {
            camera.position.set(target.x + side * 0.30, target.y + 0.03, target.z - 0.20);
          }
        }
        camera.lookAt(target);
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL().split(',')[1];
      };
    }""")
    for view in views:
        data = page.evaluate('(v) => window.renderHands(v)', view)
        (out / (view + '.png')).write_bytes(base64.b64decode(data))
        print(view, flush=True)
    assert not errors, errors
    browser.close()
