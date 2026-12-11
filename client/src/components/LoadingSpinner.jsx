// Loading state: a little plane flies a dashed route between two pins,
// drawing its trail as it goes, with a departure-board style status line.
const ROUTE = "M22 72 C 70 4, 170 4, 218 72";
const DURATION = "2.6s";
// ease-in-out timing shared by the plane and its trail so they stay in step
const SPLINE = { calcMode: "spline", keyTimes: "0;1", keySplines: "0.45 0 0.25 1" };

export default function LoadingSpinner({ message = "Loading..." }) {
  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <div className="flight-loader">
        <svg className="flight-loader-map" viewBox="0 0 240 92" aria-hidden="true">
          {/* faint full route */}
          <path d={ROUTE} className="flight-route" pathLength="100" />
          {/* trail drawn behind the plane */}
          <path d={ROUTE} className="flight-trail" pathLength="100" strokeDasharray="100 100">
            <animate
              attributeName="stroke-dashoffset"
              values="100;0"
              dur={DURATION}
              repeatCount="indefinite"
              {...SPLINE}
            />
            <animate
              attributeName="opacity"
              values="1;1;0"
              keyTimes="0;0.8;1"
              dur={DURATION}
              repeatCount="indefinite"
            />
          </path>

          {/* origin and destination pins */}
          <g className="flight-pin flight-pin--from">
            <circle cx="22" cy="72" r="9" className="flight-pin-pulse" />
            <circle cx="22" cy="72" r="4.5" />
          </g>
          <g className="flight-pin flight-pin--to">
            <circle cx="218" cy="72" r="9" className="flight-pin-pulse" />
            <circle cx="218" cy="72" r="4.5" />
          </g>

          {/* the plane, nose pointing along +x so rotate="auto" follows the curve */}
          <g className="flight-plane">
            <path d="M10 0 L-2 -2.2 L-5 -8.5 L-7.5 -8.5 L-5.5 -2 L-9.5 -1.6 L-11.5 -5 L-13.5 -5 L-12.2 0 L-13.5 5 L-11.5 5 L-9.5 1.6 L-5.5 2 L-7.5 8.5 L-5 8.5 L-2 2.2 Z" />
            <animateMotion path={ROUTE} dur={DURATION} repeatCount="indefinite" rotate="auto" {...SPLINE} />
          </g>
        </svg>

        <div className="flight-loader-board">
          <span className="flight-loader-light" />
          <span>Now boarding</span>
        </div>
        <p className="loading-message">
          {message.replace(/\.+$/, "")}
          <span className="loading-dots" aria-hidden="true">
            <i>.</i>
            <i>.</i>
            <i>.</i>
          </span>
        </p>
      </div>
    </div>
  );
}
