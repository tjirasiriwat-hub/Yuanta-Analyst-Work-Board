"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate, parseDMY } from "@/lib/dates";
import { inputClass } from "./ui";

/**
 * Date field that always reads and writes DD/MM/YYYY with a Gregorian (ค.ศ.)
 * year, in every browser and locale.
 *
 * A bare `<input type="date">` renders in the browser's own locale - a machine
 * set to US English shows MM/DD/YYYY - which the team must not have to think
 * about. So the visible field is a text input under our control, and the
 * calendar button opens the browser's native picker through a hidden date
 * input. Typing and picking both work, and the value handed upwards is always
 * an ISO `YYYY-MM-DD` string.
 */
export function DateInput({
  id,
  value,
  onChange,
  invalid = false,
  disabled,
  className = "",
}: {
  id?: string;
  /** ISO `YYYY-MM-DD`, or "" for an empty field. */
  value: string;
  onChange: (iso: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(() => (value ? formatDate(value) : ""));
  const picker = useRef<HTMLInputElement>(null);

  // Follow the value when it changes from outside (edit mode, filter reset...).
  useEffect(() => {
    setText(value ? formatDate(value) : "");
  }, [value]);

  const commit = (raw: string) => {
    if (raw.trim() === "") {
      onChange("");
      setText("");
      return;
    }
    const iso = parseDMY(raw);
    if (iso) {
      onChange(iso);
      setText(formatDate(iso));
    } else {
      // Not a usable date: restore the last good value rather than silently
      // saving something the user did not mean.
      setText(value ? formatDate(value) : "");
    }
  };

  const openPicker = () => {
    const element = picker.current;
    if (!element) return;
    if (typeof element.showPicker === "function") element.showPicker();
    else element.click();
  };

  return (
    <div className={`relative ${className}`}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={text}
        disabled={disabled}
        placeholder="DD/MM/YYYY"
        aria-describedby={id ? `${id}-format` : undefined}
        onChange={(event) => setText(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit((event.target as HTMLInputElement).value);
        }}
        className={`${inputClass(invalid)} pr-9 tabular-nums`}
      />
      <span id={id ? `${id}-format` : undefined} className="sr-only">
        DD/MM/YYYY
      </span>

      <button
        type="button"
        onClick={openPicker}
        disabled={disabled}
        aria-label="DD/MM/YYYY"
        className="absolute inset-y-0 right-0 grid w-9 place-items-center text-slate-400 hover:text-brand-700 disabled:opacity-40"
      >
        <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
          <path d="M6 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1V3a1 1 0 0 1 1-1Zm10 6H4v8h12V8Z" />
        </svg>
      </button>

      {/* Native picker, kept out of the layout but still focusable by the button. */}
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="pointer-events-none absolute right-2 bottom-0 size-0 opacity-0"
      />
    </div>
  );
}
