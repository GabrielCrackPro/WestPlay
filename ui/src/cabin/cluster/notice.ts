import { useEffect, useRef, useState } from 'react'
import type { PhoneNotification } from '../../shared/host'
import { useCaller, usePhone, usePhoneToasts } from '../apps/phone/phone'
import { alertsWorthReading, gameAlerts } from '../shell/gameAlerts'
import { useLive } from '../state/store'
import type { Strings } from '../state/strings'
import { playCue } from '../state/sound'
import { useText } from '../state/text'
import { useUnits } from '../state/units'
import { useAlertStart } from '../state/warnings'
import { clusterAlertQueue, phoneNoticeAllowed, queuedClusterAlert } from './clusterFeatures'

/**
 * The cab's newest notice on the dash: which of the cab's sources the cluster has room for, and the chime that goes with
 * it. The card it is said in is ClusterNotices' (and the phone's own, shared/phoneNoteCard), drawn from here.
 */

/** A notice on the cluster: the cab's newest warning, phone message or call, in one line. */
export interface ClusterNotice {
  key: string
  kind: 'game' | 'phone' | 'call'
  tone: 'info' | 'warn' | 'alarm'
  label: string
  title: string
  detail?: string
  /** A phone notification's own app icon, when it sent one. */
  icon?: string
  /** The phone notification this notice shows, when it is a phone notice. */
  notification?: PhoneNotification
  /** How many are waiting: the newest is the one read, the rest are counted. */
  count: number
}

/** Time each equal-priority truck alert stays on the cluster before the next one is read. */
const ALERT_ROTATE_MS = 6000

/**
 * The one notice the cluster has room for: truck alarms, ringing calls and urgent phone alerts first; then truck warnings.
 * Ordinary calls and messages wait until stopped. The cabin's stack keeps their full history; here, competing alerts are
 * counted rather than stacked over the dial.
 */
export function useClusterNotice(): ClusterNotice | null {
  const text = useText()
  const call = usePhone((state) => state.call)
  const caller = useCaller(call?.id)
  const toasts = usePhoneToasts((state) => state.toasts)
  const telemetry = useLive((state) => state.telemetry)
  const alert = useClusterAlert(text)
  if (alert?.tone === 'alarm') return alert
  if (call?.state === 'ringing') {
    return {
      key: `call:${call.id}`,
      kind: 'call',
      tone: 'alarm',
      label: text.phoneApp.ringing,
      title: call.name ?? caller.name ?? call.number ?? caller.number ?? text.phoneApp.unknownCaller,
      detail: call.name && call.number ? call.number : undefined,
      count: 1,
    }
  }
  const urgentNotification = toasts.find(isUrgentNotification)
  if (urgentNotification) return phoneNotice(urgentNotification, toasts.length, true)
  if (alert) return alert
  const parked = phoneNoticeAllowed(telemetry?.speed ?? 0, telemetry?.paused ?? true, false)
  if (call && call.state !== 'idle' && parked) {
    return {
      key: `call:${call.id}`,
      kind: 'call',
      tone: 'info',
      label: text.phoneApp.inCall,
      title: call.name ?? caller.name ?? call.number ?? caller.number ?? text.phoneApp.unknownCaller,
      detail: call.name && call.number ? call.number : undefined,
      count: 1,
    }
  }
  const notification = toasts[0]
  if (notification && parked) return phoneNotice(notification, toasts.length, false)
  return null
}

function isUrgentNotification(notification: PhoneNotification): boolean {
  return (
    (notification.priority ?? 0) >= 2 ||
    notification.category === 'alarm' ||
    notification.category === 'call'
  )
}

function phoneNotice(notification: PhoneNotification, count: number, urgent: boolean): ClusterNotice {
  return {
    key: `phone:${notification.id}`,
    kind: 'phone',
    tone: urgent ? 'alarm' : 'info',
    label: notification.app,
    title: notification.title ?? notification.text ?? notification.app,
    detail: notification.title ? notification.text : undefined,
    icon: notification.icon,
    notification,
    count,
  }
}

/**
 * The chime as a notice is recorded on the dash: soft for a warning, firmer for an alarm (state/sound.ts).
 * A notice passing leaves the newest history entry alone, so the card underneath becoming the newest says nothing.
 */
export function useNoticeCue(notice: ClusterNotice | null): void {
  const lastNotice = useRef(notice)
  useEffect(() => {
    if (!notice) {
      lastNotice.current = null
      return
    }
    if (notice.key === lastNotice.current?.key) return
    const previous = lastNotice.current
    lastNotice.current = notice
    // Cycling through one warning tier is a reading aid, not a series of new alarms.
    if (previous?.kind === 'game' && notice.kind === 'game' && previous.tone === notice.tone) return
    if (notice.tone === 'alarm') playCue('alarm')
    else if (notice.tone === 'warn') playCue('note')
  }, [notice])
}

/**
 * The game's warnings and rest clocks while they're calling for attention: the newest alarm reads first, and the
 * rest are counted. They stay up while the reading is wrong, unlike the cabin's timed pills: a warning covering
 * the route is better than a route covering a fault.
 *
 * The truck's start is not read here either: the first seconds of a session are its checks (the compressor filling
 * the tanks, the oil pump on the key), the brake air is only read once its tanks have been up, and the oil and the
 * battery only while the engine runs — with it off there is nothing pumping or charging, so their lamps are on by
 * design (state/warnings.ts `AlertStart`). The lamps in the telltales still light, as the truck's own do.
 */
function useClusterAlert(text: Strings): ClusterNotice | null {
  const [rotation, setRotation] = useState({ key: '', index: 0 })
  const telemetry = useLive((state) => state.telemetry)
  // This page draws its own units (it doesn't load the cabin's shell, which keeps shared/units.ts in step).
  const units = useUnits()
  const start = useAlertStart(telemetry)
  const current = telemetry
    ? alertsWorthReading(gameAlerts(telemetry, text, units), start).filter((alert) => alert.on)
    : []
  const queue = clusterAlertQueue(current)
  const queueKey = queue.map((alert) => alert.key).join('|')
  useEffect(() => {
    if (queue.length < 2) return
    const timer = window.setInterval(
      () =>
        setRotation((previous) => {
          const index = previous.key === queueKey ? previous.index : 0
          return { key: queueKey, index: (index + 1) % queue.length }
        }),
      ALERT_ROTATE_MS,
    )
    return () => window.clearInterval(timer)
  }, [queue.length, queueKey])
  if (!telemetry || current.length === 0) return null
  const queueIndex = rotation.key === queueKey ? rotation.index : 0
  const next = queuedClusterAlert(queue, queueIndex)
  if (!next) return null
  return {
    key: `game:${next.key}`,
    kind: 'game',
    tone: next.tone,
    label: next.tone === 'alarm' ? text.notificationsApp.alert : text.notificationsApp.warning,
    title: next.title,
    detail: next.detail,
    count: current.length,
  }
}
