export const WORLDS = [
  {
    name: 'Sky Isles',
    desc: 'Gentle drift',
    glyph: '☁',
    ui: 'linear-gradient(135deg,#3898db,#94d4c0)',
    sky: 0x83c9f2,
    fog: 0xb6def8,
    ground: 0x92c875,
    base: 0xa96545,
    accent: 0x53bc7a,
    light: 0xfff5dc,
    style: 'sky',
    speedFactor: 1,
    driftFactor: 1,
    oscillationFreq: 1.3
  },
  {
    name: 'Ember Dunes',
    desc: 'Sideways gusts',
    glyph: '◆',
    ui: 'linear-gradient(135deg,#c35531,#eab25e)',
    sky: 0x9c4235,
    fog: 0xf2bb87,
    ground: 0xe9a85e,
    base: 0xa34727,
    accent: 0xff7834,
    light: 0xffd69a,
    style: 'desert',
    speedFactor: 1.13,
    driftFactor: 3.2,
    oscillationFreq: 1.3
  },
  {
    name: 'Frost Realm',
    desc: 'Crystal glaciers',
    glyph: '❄',
    ui: 'linear-gradient(135deg,#476ca8,#a4dff5)',
    sky: 0x84b8d8,
    fog: 0xd9f4ff,
    ground: 0xd9faff,
    base: 0x648cbe,
    accent: 0x6cf0ff,
    light: 0xd1eeff,
    style: 'ice',
    speedFactor: 1,
    driftFactor: 1,
    oscillationFreq: 1.3
  },
  {
    name: 'Neon District',
    desc: 'Zigzag targets',
    glyph: '▥',
    ui: 'linear-gradient(135deg,#362064,#b042bd)',
    sky: 0x140d2c,
    fog: 0x241942,
    ground: 0x232e52,
    base: 0x12182e,
    accent: 0xf948e9,
    light: 0x9cbaff,
    style: 'neon',
    speedFactor: 1,
    driftFactor: 2.6,
    oscillationFreq: 4.2
  },
  {
    name: 'Orbit Zero',
    desc: 'Low gravity',
    glyph: '✧',
    ui: 'linear-gradient(135deg,#121c42,#5265ac)',
    sky: 0x060b21,
    fog: 0x161c37,
    ground: 0x777da4,
    base: 0x414b72,
    accent: 0x8ab7ff,
    light: 0xc2d7ff,
    style: 'space',
    speedFactor: 0.7,
    driftFactor: 1,
    oscillationFreq: 1.3
  }
];

const rand = (min, max) => min + Math.random() * (max - min);

/**
 * Creates a flat-shaded Lambert material matching RiftRun's visual style.
 */
export function createFlatMaterial(color, emissiveIntensity = 0) {
  return new THREE.MeshLambertMaterial({
    color,
    flatShading: true,
    emissive: color,
    emissiveIntensity
  });
}

function addMesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

/**
 * Disposes all unique geometries and materials inside a Three.js group.
 */
export function disposeGroup(group) {
  const geometries = new Set();
  const materials = new Set();

  group.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
    if (obj.material) {
      for (const material of [].concat(obj.material)) {
        materials.add(material);
      }
    }
  });

  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  group.clear();
}

export function getWorldSpeedFactor(worldIndex) {
  return (WORLDS[worldIndex] || WORLDS[0]).speedFactor;
}

export function getWorldDriftFactor(worldIndex) {
  return (WORLDS[worldIndex] || WORLDS[0]).driftFactor;
}

export function getWorldOscillationFreq(worldIndex) {
  return (WORLDS[worldIndex] || WORLDS[0]).oscillationFreq;
}

/**
 * Builds and animates the 5 selectable 3D island/planet environments.
 */
export function createWorldRenderer({ scene, sun, scenery }) {
  const decor = [];

  function buildWorld(worldIndex) {
    disposeGroup(scenery);
    decor.length = 0;

    const world = WORLDS[worldIndex] || WORLDS[0];
    scene.background = new THREE.Color(world.sky);
    scene.fog = new THREE.Fog(world.fog, 19, 47);
    sun.color.setHex(world.light);

    const land = new THREE.Group();
    land.position.set(0, -4.15, -8);
    land.rotation.x = 0.32;
    scenery.add(land);

    const materialCache = new Map();
    const getWorldMaterial = (color, emissiveIntensity = 0) => {
      const key = `${color}-${emissiveIntensity}`;
      let mat = materialCache.get(key);
      if (!mat) {
        mat = createFlatMaterial(color, emissiveIntensity);
        materialCache.set(key, mat);
      }
      return mat;
    };

    addMesh(land, new THREE.CylinderGeometry(6, 3.5, 2.5, 7), getWorldMaterial(world.base), 0, -1.2, 0);
    addMesh(land, new THREE.CylinderGeometry(6.12, 6, 0.36, 7), getWorldMaterial(world.ground), 0, 0.15, 0);

    const rock = getWorldMaterial(world.base);
    const accent = getWorldMaterial(world.accent, world.style === 'neon' ? 0.35 : 0);

    for (let i = 0; i < 7; i++) {
      const angle = (i * 2 * Math.PI) / 7;
      const x = Math.cos(angle) * 4.4;
      const z = Math.sin(angle) * 3;

      if (world.style === 'sky') {
        addMesh(land, new THREE.CylinderGeometry(0.11, 0.22, 1.5, 6), getWorldMaterial(0x77543b), x, 0.95, z);
        addMesh(land, new THREE.IcosahedronGeometry(0.9, 0), accent, x, 2, z);
        addMesh(land, new THREE.IcosahedronGeometry(0.65, 0), getWorldMaterial(0xa1d85a), x + 0.5, 1.8, z);
      } else if (world.style === 'desert') {
        addMesh(land, new THREE.CylinderGeometry(0.4, 1.3, rand(1.2, 2.6), 5), rock, x, 1, z);
        addMesh(land, new THREE.CylinderGeometry(0.23, 0.23, 1.4, 6), getWorldMaterial(0x63855a), x + 0.65, 0.95, z);
      } else if (world.style === 'ice') {
        const spire = addMesh(land, new THREE.ConeGeometry(0.65, rand(2, 3.5), 5), accent, x, 1.3, z);
        spire.rotation.z = rand(-0.22, 0.22);
        addMesh(land, new THREE.DodecahedronGeometry(0.5), getWorldMaterial(0xe9fcff), x + 0.6, 0.5, z);
      } else if (world.style === 'neon') {
        const height = rand(1.2, 3.5);
        addMesh(land, new THREE.BoxGeometry(0.9, height, 1), getWorldMaterial(0x283653), x, height / 2 + 0.3, z);
        for (let j = 0; j < Math.floor(height / 0.35); j++) {
          addMesh(land, new THREE.BoxGeometry(0.75, 0.07, 1.02), accent, x, 0.5 + j * 0.35, z);
        }
      } else if (world.style === 'space') {
        addMesh(land, new THREE.DodecahedronGeometry(rand(0.4, 1.1), 0), rock, x, 0.65, z);
        addMesh(land, new THREE.CylinderGeometry(0.1, 0.2, 1.4, 5), accent, x + 0.4, 1, z);
      }
    }

    if (world.style === 'sky' || world.style === 'desert' || world.style === 'ice') {
      const cloudColor = world.style === 'desert' ? 0xf7c8a3 : 0xffffff;
      const cloudMat = new THREE.MeshBasicMaterial({ color: cloudColor, transparent: true, opacity: 0.55 });
      for (let i = 0; i < 5; i++) {
        const cloud = new THREE.Group();
        cloud.position.set(rand(-14, 14), rand(-2, 7), rand(-18, -11));
        for (let j = 0; j < 3; j++) {
          const puff = addMesh(
            cloud,
            new THREE.SphereGeometry(rand(0.65, 1.25), 8, 6),
            cloudMat,
            j * 0.85,
            rand(-0.22, 0.22),
            0
          );
          puff.scale.set(1.3, 0.64, 0.8);
        }
        scenery.add(cloud);
        decor.push({ object: cloud, speed: rand(0.1, 0.3) });
      }
    } else {
      const positions = [];
      for (let i = 0; i < 220; i++) {
        positions.push(rand(-25, 25), rand(-12, 13), rand(-35, -19));
      }
      const starsGeo = new THREE.BufferGeometry();
      starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      scenery.add(
        new THREE.Points(
          starsGeo,
          new THREE.PointsMaterial({ color: 0xd7e8ff, size: 0.065, sizeAttenuation: false })
        )
      );

      if (world.style === 'space') {
        addMesh(scenery, new THREE.SphereGeometry(2.6, 20, 16), getWorldMaterial(0x7185dc), 5, 3, -20);
        const ring = addMesh(scenery, new THREE.TorusGeometry(3.3, 0.1, 6, 56), getWorldMaterial(0xcad7ff), 5, 3, -20);
        ring.rotation.x = 1.1;
        ring.rotation.z = 0.25;
      }
    }

    decor.push({ object: land, bob: true, base: -4.15 });
  }

  function updateDecor(time, dt) {
    for (const item of decor) {
      if (item.bob) {
        item.object.position.y = item.base + Math.sin(time * 0.9) * 0.16;
        item.object.rotation.y = Math.sin(time * 0.2) * 0.11;
      } else {
        item.object.position.x += dt * item.speed;
        if (item.object.position.x > 16) {
          item.object.position.x = -16;
        }
      }
    }
  }

  function dispose() {
    disposeGroup(scenery);
    decor.length = 0;
  }

  return { buildWorld, updateDecor, dispose };
}
