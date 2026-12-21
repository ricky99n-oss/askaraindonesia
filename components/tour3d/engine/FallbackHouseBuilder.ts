import * as THREE from 'three'
import type { Hotspot3D, Scene3D } from '@/lib/tour3d/types'

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx, width, height)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function makeConcreteTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#d8d5ce'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 6000; i++) {
        const x = Math.random() * w
        const y = Math.random() * h
        const v = 195 + Math.floor(Math.random() * 35)
        ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},0.18)`
        ctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 4)
      }
      ctx.strokeStyle = 'rgba(120,115,108,0.18)'
      ctx.lineWidth = 2
      ctx.strokeRect(2, 2, w - 4, h - 4)
      ctx.beginPath()
      ctx.moveTo(0, h / 2)
      ctx.lineTo(w, h / 2)
      ctx.stroke()
    },
    2,
    2
  )
}

function makeWoodTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0)
      grad.addColorStop(0, '#7c4d2b')
      grad.addColorStop(0.5, '#8f5932')
      grad.addColorStop(1, '#6f4324')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 120; i++) {
        const x = (i / 120) * w
        ctx.fillStyle =
          i % 2 === 0 ? 'rgba(42,22,10,0.16)' : 'rgba(180,122,74,0.1)'
        ctx.fillRect(x, 0, 3 + Math.random() * 4, h)
      }
    },
    1,
    1
  )
}

function makeGraniteTileTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#e7e4dc'
      ctx.fillRect(0, 0, w, h)
      const step = 128
      for (let x = 0; x < w; x += step) {
        for (let y = 0; y < h; y += step) {
          const tint = 226 + Math.floor(Math.random() * 14)
          ctx.fillStyle = `rgb(${tint},${tint - 3},${tint - 8})`
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4)
        }
      }
      ctx.strokeStyle = 'rgba(140,136,128,0.35)'
      ctx.lineWidth = 2
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
        ctx.stroke()
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }
    },
    5,
    5
  )
}

function makeGrassTexture() {
  return createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#4e6f3a'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 9000; i++) {
        const x = Math.random() * w
        const y = Math.random() * h
        const g = 92 + Math.floor(Math.random() * 48)
        ctx.fillStyle = `rgba(${Math.floor(g * 0.65)},${g},${Math.floor(g * 0.45)},0.35)`
        ctx.fillRect(x, y, 2, 5)
      }
    },
    10,
    10
  )
}

export interface BuiltFallbackScene {
  root: THREE.Group
  nightLights: THREE.Light[]
  emissiveMeshes: THREE.Mesh[]
}

export function buildFallbackHouseScene(): BuiltFallbackScene {
  const root = new THREE.Group()
  root.name = 'AskaraDemoHouse'

  const nightLights: THREE.Light[] = []
  const emissiveMeshes: THREE.Mesh[] = []

  const concreteTex = makeConcreteTexture()
  const woodTex = makeWoodTexture()
  const tileTex = makeGraniteTileTexture()
  const grassTex = makeGrassTexture()

  // PBR Materials
  const matPlasterWhite = new THREE.MeshStandardMaterial({
    color: 0xf4f2ec,
    roughness: 0.78,
    metalness: 0.02,
  })
  const matConcrete = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.85,
    metalness: 0.05,
  })
  const matDarkConcrete = new THREE.MeshStandardMaterial({
    color: 0x3b3f46,
    roughness: 0.75,
    metalness: 0.1,
  })
  const matWood = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.55,
    metalness: 0.05,
  })
  const matTile = new THREE.MeshStandardMaterial({
    map: tileTex,
    roughness: 0.25,
    metalness: 0.08,
  })
  const matSteel = new THREE.MeshStandardMaterial({
    color: 0x262930,
    roughness: 0.35,
    metalness: 0.82,
  })
  const matGalvalume = new THREE.MeshStandardMaterial({
    color: 0xb8c0cc,
    roughness: 0.28,
    metalness: 0.85,
  })
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0xaad4ec,
    roughness: 0.06,
    metalness: 0.05,
    transmission: 0.72,
    transparent: true,
    opacity: 0.58,
    ior: 1.5,
    reflectivity: 0.9,
  })
  const matWater = new THREE.MeshPhysicalMaterial({
    color: 0x1ca3c7,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.65,
    transparent: true,
    opacity: 0.84,
  })
  const matGrass = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.95,
    metalness: 0.0,
  })
  const matWarmLed = new THREE.MeshStandardMaterial({
    color: 0xfff1d0,
    emissive: 0xffc66d,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  })
  const matFabric = new THREE.MeshStandardMaterial({
    color: 0x646b75,
    roughness: 0.9,
    metalness: 0.0,
  })
  const matPipeBlue = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.35,
    metalness: 0.15,
  })
  const matPipeOrange = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.4,
    metalness: 0.15,
  })

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    name: string,
    castShadow = true,
    receiveShadow = true
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    mesh.position.set(x, y, z)
    mesh.name = name
    mesh.castShadow = castShadow
    mesh.receiveShadow = receiveShadow
    root.add(mesh)
    return mesh
  }

  // 1. Site Lawn & Roadway
  addBox(46, 0.2, 46, 0, -0.1, 0, matGrass, 'Floor_Lawn', false, true)
  addBox(16, 0.14, 15, 0, 0.07, 0.5, matDarkConcrete, 'Floor_Plinth', true, true)
  // Entry driveway / walkway stepping stones
  for (let i = 0; i < 6; i++) {
    addBox(2.2, 0.08, 0.9, -2.5, 0.04, 8.6 + i * 1.35, matConcrete, `Floor_Step_${i}`, false, true)
  }

  // 2. Swimming Pool & Wooden Deck (Front-Right)
  addBox(5.2, 0.18, 4.4, 4.8, 0.12, 6.2, matWood, 'Floor_PoolDeck', true, true)
  addBox(4.4, 0.1, 3.4, 4.8, 0.19, 6.2, matWater, 'Water_Pool', false, true)
  const poolGlow = new THREE.PointLight(0x38bdf8, 2.2, 8)
  poolGlow.position.set(4.8, 0.6, 6.2)
  root.add(poolGlow)
  nightLights.push(poolGlow)

  // 3. Ground Floor Slab (Granite 60x60)
  addBox(12.4, 0.22, 10.4, 0, 0.22, -0.4, matTile, 'Floor_GroundGranite', true, true)

  // 4. Structural Reinforced Concrete Columns K1 (30x30 cm)
  const colPositions: Array<[number, number]> = [
    [-5.8, 4.4],
    [-1.8, 4.4],
    [2.2, 4.4],
    [5.8, 4.4],
    [-5.8, -0.4],
    [5.8, -0.4],
    [-5.8, -5.2],
    [-1.8, -5.2],
    [2.2, -5.2],
    [5.8, -5.2],
  ]
  colPositions.forEach(([cx, cz], idx) => {
    addBox(0.32, 6.8, 0.32, cx, 3.62, cz, matConcrete, `Column_K1_${idx + 1}`)
  })

  // 5. Ground Floor Exterior & Partition Walls (open front living room for walkthrough!)
  addBox(12.0, 3.3, 0.2, 0, 1.98, -5.2, matPlasterWhite, 'Wall_Back_GF')
  addBox(0.2, 3.3, 9.8, -5.8, 1.98, -0.4, matPlasterWhite, 'Wall_Left_GF')
  addBox(0.2, 3.3, 9.8, 5.8, 1.98, -0.4, matPlasterWhite, 'Wall_Right_GF')
  // Front partial feature wall with glass opening
  addBox(4.0, 3.3, 0.22, -3.8, 1.98, 4.4, matConcrete, 'Wall_FrontFeature_GF')
  // Sliding glass doors framing (right side of front facade, openable gap in center)
  addBox(3.4, 2.9, 0.06, 4.0, 1.78, 4.4, matGlass, 'Glass_SlidingDoor', false, false)
  addBox(3.5, 0.08, 0.14, 4.0, 3.24, 4.4, matSteel, 'Frame_Top')
  addBox(0.08, 2.95, 0.14, 2.3, 1.78, 4.4, matSteel, 'Frame_Left')
  addBox(0.08, 2.95, 0.14, 5.7, 1.78, 4.4, matSteel, 'Frame_Right')

  // 6. Structural Main Beam B1 (25x45 cm) & 2nd Floor Slab + Cantilever Balcony
  addBox(12.2, 0.45, 0.28, 0, 3.6, 4.4, matConcrete, 'Beam_B1_Front')
  addBox(12.2, 0.45, 0.28, 0, 3.6, -5.2, matConcrete, 'Beam_B1_Back')
  addBox(12.6, 0.26, 11.8, 0, 3.76, 0.1, matConcrete, 'Floor_SecondSlab')
  // Glass Balcony Railing
  addBox(12.2, 1.0, 0.06, 0, 4.38, 5.85, matGlass, 'Railing_Glass', false, false)
  addBox(12.2, 0.06, 0.08, 0, 4.9, 5.85, matSteel, 'Railing_Handrail')

  // 7. Second Floor Volume + Architectural Wood Louver Facade (Kisi-kisi Kayu)
  addBox(11.8, 3.1, 0.2, 0, 5.45, -5.2, matPlasterWhite, 'Wall_Back_2F')
  addBox(0.2, 3.1, 9.4, -5.8, 5.45, -0.5, matPlasterWhite, 'Wall_Left_2F')
  addBox(0.2, 3.1, 9.4, 5.8, 5.45, -0.5, matPlasterWhite, 'Wall_Right_2F')
  addBox(4.8, 3.1, 0.2, -3.4, 5.45, 4.1, matPlasterWhite, 'Wall_FrontLeft_2F')
  // Large Panoramic Window 2F
  addBox(6.4, 2.7, 0.06, 2.4, 5.35, 4.1, matGlass, 'Glass_2F_Panoramic', false, false)
  addBox(6.6, 0.1, 0.16, 2.4, 6.72, 4.1, matSteel, 'Frame_2F_Top')
  addBox(6.6, 0.1, 0.16, 2.4, 3.98, 4.1, matSteel, 'Frame_2F_Bottom')

  // Timber Louver Slats (Secondary Skin Facade)
  for (let i = 0; i < 16; i++) {
    addBox(0.08, 3.15, 0.26, -5.5 + i * 0.28, 5.45, 4.45, matWood, `Facade_WoodLouver_${i}`)
  }

  // 8. Roof Slab + Exposed Lightweight Steel Truss (Rangka Atap Baja Ringan) Cutaway
  addBox(13.6, 0.24, 12.6, 0, 7.12, 0.2, matDarkConcrete, 'Roof_CanopySlab')
  // Pitched steel truss frames above canopy so Civil Engineering students can inspect roof framing
  for (let z = -4.2; z <= 3.8; z += 2.0) {
    // Bottom chord
    addBox(10.8, 0.08, 0.08, 0, 7.35, z, matGalvalume, `Truss_Bottom_${z}`)
    // Left rafter
    const leftRafter = addBox(5.8, 0.09, 0.08, -2.75, 8.2, z, matGalvalume, `Truss_LeftRafter_${z}`)
    leftRafter.rotation.z = 0.295
    // Right rafter
    const rightRafter = addBox(5.8, 0.09, 0.08, 2.75, 8.2, z, matGalvalume, `Truss_RightRafter_${z}`)
    rightRafter.rotation.z = -0.295
    // King post & diagonals
    addBox(0.08, 1.65, 0.08, 0, 8.2, z, matGalvalume, `Truss_KingPost_${z}`)
    const webL = addBox(2.2, 0.06, 0.06, -1.5, 7.85, z, matGalvalume, `Truss_WebL_${z}`)
    webL.rotation.z = -0.52
    const webR = addBox(2.2, 0.06, 0.06, 1.5, 7.85, z, matGalvalume, `Truss_WebR_${z}`)
    webR.rotation.z = 0.52
  }
  // Half roof cover (leaving half exposed as educational architectural cutaway)
  const roofLeft = addBox(6.4, 0.06, 10.6, -2.95, 8.38, -0.2, matDarkConcrete, 'Roof_MetalSheetLeft')
  roofLeft.rotation.z = 0.295

  // 9. Interior Furniture & Architectural Details (Ground Floor)
  // Living Room Sofa & Coffee Table
  addBox(3.2, 0.52, 1.1, -1.8, 0.58, 0.8, matFabric, 'Interior_SofaBase')
  addBox(3.2, 0.72, 0.26, -1.8, 0.92, 0.35, matFabric, 'Interior_SofaBack')
  addBox(1.5, 0.36, 0.85, -1.8, 0.5, 2.25, matWood, 'Interior_CoffeeTable')
  // Kitchen Island (Right-Back)
  addBox(3.0, 0.92, 1.15, 2.8, 0.78, -2.6, matPlasterWhite, 'Interior_KitchenIsland')
  addBox(3.15, 0.08, 1.25, 2.8, 1.28, -2.6, matDarkConcrete, 'Interior_CounterTop')
  // Floating Timber Staircase
  for (let step = 0; step < 12; step++) {
    addBox(
      1.3,
      0.08,
      0.32,
      -4.8,
      0.55 + step * 0.27,
      -0.8 - step * 0.32,
      matWood,
      `Stair_Step_${step}`
    )
  }

  // 10. Exposed MEP Utility Shaft & Electrical MDP Panel (Back-Right Wall)
  addBox(0.75, 1.1, 0.22, 5.58, 1.75, -3.4, matSteel, 'MEP_PanelMDP')
  const mdpStatus = addBox(0.06, 0.06, 0.06, 5.44, 2.1, -3.25, matWarmLed, 'MEP_Indicator', false, false)
  emissiveMeshes.push(mdpStatus)
  // Color-coded vertical plumbing/conduit risers
  const pipeClean = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 6.4, 16), matPipeBlue)
  pipeClean.position.set(5.48, 3.5, -4.4)
  pipeClean.name = 'MEP_CleanWaterRiser'
  pipeClean.castShadow = true
  root.add(pipeClean)

  const pipeWaste = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.4, 16), matPipeOrange)
  pipeWaste.position.set(5.48, 3.5, -4.7)
  pipeWaste.name = 'MEP_WasteWaterRiser'
  pipeWaste.castShadow = true
  root.add(pipeWaste)

  // 11. Architectural Warm Lighting Strips (for realistic bloom & night mode)
  const ledStrip1 = addBox(11.6, 0.06, 0.08, 0, 3.58, 5.75, matWarmLed, 'Light_BalconyLed', false, false)
  const ledStrip2 = addBox(4.0, 0.06, 0.08, 0, 3.42, 0.8, matWarmLed, 'Light_LivingCove', false, false)
  const ledStrip3 = addBox(12.2, 0.06, 0.08, 0, 6.96, 6.0, matWarmLed, 'Light_RoofCanopyLed', false, false)
  emissiveMeshes.push(ledStrip1, ledStrip2, ledStrip3)

  const livingLight = new THREE.PointLight(0xffcf87, 3.5, 12, 1.6)
  livingLight.position.set(-1.2, 3.1, 1.2)
  root.add(livingLight)
  nightLights.push(livingLight)

  const kitchenLight = new THREE.PointLight(0xffe1b0, 3.0, 11, 1.6)
  kitchenLight.position.set(2.8, 3.1, -2.5)
  root.add(kitchenLight)
  nightLights.push(kitchenLight)

  const upperLight = new THREE.PointLight(0xffd292, 3.2, 12, 1.6)
  upperLight.position.set(1.5, 6.4, 1.5)
  root.add(upperLight)
  nightLights.push(upperLight)

  // 12. Minimalist Tropical Trees
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 })
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f5a2c, roughness: 0.85 })
  const treeCoords: Array<[number, number, number]> = [
    [-8.6, 0, 5.8],
    [9.2, 0, 2.2],
    [-8.8, 0, -4.5],
    [8.8, 0, -5.8],
  ]
  treeCoords.forEach(([tx, ty, tz], i) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.6, 10), trunkMat)
    trunk.position.set(tx, ty + 1.3, tz)
    trunk.castShadow = true
    trunk.name = `Landscape_TreeTrunk_${i}`
    root.add(trunk)

    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), foliageMat)
    canopy.position.set(tx, ty + 3.2, tz)
    canopy.castShadow = true
    canopy.receiveShadow = true
    canopy.name = `Landscape_TreeCanopy_${i}`
    root.add(canopy)
  })

  return { root, nightLights, emissiveMeshes }
}

export const FALLBACK_DEMO_SCENE: Scene3D = {
  id: 'demo-villa-askara-120',
  title: 'Rumah Minimalis Tropis 2 Lantai — Tipe 120 (Demo Edukasi PKL)',
  slug: 'demo-rumah-tropis-120',
  description:
    'Model arsitektur & struktur interaktif bawaan Askara Indonesia untuk pembelajaran PKL Teknik Sipil dan Arsitektur. Unggah file .glb kustom Anda di /3d-admin untuk menggantikan model demo ini.',
  model_url: '__FALLBACK_DEMO__',
  model_storage_path: null,
  file_size_mb: 0,
  hdri_url: null,
  hdri_storage_path: null,
  is_active: true,
  spawn_pos: { x: 0.5, y: 2.2, z: 13.5 },
  spawn_target: { x: 0, y: 2.6, z: 0 },
  lighting_config: {
    exposure: 1.05,
    sunIntensity: 2.6,
    ambientIntensity: 0.45,
    timeOfDay: 'day',
  },
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

export const FALLBACK_DEMO_HOTSPOTS: Hotspot3D[] = [
  {
    id: 'demo-hs-1',
    scene_id: FALLBACK_DEMO_SCENE.id,
    title: 'Kolom Struktur Beton Bertulang K1 (30x30 cm)',
    category: 'STRUKTUR',
    room_name: 'Fasad & Teras Depan',
    position: { x: -1.8, y: 1.9, z: 4.55 },
    camera_pos: { x: -0.4, y: 2.1, z: 8.2 },
    camera_target: { x: -1.8, y: 1.9, z: 4.4 },
    summary: 'Kolom utama pemikul beban aksial 2 lantai dengan mutu beton K-300.',
    content_html:
      '<p><strong>Kolom K1</strong> merupakan elemen struktur vertikal utama yang menyalurkan beban gravitasi dari pelat lantai 2, balok induk, dan atap menuju pondasi footplate.</p><p>Pada area pertemuan balok-kolom (<em>beam-column joint</em>), jarak sengkang dirapatkan menjadi 100 mm untuk memenuhi syarat daktilitas tahan gempa SNI 2847:2019.</p>',
    specs_json: [
      { label: 'Dimensi Penampang', value: '300 x 300 mm' },
      { label: 'Mutu Beton', value: 'K-300 (fc\' 25 MPa)' },
      { label: 'Tulangan Utama', value: '8 D16 mm (BJTS 420B)' },
      { label: 'Tulangan Sengkang', value: 'Ø10 - 100/150 mm' },
      { label: 'Selimut Beton', value: '40 mm' },
    ],
    media_urls: [],
    order_index: 1,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-hs-2',
    scene_id: FALLBACK_DEMO_SCENE.id,
    title: 'Fasad Secondary Skin Kisi-Kisi Kayu Ulin',
    category: 'ARSITEKTUR',
    room_name: 'Fasad Lantai 2',
    position: { x: -3.5, y: 5.5, z: 4.65 },
    camera_pos: { x: -5.5, y: 5.4, z: 10.2 },
    camera_target: { x: -3.5, y: 5.4, z: 4.4 },
    summary: 'Shading pasif tropis untuk mereduksi radiasi panas matahari barat.',
    content_html:
      '<p><strong>Secondary Skin</strong> berupa kisi-kisi vertikal kayu ulin/WPC berfungsi sebagai <em>sun shading</em> yang mengurangi perolehan panas (OTTV) pada kaca kamar utama lantai 2 tanpa menghalangi sirkulasi udara alami.</p><p>Jarak antar bilah 28 cm dirancang untuk menjaga privasi penghuni sekaligus menciptakan permainan bayangan dinamis sepanjang hari.</p>',
    specs_json: [
      { label: 'Material Bilah', value: 'Kayu Ulin / WPC Outdoor 80x260 mm' },
      { label: 'Jarak As ke As', value: '280 mm vertikal' },
      { label: 'Rangka Pengikat', value: 'Hollow Galvanis 40x40x2 mm' },
      { label: 'Finishing', value: 'Coating UV Water-Based Matte' },
    ],
    media_urls: [],
    order_index: 2,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-hs-3',
    scene_id: FALLBACK_DEMO_SCENE.id,
    title: 'Rangka Atap Baja Ringan (Cutaway Edukasi)',
    category: 'STRUKTUR',
    room_name: 'Atap',
    position: { x: 1.8, y: 8.1, z: 1.8 },
    camera_pos: { x: 7.5, y: 10.6, z: 8.5 },
    camera_target: { x: 0.5, y: 7.9, z: 0.5 },
    summary: 'Konstruksi kuda-kuda baja ringan profil Canal C75 dengan jarak 1,2–2,0 m.',
    content_html:
      '<p>Bagian atap ini sengaja ditampilkan secara <em>cutaway</em> agar peserta PKL dapat mengamati anatomi <strong>kuda-kuda baja ringan</strong>: batang tepi atas (<em>top chord</em>), batang tepi bawah (<em>bottom chord</em>), dan batang diagonal (<em>web</em>).</p><p>Sambungan menggunakan <em>self-drilling screw</em> anti-karat kelas 3 sesuai standar SNI 8399:2017.</p>',
    specs_json: [
      { label: 'Profil Utama', value: 'Canal C75.75 (AZ100, G550)' },
      { label: 'Kemiringan Atap', value: '17° (Pelana Tropis)' },
      { label: 'Pengikat', value: 'Self-Drilling Screw 12-14x20' },
      { label: 'Beban Penutup', value: 'Atap Metal Spandek Berpasir' },
    ],
    media_urls: [],
    order_index: 3,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-hs-4',
    scene_id: FALLBACK_DEMO_SCENE.id,
    title: 'Panel MDP & Shaft Riser Plumbing MEP',
    category: 'MEP',
    room_name: 'Area Servis & Dapur',
    position: { x: 5.4, y: 2.0, z: -3.6 },
    camera_pos: { x: 2.2, y: 2.1, z: -1.4 },
    camera_target: { x: 5.5, y: 1.9, z: -3.9 },
    summary: 'Distribusi listrik utama (MDP) dan pipa riser air bersih (biru) & air kotor (oranye).',
    content_html:
      '<p><strong>Shaft MEP</strong> menyatukan jalur instalasi vertikal agar memudahkan inspeksi dan perawatan berkala tanpa membongkar dinding struktur.</p><ul><li><strong>Pipa Biru:</strong> Jalur air bersih bertekanan PPR PN-16.</li><li><strong>Pipa Oranye:</strong> Jalur air kotor & limbah PVC AW Ø4 inci dengan kemiringan minimal 2%.</li><li><strong>Panel MDP:</strong> Dilengkapi MCB per zona, ELCB 30mA anti-kesetrum, dan grounding &lt; 2 Ohm.</li></ul>',
    specs_json: [
      { label: 'Daya Terpasang', value: '5.500 VA (1 Phase / 3 Phase Ready)' },
      { label: 'Proteksi Arus Bocor', value: 'RCCB / ELCB 30 mA' },
      { label: 'Pipa Air Bersih', value: 'PPR PN-16 Ø1 inci' },
      { label: 'Pipa Air Kotor', value: 'PVC Class AW Ø4 inci' },
    ],
    media_urls: [],
    order_index: 4,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-hs-5',
    scene_id: FALLBACK_DEMO_SCENE.id,
    title: 'Finishing Lantai Homogeneous Tile 60x60 cm',
    category: 'MATERIAL',
    room_name: 'Ruang Tamu',
    position: { x: -0.2, y: 0.4, z: 2.2 },
    camera_pos: { x: 2.2, y: 1.85, z: 5.4 },
    camera_target: { x: -0.6, y: 0.45, z: 1.8 },
    summary: 'Lantai granit tile matte dengan nat 2 mm menggunakan semen perekat mortar instan.',
    content_html:
      '<p>Pemasangan <strong>Homogeneous Tile 60x60 cm</strong> di atas screed beton setebal 3–5 cm menggunakan mortar perekat tipe C2TE untuk mencegah fenomena <em>popping</em> (keramik terangkat akibat muai-susut).</p><p>Finishing permukaan <em>satin matte</em> dipilih untuk memberikan refleksi cahaya PBR yang lembut namun tetap tidak licin.</p>',
    specs_json: [
      { label: 'Ukuran Modul', value: '600 x 600 x 9,5 mm' },
      { label: 'Lebar Nat', value: '2 mm (Epoxy/Flexible Grout)' },
      { label: 'Perekat', value: 'Mortar Instan Tile Adhesive C2TE' },
      { label: 'Water Absorption', value: '< 0,5% (Grade BIa)' },
    ],
    media_urls: [],
    order_index: 5,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-hs-6',
    scene_id: FALLBACK_DEMO_SCENE.id,
    title: 'Tata Ruang Open-Plan & Pencahayaan Cove LED',
    category: 'INTERIOR',
    room_name: 'Ruang Tamu',
    position: { x: -1.8, y: 1.2, z: 1.0 },
    camera_pos: { x: 1.8, y: 1.85, z: 4.0 },
    camera_target: { x: -1.8, y: 1.1, z: 0.8 },
    summary: 'Konsep open-plan menghubungkan ruang tamu, dapur, dan kolam renang.',
    content_html:
      '<p>Desain interior <strong>Open-Plan</strong> menghilangkan sekat masif antara ruang keluarga dan dapur guna memaksimalkan ventilasi silang (<em>cross ventilation</em>) dan pencahayaan alami di siang hari.</p><p>Pada malam hari (coba ubah <em>Time of Day</em> ke <strong>Malam</strong>), pencahayaan tidak langsung <em>Warm White 3000K</em> menciptakan suasana hangat bergaya arsitektur modern tropis.</p>',
    specs_json: [
      { label: 'Tinggi Plafon', value: '3,30 meter (Gypsum 9 mm)' },
      { label: 'Temperatur Warna', value: 'Warm White 3000K (CRI > 90)' },
      { label: 'Bukaan Kaca', value: 'Tempered Low-E 10 mm' },
    ],
    media_urls: [],
    order_index: 6,
    created_at: new Date().toISOString(),
  },
]
