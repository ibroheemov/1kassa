// The real Telegram glyph (paper plane in a circle), since lucide-react ships generic icons only,
// never a stand-in arrow for a real product's mark.
export function TelegramGlyph({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0 }}
    >
      {/* inset ~1.5px from the edge, like lucide's icons, so it sits at the same visual weight
          as the Phone icon beside it instead of crowding the text */}
      <circle cx="12" cy="12" r="10.5" fill="#229ED9" />
      <path
        fill="#fff"
        d="M6.6 11.9l11.9-4.6c.55-.2 1.05.1.85.95l-2.1 9.7c-.1.6-.5.75-1 .5l-2.7-2-1.3 1.25c-.2.2-.4.3-.7.3l.25-2.9 5.4-4.9c.2-.2-.05-.35-.3-.15l-6.7 4.2-2.9-.9c-.6-.2-.6-.6.3-.9z"
      />
    </svg>
  );
}
