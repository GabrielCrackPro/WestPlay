import type { CustomWallpaper, IconSet, IconStyle } from './customize'
import type { AccentId } from './accent'
import type { Language } from '../cabin/state/strings'

/**
 * Messages from the WestPlay host to the cabin page (WebView2 web messages). Mirrors the Rust side:
 * `westplay_shared::Telemetry`, `westplay_shared::TruckInfo`, the screen layout the game draws WestPlay on
 * (an id from crates/shared/screen_layouts.txt), and the app's dev commands.
 */

export interface Telemetry {
  x: number
  y: number
  z: number
  /** Turns (0..1), 0 = north. */
  heading: number
  pitch: number
  roll: number
  /** Effective steering, -1 (full right) to 1 (full left), as the SCS telemetry channel reports it. */
  steering: number
  /** m/s, negative when reversing. */
  speed: number
  engineRpm: number
  gear: number
  displayedGear: number
  cruiseControlSpeed: number
  /** Litres. */
  fuel: number
  /** km. */
  fuelRange: number
  /** m / s / m/s (0 = no limit known). */
  navigationDistance: number
  navigationTime: number
  navigationSpeedLimit: number
  /** Minutes since day 0, 00:00 (day 0 is a Monday): the player's own time, which a job's times are in. */
  gameTime: number
  /** In a Convoy session, the session's time less the player's own, in-game minutes (0 out of one): the cab's
   * clock shows `gameTime` plus this ([`cabClock`]). */
  multiplayerTimeOffset: number
  localScale: number
  dashboardBacklight: number
  electricEnabled: boolean
  engineEnabled: boolean
  parkingBrake: boolean
  lowBeam: boolean
  highBeam: boolean
  /** Whether the hazard warning lights are on. */
  hazard: boolean
  leftBlinker: boolean
  rightBlinker: boolean
  paused: boolean
  /** The engine's coolant temperature, degrees Celsius (the SDK's water temperature). */
  coolantTemperature: number
  /** The engine's oil temperature, degrees Celsius. */
  oilTemperature: number
  /** The brake air tank's pressure, psi. */
  brakeAirPressure: number
  /** The brakes' temperature, degrees Celsius (the game's average for the truck). */
  brakeTemperature: number
  /** Wear of the engine, 0 (new) to 1 (worn out). */
  wearEngine: number
  /** Wear of the wheels, 0 (new) to 1 (worn out): the tires' own wear. */
  wearWheels: number
  /** Wear of the transmission, the cab and the chassis, 0 (new) to 1 (worn out). */
  wearTransmission: number
  wearCabin: number
  wearChassis: number
  /** The engine oil's pressure, psi. */
  oilPressure: number
  /** The battery's voltage, volts (about 24 at rest, 27 to 28 while charging). */
  batteryVoltage: number
  /** The AdBlue in the tank, litres (the SDK's `truck.adblue`), and whether the game warns it runs low. */
  adblue: number
  adblueWarning: boolean
  /** Average fuel consumption, litres per 100 km. */
  fuelAverage: number
  /** km. */
  odometer: number
  /** The retarder's level: 0 for off, up to the truck's steps. */
  retarderLevel: number
  /** Whether a trailer is hitched, and the wear of its wheels, 0 (new) to 1 (worn out). */
  trailerAttached: boolean
  /** First trailer's measured world pose; unavailable when the game SDK has no placement for it. */
  trailerPoseKnown: boolean
  trailerX: number
  trailerZ: number
  /** Turns (0..1), matching `heading`. */
  trailerHeading: number
  trailerWearWheels: number
  /** The game's own warnings, as the truck's dash shows them: battery not charging, oil pressure low, brake
   * air low, fuel low. */
  batteryWarning: boolean
  oilPressureWarning: boolean
  brakeAirWarning: boolean
  fuelWarning: boolean
  /** The game's own driver hours, in in-game minutes: until the next rest stop and until the next mandatory
   * break. -1 when the game has none to give (the profile's fatigue or mandatory-break simulation is off). */
  restStop: number
  mandatoryBreak: number
  /** Whether the parking lights, the beacon and the wipers are on. */
  parkingLight: boolean
  beacon: boolean
  wipers: boolean
  /** The trailer's body and chassis wear, 0 (new) to 1 (worn out), beside its wheels'. */
  trailerWearBody: number
  trailerWearChassis: number
}

/** The time the cab's clock shows (minutes since day 0, 00:00): the game's, or in a Convoy session the
 * session's, shifted by `shift` minutes, the time zone where the truck is with the profile's time zones on
 * (the cab's `clockShift`, cabin/state/timeZone.ts: an hour on in Finland, an hour back in the UK).
 * Everything shown as a time goes by it; whether a job is late, by `gameTime`. */
export function cabClock(telemetry: Telemetry, shift: number): number {
  // A telemetry without it (none sent yet) is out of a session.
  return telemetry.gameTime + (telemetry.multiplayerTimeOffset || 0) + shift
}

export interface TruckInfo {
  /** e.g. "daf" */
  brandId: string
  /** Display brand, localized by the game, e.g. "DAF". */
  brand: string
  /** Model id, e.g. "vehicle.daf.2021". */
  id: string
  /** Display model name, localized by the game, e.g. "XG+". */
  name: string
  /** The tank's capacity, litres (0 when the game hasn't said), and the fraction of it below which the game
   * warns of low fuel (0 when it hasn't said either). */
  fuelCapacity: number
  fuelWarningFactor: number
  /** The retarder's steps, 0 when the truck has none: its level's range. */
  retarderSteps: number
  /** Number of configured wheels and their position vectors in truck space. */
  wheelCount: number
  wheelPositions: number[][]
}

/** The trailer under the truck, as the game describes it (`westplay_shared::TrailerInfo`). */
export interface TrailerInfo {
  /** One is hitched (the game sends no attributes when none is). */
  attached: boolean
  /** Display brand and model, localized by the game, e.g. "SCS Trailer" and "Box". */
  brand: string
  name: string
  /** What it hangs as (`single`, `double`…) and carries (`dryvan`, `reefer`…). */
  chainType: string
  bodyType: string
  /** Its own plate. */
  plate: string
  wheelCount: number
  /** Configured wheel position vectors in trailer space. */
  wheelPositions: number[][]
}

/** The player's job (`westplay_shared::JobInfo`): names localized by the game. */
export interface JobInfo {
  /** There is a job. */
  active: boolean
  /** The cargo is on: delivering it (otherwise on the way to pick it up). */
  cargoLoaded: boolean
  /** A special transport (no companies). */
  special: boolean
  cargo: string
  /** kg. */
  cargoMass: number
  sourceCity: string
  sourceCompany: string
  destinationCity: string
  destinationCompany: string
  /** When the delivery window ends: minutes since day 0, 00:00 (as `Telemetry.gameTime`). */
  deliveryTime: number
  plannedDistanceKm: number
  income: number
}

/** Lifetime career totals read from the profile's latest game save, not live-drive telemetry. */
export interface CareerStats {
  profileName: string | null
  experiencePoints: number | null
  /** Metres, as stored by the game. */
  totalDistanceMeters: number | null
  totalFuelLitres: number | null
  /** Career-wide game-clock time across all game modes, seconds. */
  gameTimeSeconds: number | null
  /** Career-wide real-world play time across all game modes, seconds. */
  realTimeSeconds: number | null
  visitedCities: number | null
  cancelledJobs: number | null
}

/** What a keybind does: the music's volume a step up or down, or it paused or played on. */
export type KeybindAction = 'volumeUp' | 'volumeDown' | 'playPause'

/** The cabin voice assistant's state (`westplay_host::voice`). */
export type VoiceState = 'idle' | 'listening' | 'processing' | 'result' | 'error'

/** A station of the game's own radio list (`live_streams.sii`): the game's words for it, and its stream. */
export interface RadioStation {
  name: string
  /** The game's genre, as its list has it ('' when it has none). */
  genre: string
  /** The game's language, as its list has it ('' when it has none). */
  language: string
  /** kbit/s (0: not said). */
  bitrate: number
  url: string
}

/** One of the truck's speakers, as `cab_sound.js` places it (cab space, metres): its band, its level and how much
 * later it plays (ms). */
export interface Speaker {
  at: [number, number, number]
  /** Hz: from `band[0]` up to `band[1]` (0: no limit that way). */
  band: [number, number]
  /** dB. */
  level: number
  /** ms. */
  delay: number
  /** Which side of the stereo image it carries. */
  channel?: 'left' | 'right' | 'both'
}

/** The phone paired with the PC (`westplay_link::Device`): its name, and the battery as it last said. */
export interface PhoneDevice {
  name: string
  model?: string
  /** Percent. */
  battery?: number
  charging?: boolean
  /** The Bridge app's version, when the phone says (older ones don't). */
  appVersion?: string
}

/** One notification on the phone (`westplay_link::Notification`), as Android's listener gives it. */
export interface PhoneNotificationAction {
  label: string
  /** Whether the button takes typed text (a reply). */
  reply?: boolean
}

export interface PhoneNotification {
  /** One post's id: the package, Android's id and its post time. The same notification can be posted more than
   * once, and each post comes with its own id. */
  id: string
  package: string
  /** The app's own name, as the phone shows it. */
  app: string
  /** The app's own icon, as a `data:` URL (PNG), when the phone sent one. */
  icon?: string
  title?: string
  text?: string
  /** When it was posted (Unix seconds). */
  time?: number
  ongoing: boolean
  /** Whether Android lets the player dismiss it. */
  clearable?: boolean
  /** Android's group key, when the app groups this notification with others. */
  group?: string
  /** Android's category (`msg`, `call`, `alarm`, …), when it gives one. */
  category?: string
  /** Android's priority, -2 (low) to 2 (high). */
  priority?: number
  /** The notification's buttons ("Reply", "Mark as read", …); missing when it has none. */
  actions?: PhoneNotificationAction[]
}

/** One contact on the phone (`westplay_link::Contact`). */
export interface PhoneContact {
  id: string
  name: string
  numbers: string[]
  /** A `data:` URL of the contact's photo, when it has one. */
  photo?: string
}

/** One call in the phone's log (`westplay_link::Recent`). */
export interface PhoneRecent {
  id: string
  number: string
  /** The name the phone has for that number, when it has one. */
  name?: string
  /** What the call was: taken, made, missed, or one Android doesn't name. */
  kind: 'incoming' | 'outgoing' | 'missed' | 'other'
  /** When it came or was made (Unix seconds). */
  time: number
  /** How long it lasted, in seconds (0 for one that never connected). */
  duration: number
}

/** What is playing, as the cabin's Now Playing sees it: one line for the cluster. */
export interface NowPlayingInfo {
  title: string
  artist: string
  playing: boolean
  /** The current track's cover, when album art is enabled and the source has one. */
  artwork?: string | null
  /** Which player it comes from (`spotify`, `appleMusic`, `youtubeMusic`, `video`, `radio`): the cluster draws its
   * own icon for it, so the dash says where the sound is coming from as the screen does. */
  app?: string | null
  /** How far into the track the player was (seconds) when it last spoke, and when that was (Unix ms): the ports
   * below are the dash's copy of it, and it runs the position on from there with its own clock — the cab sends a
   * track once, not a tick a second. */
  position?: number | null
  at?: number | null
  /** The track's length, seconds; `null` where the player reports none (a stream, the game's radio). */
  duration?: number | null
}

/** A call on the phone (`westplay_link::Call`). */
export interface PhoneCall {
  id: string
  state: 'idle' | 'ringing' | 'offHook'
  number?: string
  name?: string
  /** When it began ringing or was answered (Unix seconds). */
  startedAt?: number
}

/** Everything the cab knows of the paired phone (`westplay_host::phone::Phone`), sent whole whenever it changes.
 * Where the phone pairs is the companion's (`Status.phone`): the cab is only ever given the phone's content. */
export interface PhoneState {
  connected: boolean
  /** Whether the address book or the call log has arrived since the phone connected: an empty list before then is
   * "not here yet", and the app says so rather than "nothing". */
  ready: boolean
  device: PhoneDevice | null
  notifications: PhoneNotification[]
  contacts: PhoneContact[]
  /** The phone's call log, newest first. */
  recents: PhoneRecent[]
  call: PhoneCall | null
}

/** What the cab asks of the phone (`westplay_link::Command`). */
export type PhoneCommand =
  | { action: 'sync' }
  | { action: 'dismiss'; id: string }
  | { action: 'action'; id: string; index: number }
  | { action: 'dial'; number: string }
  | { action: 'answer' }
  | { action: 'end' }
  | { action: 'sms'; number: string; body: string }
  | { action: 'reply'; id: string; text: string }

/**
 * The cabin's power sequence as it stands: which phase Cabin Play's screen is in (`state/power.ts`), and when that
 * phase began on the machine's clock (`Date.now()`, the one both WebViews share — each page's `performance.now()`
 * is its own). The cabin's page owns this sequence; the cluster's page is told it, so the two screens boot as one.
 */
export interface CabinPower {
  phase: 'off' | 'splash' | 'connecting' | 'on'
  /** `Date.now()` when the phase began. */
  since: number
}

export type HostMessage =
  | { type: 'telemetry'; data: Telemetry }
  /** The cabin's power phase, for the cluster's boot (`CabinPower`). Sent by the host only to the cluster's page. */
  | ({ type: 'power' } & CabinPower)
  | { type: 'truck'; data: TruckInfo }
  | { type: 'job'; data: JobInfo }
  | { type: 'trailer'; data: TrailerInfo }
  | { type: 'career'; data: CareerStats }
  /** `null` until the game has drawn a WestPlay screen. Checked against the known ids on arrival. */
  | { type: 'screen'; layout: string | null }
  /** The settings the page applies: whether the truck's own strip stays beside WestPlay
   * (`westplay_host::settings::TruckStrip`), the wallpaper (`null`: none chosen yet) and the player's icon set
   * (`null`: WestPlay's own). Sent as the page loads and whenever they change. */
  | {
      type: 'settings'
      truckStrip: string
      wallpaper?: string | null
      iconSet?: string | null
      /** Light or dark icons, or as the screen is (`IconStyle`). */
      iconStyle?: string
      /** The player's own tone curve (Settings › Equalizer), and whether it plays (Custom) or not (Recommended). */
      equalizer?: Equalizer
      equalizerCustom?: boolean
      /** Whether the cabin voice assistant's button and hotkey are live, and the chord it listens for. */
      voiceEnabled?: boolean
      voiceKey?: string
      /** Whether the background wake phrase listens (Settings › Voice Assistant). */
      voiceWake?: boolean
      /** Whether the cab comes back where the last launch left it (the screen and app it was in), the companion's
       * switch. Off, Cabin Play opens on the Dashboard. */
      resume?: boolean
      /** Driver profiles from the companion, so the cabin shows the same profile, with their settings snapshots. */
       profiles?: { id: string; name: string; picture?: string; settingsSnapshot?: Record<string, unknown> }[]
      /** The active profile id from the companion. */
      currentProfileId?: string
      /** The app-wide primary accent selected in Cabin Settings. */
      primaryAccent?: AccentId
    }
  /** The player's own wallpapers and icon sets (shared/customize.ts), their files at `CABIN_FILES`. */
  | { type: 'customize'; wallpapers: CustomWallpaper[]; iconSets: IconSet[] }
  /** The stations of the game's own radio list (`live_streams.sii`, its Documents folder), as the host read them:
   * sent as the page loads, and whenever the app asks again (`radioStations`). None when there's no list. */
  | {
      type: 'radio'
      stations: RadioStation[]
      /** This PC's door to the stations' streams (`http://127.0.0.1:…`): the page plays each through it, so the
       * truck's speakers can hear it. `null` when this PC has no door (the page plays them itself). */
      proxy?: string | null
    }
  /** The truck's speakers and the driver's head, for the cab page's own sound (the Radio app): what the players'
   * pages get, so a station is heard from the cab's speakers as their music is, and silent outside it. */
  | {
      type: 'cabSound'
      speakers: Speaker[] | null
      head: { x: number; y: number; z: number; heading: number; pitch: number } | null
      outside: boolean
      /** How far the camera is outside the cab, metres. */
      distance: number
      equalizer: Equalizer
    }
  /** The music's spectrum as it plays, while the page asks for it (`spectrum`): bars from the lows to the
   * highs, spaced by octaves, each 0 (silent) to 255; all 0 when it stops. */
  | { type: 'spectrum'; bars: number[] }
  /** Whether the game's camera is outside the cab: everything CabinPlay plays (the music, its presses, the GPS
   * voice) is the cab's, and is heard in it only. */
  | { type: 'camera'; outside: boolean }
  /** The player's regional units in the game (Options › Interface › Regional Settings), read from the profile:
   * its "Use miles", and whether the game is ATS's (the US's miles and gallons) or ETS2's (the UK's). */
  | { type: 'units'; miles: boolean; american: boolean }
  /** The player's clock in the game (Options › Gameplay › "24-hour clock notation"), read from the profile: false
   * when the game draws its clocks in 12 hours with AM and PM. */
  | { type: 'clock'; clock24: boolean }
  /** Whether the host draws the screen's cursor (into the frames the game takes, where the mouse is at once), or
   * the page draws its own (crates/host cursor.rs). */
  | { type: 'cursor'; host: boolean }
  /** The cities whose garages the player owns, and their headquarters', from their latest save. */
  | { type: 'garages'; owned: string[]; headquarters: string | null }
  /** The game's answer to the page's `route` request `id`. */
  | { type: 'routeAnswer'; id: number; answer: RouteAnswer }
  /** WestPlay's own routes for the page's `routes` request `id` (none: no road graph, or no way there). */
  | { type: 'routes'; id: number; routes: PlannedRoute[] }
  /** Whether the game's GPS follows the route picked (`follow` request `id`): `answer` "ownWay" when the
   * game takes another way however held, else the game's answer. */
  | { type: 'followed'; id: number; follows: boolean; answer: string }
  /** What stopping at each place of the page's `detours` request `id` adds to the trip (seconds on the map's
   * ground, in the order asked; `null`: not known). */
  | { type: 'detours'; id: number; seconds: (number | null)[] }
  /** What the player typed on their own keyboard, oldest first (a paste comes as its text). */
  | { type: 'typed'; events: TypedEvent[] }
  /** Whether the player's own keyboard types into the field selected. */
  | { type: 'typingState'; state: TypingState }
  /** Whether the player plays on a map by HVT, which WestPlay doesn't allow; and the game's language. */
  | { type: 'mapBlock'; hvt: boolean; language: string | null }
  /** The game's language on its own (its `g_lang_init`, e.g. `tr_tr`; `null` until the host has read it): the
   * cluster's page has its own copy of the store and no use for the map restriction above, so it is told just
   * this — its words, its readings and its page's language are the cabin's. */
  | { type: 'language'; language: string | null }
  /** Whether the player's profile has the game's time zones on (its clock the time where the truck is). */
  | { type: 'timeZones'; on: boolean }
  /** The game's GPS route: its map nodes in order, `[x, z, forward x, forward z, distance left]` (metres;
   * the road's direction, either way along it; the distance left from the node to the destination, as the
   * game counts distances). `null` without a route. */
  | { type: 'route'; id: number | null; nodes: [number, number, number, number, number][] | null }
  /** The ways through the route's junctions (the junction's own lanes, from the game's files): each from
   * the node it starts at to the next, as `[x, z]` points; and the turns there, by the same node: the
   * turn (`right`, `exit-left`, `roundabout`…), its angle (degrees, right positive) and a roundabout's
   * exit; and how far to the right of its way the route runs at its nodes on roads (metres: on the
   * carriageway it drives on, where a road is drawn as two), by node. */
  | {
      type: 'routePaths'
      id: number
      paths: [number, [number, number][]][]
      maneuvers: [number, string, number, number | null][]
      shifts: [number, number][]
    }
  /** The truck's progress along the route: the index of the map node ahead of it. */
  | { type: 'routeNext'; next: number }
  /** Open (or close) WestPlay on the truck's screen: the companion window's switch. */
  | { type: 'westplay'; open: boolean }
  /** The game's weather (`null` when it can't be read: no game, or a game version whose weather the host
   * doesn't know). */
  | { type: 'weather'; weather: GameWeather | null }
  /** How YouTube's player plays (`null`: YouTube isn't running). */
  | { type: 'youtube'; state: YouTubeState | null }
  /** YouTube's answer to the page's question `id` (a `youtube` command with an `id`). */
  | ({ type: 'youtubeAnswer'; id: number } & YouTubeAnswer)
  /** Whether the game's window shows (`false`: minimised, or on another desktop; in front or not: Lossless
   * Scaling's window is in front of it). */
  | { type: 'gameShown'; shown: boolean }
  /** The player's stops along the route `id`: their map nodes' indices in it, ascending (not WestPlay's own
   * waypoints, nor the destination). */
  | { type: 'routeStops'; id: number | null; stops: number[] }
  /** The game's menu gone while it's still paused: its still picture before the truck moves on. */
  | { type: 'menuGone'; gone: boolean }
  /** A keybind of the player's (the companion's Controls), pressed in the game. */
  | { type: 'keybind'; action: KeybindAction }
  /** The voice assistant: listening, what it heard, or why it couldn't. */
  | { type: 'voice'; state: VoiceState; transcript?: string; error?: string }
  /** A spoken confirmation as base64 WAV, made by the host for the cab's own speakers. */
  | { type: 'voiceAudio'; audio: string }
  /** The player's push-to-talk chord was pressed, or the wake phrase was heard. */
  | { type: 'voiceHotkey' }
  /** Whether the game runs. As it closes, the host closes the web players; the page powers off and forgets
   * its last telemetry. */
  | { type: 'game'; running: boolean }
  /** Whether the game runs under TruckersMP (the page shows its other players, from TruckersMP's map feed). */
  | { type: 'truckersmp'; on: boolean }
  /** Under TruckersMP, the players around the player from its SDK (the plugin's): its game server's id, the
   * player's own number on it, and each other player's number, world x and z (m) and heading (turns); `null`s
   * and none when there are none to tell. */
  | { type: 'nearby'; server: number | null; local: number | null; players: [number, number, number, number][] }
  /** Whether YouTube is signed in, and the picture to show for the player: nothing else of the account. */
  | { type: 'youtubeAccount'; signedIn: boolean; avatar: string | null }
  /** Whether Google's sign-in window is open on the PC's desktop. */
  | { type: 'youtubeSignIn'; open: boolean }
  /** The map the cab shows: its folder in WestPlay's maps (served at `https://westplay.maps/`), and when it
   * was built; `null` for none (none built yet). */
  | { type: 'map'; folder: string | null; built: number | null }
  /** Spotify's web player: whether it's signed in and playing (`null`: not running), and whether its sign-in
   * window is open on the PC's desktop. Nothing else of the account. */
  | { type: 'spotify'; signedIn: boolean | null; playing: boolean | null; signingIn: boolean }
  /** Spotify's answer to the Spotify app's question `id` (`failed`: Spotify didn't answer). */
  | ({ type: 'spotifyAnswer'; id: number; failed?: boolean } & Partial<SpotifyAnswers>)
  /** What Spotify plays (on WestPlay, or elsewhere on the account through Spotify Connect); `null`: nothing. */
  | { type: 'spotifyPlayback'; playback: SpotifyPlayback | null }
  /** Apple Music's web player: whether it's signed in and playing (`null`: not running), and whether its
   * sign-in window is open on the PC. */
  | {
      type: 'appleMusic'
      signedIn: boolean | null
      playing: boolean | null
      signingIn: boolean
      /** The account's picture (its Apple Music profile's), if it has one. */
      avatar: string | null
    }
  /** Apple Music's answer to the Music app's question `id` (`failed`: Apple Music didn't answer). */
  | ({ type: 'appleMusicAnswer'; id: number; failed?: boolean } & Partial<AppleMusicAnswers>)
  /** What Apple Music plays; `null`: nothing. */
  | { type: 'appleMusicPlayback'; playback: AppleMusicPlayback | null }
  /** YouTube Music's web player: whether it's signed in and playing (`null`: not running), whether its sign-in
   * window is open on the PC, and the account's picture (Google's). YouTube's sign-in: they share it. */
  | {
      type: 'youtubeMusic'
      signedIn: boolean | null
      playing: boolean | null
      signingIn: boolean
      avatar: string | null
    }
  /** YouTube Music's answer to the app's question `id` (`failed`: YouTube Music didn't answer). */
  | ({ type: 'youtubeMusicAnswer'; id: number; failed?: boolean } & Partial<YouTubeMusicAnswers>)
  /** What YouTube Music plays; `null`: nothing. */
  | { type: 'youtubeMusicPlayback'; playback: YouTubeMusicPlayback | null }
  /** The paired phone: whether it's connected, its notifications, contacts and call, and the pairing to show
   * when it isn't connected. Sent whole as the page loads and whenever the phone says something. */
  | { type: 'phone'; state: PhoneState }
  /** The phone's notifications alone: what changes far more often than the rest of its state, which the page is
   * never sent again for a notification's sake. `backlog`: the phone's whole list as it connects or syncs, not a
   * post to announce. */
  | { type: 'phoneNotes'; notifications: PhoneNotification[]; backlog?: boolean }
  /** A command the phone couldn't do, in its own words: its dialer refused, the call wouldn't end, or no phone is
   * connected at all. */
  | { type: 'phoneError'; error: string }
  /** What the cab's Now Playing has, for the cluster's one-line player (`null`: nothing loaded). */
  | { type: 'nowPlaying'; data: NowPlayingInfo | null }

/** The game's weather: the one there is and the one it's turning to (the same once it has); in game minutes,
 * how long until the game changes it next; and how wet the roads are, percent. Each of the last two `null`
 * (or missing, from an older host) when the host can't read it. */
export interface GameWeather {
  now: Sky
  coming: Sky
  changeIn?: number | null
  wetness?: number | null
}

/** One of the game's two weathers. */
export type Sky = 'clear' | 'rain'

/** Messages from the cabin page to the host. */
/** The players' tone controls, as a car stereo's: bass, mid and treble, in dB each (`EQUALIZER_MOST` either way;
 * the host's `speakers::Equalizer`). */
export interface Equalizer {
  bass: number
  mid: number
  treble: number
}

export const EQUALIZER_BANDS = ['bass', 'mid', 'treble'] as const satisfies readonly (keyof Equalizer)[]

/** How far each band goes, dB (the host's `Equalizer::MOST`). */
export const EQUALIZER_MOST = 6

export const FLAT: Equalizer = { bass: 0, mid: 0, treble: 0 }

/** The tone as the host may send it: each band a whole number of dB within the range (anything else flat). */
export function toEqualizer(value: unknown): Equalizer {
  const told = (value ?? {}) as Partial<Record<keyof Equalizer, unknown>>
  const band = (db: unknown) =>
    typeof db === 'number' && Number.isFinite(db)
      ? Math.max(-EQUALIZER_MOST, Math.min(EQUALIZER_MOST, Math.round(db)))
      : 0
  return { bass: band(told.bass), mid: band(told.mid), treble: band(told.treble) }
}

export type PageMessage =
  | { type: 'ready' }
  /** The cabin's power phase, as its page goes through it: the host passes it on to the cluster's page (`power`),
   * which boots on it. Posted as the page connects and at every phase change. */
  | ({ type: 'power' } & CabinPower)
  /** A startup stage reached (the boot screens shown), for the host's startup log. */
  | { type: 'startup'; stage: string }
  /** Whether WestPlay is open on the truck's screen (or the truck's original screen shows): posted as the
   * page connects and whenever it changes, for the companion window. */
  | { type: 'westplay'; open: boolean }
  /** The wallpaper chosen in Settings (wallpapers.ts), kept with WestPlay's settings (the companion's too). */
  | { type: 'wallpaper'; id: string }
  /** The app icons chosen in Settings › App Icons: the player's set by name (`null`: Cabin Play's own), and
   * which of its looks shows. Kept the same way as the wallpaper (the companion's Customize sees it). */
  | { type: 'icons'; iconSet: string | null; iconStyle: IconStyle }
  /** The Vehicle Bar (the truck's strip) kept or not, chosen in Settings › Appearance, kept the same way. */
  | { type: 'truckStrip'; strip: 'auto' | 'off' }
  /** The app-wide primary accent, selected in Settings › Appearance and shared with the companion. */
  | { type: 'primaryAccent'; accent: AccentId }
  /** The players' tone, set in Settings › Equalizer: the player's curve, and whether it plays (Custom) or the
   * speakers as tuned (Recommended); kept with WestPlay's settings and played by every player. */
  | ({ type: 'equalizer'; custom: boolean } & Equalizer)
  /** The music's spectrum wanted (Settings › Equalizer open) or not: the host answers `spectrum` as it plays. */
  | { type: 'spectrum'; on: boolean }
  /** The game's radio list read again (the Radio app opened, or Refresh): the host answers `radio`. */
  | { type: 'radioStations' }
  /** The cabin's Now Playing, for the cluster's one-line player: the host passes it on (`nowPlaying`). */
  | { type: 'nowPlaying'; playing: NowPlayingInfo | null }
  /** Whether what's under the cursor is light: the host draws it dark there. */
  | { type: 'cursorLight'; light: boolean }
  /** A change to the game's GPS route (Maps' search), at a map node (its uid, hex) for going or adding a
   * stop; the host answers with `routeAnswer` and the same `id`. */
  | { type: 'route'; id: number; action: RouteAction; node?: string }
  /** The routes to a map node (its uid, hex) from where the truck is, to offer before Go (Directions). */
  | { type: 'routes'; id: number; node: string }
  /** Go along the route at `index` of those offered for `routes` request `id`: the host hands it to the
   * game's GPS and answers `followed`. */
  | { type: 'follow'; id: number; index: number }
  /** What stopping at each of these map nodes (uids, hex) would add to the trip the game's route makes. */
  | { type: 'detours'; id: number; nodes: string[] }
  /** The text field selected, a number that changes with every selection (0: none), for the player's own
   * keyboard to type into while the truck stands still. */
  | { type: 'typing'; selection: number }
  /** A command for YouTube's player, or a question for YouTube (answered with `youtubeAnswer`). */
  | { type: 'youtube'; command: YouTubeCommand }
  /** A command for Spotify's web player (`westplay_host::spotify::Command`): `show` places it, in the frame's
   * pixels, where the Spotify app cuts the page open. */
  | { type: 'spotify'; command: SpotifyCommand }
  /** A command for Apple Music's web player (`westplay_host::apple_music::Command`). */
  | { type: 'appleMusic'; command: AppleMusicCommand }
  /** A command for YouTube Music's web player (`westplay_host::youtube_music::Command`). */
  | { type: 'youtubeMusic'; command: YouTubeMusicCommand }
  /** A command for WhatsApp's web app (`westplay_host::whatsapp::Command`). */
  | { type: 'whatsapp'; command: WhatsAppCommand }
  /** A command for the paired phone (`westplay_link::Command`): sync, dismiss a notification, dial, answer or
   * end a call. */
  | { type: 'phone'; command: PhoneCommand }
  /** One utterance for the host's Windows speech recogniser, with the names the cab knows. */
  | {
      type: 'voice'
      command: 'start'
      contacts: string[]
      places: string[]
      apps: string[]
      /** The cabin's language, so Windows listens in it when its speech pack is installed. */
      language: 'en' | 'tr' | 'es'
    }
  /** Puts the voice panel away, and stops the recogniser waiting for speech. */
  | { type: 'voice'; command: 'cancel' }
  /** A confirmation for the host to speak through the cab's own speakers. */
  | { type: 'voiceSpeak'; text: string; language: 'en' | 'tr' | 'es' }
  /** The cabin's voice assistant switch, kept with the player's settings. */
  | { type: 'voiceEnabled'; on: boolean }
  /** Whether the background wake phrase listens, kept with the player's settings. */
  | { type: 'voiceWake'; on: boolean }
  /** The truck's name and the cabin's language the wake phrase follows, sent as they change. */
  | { type: 'voiceWakePhrase'; brand: string; language: 'en' | 'tr' | 'es' }

/** What the Spotify app asks of Spotify's web player (`westplay_host::spotify::Command`), run hidden by the
 * host: its sign-in, a question (answered with `spotifyAnswer` and the same `id`), and the player's controls
 * (`play` with a context plays it, from `track`; without, it plays on). */
export type SpotifyCommand =
  /** Run (hidden), saying whether it's signed in (the Spotify app opened). */
  | { action: 'start' }
  | { action: 'signIn' }
  | { action: 'signUp' }
  | { action: 'signOut' }
  | { action: 'ask'; id: number; question: SpotifyQuestion }
  | { action: 'play'; context?: string; track?: string }
  | { action: 'pause' }
  | { action: 'next' }
  | { action: 'previous' }
  | { action: 'seek'; seconds: number }
  /** The playing device's volume (Spotify's own), 0 to 100. */
  | { action: 'volume'; percent: number }
  /** The cab's fade, in the page's own player: its volume times `level` (0 to 1; 1, as Spotify has it). */
  | { action: 'fade'; level: number }
  | { action: 'shuffle'; on: boolean }
  | { action: 'repeat'; mode: SpotifyRepeat }
  /** Into Liked Songs or Your Library (`on`), or out of it. */
  | { action: 'save'; uri: string; on: boolean }

export type SpotifyRepeat = 'off' | 'all' | 'one'

/** What a row, a card or a shortcut shows: under its name, a card shows its description (or who it's by), a
 * row what it is and who it's by ("Playlist • Spotify", built in the cab's language). A song as a card (Home's
 * Trending songs) plays from its album (`context`). */
export interface SpotifyItem {
  uri: string
  kind: 'playlist' | 'album' | 'artist' | 'show' | 'liked' | 'track'
  name: string
  /** The playlist's owner, the album's artists, the podcast's publisher, the song's artists ("" for an
   * artist). */
  by: string
  description: string
  /** Liked Songs' count (its row says it in place of an owner). */
  songs?: number
  image: string | null
  /** The cover's own colour (Spotify extracts one for every image): pages and the player are washed in it. */
  color: string
  pinned?: boolean
  downloaded?: boolean
  /** In Your Library (Spotify says, signed in). */
  saved?: boolean
  /** A song's album. */
  context?: string
}

export interface SpotifyArtistName {
  uri: string
  name: string
}

export interface SpotifyTrack {
  uri: string
  name: string
  artists: SpotifyArtistName[]
  album: { uri: string; name: string }
  image: string | null
  color: string
  /** Seconds. */
  duration: number
  explicit: boolean
  /** In Liked Songs (Spotify says, signed in). */
  saved?: boolean
}

/** A playlist's or album's page. */
export interface SpotifyCollection {
  item: SpotifyItem
  description: string
  /** "Spotify", or the album's artist; and an album's year. */
  owner: string
  year: number | null
  tracks: SpotifyTrack[]
  /** Where its songs go on, while there are more than these: asked as the question's `more`. */
  more?: string
}

export interface SpotifyArtist {
  item: SpotifyItem
  listeners: number
  verified: boolean
  popular: SpotifyTrack[]
  releases: SpotifyItem[]
}

/** Home: Spotify's chips (each a facet of Home, its own words), its shortcuts, and its shelves. */
export interface SpotifyHome {
  chips: { id: string; label: string }[]
  shortcuts: SpotifyItem[]
  /** Its shelves; `recent`: Spotify's Recently played. */
  sections: { title: string; items: SpotifyItem[]; recent?: boolean }[]
}

export interface SpotifyCategory {
  name: string
  color: string
  /** A cover leaning in its corner, as Spotify's tiles have. */
  cover: SpotifyItem | null
}

export interface SpotifyResults {
  top: SpotifyItem | null
  /** The top result when it's a song. */
  topTrack: SpotifyTrack | null
  tracks: SpotifyTrack[]
  artists: SpotifyItem[]
  playlists: SpotifyItem[]
  albums: SpotifyItem[]
}

/** What the Spotify app asks Spotify: Home (a facet of it, `''` for all; the player's own signed in,
 * Spotify's public one otherwise), Your Library, Browse all, a search, a playlist's or album's page, an
 * artist's. */
export type SpotifyQuestion =
  | { ask: 'home'; facet: string; signedIn: boolean }
  | { ask: 'lyrics'; uri: string }
  | { ask: 'library' }
  | { ask: 'browse' }
  | { ask: 'search'; query: string }
  | { ask: 'collection'; uri: string; more?: string }
  | { ask: 'artist'; uri: string }

/** Each question's answer, by the question. */
export interface SpotifyAnswers {
  home: SpotifyHome
  library: SpotifyItem[]
  browse: SpotifyCategory[]
  search: SpotifyResults
  collection: SpotifyCollection
  artist: SpotifyArtist
  lyrics: Lyrics
}

/** What Spotify plays: the song, where it plays from, how far (seconds, as the host said it), the options,
 * and the songs to come. */
export interface SpotifyPlayback {
  track: SpotifyTrack | null
  context: { uri: string; name: string; kind: SpotifyItem['kind'] } | null
  playing: boolean
  position: number
  duration: number
  shuffle: boolean
  repeat: SpotifyRepeat
  /** The playing device's volume, 0 to 1 (`null`: none Spotify can set). */
  volume: number | null
  /** Playing on WestPlay's own device, not another of the account's (a phone); missing: taken as here. */
  here?: boolean
  next: SpotifyTrack[]
}

/** What the Music app asks of Apple Music's web player (`westplay_host::apple_music::Command`), run hidden by
 * the host: its sign-in (MusicKit's own window, on the PC), a question (answered with `appleMusicAnswer` and
 * the same `id`), and the player's controls. Ids are Apple Music's type and its own id: `albums:1440…`. */
export type AppleMusicCommand =
  /** Run (hidden), saying whether it's signed in (the Music app opened). */
  | { action: 'start' }
  | { action: 'signIn' }
  | { action: 'signOut' }
  | { action: 'ask'; id: number; question: AppleMusicQuestion }
  /** An album, playlist, station, artist or song (`id`), or a list of songs (`songs`), from `index`; with
   * neither, play on. */
  | { action: 'play'; id?: string; songs?: string[]; index?: number; shuffle?: boolean }
  | { action: 'pause' }
  | { action: 'next' }
  | { action: 'previous' }
  | { action: 'seek'; seconds: number }
  | { action: 'volume'; percent: number }
  | { action: 'shuffle'; on: boolean }
  | { action: 'repeat'; mode: AppleMusicRepeat }
  /** A song of the queue, `offset` songs on. */
  | { action: 'jump'; offset: number }
  | { action: 'favorite'; id: string; on: boolean }
  | { action: 'add'; id: string }

export type AppleMusicRepeat = 'off' | 'all' | 'one'
export type AppleMusicShelf = 'recent' | 'playlists' | 'artists' | 'albums' | 'songs'

/** A card or row: what it is, its name, who it's by (an album's artist, a playlist's curator, a station's
 * tagline), Apple's editors' note, its cover (and a wide picture, Apple's editors' own) and the cover's
 * colour. */
export interface AppleMusicItem {
  id: string
  /** A folder: of the Library's playlists. */
  kind: 'album' | 'playlist' | 'artist' | 'station' | 'song' | 'curator' | 'folder'
  name: string
  by: string
  note: string
  image: string | null
  wide: string | null
  color: string
  explicit: boolean
  /** A live station (Apple Music 1…). */
  live: boolean
  /** A big card's label ("UPDATED PLAYLIST"). */
  label?: string
  /** A favourite (the Library's lists say). */
  favorite?: boolean
}

export interface AppleMusicTrack {
  id: string
  name: string
  artist: string
  album: string
  albumId: string | null
  artistId: string | null
  image: string | null
  color: string
  /** Seconds. */
  duration: number
  explicit: boolean
  /** Its number on its album. */
  number: number | null
  /** A favourite (Apple Music says, signed in, for the song playing). */
  favorite?: boolean
}

export interface AppleMusicSection {
  title: string
  /** Big cards with the editors' pictures, a shelf of covers, what was played lately, or songs. */
  style: 'hero' | 'shelf' | 'recent' | 'songs'
  items: AppleMusicItem[]
  songs: AppleMusicTrack[]
}

/** Home, New, Radio or a category's page. */
export interface AppleMusicPage {
  sections: AppleMusicSection[]
}

export interface AppleMusicCollection {
  item: AppleMusicItem
  description: string
  genre: string
  year: number | null
  tracks: AppleMusicTrack[]
}

export interface AppleMusicArtist {
  item: AppleMusicItem
  top: AppleMusicTrack[]
  sections: AppleMusicSection[]
}

export interface AppleMusicResults {
  top: AppleMusicItem[]
  songs: AppleMusicTrack[]
  artists: AppleMusicItem[]
  albums: AppleMusicItem[]
  playlists: AppleMusicItem[]
  stations: AppleMusicItem[]
}

export interface AppleMusicLibrary {
  items: AppleMusicItem[]
  songs: AppleMusicTrack[]
  /** The sorts the list has (Apple Music's own, named in the cab's language; a playlist's unnamed: the cab
   * names them), and the one it's in. */
  sorts: { id: string; label: string }[]
  sort: string | null
}

/** What the Music app asks Apple Music: Home (signed in), New, Radio, Search's categories, a category's page,
 * a search, an album's or playlist's page, an artist's, a list of the Library. */
export type AppleMusicQuestion =
  | { ask: 'home' }
  | { ask: 'new' }
  | { ask: 'radio' }
  | { ask: 'browse' }
  | { ask: 'curator'; id: string }
  | { ask: 'search'; query: string }
  | { ask: 'collection'; id: string }
  | { ask: 'artist'; id: string }
  | { ask: 'library'; shelf: AppleMusicShelf; sort?: string; folder?: string; language?: Language }
  | { ask: 'lyrics'; id: string }

export interface AppleMusicAnswers {
  home: AppleMusicPage
  new: AppleMusicPage
  radio: AppleMusicPage
  browse: AppleMusicItem[]
  curator: AppleMusicPage
  search: AppleMusicResults
  collection: AppleMusicCollection
  artist: AppleMusicArtist
  library: AppleMusicLibrary
  lyrics: Lyrics
}

/** A song's words, as Apple Music and Spotify answer them (`westplay_host::lyrics::Lyrics`): line by line with
 * when each is sung (`synced`; seconds, `end` 0: until the next), where a stanza starts, where they're from
 * (Spotify's provider, Apple Music's songwriters), Spotify's colours for them, and whether they're written
 * right to left. No lines: no words for the song. */
export interface Lyrics {
  synced: boolean
  lines: { start: number; end: number; text: string; stanza?: boolean }[]
  provider?: string
  writers?: string[]
  colors?: { background: string; text: string; highlight: string }
  rtl?: boolean
}

/** What Apple Music plays: the song, where from (as the app asked for it), how far (seconds), whether it's
 * the song's 90-second preview (signed out, or no subscription), the options, the volume and what's next. */
export interface AppleMusicPlayback {
  track: AppleMusicTrack | null
  context: { id: string; name: string; kind: AppleMusicItem['kind'] } | null
  playing: boolean
  /** Playing as asked, its sound not come yet (loading, waiting for its stream, seeking): its time still. */
  loading?: boolean
  position: number
  duration: number
  preview: boolean
  shuffle: boolean
  repeat: AppleMusicRepeat
  /** The page's player's volume, 0 to 1. */
  volume: number | null
  next: AppleMusicTrack[]
}

/** What the YouTube Music app asks of YouTube Music's web player (`westplay_host::youtube_music::Command`), run
 * hidden by the host: its sign-in (Google's, YouTube's own: they share it), a question (answered with
 * `youtubeMusicAnswer` and the same `id`), the language it answers in, and the player's controls (`play` with
 * `watch` plays it; without, it plays on). */
export type YouTubeMusicCommand =
  | { action: 'start' }
  | { action: 'signIn' }
  | { action: 'signOut' }
  | { action: 'ask'; id: number; question: YouTubeMusicQuestion }
  | { action: 'language'; code: 'en' | 'tr' }
  | { action: 'play'; watch?: YouTubeMusicWatch }
  | { action: 'pause' }
  | { action: 'next' }
  | { action: 'previous' }
  | { action: 'seek'; seconds: number }
  | { action: 'volume'; percent: number }
  | { action: 'shuffle'; on: boolean }
  | { action: 'repeat'; mode: YouTubeMusicRepeat }
  /** The queue's song at `index` (its place in the whole queue). */
  | { action: 'jump'; index: number }
  | { action: 'like'; video: string; like: YouTubeMusicRating }
  /** A song into the queue: right after the one playing (`next`), or at its end. */
  | { action: 'queue'; video: string; next: boolean }
  /** An album or playlist (its playlist id) saved to the Library, or taken out. */
  | { action: 'save'; playlist: string; on: boolean }
  /** The Song/Video switch: the music video's picture (`true`), or the song. */
  | { action: 'video'; on: boolean }
  /** The music video's picture placed at this rectangle of the frame (pixels), under the page; or none. */
  | { action: 'show'; x: number; y: number; width: number; height: number }
  | { action: 'hide' }

/**
 * What the WhatsApp app asks of WhatsApp's web app (`westplay_host::whatsapp::Command`): the page is WhatsApp's
 * own, so the app places it where its window is cut open, hides it, loads it again, or forgets the link. Text and
 * keys typed while it's open are the host's (`typing`), sent to the page as a browser's own.
 */
export type WhatsAppCommand =
  | { action: 'start' }
  /** The page at this rectangle of the frame (pixels), under the app's window. */
  | { action: 'show'; x: number; y: number; width: number; height: number }
  | { action: 'hide' }
  | { action: 'reload' }
  /** Forget the link (the page's profile and its storage): a QR to scan again. */
  | { action: 'signOut' }

export type YouTubeMusicRepeat = 'off' | 'all' | 'one'
export type YouTubeMusicRating = 'like' | 'dislike' | 'none'
export type YouTubeMusicShelf = 'playlists' | 'songs' | 'albums' | 'artists' | 'subscriptions' | 'history'
export type YouTubeMusicKind =
  'song' | 'video' | 'episode' | 'album' | 'playlist' | 'artist' | 'channel' | 'podcast' | 'mood'

/** Playing something: a song (`video`), from a list (`playlist`, at `index`), with YouTube's own `params` (a
 * radio, a shuffle), as YouTube Music's answers give them. */
export interface YouTubeMusicWatch {
  video?: string
  playlist?: string
  params?: string
  index?: number
}

/** A page of YouTube Music's: its id, and its params (a mood's, a chart's). */
export interface YouTubeMusicBrowse {
  id: string
  params?: string
}

/** A card or a row: what it is, its title and YouTube Music's own line under it, its picture, its page,
 * playing it, a song's id, artist and album pages and length, a mood's colour, its place (a number). */
export interface YouTubeMusicItem {
  kind: YouTubeMusicKind
  title: string
  subtitle: string
  image?: string
  browse?: YouTubeMusicBrowse
  play?: YouTubeMusicWatch
  video?: string
  artist?: YouTubeMusicBrowse
  album?: YouTubeMusicBrowse
  duration?: string
  explicit?: boolean
  color?: string
  rank?: string
}

/** Square covers side by side; songs in columns of four (Quick picks); songs one under another; mood
 * buttons, all of them or in rows side by side; words. */
export type YouTubeMusicStyle = 'shelf' | 'columns' | 'songs' | 'moods' | 'moodRows' | 'about'

export interface YouTubeMusicSection {
  title: string
  strapline?: string
  style: YouTubeMusicStyle
  items: YouTubeMusicItem[]
  text?: string
  more?: YouTubeMusicBrowse
}

export interface YouTubeMusicChip {
  label: string
  params?: string
  selected?: boolean
}

/** Home, Explore, a page, a song's Related, the Library's: its choices, shelves and the token for more. */
export interface YouTubeMusicPage {
  title?: string
  /** The picture YouTube Music shows behind its top (Home's, as its mood is). */
  background?: string
  chips: YouTubeMusicChip[]
  sections: YouTubeMusicSection[]
  more?: string
}

export interface YouTubeMusicCollection {
  kind: 'album' | 'playlist'
  title: string
  subtitle: string
  second: string
  by: string
  byPage?: YouTubeMusicBrowse
  image?: string
  description: string
  play?: YouTubeMusicWatch
  shuffle?: YouTubeMusicWatch
  radio?: YouTubeMusicWatch
  playlist?: string
  saved?: boolean
  tracks: YouTubeMusicItem[]
  sections: YouTubeMusicSection[]
  more?: string
}

export interface YouTubeMusicArtist {
  name: string
  description: string
  image?: string
  subscribers: string
  shuffle?: YouTubeMusicWatch
  radio?: YouTubeMusicWatch
  sections: YouTubeMusicSection[]
}

export interface YouTubeMusicResults {
  top?: YouTubeMusicItem
  topSongs: YouTubeMusicItem[]
  chips: YouTubeMusicChip[]
  items: YouTubeMusicItem[]
  more?: string
}

export interface YouTubeMusicSuggestions {
  texts: string[]
  items: YouTubeMusicItem[]
}

export interface YouTubeMusicLyrics {
  text: string
  source: string
}

export type YouTubeMusicQuestion =
  | { ask: 'home'; chip?: string; more?: string }
  | { ask: 'explore' }
  | { ask: 'browse'; page: YouTubeMusicBrowse }
  | { ask: 'search'; query: string; filter?: string; more?: string }
  | { ask: 'suggest'; query: string }
  | { ask: 'collection'; id: string; more?: string }
  | { ask: 'artist'; id: string }
  | { ask: 'library'; shelf: YouTubeMusicShelf }
  | { ask: 'lyrics'; video: string }
  | { ask: 'related'; video: string }

export interface YouTubeMusicAnswers {
  home: YouTubeMusicPage
  explore: YouTubeMusicPage
  browse: YouTubeMusicPage
  search: YouTubeMusicResults
  suggest: YouTubeMusicSuggestions
  collection: YouTubeMusicCollection
  artist: YouTubeMusicArtist
  library: YouTubeMusicPage
  lyrics: YouTubeMusicLyrics
  related: YouTubeMusicPage
}

/** The song playing: its id, title, artists (and their page), album (and its page), cover, length, kind, like,
 * and whether it has a music video to show. */
export interface YouTubeMusicTrack {
  video: string
  title: string
  artists: string
  artist?: YouTubeMusicBrowse
  album: string
  albumPage?: YouTubeMusicBrowse
  image?: string
  duration: number
  kind: YouTubeMusicKind
  like: YouTubeMusicRating
  hasVideo: boolean
}

/** What YouTube Music plays: the song, playing (and waiting for its sound), how far, the options, the volume,
 * the Song/Video switch, the queue around the song (`queue` from the whole queue's `start`; `index`: the
 * song's place in the whole queue), what it plays from, and whether an ad plays. */
export interface YouTubeMusicPlayback {
  track: YouTubeMusicTrack
  playing: boolean
  loading: boolean
  position: number
  duration: number
  shuffle: boolean
  repeat: YouTubeMusicRepeat
  volume: number | null
  video: boolean
  queue: YouTubeMusicItem[]
  start: number
  index: number
  from: string
  ad: boolean
}

/** What the YouTube app asks of YouTube's player (hidden, under the page) or of YouTube (`westplay_host::
 * youtube::Command`). `show` places the video, in the frame's pixels. */
export type YouTubeCommand =
  | { action: 'load'; video: string; start?: number }
  | { action: 'play' }
  | { action: 'pause' }
  | { action: 'seek'; seconds: number }
  | { action: 'volume'; percent: number }
  | { action: 'captions'; track: string | null }
  | { action: 'quality'; quality: string }
  | { action: 'rate'; rate: number }
  | { action: 'audioTrack'; id: string }
  | { action: 'stableVolume'; on: boolean }
  | { action: 'voiceBoost'; on: boolean }
  | { action: 'show'; x: number; y: number; width: number; height: number; crop?: boolean }
  | { action: 'hide' }
  | { action: 'close' }
  | { action: 'language'; code: string }
  | { action: 'search'; id: number; query: string; more?: string; filter?: 'channels' | 'playlists' }
  | { action: 'playlist'; id: number; playlist: string; more?: string }
  | { action: 'channel'; id: number; channel: string; more?: string }
  | { action: 'subscribe'; id: number; channel: string; on: boolean }
  | { action: 'suggest'; id: number; query: string }
  | { action: 'related'; id: number; video: string }
  | { action: 'feed'; id: number; which: 'home' | 'subscriptions'; more?: string }
  | { action: 'signIn' }
  | { action: 'signOut' }

/** How YouTube's player plays. `state`: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued. */
export interface YouTubeState {
  video: string | null
  title: string
  author: string
  live: boolean
  state: number
  /** Seconds. */
  time: number
  duration: number
  volume: number
  ad: boolean
  /** The video's captions (YouTube's id for each: `.en`, `a.en` automatic) and the one shown (`null`: none). */
  captions: { track: string; name: string }[]
  caption: string | null
  /** The qualities the video has, best first (`hd1080`, "1080p60"); the one chosen (`auto`: YouTube's own
   * choice), and the one playing ("720p"). */
  qualities: { quality: string; label: string }[]
  quality: string
  qualityLabel: string
  /** The speeds it can play at and the one it plays at; its audio tracks (none: only its own) and the one
   * playing; YouTube's Stable volume and Voice boost (`null`: the video doesn't offer it). */
  rates: number[]
  rate: number
  audioTracks: { id: string; name: string; original: boolean }[]
  audioTrack: string | null
  stableVolume: boolean | null
  voiceBoost: boolean | null
}

/** A video as the YouTube app lists it; its texts are YouTube's own, in the cabin's language. */
export interface YouTubeVideo {
  video: string
  title: string
  channel: string
  avatar: string | null
  thumbnail: string | null
  /** "13:34"; empty for a live video. */
  duration: string
  /** "17K", "14 Mn" */
  views: string
  /** "2 days ago" */
  age: string
  live: boolean
  /** Its channel's id, to open the channel (absent: not known). */
  channelId?: string
}

/** A channel; its texts are YouTube's ("@LofiGirl", "15.8M subscribers", "468 videos"). */
export interface YouTubeChannel {
  channel: string
  name: string
  avatar: string | null
  banner: string | null
  handle: string
  subscribers: string
  videos: string
  /** Whether the signed-in player is subscribed (`null`: not signed in, or not known). */
  subscribed?: boolean | null
}

/** A playlist; its texts are YouTube's ("13 videos", "2M views"). In a search, `after`: how many of the
 * search's videos come before it. */
export interface YouTubePlaylist {
  playlist: string
  title: string
  channel: string
  channelId?: string
  thumbnail: string | null
  count: string
  views: string
  after: number
}

/** YouTube's answer: videos (and the token for more), suggestions, or that it didn't answer. */
export interface YouTubeAnswer {
  videos?: YouTubeVideo[]
  more?: string | null
  suggestions?: string[]
  /** Channels a search found; the channel a channel's page is. */
  channels?: YouTubeChannel[]
  channel?: YouTubeChannel | null
  /** Playlists a search found; the playlist a playlist's page is. */
  playlists?: YouTubePlaylist[]
  playlist?: YouTubePlaylist | null
  failed?: boolean
}

/** Text typed, or a key with a meaning of its own. */
export type TypedEvent = { text: string } | { key: 'backspace' | 'wordBackspace' | 'enter' | 'escape' }

/** Whether the player's own keyboard types into the field selected: no field selected (`off`), typing, or
 * the keys the game's (`paused`: the truck moved, or the field was selected while it moved). */
export type TypingState = 'off' | 'typing' | 'paused'

/** What the page asks of the game's route: a stop added (before a job's destination), the route to a place
 * alone (not on a job), or no more stops. */
export type RouteAction = 'addStop' | 'go' | 'end'

/** A route WestPlay planned (crates/host planner.rs): what it's planned for, its length (metres) and time
 * (seconds), both on the map's ground (the page gives them in the game's scale), and its line through its
 * map nodes (`[x, z]`, metres). */
export interface PlannedRoute {
  plan: 'fastest' | 'shortest' | 'smallRoads' | 'other'
  length: number
  seconds: number
  line: [number, number][]
}

/** How the game answered: done, or why not (`noAnswer`: no game to ask, or it didn't answer in time;
 * `elevated`: the game runs as administrator, so WestPlay can't see its route, a `followed` answer's). */
export type RouteAnswer =
  'done' | 'alreadyThere' | 'onJob' | 'full' | 'noSuchNode' | 'unsupported' | 'unexpected' | 'noAnswer' | 'elevated'

interface WebViewBridge {
  addEventListener(type: 'message', listener: (event: { data: HostMessage }) => void): void
  removeEventListener(type: 'message', listener: (event: { data: HostMessage }) => void): void
  postMessage(message: PageMessage): void
}

declare global {
  interface Window {
    chrome?: { webview?: WebViewBridge }
  }
}

/** The cabin page as a live demo in the companion's onboarding (`cabin.html?demo`): never the host's page,
 * even inside a WebView2 (the companion's own). See cabin/demo.ts. */
export const IS_DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')

/** Whether the page runs inside the WestPlay host (and not in a plain browser preview, nor as the demo). */
export function isInHost(): boolean {
  if (IS_DEMO) return false
  if (typeof window === 'undefined' || window.chrome == null) return false
  return window.chrome.webview !== undefined
}

/**
 * Calls `listener` for every host message. Returns the unsubscribe function.
 *
 * Subscribing also tells the host the page is ready, so it sends the current state again: anything it
 * sent before this page (re)loaded was lost, and some state (like the truck) is only sent on change.
 */
export function subscribeHostMessages(listener: (message: HostMessage) => void): () => void {
  const webview = window.chrome?.webview
  if (!webview) return () => {}
  const onMessage = (event: { data: HostMessage }) => listener(event.data)
  webview.addEventListener('message', onMessage)
  webview.postMessage({ type: 'ready' })
  return () => webview.removeEventListener('message', onMessage)
}

/** Sends a message to the host (nothing happens in a plain browser preview). */
export function postToHost(message: PageMessage): void {
  window.chrome?.webview?.postMessage(message)
}

/** A truck with no identity (the SDK reports empty strings when there is no truck). */
export function hasTruck(truck: TruckInfo | null): truck is TruckInfo {
  return truck !== null && truck.brandId !== ''
}
