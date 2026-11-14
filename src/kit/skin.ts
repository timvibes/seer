import { useEffect } from 'react'
import type { ScenarioKey } from '../lib/presets'

// A skin is the swappable look of a tale (DECISIONS D26): colours, fonts and
// ornaments. The values live in index.css under [data-skin=...]; this maps each
// tale to its skin. Tales without a designed skin wear the neutral house look.
export type SkinKey = 'house' | 'grimm'

const SKIN_OF: Record<ScenarioKey, SkinKey> = {
  standard: 'house',
  blood_moon: 'house',
  gravewatch: 'grimm',
}

export const skinFor = (scenario: ScenarioKey | null | undefined): SkinKey =>
  scenario ? SKIN_OF[scenario] : 'house'

// Put a skin on the whole page while the calling screen is shown.
export function useSkin(skin: SkinKey) {
  useEffect(() => {
    document.documentElement.dataset.skin = skin
    return () => {
      delete document.documentElement.dataset.skin
    }
  }, [skin])
}
