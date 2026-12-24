import type { AvatarChoice } from './types'

export interface AvatarDefinition {
  id: AvatarChoice
  label: string
  description: string
  tag: string
  file: string
  /** Y-axis rotation (radians) to orient the model's front toward +Z (the camera). */
  facingRotationY: number
  /** Comfortable walking pace of its walk clip, in metres a second. */
  walkSpeed: number
  /**
   * Share of the model's full height spanned by its skeleton. Most rigs end in
   * a head-top bone (1); the robot's skeleton stops below its big head.
   */
  boneHeightRatio?: number
}

export const AVATAR_CATALOG: AvatarDefinition[] = [
  {
    id: 'remy',
    label: 'Remy',
    description: 'Realistic casual boy companion',
    tag: 'Built in',
    file: 'character-remy.glb',
    facingRotationY: 0,
    walkSpeed: 2.0
  },
  {
    id: 'girl',
    label: 'Girl',
    description: 'Stylish full-body companion',
    tag: 'Built in',
    file: 'character.glb',
    facingRotationY: 0,
    walkSpeed: 2.2
  },
  {
    id: 'boy',
    label: 'Vanguard Boy',
    description: 'Armored sci-fi companion',
    tag: 'Built in',
    file: 'character-boy.glb',
    facingRotationY: Math.PI,
    // His arms are long: at full height a stretch leaves the window.
    boneHeightRatio: 0.95,
    walkSpeed: 2.3
  },
  {
    id: 'boy-casual',
    label: 'Casual Boy',
    description: 'Everyday full-body companion',
    tag: 'Built in',
    file: 'character-boy-casual.glb',
    facingRotationY: 0,
    walkSpeed: 1.8
  },
  {
    id: 'xbot',
    label: 'Cyber Bot',
    description: 'Sleek futuristic android',
    tag: 'Built in',
    file: 'character-xbot.glb',
    facingRotationY: 0,
    walkSpeed: 2.1
  },
  {
    id: 'robot',
    label: 'Expressive Bot',
    description: 'Playful animated robot mate',
    tag: 'Built in',
    file: 'character-robot.glb',
    facingRotationY: 0,
    walkSpeed: 2.2,
    boneHeightRatio: 0.91
  },
  {
    id: 'woman',
    label: 'Realistic Woman',
    description: 'Detailed full-body companion',
    tag: 'Built in',
    file: 'character-woman.glb',
    facingRotationY: 0,
    walkSpeed: 2.2
  }
]

export function getAvatarDefinition(choice: AvatarChoice | undefined): AvatarDefinition {
  return AVATAR_CATALOG.find((item) => item.id === choice) ?? AVATAR_CATALOG[0]
}
