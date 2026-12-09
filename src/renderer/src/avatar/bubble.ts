export type BubbleModel =
  | {
      kind: 'reminder'
      title: string
      meta: string
      message: string
      phase: 'prompt' | 'counting'
      total: number
      remaining: number
    }
  | {
      kind: 'note'
      tone: 'celebrate' | 'snooze' | 'greeting'
      title: string
      message: string
    }
