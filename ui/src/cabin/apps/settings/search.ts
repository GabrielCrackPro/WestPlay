import type { Strings } from '../../state/strings'
import type { SettingsPage } from './settings'

/** A setting the Settings app can find: a row's name, the page it lives on, and that page's name beside it. */
export interface SettingsEntry {
  label: string
  page: SettingsPage
  /** Where it is: the page's own name, as the result row says it. */
  section: string
}

/**
 * Every row of the Settings app, with the page that holds it: the pages and their settings, both the cab's own
 * (Appearance, Dashboard, Home Screen, Sound) and the map's and the player's. Built from the cabin's words, so a
 * search matches what the player sees, in their language.
 *
 * A row's `section` is where it is, as a result says it: a row on the list names the list's own group (Personalize,
 * Driving, Navigation, Apps, System), and a row within a page names that page — so "Off" under Dashboard reads
 * "Dashboard", never "Driving" beside the row that opens it.
 */
export function settingsEntries(text: Strings, androidAutoEnabled = false): SettingsEntry[] {
  const s = text.settings
  const d = text.destinations
  const words = text.diagnostics
  const entries: SettingsEntry[] = [
    { label: s.general, page: 'general', section: s.generalSection },
    { label: s.resetAllSettings, page: 'general', section: s.general },
    { label: s.storageManagement, page: 'general', section: s.general },
    { label: s.clearCache, page: 'general', section: s.general },
    { label: s.primaryAccent, page: 'appearance', section: s.appearance },
    { label: s.cabinStyle, page: 'appearance', section: s.appearance },
    { label: s.cabinStyleCarPlay, page: 'appearance', section: s.appearance },
    { label: s.cabinStyleAndroidAuto, page: 'appearance', section: s.appearance },
    { label: s.themePresets, page: 'appearance', section: s.appearance },
    { label: s.profiles, page: 'profiles', section: s.customization },
    { label: s.accentColor, page: 'appearance', section: s.appearance },
    { label: s.appearance, page: 'appearance', section: s.appearance },
    { label: s.light, page: 'appearance', section: s.appearance },
    { label: s.dark, page: 'appearance', section: s.appearance },
    { label: s.automatic, page: 'appearance', section: s.appearance },
    { label: s.vehicleBar, page: 'appearance', section: s.appearance },
    { label: s.reduceMotion, page: 'appearance', section: s.appearance },
    { label: s.textSize, page: 'textSize', section: s.appearance },
    { label: s.wallpaper, page: 'wallpaper', section: s.wallpaper },
    { label: s.icons, page: 'icons', section: s.icons },
    { label: s.iconStyle, page: 'icons', section: s.icons },
    { label: s.dashboard, page: 'dashboard', section: s.dashboard },
    { label: s.widgets, page: 'dashboard', section: s.dashboard },
    { label: s.widgetLayout, page: 'dashboard', section: s.dashboard },
    { label: s.widgetPresets, page: 'dashboard', section: s.dashboard },
    { label: s.presetFocus, page: 'dashboard', section: s.dashboard },
    { label: s.presetMedia, page: 'dashboard', section: s.dashboard },
    { label: s.presetWeather, page: 'dashboard', section: s.dashboard },
    { label: s.widgetSize, page: 'dashboard', section: s.dashboard },
    { label: s.widgetCompact, page: 'dashboard', section: s.dashboard },
    { label: s.widgetStandard, page: 'dashboard', section: s.dashboard },
    { label: s.widgetExpanded, page: 'dashboard', section: s.dashboard },
    { label: s.saveLayout, page: 'dashboard', section: s.dashboard },
    { label: s.yourLayouts, page: 'dashboard', section: s.dashboard },
    { label: s.autoOrder, page: 'dashboard', section: s.dashboard },
    { label: words.overview, page: 'overview', section: s.dashboard },
    { label: s.overviewScreen, page: 'overview', section: s.dashboard },
    { label: s.openOverview, page: 'overview', section: s.dashboard },
    { label: s.overviewCards, page: 'overview', section: s.dashboard },
    { label: s.resetOverview, page: 'overview', section: s.dashboard },
    { label: s.clusterScreen, page: 'cluster', section: s.cabSection },
    { label: s.clusterSwitch, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterCards, page: 'cluster', section: s.clusterScreen },
    { label: words.trip, page: 'cluster', section: s.clusterScreen },
    { label: words.fuel, page: 'cluster', section: s.clusterScreen },
    { label: words.engine, page: 'cluster', section: s.clusterScreen },
    { label: words.driverHours, page: 'cluster', section: s.clusterScreen },
    { label: words.warnings, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterGauges, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterGaugePercent, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterReadings, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterReadingInstant, page: 'cluster', section: s.clusterScreen },
    { label: words.oilTemperature, page: 'cluster', section: s.clusterReadings },
    { label: words.coolant, page: 'cluster', section: s.clusterReadings },
    { label: words.brakeAir, page: 'cluster', section: s.clusterReadings },
    { label: words.battery, page: 'cluster', section: s.clusterReadings },
    { label: words.adblue, page: 'cluster', section: s.clusterReadings },
    { label: words.brakeTemperature, page: 'cluster', section: s.clusterReadings },
    { label: s.clusterDial, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterTacho, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterBrandMark, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterAccent, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterAccentRoute, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterAccentPlay, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterAccentNeutral, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterLayout, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterPresets, page: 'cluster', section: s.clusterScreen },
    { label: s.presetClusterClassic, page: 'cluster', section: s.clusterScreen },
    { label: s.presetClusterTouring, page: 'cluster', section: s.clusterScreen },
    { label: s.presetClusterMinimal, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterTripDisplay, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterTripRotate, page: 'cluster', section: s.clusterTripDisplay },
    { label: s.clusterTripDistance, page: 'cluster', section: s.clusterTripDisplay },
    { label: s.clusterTripAverage, page: 'cluster', section: s.clusterTripDisplay },
    { label: s.clusterTripTime, page: 'cluster', section: s.clusterTripDisplay },
    { label: s.clusterTripOdometer, page: 'cluster', section: s.clusterTripDisplay },
    { label: s.clusterTripInterval, page: 'cluster', section: s.clusterTripDisplay },
    { label: s.clusterDrivingOptions, page: 'cluster', section: s.clusterScreen },
    { label: s.clusterShiftCoach, page: 'cluster', section: s.clusterDrivingOptions },
    { label: s.clusterMovingFocus, page: 'cluster', section: s.clusterDrivingOptions },
    { label: s.resetCluster, page: 'cluster', section: s.clusterScreen },
    { label: s.unitsClock, page: 'units', section: s.cabSection },
    { label: s.units, page: 'units', section: s.unitsClock },
    { label: s.clockFormat, page: 'units', section: s.unitsClock },
    { label: s.realClock, page: 'units', section: s.unitsClock },
    { label: text.nowPlaying, page: 'dashboard', section: s.dashboard },
    { label: text.destination, page: 'dashboard', section: s.dashboard },
    { label: words.driverHours, page: 'dashboard', section: s.dashboard },
    { label: text.apps.driver, page: 'dashboard', section: s.dashboard },
    { label: text.apps.weather, page: 'dashboard', section: s.dashboard },
    { label: text.apps.diagnostics, page: 'dashboard', section: s.dashboard },
    { label: s.homeScreen, page: 'home', section: s.appsSection },
    { label: s.showOnHome, page: 'home', section: s.homeScreen },
    { label: s.editHomeScreen, page: 'home', section: s.homeScreen },
    { label: s.resetHomeScreen, page: 'home', section: s.homeScreen },
    { label: s.pinToSidebar, page: 'home', section: s.homeScreen },
    { label: s.unpinFromSidebar, page: 'home', section: s.homeScreen },
    { label: text.apps.maps, page: 'map', section: s.navSection },
    { label: s.mapsDisplay, page: 'mapDisplay', section: text.apps.maps },
    { label: s.mapsRoute, page: 'mapRoute', section: text.apps.maps },
    { label: s.mapsMarkers, page: 'mapMarkers', section: text.apps.maps },
    { label: s.stopCard, page: 'mapStopCard', section: text.apps.maps },
    { label: s.stopCardAlways, page: 'mapStopCard', section: s.stopCard },
    { label: s.stopCardFuel, page: 'mapStopCard', section: s.stopCard },
    { label: s.stopCardRest, page: 'mapStopCard', section: s.stopCard },
    { label: d.mapDetail, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapNight, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapNightFrom, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapNorth, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapLimit, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapOver, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapCompass, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapScale, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapStyle, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapRecentre, page: 'mapDisplay', section: s.mapsDisplay },
    { label: d.mapTraffic, page: 'mapTraffic', section: d.mapTraffic },
    { label: d.mapJunction, page: 'mapTraffic', section: d.mapTraffic },
    { label: d.mapTrucks, page: 'mapTraffic', section: d.mapTraffic },
    { label: d.routeWeight, page: 'mapRoute', section: s.mapsRoute },
    { label: d.marker, page: 'mapMarkers', section: s.mapsMarkers },
    { label: d.markerSize, page: 'mapMarkers', section: s.mapsMarkers },
    { label: d.pinStyle, page: 'mapMarkers', section: s.mapsMarkers },
    { label: d.pinsFuel, page: 'mapMarkers', section: s.mapsMarkers },
    { label: d.pinsParking, page: 'mapMarkers', section: s.mapsMarkers },
    { label: d.pinsService, page: 'mapMarkers', section: s.mapsMarkers },
    { label: text.nowPlaying, page: 'nowPlaying', section: s.appsSection },
    { label: s.showAlbumArt, page: 'nowPlaying', section: text.nowPlaying },
    { label: s.sound, page: 'sound', section: s.appsSection },
    { label: s.uiSounds, page: 'sound', section: s.sound },
    { label: s.uiSoundVolume, page: 'sound', section: s.sound },
    { label: s.gpsVoicePage, page: 'gpsVoice', section: s.navSection },
    { label: s.gpsDuck, page: 'gpsVoice', section: s.gpsVoicePage },
    { label: s.gpsDuckLead, page: 'gpsVoice', section: s.gpsVoicePage },
    { label: s.gpsVoice, page: 'gpsVoice', section: s.gpsVoicePage },
    { label: s.voiceAssistant, page: 'voice', section: s.appsSection },
    { label: s.voiceHotkey, page: 'voice', section: s.voiceAssistant },
    { label: s.voiceWake, page: 'voice', section: s.voiceAssistant },
    { label: s.equalizer, page: 'equalizer', section: s.sound },
    { label: s.recommended, page: 'equalizer', section: s.equalizer },
    { label: s.custom, page: 'equalizer', section: s.equalizer },
    { label: s.low, page: 'equalizer', section: s.equalizer },
    { label: s.mid, page: 'equalizer', section: s.equalizer },
    { label: s.high, page: 'equalizer', section: s.equalizer },
    { label: s.resetEqualizer, page: 'equalizer', section: s.equalizer },
  ]
  if (androidAutoEnabled) {
    entries.push(
      { label: s.androidAutoSettings, page: 'androidAuto', section: s.cabinStyleAndroidAuto },
      { label: s.androidDockAutoHide, page: 'androidAuto', section: s.cabinStyleAndroidAuto },
    )
  }
  return entries
}

/** Folded for matching: lower case, accents off (the Turkish dotted and dotless i alike), as the map's search does. */
function fold(text: string): string {
  return text.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i')
}

/** The most results a search shows: enough to scan, not a second Settings list. */
const MOST = 40

/**
 * The settings matching `query`: those whose name starts with it first, then those whose name holds it, then
 * those only on a page of that name (typing "maps" finds every map setting). Each row once, shortest names first.
 */
export function searchSettings(entries: readonly SettingsEntry[], query: string): SettingsEntry[] {
  const asked = fold(query.trim())
  if (!asked) return []
  const seen = new Set<string>()
  const found: { entry: SettingsEntry; rank: number }[] = []
  for (const entry of entries) {
    const label = fold(entry.label)
    const rank = label.startsWith(asked) ? 0 : label.includes(asked) ? 1 : fold(entry.section).includes(asked) ? 2 : -1
    if (rank < 0) continue
    const key = `${entry.page}\n${entry.label}`
    if (seen.has(key)) continue
    seen.add(key)
    found.push({ entry, rank })
  }
  return found
    .sort((a, b) => a.rank - b.rank || fold(a.entry.label).length - fold(b.entry.label).length)
    .slice(0, MOST)
    .map(({ entry }) => entry)
}
