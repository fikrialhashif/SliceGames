import * as THREE from 'three'
import { PostRenderer } from '../render/post'
import { QUALITY, type MapId, type Quality } from '../settings'
import { buildEnvironment, type Environment } from '../world/environment'
import type { WeatherId } from '../world/weather'
import { titleOrbit } from './orbit'

const FAR = new THREE.Vector3(1e4, 0, 1e4)

/**
 * The live city behind the title screen: the chosen map with its traffic,
 * filmed by a camera slowly circling overhead. No physics, no hand tracking.
 */
export class TitleBackdrop {
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 600)
  private scene = new THREE.Scene()
  private env: Environment | null = null
  private post: PostRenderer | null = null
  private quality: Quality
  private weather: WeatherId
  private running = true
  private last = performance.now()
  private t = 0
  private readonly onResize = () => {
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(innerWidth, innerHeight)
    this.post?.setSize(innerWidth, innerHeight)
  }

  constructor(host: HTMLElement, map: MapId, quality: Quality, weather: WeatherId = 'clear') {
    this.quality = quality
    this.weather = weather
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, Math.min(1.5, QUALITY[quality].pixelRatio)))
    this.renderer.setSize(innerWidth, innerHeight)
    this.renderer.domElement.className = 'tj-backdrop'
    host.prepend(this.renderer.domElement)
    addEventListener('resize', this.onResize)
    this.setMap(map)
    requestAnimationFrame(this.frame)
  }

  /** Rebuild the scene for another map (the menu's map picker previews it live). */
  setMap(map: MapId, quality: Quality = this.quality): void {
    if (this.env?.map === map && quality === this.quality) return
    this.quality = quality
    this.clear()
    this.scene = new THREE.Scene()
    // The menu shows how the map starts (time stands still here), in the chosen weather.
    this.env = buildEnvironment(map, this.scene, QUALITY[quality], undefined, { weather: this.weather, timeFlows: false })
    this.post = new PostRenderer(this.renderer, this.scene, this.camera)
    this.post.bloom = QUALITY[quality].bloom
  }

  /** Preview another weather on the current map. */
  setWeather(w: WeatherId): void {
    if (w === this.weather) return
    this.weather = w
    this.env?.atmosphere.setWeather(w)
  }

  private clear(): void {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose()
    })
    this.scene.clear()
  }

  private readonly frame = (now: number) => {
    if (!this.running) return
    requestAnimationFrame(this.frame)
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    this.t += dt
    const o = titleOrbit(this.t)
    this.camera.position.set(o.position.x, o.position.y, o.position.z)
    this.camera.lookAt(o.target.x, o.target.y, o.target.z)
    this.env?.update(dt, this.camera, FAR)
    this.post?.render(dt)
  }

  /** Stop and free the GPU context (the game makes its own). */
  dispose(): void {
    this.running = false
    removeEventListener('resize', this.onResize)
    this.clear()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
