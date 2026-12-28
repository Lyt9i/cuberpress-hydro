/** Decorative section drawing. The editor uses separate working hydraulic symbols. */
export const CylinderDrawing = () => (
  <svg
    className="cylinder-drawing"
    viewBox="-6 -4 514 228"
    fill="none"
    stroke="#c5e7db"
    strokeWidth="1.25"
    aria-hidden="true"
  >
    <defs>
      <pattern id="metal" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
        <path d="M0 0V6" stroke="#85b9a7" strokeWidth="1.5" />
      </pattern>
      <pattern id="seal" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)">
        <path d="M0 0V5" stroke="#80e3ae" strokeWidth="2" />
      </pattern>
      <marker id="dim" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto-start-reverse">
        <path fill="#c5e7db" stroke="none" d="M0 1L8 3 0 5Z" />
      </marker>
    </defs>
    <g transform="translate(2 2)">
      <g strokeWidth=".8" opacity=".8">
        <path d="M86 56V15M344 56V15M43 149V207M458 149V207M351 65H386M351 155H386" />
        <path d="M86 24H344M43 195H458M375 65V155" markerStart="url(#dim)" markerEnd="url(#dim)" />
        <path d="M43 74V151M458 74V151M12 110H500" strokeDasharray="13 4 2 4" />
      </g>
      <g fill="#dcf8ee" stroke="none" fontFamily="var(--mono)" fontSize="14" fontWeight="600">
        <text x="202" y="18">
          500
        </text>
        <text x="237" y="189">
          820
        </text>
        <text transform="translate(369 89) rotate(-90)" fontSize="14">
          Ø100
        </text>
      </g>
      <path d="M85 88H55a25 25 0 1 0 0 44H85M85 93H62M85 127H62M426 95H438a25 25 0 1 1 0 30H426" fill="url(#metal)" />
      <circle cx="43" cy="110" r="13" fill="#0c3933" />
      <circle cx="458" cy="110" r="13" fill="#0c3933" />
      <circle cx="43" cy="110" r="17" />
      <circle cx="458" cy="110" r="17" />
      <path
        fill="url(#metal)"
        d="M78 64H99V156H78ZM99 64H305V76H99ZM99 144H305V156H99ZM305 64H345V94H305ZM305 126H345V156H305Z"
      />
      <path d="M128 94H420V126H128Z" fill="#23574c" />
      <path d="M128 98H420M128 122H420M398 94V126M403 94V126M415 94V126M424 92V128" />
      <path
        fill="url(#seal)"
        stroke="#80e3ae"
        d="M148 76H183V144H148ZM312 83H319V94H312ZM312 126H319V137H312ZM331 82H338V94H331ZM331 126H338V138H331Z"
      />
      <path fill="#0c3933" d="M155 76H161V85H155ZM155 135H161V144H155ZM170 76H178V85H170ZM170 135H178V144H170Z" />
      <path d="M125 95H139V125H125ZM125 101H139M125 119H139M139 92H148V128H139ZM183 85H191V135H183Z" />
      {[108, 273].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path fill="url(#metal)" d="M0 64V43H23V64H15V76H8V64Z" />
          <path d="M5 43V58H18V43M5 48H18M5 52H18M11.5 35V86" strokeDasharray="6 2" />
        </g>
      ))}
      <path stroke="#80e3ae" d="M168 92L212 46H257M315 136L281 173H231" />
      <circle stroke="#80e3ae" cx="168" cy="92" r="2" />
      <circle stroke="#80e3ae" cx="315" cy="136" r="2" />
      <path d="M10 110H494M43 77V143M458 77V143" strokeDasharray="12 3 2 3" opacity=".7" />
    </g>
  </svg>
);
