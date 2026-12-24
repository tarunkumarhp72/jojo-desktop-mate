export type BubbleModel =
  | {
      kind: 'reminder'
      /** "Meeting · 3:30 PM" for something from the calendar. */
      event?: string
      /** The end of the shift, with the day in `event`. */
      shiftEnd?: boolean
      message: string
      phase: 'prompt' | 'counting'
      total: number
      remaining: number
      canSnooze: boolean
    }
  | {
      kind: 'note'
      tone: 'celebrate' | 'snooze' | 'greeting'
      message: string
    }
