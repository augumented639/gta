/* NEON COAST — Zero-Build UMD Static Bundle (Three.js r128) */
(function () {
  if (typeof THREE === 'undefined') return;
  const mount = document.getElementById('canvas-mount');
  const hud = document.getElementById('hud-root');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x38bdf8);
  scene.fog = new THREE.FogExp2(0x38bdf8, 0.005);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 300);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  mount.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0x7dd3fc, 0xfde68a, 0.85));
  const sun = new THREE.DirectionalLight(0xfff1cc, 1.5);
  sun.position.set(50, 90, 40);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 300),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const car = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2, 0.6, 4.2),
    new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.3, metalness: 0.6 })
  );
  body.position.y = 0.6;
  car.add(body);
  scene.add(car);

  let state = 'title';
  let px = 0, pz = 18, heading = 0, speed = 0, money = 500;
  const keys = {};
  window.addEventListener('keydown', (e) => { keys[e.code] = true; });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  function renderHud() {
    if (state === 'title') {
      hud.innerHTML = '<div class="panel" style="max-width:380px"><h2>NEON COAST</h2><p style="margin:8px 0;font-size:14px">Sunny Florida-style open-world driving & contracts.</p><button class="btn" id="start-btn" data-start="true">Start Game</button></div><div style="font-family:monospace;font-size:12px">WASD Move/Drive · Space Drift · E Enter Car · M Map · Esc Pause</div>';
      document.getElementById('start-btn').onclick = () => {
        state = 'playing';
        document.body.dataset.state = 'playing';
        renderHud();
      };
    } else {
      hud.innerHTML = '<div style="display:flex;justify-content:space-between"><div class="panel">NEON COAST · Starlight Plaza</div><div class="panel">CASH: $' + money + ' · SPEED: <span id="spd">0</span> MPH</div></div>';
    }
  }
  renderHud();

  let last = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (state === 'playing') {
      if (keys['KeyW'] || keys['ArrowUp']) speed = Math.min(35, speed + 22 * dt);
      else if (keys['KeyS'] || keys['ArrowDown']) speed = Math.max(-12, speed - 24 * dt);
      else speed *= 0.96;
      if (keys['KeyA'] || keys['ArrowLeft']) heading += 2.4 * dt;
      if (keys['KeyD'] || keys['ArrowRight']) heading -= 2.4 * dt;
      px += -Math.sin(heading) * speed * dt;
      pz += -Math.cos(heading) * speed * dt;
      car.position.set(px, 0, pz);
      car.rotation.y = heading;
      const spdEl = document.getElementById('spd');
      if (spdEl) spdEl.textContent = String(Math.round(Math.abs(speed) * 2.2));
    }
    camera.position.set(px + Math.sin(heading) * 9, 4.5, pz + Math.cos(heading) * 9);
    camera.lookAt(px, 1.2, pz);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);
})();
