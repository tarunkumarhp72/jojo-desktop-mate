import { useEffect, useState } from 'react'
import type { UpdateState } from '@shared/types'
import { bridge } from '../lib/bridge'

export function useUpdate(): UpdateState {
  const [state, setState] = useState<UpdateState>({ status: 'unsupported' })
  useEffect(() => {
    void bridge.updates.state().then(setState)
    return bridge.updates.onChange(setState)
  }, [])
  return state
}
