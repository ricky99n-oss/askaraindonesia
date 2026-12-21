import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { MeshBVH } from 'three-mesh-bvh'
import gsap from 'gsap'
import {
  DEFAULT_LIGHTING_CONFIG,
  DEFAULT_SPAWN_POS,
  DEFAULT_SPAWN_TARGET,
  type LightingConfig,
  type QualityPreset,
  type TimeOfDay,
  type Vec3,
} from '@/lib/tour3d/types'
import { buildFallbackHouseScene } from './FallbackHouseBuilder'

export type NavigationMode = 'walk' | 'orbit'

export interface SurfaceHitResult {
  position: Vec3
  cameraPos: Vec3
  cameraTarget: Vec3
  meshName: string
}

export interface ProjectedPin {
  id: string
  x: number
  y: number
  visible: boolean
  distance: number
}

export interface Tour3DEngineOptions {
  container: HTMLElement
  quality?: QualityPreset
  initialMode?: NavigationMode
  enablePinPlacement?: boolean
  onLoadProgress?: (percent: number, stage: string) => void
  onLoadComplete?: (info: { isFallback: boolean; meshCount: number }) => void
  onLoadError?: (message: string) => void
  onSurfacePick?: (hit: SurfaceHitResult) => void
  onProjectPins?: (pins: ProjectedPin[]) => void
  onPointerLockChange?: (locked: boolean) => void
}

const TIME_PRESETS: Record<
  TimeOfDay,
  {
    sunPos: [number, number, number]
    sunColor: number
    sunMult: number
    hemiSky: number
    hemiGround: number
    ambientColor: number
    fogColor: number
    skyTop: number
    skyHorizon: number
    skyBottom: number
    nightLightMult: number
  }
> = {
  morning: {
    sunPos: [22, 16, 18],
    sunColor: 0xffe4be,
    sunMult: 0.9,
    hemiSky: 0xcbe5ff,
    hemiGround: 0x6b5f52,
    ambientColor: 0xdbeafe,
    fogColor: 0xdbeafe,
    skyTop: 0x4b8ad1,
    skyHorizon: 0xfde2c4,
    skyBottom: 0xd2c8ba,
    nightLightMult: 0.25,
  },
  day: {
    sunPos: [16, 28, 14],
    sunColor: 0xfff8eb,
    sunMult: 1.0,
    hemiSky: 0xd8ecff,
    hemiGround: 0x6e665c,
    ambientColor: 0xffffff,
    fogColor: 0xdce9f5,
    skyTop: 0x2563eb,
    skyHorizon: 0xcce4f7,
    skyBottom: 0xd6d3cd,
    nightLightMult: 0.08,
  },
  golden: {
    sunPos: [-26, 9, 16],
    sunColor: 0xff9d52,
    sunMult: 1.1,
    hemiSky: 0xffc694,
    hemiGround: 0x4b3b34,
    ambientColor: 0xffd1a8,
    fogColor: 0xe9b796,
    skyTop: 0x3b3366,
    skyHorizon: 0xff9359,
    skyBottom: 0x5c4238,
    nightLightMult: 0.75,
  },
  night: {
    sunPos: [-12, 22, -16],
    sunColor: 0x7ba4e8,
    sunMult: 0.24,
    hemiSky: 0x1e2b4d,
    hemiGround: 0x10131c,
    ambientColor: 0x28385c,
    fogColor: 0x0b1120,
    skyTop: 0x050816,
    skyHorizon: 0x111b36,
    skyBottom: 0x070a14,
    nightLightMult: 1.5,
  },
}

export class Tour3DEngine {
  private container: HTMLElement
  private options: Tour3DEngineOptions

  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private pmremGenerator: THREE.PMREMGenerator

  private composer: EffectComposer | null = null
  private renderPass: RenderPass | null = null
  private gtaoPass: GTAOPass | null = null
  private bloomPass: UnrealBloomPass | null = null
  private smaaPass: SMAAPass | null = null
  private outputPass: OutputPass | null = null

  private sunLight: THREE.DirectionalLight
  private hemiLight: THREE.HemisphereLight
  private ambientLight: THREE.AmbientLight
  private skyDome: THREE.Mesh
  private skyUniforms: {
    topColor: { value: THREE.Color }
    horizonColor: { value: THREE.Color }
    bottomColor: { value: THREE.Color }
  }

  private defaultEnvTarget: THREE.WebGLRenderTarget
  private customEnvTarget: THREE.WebGLRenderTarget | null = null
  private hasCustomHdri = false

  private activeModelGroup: THREE.Object3D | null = null
  private nightLights: THREE.Light[] = []
  private collidableMeshes: THREE.Mesh[] = []

  private lightingConfig: LightingConfig = { ...DEFAULT_LIGHTING_CONFIG }
  private quality: QualityPreset
  private navMode: NavigationMode
  private pinPlacementActive = false

  private hotspotTargets: Array<{ id: string; position: THREE.Vector3 }> = []

  // Walkthrough / FPS state
  private keys = new Set<string>()
  private walkYaw = 0
  private walkPitch = 0
  private isDraggingLook = false
  private pointerDownPos = { x: 0, y: 0 }
  private lastPointerPos = { x: 0, y: 0 }
  private pointerLocked = false
  private joystickVector = { x: 0, y: 0 } // x: strafe (-1..1), y: forward (-1..1)
  private eyeHeight = 1.68

  // Teleport / Editor hover markers
  private teleportRing: THREE.Mesh
  private previewPin: THREE.Mesh

  private raycaster = new THREE.Raycaster()
  private pointerNdc = new THREE.Vector2()
  private clock = new THREE.Clock()
  private animFrameId = 0
  private disposed = false
  private activeFlyTween: gsap.core.Timeline | null = null
  private resizeObserver: ResizeObserver

  private dracoLoader: DRACOLoader
  private gltfLoader: GLTFLoader
  private rgbeLoader: RGBELoader

  constructor(options: Tour3DEngineOptions) {
    this.options = options
    this.container = options.container
    this.quality = options.quality ?? 'medium'
    this.navMode = options.initialMode ?? 'orbit'
    this.pinPlacementActive = options.enablePinPlacement ?? false

    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)

    // 1. WebGLRenderer (AAA Photorealistic Setup)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    })
    this.renderer.setSize(width, height)
    this.renderer.setPixelRatio(this.getPixelRatioForQuality(this.quality))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = this.lightingConfig.exposure
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.outline = 'none'
    this.container.appendChild(this.renderer.domElement)

    // 2. Scene & Camera
    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.FogExp2(0xdce9f5, 0.008)

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 400)
    this.camera.position.set(
      DEFAULT_SPAWN_POS.x,
      DEFAULT_SPAWN_POS.y,
      DEFAULT_SPAWN_POS.z
    )

    // 3. PMREM + Default Procedural Studio/Room PBR Environment
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer)
    this.pmremGenerator.compileEquirectangularShader()
    this.defaultEnvTarget = this.pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    )
    this.scene.environment = this.defaultEnvTarget.texture
    this.scene.environmentIntensity = 0.75

    // 4. Atmospheric Gradient Sky Dome
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x2563eb) },
      horizonColor: { value: new THREE.Color(0xcce4f7) },
      bottomColor: { value: new THREE.Color(0xd6d3cd) },
    }
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition).y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.7));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 20), skyMat)
    this.skyDome.name = '__SkyDome'
    this.scene.add(this.skyDome)

    // 5. Lights (Directional Sun with Soft Shadows + Hemisphere + Ambient)
    this.sunLight = new THREE.DirectionalLight(0xfff8eb, this.lightingConfig.sunIntensity)
    this.sunLight.position.set(16, 28, 14)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(2048, 2048)
    this.sunLight.shadow.camera.near = 1
    this.sunLight.shadow.camera.far = 90
    this.sunLight.shadow.camera.left = -22
    this.sunLight.shadow.camera.right = 22
    this.sunLight.shadow.camera.top = 22
    this.sunLight.shadow.camera.bottom = -22
    this.sunLight.shadow.bias = -0.0005
    this.sunLight.shadow.normalBias = 0.02
    this.scene.add(this.sunLight)
    this.scene.add(this.sunLight.target)

    this.hemiLight = new THREE.HemisphereLight(0xd8ecff, 0x6e665c, 0.55)
    this.scene.add(this.hemiLight)

    this.ambientLight = new THREE.AmbientLight(
      0xffffff,
      this.lightingConfig.ambientIntensity
    )
    this.scene.add(this.ambientLight)

    // 6. OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.07
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.controls.minDistance = 0.8
    this.controls.maxDistance = 85
    this.controls.target.set(
      DEFAULT_SPAWN_TARGET.x,
      DEFAULT_SPAWN_TARGET.y,
      DEFAULT_SPAWN_TARGET.z
    )
    this.controls.update()
    this.syncWalkOrientationFromCamera()

    // 7. Teleport Floor Indicator & Admin Pin Preview Sphere
    const ringGeo = new THREE.RingGeometry(0.24, 0.36, 32)
    ringGeo.rotateX(-Math.PI / 2)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
    this.teleportRing = new THREE.Mesh(ringGeo, ringMat)
    this.teleportRing.visible = false
    this.teleportRing.name = '__TeleportRing'
    this.scene.add(this.teleportRing)

    const pinGeo = new THREE.SphereGeometry(0.14, 20, 20)
    const pinMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
    this.previewPin = new THREE.Mesh(pinGeo, pinMat)
    this.previewPin.visible = false
    this.previewPin.name = '__PreviewPin'
    this.scene.add(this.previewPin)

    // 8. Loaders (GLTF + Local Draco + Meshopt + RGBE HDRI)
    this.dracoLoader = new DRACOLoader()
    this.dracoLoader.setDecoderPath('/3d-app/draco/')
    this.dracoLoader.preload()

    this.gltfLoader = new GLTFLoader()
    this.gltfLoader.setDRACOLoader(this.dracoLoader)
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder)
    this.gltfLoader.setCrossOrigin('anonymous')

    this.rgbeLoader = new RGBELoader()
    this.rgbeLoader.setCrossOrigin('anonymous')

    // 9. Setup Post-Processing & Apply Initial Quality/Lighting
    this.setupPostProcessing(width, height)
    this.applyLighting(this.lightingConfig)
    this.setNavigationMode(this.navMode)

    // 10. Event Listeners
    this.bindEvents()
    this.resizeObserver = new ResizeObserver(() => this.handleResize())
    this.resizeObserver.observe(this.container)

    this.animate()
  }

  private getPixelRatioForQuality(q: QualityPreset): number {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
    if (q === 'low') return Math.min(dpr, 1.0)
    if (q === 'medium') return Math.min(dpr, 1.5)
    return Math.min(dpr, 2.0)
  }

  private setupPostProcessing(width: number, height: number) {
    if (this.composer) {
      this.composer.dispose()
      this.composer = null
      this.gtaoPass = null
      this.bloomPass = null
      this.smaaPass = null
    }

    if (this.quality === 'low') {
      // Direct WebGLRenderer path for maximum FPS on low-end / mobile GPUs
      return
    }

    try {
      const composer = new EffectComposer(this.renderer)
      const renderPass = new RenderPass(this.scene, this.camera)
      composer.addPass(renderPass)

      // Ambient Occlusion (GTAO) on Ultra quality for AAA contact shadows
      let gtaoPass: GTAOPass | null = null
      if (this.quality === 'ultra') {
        try {
          gtaoPass = new GTAOPass(this.scene, this.camera, width, height)
          gtaoPass.output = GTAOPass.OUTPUT.Default
          gtaoPass.updateGtaoMaterial({
            radius: 0.45,
            distanceExponent: 1.8,
            thickness: 1.2,
            scale: 1.0,
            samples: 12,
          })
          composer.addPass(gtaoPass)
        } catch {
          gtaoPass = null
        }
      }

      // Subtle natural bloom on interior lamps, cove LEDs, and bright reflections
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.22, // strength
        0.55, // radius
        0.92 // threshold
      )
      composer.addPass(bloomPass)

      // Crisp SMAA Anti-Aliasing
      const smaaPass = new SMAAPass()
      composer.addPass(smaaPass)

      // ACESFilmic Tone Mapping & sRGB OutputPass
      const outputPass = new OutputPass()
      composer.addPass(outputPass)

      this.composer = composer
      this.renderPass = renderPass
      this.gtaoPass = gtaoPass
      this.bloomPass = bloomPass
      this.smaaPass = smaaPass
      this.outputPass = outputPass
    } catch {
      this.composer = null
    }
  }

  public setQuality(quality: QualityPreset) {
    if (this.quality === quality) return
    this.quality = quality
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.renderer.setPixelRatio(this.getPixelRatioForQuality(quality))
    const shadowSize = quality === 'low' ? 1024 : quality === 'medium' ? 2048 : 4096
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize)
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose()
      this.sunLight.shadow.map = null
    }
    this.setupPostProcessing(width, height)
  }

  public applyLighting(config: Partial<LightingConfig>) {
    this.lightingConfig = { ...this.lightingConfig, ...config }
    const preset = TIME_PRESETS[this.lightingConfig.timeOfDay] || TIME_PRESETS.day

    this.renderer.toneMappingExposure = this.lightingConfig.exposure

    this.sunLight.position.set(...preset.sunPos)
    this.sunLight.color.setHex(preset.sunColor)
    this.sunLight.intensity = this.lightingConfig.sunIntensity * preset.sunMult

    this.hemiLight.color.setHex(preset.hemiSky)
    this.hemiLight.groundColor.setHex(preset.hemiGround)
    this.hemiLight.intensity = Math.max(0.15, this.lightingConfig.ambientIntensity * 1.1)

    this.ambientLight.color.setHex(preset.ambientColor)
    this.ambientLight.intensity = this.lightingConfig.ambientIntensity

    this.skyUniforms.topColor.value.setHex(preset.skyTop)
    this.skyUniforms.horizonColor.value.setHex(preset.skyHorizon)
    this.skyUniforms.bottomColor.value.setHex(preset.skyBottom)

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(preset.fogColor)
    }

    this.scene.environmentIntensity =
      this.lightingConfig.timeOfDay === 'night' ? 0.25 : 0.85

    // Toggle interior warm lights intensity based on time of day
    for (const light of this.nightLights) {
      if (light instanceof THREE.PointLight) {
        light.intensity = 3.2 * preset.nightLightMult
      }
    }
  }

  public async loadHdri(hdriUrl: string | null) {
    if (!hdriUrl) {
      if (this.customEnvTarget) {
        this.customEnvTarget.dispose()
        this.customEnvTarget = null
      }
      this.hasCustomHdri = false
      this.scene.environment = this.defaultEnvTarget.texture
      this.scene.background = null
      this.skyDome.visible = true
      return
    }

    try {
      const texture = await this.rgbeLoader.loadAsync(hdriUrl)
      if (this.disposed) {
        texture.dispose()
        return
      }
      texture.mapping = THREE.EquirectangularReflectionMapping
      const envRT = this.pmremGenerator.fromEquirectangular(texture)
      texture.dispose()

      if (this.customEnvTarget) {
        this.customEnvTarget.dispose()
      }
      this.customEnvTarget = envRT
      this.hasCustomHdri = true
      this.scene.environment = envRT.texture
      this.scene.background = envRT.texture
      this.scene.backgroundBlurriness = 0.04
      this.skyDome.visible = false
    } catch (err) {
      console.warn('[Tour3D] Failed to load HDRI, falling back to procedural sky:', err)
      this.hasCustomHdri = false
      this.scene.environment = this.defaultEnvTarget.texture
      this.scene.background = null
      this.skyDome.visible = true
    }
  }

  private clearActiveModel() {
    if (this.activeModelGroup) {
      this.scene.remove(this.activeModelGroup)
      this.activeModelGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose()
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          mats.forEach((m) => m?.dispose())
        }
      })
      this.activeModelGroup = null
    }
    this.nightLights = []
    this.collidableMeshes = []
  }

  private indexCollidableMeshes(root: THREE.Object3D) {
    this.collidableMeshes = []
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry) {
        obj.castShadow = true
        obj.receiveShadow = true
        // Build BVH for super-fast collision & surface raycasting
        try {
          const geom = obj.geometry as THREE.BufferGeometry & { boundsTree?: MeshBVH }
          if (!geom.boundsTree && geom.attributes.position) {
            geom.boundsTree = new MeshBVH(geom)
          }
        } catch {
          // Non-indexed or degenerate geometry fallback
        }
        this.collidableMeshes.push(obj)
      }
    })
  }

  public async loadModel(
    modelUrl: string | null,
    hdriUrl?: string | null,
    spawnPos?: Vec3,
    spawnTarget?: Vec3
  ) {
    this.clearActiveModel()
    this.options.onLoadProgress?.(5, 'Menyiapkan WebGL2 PBR Engine...')

    if (hdriUrl) {
      this.options.onLoadProgress?.(15, 'Memuat pencahayaan HDRI...')
      await this.loadHdri(hdriUrl)
    } else {
      await this.loadHdri(null)
    }

    if (!modelUrl || modelUrl === '__FALLBACK_DEMO__') {
      this.options.onLoadProgress?.(45, 'Membangun Rumah Demo Edukasi PKL...')
      const built = buildFallbackHouseScene()
      this.activeModelGroup = built.root
      this.nightLights = built.nightLights
      this.scene.add(built.root)
      this.indexCollidableMeshes(built.root)
      this.applyLighting(this.lightingConfig)
      this.teleportImmediate(
        spawnPos ?? DEFAULT_SPAWN_POS,
        spawnTarget ?? DEFAULT_SPAWN_TARGET
      )
      this.options.onLoadProgress?.(100, 'Siap dieksplorasi!')
      this.options.onLoadComplete?.({
        isFallback: true,
        meshCount: this.collidableMeshes.length,
      })
      return
    }

    try {
      this.options.onLoadProgress?.(20, 'Mengunduh model 3D (.glb)...')
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        this.gltfLoader.load(
          modelUrl,
          (loaded) => resolve(loaded),
          (progressEvent) => {
            if (progressEvent.lengthComputable && progressEvent.total > 0) {
              const pct = Math.min(
                95,
                20 + Math.round((progressEvent.loaded / progressEvent.total) * 75)
              )
              this.options.onLoadProgress?.(pct, 'Mengunduh & mendekompresi Draco .glb...')
            }
          },
          (err) => reject(err)
        )
      })

      if (this.disposed) return

      const model = gltf.scene
      model.name = 'UploadedSceneModel'

      // Ensure shadows & PBR anisotropy on all meshes
      model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true
          child.receiveShadow = true
          const mats = Array.isArray(child.material)
            ? child.material
            : [child.material]
          for (const mat of mats) {
            if (mat && 'map' in mat && mat.map instanceof THREE.Texture) {
              mat.map.anisotropy = 8
            }
          }
        }
      })

      // Adjust directional shadow camera frustum to fit model bounds cleanly
      const box = new THREE.Box3().setFromObject(model)
      const size = new THREE.Vector3()
      const center = new THREE.Vector3()
      box.getSize(size)
      box.getCenter(center)
      const maxDim = Math.max(size.x, size.y, size.z, 10)
      const shadowHalf = Math.min(60, Math.max(18, maxDim * 0.85))
      this.sunLight.shadow.camera.left = -shadowHalf
      this.sunLight.shadow.camera.right = shadowHalf
      this.sunLight.shadow.camera.top = shadowHalf
      this.sunLight.shadow.camera.bottom = -shadowHalf
      this.sunLight.shadow.camera.far = maxDim * 4 + 40
      this.sunLight.shadow.camera.updateProjectionMatrix()
      this.sunLight.target.position.copy(center)

      this.activeModelGroup = model
      this.scene.add(model)
      this.indexCollidableMeshes(model)
      this.applyLighting(this.lightingConfig)

      // Smart spawn point fallback if none customized
      const targetPos = spawnPos ?? {
        x: center.x,
        y: Math.max(1.65, box.min.y + 1.68),
        z: box.max.z + Math.max(4, maxDim * 0.65),
      }
      const targetLook = spawnTarget ?? {
        x: center.x,
        y: center.y,
        z: center.z,
      }
      this.teleportImmediate(targetPos, targetLook)

      this.options.onLoadProgress?.(100, 'Model 3D berhasil dimuat!')
      this.options.onLoadComplete?.({
        isFallback: false,
        meshCount: this.collidableMeshes.length,
      })
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memuat model .glb. Pastikan file valid dan dapat diakses.'
      this.options.onLoadError?.(msg)
    }
  }

  public setHotspots(hotspots: Array<{ id: string; position: Vec3 }>) {
    this.hotspotTargets = hotspots.map((h) => ({
      id: h.id,
      position: new THREE.Vector3(h.position.x, h.position.y, h.position.z),
    }))
  }

  public setPinPlacementMode(enabled: boolean) {
    this.pinPlacementActive = enabled
    this.previewPin.visible = false
    this.renderer.domElement.style.cursor = enabled ? 'crosshair' : 'grab'
  }

  public setNavigationMode(mode: NavigationMode) {
    this.navMode = mode
    if (mode === 'orbit') {
      this.exitPointerLock()
      this.controls.enabled = true
      // Place orbit target slightly in front of current view
      const forward = new THREE.Vector3(0, 0, -1)
        .applyQuaternion(this.camera.quaternion)
        .multiplyScalar(6)
      this.controls.target.copy(this.camera.position).add(forward)
      this.controls.update()
    } else {
      this.controls.enabled = false
      this.syncWalkOrientationFromCamera()
    }
  }

  public setJoystickVector(x: number, y: number) {
    this.joystickVector.x = Math.max(-1, Math.min(1, x))
    this.joystickVector.y = Math.max(-1, Math.min(1, y))
  }

  public requestPointerLock() {
    if (this.navMode !== 'walk') return
    try {
      this.renderer.domElement.requestPointerLock?.()
    } catch {
      // Ignore if browser blocks pointer lock
    }
  }

  public exitPointerLock() {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock?.()
    }
  }

  public getCurrentCameraState(): { cameraPos: Vec3; cameraTarget: Vec3 } {
    const pos = this.camera.position
    let target: THREE.Vector3
    if (this.navMode === 'orbit') {
      target = this.controls.target.clone()
    } else {
      const forward = new THREE.Vector3(0, 0, -1)
        .applyQuaternion(this.camera.quaternion)
        .multiplyScalar(5)
      target = pos.clone().add(forward)
    }
    return {
      cameraPos: {
        x: Number(pos.x.toFixed(3)),
        y: Number(pos.y.toFixed(3)),
        z: Number(pos.z.toFixed(3)),
      },
      cameraTarget: {
        x: Number(target.x.toFixed(3)),
        y: Number(target.y.toFixed(3)),
        z: Number(target.z.toFixed(3)),
      },
    }
  }

  public teleportImmediate(cameraPos: Vec3, target: Vec3) {
    this.activeFlyTween?.kill()
    this.camera.position.set(cameraPos.x, cameraPos.y, cameraPos.z)
    this.controls.target.set(target.x, target.y, target.z)
    this.camera.lookAt(target.x, target.y, target.z)
    this.controls.update()
    this.syncWalkOrientationFromCamera()
  }

  public flyTo(cameraPos: Vec3, target: Vec3, duration = 1.25) {
    this.activeFlyTween?.kill()

    const startTarget =
      this.navMode === 'orbit'
        ? this.controls.target.clone()
        : this.camera.position
            .clone()
            .add(
              new THREE.Vector3(0, 0, -1)
                .applyQuaternion(this.camera.quaternion)
                .multiplyScalar(5)
            )

    const proxy = {
      tx: startTarget.x,
      ty: startTarget.y,
      tz: startTarget.z,
    }

    const tl = gsap.timeline({
      onUpdate: () => {
        this.controls.target.set(proxy.tx, proxy.ty, proxy.tz)
        if (this.navMode === 'walk') {
          this.camera.lookAt(proxy.tx, proxy.ty, proxy.tz)
          this.syncWalkOrientationFromCamera()
        } else {
          this.controls.update()
        }
      },
      onComplete: () => {
        this.syncWalkOrientationFromCamera()
        this.activeFlyTween = null
      },
    })

    tl.to(
      this.camera.position,
      {
        x: cameraPos.x,
        y: cameraPos.y,
        z: cameraPos.z,
        duration,
        ease: 'power3.inOut',
      },
      0
    )

    tl.to(
      proxy,
      {
        tx: target.x,
        ty: target.y,
        tz: target.z,
        duration,
        ease: 'power3.inOut',
      },
      0
    )

    this.activeFlyTween = tl
  }

  private syncWalkOrientationFromCamera() {
    const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ')
    this.walkYaw = euler.y
    this.walkPitch = Math.max(-1.35, Math.min(1.35, euler.x))
  }

  private updateWalkMovement(delta: number) {
    if (this.navMode !== 'walk' || this.activeFlyTween) return

    const forwardInput =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.joystickVector.y
    const rightInput =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.joystickVector.x

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.85 : 1.0
    const speed = 4.2 * sprint

    // Apply camera orientation from yaw/pitch
    const euler = new THREE.Euler(this.walkPitch, this.walkYaw, 0, 'YXZ')
    this.camera.quaternion.setFromEuler(euler)

    if (Math.abs(forwardInput) < 0.01 && Math.abs(rightInput) < 0.01) return

    const forward = new THREE.Vector3(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw))
    const right = new THREE.Vector3(Math.cos(this.walkYaw), 0, -Math.sin(this.walkYaw))

    const moveDir = new THREE.Vector3()
      .addScaledVector(forward, forwardInput)
      .addScaledVector(right, rightInput)

    if (moveDir.lengthSq() > 1) moveDir.normalize()
    const step = moveDir.multiplyScalar(speed * delta)

    // Wall Collision Detection via raycast along movement vector (at waist & chest height)
    if (this.collidableMeshes.length > 0 && step.lengthSq() > 0.000001) {
      const dirNorm = step.clone().normalize()
      const checkDist = step.length() + 0.45
      const waistOrigin = this.camera.position.clone()
      waistOrigin.y -= 0.55

      this.raycaster.set(waistOrigin, dirNorm)
      this.raycaster.far = checkDist
      const hits = this.raycaster.intersectObjects(this.collidableMeshes, false)
      const solidHit = hits.find(
        (h) =>
          h.face &&
          Math.abs(h.face.normal.y) < 0.55 && // Wall (not floor)
          !h.object.name.startsWith('__')
      )

      if (solidHit) {
        // Slide smoothly along wall normal
        const worldNormal = solidHit.face!.normal
          .clone()
          .transformDirection(solidHit.object.matrixWorld)
        worldNormal.y = 0
        worldNormal.normalize()
        const intoWall = step.dot(worldNormal)
        if (intoWall < 0) {
          step.addScaledVector(worldNormal, -intoWall)
        }
      }
    }

    this.camera.position.add(step)

    // Ground clamping (keeps player standing cleanly on floor / stairs)
    if (this.collidableMeshes.length > 0) {
      const downOrigin = this.camera.position.clone()
      downOrigin.y += 0.35
      this.raycaster.set(downOrigin, new THREE.Vector3(0, -1, 0))
      this.raycaster.far = 3.2
      const floorHits = this.raycaster.intersectObjects(this.collidableMeshes, false)
      const walkable = floorHits.find(
        (h) => h.face && h.face.normal.y > 0.65
      )
      if (walkable) {
        const targetY = walkable.point.y + this.eyeHeight
        this.camera.position.y = THREE.MathUtils.lerp(
          this.camera.position.y,
          targetY,
          Math.min(1, delta * 10)
        )
      }
    }
  }

  private raycastModel(clientX: number, clientY: number): THREE.Intersection | null {
    if (!this.collidableMeshes.length) return null
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    this.raycaster.far = 250
    const hits = this.raycaster.intersectObjects(this.collidableMeshes, false)
    return hits[0] ?? null
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    this.keys.add(e.code)
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY }
    this.lastPointerPos = { x: e.clientX, y: e.clientY }
    if (this.navMode === 'walk' && e.button === 0) {
      this.isDraggingLook = true
    }
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.pinPlacementActive) {
      const hit = this.raycastModel(e.clientX, e.clientY)
      if (hit) {
        this.previewPin.position.copy(hit.point)
        this.previewPin.visible = true
      } else {
        this.previewPin.visible = false
      }
    }

    if (this.navMode === 'walk') {
      if (this.pointerLocked) {
        this.walkYaw -= e.movementX * 0.0022
        this.walkPitch = Math.max(
          -1.32,
          Math.min(1.32, this.walkPitch - e.movementY * 0.0022)
        )
        return
      }
      if (this.isDraggingLook) {
        const dx = e.clientX - this.lastPointerPos.x
        const dy = e.clientY - this.lastPointerPos.y
        this.lastPointerPos = { x: e.clientX, y: e.clientY }
        this.walkYaw -= dx * 0.0045
        this.walkPitch = Math.max(
          -1.32,
          Math.min(1.32, this.walkPitch - dy * 0.0045)
        )
        return
      }
    }

    // Hover floor indicator in walkthrough mode (click-to-move)
    if (!this.pinPlacementActive && this.navMode === 'walk' && !this.pointerLocked) {
      const hit = this.raycastModel(e.clientX, e.clientY)
      if (hit && hit.face && hit.face.normal.y > 0.78 && hit.distance < 22) {
        this.teleportRing.position.set(hit.point.x, hit.point.y + 0.03, hit.point.z)
        this.teleportRing.visible = true
      } else {
        this.teleportRing.visible = false
      }
    } else {
      this.teleportRing.visible = false
    }
  }

  private onPointerUp = (e: PointerEvent) => {
    this.isDraggingLook = false
    const moveDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    )
    if (moveDist > 6 || e.button !== 0) return

    // Admin Editor Mode: Click directly on 3D mesh to place hotspot pin!
    if (this.pinPlacementActive) {
      const hit = this.raycastModel(e.clientX, e.clientY)
      if (hit) {
        const camState = this.getCurrentCameraState()
        this.options.onSurfacePick?.({
          position: {
            x: Number(hit.point.x.toFixed(3)),
            y: Number(hit.point.y.toFixed(3)),
            z: Number(hit.point.z.toFixed(3)),
          },
          cameraPos: camState.cameraPos,
          cameraTarget: {
            x: Number(hit.point.x.toFixed(3)),
            y: Number(hit.point.y.toFixed(3)),
            z: Number(hit.point.z.toFixed(3)),
          },
          meshName: hit.object.name || 'Mesh',
        })
      }
      return
    }

    // Public Walkthrough Mode: Click-to-Move on walkable floor surfaces
    if (this.navMode === 'walk' && !this.pointerLocked) {
      const hit = this.raycastModel(e.clientX, e.clientY)
      if (hit && hit.face && hit.face.normal.y > 0.78 && hit.distance < 22) {
        const forward = new THREE.Vector3(0, 0, -1)
          .applyQuaternion(this.camera.quaternion)
          .multiplyScalar(4)
        const nextCamPos: Vec3 = {
          x: hit.point.x,
          y: hit.point.y + this.eyeHeight,
          z: hit.point.z,
        }
        const nextTarget: Vec3 = {
          x: nextCamPos.x + forward.x,
          y: nextCamPos.y + forward.y * 0.25,
          z: nextCamPos.z + forward.z,
        }
        this.flyTo(nextCamPos, nextTarget, 0.85)
      }
    }
  }

  private onPointerLockChange = () => {
    this.pointerLocked =
      typeof document !== 'undefined' &&
      document.pointerLockElement === this.renderer.domElement
    this.options.onPointerLockChange?.(this.pointerLocked)
  }

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    document.addEventListener('pointerlockchange', this.onPointerLockChange)
    const dom = this.renderer.domElement
    dom.addEventListener('pointerdown', this.onPointerDown)
    dom.addEventListener('pointermove', this.onPointerMove)
    dom.addEventListener('pointerup', this.onPointerUp)
  }

  private handleResize() {
    if (this.disposed) return
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
    if (this.composer) {
      this.composer.setSize(width, height)
    }
  }

  private projectHotspots() {
    if (!this.options.onProjectPins || this.hotspotTargets.length === 0) return
    const width = this.container.clientWidth
    const height = this.container.clientHeight
    const projected: ProjectedPin[] = []
    const temp = new THREE.Vector3()

    for (const item of this.hotspotTargets) {
      temp.copy(item.position)
      const distance = this.camera.position.distanceTo(temp)
      temp.project(this.camera)
      const visible =
        temp.z >= -1 &&
        temp.z <= 1 &&
        temp.x >= -1.15 &&
        temp.x <= 1.15 &&
        temp.y >= -1.15 &&
        temp.y <= 1.15
      projected.push({
        id: item.id,
        x: (temp.x * 0.5 + 0.5) * width,
        y: (-temp.y * 0.5 + 0.5) * height,
        visible,
        distance,
      })
    }
    this.options.onProjectPins(projected)
  }

  private animate = () => {
    if (this.disposed) return
    this.animFrameId = requestAnimationFrame(this.animate)

    const delta = Math.min(0.05, this.clock.getDelta())

    if (this.navMode === 'orbit') {
      this.controls.update()
    } else {
      this.updateWalkMovement(delta)
    }

    if (this.teleportRing.visible) {
      const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.12
      this.teleportRing.scale.set(pulse, 1, pulse)
    }

    if (this.composer) {
      this.composer.render()
    } else {
      this.renderer.render(this.scene, this.camera)
    }

    this.projectHotspots()
  }

  public dispose() {
    this.disposed = true
    cancelAnimationFrame(this.animFrameId)
    this.activeFlyTween?.kill()
    this.resizeObserver.disconnect()

    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    document.removeEventListener('pointerlockchange', this.onPointerLockChange)
    const dom = this.renderer.domElement
    dom.removeEventListener('pointerdown', this.onPointerDown)
    dom.removeEventListener('pointermove', this.onPointerMove)
    dom.removeEventListener('pointerup', this.onPointerUp)

    this.clearActiveModel()
    this.defaultEnvTarget.dispose()
    this.customEnvTarget?.dispose()
    this.pmremGenerator.dispose()
    this.dracoLoader.dispose()
    this.controls.dispose()
    this.composer?.dispose()
    this.renderer.dispose()
    if (dom.parentElement) {
      dom.parentElement.removeChild(dom)
    }
  }
}
