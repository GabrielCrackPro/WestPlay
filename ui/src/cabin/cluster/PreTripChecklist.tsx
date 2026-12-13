import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { motionEase, seconds } from '../motion'
import { useText } from '../state/text'
import { CheckIcon } from './ClusterIcons'

/**
 * The pre-trip inspection checklist: a mode of the cluster display that runs after every ignition.
 * The speed ribbon remains dimmed, and its accent line fills progressively as items check. Checklist
 * items sit in the center where the speed figure normally goes, with a small header above them.
 *
 * This makes the pre-trip feel like a self-test mode of the instrument cluster, not a card placed
 * on top of it. The progress line fills with the checks as one clear signal.
 */

/** How long each item takes to check. */
const ITEM_MS = 400
/** How long the "complete" state holds before clearing. */
const COMPLETE_HOLD_MS = 800

const ITEMS = ['doors', 'seatbelt', 'mirrors', 'lights', 'brakes'] as const
type ItemKey = (typeof ITEMS)[number]

interface ChecklistItem {
  key: ItemKey
  checked: boolean
}

/**
 * Returns the progress share (0-1) for the progress line.
 */
export function PreTripChecklist({ onComplete, reduceMotion }: { onComplete: () => void; reduceMotion: boolean }) {
  const text = useText()
  const words = text.diagnostics
  const [items, setItems] = useState<ChecklistItem[]>(
    ITEMS.map((key) => ({ key, checked: false })),
  )
  const timer = useRef(0)
  const index = useRef(0)
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  useEffect(() => {
    const total = ITEMS.length
    const checkNext = () => {
      const i = index.current
      if (i >= total) {
        timer.current = window.setTimeout(() => onCompleteRef.current(), COMPLETE_HOLD_MS)
        return
      }
      setItems((prev) =>
        prev.map((item, idx) => (idx === i ? { ...item, checked: true } : item)),
      )
      index.current = i + 1
      timer.current = window.setTimeout(checkNext, ITEM_MS)
    }
    timer.current = window.setTimeout(checkNext, 300)
    return () => clearTimeout(timer.current)
  }, [])

  const checkedCount = items.filter((item) => item.checked).length
  const allChecked = checkedCount === ITEMS.length

  const labelFor = (key: ItemKey) => {
    switch (key) {
      case 'doors':
        return words.preTripDoors
      case 'seatbelt':
        return words.preTripSeatbelt
      case 'mirrors':
        return words.preTripMirrors
      case 'lights':
        return words.preTripLights
      case 'brakes':
        return words.preTripBrakes
    }
  }

  return (
    <motion.div
      className="cluster-pretrip"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={reduceMotion ? { duration: 0 } : { duration: seconds(400), ease: motionEase }}
      exit={{ opacity: 0, transition: { duration: seconds(300), ease: motionEase } }}
      aria-live="polite"
      role="status"
    >
      {/* The progress line that fills as items check — drawn over the speed ribbon */}
      <svg className="cluster-pretrip-arc" viewBox="0 0 320 150" preserveAspectRatio="none" aria-hidden>
        <line className="cluster-pretrip-arc-track" x1="32" y1="140" x2="288" y2="140" />
        <motion.line
          className="cluster-pretrip-arc-fill"
          x1="32"
          y1="140"
          x2={32 + 256 * (checkedCount / ITEMS.length)}
          y2="140"
          style={{ strokeLinecap: checkedCount > 0 ? 'round' : 'butt' }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.4, ease: motionEase }}
        />
      </svg>

      {/* Header: label and count, positioned above the inspection list */}
      <motion.div
        className="cluster-pretrip-header"
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduceMotion ? { duration: 0 } : { duration: seconds(250), ease: motionEase }}
      >
        <span className="cluster-pretrip-label">
          {allChecked ? words.preTripComplete : words.preTripCheck}
        </span>
      </motion.div>

      {/* Items: centered where the speed figure normally goes */}
      <div className="cluster-pretrip-list">
        {items.map((item, idx) => (
          <motion.div
            key={item.key}
            className="cluster-pretrip-item"
            data-checked={item.checked ? '' : undefined}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={reduceMotion ? { duration: 0 } : { duration: seconds(200), delay: idx * 0.06, ease: motionEase }}
          >
            {item.checked && (
              <motion.span
                className="cluster-pretrip-check"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: seconds(200), ease: [0.34, 1.56, 0.64, 1] }}
              >
                <CheckIcon />
              </motion.span>
            )}
            <span className="cluster-pretrip-item-label">{labelFor(item.key)}</span>
          </motion.div>
        ))}
      </div>
    </motion.div>
  )
}
