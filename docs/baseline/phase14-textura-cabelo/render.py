"""Phase 14 — textura de cabelo: matriz 4 texturas x 6 estilos x 2 vistas.

Uso: python3 render.py before|after
Condições fixas (idênticas antes/depois):
  - seed 'PF-PHASE14-TEX', artStyle highpoly, shader 'standard', outline off
  - luzes: hemi('#fff6eb','#66758d',1.9) + dir('#fff3e0',2.4,[1.6,2.4,2.2])
           + dir('#a9c6ff',2.0,[-2.2,1.6,-2.4]); fundo '#222833'
  - renderer 560x560, antialias, preserveDrawingBuffer, SRGB, fov 30
  - câmera por estilo (tabela CAM), vistas frente e 3/4 (az 35 deg)
  - franja 'straight', sem headwear/eyewear/neckwear/back/earrings, apose estático
  - wave/curl = HAIR_TEXTURE_CONTROLS[texture] (como a UI aplica ao trocar textura)
"""
import base64
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

phase_dir = Path(__file__).resolve().parent
out = phase_dir / sys.argv[1]
out.mkdir(parents=True, exist_ok=True)

STYLES = ['long_straight', 'bob', 'short_crop', 'curly_afro', 'ponytail', 'pixie']
TEXTURES = ['straight', 'wavy', 'curly', 'coily']
VIEWS = ['frente', 'tres']

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 700, 'height': 680})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/__hair_review__', lambda route: route.fulfill(status=200, content_type='text/html', body='<!DOCTYPE html><meta charset="UTF-8"><title>Textura cabelo</title>'))
    page.goto('http://localhost:3000/__hair_review__', timeout=45000)
    page.evaluate("""async () => {
      const [THREE, { ModularCharacterAssembly }, { DEFAULT_CHARACTER_CONFIG, HAIR_TEXTURE_CONTROLS }, { evaluateRigPose }, { getPoseCollisionSettings }] = await Promise.all([
        import('/node_modules/.vite/deps/three.js'),
        import('/src/engine/characterBuilder.ts'),
        import('/src/core/catalog.ts'),
        import('/src/engine/rigSystem.ts'),
        import('/src/engine/anatomy/poseCollision.ts')
      ]);
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(560, 560);
      renderer.setClearColor('#222833');
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 40);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#fff6eb', '#66758d', 1.9));
      for (const [color, power, pos] of [['#fff3e0', 2.4, [1.6, 2.4, 2.2]], ['#a9c6ff', 2.0, [-2.2, 1.6, -2.4]]]) {
        const light = new THREE.DirectionalLight(color, power); light.position.set(...pos); scene.add(light);
      }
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
      scene.add(assembly.rig.root);

      // Câmera fixa por estilo (medida no baseline; idêntica antes/depois)
      const CAM = {
        long_straight: { ty: 1.72, d: 1.34 },
        bob:           { ty: 1.80, d: 1.00 },
        short_crop:    { ty: 1.80, d: 1.00 },
        curly_afro:    { ty: 1.85, d: 1.50 },
        ponytail:      { ty: 1.76, d: 1.20 },
        pixie:         { ty: 1.80, d: 1.00 },
      };

      window.renderHair = (spec) => {
        const [style, texture, view] = spec;
        config.hair.style = style;
        config.hair.texture = texture;
        config.hair.waveAmount = HAIR_TEXTURE_CONTROLS[texture].waveAmount;
        config.hair.curlAmount = HAIR_TEXTURE_CONTROLS[texture].curlAmount;
        assembly.syncConfig(config, false);
        const { rig, metrics } = assembly;
        evaluateRigPose(rig, metrics, 'apose', 'none', false, 0, 'upright', config.rig.customJoints, 0,
          { gripLeft: 0, collision: getPoseCollisionSettings(config, rig) });
        rig.root.updateMatrixWorld(true);

        const cam = CAM[style];
        const target = new THREE.Vector3(0, cam.ty, 0);
        if (view === 'frente') {
          camera.position.set(0, cam.ty + 0.02, cam.d);
        } else {
          const az = 35 * Math.PI / 180;
          camera.position.set(Math.sin(az) * cam.d, cam.ty + 0.06, Math.cos(az) * cam.d);
        }
        camera.lookAt(target);
        renderer.render(scene, camera);

        const hair = rig.root.getObjectByName('Hair');
        let tris = 0;
        hair.traverse((o) => { if (o.isMesh && o.geometry.index) tris += o.geometry.index.count / 3; });
        return { png: renderer.domElement.toDataURL().split(',')[1], tris };
      };
    }""")
    manifest = []
    for style in STYLES:
        for texture in TEXTURES:
            for view in VIEWS:
                stem = f'{style}-{texture}-{view}'
                res = page.evaluate('(spec) => window.renderHair(spec)', [style, texture, view])
                (out / (stem + '.png')).write_bytes(base64.b64decode(res['png']))
                manifest.append({'style': style, 'texture': texture, 'view': view, 'tris': res['tris'], 'file': stem + '.png'})
                print(stem, res['tris'], flush=True)
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=1))
    assert not errors, errors
    browser.close()
print('done:', out)
