'use client'

import { useId, useRef, useState, type ReactNode } from 'react'

export default function ActionMenu({
  label,
  children,
  disabled,
}: {
  label: string
  children: ReactNode
  disabled?: boolean
}) {
  const id = useId()
  const popover = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ top: 0, left: 0 })
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        disabled={disabled}
        aria-label={label}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          setPosition({
            top: Math.max(
              8,
              Math.min(rect.bottom + 6, window.innerHeight - 190)
            ),
            left: Math.max(
              8,
              Math.min(rect.right - 208, window.innerWidth - 216)
            ),
          })
        }}
        className="investment-button whitespace-nowrap border border-slate-200 bg-white text-slate-700 hover:border-purple-300 hover:bg-purple-50 disabled:opacity-50"
      >
        Kelola <span aria-hidden="true">⋯</span>
      </button>
      <div
        id={id}
        ref={popover}
        popover="auto"
        aria-label={label}
        style={position}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('button:not(:disabled)'))
            popover.current?.hidePopover()
        }}
        className="investment-action-menu fixed m-0 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
      >
        {children}
      </div>
    </>
  )
}
