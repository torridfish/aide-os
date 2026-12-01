import type { SVGProps } from "react";

export type IconName =
  | "alert"
  | "back"
  | "brand"
  | "calendar"
  | "chart"
  | "check"
  | "reset"
  | "close"
  | "droplet"
  | "history"
  | "list"
  | "mic-off"
  | "microphone"
  | "plus"
  | "resume"
  | "stop"
  | "voice-waiting"
  | "voice-wave"
  | "weather-cloudy"
  | "weather-fog"
  | "weather-partly-cloudy"
  | "weather-rain"
  | "weather-snow"
  | "weather-storm"
  | "weather-sunny"
  | "weather-wind";

const microphone = (
  <>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
  </>
);

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    alert: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v4.5" />
        <path d="M12 16h.01" />
      </>
    ),
    back: <path d="M14.5 5.5 8 12l6.5 6.5" />,
    brand: (
      <>
        <path d="M6.5 18.5 12 5.5l5.5 13" />
        <path d="M8.7 13.8h6.6" />
      </>
    ),
    calendar: (
      <>
        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
        <path d="M8 3.5v3M16 3.5v3M3.5 10h17" />
      </>
    ),
    chart: (
      <>
        <path d="M4 20V11M9.3 20V5M14.7 20v-7M20 20V8" />
        <path d="M2.5 20h19" />
      </>
    ),
    check: <path d="m5.5 12.5 4 4 9-9" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    droplet: <path d="M12 3.5c3.5 4.3 5.5 7.4 5.5 10.2a5.5 5.5 0 1 1-11 0c0-2.8 2-5.9 5.5-10.2Z" />,
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
      </>
    ),
    list: (
      <>
        <path d="M9 7h11M9 12h11M9 17h11" />
        <path d="M4 7h.01M4 12h.01M4 17h.01" />
      </>
    ),
    "mic-off": (
      <>
        {microphone}
        <path d="M4 4l16 16" />
      </>
    ),
    microphone,
    plus: <path d="M12 5.5v13M5.5 12h13" />,
    resume: (
      <>
        <path d="M4.5 12h13" />
        <path d="m12.5 6.5 6 5.5-6 5.5" />
      </>
    ),
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    reset: (
      <>
        <path d="M4 9h10.5a5 5 0 0 1 0 10H10" />
        <path d="m8 5-4 4 4 4" />
      </>
    ),
    "voice-waiting": (
      <g fill="currentColor" stroke="none">
        <circle className="voice-dot" cx="5" cy="12" r="1.65" />
        <circle className="voice-dot [animation-delay:150ms]" cx="12" cy="12" r="1.65" />
        <circle className="voice-dot [animation-delay:300ms]" cx="19" cy="12" r="1.65" />
      </g>
    ),
    "voice-wave": (
      <>
        <path className="voice-wave-bar" d="M4 10v4" />
        <path className="voice-wave-bar [animation-delay:180ms]" d="M8 7v10" />
        <path className="voice-wave-bar [animation-delay:90ms]" d="M12 4v16" />
        <path className="voice-wave-bar [animation-delay:240ms]" d="M16 7v10" />
        <path className="voice-wave-bar [animation-delay:120ms]" d="M20 10v4" />
      </>
    ),
    "weather-sunny": (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M12 19v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M3 12h2M19 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </>
    ),
    "weather-partly-cloudy": (
      <>
        <path d="M12 3v1.5M5.6 5.6l1.1 1.1M3 11.5h1.5M16.9 6.7l1.1-1.1" />
        <path d="M8.5 11.5a3.5 3.5 0 0 1 6.7-1.4" />
        <path d="M9 19h8.2a3.3 3.3 0 0 0 .4-6.58A4.8 4.8 0 0 0 8.3 13a3 3 0 0 0 .7 6Z" />
      </>
    ),
    "weather-cloudy": (
      <path d="M7.5 18.5h9.5a3.5 3.5 0 0 0 .5-6.96A5.2 5.2 0 0 0 7.4 10.6 3.9 3.9 0 0 0 7.5 18.5Z" />
    ),
    "weather-rain": (
      <>
        <path d="M7.5 15.5h9.5a3.3 3.3 0 0 0 .5-6.56A5 5 0 0 0 7.7 8.1a3.7 3.7 0 0 0-.2 7.4Z" />
        <path d="m8.5 18.5-1 2.5M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5" />
      </>
    ),
    "weather-storm": (
      <>
        <path d="M7.5 15h9.5a3.3 3.3 0 0 0 .5-6.56A5 5 0 0 0 7.7 7.6 3.7 3.7 0 0 0 7.5 15Z" />
        <path d="m13 15-2.5 4h3l-1.5 3" />
      </>
    ),
    "weather-snow": (
      <>
        <path d="M7.5 15.5h9.5a3.3 3.3 0 0 0 .5-6.56A5 5 0 0 0 7.7 8.1a3.7 3.7 0 0 0-.2 7.4Z" />
        <path d="M8.5 19h.01M12 20h.01M15.5 19h.01" />
      </>
    ),
    "weather-fog": (
      <>
        <path d="M7.5 14h9.5a3.3 3.3 0 0 0 .5-6.56A5 5 0 0 0 7.7 6.6 3.7 3.7 0 0 0 7.5 14Z" />
        <path d="M5 17.5h14M7 20.5h10" />
      </>
    ),
    "weather-wind": (
      <>
        <path d="M4 9h11a2.5 2.5 0 1 0-2.5-2.5" />
        <path d="M4 13.5h14.5a2 2 0 1 1-2 2" />
        <path d="M4 17.5h7.5a2 2 0 1 1-2 2" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
