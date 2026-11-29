"use client";

import { type CSSProperties, useEffect, useState } from "react";
import { displayName, useTypedName } from "./name-store";
import { Sprite } from "./sprite";

const LINES = [
  "portfolio site",
  "{name}.hasaweb.site",
  "hosting",
  "6 themes + your color",
  "github graph refresh",
  "contact form messages",
  "case studies + /resume",
];

// Bars of a made-up code: 1 is a thin bar, 2 a wide one, 0 a gap.
const BARCODE = "2101201210211012012102101120120121012102120110210121012012";

const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

/** "what it costs": an itemised receipt that prints as it scrolls in. */
export function Receipt() {
  const name = displayName(useTypedName(), "maya");
  const [date, setDate] = useState("nov 26");
  useEffect(() => {
    setDate(shortDate.format(new Date()).toLowerCase());
  }, []);
  return (
    <div className="receipt-stage" data-reveal="">
      <div className="receipt">
        <p className="receipt-brand">hasaweb.site</p>
        <p className="receipt-for">
          receipt for {name} · {date}
        </p>
        <ul className="receipt-lines" aria-label="What you get">
          {LINES.map((line, index) => (
            <li key={line} style={{ "--i": index } as CSSProperties}>
              <span className="receipt-item">
                {line.replace("{name}", name)}
              </span>
              <span>$0</span>
            </li>
          ))}
        </ul>
        <p className="receipt-total">
          <span>total</span>
          <span>$0.00</span>
        </p>
        <span className="receipt-barcode" aria-hidden="true">
          {BARCODE.split("").map((bar, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: A fixed decorative pattern.
            <span key={index} data-bar={bar} />
          ))}
        </span>
        <p className="receipt-thanks">thanks for stopping by!</p>
      </div>
      <Sprite name="s_star" className="receipt-star" />
      <span className="receipt-stamp" aria-hidden="true">
        on the house
      </span>
    </div>
  );
}
