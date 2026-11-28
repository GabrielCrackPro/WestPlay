import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { formatTripDistance, formatTripTime } from '../../shared/format'
import type { PlannedRoute, RouteAction, RouteAnswer } from '../../shared/host'
import { useKeyboard } from '../keyboard/store'
import { TextField } from '../keyboard/TextField'
import { usePlacePick } from './placePick'
import { TrashGlyph } from '../shell/TrashGlyph'
import { useLive } from '../state/store'
import { type Strings, useText } from '../state/text'
import { placesAhead } from './alongRoute'
import { liveRouteProgress, showNearbyPins, showOfferedRoutes, showTraffic } from './liveMap'
import { PlaceBadge } from './PlaceBadge'
import { useMapData } from './mapData'
import {
  type Destination,
  type DestinationKind,
  distanceTo,
  MAP_SCALE,
  nameOf,
  nearestOfKind,
  ownGarages,
  searchPlaces,
  usePlaces,
} from './places'
import { toLngLat } from './projection'
import { useRecents } from './recents'
import { askDetours, changeRoute, followRoute, planRoutes } from './routeChange'
import { estimatedTraffic } from './estimatedTraffic'
import { cabClock } from '../../shared/host'
import { corridorOf, trafficAlong } from './traffic'
import { setRouteCorridor, useTruckersMp } from './truckersmp'
import { getCachedRoutes, putCachedRoutes } from './routeCache'
import { favoriteForPlace, favoriteKey, resolveFavorites, useFavorites } from './favorites'

/** The kinds Find nearby offers, in its order. */
const NEARBY: DestinationKind[] = ['fuel', 'parking', 'service', 'hotel', 'company', 'dealer', 'ferry', 'city']

/** How far the truck may move before the lists' distances are worked out again, metres. */
const WHERE_STEP = 250

/**
 * Where the truck is (lng, lat), to the nearest `WHERE_STEP` (the lists don't redraw with every metre). The two
 * readings are kept apart as numbers: an array from a store read compares unequal every time, re-rendering for ever
 * (the cab's crash, 2026-11-04).
 */
function useTruckAt(): [number, number] | null {
  const x = useLive((state) => (state.telemetry ? Math.round(state.telemetry.x / WHERE_STEP) * WHERE_STEP : null))
  const z = useLive((state) => (state.telemetry ? Math.round(state.telemetry.z / WHERE_STEP) * WHERE_STEP : null))
  return x !== null && z !== null ? toLngLat(x, z) : null
}

/** What the game's route allows: on a job, only stops (the destination is the job's). */
interface RouteState {
  job: boolean
  route: boolean
}

function useRouteState(): RouteState {
  return useLive(useShallow((state) => ({ job: state.job !== null, route: state.route !== null })))
}

interface DestinationsProps {
  query: string
  /** The search field's id, to put the keyboard away when a list or a place is chosen. */
  field: string
  /** A route change the game made: what to tell the player (the panel closes). */
  onDone(message: string): void
}

/**
 * Destinations, under the search field (MapSearch.tsx): with nothing typed, the player's favourites (their
 * headquarters' garage, their other garages), Find nearby, and recent places; as they type, the places
 * matching. A place opens its card, whose button changes the game's own route (routeChange.ts): Go, or on a
 * route Add stop (a job's destination stays the job's).
 */
export function Destinations({ query, field, onDone }: DestinationsProps) {
  const text = useText()
  const places = usePlaces()
  const from = useTruckAt()
  // On a route, the stops it offers are along the rest of it, nearest along it first: never behind the truck
  // (PLAN.md: Navigation plan, A). Worked out again as the truck moves (`from` changes).
  const onRoute = useLive((state) => state.route !== null)
  const live = onRoute && places ? liveRouteProgress() : null
  const ahead = live && places ? placesAhead(places, live.spans, live.progress) : null
  const along = ahead ? new Map(ahead.map(({ place, along }) => [place, along])) : undefined
  const [kind, setKind] = useState<DestinationKind | null>(null)
  // A place tapped on the map (MapSearch opened the panel for it): its card, right away — including a pick that was
  // already waiting as this panel mounted.
  const [chosen, setChosen] = useState<{ place: Destination; title?: string } | null>(() => {
    const place = usePlacePick.getState().picked?.place
    return place ? { place } : null
  })
  useEffect(() => {
    // The mount's pick (if any) is already the chosen card; clear it so coming back doesn't show it again.
    if (usePlacePick.getState().picked) {
      useKeyboard.getState().detach(field)
      usePlacePick.getState().clear()
    }
    return usePlacePick.subscribe((state) => {
      if (!state.picked) return
      useKeyboard.getState().detach(field)
      setChosen({ place: state.picked.place })
      setKind(null)
      usePlacePick.getState().clear()
    })
  }, [field])
  // Choosing a list or a place puts the keyboard away, as on the iPhone: what's chosen has the room.
  const choose = (place: Destination, title?: string) => {
    useKeyboard.getState().detach(field)
    setChosen({ place, title })
  }
  const open = (kind: DestinationKind) => {
    useKeyboard.getState().detach(field)
    setKind(kind)
  }

  // Which view shows, and how deep it is (Home or the results, a list, a place): a deeper one slides in from
  // the right, a shallower one from the left. The results change in place as the player types.
  const view = chosen ? `place:${chosen.place.node}` : query.trim() ? 'results' : kind ? `kind:${kind}` : 'home'
  const depth = chosen ? 2 : kind && !query.trim() ? 1 : 0
  const [shown, setShown] = useState({ view, depth, direction: '' })
  if (shown.view !== view) {
    const direction = depth > shown.depth ? 'forward' : depth < shown.depth ? 'back' : ''
    setShown({ view, depth, direction })
  }

  // The places the list shows, as pins over the map (nothing on Home: the list is what's being looked at).
  let content
  let pins: Destination[] = []
  if (chosen) {
    pins = [chosen.place]
    content = (
      <PlaceCard
        place={chosen.place}
        title={chosen.title}
        from={from}
        along={along?.get(chosen.place)}
        onBack={() => setChosen(null)}
        onDone={onDone}
      />
    )
  } else if (places === undefined) {
    content = <p className="destinations-note">{text.destinations.loading}</p>
  } else if (places === null) {
    content = <p className="destinations-note">{text.destinations.noPlaces}</p>
  } else if (query.trim()) {
    const found = along
      ? searchPlaces([...along.keys()], query, from, text.destinations.kinds, (place) => along.get(place) ?? 0)
      : searchPlaces(places, query, from, text.destinations.kinds)
    pins = found
    content =
      found.length === 0 ? (
        <p className="destinations-note">{text.destinations.noResults}</p>
      ) : (
        <PlaceList places={found} from={from} along={along} onChoose={choose} />
      )
  } else if (kind) {
    const listed = ahead
      ? ahead
          .filter(({ place }) => place.kind === kind)
          .map(({ place }) => place)
          .slice(0, AHEAD_RESULTS)
      : nearestOfKind(places, kind, from)
    pins = listed
    content = (
      <>
        <button type="button" className="destinations-back" onClick={() => setKind(null)}>
          <BackGlyph />
          {text.destinations.nearby[kind]}
        </button>
        <PlaceList places={listed} from={from} along={along} onChoose={choose} />
      </>
    )
  } else {
    content = <Home places={places} from={from} onKind={open} onChoose={choose} onDone={onDone} />
  }
  // Pinned as the list changes (a new list, a place opened), cleared when the panel closes.
  const pinKey = pins.map((place) => place.node).join(',')
  const pinned = useRef<Destination[]>(pins)
  // The ref follows the list after each render; the effect below only draws when the set of places changes.
  useEffect(() => {
    pinned.current = pins
  })
  useEffect(() => {
    showNearbyPins(pinned.current)
  }, [pinKey])
  useEffect(() => () => showNearbyPins([]), [])

  return (
    <div key={view} className={`destinations-view ${shown.direction}`}>
      {content}
    </div>
  )
}

function Home({
  places,
  from,
  onKind,
  onChoose,
  onDone,
}: {
  places: Destination[]
  from: [number, number] | null
  onKind(kind: DestinationKind): void
  onChoose(place: Destination, title?: string): void
  onDone(message: string): void
}) {
  const text = useText()
  const owned = useLive((state) => state.ownedGarages)
  const headquarters = useLive((state) => state.headquarters)
  const recents = useRecents((state) => state.places)
  const clearRecents = useRecents((state) => state.clear)
  const savedFavorites = useFavorites((state) => state.favorites)
  const removeFavorite = useFavorites((state) => state.remove)
  const { job, route } = useRouteState()
  const garages = ownGarages(places, owned, headquarters)
  const resolvedFavorites = resolveFavorites(savedFavorites, places)
  const [ending, setEnding] = useState<string | null>(null)

  return (
    <>
      {route && !job && (
        <button
          type="button"
          className="destinations-end"
          onClick={async () => {
            const answer = await changeRoute('end')
            if (answer === 'done') onDone(text.destinations.done.end)
            else setEnding(answerText(answer, text))
          }}
        >
          {text.destinations.endRoute}
        </button>
      )}
      {ending && <p className="destinations-note error">{ending}</p>}
      {(resolvedFavorites.length > 0 || garages.length > 0) && (
        <section>
          <h3>{text.destinations.favourites}</h3>
          {resolvedFavorites.map((favorite) =>
            favorite.placeOnMap ? (
              <PlaceRow
                key={favorite.key}
                place={favorite.placeOnMap}
                title={favorite.name}
                from={from}
                onChoose={(place) => onChoose(place, favorite.name)}
              />
            ) : (
              <div key={favorite.key} className="destination-row destination-row-unavailable">
                <PlaceBadge kind={favorite.place.kind} />
                <span className="destination-text">
                  <span className="destination-name">{favorite.name}</span>
                  <span className="destination-detail">{text.destinations.favoriteUnavailable}</span>
                </span>
                <button
                  type="button"
                  className="destination-favorite-remove"
                  aria-label={`${text.destinations.removeFavorite}: ${favorite.name}`}
                  onClick={() => removeFavorite(favorite.key)}
                >
                  <TrashGlyph />
                </button>
              </div>
            ),
          )}
          {garages.map((garage) => (
            <PlaceRow
              key={garage.node}
              place={garage}
              title={garage.cityId === headquarters ? text.destinations.headquarters : text.destinations.yourGarage}
              from={from}
              onChoose={onChoose}
            />
          ))}
        </section>
      )}
      <section>
        <h3>{route ? text.destinations.alongRoute : text.destinations.findNearby}</h3>
        <div className="destinations-nearby">
          {NEARBY.map((kind) => (
            <button key={kind} type="button" onClick={() => onKind(kind)}>
              <PlaceBadge kind={kind} />
              <span>{text.destinations.nearby[kind]}</span>
            </button>
          ))}
        </div>
      </section>
      {recents.length > 0 && (
        <section>
          <div className="destinations-heading">
            <h3>{text.destinations.recents}</h3>
            <button
              type="button"
              className="destinations-clear"
              aria-label={text.destinations.clearRecents}
              onClick={clearRecents}
            >
              <TrashGlyph />
            </button>
          </div>
          <PlaceList places={recents} from={from} onChoose={onChoose} />
        </section>
      )}
    </>
  )
}

/** What stopping at each of `places` would add to the trip (seconds on the map's ground), by place: asked
 * of the host once per set of places shown, on a route. */
function useDetours(places: Destination[], onRoute: boolean): Map<Destination, number> {
  const [found, setFound] = useState<{ key: string; seconds: Map<Destination, number> }>({
    key: '',
    seconds: new Map(),
  })
  const key = onRoute ? places.map((place) => place.node).join(',') : ''
  useEffect(() => {
    if (!key) return
    let current = true
    askDetours(places.map((place) => place.node)).then((seconds) => {
      if (!current) return
      const byPlace = new Map<Destination, number>()
      places.forEach((place, index) => {
        const added = seconds[index]
        if (added !== null && added !== undefined) byPlace.set(place, added)
      })
      setFound({ key, seconds: byPlace })
    })
    return () => {
      current = false
    }
    // `key` stands for the places: a new list of the same places asks nothing again.
  }, [key, places])
  return found.key === key ? found.seconds : new Map()
}

/** "+5 min": what a stop adds to the trip, in the game's scale. */
function detourText(seconds: number, text: Strings): string {
  return `+${formatTripTime(Math.max(1, (seconds * MAP_SCALE) / 60), text)}`
}

/** The most stops along the route a list offers. */
const AHEAD_RESULTS = 40

/** Places in a list; with `along` (on a route), each one's distance is how far along the route it is. */
function PlaceList({
  places,
  from,
  along,
  onChoose,
}: {
  places: Destination[]
  from: [number, number] | null
  along?: Map<Destination, number>
  onChoose(place: Destination, title?: string): void
}) {
  const detours = useDetours(places, along !== undefined)
  return (
    <div className="destinations-list">
      {places.map((place, index) => (
        // Rows hold no state of their own: by position, whatever the places (two may share a node).
        <PlaceRow
          key={index}
          place={place}
          from={from}
          along={along?.get(place)}
          detour={detours.get(place)}
          onChoose={onChoose}
        />
      ))}
    </div>
  )
}

/** A place in a list (its card's rows, the Stops page's): its badge, its name, and how far away it is. */
export function PlaceRow({
  place,
  title,
  from,
  along,
  detour,
  onChoose,
}: {
  place: Destination
  title?: string
  from: [number, number] | null
  /** How far along the route it is (metres), on a route. */
  along?: number
  /** What stopping there adds to the trip (seconds on the map's ground), once known. */
  detour?: number
  onChoose(place: Destination): void
}) {
  const text = useText()
  const kindName = text.destinations.kinds[place.kind]
  const actualName = nameOf(place, kindName)
  const name = title ?? actualName
  // What it is and where, without saying either twice ("Garage · Bari", "Taranto · City"), and what it adds.
  const detail = [
    kindName !== name ? kindName : null,
    actualName !== name ? actualName : null,
    place.city !== name && place.city !== actualName ? place.city : null,
    detour !== undefined ? detourText(detour, text) : null,
  ].filter(Boolean)
  return (
    <button type="button" className="destination-row" onClick={() => onChoose(place)}>
      <PlaceBadge kind={place.kind} />
      <span className="destination-text">
        <span className="destination-name">{name}</span>
        {detail.length > 0 && <span className="destination-detail">{detail.join(' · ')}</span>}
      </span>
      {along !== undefined ? (
        <span className="destination-distance">{formatTripDistance(along * MAP_SCALE, text.decimal)}</span>
      ) : (
        from && <span className="destination-distance">{distanceText(place, from, text)}</span>
      )}
    </button>
  )
}

function PlaceCard({
  place,
  title,
  from,
  along,
  onBack,
  onDone,
}: {
  place: Destination
  title?: string
  from: [number, number] | null
  /** How far along the route it is (metres), on a route. */
  along?: number
  onBack(): void
  onDone(message: string): void
}) {
  const text = useText()
  const remember = useRecents((state) => state.remember)
  const savedFavorites = useFavorites((state) => state.favorites)
  const favorite = favoriteForPlace(place, savedFavorites)
  const saveFavorite = useFavorites((state) => state.save)
  const removeFavorite = useFavorites((state) => state.remove)
  const { job, route } = useRouteState()
  const [asking, setAsking] = useState(false)
  const [editingFavorite, setEditingFavorite] = useState(false)
  const [favoriteName, setFavoriteName] = useState('')
  // Go first offers the routes there (Directions, as Apple Maps): WestPlay's own, the one picked then handed
  // to the game's GPS (PLAN.md: Navigation plan, B). `finding` while they're planned.
  const [directions, setDirections] = useState<
    { id: number; routes: PlannedRoute[]; picked: number } | 'finding' | null
  >(null)
  // The routes offered go from the map with the card, their traffic with them.
  useEffect(
    () => () => {
      showOfferedRoutes([], null)
      showTraffic([])
      setRouteCorridor(null)
    },
    [],
  )
  // Why the game didn't take it; each answer anew (a second press shows it again).
  const [problem, setProblem] = useState<{ text: string; id: number } | null>(null)
  const kindName = text.destinations.kinds[place.kind]
  const name = nameOf(place, kindName)
  const displayName = title ?? name
  const favoriteField = `map-favorite:${favoriteKey(place)}`
  // Without a job: Go, and on a route also Add stop; on a job only stops.
  const actions: ('go' | 'addStop')[] = job ? ['addStop'] : route ? ['go', 'addStop'] : ['go']
  // Validate destination: check if coordinates are within the map bounds.
  const mapData = useMapData()
  const unreachable = mapData && place.at && (
    place.at[0] < mapData.bounds[0] - 1 || place.at[0] > mapData.bounds[2] + 1 ||
    place.at[1] < mapData.bounds[1] - 1 || place.at[1] > mapData.bounds[3] + 1
  )

  const offer = async () => {
    setProblem(null)
    setDirections('finding')
    // Check cache first for repeated queries
    const cached = getCachedRoutes(place.node)
    if (cached) {
      setDirections({ id: cached.id, routes: cached.routes, picked: 0 })
      return
    }
    const { id, routes } = await planRoutes(place.node)
    // Cache the result for future queries
    putCachedRoutes(place.node, id, routes)
    // None (a map built before WestPlay planned routes, no way there): straight to the game, as before.
    if (routes.length === 0) {
      setDirections(null)
      await ask('go')
      return
    }
    setDirections({ id, routes, picked: 0 })
  }
  const pick = (index: number) =>
    setDirections((shown) => (typeof shown === 'object' && shown !== null ? { ...shown, picked: index } : shown))
  const saveNamedFavorite = () => {
    if (!favoriteName.trim()) return
    saveFavorite(place, favoriteName, favorite ? favoriteKey(favorite.place) : undefined)
    setEditingFavorite(false)
  }
  const cancelFavoriteEdit = () => {
    useKeyboard.getState().detach(favoriteField)
    setEditingFavorite(false)
  }
  // On the map as they're offered or another is picked, once the card has its narrower Directions width (the
  // map frames them beside it); a line tapped there picks it too.
  useEffect(() => {
    if (typeof directions !== 'object' || directions === null) return
    showOfferedRoutes(
      directions.routes.map((route) => route.line),
      directions.picked,
      pick,
    )
  }, [directions])
  // TruckersMP: the traffic on the route previewed, from the other players along it (its corridor read every
  // few seconds), anew with each read of them.
  useEffect(() => {
    if (typeof directions !== 'object' || directions === null) return
    setRouteCorridor(corridorOf(directions.routes[directions.picked]?.line ?? []))
  }, [directions])
  const playersAlong = useTruckersMp((state) => state.along)
  useEffect(() => {
    if (typeof directions !== 'object' || directions === null) return
    const line = directions.routes[directions.picked]?.line ?? []
    // Under TruckersMP, the trucks along it; in single player, the hour's estimate (estimatedTraffic.ts).
    const live = useLive.getState()
    if (live.truckersmp) showTraffic(trafficAlong(line, playersAlong))
    else showTraffic(estimatedTraffic(line, live.telemetry ? cabClock(live.telemetry, live.clockShift) : 0), true)
  }, [directions, playersAlong])
  const start = async () => {
    if (typeof directions !== 'object' || directions === null) return
    setAsking(true)
    setProblem(null)
    const { follows, answer } = await followRoute(directions.id, directions.picked)
    setAsking(false)
    if (follows || answer === 'ownWay') {
      showOfferedRoutes([], null)
      showTraffic([])
      setRouteCorridor(null)
      remember(place)
      onDone(follows ? text.destinations.done.go : text.destinations.ownWay)
    } else {
      setProblem((last) => ({ text: answerText(answer as RouteAnswer, text), id: (last?.id ?? 0) + 1 }))
    }
  }

  const ask = async (action: RouteAction) => {
    setAsking(true)
    setProblem(null)
    // The route's distance and time left before a stop: what the stop adds is the difference after.
    const before = useLive.getState().telemetry
    const answer = await changeRoute(action, place.node)
    if (answer === 'done' && action === 'addStop' && before && before.navigationDistance > 0) {
      const added = await stopAdded(place, before, text)
      setAsking(false)
      remember(place)
      onDone(added)
      return
    }
    setAsking(false)
    if (answer === 'done') {
      remember(place)
      onDone(text.destinations.done[action])
    } else {
      setProblem((last) => ({ text: answerText(answer, text), id: (last?.id ?? 0) + 1 }))
    }
  }

  return (
    <div className="destination-card">
      <button type="button" className="destinations-back" onClick={onBack}>
        <BackGlyph />
        {text.destinations.back}
      </button>
      <div className="destination-card-head">
        <PlaceBadge kind={place.kind} />
        <div className="destination-card-title">
          <h2>{displayName}</h2>
          <p>
            {
              [
                kindName !== displayName ? kindName : null,
                name !== displayName ? name : null,
                place.city !== displayName && place.city !== name ? place.city : null,
              ]
                .filter(Boolean)
                .join(' · ')
            }
          </p>
        </div>
        <button
          type="button"
          className="destination-favorite-toggle"
          data-saved={favorite ? '' : undefined}
          aria-label={favorite ? text.destinations.editFavorite : text.destinations.saveFavorite}
          aria-pressed={!!favorite}
          onClick={() => {
            setFavoriteName(favorite?.name ?? displayName)
            setEditingFavorite(true)
          }}
        >
          <FavoriteGlyph saved={!!favorite} />
          <span>{favorite ? text.destinations.editFavorite : text.destinations.saveFavorite}</span>
        </button>
      </div>
      {editingFavorite && (
        <div className="destination-favorite-editor">
          <TextField
            id={favoriteField}
            value={favoriteName}
            onChange={setFavoriteName}
            onSubmit={saveNamedFavorite}
            hint={text.destinations.favoriteNameHint}
            label={text.destinations.favoriteName}
            selectOnShow
          />
          <div className="destination-favorite-actions">
            <button
              type="button"
              className="destination-action primary"
              disabled={!favoriteName.trim()}
              onClick={saveNamedFavorite}
            >
              {text.destinations.saveFavoriteName}
            </button>
            <button type="button" className="destination-action" onClick={cancelFavoriteEdit}>
              {text.destinations.cancelFavorite}
            </button>
            {favorite && (
              <button
                type="button"
                className="destination-favorite-remove"
                onClick={() => {
                  removeFavorite(favoriteKey(favorite.place))
                  cancelFavoriteEdit()
                }}
              >
                <TrashGlyph />
                {text.destinations.removeFavorite}
              </button>
            )}
          </div>
        </div>
      )}
      {along !== undefined ? (
        <p className="destination-away">
          {text.destinations.alongTheRoute(formatTripDistance(along * MAP_SCALE, text.decimal))}
        </p>
      ) : (
        from && <p className="destination-away">{text.destinations.straightLine(distanceText(place, from, text))}</p>
      )}
      {unreachable && (
        <p className="destination-problem" role="alert">
          {text.destinations.unreachableDestination}
        </p>
      )}
      {problem && (
        <p key={problem.id} className="destination-problem" role="status">
          {problem.text}
        </p>
      )}
      {directions === 'finding' && <p className="destination-away">{text.destinations.finding}</p>}
      {typeof directions === 'object' && directions !== null && (
        // The route in focus carries Go in its own row (owner 2026-10-21), moving to whichever is previewed.
        <div className="directions">
          {directions.routes.map((route, index) => (
            <div key={index} className="direction" data-picked={index === directions.picked || undefined}>
              <button type="button" className="direction-pick" onClick={() => pick(index)}>
                <span className="direction-time">{formatTripTime((route.seconds * MAP_SCALE) / 60, text)}</span>
                <span className="direction-detail">
                  {text.destinations.plans[route.plan]} · {formatTripDistance(route.length * MAP_SCALE, text.decimal)}
                </span>
              </button>
              {index === directions.picked && (
                <button type="button" className="direction-go" disabled={asking} onClick={start}>
                  {text.destinations.go}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {!(typeof directions === 'object' && directions !== null) && (
        <div className="destination-actions">
          {actions.map((action, index) => (
            <button
              key={action}
              type="button"
              className={index === 0 ? 'destination-action primary' : 'destination-action'}
              disabled={asking || directions === 'finding'}
              onClick={() => (action === 'go' ? offer() : ask(action))}
            >
              {text.destinations[action]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function FavoriteGlyph({ saved }: { saved: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"
        fill={saved ? 'currentColor' : 'none'}
      />
    </svg>
  )
}

/** How far a place is in a straight line, in the units the game's GPS gives distances in. */
function distanceText(place: Destination, from: [number, number], text: Strings): string {
  return formatTripDistance(distanceTo(place, from) * MAP_SCALE, text.decimal)
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Once the game has a stop: waits (a few seconds at most) for its new route, then says what the stop adds
 * (the game's own distance and time left, after less before), or that the new route doesn't pass it.
 */
async function stopAdded(
  place: Destination,
  before: { navigationDistance: number; navigationTime: number },
  text: Strings,
): Promise<string> {
  const plain = text.destinations.done.addStop
  const old = useLive.getState().route
  const until = performance.now() + 5000
  while (useLive.getState().route === old && performance.now() < until) await sleep(200)
  if (useLive.getState().route === old) return plain
  // The map draws the new route on its next frame, and the game's distance left follows within a second.
  await sleep(1200)
  const live = liveRouteProgress()
  if (live && placesAhead([place], live.spans, live.progress).length === 0) return text.destinations.notOnRoute
  const after = useLive.getState().telemetry
  if (!after || after.navigationDistance <= 0) return plain
  const metres = after.navigationDistance - before.navigationDistance
  const minutes = (after.navigationTime - before.navigationTime) / 60
  if (metres <= 0) return plain
  return text.destinations.stopAdds(
    formatTripDistance(metres, text.decimal),
    formatTripTime(Math.max(1, minutes), text),
  )
}

/** What the game's answer means for the player, when it wasn't done. */
function answerText(answer: RouteAnswer, text: Strings): string {
  switch (answer) {
    case 'alreadyThere':
      return text.destinations.alreadyThere
    case 'full':
      return text.destinations.full
    case 'onJob':
      return text.destinations.onJob
    case 'unsupported':
      return text.destinations.unsupported
    case 'noAnswer':
      return text.destinations.noAnswer
    case 'elevated':
      return text.destinations.elevated
    case 'noSuchNode':
    case 'unexpected':
    case 'done':
      return text.destinations.failed
  }
}

function BackGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 5 8 12l7 7" />
    </svg>
  )
}
