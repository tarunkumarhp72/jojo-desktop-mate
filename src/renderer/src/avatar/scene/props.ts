import * as THREE from 'three'
import type { HeldProp } from './outfit'

const wood = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: '#a06a3a', roughness: 0.6 })

function picture(width: number, height: number, draw: (paint: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** A small Indian flag on a stick: 3 by 2, with the 24 spokes of the chakra. */
export function createFlag(): HeldProp {
  const [width, height] = [0.33, 0.22]
  const cloth = new THREE.PlaneGeometry(width, height, 18, 4)
  cloth.translate(width / 2, 0, 0)
  const flag = new THREE.Mesh(
    cloth,
    // Unlit, so the three colours stay true.
    new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      toneMapped: false,
      map: picture(480, 320, (paint) => {
        ;['#ff9933', '#ffffff', '#138808'].forEach((color, i) => {
          paint.fillStyle = color
          paint.fillRect(0, Math.floor((i * 320) / 3), 480, 108)
        })
        paint.translate(240, 160)
        paint.strokeStyle = paint.fillStyle = '#000080'
        paint.lineWidth = 5
        paint.beginPath()
        paint.arc(0, 0, 44, 0, Math.PI * 2)
        paint.stroke()
        paint.beginPath()
        paint.arc(0, 0, 8, 0, Math.PI * 2)
        paint.fill()
        paint.lineWidth = 2.4
        for (let i = 0; i < 24; i++) {
          paint.rotate((Math.PI * 2) / 24)
          paint.beginPath()
          paint.moveTo(0, 0)
          paint.lineTo(0, 43)
          paint.stroke()
        }
      })
    })
  )
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.68, 12), wood())
  // Some of it comes out under the fist.
  pole.position.y = 0.2
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), new THREE.MeshStandardMaterial({ color: '#e0b04a', metalness: 0.6, roughness: 0.3 }))
  knob.position.y = 0.545
  flag.position.set(0.006, 0.42, 0)
  const object = new THREE.Group()
  object.add(pole, knob, flag)

  const position = cloth.getAttribute('position')
  const rest = Float32Array.from(position.array)
  const move = (time: number): void => {
    for (let i = 0; i < position.count; i++) {
      const [x, y] = [rest[i * 3], rest[i * 3 + 1]]
      const free = x / width
      const wave = Math.sin(time * 5 - free * 6 + y * 3)
      position.setXYZ(i, x * 0.97, y - free * 0.012 + wave * 0.006 * free, wave * 0.03 * free)
    }
    position.needsUpdate = true
  }
  move(0)
  return { object, move, top: 0.56, slide: 0.24 }
}

/** A paper kite with a bamboo cross and a tail, held by its lower end. */
export function createKite(): HeldProp {
  const half = 0.21
  const shape = new THREE.Shape([
    new THREE.Vector2(0, -half),
    new THREE.Vector2(half * 0.94, 0),
    new THREE.Vector2(0, half),
    new THREE.Vector2(-half * 0.94, 0)
  ])
  const paper = new THREE.ShapeGeometry(shape)
  const position = paper.getAttribute('position')
  const uv = paper.getAttribute('uv')
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / (half * 2) + 0.5, position.getY(i) / (half * 2) + 0.5)
  const sail = new THREE.Mesh(
    paper,
    new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      roughness: 0.7,
      map: picture(256, 256, (paint) => {
        paint.fillStyle = '#e5383b'
        paint.fillRect(0, 0, 256, 256)
        paint.fillStyle = '#ffd166'
        paint.fillRect(128, 0, 128, 128)
        paint.fillRect(0, 128, 128, 128)
        paint.fillStyle = '#1f7fd1'
        paint.beginPath()
        paint.arc(128, 128, 34, 0, Math.PI * 2)
        paint.fill()
        paint.fillStyle = '#ffffff'
        paint.beginPath()
        paint.arc(128, 128, 17, 0, Math.PI * 2)
        paint.fill()
      })
    })
  )
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, half * 2, 8), wood())
  spine.position.z = 0.004
  const bow = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-half * 0.94, 0, 0.004),
        new THREE.Vector3(0, half * 0.8, 0.004),
        new THREE.Vector3(half * 0.94, 0, 0.004)
      ),
      32,
      0.003,
      8
    ),
    wood()
  )
  const kite = new THREE.Group()
  kite.add(sail, spine, bow)
  // The fist closes round the end of the bamboo spine.
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 8), wood())
  handle.position.y = 0.02
  kite.position.y = half + 0.05

  // Bows of paper on a string, hanging from the hand.
  const tail = new THREE.Group()
  const colors = ['#1f7fd1', '#ffd166', '#e5383b']
  const bows = colors.map((color, i) => {
    const knot = new THREE.Mesh(
      new THREE.ConeGeometry(0.022, 0.05, 4),
      new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true })
    )
    knot.position.y = -0.06 - i * 0.06
    tail.add(knot)
    return knot
  })
  const object = new THREE.Group()
  object.add(handle, kite, tail)
  const move = (time: number): void => {
    kite.rotation.y = Math.sin(time * 1.6) * 0.16
    bows.forEach((knot, i) => {
      knot.position.x = Math.sin(time * 2.4 - i * 0.8) * 0.012 * (i + 1)
      knot.rotation.z = Math.sin(time * 2.4 - i * 0.8) * 0.3
    })
  }
  move(0)
  return { object, move, top: 0.47 }
}

/** A burning sparkler (phuljhadi): a wire with a crackling star at its tip. */
export function createSparkler(): HeldProp {
  const wire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0035, 0.0035, 0.42, 8),
    new THREE.MeshStandardMaterial({ color: '#8d8f96', metalness: 0.7, roughness: 0.4 })
  )
  wire.position.y = 0.14
  const RAYS = 46
  const points = new Float32Array(RAYS * 6)
  const colors = new Float32Array(RAYS * 6)
  const rays = new THREE.BufferGeometry()
  rays.setAttribute('position', new THREE.BufferAttribute(points, 3))
  rays.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const sparks = new THREE.LineSegments(rays, new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false }))
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 10), new THREE.MeshBasicMaterial({ color: '#fff3c0', toneMapped: false }))
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      map: picture(128, 128, (paint) => {
        const light = paint.createRadialGradient(64, 64, 0, 64, 64, 64)
        light.addColorStop(0, 'rgba(255,214,110,0.85)')
        light.addColorStop(0.35, 'rgba(255,170,50,0.32)')
        light.addColorStop(1, 'rgba(255,150,30,0)')
        paint.fillStyle = light
        paint.fillRect(0, 0, 128, 128)
      })
    })
  )
  const star = new THREE.Group()
  star.position.y = 0.36
  star.add(glow, sparks, core)
  const object = new THREE.Group()
  object.add(wire, star)

  let last = -1
  const way = new THREE.Vector3()
  const move = (time: number): void => {
    // New sparks about 20 times a second.
    if (Math.abs(time - last) < 0.05) return
    last = time
    for (let i = 0; i < RAYS; i++) {
      way.randomDirection()
      const from = Math.random() * 0.05
      const to = from + 0.03 + Math.random() * 0.075
      way.toArray(points, i * 6)
      for (let k = 0; k < 3; k++) {
        const along = points[i * 6 + k]
        points[i * 6 + k] = along * from
        points[i * 6 + 3 + k] = along * to
      }
      colors.set([1, 0.95, 0.7, 1, 0.55, 0.12], i * 6)
    }
    rays.attributes.position.needsUpdate = true
    rays.attributes.color.needsUpdate = true
    glow.scale.setScalar(0.24 + Math.random() * 0.06)
  }
  move(0)
  sparks.frustumCulled = false
  return { object, move, top: 0.47 }
}
