import React from "react";
import { useCurrentFrame } from "remotion";
import { COLOR, FONT, WEIGHT } from "../brand/tokens";
import { uz } from "../brand/text";

// A till receipt tape: white paper with a zigzag edge, item lines and a total, scrolling up slowly.
// The 1kassa mark is itself a receipt, so this is an on-brand "strong image" for anything about the till.

export type ReceiptLine = { label: string; amount: string };

export const ReceiptTape: React.FC<{ lines: ReceiptLine[]; total?: ReceiptLine; speed?: number; width?: number; style?: React.CSSProperties }> = ({
  lines,
  total,
  speed = 2.2,
  width = 820,
  style,
}) => {
  const frame = useCurrentFrame();
  const zig = "polygon(0% 14px, 4% 0%, 8% 14px, 12% 0%, 16% 14px, 20% 0%, 24% 14px, 28% 0%, 32% 14px, 36% 0%, 40% 14px, 44% 0%, 48% 14px, 52% 0%, 56% 14px, 60% 0%, 64% 14px, 68% 0%, 72% 14px, 76% 0%, 80% 14px, 84% 0%, 88% 14px, 92% 0%, 96% 14px, 100% 0%, 100% 100%, 0% 100%)";
  const row = (l: ReceiptLine, bold = false, key?: React.Key) => (
    <div key={key} style={{ display: "flex", justifyContent: "space-between", fontFamily: FONT.ui, fontWeight: bold ? WEIGHT.bold : WEIGHT.medium, fontSize: bold ? 60 : 48, color: COLOR.uiText, padding: "10px 0" }}>
      <span>{uz(l.label)}</span>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{uz(l.amount)}</span>
    </div>
  );
  return (
    <div
      style={{
        width,
        backgroundColor: COLOR.white,
        clipPath: zig,
        padding: "60px 56px 80px",
        translate: `0px ${-frame * speed}px`,
        boxShadow: `0 40px 100px ${COLOR.navyDeep}`,
        ...style,
      }}
    >
      {lines.map((l, i) => row(l, false, i))}
      {total ? (
        <>
          <div style={{ borderTop: `4px dashed ${COLOR.uiLine}`, margin: "18px 0" }} />
          {row(total, true)}
        </>
      ) : null}
    </div>
  );
};
