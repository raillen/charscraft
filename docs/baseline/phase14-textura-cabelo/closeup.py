"""Close-ups da fibra/card por textura (evidência de refinamento), vista frente zoom."""
import base64
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

out = Path(__file__).resolve().parent / 'after'
out.mkdir(parents=True, exist_ok=True)
STYLES = ['bob', 'curly_afro', 'short_crop']
TEXTURES = ['straight', 'wavy', 'curly', 'coily']
LABEL = {'straight': 'liso', 'wavy': 'ondulado', 'curly': 'cacheado', 'coily': 'crespo'}

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 700, 'height': 680})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/__hair_close__', lambda route: route.fulfill(status=200, content_type='text/html', body='<!DOCTYPE html><meta charset="UTF-8"><title>close</title>'))
    page.goto('http://localhost:3000/__hair_close__', timeout=45000)
    page.evaluate("""async () => {
      const [THREE, { ModularCharacterAssembly }, { DEFAULT_CHARACTER_CONFIG, HAIR_TEXTURE_CONTROLS }, { evaluateRigPose }, { getPoseCollisionSettings }] = await Promise.all([
        import('/node_modules/.vite/deps/three.js'),
        import('/src/engine/characterBuilder.ts'),
        import('/src/core/catalog.ts'),
        import('/src/engine/rigSystem.ts'),
        import('/src/engine/anatomy/poseCollision.ts')
      ]);
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(480, 480);
      renderer.setClearColor('#222833');
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 40);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#fff6eb', '#66758d', 1.9));
      for (const [c, pw, pos] of [['#fff3e0', 2.4, [1.6, 2.4, 2.2]], ['#a9c6ff', 2.0, [-2.2, 1.6, -2.4]]]) {
        const l = new THREE.DirectionalLight(c, pw); l.position.set(...pos); scene.add(l);
      }
      const config = structuredClone(DEFAULT_CHARACTER_CONFIG);
      config.seed = 'PF-PHASE14-TEX';
      config.artStyle = 'highpoly';
      config.shader.activeShader = 'standard'; config.shader.outlineEnabled = false;
      config.rig.animation = 'none'; config.rig.pose = 'apose'; config.rig.isPlaying = false;
      config.rig.showBaseMesh = false;
      config.face.facialHair = 'none';
      config.accessories.headwear = 'none'; config.accessories.neckwear = 'none';
      config.accessories.back = 'none'; config.accessories.eyewear = 'none'; config.accessories.earrings = 'none';
      config.hair.bangs = 'straight';
      const assembly = new ModularCharacterAssembly(config);
      scene.add(assembly.rig.root);
      const CAM = { bob: { ty: 1.86, d: 0.62 }, curly_afro: { ty: 1.92, d: 0.85 }, short_crop: { ty: 1.86, d: 0.6 } };
      window.renderClose = (spec) => {
        const [style, texture] = spec;
        config.hair.style = style; config.hair.texture = texture;
        config.hair.waveAmount = HAIR_TEXTURE_CONTROLS[texture].waveAmount;
        config.hair.curlAmount = HAIR_TEXTURE_CONTROLS[texture].curlAmount;
        assembly.syncConfig(config, false);
        const { rig, metrics } = assembly;
        evaluateRigPose(rig, metrics, 'apose', 'none', false, 0, 'upright', config.rig.customJoints, 0, { gripLeft: 0, collision: getPoseCollisionSettings(config, rig) });
        rig.root.updateMatrixWorld(true);
        const cam = CAM[style];
        camera.position.set(0.18, cam.ty + 0.05, cam.d);
        camera.lookAt(new THREE.Vector3(0, cam.ty, 0));
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL().split(',')[1];
      };
    }""")
    for style in STYLES:
        for texture in TEXTURES:
            data = page.evaluate('(s) => window.renderClose(s)', [style, texture])
            (out / f'close-{style}-{texture}.png').write_bytes(base64.b64decode(data))
            print('close', style, texture, flush=True)
    assert not errors, errors
    browser.close()

# contact sheet of closes
CELL = 240; PAD = 6; HEAD = 24; LAB = 20
w = PAD + len(TEXTURES) * (CELL + PAD)
h = HEAD + len(STYLES) * (LAB + CELL + PAD) + PAD
sheet = Image.new('RGB', (w, h), '#14181f')
d = ImageDraw.Draw(sheet)
for j, t in enumerate(TEXTURES):
    d.text((PAD + j * (CELL + PAD) + 4, 6), LABEL[t], fill='#e8e2d8')
for i, s in enumerate(STYLES):
    y = HEAD + i * (LAB + CELL + PAD)
    d.text((PAD + 2, y + 4), s, fill='#9fb4cc')
    for j, t in enumerate(TEXTURES):
        img = Image.open(out / f'close-{s}-{t}.png').convert('RGB').resize((CELL, CELL), Image.LANCZOS)
        sheet.paste(img, (PAD + j * (CELL + PAD), y + LAB))
sheet.save(out / 'close-sheet.png')
print('close-sheet done')
