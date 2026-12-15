import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLook } from '../state/hooks'
import { useCabin } from '../state/store'
import { setLiveMapAppearance, setLiveMapStyle, showLiveMap } from './liveMap'
import type { MapData } from './mapData'
import './maps.css'

/**
 * The live map: the game's own roads and land, drawn in WestPlay's style and following the truck (or
 * resting on the exported area when there's no truck, e.g. in a browser). One map serves every screen
 * (liveMap.ts); this is where it's shown. `interactive`: the player can move it (the Maps app).
 */
export function RoadMap({ data, interactive }: { data: MapData; interactive: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const { appearance } = useLook()
  const style = useCabin((state) => state.mapStyle)
  const theme = useCabin((state) => state.cabinStyle)
  // The appearance as of now, for when the map is shown (outside render).
  const appearanceRef = useRef(appearance)
  useLayoutEffect(() => {
    appearanceRef.current = appearance
  })

  useEffect(() => {
    if (!host.current) return
    return showLiveMap(host.current, data, appearanceRef.current, interactive, theme)
  }, [data, interactive, theme])

  // Light and dark: restyled in place, fading like the rest of the UI.
  useEffect(() => setLiveMapAppearance(appearance), [appearance])
  useEffect(() => setLiveMapStyle(style), [style])

  return <div ref={host} className={`road-map-host${style === 'nightNavigation' ? ' night-navigation' : ''}`} />
}
